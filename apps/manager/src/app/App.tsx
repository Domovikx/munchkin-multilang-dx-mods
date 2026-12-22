import { useCallback, useEffect, useReducer, useRef, useState } from "react";
import * as stylex from "@stylexjs/stylex";
import {
  detectLocale,
  isLocaleCode,
  type LocaleCode,
} from "@munchkin-multilang/ui/locales";
import type { ManagerBackend } from "../platform";
import {
  buildInstallLog,
  buildUninstallLog,
  buildVerifyLog,
  isLanguageAvailable,
  type ErrorAction,
  type OperationKind,
} from "../core/flow";
import { parseDeepLink, resolveDeepLinkLanguage } from "../core/deep-link";
import { appReducer, initialState, primaryActionKind } from "../core/state";
import { parseApiError } from "../shared/api/errors";
import type { LogEntryDraft } from "../shared/api/log";
import type { DeepLinkRequest } from "../shared/api/types";
import {
  I18nProvider,
  readStoredLocale,
  resolveUiLocale,
  useI18n,
} from "../shared/i18n";
import { rootTestId } from "../shared/ui/testid";
import { ErrorBanner } from "../features/error-banner";
import { LogPanel } from "../features/log-panel";
import { ProgressPanel } from "../features/progress-panel";
import { ActionPanel } from "../widgets/action-panel";
import { ConfirmDialog } from "../widgets/confirm-dialog";
import { GameCard } from "../widgets/game-card";
import { LanguageSwitcher } from "../widgets/language-switcher";
import { TopBar } from "../widgets/top-bar";
import { styles } from "./App.styles";

export const ROOT = "ManagerApp";

export interface AppProps {
  readonly backend: ManagerBackend;
}

export function App({ backend }: AppProps) {
  const [locale, setLocale] = useState<LocaleCode>(
    () => readStoredLocale() ?? detectLocale(),
  );
  const touchedRef = useRef<boolean>(readStoredLocale() !== null);

  useEffect(() => {
    if (touchedRef.current) return;
    let active = true;
    backend
      .getSystemLocale()
      .then((tag) => {
        if (!active || touchedRef.current) return;
        const browserTags =
          typeof navigator !== "undefined" ? (navigator.languages ?? []) : [];
        setLocale(resolveUiLocale(null, tag, browserTags));
      })
      .catch(() => {});
    return () => {
      active = false;
    };
  }, [backend]);

  const changeLocale = useCallback((next: LocaleCode) => {
    touchedRef.current = true;
    setLocale(next);
  }, []);

  return (
    <I18nProvider locale={locale} onLocaleChange={changeLocale}>
      <ManagerApp backend={backend} />
    </I18nProvider>
  );
}

