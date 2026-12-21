import { useEffect, useState, type MouseEvent } from "react";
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
  readonly installHref: string;
  readonly onInstallClick: () => void;
  readonly downloadLabel: string;
  readonly installLabel: string;
  readonly downloadTestId: string;
  readonly installTestId: string;
  readonly fullWidth?: boolean;
}

/**
 * Two-step manager flow: step 1 downloads the portable manager once, step 2
 * opens it through the custom protocol. The browser cannot inspect the real
 * Downloads folder; a per-asset localStorage marker shows the user that the
 * file was already downloaded and prevents accidental duplicate copies.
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
  const { t } = useSiteI18n();
  const [downloaded, setDownloaded] = useState(false);

  useEffect(() => {
    const sync = () =>
      setDownloaded(readManagerDownload(managerAsset) !== null);
    sync();
    return subscribeManagerDownload(sync);
  }, [managerAsset]);

  const onDownloadClick = (event: MouseEvent<HTMLAnchorElement>) => {
    if (readManagerDownload(managerAsset)) {
      event.preventDefault();
      return;
    }
    markManagerDownloaded(managerAsset);
  };

  const rememberRedownload = () => {
    markManagerDownloaded(managerAsset);
  };

  return (
    <div {...stylex.props(styles.flow, fullWidth && styles.flowFull)}>
      <a
        href={managerUrl}
        download={managerAsset}
        onClick={onDownloadClick}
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
      {downloaded ? (
        <div
          role="status"
          data-testid={`${downloadTestId}-status`}
          {...stylex.props(styles.downloaded)}
        >
          <p {...stylex.props(styles.downloadedText)}>
            <span aria-hidden="true" {...stylex.props(styles.downloadedIcon)}>
              <Icon name="check" size={16} />
            </span>
            <span>
              {t(
                "Downloaded: {asset} — no need to download it again. Open it from Downloads and run it once, then click step 2.",
                { asset: managerAsset },
              )}
            </span>
          </p>
          <a
            href={managerUrl}
            download={managerAsset}
            onClick={rememberRedownload}
            data-testid={`${downloadTestId}-again`}
            {...stylex.props(
              styles.downloadAgain,
              focusRing.ring,
              reducedMotion.safe,
            )}
          >
            {t("Download again")}
          </a>
        </div>
      ) : null}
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
