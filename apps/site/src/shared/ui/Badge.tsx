import type { ReactNode } from "react";
import * as stylex from "@stylexjs/stylex";
import { styles } from "./Badge.styles";

export type BadgeTone = "neutral" | "accent" | "teal" | "success";

export interface BadgeProps {
  readonly children: ReactNode;
  readonly tone?: BadgeTone;
}

export function Badge({ children, tone = "neutral" }: BadgeProps) {
  return <span {...stylex.props(styles.badge, styles[tone])}>{children}</span>;
}
