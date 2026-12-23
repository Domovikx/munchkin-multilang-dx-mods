import * as stylex from "@stylexjs/stylex";
import { focusRing, reducedMotion } from "@munchkin-multilang/ui/tokens.stylex";
import { useSiteI18n } from "../i18n/i18n";
import { Icon } from "./icons";
import { styles } from "./ManagerInstallSteps.styles";

export interface ManagerInstallStepsProps {
  readonly managerUrl: string;
  readonly managerAsset: string;
  readonly installHref: string;
  readonly downloadLabel: string;
  readonly installLabel: string;
  readonly downloadTestId: string;
  readonly installTestId: string;
  readonly fullWidth?: boolean;
}

/**
 * Two-step manager flow: step 1 is a plain, unlimited download link; step 2
 * is the custom-protocol deep link that opens the downloaded manager (after
 * it has been launched once to register the protocol) and starts install.
 */
export function ManagerInstallSteps({
  managerUrl,
  managerAsset,
  installHref,
  downloadLabel,
  installLabel,
  downloadTestId,
  installTestId,
  fullWidth = false,
}: ManagerInstallStepsProps) {
  const { t } = useSiteI18n();

  return (
    <div {...stylex.props(styles.flow, fullWidth && styles.flowFull)}>
      <a
        href={managerUrl}
        download={managerAsset}
        data-testid={downloadTestId}
        data-step="1"
        {...stylex.props(
          styles.action,
          styles.primary,
          focusRing.ring,
          reducedMotion.safe,
        )}
      >
        <span
          aria-hidden="true"
          {...stylex.props(styles.badge, styles.badgePrimary)}
        >
          1
        </span>
        <span {...stylex.props(styles.label)}>{downloadLabel}</span>
        <span aria-hidden="true" {...stylex.props(styles.trailingIcon)}>
          <Icon name="download" size={20} />
        </span>
      </a>
      <span aria-hidden="true" {...stylex.props(styles.connector)}>
        <Icon name="arrow-down" size={16} />
      </span>
      <a
        href={installHref}
        data-testid={installTestId}
        data-step="2"
        {...stylex.props(
          styles.action,
          styles.secondary,
          focusRing.ring,
          reducedMotion.safe,
        )}
      >
        <span
          aria-hidden="true"
          {...stylex.props(styles.badge, styles.badgeSecondary)}
        >
          2
        </span>
        <span {...stylex.props(styles.label)}>{installLabel}</span>
        <span aria-hidden="true" {...stylex.props(styles.trailingIcon)}>
          <Icon name="external" size={18} />
        </span>
      </a>
      <p data-testid={`${installTestId}-hint`} {...stylex.props(styles.hint)}>
        {t(
          "Run the downloaded manager once — after that this button opens it and starts the install.",
        )}
      </p>
    </div>
  );
}
