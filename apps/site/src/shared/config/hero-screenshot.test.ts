import { describe, expect, it } from "vitest";
import { heroScreenshotForLocale } from "./hero-screenshot";
import type { SiteScreenshot } from "./site.types";

const shot = (id: string): SiteScreenshot => ({
  id,
  file: `docs/${id}.jpg`,
  width: 1280,
  height: 720,
});

describe("hero screenshot per locale", () => {
  const shots = [
    shot("main-menu-ru"),
    shot("main-menu-zh-cn"),
    shot("main-menu-ja"),
    shot("main-menu-de"),
  ];

  it("shows the localized main menu where a screenshot exists", () => {
    expect(heroScreenshotForLocale(shots, "ru")?.id).toBe("main-menu-ru");
    expect(heroScreenshotForLocale(shots, "zh-CN")?.id).toBe("main-menu-zh-cn");
    expect(heroScreenshotForLocale(shots, "ja")?.id).toBe("main-menu-ja");
    expect(heroScreenshotForLocale(shots, "de")?.id).toBe("main-menu-de");
  });

  it("falls back to the first screenshot for other locales", () => {
    expect(heroScreenshotForLocale(shots, "fr")?.id).toBe("main-menu-ru");
    expect(heroScreenshotForLocale(shots, "zh-TW")?.id).toBe("main-menu-ru");
  });

  it("falls back when the mapped screenshot is missing or the list is empty", () => {
    expect(heroScreenshotForLocale([shot("main-menu-ru")], "de")?.id).toBe(
      "main-menu-ru",
    );
    expect(heroScreenshotForLocale([], "de")).toBeNull();
  });
});
