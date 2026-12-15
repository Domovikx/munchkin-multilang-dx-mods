import * as stylex from "@stylexjs/stylex";
import {
  colors,
  focusRing,
  fontSizes,
  fontWeights,
  radii,
  reducedMotion,
  sizes,
  spacing,
} from "@munchkin-multilang/ui/tokens.stylex";

export const styles = stylex.create({
  base: {
    display: "inline-flex",
    alignItems: "center",
    justifyContent: "center",
    gap: spacing.sm,
    minHeight: sizes.tapTargetLarge,
    paddingBlock: spacing.sm,
    paddingInline: spacing.xl,
    borderRadius: radii.md,
    borderWidth: sizes.borderWidthStrong,
    borderStyle: "solid",
    fontFamily: "var(--site-font-ui, sans-serif)",
    fontSize: fontSizes.lg,
    fontWeight: fontWeights.semibold,
    lineHeight: 1.2,
    textDecorationLine: "none",
    textAlign: "center",
    cursor: "pointer",
    transitionProperty: "background-color, border-color, color, transform",
    transitionDuration: "150ms",
    transitionTimingFunction: "ease",
    ":active": {
      transform: "translateY(1px)",
    },
  },
  primary: {
    backgroundColor: colors.accent,
    borderColor: colors.accent,
    color: colors.textOnAccent,
    ":hover": {
      backgroundColor: colors.accentHover,
      borderColor: colors.accentHover,
    },
  },
  secondary: {
    backgroundColor: colors.bgRaised,
    borderColor: colors.borderStrong,
    color: colors.text,
    ":hover": {
      backgroundColor: colors.tealSurface,
      borderColor: colors.teal,
      color: colors.text,
    },
  },
  ghost: {
    backgroundColor: "transparent",
    borderColor: "transparent",
    color: colors.link,
    paddingInline: spacing.md,
    ":hover": {
      backgroundColor: "rgba(121, 208, 204, 0.1)",
      borderColor: colors.border,
    },
  },
});

export const linkButtonStyles = {
  focusRing: focusRing.ring,
  reducedMotion: reducedMotion.safe,
};
