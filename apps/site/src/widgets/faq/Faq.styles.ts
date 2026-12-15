import * as stylex from "@stylexjs/stylex";
import {
  colors,
  fontSizes,
  fontWeights,
  lineHeights,
  radii,
  sizes,
  spacing,
} from "@munchkin-multilang/ui/tokens.stylex";

export const styles = stylex.create({
  section: {
    paddingBlock: "clamp(48px, 7vw, 88px)",
    borderBottomWidth: 1,
    borderBottomStyle: "solid",
    borderBottomColor: colors.border,
  },
  list: {
    display: "flex",
    flexDirection: "column",
    gap: spacing.md,
  },
  item: {
    borderRadius: radii.lg,
    borderWidth: 1,
    borderStyle: "solid",
    borderColor: colors.border,
    backgroundColor: colors.bgElevated,
    overflow: "hidden",
  },
  heading: {
    margin: 0,
    fontFamily: "var(--site-font-body, serif)",
    fontSize: fontSizes.lg,
    fontWeight: fontWeights.semibold,
  },
  trigger: {
    display: "flex",
    alignItems: "center",
    justifyContent: "space-between",
    gap: spacing.lg,
    width: "100%",
    minHeight: sizes.tapTargetLarge,
    paddingBlock: spacing.lg,
    paddingInline: spacing.xl,
    borderWidth: 0,
    backgroundColor: "transparent",
    color: colors.text,
    fontFamily: "var(--site-font-body, serif)",
    fontSize: fontSizes.lg,
    fontWeight: fontWeights.semibold,
    lineHeight: lineHeights.snug,
    textAlign: "start",
    cursor: "pointer",
    ":hover": {
      backgroundColor: colors.bgRaised,
    },
  },
  chevron: {
    display: "inline-flex",
    flexShrink: 0,
    color: colors.accentText,
    transitionProperty: "transform",
    transitionDuration: "150ms",
  },
  chevronOpen: {
    transform: "rotate(180deg)",
  },
  answer: {
    margin: 0,
    paddingInline: spacing.xl,
    paddingBottom: spacing.xl,
    fontFamily: "var(--site-font-body, serif)",
    fontSize: fontSizes.md,
    lineHeight: lineHeights.relaxed,
    color: colors.textMuted,
  },
});
