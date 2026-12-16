#!/usr/bin/env node
/**
 * Audit that the runtime font chain covers every character of the compiled
 * translation tables (and, when present, the game base tables).
 *
 * Chain (same as the plugin): Alegreya.ttf + the per-script CJK subset
 * (NotoSerif{JP,SC,TC,KR}.cjk.ttf) for ja / zh-CN / zh-TW / ko. Any missing
 * glyph here means a visible tofu box in game.
 *
 * Usage:
 *   node tools/fonts/audit_runtime_fonts.mts
 * Exit code: 0 if every target language is covered, 1 otherwise.
 */
import fs from "node:fs";
import path from "node:path";
import * as fontkit from "fontkit";
import { LANGUAGE_REGISTRY } from "../../packages/core/src/languages.mts";

const ROOT = process.cwd();
const FONT_DIR = path.join(ROOT, "runtime", "MunchkinMultilang", "fonts");
const DIST_DIR = path.join(ROOT, "dist", "languages");
const BASE_DIR = path.join(ROOT, "tmp", "extract-ts");

const BASE_FILES: Record<string, string> = {
  "zh-CN": "zh_CN.txt",
  "zh-TW": "zh_TW.txt",
  ja: "ja_JP.txt",
  ko: "ko_KR.txt",
};

const CJK_FONTS: Record<string, string[]> = {
  "zh-CN": ["NotoSerifSC.cjk.ttf"],
  "zh-TW": ["NotoSerifTC.cjk.ttf", "NotoSerifSC.cjk.ttf"],
  ja: ["NotoSerifJP.cjk.ttf"],
  ko: ["NotoSerifKR.cjk.ttf"],
  he: ["NotoSerifHebrew.ttf"],
};

function openFont(file: string): fontkit.Font {
  if (!fs.existsSync(file)) {
    console.error(`missing font: ${path.relative(ROOT, file)}`);
    process.exit(2);
  }
  return fontkit.openSync(file) as fontkit.Font;
}

const latin = openFont(path.join(FONT_DIR, "Alegreya.ttf"));
const cjk = new Map<string, fontkit.Font>();
for (const file of new Set(Object.values(CJK_FONTS).flat())) {
  cjk.set(file, openFont(path.join(FONT_DIR, file)));
}

if (!fs.existsSync(DIST_DIR)) {
  console.error("dist/languages not found; run npm run build:lang first");
  process.exit(2);
}

// All 22 registry translations are shipped and playable in game.
const targets = new Set<string>(
  LANGUAGE_REGISTRY.filter((entry) => entry.code !== "en").map(
    (entry) => entry.code,
  ),
);
const files = fs
  .readdirSync(DIST_DIR)
  .filter((name) => name.endsWith(".txt"))
  .sort();

let failed = 0;
for (const file of files) {
  const code = file.slice(0, -4);
  const parts = [fs.readFileSync(path.join(DIST_DIR, file), "utf8")];
  const baseName = BASE_FILES[code];
  const basePath = baseName ? path.join(BASE_DIR, baseName) : undefined;
  if (basePath && fs.existsSync(basePath))
    parts.push(fs.readFileSync(basePath, "utf8"));
  const text = parts.join("\n");

  const needed = new Set<number>();
  for (const ch of text) {
    const cp = ch.codePointAt(0) ?? 0;
    if (cp <= 0x20 || /\s/.test(ch)) continue;
    if (/\p{Cc}/u.test(ch)) continue;
    needed.add(cp);
  }

  const extraFiles = CJK_FONTS[code] ?? [];
  const extras = extraFiles.map((file) => cjk.get(file)).filter(Boolean);
  const missing: string[] = [];
  for (const cp of [...needed].sort((a, b) => a - b)) {
    if (latin.hasGlyphForCodePoint(cp)) continue;
    if (extras.some((font) => font?.hasGlyphForCodePoint(cp))) continue;
    missing.push(
      `${String.fromCodePoint(cp)}(U+${cp.toString(16).toUpperCase().padStart(4, "0")})`,
    );
  }

  const enforced = targets.has(code);
  const status = missing.length === 0 ? "ok" : enforced ? "FAIL" : "gap";
  if (missing.length > 0 && enforced) failed += 1;
  const sample =
    missing.length > 0 ? ` sample=${missing.slice(0, 12).join(" ")}` : "";
  const suffix = enforced ? "" : " (candidate, not enforced)";
  console.log(
    `${status.padEnd(4)} ${code.padEnd(6)} chars=${String(needed.size).padStart(4)} missing=${missing.length}${suffix}${sample}`,
  );
}

if (failed > 0) {
  console.error(`\n${failed} target language(s) have uncovered glyphs`);
  process.exit(1);
}
console.log("\nall target languages covered by the runtime font chain");
