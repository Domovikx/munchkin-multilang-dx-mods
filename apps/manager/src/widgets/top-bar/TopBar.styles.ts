import * as stylex from "@stylexjs/stylex";
import {
  colors,
  fonts,
  fontSizes,
  fontWeights,
  lineHeights,
  radii,
  sizes,
  spacing,
  focusRing,
  reducedMotion,
} from "@munchkin-multilang/ui/tokens.stylex";

export const styles = stylex.create({
  header: {
    display: "flex",
    alignItems: "flex-start",
    justifyContent: "space-between",
    gap: spacing.xl,
    flexWrap: "wrap",
    paddingBottom: spacing.lg,
    borderBottomWidth: sizes.borderWidth,
    borderBottomStyle: "solid",
    borderBottomColor: colors.border,
  },
  brand: {
    display: "flex",
    flexDirection: "column",
    gap: spacing.xs,
    minWidth: 0,
  },
  title: {
    margin: 0,
    fontFamily: fonts.title,
    fontSize: fontSizes.xxxl,
    fontWeight: fontWeights.regular,
    lineHeight: lineHeights.tight,
    color: colors.text,
    letterSpacing: "0.01em",
  },
  accent: {
    color: colors.teal,
  },
  subtitle: {
    margin: 0,
    fontFamily: fonts.ui,
    fontSize: fontSizes.sm,
    color: colors.textMuted,
    lineHeight: lineHeights.normal,
  },
  author: {
    color: colors.teal,
    fontWeight: fontWeights.semibold,
  },
  controls: {
    display: "flex",
    alignItems: "center",
    gap: spacing.sm,
    flexWrap: "wrap",
  },
  linkButton: {
    display: "inline-flex",
    alignItems: "center",
    gap: spacing.xs,
    minHeight: sizes.tapTarget,
    paddingInline: spacing.md,
    paddingBlock: spacing.xs,
    borderRadius: radii.md,
    borderWidth: sizes.borderWidth,
    borderStyle: "solid",
    borderColor: colors.border,
    backgroundColor: colors.bgElevated,
    color: colors.textMuted,
    fontFamily: fonts.ui,
    fontSize: fontSizes.sm,
    fontWeight: fontWeights.semibold,
    textDecorationLine: "none",
    cursor: "pointer",
    transitionDuration: "120ms",
    transitionProperty: "border-color, color, background-color",
    transitionTimingFunction: "cubic-bezier(0.2, 0, 0, 1)",
    ":hover": {
      borderColor: colors.teal,
      color: colors.text,
      backgroundColor: colors.bgRaised,
    },
  },
});

export const focusable = focusRing.ring;
export const motionSafe = reducedMotion.safe;
