import type { AnchorHTMLAttributes, ReactNode } from "react";
import * as stylex from "@stylexjs/stylex";
import { Icon, type IconName } from "./icons";
import { linkButtonStyles, styles } from "./LinkButton.styles";

export type LinkButtonVariant = "primary" | "secondary" | "ghost";

export interface LinkButtonProps extends Omit<
  AnchorHTMLAttributes<HTMLAnchorElement>,
  "className"
> {
  readonly children: ReactNode;
  readonly variant?: LinkButtonVariant;
  readonly icon?: IconName;
  readonly external?: boolean;
}

export function LinkButton({
  children,
  variant = "primary",
  icon,
  external = false,
  href,
  ...rest
}: LinkButtonProps) {
  const externalProps = external
    ? { target: "_blank", rel: "noopener noreferrer" }
    : {};
  return (
    <a
      href={href}
      {...externalProps}
      {...rest}
      {...stylex.props(
        styles.base,
        styles[variant],
        linkButtonStyles.focusRing,
        linkButtonStyles.reducedMotion,
      )}
    >
      {icon ? <Icon name={icon} size={20} /> : null}
      <span>{children}</span>
      {external ? <Icon name="external" size={18} /> : null}
    </a>
  );
}
