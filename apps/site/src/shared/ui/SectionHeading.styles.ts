import * as stylex from "@stylexjs/stylex";
import {
  colors,
  fontSizes,
  fontWeights,
  lineHeights,
  spacing,
} from "@munchkin-multilang/ui/tokens.stylex";

export const styles = stylex.create({
  header: {
    display: "flex",
    flexDirection: "column",
    gap: spacing.md,
    maxWidth: "760px",
    marginBottom: spacing.xxl,
  },
  title: {
    margin: 0,
    fontFamily: "var(--site-font-title, serif)",
    fontSize: "clamp(1.75rem, 3.6vw, 2.75rem)",
    fontWeight: fontWeights.regular,
    lineHeight: lineHeights.tight,
    color: colors.text,
    letterSpacing: "0.01em",
  },
  lead: {
    margin: 0,
    fontFamily: "var(--site-font-body, serif)",
    fontSize: fontSizes.lg,
    lineHeight: lineHeights.relaxed,
    color: colors.textMuted,
  },
});
