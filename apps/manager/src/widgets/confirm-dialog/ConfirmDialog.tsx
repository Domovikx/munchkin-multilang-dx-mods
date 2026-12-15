import { useEffect, useId, useRef } from "react";
import * as stylex from "@stylexjs/stylex";
import { useI18n } from "../../shared/i18n";
import { rootTestId, testId } from "../../shared/ui/testid";
import { styles, focusable, motionSafe } from "./ConfirmDialog.styles";

export const ROOT = "ConfirmDialog";

export interface ConfirmDialogProps {
  readonly open: boolean;
  readonly purge: boolean;
  readonly busy: boolean;
  readonly onPurgeChange: (value: boolean) => void;
  readonly onCancel: () => void;
  readonly onConfirm: () => void;
}

export function ConfirmDialog({
  open,
  purge,
  busy,
  onPurgeChange,
  onCancel,
  onConfirm,
}: ConfirmDialogProps) {
  const { t } = useI18n();
  const titleId = useId();
  const dialogRef = useRef<HTMLDivElement>(null);
  const cancelRef = useRef<HTMLButtonElement>(null);
  const restoreRef = useRef<HTMLElement | null>(null);

  useEffect(() => {
    if (!open) return;
    restoreRef.current = document.activeElement as HTMLElement | null;
    cancelRef.current?.focus();
    return () => {
      restoreRef.current?.focus?.();
    };
  }, [open]);

  if (!open) return null;

  const onKeyDown = (event: React.KeyboardEvent<HTMLDivElement>) => {
    if (event.key === "Escape") {
      event.preventDefault();
      if (!busy) onCancel();
      return;
    }
    if (event.key !== "Tab") return;
    const root = dialogRef.current;
    if (!root) return;
    const focusable = Array.from(
      root.querySelectorAll<HTMLElement>(
        'button:not([disabled]), input:not([disabled]), [tabindex]:not([tabindex="-1"])',
      ),
    );
    if (focusable.length === 0) return;
    const first = focusable[0]!;
    const last = focusable[focusable.length - 1]!;
    const active = document.activeElement as HTMLElement | null;
    if (event.shiftKey) {
      if (active === first || !root.contains(active)) {
        event.preventDefault();
        last.focus();
      }
    } else if (active === last) {
      event.preventDefault();
      first.focus();
    }
  };

  return (
    <div
      {...stylex.props(styles.overlay)}
      onMouseDown={(event) => {
        if (event.target === event.currentTarget && !busy) onCancel();
      }}
    >
      <div
        ref={dialogRef}
        {...rootTestId(ROOT)}
        {...stylex.props(styles.dialog)}
        role="dialog"
        aria-modal="true"
        aria-labelledby={titleId}
        onKeyDown={onKeyDown}
      >
        <h2 id={titleId} {...stylex.props(styles.title)}>
          {t("Confirm uninstall")}
        </h2>
        <p {...stylex.props(styles.message)}>
          {t("Remove the mod from this game installation?")}
        </p>
        <div {...stylex.props(styles.option)}>
          <label {...stylex.props(styles.checkbox)}>
            <input
              type="checkbox"
              {...stylex.props(styles.checkboxInput, focusable)}
              data-testid={testId(ROOT, "purge")}
              checked={purge}
              onChange={(event) => onPurgeChange(event.target.checked)}
              disabled={busy}
            />
            {t("Uninstall with BepInEx")}
          </label>
          <p {...stylex.props(styles.hint)}>
            {t(
              "Remove BepInEx and its loader files when no other plugins are present.",
            )}
          </p>
          {!purge ? (
            <p {...stylex.props(styles.hint)}>{t("Keep BepInEx (default)")}</p>
          ) : null}
        </div>
        <div {...stylex.props(styles.buttons)}>
          <button
            ref={cancelRef}
            type="button"
            {...stylex.props(styles.button, focusable, motionSafe)}
            data-testid={testId(ROOT, "cancel")}
            onClick={onCancel}
            disabled={busy}
          >
            {t("Cancel")}
          </button>
          <button
            type="button"
            {...stylex.props(
              styles.button,
              styles.buttonDanger,
              focusable,
              motionSafe,
            )}
            data-testid={testId(ROOT, "confirm")}
            onClick={onConfirm}
            disabled={busy}
          >
            {t("Confirm")}
          </button>
        </div>
      </div>
    </div>
  );
}
