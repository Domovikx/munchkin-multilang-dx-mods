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
  reducedMotion,
} from "@munchkin-multilang/ui/tokens.stylex";

export const styles = stylex.create({
  panel: {
    display: "flex",
    flexDirection: "column",
    gap: spacing.sm,
    padding: spacing.lg,
    borderRadius: radii.lg,
    borderWidth: sizes.borderWidth,
    borderStyle: "solid",
    borderColor: colors.border,
    backgroundColor: colors.bgElevated,
  },
  head: {
    display: "flex",
    alignItems: "center",
    justifyContent: "space-between",
    gap: spacing.md,
    flexWrap: "wrap",
  },
  label: {
    margin: 0,
    fontFamily: fonts.ui,
    fontSize: fontSizes.sm,
    fontWeight: fontWeights.semibold,
    color: colors.text,
  },
  percent: {
    fontFamily: fonts.mono,
    fontSize: fontSizes.sm,
    color: colors.teal,
  },
  track: {
    position: "relative",
    width: "100%",
    height: "10px",
    borderRadius: radii.pill,
    backgroundColor: colors.bgSunken,
    overflow: "hidden",
    borderWidth: sizes.borderWidth,
    borderStyle: "solid",
    borderColor: colors.border,
  },
  fill: {
    height: "100%",
    borderRadius: radii.pill,
    backgroundColor: colors.accent,
    transitionDuration: "180ms",
    transitionProperty: "width",
    transitionTimingFunction: "cubic-bezier(0.2, 0, 0, 1)",
  },
  fillIndeterminate: {
    width: "40%",
    animationName: "mlx-progress-slide",
    animationDuration: "1.4s",
    animationIterationCount: "infinite",
    animationTimingFunction: "ease-in-out",
  },
  meta: {
    margin: 0,
    fontFamily: fonts.mono,
    fontSize: fontSizes.xs,
    lineHeight: lineHeights.normal,
    color: colors.textSubtle,
    overflowWrap: "anywhere",
  },
  rate: {
    margin: 0,
    fontFamily: fonts.mono,
    fontSize: fontSizes.xs,
    lineHeight: lineHeights.normal,
    color: colors.teal,
    overflowWrap: "anywhere",
  },
});

export const motionSafe = reducedMotion.safe;
