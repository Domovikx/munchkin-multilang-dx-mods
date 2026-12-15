import * as stylex from "@stylexjs/stylex";
import { radii } from "@munchkin-multilang/ui/tokens.stylex";

export const styles = stylex.create({
  flag: {
    display: "block",
    flexShrink: 0,
    objectFit: "cover",
    borderRadius: radii.pill,
    borderWidth: "1px",
    borderStyle: "solid",
    borderColor: "rgba(243, 232, 210, 0.28)",
  },
});
