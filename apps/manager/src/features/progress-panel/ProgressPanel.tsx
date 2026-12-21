import { useEffect, useRef, useState } from "react";
import * as stylex from "@stylexjs/stylex";
import type { ProgressEvent } from "../../shared/api/types";
import {
  operationLabelKey,
  progressEventLabel,
  progressFraction,
  type OperationKind,
} from "../../core/flow";
import { useI18n } from "../../shared/i18n";
import {
  formatBytes,
  formatEta,
  updateDownloadRate,
  type DownloadRateState,
} from "../../shared/lib/format";
import { rootTestId, testId } from "../../shared/ui/testid";
import { styles, motionSafe } from "./ProgressPanel.styles";

export const ROOT = "ProgressPanel";

export interface ProgressPanelProps {
  readonly kind: OperationKind;
  readonly progress: ProgressEvent | null;
}

export function ProgressPanel({ kind, progress }: ProgressPanelProps) {
  const { t } = useI18n();
  const [rate, setRate] = useState<DownloadRateState | null>(null);
  const rateRef = useRef<DownloadRateState | null>(null);
  const hasKnownTotal = progress !== null && progress.total > 0;
  const percent = hasKnownTotal ? progressFraction(progress) : null;
  const label = progress
    ? progressEventLabel(progress)
    : operationLabelKey(kind);
  const rounded = percent === null ? 0 : Math.round(percent);
  const isDownload = progress?.phase === "download";

  useEffect(() => {
    if (!progress || progress.phase !== "download") {
      rateRef.current = null;
      setRate(null);
      return;
    }
    const next = updateDownloadRate(rateRef.current, progress, Date.now());
    rateRef.current = next;
    setRate(next);
  }, [progress]);

  const message = hasKnownTotal
    ? t("Progress: {done} of {total}", {
        done: isDownload ? formatBytes(progress.current) : progress.current,
        total: isDownload ? formatBytes(progress.total) : progress.total,
      })
    : (progress?.message ?? null);
  const eta =
    isDownload &&
    rate &&
    rate.bytesPerSecond > 0 &&
    progress.current < progress.total
      ? formatEta(rate.etaSeconds)
      : null;
  const speed =
    eta !== null && isDownload && rate
      ? t("Download speed: {speed}/s · {eta} left", {
          speed: formatBytes(rate.bytesPerSecond),
          eta,
        })
      : null;

  return (
    <section
      {...rootTestId(ROOT)}
      {...stylex.props(styles.panel)}
      aria-live="polite"
    >
      <div {...stylex.props(styles.head)}>
        <p {...stylex.props(styles.label)}>{t(label)}</p>
        {percent !== null ? (
          <span {...stylex.props(styles.percent)}>{`${rounded}%`}</span>
        ) : null}
      </div>
      <div
        {...stylex.props(styles.track)}
        role="progressbar"
        aria-label={t(label)}
        aria-valuemin={0}
        aria-valuemax={100}
        {...(percent !== null ? { "aria-valuenow": rounded } : {})}
      >
        {percent !== null ? (
          <div
            {...stylex.props(styles.fill, motionSafe)}
            style={{ width: `${percent}%` }}
            data-testid={testId(ROOT, "fill")}
          />
        ) : (
          <div
            {...stylex.props(styles.fill, styles.fillIndeterminate, motionSafe)}
            data-testid={testId(ROOT, "fill")}
          />
        )}
      </div>
      {message ? (
        <p {...stylex.props(styles.meta)} data-testid={testId(ROOT, "message")}>
          {message}
        </p>
      ) : null}
      {speed ? (
        <p {...stylex.props(styles.rate)} data-testid={testId(ROOT, "rate")}>
          {speed}
        </p>
      ) : null}
    </section>
  );
}
