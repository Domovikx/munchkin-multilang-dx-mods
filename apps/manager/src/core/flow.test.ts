import { describe, expect, it } from "vitest";
import type {
  InstallReport,
  ManifestLanguage,
  ProgressEvent,
  ReleaseManifest,
  StatusInfo,
  UninstallReport,
  VerifyReport,
} from "../shared/api/types";
import {
  actionLabelKey,
  activeLanguageDisplay,
  availableLanguages,
  buildInstallLog,
  buildUninstallLog,
  buildVerifyLog,
  compatibilityKey,
  errorActions,
  isLanguageAvailable,
  languageDisplay,
  nextMenuIndex,
  operationLabelKey,
  progressEventLabel,
  progressFraction,
  progressPhaseKey,
  reportHasChanges,
  resolveSelectedLanguage,
} from "./flow";

function manifestWith(codes: readonly string[]): ReleaseManifest {
  return {
    schemaVersion: 1,
    tag: "v2026.12.15-1430",
    gameBuildMin: "22202510",
    gameBuildMax: "22202510",
    mainArchive: {
      url: "releases/download/v2026.12.15-1430/main.7z",
      size: 10,
      sha256: "a".repeat(64),
    },
    manager: {
      asset: "MunchkinMultilang-Manager-v2026.12.15-1430.exe",
      version: "2026.12.15-t1430",
    },
    languages: codes.map<ManifestLanguage>((code) => ({
      code,
      lines: 3071,
      translated: 100,
    })),
    notes: "test",
  };
}

function status(overrides: Partial<StatusInfo> = {}): StatusInfo {
  return {
    detected: true,
    gamePath: "C:/Game",
    gameBuildId: "22202510",
    installed: true,
    modVersion: "v2026.12.14-1200",
    modTag: "v2026.12.14-1200",
    language: "de",
    configuredLanguage: "de",
    installedLanguages: ["de", "ru"],
    translatedLines: 2850,
    totalLines: 3071,
    runtimeLoaded: false,
    runtimePresent: true,
    installManifestValid: true,
    ...overrides,
  };
}

describe("language selection flow", () => {
  it("keeps only manifest languages in registry order", () => {
    const manifest = manifestWith(["ja", "ru", "de"]);
    expect(availableLanguages(manifest).map((entry) => entry.code)).toEqual([
      "ru",
      "de",
      "ja",
    ]);
    expect(availableLanguages(null)).toEqual([]);
    expect(isLanguageAvailable("ru", manifest)).toBe(true);
    expect(isLanguageAvailable("fr", manifest)).toBe(false);
    expect(isLanguageAvailable(null, manifest)).toBe(false);
  });

  it("resolves selected language with sensible fallbacks", () => {
    const manifest = manifestWith(["ru", "de", "ja"]);
    expect(resolveSelectedLanguage("auto", null, null, manifest)).toBe("auto");
    expect(resolveSelectedLanguage("ja", null, status(), manifest)).toBe("ja");
    expect(resolveSelectedLanguage("fr", "pl", status(), manifest)).toBe("de");
    expect(
      resolveSelectedLanguage(
        null,
        null,
        status({
          configuredLanguage: null,
          language: null,
          installedLanguages: [],
        }),
        manifest,
      ),
    ).toBe("ru");
    expect(resolveSelectedLanguage(null, null, null, manifest)).toBe("ru");
    expect(resolveSelectedLanguage(null, null, null, null)).toBe("zh-CN");
    const installedOnly = status({ language: "de", configuredLanguage: null });
    expect(resolveSelectedLanguage(null, null, installedOnly, null)).toBe("de");
  });

  it("exposes display info for registry and unknown codes", () => {
    expect(languageDisplay("ru").nativeLabel).toBe("Русский");
    expect(languageDisplay("xx").nativeLabel).toBe("xx");
    expect(activeLanguageDisplay("de")).toBe("Deutsch (de)");
    expect(activeLanguageDisplay("zh-CN")).toBe("简体中文 (zh-CN)");
    expect(activeLanguageDisplay("xx")).toBe("xx");
  });
});

