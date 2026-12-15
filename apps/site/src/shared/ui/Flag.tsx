import * as stylex from "@stylexjs/stylex";
import { flagAssetUrl } from "@munchkin-multilang/ui/assets";
import type { LocaleCode } from "@munchkin-multilang/ui/locales";
import { styles } from "./Flag.styles";

export interface FlagProps {
  readonly code: LocaleCode;
  readonly size?: number;
}

/** Local SVG flag from `@munchkin-multilang/ui`, bundled with the app base. */
export function Flag({ code, size = 24 }: FlagProps) {
  return (
    <img
      {...stylex.props(styles.flag)}
      src={flagAssetUrl(code)}
      width={size}
      height={size}
      style={{ width: size, height: size }}
      alt=""
      aria-hidden="true"
      loading="lazy"
      decoding="async"
    />
  );
}
