#!/usr/bin/env node
/**
 * Font coverage demo for every project language.
 *
 * One page, one card per language: the real sentence from `po/<lang>.po`
 * (or a hand-written sample for candidate languages), rendered in the planned
 * body/title fonts, plus a factual coverage badge computed from the fonts'
 * cmap (not from what the browser fallback draws).
 *
 * Output: docs/font-casting/coverage.html (OFL fonts only, opens offline).
 *
 * Usage:
 *   node tools/fonts/coverage_demo.mts
 */
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import subsetFont from "subset-font";
import * as fontkit from "fontkit";

const ROOT = path.resolve(
  path.dirname(fileURLToPath(import.meta.url)),
  "..",
  "..",
);
const FONTS = path.join(ROOT, "tmp", "font-casting", "fonts");
const OUT = path.join(ROOT, "docs", "font-casting", "coverage.html");
const PO = path.join(ROOT, "po");

type Script =
  | "latin"
  | "cyrillic"
  | "cjk-ja"
  | "cjk-zh-cn"
  | "cjk-zh-tw"
  | "cjk-ko"
  | "hebrew";

interface LanguageCase {
  code: string;
  nativeLabel: string;
  sample: string;
  script: Script;
  source: "po" | "manual";
}

const MANUAL: LanguageCase[] = [
  {
    code: "pt-BR",
    nativeLabel: "Português (Brasil)",
    sample: "Mate o monstro, pegue o tesouro e traia seus amigos.",
    script: "latin",
    source: "manual",
  },
  {
    code: "nl",
    nativeLabel: "Nederlands",
    sample: "Versla het monster, pak de schat en verraad je vrienden.",
    script: "latin",
    source: "manual",
  },
  {
    code: "sv",
    nativeLabel: "Svenska",
    sample: "Döda monstret, ta skatten och förråd dina vänner.",
    script: "latin",
    source: "manual",
  },
  {
    code: "da",
    nativeLabel: "Dansk",
    sample: "Dræb monsteret, tag skatten og forræd dine venner.",
    script: "latin",
    source: "manual",
  },
  {
    code: "fi",
    nativeLabel: "Suomi",
    sample: "Tapa hirviö, ota aarre ja petä ystäväsi.",
    script: "latin",
    source: "manual",
  },
  {
    code: "he",
    nativeLabel: "עברית",
    sample: "הרוג מפלצת, קח אוצר ובגוד בחברים שלך.",
    script: "hebrew",
    source: "manual",
  },
  {
    code: "ca",
    nativeLabel: "Català",
    sample: "Mata el monstre, agafa el tresor i traeix els teus amics.",
    script: "latin",
    source: "manual",
  },
];

const BODY_FONT: Record<Script, string> = {
  latin: "Alegreya",
  cyrillic: "Alegreya",
  "cjk-ja": "Noto Serif JP",
  "cjk-zh-cn": "Noto Serif SC",
  "cjk-zh-tw": "Noto Serif TC",
  "cjk-ko": "Noto Serif KR",
  hebrew: "Noto Serif Hebrew",
};

const TITLE_FONT: Record<Script, string> = {
  latin: "Yeseva One",
  cyrillic: "Yeseva One",
  "cjk-ja": "Noto Serif JP",
  "cjk-zh-cn": "Noto Serif SC",
  "cjk-zh-tw": "Noto Serif TC",
  "cjk-ko": "Noto Serif KR",
  hebrew: "Noto Serif Hebrew",
};

const FILES: Record<string, string> = {
  Alegreya: "Alegreya[wght].ttf",
  "Yeseva One": "YesevaOne-Regular.ttf",
  "Noto Serif JP": "NotoSerifJP[wght].ttf",
  "Noto Serif SC": "NotoSerifSC[wght].ttf",
  "Noto Serif TC": "NotoSerifTC[wght].ttf",
  "Noto Serif KR": "NotoSerifKR[wght].ttf",
  "Noto Serif Hebrew": "NotoSerifHebrew[wdth,wght].ttf",
};

const SCRIPT_BY_CODE: Record<string, Script> = {
  ru: "cyrillic",
  be: "cyrillic",
  uk: "cyrillic",
  ja: "cjk-ja",
  "zh-CN": "cjk-zh-cn",
  "zh-TW": "cjk-zh-tw",
  ko: "cjk-ko",
};

