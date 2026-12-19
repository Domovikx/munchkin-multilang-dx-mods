/**
 * Local UI assets (flags and OFL fonts) shipped inside @munchkin-multilang/ui.
 * No CDN/Google Fonts requests, no game fonts or textures.
 *
 * Flag helpers live in `flags.ts` and are re-exported here for compatibility;
 * flag-only consumers can import `@munchkin-multilang/ui/flags` directly.
 */
export * from "./flags.js";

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

/** Bundler-resolved font URL (prefer importing `@munchkin-multilang/ui/fonts.css`). */
export function fontAssetUrl(key: FontFileKey): string {
  return FONT_ASSET_URLS[key];
}
