import fs from "node:fs";
import { createRequire } from "node:module";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { describe, expect, it } from "vitest";
import {
  FLAG_ASSET_URLS,
  FONT_ASSET_URLS,
  FONT_FILES,
  flagAssetUrl,
  flagFileName,
  flagUrl,
  fontAssetUrl,
  joinBaseUrl,
} from "./assets.js";
import { COMMON_MESSAGES } from "./i18n/common.js";
import { LOCALE_CODES, type LocaleCode } from "./locales.js";

const packageDir = fileURLToPath(new URL("..", import.meta.url));
const assetsDir = path.join(packageDir, "assets");
const flagsDir = path.join(assetsDir, "flags");
const fontsDir = path.join(assetsDir, "fonts");
const repoRoot = path.resolve(packageDir, "..", "..");

const FONT_LICENSE_FILES = [
  "OFL-Alegreya.txt",
  "OFL-YesevaOne.txt",
  "OFL-PTSans.txt",
  "OFL-NotoSerifCJK.txt",
  "OFL-NotoSerifHebrew.txt",
];

function listFiles(dir: string, prefix = ""): string[] {
  const out: string[] = [];
  for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
    const rel = prefix ? `${prefix}/${entry.name}` : entry.name;
    if (entry.isDirectory()) {
      out.push(...listFiles(path.join(dir, entry.name), rel));
    } else {
      out.push(rel);
    }
  }
  return out.sort();
}

