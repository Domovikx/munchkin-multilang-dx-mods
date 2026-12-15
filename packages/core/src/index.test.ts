import { describe, expect, it } from "vitest";
import {
  CANDIDATE_LANGUAGES,
  LANGUAGES,
  LANGUAGE_REGISTRY,
  LANGUAGE_ROADMAP,
  formatPercent,
  landingLanguages,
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
    ).toEqual(["be", "ko", "pt", "uk", "zh-TW"]);
  });

  it("has a roadmap entry for every language, priorities unique", () => {
    expect(LANGUAGE_ROADMAP.map((entry) => entry.code).sort()).toEqual(
      LANGUAGES.map((language) => language.code).sort(),
    );
    const priorities = LANGUAGE_ROADMAP.filter((entry) => entry.priority > 0)
      .map((entry) => entry.priority)
      .sort((a, b) => a - b);
    expect(priorities).toEqual(
      Array.from({ length: priorities.length }, (_, i) => i + 1),
    );
  });

  it("keeps candidate languages unique and explained", () => {
    const codes = CANDIDATE_LANGUAGES.map((entry) => entry.code);
    expect(new Set(codes).size).toBe(codes.length);
    expect(codes).toEqual(["pt-BR", "nl", "sv", "da", "fi", "he", "ca"]);
    expect(
      CANDIDATE_LANGUAGES.every((entry) => entry.blocker.length > 10),
    ).toBe(true);
    expect(CANDIDATE_LANGUAGES.every((entry) => entry.wikipedia)).toBe(true);
  });

  it("orders landing languages by Steam share, fan languages last", () => {
    const order = landingLanguages().map((language) => language.code);
    expect(order[0]).toBe("en");
    expect(order[1]).toBe("zh-CN");
    expect(order.slice(0, 5)).toEqual(["en", "zh-CN", "ru", "es", "de"]);
    expect(order.at(-1)).toBe("be");
  });

  it("orders the shared registry by November 2026 Steam demand", () => {
    expect(LANGUAGE_REGISTRY.map((entry) => entry.code)).toEqual([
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