function unquote(value: string): string {
  let result = "";
  for (let i = 0; i < value.length; i += 1) {
    if (value[i] !== "\\" || i + 1 >= value.length) {
      result += value[i];
      continue;
    }
    const next = value[i + 1] ?? "";
    const map: Record<string, string> = {
      n: "\n",
      r: "\r",
      t: "\t",
      '"': '"',
      "\\": "\\",
    };
    result += map[next] ?? `\\${next}`;
    i += 1;
  }
  return result;
}

/**
 * A flavourful sentence from a PO file: prefer card text (`base.door` /
 * `base.treasure`), then rules, then anything with a sane length.
 */
function poSample(file: string): string | null {
  if (!fs.existsSync(file)) return null;
  const text = fs.readFileSync(file, "utf8").replace(/\r\n/g, "\n");
  const groups: Array<Array<{ key: string; value: string }>> = [[], [], []];
  for (const block of text.split(/\n\s*\n/)) {
    const key = /^msgctxt "(.*)"$/m.exec(block)?.[1];
    const raw = /^msgstr "(.*)"$/m.exec(block)?.[1];
    if (key === undefined || raw === undefined) continue;
    const value = unquote(raw).trim();
    if (value.length < 45 || value.length > 160) continue;
    if (/[{}<>[\]]/.test(value) || value.includes("\n")) continue;
    // Card names are short and ALL CAPS; the demo wants prose.
    if (value === value.toUpperCase()) continue;
    const rank =
      /^(base|unnaturalaxe|clericalerrors|pathfinder)\.(door|treasure)\.[^.]+\.[^.]+$/.test(
        key,
      )
        ? 0
        : key.startsWith("rules.")
          ? 1
          : 2;
    const bucket = groups[rank];
    if (bucket) bucket.push({ key, value });
  }
  for (const group of groups) {
    const first = group[0];
    if (first) return first.value;
  }
  return null;
}

function supportedCases(): LanguageCase[] {
  const codes: Array<[string, string]> = [
    ["en", "English"],
    ["ru", "Русский"],
    ["be", "Беларуская"],
    ["uk", "Українська"],
    ["de", "Deutsch"],
    ["fr", "Français"],
    ["es", "Español"],
    ["it", "Italiano"],
    ["pl", "Polski"],
    ["cs", "Čeština"],
    ["pt", "Português"],
    ["tr", "Türkçe"],
    ["ja", "日本語"],
    ["zh-CN", "简体中文"],
    ["zh-TW", "繁體中文"],
    ["ko", "한국어"],
  ];
  return codes.map(([code, nativeLabel]) => ({
    code,
    nativeLabel,
    sample:
      code === "en"
        ? "Kill the monster, grab the treasure and stab your friends."
        : (poSample(path.join(PO, `${code}.po`)) ?? "Munchkin"),
    script: SCRIPT_BY_CODE[code] ?? "latin",
    source: "po",
  }));
}

const cache = new Map<string, string>();
async function face(name: string, text: string): Promise<string> {
  const cached = cache.get(name);
  if (cached) return cached;
  const source = path.join(FONTS, FILES[name] ?? "");
  if (!fs.existsSync(source)) throw new Error(`missing font: ${source}`);
  const subset = await subsetFont(fs.readFileSync(source), text, {
    targetFormat: "woff2",
  });
  const css =
    `@font-face{font-family:'${name}';font-style:normal;font-weight:100 900;` +
    `font-display:block;src:url(data:font/woff2;base64,${subset.toString("base64")}) format('woff2');}`;
  cache.set(name, css);
  return css;
}

function coverage(
  name: string,
  text: string,
): { covered: number; total: number; missing: string } {
  const font = fontkit.openSync(
    path.join(FONTS, FILES[name] ?? ""),
  ) as fontkit.Font;
  const chars = [...new Set([...text].filter((ch) => !/\s/.test(ch)))];
  const missing = chars.filter(
    (ch) => !font.hasGlyphForCodePoint(ch.codePointAt(0)!),
  );
  font.close?.();
  return {
    covered: chars.length - missing.length,
    total: chars.length,
    missing: missing.join(""),
  };
}

function badge(label: string, result: ReturnType<typeof coverage>): string {
  const ok = result.missing.length === 0;
  const detail = ok
    ? `${result.covered}/${result.total}`
    : `нет: ${result.missing}`;
  return `<span class="badge ${ok ? "ok" : "no"}">${label} ${detail}</span>`;
}

