import { useEffect, useState } from "react";
import * as stylex from "@stylexjs/stylex";
import type {
  StatusInfo,
  UpdateCheck,
  VerifyReport,
} from "../../shared/api/types";
import type { OperationKind } from "../../core/flow";
import { useI18n } from "../../shared/i18n";
import {
  IconAlert,
  IconCheck,
  IconDownload,
  IconFolder,
  IconPlay,
  IconRefresh,
  IconShield,
  IconTrash,
} from "../../shared/ui/icons";
import { rootTestId, testId } from "../../shared/ui/testid";
import { styles, focusable, motionSafe } from "./ActionPanel.styles";

export const ROOT = "ActionPanel";

export interface ActionPanelProps {
  readonly status: StatusInfo | null;
  readonly update: UpdateCheck | null;
  readonly offlinePayloadDir: string;
  readonly dryRun: boolean;
  readonly busy: OperationKind | null;
  readonly canInstall: boolean;
  readonly primaryKind: "install" | "update";
  readonly lastVerify: VerifyReport | null;
  readonly onPrimary: () => void;
  readonly onVerify: () => void;
  readonly onUninstall: () => void;
  readonly onPlay: () => void;
  readonly onCheckUpdate: () => void;
  readonly onPayloadDirChange: (value: string) => void;
  readonly onSelectPayloadFolder: () => void;
  readonly onDryRunChange: (value: boolean) => void;
  readonly onOpenLog: () => void;
}

