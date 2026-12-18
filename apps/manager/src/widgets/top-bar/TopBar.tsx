import type { ReactNode } from "react";
import * as stylex from "@stylexjs/stylex";
import { GITHUB_URL, SUPPORT_URL } from "../../shared/config/links";
import { useI18n } from "../../shared/i18n";
import { IconExternal } from "../../shared/ui/icons";
import { rootTestId, testId } from "../../shared/ui/testid";
import { styles, focusable, motionSafe } from "./TopBar.styles";

export const ROOT = "TopBar";

export interface TopBarProps {
  readonly onOpenUrl: (url: string) => void;
  readonly children?: ReactNode;
}

export function TopBar({ onOpenUrl, children }: TopBarProps) {
  const { t } = useI18n();
  return (
    <header {...rootTestId(ROOT)} {...stylex.props(styles.header)}>
      <div {...stylex.props(styles.brand)}>
        <h1 {...stylex.props(styles.title)}>
          Munchkin <span {...stylex.props(styles.accent)}>Multilang</span>
        </h1>
        <p {...stylex.props(styles.subtitle)}>
          {t("Fan translation manager")} ·{" "}
          <span {...stylex.props(styles.author)}>DomovikX</span>
        </p>
      </div>
      <div {...stylex.props(styles.controls)}>
        <button
          type="button"
          {...stylex.props(styles.linkButton, focusable, motionSafe)}
          data-testid={testId(ROOT, "github")}
          onClick={() => onOpenUrl(GITHUB_URL)}
        >
          GitHub
          <IconExternal size={15} />
        </button>
        <button
          type="button"
          {...stylex.props(styles.linkButton, focusable, motionSafe)}
          data-testid={testId(ROOT, "support")}
          onClick={() => onOpenUrl(SUPPORT_URL)}
        >
          {t("Support")}
          <IconExternal size={15} />
        </button>
        {children}
      </div>
    </header>
  );
}
