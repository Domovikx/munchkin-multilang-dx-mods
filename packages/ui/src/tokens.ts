/**
 * Raw design tokens for Munchkin Multilang.
 *
 * One dark "dungeon / parchment / teal / orange" theme in the spirit of the
 * game's settings panel (teal board, parchment text, orange highlights).
 * Hex values here are the source of truth; `tokens.stylex.ts` mirrors them as
 * StyleX variables because StyleX's `defineVars()` accepts only static values.
 * A test (`tokens.test.ts`) fails if the two files drift apart.
 *
 * Contrast (WCAG 2.1, verified in `tokens.test.ts`):
 * - body text (`text`) on all surfaces/panels: >= 5.26:1 (AA 4.5:1)
 * - secondary/muted text on base/elevated/raised: >= 6.34:1
 * - accent text (`accentText`) on dark surfaces: >= 8.66:1
 * - dark ink (`textOnAccent`) on `accent`/`accentHover`: >= 7.59:1
 * - teal/danger/success status text on dark surfaces: >= 5.17:1
 * - focus ring on all surfaces/panels and strong borders on dark: >= 3.15:1
 *   (WCAG 1.4.11 non-text contrast 3:1)
 */

import type { LocaleCode } from "./locales.js";

export const palette = {
  dungeonBlack: "#0d0a07",
  dungeon: "#14100c",
  dungeonRaised: "#1d1711",
  dungeonLight: "#2a2018",
  parchment: "#f3e8d2",
  parchmentDim: "#d6c6ab",
  parchmentMuted: "#b3a186",
  ink: "#1a130c",
  tealDeep: "#2a4c4f",
  teal: "#3b6668",
  tealBright: "#79d0cc",
  orange: "#e8933a",
  orangeBright: "#f5b25f",
  orangeDeep: "#9c5a1d",
  crimson: "#e5705f",
  crimsonDeep: "#5a201b",
  leaf: "#93d27f",
  focus: "#9be7e2",
  border: "#4d3b2b",
  borderStrong: "#846a4d",
  selection: "#2e5558",
} as const;

/** Semantic colors. StyleX apps use `colors` from `@munchkin-multilang/ui/tokens.stylex`. */
export const colors = {
  bg: palette.dungeon,
  bgElevated: palette.dungeonRaised,
  bgRaised: palette.dungeonLight,
  bgSunken: palette.dungeonBlack,
  panel: palette.tealDeep,
  panelRaised: palette.teal,
  text: palette.parchment,
  textMuted: palette.parchmentDim,
  textSubtle: palette.parchmentMuted,
  textOnAccent: palette.ink,
  textOnLight: palette.ink,
  accent: palette.orange,
  accentHover: palette.orangeBright,
  accentPressed: palette.orangeDeep,
  accentText: palette.orangeBright,
  link: palette.orangeBright,
  teal: palette.tealBright,
  tealSurface: palette.tealDeep,
  danger: palette.crimson,
  dangerSurface: palette.crimsonDeep,
  success: palette.leaf,
  focusRing: palette.focus,
  border: palette.border,
  borderStrong: palette.borderStrong,
  selection: palette.selection,
  overlay: "rgba(8, 5, 3, 0.72)",
} as const;

export type ColorToken = keyof typeof colors;

const SERIF_FALLBACK = 'Georgia, "Times New Roman", serif';
const SANS_FALLBACK = '"Segoe UI", system-ui, sans-serif';

const LATIN = '"Alegreya"';
const CYRILLIC = '"Alegreya"';

function serifStack(primary: string, scriptFallback: string): string {
  return `${primary}, ${scriptFallback}, ${SERIF_FALLBACK}`;
}

const CJK_FALLBACKS = [
  '"Noto Serif SC"',
  '"Noto Serif TC"',
  '"Noto Serif JP"',
  '"Noto Serif KR"',
  '"Noto Serif Hebrew"',
].join(", ");

/** Generic stacks used by StyleX tokens. */
export const fontFamilies = {
  body: serifStack(LATIN, CJK_FALLBACKS),
  title: serifStack('"Yeseva One"', `"Alegreya", ${CJK_FALLBACKS}`),
  ui: `"PT Sans", "Alegreya", ${CJK_FALLBACKS}, ${SANS_FALLBACK}`,
  bodyJa: serifStack(LATIN, '"Noto Serif JP", "Noto Serif CJK JP"'),
  bodyZhCn: serifStack(LATIN, '"Noto Serif SC", "Noto Serif CJK SC"'),
  bodyZhTw: serifStack(LATIN, '"Noto Serif TC", "Noto Serif CJK TC"'),
  bodyKo: serifStack(LATIN, '"Noto Serif KR", "Noto Serif CJK KR"'),
  bodyHe: serifStack(LATIN, '"Noto Serif Hebrew"'),
  mono: 'ui-monospace, "Cascadia Mono", Consolas, monospace',
} as const;

