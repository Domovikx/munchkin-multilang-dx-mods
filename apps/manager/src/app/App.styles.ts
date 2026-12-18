import * as stylex from "@stylexjs/stylex";
import {
  colors,
  fonts,
  fontSizes,
  lineHeights,
  sizes,
  spacing,
} from "@munchkin-multilang/ui/tokens.stylex";

export const styles = stylex.create({
  page: {
    minHeight: "100vh",
    display: "flex",
    justifyContent: "center",
    paddingInline: spacing.lg,
    paddingTop: spacing.xl,
    paddingBottom: spacing.xxl,
  },
  shell: {
    width: "100%",
    maxWidth: sizes.contentMax,
    display: "flex",
    flexDirection: "column",
    gap: spacing.xl,
  },
  main: {
    display: "flex",
    flexDirection: "column",
    gap: spacing.xl,
  },
  columns: {
    display: "grid",
    gridTemplateColumns: "minmax(0, 1.15fr) minmax(0, 0.85fr)",
    gap: spacing.lg,
    alignItems: "start",
    "@media (max-width: 900px)": {
      gridTemplateColumns: "minmax(0, 1fr)",
    },
  },
  column: {
    display: "flex",
    flexDirection: "column",
    gap: spacing.lg,
    minWidth: 0,
  },
  footer: {
    marginTop: spacing.sm,
    paddingTop: spacing.lg,
    borderTopWidth: sizes.borderWidth,
    borderTopStyle: "solid",
    borderTopColor: colors.border,
    display: "flex",
    flexDirection: "column",
    gap: spacing.xs,
  },
  footerText: {
    margin: 0,
    fontFamily: fonts.ui,
    fontSize: fontSizes.xs,
    lineHeight: lineHeights.relaxed,
    color: colors.textSubtle,
    textAlign: "center",
  },
});
