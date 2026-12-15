import * as stylex from "@stylexjs/stylex";
import {
  colors,
  fontSizes,
  lineHeights,
  radii,
  spacing,
} from "@munchkin-multilang/ui/tokens.stylex";

export const styles = stylex.create({
  section: {
    paddingBlock: "clamp(48px, 7vw, 88px)",
    backgroundColor: colors.bgElevated,
    borderBottomWidth: 1,
    borderBottomStyle: "solid",
    borderBottomColor: colors.border,
  },
  gallery: {
    display: "grid",
    gridTemplateColumns: "minmax(0, 1fr)",
    gap: spacing.xl,
    "@media (min-width: 820px)": {
      gridTemplateColumns: "repeat(2, minmax(0, 1fr))",
    },
  },
  figure: {
    margin: 0,
    borderRadius: radii.lg,
    borderWidth: 1,
    borderStyle: "solid",
    borderColor: colors.border,
    backgroundColor: colors.bg,
    overflow: "hidden",
    minWidth: 0,
  },
  img: {
    display: "block",
    width: "100%",
    height: "auto",
  },
  caption: {
    paddingBlock: spacing.md,
    paddingInline: spacing.lg,
    fontFamily: "var(--site-font-ui, sans-serif)",
    fontSize: fontSizes.md,
    lineHeight: lineHeights.normal,
    color: colors.textMuted,
  },
});
