import { useEffect, useState } from "react";
import * as stylex from "@stylexjs/stylex";
import { focusRing, reducedMotion } from "@munchkin-multilang/ui/tokens.stylex";
import { useSiteI18n } from "../i18n/i18n";
import {
  markManagerDownloaded,
  readManagerDownload,
  subscribeManagerDownload,
} from "../lib/manager-download";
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
 * Two-step manager flow: step 1 downloads the portable manager, step 2 is an
 * honest instruction — the browser cannot run an .exe, so installation
 * happens inside the manager after the user opens it once. The step-1 label
 * always stays a working download link ("Download again" after the first
 * download), so a deleted file can be fetched again in one click.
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
  const [downloaded, setDownloaded] = useState(false);

  useEffect(() => {
    const sync = () =>
      setDownloaded(readManagerDownload(managerAsset) !== null);
    sync();
    return subscribeManagerDownload(sync);
  }, [managerAsset]);

  return (
    <div {...stylex.props(styles.flow, fullWidth && styles.flowFull)}>
      {downloaded ? (
        <p
          role="status"
          data-testid={`${downloadTestId}-status`}
          {...stylex.props(styles.downloadedNote)}
        >
          <span aria-hidden="true" {...stylex.props(styles.downloadedIcon)}>
            <Icon name="check" size={16} />
          </span>
          {t("Manager downloaded. Open it from Downloads and run it once.")}
        </p>
      ) : null}
      <a
        href={managerUrl}
        download={managerAsset}
        onClick={() => markManagerDownloaded(managerAsset)}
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
        <span {...stylex.props(styles.label)}>
          {downloaded ? t("Download again") : downloadLabel}
        </span>
        <span aria-hidden="true" {...stylex.props(styles.trailingIcon)}>
          <Icon name={downloaded ? "refresh" : "download"} size={20} />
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
