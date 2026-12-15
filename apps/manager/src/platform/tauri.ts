import { invoke } from "@tauri-apps/api/core";
import { listen } from "@tauri-apps/api/event";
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
import type { ManagerBackend } from "./types";

export function createTauriBackend(): ManagerBackend {
  return {
    detectGame() {
      return invoke<GameInfo>("detect_game");
    },
    getStatus(language) {
      return invoke<StatusInfo>("get_status", { language });
    },
    checkUpdate(language) {
      return invoke<UpdateCheck>("check_update", { language });
    },
    getManifestInfo() {
      return invoke<ManifestFetch>("get_manifest_info");
    },
    installMod(request: InstallRequest) {
      return invoke<InstallReport>("install_mod", {
        language: request.language,
        dryRun: request.dryRun,
        payloadDir: request.payloadDir ?? null,
        manifestFile: request.manifestFile ?? null,
        force: request.force ?? false,
      });
    },
    updateMod(request: InstallRequest) {
      return invoke<InstallReport>("update_mod", {
        language: request.language,
        dryRun: request.dryRun,
        payloadDir: request.payloadDir ?? null,
        manifestFile: request.manifestFile ?? null,
        force: request.force ?? false,
      });
    },
    verifyMod(language) {
      return invoke<VerifyReport>("verify_mod", { language });
    },
    uninstallMod(request: UninstallRequest) {
      return invoke<UninstallReport>("uninstall_mod", {
        purgeBepinex: request.purgeBepInEx,
        dryRun: request.dryRun ?? false,
      });
    },
    launchGame() {
      return invoke<void>("launch_game");
    },
    openUrl(url) {
      return invoke<void>("open_url", { url });
    },
    openFolder(path) {
      return invoke<void>("open_folder", { path });
    },
    async selectFolder() {
      const result = await invoke<string | null>("select_folder");
      return result || null;
    },
    async getSystemLocale() {
      try {
        return await invoke<string>("system_locale");
      } catch {
        return "en-US";
      }
    },
    onProgress(handler) {
      let disposed = false;
      const unlisteners: Array<() => void> = [];
      const attach = (eventName: string) => {
        void listen<ProgressEvent>(eventName, (event) => {
          if (!disposed) handler(event.payload);
        }).then((unlisten) => {
          if (disposed) unlisten();
          else unlisteners.push(unlisten);
        });
      };
      attach("download-progress");
      attach("install-progress");
      return () => {
        disposed = true;
        for (const unlisten of unlisteners) unlisten();
      };
    },
  };
}
