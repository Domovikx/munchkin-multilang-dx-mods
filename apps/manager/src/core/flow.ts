import { LANGUAGE_REGISTRY } from "@munchkin-multilang/core";
import type { LogDetailLine, LogEntryDraft } from "../shared/api/log";
import type {
  BuildStatus,
  InstallReport,
  ManifestLanguage,
  ProgressEvent,
  ReleaseManifest,
  StatusInfo,
  UninstallReport,
  VerifyReport,
} from "../shared/api/types";
import type { MessageKey } from "../shared/i18n/catalog";
import { clampPercent } from "../shared/lib/format";

export type OperationKind =
  | "boot"
  | "detect"
  | "status"
  | "check-update"
  | "install"
  | "update"
  | "verify"
  | "uninstall";

export type ErrorAction =
  | "retry"
  | "select-folder"
  | "offline"
  | "open-log"
  | "install-anyway"
  | "dismiss";

const REGISTRY_ORDER: ReadonlyMap<string, number> = new Map(
  LANGUAGE_REGISTRY.map((entry, index) => [entry.code, index]),
);

function orderOf(code: string): number {
  return REGISTRY_ORDER.get(code) ?? 1000;
}

/** Languages actually included in a release manifest, in registry order. */
export function availableLanguages(
  manifest: ReleaseManifest | null | undefined,
): readonly ManifestLanguage[] {
  if (!manifest) return [];
  return [...manifest.languages].sort(
    (left, right) =>
      orderOf(left.code) - orderOf(right.code) ||
      left.code.localeCompare(right.code),
  );
}

/** Fallback language list used when no manifest is available (offline payload). */
export function fallbackLanguages(): readonly ManifestLanguage[] {
  return LANGUAGE_REGISTRY.filter((entry) => entry.code !== "en").map(
    (entry) => ({
      code: entry.code,
      lines: 3071,
      translated: 0,
    }),
  );
}

export interface LanguageDisplay {
  readonly code: string;
  readonly nativeLabel: string;
  readonly label: string;
}

export function languageDisplay(code: string): LanguageDisplay {
  const entry = LANGUAGE_REGISTRY.find((item) => item.code === code);
  return entry
    ? { code, nativeLabel: entry.nativeLabel, label: entry.label }
    : { code, nativeLabel: code, label: code };
}

/** Human-readable active language: native name plus the code (`Deutsch (de)`). */
export function activeLanguageDisplay(code: string): string {
  const display = languageDisplay(code);
  return display.nativeLabel === display.code
    ? display.code
    : `${display.nativeLabel} (${display.code})`;
}

export function isLanguageAvailable(
  code: string | null | undefined,
  manifest: ReleaseManifest | null | undefined,
): boolean {
  if (!code) return false;
  if (!manifest) return true;
  return manifest.languages.some((entry) => entry.code === code);
}

/**
 * Choose the translation language to preselect: keep the user's choice if the
 * release still includes it, otherwise prefer the installed/configured
 * language, otherwise the first language available in the manifest.
 */
export function resolveSelectedLanguage(
  preferred: string | null | undefined,
  current: string | null | undefined,
  status: StatusInfo | null,
  manifest: ReleaseManifest | null | undefined,
): string | null {
  if (preferred?.toLowerCase() === "auto") return "auto";
  const languages = availableLanguages(manifest);
  const candidates = [
    preferred,
    current,
    status?.configuredLanguage,
    status?.language,
    status?.installedLanguages[0],
  ].filter((value): value is string => Boolean(value));
  if (manifest) {
    for (const candidate of candidates) {
      if (languages.some((entry) => entry.code === candidate)) return candidate;
    }
    return languages[0]?.code ?? null;
  }
  for (const candidate of candidates) {
    if (isLanguageAvailable(candidate, manifest)) return candidate;
  }
  // No manifest (offline payload / network error): preselect the top-demand
  // non-English registry language so the user can still install from a folder.
  return LANGUAGE_REGISTRY.find((entry) => entry.code !== "en")?.code ?? null;
}

export function compatibilityKey(status: BuildStatus): MessageKey {
  switch (status) {
    case "compatible":
      return "Compatible";
    case "incompatible":
      return "Incompatible build";
    default:
      return "Unknown build";
  }
}

export function progressPhaseKey(phase: string): MessageKey {
  switch (phase) {
    case "download":
      return "Downloading…";
    case "extract":
      return "Extracting…";
    case "install":
      return "Installing…";
    case "verify":
      return "Verifying files…";
    case "uninstall":
      return "Removing files…";
    default:
      return "Preparing payload…";
  }
}

export function operationLabelKey(kind: OperationKind): MessageKey {
  switch (kind) {
    case "boot":
    case "detect":
      return "Finding your game…";
    case "status":
      return "Refresh status";
    case "check-update":
      return "Searching for updates…";
    case "install":
    case "update":
      return "Installing…";
    case "verify":
      return "Verifying files…";
    case "uninstall":
      return "Removing files…";
  }
}

