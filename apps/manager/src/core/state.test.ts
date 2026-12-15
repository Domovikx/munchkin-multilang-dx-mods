import { describe, expect, it } from "vitest";
import { MAX_LOG_ENTRIES } from "../shared/api/log";
import type {
  ApiError,
  GameInfo,
  ProgressEvent,
  StatusInfo,
  UpdateCheck,
  VerifyReport,
} from "../shared/api/types";
import {
  appReducer,
  canInstall,
  errorLogDraft,
  initialState,
  isInstalled,
  primaryActionKind,
  updateAvailable,
} from "./state";

const game: GameInfo = {
  detected: true,
  path: "C:/Game",
  buildId: "22202510",
  version: "1.0.4",
};

function status(overrides: Partial<StatusInfo> = {}): StatusInfo {
  return {
    detected: true,
    gamePath: "C:/Game",
    gameBuildId: "22202510",
    installed: false,
    modVersion: null,
    modTag: null,
    language: null,
    configuredLanguage: null,
    installedLanguages: [],
    translatedLines: 0,
    totalLines: 3071,
    runtimeLoaded: false,
    runtimePresent: false,
    installManifestValid: false,
    ...overrides,
  };
}

function updateCheck(tag: string, updateAvailableValue: boolean): UpdateCheck {
  return {
    manifest: {
      schemaVersion: 1,
      tag,
      gameBuildMin: "22202510",
      gameBuildMax: "22202510",
      mainArchive: {
        url: `releases/download/${tag}/main.7z`,
        size: 10,
        sha256: "a".repeat(64),
      },
      manager: {
        asset: `MunchkinMultilang-Manager-${tag}.exe`,
        version: tag.replace(/^v/, "").replace("-", "-t"),
      },
      languages: [
        { code: "ru", lines: 3071, translated: 2800 },
        { code: "de", lines: 3071, translated: 2900 },
      ],
      notes: "test",
    },
    origin: "direct",
    installed: false,
    installedTag: null,
    updateAvailable: updateAvailableValue,
    buildStatus: "compatible",
    gameBuildId: "22202510",
  };
}

describe("appReducer lifecycle", () => {
  it("starts and finishes operations, clearing progress and errors", () => {
    let state = appReducer(initialState, {
      type: "operationFailed",
      error: { code: "network_error", message: "offline" },
      context: "check-update",
    });
    expect(state.error?.code).toBe("network_error");
    expect(state.errorContext).toBe("check-update");
    expect(state.log).toHaveLength(1);
    expect(state.log[0]?.kind).toBe("error");

    state = appReducer(state, { type: "operationStarted", kind: "install" });
    expect(state.busy?.kind).toBe("install");
    expect(state.error).toBeNull();
    expect(state.progress).toBeNull();

    const event: ProgressEvent = {
      phase: "download",
      current: 5,
      total: 10,
      percent: 50,
    };
    state = appReducer(state, { type: "operationProgress", event });
    expect(state.progress).toEqual(event);

    state = appReducer(state, {
      type: "operationFinished",
      kind: "install",
      log: [
        {
          kind: "success",
          key: "Installed: {count} files",
          vars: { count: 3 },
        },
      ],
    });
    expect(state.busy).toBeNull();
    expect(state.progress).toBeNull();
    expect(state.log).toHaveLength(2);
    expect(state.log[1]?.key).toBe("Installed: {count} files");
  });

  it("ignores progress events when idle", () => {
    const next = appReducer(initialState, {
      type: "operationProgress",
      event: { phase: "download", current: 1, total: 2, percent: 50 },
    });
    expect(next.progress).toBeNull();
  });

  it("appends logs with unique ids and caps history", () => {
    let state = initialState;
    for (let index = 0; index < MAX_LOG_ENTRIES + 15; index += 1) {
      state = appReducer(state, {
        type: "logAppended",
        entries: [{ kind: "info", key: "Operation finished." }],
      });
    }
    expect(state.log).toHaveLength(MAX_LOG_ENTRIES);
    expect(state.log[0]?.id).toBe(16);
    const lastId = state.log[state.log.length - 1]?.id ?? 0;
    expect(state.nextLogId).toBe(lastId + 1);
    expect(appReducer(state, { type: "logCleared" }).log).toEqual([]);
  });

  it("stores unknown error detail as raw message", () => {
    const draft = errorLogDraft({ code: "weird", message: "raw detail" });
    expect(draft.key).toBe("Error");
    expect(draft.detail).toBe("raw detail");
  });
});

