import { describe, expect, it } from "vitest";
import {
  LOCALE_CODES,
  TRANSLATION_LOCALES,
  type LocaleCode,
} from "../locales.js";
import {
  COMMON_CATALOG,
  COMMON_MESSAGES,
  type CommonKey,
  type TranslationMessages,
  createCatalog,
  dict,
  interpolate,
  localize,
  placeholders,
  tCommon,
  translate,
} from "./index.js";

/**
 * Legitimate cognates that are spelled exactly like the English key.
 * Everything else must differ from English (no untranslated placeholders).
 */
const ALLOWED_EN_IDENTICAL: Readonly<
  Partial<Record<CommonKey, readonly LocaleCode[]>>
> = {
  Error: ["es", "ca"],
  "Version {version}": ["de", "fr", "sv", "da"],
};

const keys = Object.keys(COMMON_MESSAGES) as CommonKey[];

describe("common catalog completeness", () => {
  it("has 15..25 shared UI strings", () => {
    expect(keys.length).toBeGreaterThanOrEqual(15);
    expect(keys.length).toBeLessThanOrEqual(25);
  });

  it("fills every key in all 22 translated locales with no extras", () => {
    expect(keys.length).toBe(23);
    for (const key of keys) {
      const row = COMMON_MESSAGES[key];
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

  it("does not leave English as a placeholder in non-en locales", () => {
    for (const key of keys) {
      const allowed = new Set(ALLOWED_EN_IDENTICAL[key] ?? []);
      for (const locale of TRANSLATION_LOCALES) {
        const value = COMMON_MESSAGES[key][locale];
        if (value === key) {
          expect(
            allowed.has(locale),
            `"${key}" [${locale}] is identical to English and not whitelisted`,
          ).toBe(true);
        }
      }
    }
  });

  it("keeps placeholders in translations identical to the English key", () => {
    for (const key of keys) {
      const expected = placeholders(key);
      for (const locale of TRANSLATION_LOCALES) {
        const value = COMMON_MESSAGES[key][locale];
        expect(
          placeholders(value),
          `placeholders drifted for "${key}" [${locale}]: ${value}`,
        ).toEqual(expected);
      }
    }
  });

  it("has placeholders only where expected", () => {
    const withPlaceholders = keys.filter((key) => placeholders(key).length > 0);
    expect(withPlaceholders.sort()).toEqual([
      "Download speed: {speed}/s · {eta} left",
      "Progress: {done} of {total}",
      "Version {version}",
    ]);
  });
});

describe("dict() type safety", () => {
  it("accepts a complete table and narrows keys", () => {
    const complete = dict({
      Hello: {
        ru: "Привет",
        be: "Прывітанне",
        pl: "Cześć",
        it: "Ciao",
        cs: "Ahoj",
        ja: "こんにちは",
        "zh-CN": "你好",
        de: "Hallo",
        fr: "Bonjour",
        es: "Hola",
        tr: "Merhaba",
        ko: "안녕하세요",
        pt: "Olá",
        uk: "Привіт",
        "zh-TW": "你好",
        "pt-BR": "Olá",
        nl: "Hallo",
        sv: "Hej",
        da: "Hej",
        fi: "Hei",
        he: "שלום",
        ca: "Hola",
      },
    });
    expect(complete.Hello.ru).toBe("Привет");
  });

  it("rejects a missing locale and a missing en-adjacent key at compile time", () => {
    // @ts-expect-error — `ca` is required in every translation row
    dict({ Broken: { ru: "Сломано" } });

    // @ts-expect-error — empty row misses all 22 locales
    dict({ Broken: {} });

    // @ts-expect-error — `dict` is not a free-form object
    dict({ Broken: "not a translation row" });
  });
});

describe("localize/translate fallback and interpolation", () => {
  it("returns the English key for `en` and interpolates variables", () => {
    expect(tCommon("en", "Language")).toBe("Language");
    expect(tCommon("en", "Version {version}", { version: "1.2.3" })).toBe(
      "Version 1.2.3",
    );
    expect(tCommon("ru", "Version {version}", { version: "1.2.3" })).toBe(
      "Версия 1.2.3",
    );
    expect(
      tCommon("ru", "Progress: {done} of {total}", { done: 2, total: 5 }),
    ).toBe("Прогресс: 2 из 5");
  });

  it("leaves unknown placeholders intact when vars are missing", () => {
    expect(interpolate("Hello {name}, {count} left", { name: "Ann" })).toBe(
      "Hello Ann, {count} left",
    );
    expect(interpolate("No vars {x}")).toBe("No vars {x}");
    expect(interpolate("{x}", { x: 0 })).toBe("0");
  });

  it("falls back to English for empty or missing translations only", () => {
    const emptyRu: TranslationMessages = {
      ...COMMON_MESSAGES.Language,
      ru: "   ",
    };
    const partial = dict({ Language: emptyRu });
    expect(localize(partial, "ru", "Language")).toBe("Language");
    expect(localize(partial, "de", "Language")).toBe("Sprache");

    const runtimeBroken = {
      Language: { ru: "Привет" },
    } as unknown as typeof partial;
    expect(translate(runtimeBroken, "pl", "Language")).toBe("Language");
    expect(translate(runtimeBroken, "ru", "Language")).toBe("Привет");
    expect(translate(runtimeBroken, "ru", "Unknown key" as "Language")).toBe(
      "Unknown key",
    );
  });

  it("falls back to en for an unknown locale code at runtime", () => {
    const bogus = "zz" as unknown as LocaleCode;
    expect(tCommon(bogus, "Close")).toBe("Close");
  });
});

describe("createCatalog", () => {
  const appRow = Object.fromEntries(
    TRANSLATION_LOCALES.map((locale) => [locale, `${locale}:Run game`]),
  ) as unknown as TranslationMessages;
  const APP_MESSAGES = dict({ "Run game": appRow });
  const catalog = createCatalog(COMMON_MESSAGES, APP_MESSAGES);

  it("merges common + app dictionaries and translates both", () => {
    expect(catalog.keys).toContain("Language");
    expect(catalog.keys).toContain("Run game");
    expect(catalog.t("ru", "Language")).toBe("Язык");
    expect(catalog.t("ru", "Run game")).toBe("ru:Run game");
    expect(catalog.t("he", "Run game")).toBe("he:Run game");
    expect(catalog.has("Close")).toBe(true);
    expect(catalog.has("Missing")).toBe(false);
    expect(catalog.t("en", "Run game")).toBe("Run game");
  });

  it("app catalog overrides common keys when merged", () => {
    const override = dict({
      Close: { ...COMMON_MESSAGES.Close, ru: "Закрыть окно" },
    });
    const merged = createCatalog(COMMON_MESSAGES, override);
    expect(merged.t("ru", "Close")).toBe("Закрыть окно");
    expect(merged.t("de", "Close")).toBe("Schließen");
  });

  it("t supports every LocaleCode of the registry", () => {
    for (const locale of LOCALE_CODES) {
      expect(COMMON_CATALOG.t(locale, "Close").length).toBeGreaterThan(0);
    }
  });
});
