import * as stylex from "@stylexjs/stylex";
import { colors } from "@munchkin-multilang/ui/tokens.stylex";

export const styles = stylex.create({
  root: {
    display: "flex",
    flexDirection: "column",
    minHeight: "100vh",
    backgroundColor: colors.bg,
    color: colors.text,
  },
  main: {
    flexGrow: 1,
  },
});
