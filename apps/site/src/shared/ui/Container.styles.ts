import * as stylex from "@stylexjs/stylex";
import { sizes } from "@munchkin-multilang/ui/tokens.stylex";

export const styles = stylex.create({
  container: {
    width: "100%",
    maxWidth: sizes.contentMax,
    marginInline: "auto",
    paddingInline: "clamp(16px, 4vw, 32px)",
    boxSizing: "border-box",
  },
});