export function ActionPanel({
  status,
  update,
  offlinePayloadDir,
  dryRun,
  busy,
  canInstall,
  primaryKind,
  lastVerify,
  onPrimary,
  onVerify,
  onUninstall,
  onPlay,
  onCheckUpdate,
  onPayloadDirChange,
  onSelectPayloadFolder,
  onDryRunChange,
  onOpenLog,
}: ActionPanelProps) {
  const { t } = useI18n();
  const installed = status?.installed === true;
  const disabled = busy !== null;
  const installedTag = status?.modTag ?? null;
  const playPrimary = installed && !(update?.updateAvailable === true);
  const verifyPaths = lastVerify
    ? [...lastVerify.missing, ...lastVerify.modified, ...lastVerify.unlisted]
    : [];
  const [advancedOpen, setAdvancedOpen] = useState(
    offlinePayloadDir.trim().length > 0,
  );

  useEffect(() => {
    if (offlinePayloadDir.trim().length > 0) setAdvancedOpen(true);
  }, [offlinePayloadDir]);

  return (
    <section {...rootTestId(ROOT)} {...stylex.props(styles.card)}>
      <div {...stylex.props(styles.topRow)}>
        <h2 {...stylex.props(styles.heading)}>{t("Installation")}</h2>
        {installed && update ? (
          <span
            {...stylex.props(
              styles.badge,
              update.updateAvailable ? styles.badgeWarn : styles.badgeOk,
            )}
            data-testid={testId(ROOT, "update-badge")}
          >
            {t(update.updateAvailable ? "Update available" : "Up to date")}
          </span>
        ) : null}
      </div>

      {update ? (
        <div
          {...stylex.props(styles.releaseRow)}
          data-testid={testId(ROOT, "release")}
        >
          <p {...stylex.props(styles.releaseText)}>
            {t("Latest release {tag}", { tag: update.manifest.tag })}
            {installedTag ? (
              <>
                {" · "}
                {t("Installed release {tag}", { tag: installedTag })}
              </>
            ) : null}
          </p>
        </div>
      ) : (
        <p {...stylex.props(styles.hint)}>
          {t("Download and install files from GitHub Releases.")}
        </p>
      )}
      <p
        {...stylex.props(styles.hint)}
        data-testid={testId(ROOT, "all-languages")}
      >
        {t(
          "All 22 translations are installed at once — switch the language in the game settings.",
        )}
      </p>

      <div {...stylex.props(styles.actions)}>
        <div {...stylex.props(styles.primaryRow)}>
          {playPrimary ? (
            <button
              type="button"
              {...stylex.props(
                styles.button,
                styles.buttonPrimary,
                styles.primaryGrow,
                focusable,
                motionSafe,
              )}
              data-testid={testId(ROOT, "play")}
              data-action="play"
              onClick={onPlay}
              disabled={disabled}
            >
              <IconPlay size={20} />
              {t("Play")}
            </button>
          ) : (
            <>
              <button
                type="button"
                {...stylex.props(
                  styles.button,
                  styles.buttonPrimary,
                  styles.primaryGrow,
                  focusable,
                  motionSafe,
                )}
                data-testid={testId(ROOT, "primary")}
                data-action={primaryKind}
                onClick={onPrimary}
                disabled={!canInstall}
              >
                <IconDownload size={20} />
                {t(primaryKind === "update" ? "Update mod" : "Install mod")}
              </button>

              {installed ? (
                <button
                  type="button"
                  {...stylex.props(
                    styles.button,
                    styles.buttonPlay,
                    focusable,
                    motionSafe,
                  )}
                  data-testid={testId(ROOT, "play")}
                  onClick={onPlay}
                  disabled={disabled}
                >
                  <IconPlay size={18} />
                  {t("Play")}
                </button>
              ) : null}
            </>
          )}
        </div>

        <div {...stylex.props(styles.buttonRow)}>
          <button
            type="button"
            {...stylex.props(
              styles.button,
              styles.buttonSmall,
              focusable,
              motionSafe,
            )}
            data-testid={testId(ROOT, "check-update")}
            onClick={onCheckUpdate}
            disabled={disabled || status?.detected === false}
          >
            <IconRefresh size={16} />
            {t(
              busy === "check-update"
                ? "Searching for updates…"
                : "Check for updates",
            )}
          </button>
          <button
            type="button"
            {...stylex.props(
              styles.button,
              styles.buttonSmall,
              focusable,
              motionSafe,
            )}
            data-testid={testId(ROOT, "verify")}
            onClick={onVerify}
            disabled={disabled || !installed}
          >
            <IconShield size={16} />
            {t("Verify integrity")}
          </button>
          <button
            type="button"
            {...stylex.props(
              styles.button,
              styles.buttonSmall,
              styles.buttonDanger,
              focusable,
              motionSafe,
            )}
            data-testid={testId(ROOT, "uninstall")}
            onClick={onUninstall}
            disabled={disabled || !installed}
          >
            <IconTrash size={16} />
            {t("Uninstall mod")}
          </button>
          <button
            type="button"
            {...stylex.props(
              styles.button,
              styles.buttonSmall,
              focusable,
              motionSafe,
            )}
            data-testid={testId(ROOT, "open-log")}
            onClick={onOpenLog}
          >
            {t("Open log")}
          </button>
        </div>
      </div>

      {installed && lastVerify ? (
        <div
          {...stylex.props(
            styles.verifyBox,
            lastVerify.ok ? styles.verifyOk : styles.verifyFail,
          )}
          role="status"
          data-testid={testId(ROOT, "verify-result")}
          data-ok={lastVerify.ok ? "true" : "false"}
        >
          <div {...stylex.props(styles.verifyTitleRow)}>
            {lastVerify.ok ? <IconCheck size={18} /> : <IconAlert size={18} />}
            <p {...stylex.props(styles.verifyTitle)}>
              {t(
                lastVerify.ok
                  ? "Integrity check passed"
                  : "Integrity check failed",
              )}
            </p>
          </div>
          <p {...stylex.props(styles.verifyMeta)}>
            {t("Verified: {count} files", { count: lastVerify.checked })}
          </p>
          {verifyPaths.length > 0 ? (
            <ul
              {...stylex.props(styles.verifyPaths)}
              data-testid={testId(ROOT, "verify-paths")}
            >
              {verifyPaths.map((path, index) => (
                <li key={`${path}-${index}`}>{path}</li>
              ))}
            </ul>
          ) : null}
        </div>
      ) : null}

      <details
        {...stylex.props(styles.advanced)}
        open={advancedOpen}
        data-testid={testId(ROOT, "advanced")}
        onToggle={(event) => setAdvancedOpen(event.currentTarget.open)}
      >
        <summary
          {...stylex.props(styles.summary, focusable)}
          data-testid={testId(ROOT, "advanced-toggle")}
        >
          {t("Offline payload")}
        </summary>
        <div {...stylex.props(styles.detailsBody)}>
          <label {...stylex.props(styles.fieldLabel)} htmlFor="offline-payload">
            {t("Offline payload folder")}
          </label>
          <div {...stylex.props(styles.inputRow)}>
            <input
              id="offline-payload"
              type="text"
              {...stylex.props(styles.input, focusable)}
              data-testid={testId(ROOT, "payload-input")}
              value={offlinePayloadDir}
              placeholder={"C:\\Downloads\\munchkin-payload"}
              onChange={(event) => onPayloadDirChange(event.target.value)}
              disabled={disabled}
            />
            <button
              type="button"
              {...stylex.props(
                styles.button,
                styles.buttonSmall,
                focusable,
                motionSafe,
              )}
              data-testid={testId(ROOT, "payload-browse")}
              onClick={onSelectPayloadFolder}
              disabled={disabled}
            >
              <IconFolder size={16} />
              {t("Select folder")}
            </button>
          </div>
          <p {...stylex.props(styles.hint)}>
            {t(
              "Use an already downloaded or unpacked payload instead of GitHub Releases.",
            )}{" "}
            {t("Enter the payload folder path or browse for it.")}
          </p>
          <label {...stylex.props(styles.checkbox)}>
            <input
              type="checkbox"
              {...stylex.props(styles.checkboxInput, focusable)}
              data-testid={testId(ROOT, "dry-run")}
              checked={dryRun}
              onChange={(event) => onDryRunChange(event.target.checked)}
              disabled={disabled}
            />
            {t("Check only (dry run)")}
          </label>
        </div>
      </details>
    </section>
  );
}
