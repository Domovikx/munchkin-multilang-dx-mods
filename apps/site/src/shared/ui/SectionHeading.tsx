import * as stylex from "@stylexjs/stylex";
import { styles } from "./SectionHeading.styles";

export interface SectionHeadingProps {
  readonly title: string;
  readonly lead?: string;
}

export function SectionHeading({ title, lead }: SectionHeadingProps) {
  return (
    <header {...stylex.props(styles.header)}>
      <h2 {...stylex.props(styles.title)}>{title}</h2>
      {lead ? <p {...stylex.props(styles.lead)}>{lead}</p> : null}
    </header>
  );
}