export type FontFamilyToken = keyof typeof fontFamilies;

/**
 * Pick the body/title/ui stack for a locale so CJK and Hebrew glyphs resolve
 * to the right regional Noto Serif subset instead of another script's glyphs.
 */
export function fontFamilyForLocale(
  locale: LocaleCode,
  role: "body" | "title" | "ui" = "body",
): string {
  const primary =
    role === "title"
      ? '"Yeseva One", "Alegreya"'
      : role === "ui"
        ? '"PT Sans", "Alegreya"'
        : LATIN;

  switch (locale) {
    case "ja":
      return `${primary}, "Noto Serif JP", "Noto Serif CJK JP", ${SERIF_FALLBACK}`;
    case "zh-CN":
      return `${primary}, "Noto Serif SC", "Noto Serif CJK SC", ${SERIF_FALLBACK}`;
    case "zh-TW":
      return `${primary}, "Noto Serif TC", "Noto Serif CJK TC", ${SERIF_FALLBACK}`;
    case "ko":
      return `${primary}, "Noto Serif KR", "Noto Serif CJK KR", ${SERIF_FALLBACK}`;
    case "he":
      return `${primary}, "Noto Serif Hebrew", ${SERIF_FALLBACK}`;
    case "ru":
    case "be":
    case "uk":
      return role === "ui"
        ? `${CYRILLIC}, "PT Sans", "Noto Serif SC", "Noto Serif TC", "Noto Serif JP", "Noto Serif KR", "Noto Serif Hebrew", ${SANS_FALLBACK}`
        : `${primary}, "Noto Serif SC", "Noto Serif TC", "Noto Serif JP", "Noto Serif KR", "Noto Serif Hebrew", ${SERIF_FALLBACK}`;
    default:
      return role === "ui"
        ? `${primary}, "Noto Serif SC", "Noto Serif TC", "Noto Serif JP", "Noto Serif KR", "Noto Serif Hebrew", ${SANS_FALLBACK}`
        : `${primary}, "Noto Serif SC", "Noto Serif TC", "Noto Serif JP", "Noto Serif KR", "Noto Serif Hebrew", ${SERIF_FALLBACK}`;
  }
}

export const fontSizes = {
  xs: "12px",
  sm: "14px",
  md: "16px",
  lg: "18px",
  xl: "22px",
  xxl: "28px",
  xxxl: "36px",
  display: "48px",
  hero: "64px",
} as const;

export const fontWeights = {
  regular: "400",
  medium: "500",
  semibold: "600",
  bold: "700",
} as const;

export const lineHeights = {
  tight: "1.15",
  snug: "1.3",
  normal: "1.5",
  relaxed: "1.65",
  loose: "1.8",
} as const;

export const radii = {
  none: "0px",
  sm: "4px",
  md: "8px",
  lg: "14px",
  xl: "20px",
  pill: "999px",
} as const;

export const spacing = {
  none: "0px",
  xxs: "2px",
  xs: "4px",
  sm: "8px",
  md: "12px",
  lg: "16px",
  xl: "24px",
  xxl: "32px",
  xxxl: "48px",
  huge: "64px",
} as const;

export const sizes = {
  /** Minimum clickable target (WCAG 2.5.8 asks for >= 24px; our floor is 40px). */
  tapTarget: "40px",
  tapTargetLarge: "48px",
  controlHeight: "40px",
  borderWidth: "1px",
  borderWidthStrong: "2px",
  focusWidth: "3px",
  focusOffset: "2px",
  contentMax: "1120px",
  proseMax: "68ch",
  flagSm: "20px",
  flagMd: "24px",
  iconSm: "16px",
  iconMd: "24px",
} as const;

export const motion = {
  durationFast: "120ms",
  durationBase: "180ms",
  durationSlow: "280ms",
  easing: "cubic-bezier(0.2, 0, 0, 1)",
} as const;

export const shadows = {
  none: "none",
  focus: "0 0 0 3px rgba(155, 231, 226, 0.45)",
  raised: "0 8px 24px rgba(0, 0, 0, 0.45)",
  popover: "0 12px 32px rgba(0, 0, 0, 0.55)",
} as const;
