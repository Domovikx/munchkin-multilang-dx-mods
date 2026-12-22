import * as stylex from "@stylexjs/stylex";
import { focusRing, reducedMotion } from "@munchkin-multilang/ui/tokens.stylex";
import { useSiteI18n } from "../i18n/i18n";
import { Icon } from "./icons";
import { styles } from "./ManagerInstallSteps.styles";

export interface ManagerInstallStepsProps {
  readonly managerUrl: string;
  readonly managerAsset: string;
  readonly downloadLabel: string;
  readonly installLabel: string;
  readonly downloadTestId: string;
  readonly installTestId: string;
  readonly fullWidth?: boolean;
}

/**
 * Two-step manager flow: step 1 is a plain, unlimited download link; step 2
 * is an instruction (the browser cannot run the downloaded .exe, install
 * happens inside the manager). No client-side "already downloaded" state is
 * kept: a web page cannot see the Downloads folder, so pretending to know
 * whether the file still exists only created false states.
 */
export function ManagerInstallSteps({
  managerUrl,
  managerAsset,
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
      <div
        data-testid={installTestId}
        data-step="2"
        {...stylex.props(styles.instruction)}
      >
        <span
          aria-hidden="true"
          {...stylex.props(styles.badge, styles.badgeSecondary)}
        >
          2
        </span>
        <span {...stylex.props(styles.instructionBody)}>
          <span {...stylex.props(styles.instructionLabel)}>{installLabel}</span>
          <span
            data-testid={`${installTestId}-hint`}
            {...stylex.props(styles.instructionHint)}
          >
            {t(
              "Run the downloaded manager and click “Install translation” in the manager.",
            )}
          </span>
        </span>
      </div>
    </div>
  );
}
