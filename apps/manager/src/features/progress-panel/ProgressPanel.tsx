import * as stylex from "@stylexjs/stylex";
import type { ProgressEvent } from "../../shared/api/types";
import {
  operationLabelKey,
  progressEventLabel,
  progressFraction,
  type OperationKind,
} from "../../core/flow";
import { useI18n } from "../../shared/i18n";
import { rootTestId, testId } from "../../shared/ui/testid";
import { styles, motionSafe } from "./ProgressPanel.styles";

export const ROOT = "ProgressPanel";

export interface ProgressPanelProps {
  readonly kind: OperationKind;
  readonly progress: ProgressEvent | null;
}

export function ProgressPanel({ kind, progress }: ProgressPanelProps) {
  const { t } = useI18n();
  const hasKnownTotal = progress !== null && progress.total > 0;
  const percent = hasKnownTotal ? progressFraction(progress) : null;
  const label = progress
    ? progressEventLabel(progress)
    : operationLabelKey(kind);
  const rounded = percent === null ? 0 : Math.round(percent);
  const message =
    progress?.path ??
    (hasKnownTotal
      ? t("Progress: {done} of {total}", {
          done: progress.current,
          total: progress.total,
        })
      : (progress?.message ?? null));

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
    </section>
  );
}