export function progressEventLabel(event: ProgressEvent): MessageKey {
  if (event.phase === "download") return "Downloading…";
  if (event.phase === "extract") return "Extracting…";
  if (event.phase === "install") return "Installing…";
  if (event.phase === "verify") return "Verifying files…";
  if (event.phase === "uninstall") return "Removing files…";
  return "Preparing payload…";
}

export function progressFraction(event: ProgressEvent | null): number {
  if (!event) return 0;
  if (event.total > 0) return clampPercent((event.current / event.total) * 100);
  return clampPercent(event.percent);
}

export function buildInstallLog(
  report: InstallReport,
): readonly LogEntryDraft[] {
  if (report.dryRun) {
    return [{ kind: "info", key: "Dry run finished: no files were changed." }];
  }
  const entries: LogEntryDraft[] = [];
  if (report.copied.length > 0) {
    entries.push({
      kind: "success",
      key: "Installed: {count} files",
      vars: { count: report.copied.length },
    });
  }
  if (report.updated.length > 0) {
    entries.push({
      kind: "success",
      key: "Updated: {count} files",
      vars: { count: report.updated.length },
    });
  }
  if (report.removed.length > 0) {
    entries.push({
      kind: "info",
      key: "Removed: {count} files",
      vars: { count: report.removed.length },
    });
  }
  if (entries.length === 0) {
    entries.push({ kind: "info", key: "Operation finished." });
  }
  return entries;
}

export function buildVerifyLog(report: VerifyReport): readonly LogEntryDraft[] {
  const detailLines: LogDetailLine[] = [];
  if (report.missing.length > 0)
    detailLines.push({
      key: "Missing: {paths}",
      vars: { paths: report.missing.join(", ") },
    });
  if (report.modified.length > 0)
    detailLines.push({
      key: "Modified: {paths}",
      vars: { paths: report.modified.join(", ") },
    });
  if (report.unlisted.length > 0)
    detailLines.push({
      key: "Unlisted: {paths}",
      vars: { paths: report.unlisted.join(", ") },
    });
  return [
    {
      kind: report.ok ? "success" : "error",
      key: report.ok ? "Integrity check passed" : "Integrity check failed",
      detailLines: detailLines.length > 0 ? detailLines : undefined,
    },
    {
      kind: "info",
      key: "Verified: {count} files",
      vars: { count: report.checked },
    },
  ];
}

export function buildUninstallLog(
  report: UninstallReport,
): readonly LogEntryDraft[] {
  if (report.dryRun) {
    return [{ kind: "info", key: "Dry run finished: no files were changed." }];
  }
  if (report.removed.length > 0) {
    return [
      { kind: "success", key: "Mod removed" },
      {
        kind: "info",
        key: "Removed: {count} files",
        vars: { count: report.removed.length },
      },
    ];
  }
  return [{ kind: "info", key: "Operation finished." }];
}

/** Actions offered next to an error banner (human-readable, localized in UI). */
export function errorActions(code: string): readonly ErrorAction[] {
  switch (code) {
    case "game_not_found":
    case "not_a_game_dir":
      return ["retry", "open-log"];
    case "network_error":
    case "manifest_fetch_failed":
    case "download_failed":
    case "size_mismatch":
    case "hash_mismatch":
    case "cache_missing":
      return ["retry", "offline", "open-log"];
    case "incompatible_build":
      return ["install-anyway", "offline", "dismiss"];
    case "file_locked":
      return ["retry", "open-log"];
    case "payload_invalid":
    case "missing_plugin_dll":
    case "missing_language":
    case "archive_invalid":
    case "unsafe_path":
    case "not_whitelisted":
      return ["offline", "retry", "open-log"];
    case "io_error":
      return ["retry", "open-log"];
    case "not_installed":
    case "no_update":
      return ["retry", "dismiss"];
    default:
      return ["retry", "open-log", "dismiss"];
  }
}

export function actionLabelKey(action: ErrorAction): MessageKey {
  switch (action) {
    case "retry":
      return "Retry";
    case "select-folder":
      return "Select folder";
    case "offline":
      return "Use offline payload";
    case "open-log":
      return "Open log";
    case "install-anyway":
      return "Install anyway";
    case "dismiss":
      return "Dismiss";
  }
}

/** Keyboard navigation helper for the language menu (vertical list). */
export function nextMenuIndex(
  current: number,
  key: string,
  count: number,
): number {
  if (count <= 0) return -1;
  const base = current < 0 || current >= count ? 0 : current;
  switch (key) {
    case "ArrowDown":
      return (base + 1) % count;
    case "ArrowUp":
      return (base - 1 + count) % count;
    case "Home":
      return 0;
    case "End":
      return count - 1;
    default:
      return base;
  }
}

export function reportHasChanges(report: InstallReport): boolean {
  return (
    report.copied.length + report.updated.length + report.removed.length > 0
  );
}
