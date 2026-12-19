import * as stylex from "@stylexjs/stylex";
import { focusRing, reducedMotion } from "@munchkin-multilang/ui/tokens.stylex";
import { Icon } from "./icons";
import { styles } from "./ManagerInstallSteps.styles";

export interface ManagerInstallStepsProps {
  readonly managerUrl: string;
  readonly managerAsset: string;
  readonly installHref: string;
  readonly onInstallClick: () => void;
  readonly downloadLabel: string;
  readonly installLabel: string;
  readonly downloadTestId: string;
  readonly installTestId: string;
  readonly fullWidth?: boolean;
}

/**
 * Two-step manager flow: step 1 downloads the portable manager, step 2 opens
 * it through the custom protocol. Manual install is intentionally not part of
 * this flow.
 */
export function ManagerInstallSteps({
  managerUrl,
  managerAsset,
  installHref,
  onInstallClick,
  downloadLabel,
  installLabel,
  downloadTestId,
  installTestId,
  fullWidth = false,
}: ManagerInstallStepsProps) {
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
        onClick={onInstallClick}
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
      </a>
    </div>
  );
}
