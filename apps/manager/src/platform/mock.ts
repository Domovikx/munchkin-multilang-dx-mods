import { LANGUAGE_REGISTRY, LANGUAGES } from "@munchkin-multilang/core";
import type {
  ApiError,
  BuildStatus,
  GameInfo,
  InstallReport,
  InstallRequest,
  ManifestFetch,
  ManifestLanguage,
  ProgressEvent,
  ReleaseManifest,
  StatusInfo,
  UninstallReport,
  UninstallRequest,
  UpdateCheck,
  VerifyReport,
} from "../shared/api/types";
import type { ManagerBackend } from "./types";

export const MOCK_LATEST_TAG = "v2026.12.15-1430";
export const MOCK_OLD_TAG = "v2026.12.14-1200";
export const MOCK_GAME_BUILD = "22202510";
export const MOCK_INCOMPATIBLE_BUILD = "99999999";

export type MockScenario =
  | "default"
  | "no-game"
  | "no-network"
  | "locked"
  | "build-mismatch"
  | "update"
  | "installed"
  | "verify-failed"
  | "corrupt-manifest"
  | "hash-fail"
  | "size-mismatch"
  | "limited"
  | "other-plugins";

export interface MockCall {
  readonly name: string;
  readonly args?: unknown;
}

export interface MockSnapshot {
  readonly installed: boolean;
  readonly installedTag: string | null;
  readonly language: string | null;
  readonly installedLanguages: readonly string[];
  readonly runtimePresent: boolean;
}

interface MockOptions {
  readonly scenario?: string;
  readonly systemLocale?: string;
  readonly search?: string;
}

const TOTAL_LINES = 3071;

function mockApiError(
  code: string,
  message: string,
  details?: string[],
): ApiError {
  return details ? { code, message, details } : { code, message };
}

function rejectAsync(
  code: string,
  message: string,
  details?: string[],
): Promise<never> {
  return Promise.reject(mockApiError(code, message, details));
}

