import { describe, expect, it } from "vitest";
import { LOCALE_CODES } from "@munchkin-multilang/ui/locales";
import { normalizeLocale } from "./locale";

describe("locale normalization", () => {
  it("keeps registry codes and normalizes case/region variants", () => {
    for (const code of LOCALE_CODES) {
      expect(normalizeLocale(code)).toBe(code);
    }
    expect(normalizeLocale("zh-cn")).toBe("zh-CN");
    expect(normalizeLocale("PT-br")).toBe("pt-BR");
    expect(normalizeLocale("de-DE")).toBe("de");
    expect(normalizeLocale("he")).toBe("he");
  });

  it("falls back to English for unknown or missing values", () => {
    expect(normalizeLocale(undefined)).toBe("en");
    expect(normalizeLocale("")).toBe("en");
    expect(normalizeLocale("xx-YY")).toBe("en");
  });
});
