import { useState } from "react";
import * as stylex from "@stylexjs/stylex";
import type { ApiError } from "../../shared/api/types";
import {
  errorActions,
  actionLabelKey,
  type ErrorAction,
} from "../../core/flow";
import { useI18n, localizeError } from "../../shared/i18n";
import { IconAlert } from "../../shared/ui/icons";
import { rootTestId, testId } from "../../shared/ui/testid";
import { styles, focusable, motionSafe } from "./ErrorBanner.styles";

export const ROOT = "ErrorBanner";

export interface ErrorBannerProps {
  readonly error: ApiError;
  readonly onAction: (action: ErrorAction) => void;
}

export function ErrorBanner({ error, onAction }: ErrorBannerProps) {
  const { t, locale } = useI18n();
  const [showDetails, setShowDetails] = useState(false);
  const actions = errorActions(error.code);
  const details = [
    ...(error.details ?? []),
    ...(error.path ? [error.path] : []),
  ];
  const hasDetails = true;

  return (
    <section
      {...rootTestId(ROOT)}
      {...stylex.props(styles.banner)}
      role="alert"
      aria-live="assertive"
    >
      <div {...stylex.props(styles.head)}>
        <span {...stylex.props(styles.icon)}>
          <IconAlert size={26} />
        </span>
        <div {...stylex.props(styles.body)}>
          <p {...stylex.props(styles.title)}>{t("Error")}</p>
          <p
            {...stylex.props(styles.message)}
            {...{ "data-testid": testId(ROOT, "message") }}
          >
            {localizeError(locale, error)}
          </p>
          <div {...stylex.props(styles.actions)}>
            {actions.map((action, index) => {
              const primary = index === 0;
              return (
                <button
                  key={action}
                  type="button"
                  {...stylex.props(
                    styles.button,
                    primary && styles.buttonPrimary,
                    focusable,
                    motionSafe,
                  )}
                  data-testid={testId(ROOT, `action-${action}`)}
                  data-action={action}
                  onClick={() => onAction(action)}
                >
                  {t(actionLabelKey(action))}
                </button>
              );
            })}
          </div>
          {hasDetails ? (
            <>
              <button
                type="button"
                {...stylex.props(styles.detailsToggle, focusable)}
                data-testid={testId(ROOT, "details-toggle")}
                aria-expanded={showDetails}
                onClick={() => setShowDetails((value) => !value)}
              >
                {t(showDetails ? "Hide details" : "Show details")}
              </button>
              {showDetails ? (
                <ul
                  {...stylex.props(styles.details)}
                  data-testid={testId(ROOT, "details")}
                >
                  {details.length > 0 ? (
                    details.map((line, index) => (
                      <li
                        key={`${line}-${index}`}
                        {...stylex.props(styles.detailLine)}
                      >
                        {line}
                      </li>
                    ))
                  ) : (
                    <li {...stylex.props(styles.detailLine)}>
                      {error.message}
                    </li>
                  )}
                </ul>
              ) : null}
            </>
          ) : null}
        </div>
      </div>
    </section>
  );
}
