import type {
  GameInfo,
  InstallReport,
  InstallRequest,
  ManifestFetch,
  ProgressEvent,
  StatusInfo,
  UninstallReport,
  UninstallRequest,
  UpdateCheck,
  VerifyReport,
} from "../shared/api/types";

/** Contract implemented by the Tauri bridge and the browser mock backend. */
export interface ManagerBackend {
  detectGame(): Promise<GameInfo>;
  getStatus(language: string | null): Promise<StatusInfo>;
  checkUpdate(language: string | null): Promise<UpdateCheck>;
  getManifestInfo(): Promise<ManifestFetch>;
  installMod(request: InstallRequest): Promise<InstallReport>;
  updateMod(request: InstallRequest): Promise<InstallReport>;
  verifyMod(language: string | null): Promise<VerifyReport>;
  uninstallMod(request: UninstallRequest): Promise<UninstallReport>;
  launchGame(): Promise<void>;
  openUrl(url: string): Promise<void>;
  openFolder(path: string): Promise<void>;
  selectFolder(): Promise<string | null>;
  getSystemLocale(): Promise<string>;
  onProgress(handler: (event: ProgressEvent) => void): () => void;
  /** Take the initial pending `munchkin-multilang://` URL once, if any. */
  takeDeepLink(): Promise<string | null>;
  /** Subscribe to deep links arriving while the app is running. */
  onDeepLink(handler: (url: string) => void): () => void;
}