describe("labels and progress", () => {
  it("maps compatibility and phases to catalog keys", () => {
    expect(compatibilityKey("compatible")).toBe("Compatible");
    expect(compatibilityKey("incompatible")).toBe("Incompatible build");
    expect(compatibilityKey("unknown")).toBe("Unknown build");
    expect(progressPhaseKey("download")).toBe("Downloading…");
    expect(progressPhaseKey("extract")).toBe("Extracting…");
    expect(progressPhaseKey("install")).toBe("Installing…");
    expect(progressPhaseKey("verify")).toBe("Verifying files…");
    expect(progressPhaseKey("uninstall")).toBe("Removing files…");
    expect(progressPhaseKey("other")).toBe("Preparing payload…");
    expect(operationLabelKey("detect")).toBe("Finding your game…");
    expect(operationLabelKey("check-update")).toBe("Searching for updates…");
    expect(operationLabelKey("verify")).toBe("Verifying files…");
    expect(
      progressEventLabel({
        phase: "extract",
        current: 1,
        total: 2,
        percent: 50,
      }),
    ).toBe("Extracting…");
  });

  it("computes progress fractions", () => {
    const event: ProgressEvent = {
      phase: "download",
      current: 25,
      total: 100,
      percent: 25,
    };
    expect(progressFraction(event)).toBe(25);
    expect(
      progressFraction({
        phase: "download",
        current: 0,
        total: 0,
        percent: 40,
      }),
    ).toBe(40);
    expect(progressFraction(null)).toBe(0);
  });

  it("navigates the language menu with the keyboard", () => {
    expect(nextMenuIndex(0, "ArrowDown", 23)).toBe(1);
    expect(nextMenuIndex(22, "ArrowDown", 23)).toBe(0);
    expect(nextMenuIndex(0, "ArrowUp", 23)).toBe(22);
    expect(nextMenuIndex(1, "ArrowUp", 23)).toBe(0);
    expect(nextMenuIndex(5, "Home", 23)).toBe(0);
    expect(nextMenuIndex(5, "End", 23)).toBe(22);
    expect(nextMenuIndex(5, "x", 23)).toBe(5);
    expect(nextMenuIndex(0, "ArrowDown", 0)).toBe(-1);
  });
});

describe("error actions", () => {
  it("suggests concrete actions per error code", () => {
    expect(errorActions("game_not_found")).toEqual(["retry", "open-log"]);
    expect(errorActions("network_error")).toContain("offline");
    expect(errorActions("network_error")).toContain("retry");
    expect(errorActions("incompatible_build")[0]).toBe("install-anyway");
    expect(errorActions("file_locked")).toEqual(["retry", "open-log"]);
    expect(errorActions("hash_mismatch")).toContain("offline");
    expect(errorActions("purge_refused")).toContain("dismiss");
    expect(errorActions("unknown_thing")).toContain("retry");
    expect(actionLabelKey("retry")).toBe("Retry");
    expect(actionLabelKey("offline")).toBe("Use offline payload");
    expect(actionLabelKey("install-anyway")).toBe("Install anyway");
    expect(actionLabelKey("select-folder")).toBe("Select folder");
  });
});

describe("log builders", () => {
  const installBase: InstallReport = {
    dryRun: false,
    gameDir: "C:/Game",
    language: "ru",
    tag: "v2026.12.15-1430",
    copied: ["a", "b"],
    updated: ["c"],
    unchanged: ["d"],
    removed: ["e"],
    skipped: [],
    warnings: [],
    log: [],
  };

  it("builds install/update logs and handles dry-run", () => {
    const entries = buildInstallLog(installBase);
    expect(entries.map((entry) => entry.key)).toEqual([
      "Installed: {count} files",
      "Updated: {count} files",
      "Removed: {count} files",
    ]);
    expect(entries[0]?.vars).toEqual({ count: 2 });
    const dry = buildInstallLog({
      ...installBase,
      dryRun: true,
      copied: [],
      updated: [],
      removed: [],
    });
    expect(dry).toEqual([
      { kind: "info", key: "Dry run finished: no files were changed." },
    ]);
    const noop = buildInstallLog({
      ...installBase,
      copied: [],
      updated: [],
      removed: [],
    });
    expect(noop).toEqual([{ kind: "info", key: "Operation finished." }]);
    expect(reportHasChanges(installBase)).toBe(true);
    expect(
      reportHasChanges({
        ...installBase,
        copied: [],
        updated: [],
        removed: [],
      }),
    ).toBe(false);
  });

  it("builds verify logs with path details", () => {
    const ok: VerifyReport = {
      ok: true,
      installed: true,
      tag: "v1",
      checked: 8,
      missing: [],
      modified: [],
      unlisted: [],
      log: [],
    };
    expect(buildVerifyLog(ok)[0]).toEqual({
      kind: "success",
      key: "Integrity check passed",
      detailLines: undefined,
    });
    const failed: VerifyReport = {
      ...ok,
      ok: false,
      modified: ["languages/ru.txt"],
      unlisted: ["extra.bin"],
    };
    const failedLog = buildVerifyLog(failed);
    expect(failedLog[0]?.key).toBe("Integrity check failed");
    expect(failedLog[0]?.detailLines).toEqual([
      { key: "Modified: {paths}", vars: { paths: "languages/ru.txt" } },
      { key: "Unlisted: {paths}", vars: { paths: "extra.bin" } },
    ]);
  });

  it("builds uninstall logs", () => {
    const report: UninstallReport = {
      dryRun: false,
      gameDir: "C:/Game",
      removed: ["BepInEx/plugins/MunchkinMultilang"],
      kept: ["BepInEx"],
      log: [],
    };
    expect(buildUninstallLog(report)[0]?.key).toBe("Mod removed");
    expect(buildUninstallLog({ ...report, dryRun: true })[0]?.key).toBe(
      "Dry run finished: no files were changed.",
    );
    expect(buildUninstallLog({ ...report, removed: [] })[0]?.key).toBe(
      "Operation finished.",
    );
  });
});
