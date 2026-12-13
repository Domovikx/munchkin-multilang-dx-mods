import { describe, expect, it } from "vitest";
import {
  LANGUAGES,
  formatPercent,
  isSupportedGameBuild,
  languageByCode,
  selectableLanguages,
  type UpdateManifest,
} from "./index.js";

describe("LANGUAGES", () => {
  it("contains 11 selectable locales and 5 project/table-only ones", () => {
    expect(LANGUAGES).toHaveLength(16);
    expect(selectableLanguages()).toHaveLength(11);
    expect(
      LANGUAGES.filter((language) => !language.selectable).map(
        (language) => language.code,
      ),
    ).toEqual(["be", "ko", "pt-PT", "uk", "zh-TW"]);
  });

  it("keeps Belarusian as a project language without a game slot", () => {
    const be = languageByCode("be");
    expect(be?.locale).toBe("be-BY");
    expect(be?.selectable).toBe(false);
    expect(be?.status).toBe("target");
  });

  it("finds a language by code", () => {
    expect(languageByCode("ru")?.nativeLabel).toBe("Русский");
    expect(languageByCode("xx")).toBeUndefined();
  });
});

describe("formatPercent", () => {
  it("clamps and formats", () => {
    expect(formatPercent(0)).toBe("0.0%");
    expect(formatPercent(0.089)).toBe("8.9%");
    expect(formatPercent(1.5)).toBe("100.0%");
  });
});

describe("isSupportedGameBuild", () => {
  const manifest: UpdateManifest = {
    schemaVersion: 1,
    modVersion: "0.1.0",
    gameBuildMin: "22200000",
    gameBuildMax: "22299999",
    languages: ["ru"],
    files: [],
  };

  it("accepts builds in range", () => {
    expect(isSupportedGameBuild("22202510", manifest)).toBe(true);
  });

  it("rejects builds outside range or garbage", () => {
    expect(isSupportedGameBuild("22199999", manifest)).toBe(false);
    expect(isSupportedGameBuild("not-a-build", manifest)).toBe(false);
  });
});
