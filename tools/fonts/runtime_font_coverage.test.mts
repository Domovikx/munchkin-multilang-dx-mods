import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import fs from "node:fs";
import path from "node:path";
import test from "node:test";
import * as fontkit from "fontkit";

const ROOT = process.cwd();
const FONT_DIR = path.join(ROOT, "runtime", "MunchkinMultilang", "fonts");

function openFont(name: string): fontkit.Font {
  const file = path.join(FONT_DIR, name);
  assert.ok(fs.existsSync(file), `missing shipped font: ${name}`);
  return fontkit.openSync(file) as fontkit.Font;
}

function uncovered(text: string, fonts: fontkit.Font[]): string[] {
  const missing = new Set<string>();
  for (const ch of text) {
    const cp = ch.codePointAt(0) ?? 0;
    if (cp <= 0x20 || /\s/.test(ch) || /\p{Cc}/u.test(ch)) continue;
    if (!fonts.some((font) => font.hasGlyphForCodePoint(cp))) {
      missing.add(`${ch}(U+${cp.toString(16).toUpperCase().padStart(4, "0")})`);
    }
  }
  return [...missing];
}

test("runtime chain covers Cyrillic and Latin UI samples", () => {
  const alegreya = openFont("Alegreya.ttf");
  const samples = [
    "Русский язык — Проверка і ў ґ є ї",
    "Беларуская мова: ў і",
    "Polski: ąćęłńóśźż",
    "Čeština: ěščřžýáíéůú",
    "Türkçe: ğışİ",
  ];
  for (const sample of samples) {
    assert.deepEqual(
      uncovered(sample, [alegreya]),
      [],
      `uncovered in ${sample}`,
    );
  }
});

test("runtime CJK subsets cover labels and real UI strings without tofu", () => {
  const alegreya = openFont("Alegreya.ttf");
  const cases: Array<[string, string[], string?]> = [
    ["NotoSerifJP.cjk.ttf", ["日本語", "モンスターと戦闘中に使用できる"]],
    [
      "NotoSerifSC.cjk.ttf",
      ["简体中文", "本地游戏", "线上游戏", "商店", "当前帐号"],
    ],
    [
      "NotoSerifTC.cjk.ttf",
      ["繁體中文", "本機遊玩", "線上遊玩", "教學"],
      "NotoSerifSC.cjk.ttf",
    ],
    [
      "NotoSerifKR.cjk.ttf",
      ["한국어", "트리펠갱어", "림버거와 앤초비 샌드위치"],
    ],
  ];
  for (const [file, samples, extra] of cases) {
    const fonts = [alegreya, openFont(file)];
    if (extra) fonts.push(openFont(extra));
    for (const sample of samples) {
      assert.deepEqual(
        uncovered(sample, fonts),
        [],
        `${file}: uncovered in ${sample}`,
      );
    }
  }
});

const distDir = path.join(ROOT, "dist", "languages");
test(
  "compiled tables pass fonts:audit (runtime chain has no missing glyphs)",
  {
    skip:
      !fs.existsSync(distDir) &&
      "dist/languages missing; run npm run build:lang",
  },
  () => {
    const result = spawnSync(
      process.execPath,
      [path.join(ROOT, "tools", "fonts", "audit_runtime_fonts.mts")],
      { cwd: ROOT, encoding: "utf8" },
    );
    assert.equal(result.status, 0, `${result.stdout}\n${result.stderr}`);
    assert.match(result.stdout, /all target languages covered/);
  },
);