describe("flags", () => {
  it("contains exactly one SVG per registry locale (23) plus license", () => {
    const files = fs.readdirSync(flagsDir).sort();
    const svgs = files.filter((file) => file.endsWith(".svg"));
    expect(svgs).toHaveLength(23);
    expect(svgs).toEqual([...LOCALE_CODES].map((code) => `${code}.svg`).sort());
    expect(files).toEqual([...svgs, "LICENSE.md"].sort());
  });

  it("copies are valid SVGs and byte-identical to assets/flags", () => {
    for (const code of LOCALE_CODES) {
      const file = path.join(flagsDir, `${code}.svg`);
      const text = fs.readFileSync(file, "utf8");
      expect(text.startsWith("<svg"), `${code}.svg starts with <svg`).toBe(
        true,
      );
      expect(text.length).toBeGreaterThan(100);
      const source = path.join(repoRoot, "assets", "flags", `${code}.svg`);
      expect(fs.existsSync(source), `source flag ${code}`).toBe(true);
      expect(
        fs.readFileSync(file).equals(fs.readFileSync(source)),
        `${code}.svg matches assets/flags`,
      ).toBe(true);
      expect(text).not.toMatch(/href="https?:/i);
    }
  });

  it("bundled asset URLs cover all locales and resolve to real files", () => {
    expect(Object.keys(FLAG_ASSET_URLS).sort()).toEqual(
      [...LOCALE_CODES].sort(),
    );
    for (const code of LOCALE_CODES) {
      const url = flagAssetUrl(code);
      expect(url.endsWith(`/assets/flags/${flagFileName(code)}`)).toBe(true);
      expect(fs.existsSync(fileURLToPath(url)), `bundled flag ${code}`).toBe(
        true,
      );
    }
  });

  it("builds flag URLs respecting BASE_URL / explicit base", () => {
    expect(flagFileName("zh-TW")).toBe("zh-TW.svg");
    expect(flagUrl("ru", "/munchkin-multilang-dx-mods/")).toBe(
      "/munchkin-multilang-dx-mods/flags/ru.svg",
    );
    expect(flagUrl("pt-BR", "/sub")).toBe("/sub/flags/pt-BR.svg");
    expect(flagUrl("he", "./")).toBe("./flags/he.svg");
    expect(flagUrl("en")).toMatch(/\/flags\/en\.svg$/);
    expect(joinBaseUrl("", "flags/en.svg")).toBe("/flags/en.svg");
  });
});

describe("fonts and licenses", () => {
  it("ships all local OFL font files as non-empty TTFs", () => {
    const entries = Object.entries(FONT_FILES);
    expect(entries).toHaveLength(8);
    for (const [key, file] of entries) {
      const full = path.join(fontsDir, file);
      expect(fs.existsSync(full), `font ${file}`).toBe(true);
      const stat = fs.statSync(full);
      expect(stat.size, `${file} non-empty`).toBeGreaterThan(10_000);
      // TTF signature 0x00010000 or 'true' / 'OTTO'
      const header = fs.readFileSync(full).subarray(0, 4);
      const tag = header.toString("latin1");
      expect(["true", "OTTO"].includes(tag) || header[0] === 0).toBe(true);
      expect(FONT_ASSET_URLS[key as keyof typeof FONT_FILES]).toContain(file);
      expect(
        fs.existsSync(
          fileURLToPath(fontAssetUrl(key as keyof typeof FONT_FILES)),
        ),
      ).toBe(true);
    }
  });

  it("ships OFL licenses beside the fonts", () => {
    for (const license of FONT_LICENSE_FILES) {
      const full = path.join(fontsDir, license);
      expect(fs.existsSync(full), license).toBe(true);
      const text = fs.readFileSync(full, "utf8");
      expect(text).toContain("SIL OPEN FONT LICENSE");
      expect(text).toContain("Version 1.1");
      expect(text.length).toBeGreaterThan(3000);
    }
  });

  it("every common translation is covered by Alegreya + its script fallback", () => {
    type FontProbe = { hasGlyphForCodePoint(codepoint: number): boolean };
    // fontkit ships no TypeScript declarations; load it through require with a local probe type.
    const require = createRequire(import.meta.url);
    const fontkit = require("fontkit") as {
      openSync(file: string): FontProbe;
    };
    const latin = fontkit.openSync(path.join(fontsDir, FONT_FILES.alegreya));
    const scriptFonts: Partial<Record<LocaleCode, FontProbe>> = {
      ja: fontkit.openSync(path.join(fontsDir, FONT_FILES.notoSerifJP)),
      "zh-CN": fontkit.openSync(path.join(fontsDir, FONT_FILES.notoSerifSC)),
      "zh-TW": fontkit.openSync(path.join(fontsDir, FONT_FILES.notoSerifTC)),
      ko: fontkit.openSync(path.join(fontsDir, FONT_FILES.notoSerifKR)),
      he: fontkit.openSync(path.join(fontsDir, FONT_FILES.notoSerifHebrew)),
    };
    const missing: string[] = [];
    for (const [key, row] of Object.entries(COMMON_MESSAGES)) {
      for (const [locale, text] of Object.entries(row)) {
        const stack = [latin];
        const scriptFont = scriptFonts[locale as LocaleCode];
        if (scriptFont) stack.push(scriptFont);
        for (const char of text) {
          const codepoint = char.codePointAt(0) ?? 0;
          if (!stack.some((font) => font.hasGlyphForCodePoint(codepoint))) {
            missing.push(
              `${locale} "${key}": ${char} (U+${codepoint.toString(16)})`,
            );
          }
        }
      }
    }
    expect(missing).toEqual([]);
  });

  it("fonts.css declares every local font by @font-face with no external URLs", () => {
    const cssPath = path.join(assetsDir, "fonts.css");
    expect(fs.existsSync(cssPath)).toBe(true);
    const css = fs.readFileSync(cssPath, "utf8");
    const faces = css.match(/@font-face\s*\{/g) ?? [];
    expect(faces).toHaveLength(8);
    for (const file of Object.values(FONT_FILES)) {
      expect(css).toContain(`./fonts/${file}`);
    }
    for (const family of [
      "Alegreya",
      "Yeseva One",
      "PT Sans",
      "Noto Serif Hebrew",
      "Noto Serif JP",
      "Noto Serif KR",
      "Noto Serif SC",
      "Noto Serif TC",
    ]) {
      expect(css).toContain(`font-family: "${family}"`);
    }
    expect(css).not.toMatch(/https?:\/\//i);
    expect(css).not.toMatch(/@import/i);
    expect(css).toContain("font-display: swap");
  });
});

describe("package asset hygiene", () => {
  it("contains only expected flags, fonts and licenses — no game assets", () => {
    const files = listFiles(assetsDir);
    const allowed = new Set<string>(["fonts.css"]);
    for (const code of LOCALE_CODES) allowed.add(`flags/${code}.svg`);
    allowed.add("flags/LICENSE.md");
    for (const file of Object.values(FONT_FILES)) allowed.add(`fonts/${file}`);
    for (const license of FONT_LICENSE_FILES) allowed.add(`fonts/${license}`);

    const unexpected = files.filter((file) => !allowed.has(file));
    expect(unexpected).toEqual([]);

    const forbiddenPattern =
      /caslon|quasimodo|liberation|perfectdos|dosvga|\.png$|\.jpe?g$|\.webp$|\.bundle$|\.assets$/i;
    for (const file of files) {
      expect(file, `forbidden game asset ${file}`).not.toMatch(
        forbiddenPattern,
      );
    }
  });

  it("does not copy the game font casting directory", () => {
    const gameFonts = listFiles(fontsDir).filter((file) =>
      /caslon|quasimodo|liberation|dosvga/i.test(file),
    );
    expect(gameFonts).toEqual([]);
  });
});
