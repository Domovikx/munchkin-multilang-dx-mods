/**
 * Local UI assets (flags and OFL fonts) shipped inside @munchkin-multilang/ui.
 * No CDN/Google Fonts requests, no game fonts or textures.
 *
 * Two ways to reference a flag:
 * 1. `flagAssetUrl("ru")` — bundle-aware URL via `new URL("...", import.meta.url)`.
 *    Vite fingerprints the SVG into the app's `dist/assets` and prefixes the
 *    configured `base` (GitHub Pages project path) automatically.
 * 2. `flagUrl("ru", baseUrl)` — explicit path `${baseUrl}flags/ru.svg` when the
 *    app copies `packages/ui/assets/flags/*.svg` into its `public/flags/`.
 *    Defaults to `import.meta.env.BASE_URL` (or "/" outside Vite).
 */
import type { LocaleCode } from "./locales.js";

export const FLAG_ASSET_URLS: Readonly<Record<LocaleCode, string>> = {
  en: new URL("../assets/flags/en.svg", import.meta.url).href,
  ru: new URL("../assets/flags/ru.svg", import.meta.url).href,
  be: new URL("../assets/flags/be.svg", import.meta.url).href,
  pl: new URL("../assets/flags/pl.svg", import.meta.url).href,
  it: new URL("../assets/flags/it.svg", import.meta.url).href,
  cs: new URL("../assets/flags/cs.svg", import.meta.url).href,
  ja: new URL("../assets/flags/ja.svg", import.meta.url).href,
  "zh-CN": new URL("../assets/flags/zh-CN.svg", import.meta.url).href,
  de: new URL("../assets/flags/de.svg", import.meta.url).href,
  fr: new URL("../assets/flags/fr.svg", import.meta.url).href,
  es: new URL("../assets/flags/es.svg", import.meta.url).href,
  tr: new URL("../assets/flags/tr.svg", import.meta.url).href,
  ko: new URL("../assets/flags/ko.svg", import.meta.url).href,
  pt: new URL("../assets/flags/pt.svg", import.meta.url).href,
  uk: new URL("../assets/flags/uk.svg", import.meta.url).href,
  "zh-TW": new URL("../assets/flags/zh-TW.svg", import.meta.url).href,
  "pt-BR": new URL("../assets/flags/pt-BR.svg", import.meta.url).href,
  nl: new URL("../assets/flags/nl.svg", import.meta.url).href,
  sv: new URL("../assets/flags/sv.svg", import.meta.url).href,
  da: new URL("../assets/flags/da.svg", import.meta.url).href,
  fi: new URL("../assets/flags/fi.svg", import.meta.url).href,
  he: new URL("../assets/flags/he.svg", import.meta.url).href,
  ca: new URL("../assets/flags/ca.svg", import.meta.url).href,
};

export const FONT_FILES = {
  alegreya: "Alegreya.ttf",
  yesevaOne: "YesevaOne-Regular.ttf",
  ptSans: "PTSans-Regular.ttf",
  notoSerifHebrew: "NotoSerifHebrew.ttf",
  notoSerifJP: "NotoSerifJP.ttf",
  notoSerifKR: "NotoSerifKR.ttf",
  notoSerifSC: "NotoSerifSC.ttf",
  notoSerifTC: "NotoSerifTC.ttf",
} as const;

export type FontFileKey = keyof typeof FONT_FILES;

export const FONT_ASSET_URLS: Readonly<Record<FontFileKey, string>> = {
  alegreya: new URL("../assets/fonts/Alegreya.ttf", import.meta.url).href,
  yesevaOne: new URL("../assets/fonts/YesevaOne-Regular.ttf", import.meta.url)
    .href,
  ptSans: new URL("../assets/fonts/PTSans-Regular.ttf", import.meta.url).href,
  notoSerifHebrew: new URL(
    "../assets/fonts/NotoSerifHebrew.ttf",
    import.meta.url,
  ).href,
  notoSerifJP: new URL("../assets/fonts/NotoSerifJP.ttf", import.meta.url).href,
  notoSerifKR: new URL("../assets/fonts/NotoSerifKR.ttf", import.meta.url).href,
  notoSerifSC: new URL("../assets/fonts/NotoSerifSC.ttf", import.meta.url).href,
  notoSerifTC: new URL("../assets/fonts/NotoSerifTC.ttf", import.meta.url).href,
};

function defaultBaseUrl(): string {
  // Direct `import.meta.env` access lets Vite substitute BASE_URL at build time;
  // outside Vite (Node tests) env is undefined and we fall back to "/".
  const env = import.meta.env as { readonly BASE_URL?: string } | undefined;
  return env?.BASE_URL ?? "/";
}

export function joinBaseUrl(baseUrl: string, path: string): string {
  const base = baseUrl.length > 0 ? baseUrl : "/";
  const prefix = base.endsWith("/") ? base : `${base}/`;
  return `${prefix}${path.replace(/^\/+/, "")}`;
}

/** File name of the flag SVG for a locale, e.g. `ru.svg`. */
export function flagFileName(code: LocaleCode): string {
  return `${code}.svg`;
}

/** Bundler-resolved flag URL (works with Vite `base` automatically). */
export function flagAssetUrl(code: LocaleCode): string {
  return FLAG_ASSET_URLS[code];
}

/**
 * Public-path flag URL: `${baseUrl}flags/<code>.svg`.
 * Pass `import.meta.env.BASE_URL` explicitly or rely on the Vite default.
 */
export function flagUrl(
  code: LocaleCode,
  baseUrl: string = defaultBaseUrl(),
): string {
  return joinBaseUrl(baseUrl, `flags/${flagFileName(code)}`);
}

/** Bundler-resolved font URL (prefer importing `@munchkin-multilang/ui/fonts.css`). */
export function fontAssetUrl(key: FontFileKey): string {
  return FONT_ASSET_URLS[key];
}
