import * as stylex from "@stylexjs/stylex";
import { focusRing, reducedMotion } from "@munchkin-multilang/ui/tokens.stylex";
import { useSiteI18n } from "../i18n/i18n";
import { useDeepLinkAttempt } from "../lib/use-deep-link-attempt";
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
 * Browsers cannot confirm a custom-scheme launch, so the click shows an
 * immediate status, and if the page keeps focus (or regains it) the fallback
 * points back to step 1 and a retry.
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
  const hintId = `${installTestId}-hint`;
  const statusId = `${installTestId}-status`;
  const { phase, showFallback, handleClick } = useDeepLinkAttempt(installHref);
  const statusText =
    phase === "pending" || phase === "left"
      ? t(
          "Opening the manager… If the browser asks for confirmation, choose “Open”.",
        )
      : phase === "fallback"
        ? t(
            "Nothing opened? Click “{download}” (step 1), run the downloaded file once, then click this button again. You can also install from the manager window itself.",
            { download: t("Download the manager") },
          )
        : null;

  return (
    <div {...stylex.props(styles.flow, fullWidth && styles.flowFull)}>
      <a
        href={managerUrl}
        download={managerAsset}
        data-testid={downloadTestId}
        data-step="1"
        data-attention={showFallback ? "true" : undefined}
        {...stylex.props(
          styles.action,
          styles.primary,
          showFallback && styles.primaryAttention,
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
        aria-describedby={`${hintId} ${statusId}`}
        onClick={handleClick}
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
      <p
        id={statusId}
        role="status"
        aria-live="polite"
        aria-atomic="true"
        data-testid={`${installTestId}-status`}
        {...stylex.props(
          styles.status,
          statusText !== null && styles.statusVisible,
        )}
      >
        {statusText}
      </p>
      <p
        id={hintId}
        data-testid={`${installTestId}-hint`}
        {...stylex.props(styles.hint)}
      >
        {t(
          "Run the downloaded manager once — after that this button opens it and starts the install.",
        )}
      </p>
    </div>
  );
}
