import { describe, expect, it } from "vitest";
import { COMMON_MESSAGES, placeholders } from "@munchkin-multilang/ui/i18n";
import {
  LOCALE_CODES,
  TRANSLATION_LOCALES,
  type LocaleCode,
} from "@munchkin-multilang/ui/locales";
import { MANAGER_MESSAGES } from "./locales";
import { ERROR_MESSAGE_KEYS, catalog, localizeError, t } from "./catalog";
import { resolveUiLocale, LOCALE_STORAGE_KEY } from "./locale-utils";

/**
 * Legitimate cognates/same-spelling technical terms (key -> locales where the
 * translation equals the English key). Everything else must differ.
 */
const ALLOWED_EN_IDENTICAL: Readonly<
  Partial<Record<string, readonly LocaleCode[]>>
> = {
  Error: ["es", "ca"],
  "Version {version}": ["de", "fr", "sv", "da"],
  Compatible: ["fr", "es", "ca"],
  Runtime: ["nl"],
  Plugin: ["de", "fr", "it", "pt", "pt-BR", "sv", "da"],
  Installation: ["de", "fr", "sv", "da"],
};

const managerKeys = Object.keys(MANAGER_MESSAGES);
const commonKeys = Object.keys(COMMON_MESSAGES);

describe("manager UI catalog completeness (23 locales)", () => {
  it("keeps a compact app catalog distinct from common keys", () => {
    expect(managerKeys.length).toBeGreaterThanOrEqual(80);
    expect(managerKeys.length).toBeLessThanOrEqual(160);
    for (const key of managerKeys) {
      expect(commonKeys, `duplicate common key: ${key}`).not.toContain(key);
    }
  });

  it("fills every manager key in all 22 translated locales with no extras", () => {
    for (const key of managerKeys) {
      const row = MANAGER_MESSAGES[key as keyof typeof MANAGER_MESSAGES];
      expect(Object.keys(row).sort()).toEqual([...TRANSLATION_LOCALES].sort());
      for (const locale of TRANSLATION_LOCALES) {
        const value = row[locale];
        expect(typeof value, `${key} [${locale}] is a string`).toBe("string");
        expect(
          value.trim().length,
          `${key} [${locale}] must not be empty`,
        ).toBeGreaterThan(0);
      }
    }
  });

  it("keeps placeholders identical to the English key", () => {
    for (const key of managerKeys) {
      const expected = placeholders(key);
      const row = MANAGER_MESSAGES[key as keyof typeof MANAGER_MESSAGES];
      for (const locale of TRANSLATION_LOCALES) {
        const value = row[locale];
        expect(
          placeholders(value),
          `placeholders drifted for "${key}" [${locale}]: ${value}`,
        ).toEqual(expected);
      }
    }
  });

  it("does not leave English as a placeholder in non-en locales", () => {
    const failures: string[] = [];
    for (const key of managerKeys) {
      const allowed = new Set(ALLOWED_EN_IDENTICAL[key] ?? []);
      const row = MANAGER_MESSAGES[key as keyof typeof MANAGER_MESSAGES];
      for (const locale of TRANSLATION_LOCALES) {
        if (row[locale].trim() === key.trim() && !allowed.has(locale)) {
          failures.push(`"${key}" [${locale}]`);
        }
      }
    }
    expect(failures).toEqual([]);
  });

  it("covers all 23 registry locales and translates every key", () => {
    expect(LOCALE_CODES).toHaveLength(23);
    for (const locale of LOCALE_CODES) {
      for (const key of managerKeys) {
        const value = t(locale, key as keyof typeof MANAGER_MESSAGES);
        expect(value.length, `${locale} ${key}`).toBeGreaterThan(0);
      }
    }
    expect(t("en", "Install mod")).toBe("Install mod");
    expect(t("ru", "Install mod")).not.toBe("Install mod");
    const interpolated = t("ru", "Installed: {count} files", { count: 3 });
    expect(interpolated).toContain("3");
    expect(interpolated).not.toContain("{count}");
  });

  it("maps every backend error code to an existing catalog key", () => {
    for (const [code, key] of Object.entries(ERROR_MESSAGE_KEYS)) {
      expect(catalog.has(key), `${code} -> ${key}`).toBe(true);
    }
    for (const locale of LOCALE_CODES) {
      const message = localizeError(locale, {
        code: "purge_refused",
        message: "raw",
        details: ["plugins/OtherMod"],
      });
      expect(message).toBe(
        t(locale, "Other mods are installed, so shared files were kept."),
      );
      expect(message).not.toMatch(/BepInEx/);
      expect(localizeError("en", { code: "file_locked", message: "raw" })).toBe(
        "A game file is locked. Close Munchkin Digital and try again.",
      );
      expect(
        localizeError("en", { code: "weird", message: "raw detail" }),
      ).toContain("raw detail");
    }
  });
});

describe("UI locale resolution and persistence helpers", () => {
  it("prefers stored locale, then system locale, then browser, then en", () => {
    expect(resolveUiLocale("ja", "de-DE", ["fr-FR"])).toBe("ja");
    expect(resolveUiLocale(null, "de-DE", ["fr-FR"])).toBe("de");
    expect(resolveUiLocale(null, "xx-YY", ["pl-PL", "en-US"])).toBe("pl");
    expect(resolveUiLocale(null, null, [])).toBe("en");
    expect(resolveUiLocale("invalid", "he-IL")).toBe("he");
    expect(LOCALE_STORAGE_KEY).toBe("mlx.manager.locale");
  });
});
