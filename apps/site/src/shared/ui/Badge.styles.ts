import * as stylex from "@stylexjs/stylex";
import {
  colors,
  fontSizes,
  fontWeights,
  radii,
  spacing,
} from "@munchkin-multilang/ui/tokens.stylex";

export const styles = stylex.create({
  badge: {
    display: "inline-flex",
    alignItems: "center",
    gap: spacing.xs,
    paddingBlock: spacing.xs,
    paddingInline: spacing.md,
    borderRadius: radii.pill,
    borderWidth: "1px",
    borderStyle: "solid",
    fontFamily: "var(--site-font-ui, sans-serif)",
    fontSize: fontSizes.sm,
    fontWeight: fontWeights.semibold,
    lineHeight: 1.25,
    whiteSpace: "nowrap",
  },
  neutral: {
    backgroundColor: colors.bgRaised,
    borderColor: colors.border,
    color: colors.textMuted,
  },
  accent: {
    backgroundColor: "rgba(232, 147, 58, 0.16)",
    borderColor: colors.accent,
    color: colors.accentText,
  },
  teal: {
    backgroundColor: colors.tealSurface,
    borderColor: colors.teal,
    color: colors.text,
  },
  success: {
    backgroundColor: "rgba(147, 210, 127, 0.14)",
    borderColor: colors.success,
    color: colors.success,
  },
});
