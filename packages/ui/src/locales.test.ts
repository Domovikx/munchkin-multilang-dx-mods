import { describe, expect, it } from "vitest";
import { LANGUAGE_REGISTRY } from "@munchkin-multilang/core";
import {
  DEFAULT_LOCALE,
  LOCALE_CODES,
  TRANSLATION_LOCALES,
  UI_LOCALES,
  detectLocale,
  isLocaleCode,
  isRtl,
  isTranslationLocale,
  localeEntry,
  localeScript,
  matchLocaleTag,
  resolveLocale,
  textDirection,
} from "./locales.js";

describe("locales registry", () => {
  it("has exactly the 23 locales of LANGUAGE_REGISTRY in registry order", () => {
    expect(LOCALE_CODES).toHaveLength(23);
    expect(LOCALE_CODES).toEqual(LANGUAGE_REGISTRY.map((entry) => entry.code));
    expect(UI_LOCALES).toBe(LANGUAGE_REGISTRY);
    expect(new Set(LOCALE_CODES).size).toBe(23);
  });

  it("includes all 16 game locales and 7 candidates (including he)", () => {
    expect(LOCALE_CODES).toEqual([
      "en",
      "zh-CN",
      "ru",
      "es",
      "pt-BR",
      "de",
      "fr",
      "ja",
      "pl",
      "ko",
      "tr",
      "zh-TW",
      "uk",
      "it",
      "cs",
      "pt",
      "sv",
      "nl",
      "da",
      "fi",
      "ca",
      "he",
      "be",
    ]);
    expect(LOCALE_CODES).toContain("he");
  });

  it("keeps the 22 translated locales = registry minus en", () => {
    expect(TRANSLATION_LOCALES).toHaveLength(22);
    expect(TRANSLATION_LOCALES).not.toContain("en");
    expect(TRANSLATION_LOCALES).toEqual(
      LANGUAGE_REGISTRY.map((entry) => entry.code).filter(
        (code) => code !== "en",
      ),
    );
  });

  it("exposes info, script and direction helpers", () => {
    expect(DEFAULT_LOCALE).toBe("en");
    expect(isLocaleCode("ru")).toBe(true);
    expect(isLocaleCode("pt-BR")).toBe(true);
    expect(isLocaleCode("xx")).toBe(false);
    expect(isTranslationLocale("he")).toBe(true);
    expect(isTranslationLocale("en")).toBe(false);
    expect(localeEntry("ja")?.nativeLabel).toBe("日本語");
    expect(localeScript("ko")).toBe("cjk-ko");
    expect(localeScript("he")).toBe("hebrew");
    expect(isRtl("he")).toBe(true);
    expect(isRtl("en")).toBe(false);
    expect(textDirection("he")).toBe("rtl");
    expect(textDirection("de")).toBe("ltr");
  });
});

describe("locale matching", () => {
  it("matches exact codes, locale tags and common aliases", () => {
    expect(matchLocaleTag("pt-BR")).toBe("pt-BR");
    expect(matchLocaleTag("pt_BR")).toBe("pt-BR");
    expect(matchLocaleTag("pt-PT")).toBe("pt");
    expect(matchLocaleTag("zh-Hans")).toBe("zh-CN");
    expect(matchLocaleTag("zh_Hant_TW")).toBe("zh-TW");
    expect(matchLocaleTag("de-AT")).toBe("de");
    expect(matchLocaleTag("ru-RU")).toBe("ru");
    expect(matchLocaleTag("iw-IL")).toBe("he");
    expect(matchLocaleTag("fr-CA")).toBe("fr");
    expect(matchLocaleTag("xx-YY")).toBeNull();
    expect(matchLocaleTag("")).toBeNull();
    expect(matchLocaleTag(null)).toBeNull();
  });

  it("resolves the first known tag and falls back to en", () => {
    expect(resolveLocale(["xx-YY", "pl-PL", "de"])).toBe("pl");
    expect(resolveLocale(["zz-ZZ"], "ru")).toBe("ru");
    expect(resolveLocale("ja-JP")).toBe("ja");
    expect(resolveLocale(null)).toBe("en");
  });

  it("detects locale from navigator languages when available", () => {
    const original = globalThis.navigator;
    Object.defineProperty(globalThis, "navigator", {
      value: { languages: ["cs-CZ", "en-US"], language: "cs-CZ" },
      configurable: true,
      writable: true,
    });
    try {
      expect(detectLocale()).toBe("cs");
    } finally {
      Object.defineProperty(globalThis, "navigator", {
        value: original,
        configurable: true,
        writable: true,
      });
    }
  });
});