function ManagerApp({ backend }: AppProps) {
  const { t, locale, setLocale } = useI18n();
  const [state, dispatch] = useReducer(appReducer, initialState);
  const stateRef = useRef(state);
  stateRef.current = state;
  const bootedRef = useRef(false);
  const deepLinkTakenRef = useRef(false);
  // Synchronous single-flight guard: stateRef updates only on render, while
  // two clicks (or a retry click) can fire before that render commits.
  const operationInFlightRef = useRef(false);
  const [pendingDeepLink, setPendingDeepLink] =
    useState<DeepLinkRequest | null>(null);

  useEffect(() => {
    const unsubscribe = backend.onProgress((event) => {
      dispatch({ type: "operationProgress", event });
    });
    return unsubscribe;
  }, [backend]);

  const handleDeepLinkUrl = useCallback((url: string) => {
    const request = parseDeepLink(url);
    if (!request) {
      console.warn("Ignoring invalid deep link", url);
      return;
    }
    // While an earlier link is pending the newest valid one wins.
    setPendingDeepLink(request);
  }, []);

  useEffect(() => {
    const unsubscribe = backend.onDeepLink(handleDeepLinkUrl);
    if (!deepLinkTakenRef.current) {
      deepLinkTakenRef.current = true;
      void backend
        .takeDeepLink()
        .then((url) => {
          if (url) handleDeepLinkUrl(url);
        })
        .catch(() => {});
    }
    return unsubscribe;
  }, [backend, handleDeepLinkUrl]);

  const refreshStatus = useCallback(async () => {
    if (!stateRef.current.game?.detected) return;
    if (operationInFlightRef.current) return;
    operationInFlightRef.current = true;
    dispatch({ type: "operationStarted", kind: "status" });
    try {
      const status = await backend.getStatus(stateRef.current.selectedLanguage);
      dispatch({ type: "statusLoaded", status });
      dispatch({ type: "operationFinished", kind: "status" });
    } catch (error) {
      dispatch({
        type: "operationFailed",
        error: parseApiError(error),
        context: "status",
      });
    } finally {
      operationInFlightRef.current = false;
    }
  }, [backend]);

  const refreshAfterChange = useCallback(
    async (language: string) => {
      try {
        const status = await backend.getStatus(language);
        dispatch({ type: "statusLoaded", status });
        try {
          const update = await backend.checkUpdate(status.language ?? language);
          dispatch({ type: "updateLoaded", update });
        } catch {
          // Update metadata may be unavailable offline; the status is enough.
        }
      } catch {
        // Keep the last known status if refresh fails after an operation.
      }
    },
    [backend],
  );

  const runDetect = useCallback(async () => {
    if (operationInFlightRef.current) return;
    operationInFlightRef.current = true;
    dispatch({ type: "operationStarted", kind: "detect" });
    try {
      const game = await backend.detectGame();
      if (!game.detected) {
        dispatch({ type: "gameLoaded", game, status: null, update: null });
        dispatch({
          type: "operationFailed",
          error: {
            code: "game_not_found",
            message: "Munchkin Digital was not found",
          },
          context: "detect",
        });
        return;
      }
      const preferred = stateRef.current.selectedLanguage;
      const status = await backend.getStatus(preferred);
      let update = null;
      let updateError: unknown = null;
      try {
        update = await backend.checkUpdate(status.language ?? preferred);
      } catch (error) {
        updateError = error;
      }
      const logs: LogEntryDraft[] = [
        {
          kind: "success",
          key: "Game found: {path}",
          vars: { path: game.path },
        },
      ];
      if (update) {
        logs.push({
          kind: "info",
          key: "Loaded release {tag}",
          vars: { tag: update.manifest.tag },
        });
      }
      dispatch({ type: "gameLoaded", game, status, update, log: logs });
      dispatch({ type: "operationFinished", kind: "detect" });
      if (updateError) {
        dispatch({
          type: "operationFailed",
          error: parseApiError(updateError),
          context: "check-update",
        });
      }
    } catch (error) {
      dispatch({
        type: "operationFailed",
        error: parseApiError(error),
        context: "detect",
      });
    } finally {
      operationInFlightRef.current = false;
    }
  }, [backend]);

  useEffect(() => {
    if (bootedRef.current) return;
    bootedRef.current = true;
    void runDetect();
  }, [runDetect]);

  // Switching the UI language also picks the initial translation language.
  // English UI keeps the startup language on auto (follows the game locale);
  // every translation is installed regardless (all 22 tables are copied).
  useEffect(() => {
    if (state.game?.detected !== true || state.busy !== null) return;
    if (locale === "en") {
      if (state.selectedLanguage !== "auto") {
        dispatch({ type: "languageSelected", language: "auto" });
      }
      return;
    }
    const manifest = state.update?.manifest ?? null;
    if (!isLanguageAvailable(locale, manifest)) return;
    if (state.selectedLanguage === locale) return;
    dispatch({ type: "languageSelected", language: locale });
  }, [
    locale,
    state.game?.detected,
    state.busy,
    state.update?.manifest,
    state.selectedLanguage,
  ]);

  const runCheckUpdate = useCallback(async () => {
    if (!stateRef.current.game?.detected) return;
    if (operationInFlightRef.current) return;
    operationInFlightRef.current = true;
    dispatch({ type: "operationStarted", kind: "check-update" });
    try {
      const update = await backend.checkUpdate(
        stateRef.current.selectedLanguage,
      );
      dispatch({
        type: "updateLoaded",
        update,
        log: [
          {
            kind: "info",
            key: "Loaded release {tag}",
            vars: { tag: update.manifest.tag },
          },
        ],
      });
      dispatch({ type: "operationFinished", kind: "check-update" });
    } catch (error) {
      dispatch({
        type: "operationFailed",
        error: parseApiError(error),
        context: "check-update",
      });
    } finally {
      operationInFlightRef.current = false;
    }
  }, [backend]);

  const runInstall = useCallback(
    async (
      kind: "install" | "update",
      force = false,
      languageOverride?: string,
    ) => {
      const current = stateRef.current;
      const language = languageOverride ?? current.selectedLanguage;
      if (!current.game?.detected || !language) return;
      if (operationInFlightRef.current) return;
      operationInFlightRef.current = true;
      if (language !== current.selectedLanguage) {
        dispatch({ type: "languageSelected", language });
      }
      dispatch({ type: "operationStarted", kind });
      const request = {
        language,
        dryRun: current.dryRun,
        payloadDir: current.offlinePayloadDir.trim() || null,
        force,
      };
      try {
        const report =
          kind === "update"
            ? await backend.updateMod(request)
            : await backend.installMod(request);
        dispatch({
          type: "operationFinished",
          kind,
          log: buildInstallLog(report),
        });
        if (!report.dryRun) {
          await refreshAfterChange(language);
        }
      } catch (error) {
        dispatch({
          type: "operationFailed",
          error: parseApiError(error),
          context: kind,
        });
      } finally {
        operationInFlightRef.current = false;
      }
    },
    [backend, refreshAfterChange],
  );

  // Apply deep links only once boot/detect/status have settled and the game
  // state is known. Waiting keeps the request pending while an operation runs;
  // the newest valid link replaces an earlier pending one.
  useEffect(() => {
    if (!pendingDeepLink) return;
    if (state.busy !== null || state.game === null) return;
    setPendingDeepLink(null);
    if (!state.game.detected) return;
    if (pendingDeepLink.action === "uninstall") {
      dispatch({ type: "dialogChanged", dialog: "confirm-uninstall" });
      return;
    }
    const language =
      pendingDeepLink.action === "install" &&
      !pendingDeepLink.lang &&
      locale === "en"
        ? "auto"
        : resolveDeepLinkLanguage(
            pendingDeepLink,
            state.update?.manifest ?? null,
            state.selectedLanguage,
          );
    const kind = primaryActionKind(state);
    if (language && isLocaleCode(language) && language !== locale) {
      setLocale(language);
    }
    void runInstall(kind, false, language ?? undefined);
  }, [pendingDeepLink, state, runInstall, locale, setLocale]);

  const runVerify = useCallback(async () => {
    if (!stateRef.current.game?.detected) return;
    if (operationInFlightRef.current) return;
    operationInFlightRef.current = true;
    dispatch({ type: "operationStarted", kind: "verify" });
    try {
      const report = await backend.verifyMod(stateRef.current.selectedLanguage);
      dispatch({ type: "verifyLoaded", report });
      dispatch({
        type: "operationFinished",
        kind: "verify",
        log: buildVerifyLog(report),
      });
    } catch (error) {
      dispatch({
        type: "operationFailed",
        error: parseApiError(error),
        context: "verify",
      });
    } finally {
      operationInFlightRef.current = false;
    }
  }, [backend]);

  const runUninstall = useCallback(async () => {
    const current = stateRef.current;
    if (!current.game?.detected) return;
    if (operationInFlightRef.current) return;
    operationInFlightRef.current = true;
    dispatch({ type: "dialogChanged", dialog: "none" });
    dispatch({ type: "operationStarted", kind: "uninstall" });
    try {
      let report;
      try {
        // Clean removal by default: also remove shared launcher files when no
        // other mods use them. If another mod is installed, keep those files
        // and remove only our mod — no technical choice for the user.
        report = await backend.uninstallMod({
          purgeBepInEx: true,
          dryRun: current.dryRun,
        });
      } catch (error) {
        const parsed = parseApiError(error);
        if (parsed.code !== "purge_refused") throw error;
        report = await backend.uninstallMod({
          purgeBepInEx: false,
          dryRun: current.dryRun,
        });
      }
      dispatch({
        type: "operationFinished",
        kind: "uninstall",
        log: buildUninstallLog(report),
      });
      dispatch({ type: "dialogChanged", dialog: "none" });
      if (!report.dryRun) {
        await refreshAfterChange(current.selectedLanguage ?? "");
      }
    } catch (error) {
      dispatch({
        type: "operationFailed",
        error: parseApiError(error),
        context: "uninstall",
      });
    } finally {
      operationInFlightRef.current = false;
    }
  }, [backend, refreshAfterChange]);

  const selectPayloadFolder = useCallback(async () => {
    try {
      const folder = await backend.selectFolder();
      if (folder) {
        dispatch({ type: "payloadDirChanged", value: folder });
        const input = document.getElementById("offline-payload");
        input?.focus();
      }
    } catch (error) {
      dispatch({
        type: "operationFailed",
        error: parseApiError(error),
        context: "status",
      });
    }
  }, [backend]);

  const openUrl = useCallback(
    async (url: string) => {
      try {
        await backend.openUrl(url);
      } catch (error) {
        dispatch({
          type: "operationFailed",
          error: parseApiError(error),
          context: "status",
        });
      }
    },
    [backend],
  );

  const playGame = useCallback(async () => {
    try {
      await backend.launchGame();
    } catch (error) {
      dispatch({
        type: "operationFailed",
        error: parseApiError(error),
        context: "status",
      });
    }
  }, [backend]);

  const openLog = useCallback(() => {
    dispatch({ type: "logExpandedChanged", expanded: true });
    const panel = document.getElementById("manager-log");
    const reduceMotion =
      typeof window !== "undefined" &&
      typeof window.matchMedia === "function" &&
      window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    panel?.scrollIntoView({
      behavior: reduceMotion ? "auto" : "smooth",
      block: "start",
    });
    panel?.focus?.();
  }, []);

  const handleErrorAction = useCallback(
    (action: ErrorAction) => {
      const current = stateRef.current;
      if (action === "dismiss") {
        dispatch({ type: "errorCleared" });
        return;
      }
      if (action === "open-log") {
        openLog();
        return;
      }
      if (action === "offline" || action === "select-folder") {
        void selectPayloadFolder();
        return;
      }
      if (action === "install-anyway") {
        if (operationInFlightRef.current || current.busy !== null) return;
        dispatch({ type: "errorCleared" });
        void runInstall(
          current.errorContext === "update" ? "update" : "install",
          true,
        );
        return;
      }
      if (operationInFlightRef.current || current.busy !== null) return;
      const context: OperationKind = current.errorContext ?? "detect";
      dispatch({ type: "errorCleared" });
      switch (context) {
        case "check-update":
          void runCheckUpdate();
          break;
        case "install":
          void runInstall("install");
          break;
        case "update":
          void runInstall("update");
          break;
        case "verify":
          void runVerify();
          break;
        case "uninstall":
          void runUninstall();
          break;
        case "status":
          void refreshStatus();
          break;
        default:
          void runDetect();
          break;
      }
    },
    [
      openLog,
      refreshStatus,
      runCheckUpdate,
      runDetect,
      runInstall,
      runUninstall,
      runVerify,
      selectPayloadFolder,
    ],
  );

  const busyKind = state.busy?.kind ?? null;
  const primaryKind = primaryActionKind(state);
  const canInstall =
    state.game?.detected === true &&
    state.busy === null &&
    state.selectedLanguage !== null;

  return (
    <div {...rootTestId(ROOT)} {...stylex.props(styles.page)}>
      <div {...stylex.props(styles.shell)}>
        <TopBar onOpenUrl={(url) => void openUrl(url)}>
          <LanguageSwitcher />
        </TopBar>
        <main {...stylex.props(styles.main)}>
          {state.error ? (
            <ErrorBanner error={state.error} onAction={handleErrorAction} />
          ) : null}
          <ActionPanel
            status={state.status}
            update={state.update}
            offlinePayloadDir={state.offlinePayloadDir}
            dryRun={state.dryRun}
            busy={busyKind}
            canInstall={canInstall}
            primaryKind={primaryKind}
            lastVerify={state.lastVerify}
            onPrimary={() => void runInstall(primaryKind)}
            onVerify={() => void runVerify()}
            onUninstall={() =>
              dispatch({
                type: "dialogChanged",
                dialog: "confirm-uninstall",
              })
            }
            onPlay={() => void playGame()}
            onCheckUpdate={() => void runCheckUpdate()}
            onPayloadDirChange={(value) =>
              dispatch({ type: "payloadDirChanged", value })
            }
            onSelectPayloadFolder={() => void selectPayloadFolder()}
            onDryRunChange={(value) =>
              dispatch({ type: "dryRunChanged", value })
            }
            onOpenLog={openLog}
          />
          {state.busy ? (
            <ProgressPanel kind={state.busy.kind} progress={state.progress} />
          ) : null}
          <GameCard
            game={state.game}
            status={state.status}
            update={state.update}
            loading={busyKind === "detect" || busyKind === "boot"}
            onRefresh={() => void refreshStatus()}
          />
          <LogPanel
            entries={state.log}
            expanded={state.logExpanded}
            onClear={() => dispatch({ type: "logCleared" })}
          />
        </main>
        <footer {...stylex.props(styles.footer)}>
          <p {...stylex.props(styles.footerText)}>
            {t(
              "Munchkin Multilang is an unofficial fan translation. Requires a purchased copy of Munchkin Digital.",
            )}
          </p>
        </footer>
      </div>
      <ConfirmDialog
        open={state.dialog === "confirm-uninstall"}
        busy={state.busy !== null}
        onCancel={() => {
          if (!state.busy) dispatch({ type: "dialogChanged", dialog: "none" });
        }}
        onConfirm={() => void runUninstall()}
      />
    </div>
  );
}