async function main(): Promise<number> {
  const cases = [...supportedCases(), ...MANUAL];
  const allText = cases
    .map((item) => `${item.sample} ${item.nativeLabel}`)
    .join(" ");

  const css: string[] = [];
  for (const name of Object.keys(FILES)) css.push(await face(name, allText));

  const cards = cases
    .map((item) => {
      const body = BODY_FONT[item.script];
      const title = TITLE_FONT[item.script];
      return `
      <section class="card">
        <header class="head">
          <img class="flag" src="../../assets/flags/${item.code}.svg" alt="" aria-hidden="true" loading="lazy" />
          <div class="native" style="font-family:'${title}'">${item.nativeLabel}</div>
          <div class="meta"><code>${item.code}</code> · ${item.script} · ${item.source}</div>
        </header>
        <p class="body"${item.script === "hebrew" ? ' dir="rtl"' : ""} style="font-family:'${body}'">${item.sample}</p>
        <div class="checks">
          ${badge(body, coverage(body, item.sample))}
          ${badge(title, coverage(title, item.nativeLabel))}
        </div>
      </section>`;
    })
    .join("");

  const html = `<!doctype html>
<html lang="ru">
<head>
<meta charset="utf-8" />
<meta name="viewport" content="width=device-width, initial-scale=1" />
<title>Покрытие шрифтов по языкам — Munchkin Multilang</title>
<style>
${css.join("\n")}
*{box-sizing:border-box}
html,body{margin:0;background:#141109;color:#efe6d2;font-family:'Alegreya',serif}
body{padding:28px 5vw 80px}
h1{font-family:'Yeseva One',serif;font-weight:400;color:#f3b34a;margin:0 0 6px;font-size:clamp(24px,3vw,38px)}
p.lead{max-width:1000px;color:#cfc4b1;margin:0 0 20px}
.card{background:#1d1913;border:1px solid #302a21;border-radius:10px;padding:14px 16px;margin:0 0 12px}
.head{display:flex;align-items:center;gap:12px;flex-wrap:wrap;margin-bottom:6px}
.flag{width:28px;height:28px;flex:0 0 auto;border-radius:50%}
.native{font-size:26px;color:#f3b34a}
.meta{font-size:12px;color:#a89a83}
code{background:#2c261d;padding:1px 5px;border-radius:3px;color:#f3b34a}
.body{font-size:20px;line-height:1.45;margin:0 0 8px;color:#e8dec9}
.body[dir="rtl"]{text-align:right}
.checks{display:flex;gap:8px;flex-wrap:wrap}
.badge{font-size:11.5px;padding:2px 8px;border-radius:10px;border:1px solid;font-family:monospace}
.badge.ok{color:#8fd18f;border-color:#3c5c3c}
.badge.no{color:#e07070;border-color:#5c3c3c}
.legend{color:#a89a83;font-size:13px;max-width:1000px}
a{color:#f3b34a}
</style>
</head>
<body>
<h1>Покрытие шрифтов по языкам</h1>
<p class="lead">Одна карточка на язык: реальная строка из <code>po/&lt;lang&gt;.po</code>
(или ручной образец для кандидатов) в планируемом шрифте текста и название языка
в заголовочном. Бейджи считаются по cmap самого шрифта, а не по тому, что
подставил браузер.</p>
<p class="legend">Сравнение шрифтов-кандидатов между собой:
<a href="compare.html">compare.html</a>.</p>
<p class="legend">Текст: Alegreya (латиница/кириллица), Noto Serif JP/SC/TC/KR
(CJK), Noto Serif Hebrew. Заголовки: Yeseva One, для CJK/иврита — тот же Noto.
Флаги — набор circle-flags (MIT), это подсказка, а не «язык = страна».
Всего языков: ${cases.length} (${supportedCases().length} поддерживаемых + ${MANUAL.length} кандидатов).</p>
${cards}
</body>
</html>
`;
  fs.mkdirSync(path.dirname(OUT), { recursive: true });
  fs.writeFileSync(OUT, html, "utf8");
  console.log(
    `wrote ${OUT} (${(fs.statSync(OUT).size / 1024 / 1024).toFixed(2)} MB, ${cases.length} languages)`,
  );
  return 0;
}

process.exitCode = await main();
