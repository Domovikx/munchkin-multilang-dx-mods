import type { ReactNode } from "react";
import * as stylex from "@stylexjs/stylex";
import { styles } from "./Container.styles";

export interface ContainerProps {
  readonly children: ReactNode;
  readonly id?: string;
}

export function Container({ children, id }: ContainerProps) {
  return (
    <div id={id} {...stylex.props(styles.container)}>
      {children}
    </div>
  );
}
