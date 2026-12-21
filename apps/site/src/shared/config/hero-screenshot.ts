import type { SiteScreenshot } from "./site.types";

/** Preferred hero screenshot per UI locale; falls back to the first shot. */
const HERO_SCREENSHOT_BY_LOCALE: Readonly<Record<string, string>> = {
  ru: "main-menu-ru",
  "zh-CN": "main-menu-zh-cn",
  ja: "main-menu-ja",
  de: "main-menu-de",
};

export function heroScreenshotForLocale(
  screenshots: readonly SiteScreenshot[],
  locale: string,
): SiteScreenshot | null {
  const preferredId = HERO_SCREENSHOT_BY_LOCALE[locale];
  const preferred = preferredId
    ? screenshots.find((shot) => shot.id === preferredId)
    : undefined;
  return preferred ?? screenshots[0] ?? null;
}
