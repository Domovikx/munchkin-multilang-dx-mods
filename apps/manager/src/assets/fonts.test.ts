import fs from "node:fs";
import { createRequire } from "node:module";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { describe, expect, it } from "vitest";
import { LANGUAGE_REGISTRY } from "@munchkin-multilang/core";
import { COMMON_MESSAGES, type CommonKey } from "@munchkin-multilang/ui/i18n";
import {
  LOCALE_CODES,
  TRANSLATION_LOCALES,
  type LocaleCode,
} from "@munchkin-multilang/ui/locales";
import { MANAGER_MESSAGES } from "../shared/i18n/locales";

const FONTS_DIR = path.join(
  path.dirname(fileURLToPath(import.meta.url)),
  "fonts",
);

const MANAGER_FONT_FILES = {
  alegreya: "Alegreya.woff2",
  yesevaOne: "YesevaOne-Regular.woff2",
  ptSans: "PTSans-Regular.woff2",
  notoSerifHebrew: "NotoSerifHebrew.woff2",
  notoSerifJP: "NotoSerifJP.woff2",
  notoSerifKR: "NotoSerifKR.woff2",
  notoSerifSC: "NotoSerifSC.woff2",
  notoSerifTC: "NotoSerifTC.woff2",
} as const;

type FontProbe = {
  hasGlyphForCodePoint(codepoint: number): boolean;
};

function loadFonts(): Record<keyof typeof MANAGER_FONT_FILES, FontProbe> {
  const require = createRequire(import.meta.url);
  const fontkit = require("fontkit") as {
    openSync(file: string): FontProbe;
  };
  return Object.fromEntries(
    Object.entries(MANAGER_FONT_FILES).map(([key, file]) => [
      key,
      fontkit.openSync(path.join(FONTS_DIR, file)),
    ]),
  ) as Record<keyof typeof MANAGER_FONT_FILES, FontProbe>;
}

function hasAllChars(fonts: readonly FontProbe[], text: string): boolean {
  for (const ch of text) {
    const cp = ch.codePointAt(0) ?? 0;
    if (!fonts.some((font) => font.hasGlyphForCodePoint(cp))) return false;
  }
  return true;
}

describe("manager font subsets", () => {
  const fonts = loadFonts();
  const lamps: readonly FontProbe[] = [
    fonts.alegreya,
    fonts.notoSerifSC,
    fonts.notoSerifTC,
    fonts.notoSerifJP,
    fonts.notoSerifKR,
    fonts.notoSerifHebrew,
  ];

  it("ships all 8 WOFF2 subsets, generated CSS and OFL licenses", () => {
    for (const file of Object.values(MANAGER_FONT_FILES)) {
      expect(fs.existsSync(path.join(FONTS_DIR, file)), file).toBe(true);
    }
    const css = fs.readFileSync(path.join(FONTS_DIR, "fonts.css"), "utf8");
    expect(css.match(/@font-face\s*\{/g)).toHaveLength(8);
    expect(css).toContain('format("woff2")');
    for (const file of [
      "OFL-Alegreya.txt",
      "OFL-YesevaOne.txt",
      "OFL-PTSans.txt",
      "OFL-NotoSerifCJK.txt",
      "OFL-NotoSerifHebrew.txt",
    ]) {
      expect(fs.existsSync(path.join(FONTS_DIR, file)), file).toBe(true);
    }
  });

  it("keeps the bundled fonts small (manager-only subsets)", () => {
    let total = 0;
    for (const file of Object.values(MANAGER_FONT_FILES)) {
      const size = fs.statSync(path.join(FONTS_DIR, file)).size;
      expect(size, file).toBeLessThan(120_000);
      total += size;
    }
    expect(total).toBeLessThan(550_000);
  });

  it("covers every manager and common UI string per locale", () => {
    const missing: string[] = [];
    const scriptFonts: Partial<Record<LocaleCode, FontProbe>> = {
      ja: fonts.notoSerifJP,
      "zh-CN": fonts.notoSerifSC,
      "zh-TW": fonts.notoSerifTC,
      ko: fonts.notoSerifKR,
      he: fonts.notoSerifHebrew,
    };
    for (const key of Object.keys(MANAGER_MESSAGES) as Array<
      keyof typeof MANAGER_MESSAGES
    >) {
      const row = MANAGER_MESSAGES[key];
      for (const locale of TRANSLATION_LOCALES) {
        const stack: FontProbe[] = [fonts.alegreya];
        const scriptFont = scriptFonts[locale];
        if (scriptFont) stack.push(scriptFont);
        if (!hasAllChars(stack, row[locale])) {
          missing.push(`manager ${locale}: "${key}"`);
        }
      }
    }
    for (const key of Object.keys(COMMON_MESSAGES) as CommonKey[]) {
      const row = COMMON_MESSAGES[key];
      for (const locale of TRANSLATION_LOCALES) {
        const stack: FontProbe[] = [fonts.alegreya];
        const scriptFont = scriptFonts[locale];
        if (scriptFont) stack.push(scriptFont);
        if (!hasAllChars(stack, row[locale])) {
          missing.push(`common ${locale}: "${key}"`);
        }
      }
    }
    expect(missing).toEqual([]);
  });

  it("covers native language labels and the base Latin fonts", () => {
    for (const locale of LOCALE_CODES) {
      expect(locale.length).toBeGreaterThan(0);
    }
    for (const entry of LANGUAGE_REGISTRY) {
      expect(
        hasAllChars(lamps, entry.nativeLabel),
        `native label ${entry.code}: ${entry.nativeLabel}`,
      ).toBe(true);
    }
    const ascii = Array.from({ length: 0x7e - 0x20 + 1 }, (_, i) =>
      String.fromCodePoint(0x20 + i),
    ).join("");
    for (const font of [fonts.alegreya, fonts.ptSans, fonts.yesevaOne]) {
      expect(hasAllChars([font], ascii)).toBe(true);
    }
  });
});
