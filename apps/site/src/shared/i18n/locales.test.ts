import { describe, expect, it } from "vitest";
import {
  LOCALE_CODES,
  TRANSLATION_LOCALES,
  type LocaleCode,
} from "@munchkin-multilang/ui/locales";
import { COMMON_MESSAGES, placeholders } from "@munchkin-multilang/ui/i18n";
import { SITE_MESSAGES } from "./locales";

/**
 * Brand names and universal technical tokens may legitimately stay in Latin
 * script. Every other string must be translated in every locale.
 */
const BRAND_IDENTICAL = new Set([
  "GitHub Releases",
  "Manifest",
  "FAQ",
  "Portable .exe",
]);

/** Legitimate cognates that match the English key in specific locales. */
const ALLOWED_IDENTICAL: Readonly<Record<string, readonly LocaleCode[]>> = {
  Original: ["de", "fr", "es", "pt", "pt-BR", "sv", "da", "ca"],
};

const keys = Object.keys(SITE_MESSAGES) as (keyof typeof SITE_MESSAGES)[];

describe("site catalog", () => {
  it("covers a meaningful landing page vocabulary", () => {
    expect(keys.length).toBeGreaterThanOrEqual(80);
    expect(new Set(keys).size).toBe(keys.length);
  });

  it("fills every key in all 22 translated locales, without extras", () => {
    const expected = [...TRANSLATION_LOCALES].sort();
    for (const key of keys) {
      const row = SITE_MESSAGES[key];
      expect(Object.keys(row).sort(), key).toEqual(expected);
      for (const locale of TRANSLATION_LOCALES) {
        const value = row[locale];
        expect(typeof value, `${key} [${locale}]`).toBe("string");
        expect(
          value.trim().length,
          `${key} [${locale}] must not be empty`,
        ).toBeGreaterThan(0);
      }
    }
  });

  it("keeps placeholders identical to the English key", () => {
    for (const key of keys) {
      const expected = placeholders(key);
      for (const locale of TRANSLATION_LOCALES) {
        expect(
          placeholders(SITE_MESSAGES[key][locale]),
          `${key} [${locale}]: ${SITE_MESSAGES[key][locale]}`,
        ).toEqual(expected);
      }
    }
  });

  it("does not leave English duplicates outside brand/technical tokens", () => {
    const duplicates: string[] = [];
    for (const key of keys) {
      if (BRAND_IDENTICAL.has(key)) continue;
      for (const locale of TRANSLATION_LOCALES) {
        if (SITE_MESSAGES[key][locale] === key) {
          if ((ALLOWED_IDENTICAL[key] ?? []).includes(locale)) continue;
          duplicates.push(`${key} [${locale}]`);
        }
      }
    }
    expect(duplicates).toEqual([]);
  });

  it("has no en table (English is the key itself)", () => {
    for (const key of keys) {
      expect(Object.keys(SITE_MESSAGES[key]) as LocaleCode[]).not.toContain(
        "en",
      );
    }
  });

  it("keeps corrected non-landing release/checksum terms", () => {
    expect(SITE_MESSAGES["Main archive"].he).toBe("הארכיון הראשי");
    expect(SITE_MESSAGES["Main archive"].nl).toBe("Hoofdarchief");
    expect(SITE_MESSAGES["Main archive"].pt).toBe("Arquivo principal");
    expect(SITE_MESSAGES["SHA-256 checksums"].it).toBe(
      "Somme di controllo SHA-256",
    );
    expect(SITE_MESSAGES["SHA-256 checksums"].pt).toBe(
      "Somas de verificação SHA-256",
    );
  });

  it("shared common strings used by the site exist for all 23 locales", () => {
    for (const key of [
      "Language",
      "Choose language",
      "Close",
      "Download",
      "Support",
      "Official",
      "Planned",
      "Coming soon",
      "Version {version}",
    ] as const) {
      expect(COMMON_MESSAGES[key]).toBeDefined();
      expect(Object.keys(COMMON_MESSAGES[key]).sort()).toEqual(
        [...TRANSLATION_LOCALES].sort(),
      );
    }
    expect(LOCALE_CODES).toHaveLength(23);
  });
});
