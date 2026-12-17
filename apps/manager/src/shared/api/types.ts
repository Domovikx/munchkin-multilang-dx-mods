/** Backend contract shared by the Tauri commands and the browser mock. */

export interface GameInfo {
  readonly detected: boolean;
  readonly path: string;
  readonly buildId: string | null;
  readonly version: string | null;
}

export interface StatusInfo {
  readonly detected: boolean;
  readonly gamePath: string;
  readonly gameBuildId: string | null;
  readonly installed: boolean;
  readonly modVersion: string | null;
  readonly modTag: string | null;
  readonly language: string | null;
  readonly configuredLanguage: string | null;
  readonly installedLanguages: readonly string[];
  readonly translatedLines: number;
  readonly totalLines: number;
  readonly runtimeLoaded: boolean;
  readonly runtimePresent: boolean;
  readonly installManifestValid: boolean;
}

export type BuildStatus = "compatible" | "incompatible" | "unknown";

export interface ManifestLanguage {
  readonly code: string;
  readonly lines: number;
  readonly translated: number;
  readonly sha256?: string | null;
  readonly fontCoverage?: number | null;
}

export interface ReleaseManifest {
  readonly schemaVersion: 1;
  readonly tag: string;
  readonly gameBuildMin: string;
  readonly gameBuildMax: string;
  readonly mainArchive: {
    readonly url: string;
    readonly size: number;
    readonly sha256: string;
  };
  readonly manager: {
    readonly asset: string;
    readonly version: string;
  };
  readonly languages: readonly ManifestLanguage[];
  readonly notes: string;
}

export type ManifestOrigin = "direct" | "api" | "cache";

export interface ManifestFetch {
  readonly manifest: ReleaseManifest;
  readonly origin: ManifestOrigin;
  readonly warning?: string | null;
}

export interface UpdateCheck extends ManifestFetch {
  readonly installed: boolean;
  readonly installedTag: string | null;
  readonly updateAvailable: boolean;
  readonly buildStatus: BuildStatus;
  readonly gameBuildId: string | null;
}

export interface InstallReport {
  readonly dryRun: boolean;
  readonly gameDir: string;
  readonly language: string;
  readonly tag: string | null;
  readonly copied: readonly string[];
  readonly updated: readonly string[];
  readonly unchanged: readonly string[];
  readonly removed: readonly string[];
  readonly skipped: readonly string[];
  readonly warnings: readonly string[];
  readonly log: readonly string[];
}

export interface VerifyReport {
  readonly ok: boolean;
  readonly installed: boolean;
  readonly tag?: string | null;
  readonly checked: number;
  readonly missing: readonly string[];
  readonly modified: readonly string[];
  readonly unlisted: readonly string[];
  readonly log: readonly string[];
}

export interface UninstallReport {
  readonly dryRun: boolean;
  readonly gameDir: string;
  readonly removed: readonly string[];
  readonly kept: readonly string[];
  readonly log: readonly string[];
}

export interface ProgressEvent {
  readonly phase: string;
  readonly current: number;
  readonly total: number;
  readonly percent: number;
  readonly path?: string | null;
  readonly message?: string | null;
}

export interface InstallRequest {
  readonly language: string;
  readonly dryRun: boolean;
  readonly payloadDir?: string | null;
  readonly manifestFile?: string | null;
  readonly force?: boolean;
}

export interface UninstallRequest {
  readonly purgeBepInEx: boolean;
  readonly dryRun?: boolean;
}

export interface ApiError {
  readonly code: string;
  readonly message: string;
  readonly details?: readonly string[];
  readonly path?: string | null;
}

/** Actions accepted from the `munchkin-multilang://` custom URL scheme. */
export type DeepLinkAction = "install" | "uninstall";

export interface DeepLinkInstallRequest {
  readonly action: "install";
  /** Canonical registry language code, or null when absent/unknown. */
  readonly lang: string | null;
}

export interface DeepLinkUninstallRequest {
  readonly action: "uninstall";
}

export type DeepLinkRequest = DeepLinkInstallRequest | DeepLinkUninstallRequest;