function delay(ms: number): Promise<void> {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

function allManifestLanguages(): ManifestLanguage[] {
  const entries: ManifestLanguage[] = [];
  for (const entry of LANGUAGE_REGISTRY) {
    if (entry.code === "en") continue;
    const info = LANGUAGES.find((item) => item.code === entry.code);
    const translated = info ? Math.round(info.coverage * TOTAL_LINES) : 0;
    entries.push({ code: entry.code, lines: TOTAL_LINES, translated });
  }
  return entries;
}

function makeManifest(
  tag: string,
  languages: ManifestLanguage[],
): ReleaseManifest {
  return {
    schemaVersion: 1,
    tag,
    gameBuildMin: MOCK_GAME_BUILD,
    gameBuildMax: MOCK_GAME_BUILD,
    mainArchive: {
      url: `releases/download/${tag}/main.7z`,
      size: 48 * 1024 * 1024,
      sha256: "a".repeat(64),
    },
    manager: {
      asset: `MunchkinMultilang-Manager-${tag}.exe`,
      version: tag.replace(/^v/, "").replace("-", "-t"),
    },
    languages,
    notes: "Mock release manifest for UI development and E2E tests.",
  };
}

function parseScenario(value: string | null): MockScenario {
  const known: readonly MockScenario[] = [
    "default",
    "no-game",
    "no-network",
    "locked",
    "build-mismatch",
    "update",
    "installed",
    "verify-failed",
    "corrupt-manifest",
    "hash-fail",
    "size-mismatch",
    "limited",
    "other-plugins",
  ];
  return known.includes(value as MockScenario)
    ? (value as MockScenario)
    : "default";
}

function buildCompatibility(
  buildId: string | null,
  manifest: ReleaseManifest,
): BuildStatus {
  if (!buildId) return "unknown";
  const numeric = Number(buildId);
  const min = Number(manifest.gameBuildMin);
  const max = Number(manifest.gameBuildMax);
  if (
    !Number.isFinite(numeric) ||
    !Number.isFinite(min) ||
    !Number.isFinite(max)
  ) {
    return "unknown";
  }
  return numeric >= min && numeric <= max ? "compatible" : "incompatible";
}

export function createMockBackend(options: MockOptions = {}): ManagerBackend {
  const params =
    typeof window !== "undefined"
      ? new URLSearchParams(window.location.search)
      : new URLSearchParams(options.search ?? "");
  const scenario = parseScenario(options.scenario ?? params.get("scenario"));
  const systemLocale =
    options.systemLocale ?? params.get("systemLocale") ?? "en-US";

  const allLanguages = allManifestLanguages();
  const manifestLanguages =
    scenario === "limited"
      ? allLanguages.filter((entry) => ["ru", "de", "ja"].includes(entry.code))
      : allLanguages;
  const manifest = makeManifest(MOCK_LATEST_TAG, manifestLanguages);

  const game: GameInfo =
    scenario === "no-game"
      ? { detected: false, path: "", buildId: null, version: null }
      : {
          detected: true,
          path: "C:\\Program Files (x86)\\Steam\\steamapps\\common\\Munchkin Digital",
          buildId:
            scenario === "build-mismatch"
              ? MOCK_INCOMPATIBLE_BUILD
              : MOCK_GAME_BUILD,
          version: "1.0.4",
        };

  const seededUpdate = scenario === "update" || scenario === "size-mismatch";
  const seededInstalled =
    seededUpdate ||
    scenario === "installed" ||
    scenario === "verify-failed" ||
    scenario === "other-plugins";
  let installed = seededInstalled;
  let installedTag: string | null = seededInstalled
    ? seededUpdate
      ? MOCK_OLD_TAG
      : MOCK_LATEST_TAG
    : null;
  let installedLanguages: string[] = seededInstalled
    ? seededUpdate
      ? ["ru"]
      : manifestLanguages.map((entry) => entry.code).sort()
    : [];
  let sizeMismatchPending = scenario === "size-mismatch";
  let language: string | null = seededInstalled ? "ru" : null;
  let configuredLanguage: string | null = seededInstalled ? "ru" : null;
  let runtimePresent = seededInstalled;
  let runtimeLoaded = seededInstalled;

  const calls: MockCall[] = [];
  const handlers = new Set<(event: ProgressEvent) => void>();
  const deepLinkHandlers = new Set<(url: string) => void>();
  // Pending deep-link URLs (queue). Seeded with `?mockDeepLink=<encoded url>`
  // (repeatable) before boot and drained once by `takeDeepLink()`.
  const deepLinkQueue: string[] = [...params.getAll("mockDeepLink")].filter(
    Boolean,
  );

  const recordCall = (name: string, args?: unknown) => {
    calls.push(args === undefined ? { name } : { name, args });
  };
  const emitProgress = (event: ProgressEvent) => {
    for (const handler of handlers) handler(event);
  };

  if (typeof window !== "undefined") {
    const target = window as unknown as {
      __managerMock?: {
        scenario: MockScenario;
        calls: MockCall[];
        snapshot: () => MockSnapshot;
        deepLink: (url: string) => void;
      };
    };
    target.__managerMock = {
      scenario,
      calls,
      snapshot: () => ({
        installed,
        installedTag,
        language,
        installedLanguages: [...installedLanguages],
        runtimePresent,
      }),
      // Inject a deep link as if the OS delivered it while the app is running.
      deepLink: (url: string) => {
        deepLinkQueue.push(url);
        if (deepLinkHandlers.size > 0) {
          const next = deepLinkQueue.shift();
          if (next !== undefined) {
            for (const handler of deepLinkHandlers) handler(next);
          }
        }
      },
    };
  }

  const statusSnapshot = (requested: string | null): StatusInfo => {
    const effective =
      requested?.toLowerCase() === "auto" && installed && !configuredLanguage
        ? "auto"
        : configuredLanguage && installedLanguages.includes(configuredLanguage)
          ? configuredLanguage
          : requested && installedLanguages.includes(requested)
            ? requested
            : (installedLanguages[0] ?? null);
    const stat = manifestLanguages.find(
      (entry) => entry.code === (effective ?? language),
    );
    return {
      detected: game.detected,
      gamePath: game.path,
      gameBuildId: game.buildId,
      installed,
      modVersion: installed ? installedTag : null,
      modTag: installed ? installedTag : null,
      language: installed ? (effective ?? language) : requested,
      configuredLanguage: installed ? configuredLanguage : null,
      installedLanguages: [...installedLanguages],
      translatedLines: installed && stat ? stat.translated : 0,
      totalLines: TOTAL_LINES,
      runtimeLoaded,
      runtimePresent,
      installManifestValid: installed,
    };
  };

  const updateCheck = (): UpdateCheck => ({
    manifest,
    origin: "direct",
    installed,
    installedTag,
    updateAvailable: installed && installedTag !== manifest.tag,
    buildStatus: buildCompatibility(game.buildId, manifest),
    gameBuildId: game.buildId,
  });

  const runInstall = async (
    request: InstallRequest,
    isUpdate: boolean,
  ): Promise<InstallReport> => {
    recordCall(isUpdate ? "update_mod" : "install_mod", request);
    if (!game.detected) {
      return rejectAsync(
        "game_not_found",
        "Munchkin Digital was not found; install it in Steam or set MUNCHKIN_DIR",
      );
    }
    if (isUpdate && !installed) {
      return rejectAsync(
        "not_installed",
        "the mod is not installed; use install first",
      );
    }
    if (!request.language) {
      return rejectAsync("invalid_language", "language is required");
    }
    const isAutoLanguage = request.language.toLowerCase() === "auto";
    const targetLanguage = isAutoLanguage
      ? manifestLanguages[0]?.code
      : request.language;
    if (
      !targetLanguage ||
      !manifestLanguages.some((entry) => entry.code === targetLanguage)
    ) {
      return rejectAsync(
        "missing_language",
        `language ${request.language} is not available in release ${manifest.tag}`,
        [`languages/${request.language}.txt`],
      );
    }
    if (scenario === "no-network" && !request.payloadDir) {
      return rejectAsync(
        "network_error",
        "Could not connect to GitHub (mock offline scenario)",
      );
    }
    if (scenario === "corrupt-manifest" && !request.payloadDir) {
      return rejectAsync(
        "manifest_invalid",
        "release manifest failed validation (mock scenario)",
        ["manifest.tag: expected vYYYY.MM.DD-HHMM"],
      );
    }
    if (scenario === "locked" && !request.dryRun) {
      return rejectAsync(
        "file_locked",
        "replace C:\\Game\\winhttp.dll: sharing violation (mock scenario)",
      );
    }
    const compat = buildCompatibility(game.buildId, manifest);
    if (compat === "incompatible" && !request.force) {
      return rejectAsync(
        "incompatible_build",
        `game build ${game.buildId} is outside the supported range ${manifest.gameBuildMin}..=${manifest.gameBuildMax}`,
        [
          `build=${game.buildId}`,
          `min=${manifest.gameBuildMin}`,
          `max=${manifest.gameBuildMax}`,
        ],
      );
    }

    if (request.dryRun) {
      emitProgress({ phase: "install", current: 0, total: 1, percent: 0 });
      await delay(30);
      emitProgress({ phase: "install", current: 1, total: 1, percent: 100 });
      return {
        dryRun: true,
        gameDir: game.path,
        language: request.language,
        tag: request.force ? manifest.tag : (installedTag ?? manifest.tag),
        copied: [],
        updated: [],
        unchanged: ["winhttp.dll", "doorstop_config.ini"],
        removed: [],
        skipped: [],
        warnings: [],
        log: [],
      };
    }

    if (scenario === "hash-fail" && !request.payloadDir) {
      return rejectAsync(
        "hash_mismatch",
        "downloaded sha256 does not match expected manifest hash (mock scenario)",
      );
    }
    if (sizeMismatchPending && !request.payloadDir) {
      sizeMismatchPending = false;
      return rejectAsync(
        "size_mismatch",
        "downloaded size 0 does not match expected 26714838",
        ["partial bytes: 0; expected bytes: 26714838"],
      );
    }

    if (!request.payloadDir) {
      for (const percent of [0, 25, 55, 100]) {
        await delay(12);
        emitProgress({
          phase: "download",
          current: percent,
          total: 100,
          percent,
          message: `downloading ${manifest.tag}`,
        });
      }
      for (const percent of [0, 100]) {
        await delay(10);
        emitProgress({
          phase: "extract",
          current: percent,
          total: 100,
          percent,
        });
      }
    }
    const files = [
      "BepInEx/core/BepInEx.Core.dll",
      "BepInEx/plugins/MunchkinMultilang/MunchkinMultilang.dll",
      "BepInEx/plugins/MunchkinMultilang/fonts/Alegreya.ttf",
      "BepInEx/plugins/MunchkinMultilang/flags/ru.png",
      `BepInEx/plugins/MunchkinMultilang/languages/${request.language}.txt`,
      "dotnet/System.Runtime.dll",
      "winhttp.dll",
      "doorstop_config.ini",
    ];
    for (let index = 0; index < files.length; index += 1) {
      await delay(6);
      emitProgress({
        phase: "install",
        current: index + 1,
        total: files.length,
        percent: Math.round(((index + 1) / files.length) * 100),
        path: files[index] ?? "",
      });
    }

    const hadInstall = installed;
    const copied = hadInstall
      ? [`BepInEx/plugins/MunchkinMultilang/languages/${targetLanguage}.txt`]
      : files;
    const updated = hadInstall
      ? [
          "BepInEx/plugins/MunchkinMultilang/MunchkinMultilang.dll",
          `BepInEx/plugins/MunchkinMultilang/languages/${targetLanguage}.txt`,
        ]
      : [];
    const unchanged = hadInstall ? ["winhttp.dll", "doorstop_config.ini"] : [];

    installed = true;
    installedTag = manifest.tag;
    language = isAutoLanguage ? "auto" : request.language;
    configuredLanguage = isAutoLanguage ? null : request.language;
    const nextLanguages = new Set<string>(installedLanguages);
    nextLanguages.add(request.language);
    for (const entry of manifestLanguages) nextLanguages.add(entry.code);
    installedLanguages = [...nextLanguages].sort();
    runtimePresent = true;

    return {
      dryRun: false,
      gameDir: game.path,
      language: isAutoLanguage ? "auto" : request.language,
      tag: manifest.tag,
      copied,
      updated,
      unchanged,
      removed: [],
      skipped: [],
      warnings: [],
      log: [],
    };
  };

  return {
    async detectGame() {
      recordCall("detect_game");
      await delay(10);
      return game;
    },
    async getStatus(requested) {
      recordCall("get_status", { language: requested });
      await delay(5);
      return statusSnapshot(requested);
    },
    async checkUpdate(requested) {
      recordCall("check_update", { language: requested });
      await delay(15);
      if (scenario === "no-network") {
        return rejectAsync(
          "network_error",
          "Could not connect to GitHub (mock offline scenario)",
        );
      }
      if (scenario === "corrupt-manifest") {
        return rejectAsync(
          "manifest_invalid",
          "release manifest failed validation (mock scenario)",
          ["manifest.tag: expected vYYYY.MM.DD-HHMM"],
        );
      }
      return updateCheck();
    },
    async getManifestInfo(): Promise<ManifestFetch> {
      recordCall("get_manifest_info");
      await delay(10);
      if (scenario === "no-network") {
        return rejectAsync(
          "network_error",
          "Could not connect to GitHub (mock offline scenario)",
        );
      }
      if (scenario === "corrupt-manifest") {
        return rejectAsync(
          "manifest_invalid",
          "release manifest failed validation (mock scenario)",
        );
      }
      return { manifest, origin: "direct" };
    },
    installMod(request) {
      return runInstall(request, false);
    },
    updateMod(request) {
      return runInstall(request, true);
    },
    async verifyMod(requested): Promise<VerifyReport> {
      recordCall("verify_mod", { language: requested });
      await delay(20);
      if (!installed) {
        return rejectAsync("not_installed", "mod is not installed (mock)");
      }
      emitProgress({ phase: "verify", current: 0, total: 1, percent: 0 });
      await delay(15);
      emitProgress({ phase: "verify", current: 1, total: 1, percent: 100 });
      if (scenario === "verify-failed") {
        return {
          ok: false,
          installed: true,
          tag: installedTag,
          checked: 8,
          missing: [],
          modified: ["BepInEx/plugins/MunchkinMultilang/languages/ru.txt"],
          unlisted: ["BepInEx/plugins/MunchkinMultilang/extra.bin"],
          log: [],
        };
      }
      return {
        ok: true,
        installed: true,
        tag: installedTag,
        checked: 8,
        missing: [],
        modified: [],
        unlisted: [],
        log: [],
      };
    },
    async uninstallMod(request: UninstallRequest): Promise<UninstallReport> {
      recordCall("uninstall_mod", request);
      if (scenario === "locked" && !request.dryRun) {
        return rejectAsync(
          "file_locked",
          "plugin folder is in use (mock scenario)",
        );
      }
      if (scenario === "other-plugins" && request.purgeBepInEx) {
        return rejectAsync(
          "purge_refused",
          "BepInEx contains foreign plugins/patchers (plugins/OtherMod); purge cancelled",
          ["plugins/OtherMod"],
        );
      }
      emitProgress({ phase: "uninstall", current: 0, total: 1, percent: 0 });
      await delay(20);
      emitProgress({ phase: "uninstall", current: 1, total: 1, percent: 100 });
      if (request.dryRun) {
        return {
          dryRun: true,
          gameDir: game.path,
          removed: installed ? ["BepInEx/plugins/MunchkinMultilang"] : [],
          kept: request.purgeBepInEx
            ? []
            : ["BepInEx", "dotnet", "winhttp.dll", "doorstop_config.ini"],
          log: [],
        };
      }
      const wasInstalled = installed;
      installed = false;
      installedTag = null;
      language = null;
      configuredLanguage = null;
      installedLanguages = [];
      runtimeLoaded = false;
      if (request.purgeBepInEx) runtimePresent = false;
      const removed = wasInstalled ? ["BepInEx/plugins/MunchkinMultilang"] : [];
      if (request.purgeBepInEx) {
        removed.push("BepInEx", "dotnet", "winhttp.dll", "doorstop_config.ini");
      }
      return {
        dryRun: false,
        gameDir: game.path,
        removed,
        kept: request.purgeBepInEx
          ? []
          : ["BepInEx", "dotnet", "winhttp.dll", "doorstop_config.ini"],
        log: [],
      };
    },
    async launchGame() {
      recordCall("launch_game");
    },
    async openUrl(url) {
      recordCall("open_url", { url });
    },
    async openFolder(path) {
      recordCall("open_folder", { path });
    },
    async selectFolder() {
      recordCall("select_folder");
      return "C:\\Downloads\\munchkin-payload";
    },
    async getSystemLocale() {
      recordCall("system_locale");
      return systemLocale;
    },
    onProgress(handler) {
      handlers.add(handler);
      return () => {
        handlers.delete(handler);
      };
    },
    async takeDeepLink() {
      return deepLinkQueue.shift() ?? null;
    },
    onDeepLink(handler) {
      deepLinkHandlers.add(handler);
      return () => {
        deepLinkHandlers.delete(handler);
      };
    },
  };
}
