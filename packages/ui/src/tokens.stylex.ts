/**
 * StyleX variables for Munchkin Multilang.
 *
 * Import as: `import { colors, fonts, spacing } from "@munchkin-multilang/ui/tokens.stylex";`
 * Values mirror `tokens.ts` (guarded by `tokens.test.ts`) because StyleX
 * `defineVars()` only accepts static literals.
 */
import * as stylex from "@stylexjs/stylex";

export const colors = stylex.defineVars({
  bg: "#14100c",
  bgElevated: "#1d1711",
  bgRaised: "#2a2018",
  bgSunken: "#0d0a07",
  panel: "#2a4c4f",
  panelRaised: "#3b6668",
  text: "#f3e8d2",
  textMuted: "#d6c6ab",
  textSubtle: "#b3a186",
  textOnAccent: "#1a130c",
  textOnLight: "#1a130c",
  accent: "#e8933a",
  accentHover: "#f5b25f",
  accentPressed: "#9c5a1d",
  accentText: "#f5b25f",
  link: "#f5b25f",
  teal: "#79d0cc",
  tealSurface: "#2a4c4f",
  danger: "#e5705f",
  dangerSurface: "#5a201b",
  success: "#93d27f",
  focusRing: "#9be7e2",
  border: "#4d3b2b",
  borderStrong: "#846a4d",
  selection: "#2e5558",
  overlay: "rgba(8, 5, 3, 0.72)",
});

export const fonts = stylex.defineVars({
  body: '"Alegreya", "Noto Serif SC", "Noto Serif TC", "Noto Serif JP", "Noto Serif KR", "Noto Serif Hebrew", Georgia, "Times New Roman", serif',
  title:
    '"Yeseva One", "Alegreya", "Noto Serif SC", "Noto Serif TC", "Noto Serif JP", "Noto Serif KR", "Noto Serif Hebrew", Georgia, "Times New Roman", serif',
  ui: '"PT Sans", "Alegreya", "Noto Serif SC", "Noto Serif TC", "Noto Serif JP", "Noto Serif KR", "Noto Serif Hebrew", "Segoe UI", system-ui, sans-serif',
  bodyJa:
    '"Alegreya", "Noto Serif JP", "Noto Serif CJK JP", Georgia, "Times New Roman", serif',
  bodyZhCn:
    '"Alegreya", "Noto Serif SC", "Noto Serif CJK SC", Georgia, "Times New Roman", serif',
  bodyZhTw:
    '"Alegreya", "Noto Serif TC", "Noto Serif CJK TC", Georgia, "Times New Roman", serif',
  bodyKo:
    '"Alegreya", "Noto Serif KR", "Noto Serif CJK KR", Georgia, "Times New Roman", serif',
  bodyHe: '"Alegreya", "Noto Serif Hebrew", Georgia, "Times New Roman", serif',
  mono: 'ui-monospace, "Cascadia Mono", Consolas, monospace',
});

export const fontSizes = stylex.defineVars({
  xs: "12px",
  sm: "14px",
  md: "16px",
  lg: "18px",
  xl: "22px",
  xxl: "28px",
  xxxl: "36px",
  display: "48px",
  hero: "64px",
});

export const fontWeights = stylex.defineVars({
  regular: "400",
  medium: "500",
  semibold: "600",
  bold: "700",
});

export const lineHeights = stylex.defineVars({
  tight: "1.15",
  snug: "1.3",
  normal: "1.5",
  relaxed: "1.65",
  loose: "1.8",
});

export const radii = stylex.defineVars({
  none: "0px",
  sm: "4px",
  md: "8px",
  lg: "14px",
  xl: "20px",
  pill: "999px",
});

export const spacing = stylex.defineVars({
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
});

export const sizes = stylex.defineVars({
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
});

export const motion = stylex.defineVars({
  durationFast: "120ms",
  durationBase: "180ms",
  durationSlow: "280ms",
  easing: "cubic-bezier(0.2, 0, 0, 1)",
});

export const shadows = stylex.defineVars({
  none: "none",
  focus: "0 0 0 3px rgba(155, 231, 226, 0.45)",
  raised: "0 8px 24px rgba(0, 0, 0, 0.45)",
  popover: "0 12px 32px rgba(0, 0, 0, 0.55)",
});

/** Shared keyboard focus ring (WCAG 2.4.7 / 2.4.11). */
export const focusRing = stylex.create({
  ring: {
    outlineStyle: "none",
    outlineWidth: sizes.focusWidth,
    outlineOffset: sizes.focusOffset,
    outlineColor: colors.focusRing,
    ":focus-visible": {
      outlineStyle: "solid",
      outlineWidth: sizes.focusWidth,
      outlineOffset: sizes.focusOffset,
      outlineColor: colors.focusRing,
    },
  },
});

/** Wrap animated/interactive transitions to honour prefers-reduced-motion. */
export const reducedMotion = stylex.create({
  safe: {
    "@media (prefers-reduced-motion: reduce)": {
      animationDuration: "0ms",
      transitionDuration: "0ms",
      scrollBehavior: "auto",
    },
  },
});