describe("state selectors and data loading", () => {
  it("loads game, status and resolves the selected language from the manifest", () => {
    const state = appReducer(initialState, {
      type: "gameLoaded",
      game,
      status: status({
        installed: true,
        language: "de",
        configuredLanguage: "de",
        installedLanguages: ["de"],
      }),
      update: updateCheck("v2026.12.15-1430", false),
      log: [
        {
          kind: "success",
          key: "Game found: {path}",
          vars: { path: game.path },
        },
      ],
    });
    expect(state.game).toEqual(game);
    expect(state.selectedLanguage).toBe("de");
    expect(state.log).toHaveLength(1);
    expect(isInstalled(state)).toBe(true);
    expect(canInstall(state)).toBe(true);
    expect(primaryActionKind(state)).toBe("install");

    let installed = appReducer(state, {
      type: "statusLoaded",
      status: status({
        installed: true,
        modVersion: "v2026.12.14-1200",
        modTag: "v2026.12.14-1200",
        language: "de",
        configuredLanguage: "de",
        installedLanguages: ["de"],
      }),
    });
    installed = appReducer(installed, {
      type: "updateLoaded",
      update: updateCheck("v2026.12.15-1430", true),
    });
    expect(updateAvailable(installed)).toBe(true);
    expect(primaryActionKind(installed)).toBe("update");

    const upToDate = appReducer(installed, {
      type: "updateLoaded",
      update: updateCheck("v2026.12.15-1430", false),
      status: status({
        installed: true,
        modVersion: "v2026.12.15-1430",
        modTag: "v2026.12.15-1430",
      }),
    });
    expect(updateAvailable(upToDate)).toBe(false);
    expect(primaryActionKind(upToDate)).toBe("install");
  });

  it("handles language, payload, dry-run, dialog, verify and log expand actions", () => {
    let state = appReducer(initialState, {
      type: "languageSelected",
      language: "ja",
    });
    state = appReducer(state, {
      type: "payloadDirChanged",
      value: "C:/Payload",
    });
    state = appReducer(state, { type: "dryRunChanged", value: true });
    state = appReducer(state, { type: "purgeChanged", value: true });
    state = appReducer(state, {
      type: "dialogChanged",
      dialog: "confirm-uninstall",
    });
    state = appReducer(state, { type: "logExpandedChanged", expanded: true });
    const report: VerifyReport = {
      ok: true,
      installed: true,
      tag: "v1",
      checked: 4,
      missing: [],
      modified: [],
      unlisted: [],
      log: [],
    };
    state = appReducer(state, { type: "verifyLoaded", report });
    expect(state.selectedLanguage).toBe("ja");
    expect(state.offlinePayloadDir).toBe("C:/Payload");
    expect(state.dryRun).toBe(true);
    expect(state.purgeBepInEx).toBe(true);
    expect(state.dialog).toBe("confirm-uninstall");
    expect(state.logExpanded).toBe(true);
    expect(state.lastVerify).toEqual(report);

    const failed: ApiError = { code: "file_locked", message: "locked" };
    state = appReducer(state, {
      type: "operationFailed",
      error: failed,
      context: "install",
    });
    expect(state.error).toEqual(failed);
    state = appReducer(state, { type: "errorCleared" });
    expect(state.error).toBeNull();
    expect(state.errorContext).toBeNull();
  });
});
