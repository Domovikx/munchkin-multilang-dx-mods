import * as stylex from "@stylexjs/stylex";
import {
  colors,
  fontSizes,
  fontWeights,
  lineHeights,
  radii,
  spacing,
} from "@munchkin-multilang/ui/tokens.stylex";

export const styles = stylex.create({
  section: {
    paddingBlock: "clamp(40px, 6vw, 72px)",
    borderBottomWidth: 1,
    borderBottomStyle: "solid",
    borderBottomColor: colors.border,
  },
  grid: {
    display: "flex",
    flexWrap: "wrap",
    gap: spacing.sm,
  },
  card: {
    display: "inline-flex",
    alignItems: "center",
    gap: spacing.sm,
    paddingBlock: spacing.sm,
    paddingInline: spacing.md,
    borderRadius: radii.pill,
    borderWidth: 1,
    borderStyle: "solid",
    borderColor: colors.border,
    backgroundColor: colors.bgElevated,
    minWidth: 0,
  },
  nativeName: {
    fontFamily: "var(--site-font-body, serif)",
    fontSize: fontSizes.md,
    fontWeight: fontWeights.semibold,
    lineHeight: lineHeights.snug,
    color: colors.text,
    overflowWrap: "anywhere",
  },
});
