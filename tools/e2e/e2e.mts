#!/usr/bin/env node
/**
 * Munchkin Multilang - live-game E2E harness.
 *
 * Safety model:
 * - `install` and `uninstall` are dry-run by default; `--apply` performs the change.
 * - `install` copies only `BepInEx/`, `dotnet/`, `winhttp.dll` and `doorstop_config.ini`
 *   from the payload. `Munchkin_Data/` and every other game file are never written.
 * - `snapshot`/`verify` hash every game file except our added files, so "game files
 *   untouched" is checked, not assumed.
 * - UI navigation is done by a human (`all --interactive`); this tool never fakes
 *   clicks, key presses or screenshots. A capture is a raw window grab.
 *
 * Node stdlib only: fs, path, crypto, child_process. No third-party dependencies.
 */
import { spawn, spawnSync } from "node:child_process";
import { createHash } from "node:crypto";
import {
  constants as fsConstants,
  createReadStream,
  type Dirent,
} from "node:fs";
import {
  access,
  copyFile,
  lstat,
  mkdir,
  readdir,
  readFile,
  rm,
  stat,
  writeFile,
} from "node:fs/promises";
import path from "node:path";
import { createInterface } from "node:readline/promises";
import { fileURLToPath, pathToFileURL } from "node:url";

// ---------------------------------------------------------------------------
// Constants
// ---------------------------------------------------------------------------

export const STEAM_APP_ID = "1722860";
export const GAME_DIR_NAME = "Munchkin Digital";
export const EXPECTED_BUILD_ID = "22202510";
export const PLUGIN_SUBDIR = "BepInEx/plugins/MunchkinMultilang";

/** Files we add to the game folder. Excluded from hash snapshots/verification. */
export const OUR_FILES = [
  "BepInEx",
  "dotnet",
  "winhttp.dll",
  "doorstop_config.ini",
  ".doorstop_version",
] as const;

/** Top-level entries an install payload may contain. Everything else is ignored. */
export const PAYLOAD_ENTRIES = [
  "BepInEx",
  "dotnet",
  "winhttp.dll",
  "doorstop_config.ini",
] as const;

const REPO_ROOT = path.resolve(
  path.dirname(fileURLToPath(import.meta.url)),
  "..",
  "..",
);
const STATE_DIR = path.join(REPO_ROOT, "tmp", "e2e");
const DEFAULT_BEFORE = path.join(STATE_DIR, "hashes-before.json");
const DEFAULT_AFTER = path.join(STATE_DIR, "hashes-after.json");
const DEFAULT_SHOTS = path.join(STATE_DIR, "shots");
const DEFAULT_LOGS = path.join(STATE_DIR, "logs");
const CAPTURE_SCRIPT = path.join(
  path.dirname(fileURLToPath(import.meta.url)),
  "cap_window.ps1",
);

// ---------------------------------------------------------------------------
// Small helpers
// ---------------------------------------------------------------------------

const sleep = (ms: number): Promise<void> =>
  new Promise((resolve) => setTimeout(resolve, ms));

const toPosix = (value: string): string => value.replaceAll("\\", "/");

async function exists(target: string): Promise<boolean> {
  try {
    await access(target, fsConstants.F_OK);
    return true;
  } catch {
    return false;
  }
}

async function isDirectory(target: string): Promise<boolean> {
  try {
    return (await stat(target)).isDirectory();
  } catch {
    return false;
  }
}

/** `YYYYMMDD-HHMMSS`, stable for evidence file names. */
export function timestamp(date = new Date()): string {
  const pad = (value: number): string => String(value).padStart(2, "0");
  return (
    `${date.getFullYear()}${pad(date.getMonth() + 1)}${pad(date.getDate())}-` +
    `${pad(date.getHours())}${pad(date.getMinutes())}${pad(date.getSeconds())}`
  );
}

export function formatBytes(bytes: number): string {
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KiB`;
  return `${(bytes / (1024 * 1024)).toFixed(1)} MiB`;
}

/** Our own added paths: root `BepInEx/` tree, Doorstop entry points. */
export function isOurPath(relative: string): boolean {
  const norm = toPosix(relative);
  if (
    norm === "winhttp.dll" ||
    norm === "doorstop_config.ini" ||
    norm === ".doorstop_version"
  ) {
    return true;
  }
  return (
    norm === "BepInEx" ||
    norm.startsWith("BepInEx/") ||
    norm === "dotnet" ||
    norm.startsWith("dotnet/")
  );
}

function assertInside(root: string, relative: string): string {
  const base = path.resolve(root);
  const target = path.resolve(base, relative);
  if (target !== base && !target.startsWith(base + path.sep)) {
    throw new Error(`refusing to write outside ${base}: ${relative}`);
  }
  return target;
}

function assertNotGameData(relative: string): void {
  const segments = toPosix(relative).split("/");
  for (const segment of segments) {
    if (segment.toLowerCase() === "munchkin_data") {
      throw new Error(`refusing to write into Munchkin_Data/: ${relative}`);
    }
  }
}

function compareNames(a: Dirent, b: Dirent): number {
  if (a.name < b.name) return -1;
  if (a.name > b.name) return 1;
  return 0;
}

// ---------------------------------------------------------------------------
// Game discovery / status
// ---------------------------------------------------------------------------

async function isGameDir(dir: string): Promise<boolean> {
  return exists(path.join(dir, "Munchkin.exe"));
}

export function manifestPathFor(gameDir: string): string {
  return path.resolve(gameDir, "..", "..", `appmanifest_${STEAM_APP_ID}.acf`);
}

export async function readBuildId(
  manifestPath: string,
): Promise<string | null> {
  try {
    const text = await readFile(manifestPath, "utf8");
    const match = /"buildid"\s+"(\d+)"/.exec(text);
    return match?.[1] ?? null;
  } catch {
    return null;
  }
}

async function steamLibraries(): Promise<string[]> {
  const roots = new Set<string>();
  const fromEnv = [
    process.env.STEAM_PATH,
    process.env["ProgramFiles(x86)"]
      ? path.join(process.env["ProgramFiles(x86)"], "Steam")
      : undefined,
    process.env.ProgramFiles
      ? path.join(process.env.ProgramFiles, "Steam")
      : undefined,
    "C:\\Program Files (x86)\\Steam",
    "C:\\Program Files\\Steam",
  ];
  for (const value of fromEnv) {
    if (value) roots.add(value);
  }

  const libraries = new Set<string>();
  for (const root of roots) {
    if (!(await isDirectory(root))) continue;
    libraries.add(root);
    const vdf = path.join(root, "steamapps", "libraryfolders.vdf");
    if (!(await exists(vdf))) continue;
    try {
      const text = await readFile(vdf, "utf8");
      for (const match of text.matchAll(/"path"\s+"([^"]+)"/g)) {
        const library = match[1];
        if (library) libraries.add(library.replaceAll("\\\\", "\\"));
      }
    } catch {
      // A broken libraryfolders.vdf must not block explicit discovery.
    }
  }
  return [...libraries];
}

/** Explicit env override, then Steam libraries; `null` when the game is absent. */
export async function findGameDir(): Promise<string | null> {
  const explicit = process.env.MLX_GAME_DIR ?? process.env.MUNCHKIN_DIR;
  if (explicit)
    return (await isGameDir(explicit)) ? path.resolve(explicit) : null;

  for (const library of await steamLibraries()) {
    const candidate = path.join(library, "steamapps", "common", GAME_DIR_NAME);
    if (await isGameDir(candidate)) return candidate;
  }
  return null;
}

export interface FileProbe {
  readonly path: string;
  readonly present: boolean;
  readonly kind: "file" | "dir" | null;
  readonly bytes: number | null;
}

export interface DirStats {
  readonly files: number;
  readonly bytes: number;
}

export interface GameStatus {
  readonly gameDir: string | null;
  readonly detected: boolean;
  readonly buildId: string | null;
  readonly expectedBuildId: string;
  readonly buildMatches: boolean;
  readonly manifestPath: string | null;
  readonly vanilla: boolean;
  readonly bepinex: {
    readonly root: boolean;
    readonly core: boolean;
    readonly pluginDir: boolean;
    readonly pluginFiles: number;
    readonly pluginBytes: number;
    readonly locales: readonly string[];
  };
  readonly ourFiles: readonly FileProbe[];
  readonly log: {
    readonly path: string;
    readonly present: boolean;
    readonly bytes: number | null;
    readonly modified: string | null;
  };
}

async function dirStats(dir: string): Promise<DirStats> {
  let files = 0;
  let bytes = 0;
  const walk = async (abs: string): Promise<void> => {
    let entries: Dirent[];
    try {
      entries = await readdir(abs, { withFileTypes: true });
    } catch {
      return;
    }
    for (const entry of entries) {
      const child = path.join(abs, entry.name);
      if (entry.isDirectory()) await walk(child);
      else if (entry.isFile()) {
        files += 1;
        try {
          bytes += (await stat(child)).size;
        } catch {
          // A file may disappear while the game writes it; size is best-effort.
        }
      }
    }
  };
  await walk(dir);
  return { files, bytes };
}

async function probe(target: string): Promise<FileProbe> {
  try {
    const info = await lstat(target);
    return {
      path: target,
      present: true,
      kind: info.isDirectory() ? "dir" : info.isFile() ? "file" : null,
      bytes: info.isFile() ? info.size : null,
    };
  } catch {
    return { path: target, present: false, kind: null, bytes: null };
  }
}

export async function getGameStatus(
  gameDirInput?: string,
): Promise<GameStatus> {
  const gameDir = gameDirInput
    ? path.resolve(gameDirInput)
    : await findGameDir();

  if (!gameDir) {
    return {
      gameDir: null,
      detected: false,
      buildId: null,
      expectedBuildId: EXPECTED_BUILD_ID,
      buildMatches: false,
      manifestPath: null,
      vanilla: true,
      bepinex: {
        root: false,
        core: false,
        pluginDir: false,
        pluginFiles: 0,
        pluginBytes: 0,
        locales: [],
      },
      ourFiles: [],
      log: { path: "", present: false, bytes: null, modified: null },
    };
  }

  const detected = await isGameDir(gameDir);
  const manifestPath = manifestPathFor(gameDir);
  const buildId = await readBuildId(manifestPath);
  const bepInExRoot = path.join(gameDir, "BepInEx");
  const pluginDir = path.join(gameDir, PLUGIN_SUBDIR);
  const languageDir = path.join(pluginDir, "languages");
  const logPath = path.join(bepInExRoot, "LogOutput.log");

  const pluginStats = (await isDirectory(pluginDir))
    ? await dirStats(pluginDir)
    : { files: 0, bytes: 0 };

  let locales: string[] = [];
  if (await isDirectory(languageDir)) {
    try {
      locales = (await readdir(languageDir))
        .filter((name) => name.toLowerCase().endsWith(".txt"))
        .sort();
    } catch {
      locales = [];
    }
  }

  const ourFiles: FileProbe[] = [];
  for (const relative of OUR_FILES) {
    ourFiles.push(await probe(path.join(gameDir, relative)));
  }

  const logProbe = await probe(logPath);
  let modified: string | null = null;
  if (logProbe.present) {
    try {
      modified = (await stat(logPath)).mtime.toISOString();
    } catch {
      modified = null;
    }
  }

  const bepInEx = {
    root: await isDirectory(bepInExRoot),
    core: await isDirectory(path.join(bepInExRoot, "core")),
    pluginDir: await isDirectory(pluginDir),
    pluginFiles: pluginStats.files,
    pluginBytes: pluginStats.bytes,
    locales,
  };

  return {
    gameDir,
    detected,
    buildId,
    expectedBuildId: EXPECTED_BUILD_ID,
    buildMatches: buildId === EXPECTED_BUILD_ID,
    manifestPath,
    vanilla:
      !bepInEx.root &&
      !(await exists(path.join(gameDir, "winhttp.dll"))) &&
      !(await exists(path.join(gameDir, "doorstop_config.ini"))),
    bepinex: bepInEx,
    ourFiles,
    log: {
      path: logPath,
      present: logProbe.present,
      bytes: logProbe.bytes,
      modified,
    },
  };
}

// ---------------------------------------------------------------------------
// Hash snapshots
// ---------------------------------------------------------------------------

export interface HashEntry {
  readonly sha256: string;
  readonly size: number;
}

export interface HashSnapshot {
  readonly schemaVersion: 1;
  readonly generatedAt: string;
  readonly gameDir: string;
  readonly buildId: string | null;
  readonly excluded: readonly string[];
  readonly files: Readonly<Record<string, HashEntry>>;
}

async function hashFile(file: string): Promise<HashEntry> {
  const hash = createHash("sha256");
  const size = await new Promise<number>((resolve, reject) => {
    const stream = createReadStream(file);
    let bytes = 0;
    stream.on("data", (chunk: Buffer) => {
      bytes += chunk.length;
      hash.update(chunk);
    });
    stream.on("end", () => resolve(bytes));
    stream.on("error", reject);
  });
  return { sha256: hash.digest("hex"), size };
}

export async function snapshotGame(gameDir: string): Promise<HashSnapshot> {
  const files: Record<string, HashEntry> = {};

  const walk = async (abs: string, relative: string): Promise<void> => {
    const entries = await readdir(abs, { withFileTypes: true });
    entries.sort(compareNames);
    for (const entry of entries) {
      const childAbs = path.join(abs, entry.name);
      const childRel = relative ? `${relative}/${entry.name}` : entry.name;
      if (isOurPath(childRel)) continue;
      if (entry.isDirectory()) {
        await walk(childAbs, childRel);
      } else if (entry.isFile()) {
        files[childRel] = await hashFile(childAbs);
      }
      // Symlinks are skipped: the game folder does not use them, and following
      // them could hash files outside the game directory.
    }
  };

  await walk(gameDir, "");
  return {
    schemaVersion: 1,
    generatedAt: new Date().toISOString(),
    gameDir: path.resolve(gameDir),
    buildId: await readBuildId(manifestPathFor(gameDir)),
    excluded: [...OUR_FILES],
    files,
  };
}

export interface HashDiff {
  readonly added: string[];
  readonly removed: string[];
  readonly changed: string[];
  readonly unchanged: number;
}

export function compareSnapshots(
  before: HashSnapshot,
  after: HashSnapshot,
): HashDiff {
  const added: string[] = [];
  const removed: string[] = [];
  const changed: string[] = [];
  let unchanged = 0;

  for (const [relative, entry] of Object.entries(after.files)) {
    const old = before.files[relative];
    if (!old) {
      added.push(relative);
    } else if (old.sha256 !== entry.sha256 || old.size !== entry.size) {
      changed.push(relative);
    } else {
      unchanged += 1;
    }
  }
  for (const relative of Object.keys(before.files)) {
    if (!(relative in after.files)) removed.push(relative);
  }
  return { added, removed, changed, unchanged };
}

// ---------------------------------------------------------------------------
// Install / uninstall
// ---------------------------------------------------------------------------

export interface PlannedCopy {
  readonly rel: string;
  readonly source: string;
  readonly size: number;
}

export interface InstallPlan {
  readonly gameDir: string;
  readonly payloadDir: string;
  readonly entries: readonly string[];
  readonly files: readonly PlannedCopy[];
  readonly totalBytes: number;
  readonly conflicts: readonly string[];
  readonly warnings: readonly string[];
  readonly blocked: readonly string[];
}

async function collectPayloadEntry(
  payloadDir: string,
  relative: string,
  output: PlannedCopy[],
  blocked: string[],
): Promise<void> {
  const abs = path.join(payloadDir, relative);
  const info = await lstat(abs);
  if (info.isSymbolicLink()) {
    blocked.push(`payload contains a symlink (refused): ${relative}`);
    return;
  }
  if (info.isDirectory()) {
    const entries = await readdir(abs, { withFileTypes: true });
    entries.sort(compareNames);
    for (const entry of entries) {
      await collectPayloadEntry(
        payloadDir,
        `${relative}/${entry.name}`,
        output,
        blocked,
      );
    }
    return;
  }
  if (!info.isFile()) {
    blocked.push(`payload entry is not a regular file: ${relative}`);
    return;
  }
  const posix = toPosix(relative);
  if (
    posix
      .split("/")
      .some((segment) => segment.toLowerCase() === "munchkin_data")
  ) {
    blocked.push(`payload tries to ship Munchkin_Data/: ${posix}`);
    return;
  }
  output.push({ rel: posix, source: abs, size: info.size });
}

/**
 * Build a plan without writing anything. `payloadDir` is expected to be an
 * extracted release payload: `BepInEx/`, `dotnet/`, `winhttp.dll`, `doorstop_config.ini`.
 */
export async function buildInstallPlan(
  gameDirInput: string,
  payloadDirInput: string,
): Promise<InstallPlan> {
  const gameDir = path.resolve(gameDirInput);
  const payloadDir = path.resolve(payloadDirInput);
  const warnings: string[] = [];
  const blocked: string[] = [];
  const files: PlannedCopy[] = [];
  const entries: string[] = [];

  if (!(await isDirectory(gameDir))) {
    blocked.push(`game directory not found: ${gameDir}`);
  } else if (!(await isGameDir(gameDir))) {
    warnings.push(
      `Munchkin.exe not found in ${gameDir}; is this the game folder?`,
    );
  }
  if (!(await isDirectory(payloadDir))) {
    blocked.push(`payload directory not found: ${payloadDir}`);
  }

  if (blocked.length === 0) {
    for (const entryName of PAYLOAD_ENTRIES) {
      const entryPath = path.join(payloadDir, entryName);
      if (!(await exists(entryPath))) continue;
      entries.push(entryName);
      await collectPayloadEntry(payloadDir, entryName, files, blocked);
    }
    if (entries.length === 0) {
      blocked.push(
        `payload has none of: ${PAYLOAD_ENTRIES.join(", ")} (got ${payloadDir})`,
      );
    }
    if (!entries.includes("BepInEx")) {
      warnings.push(
        "payload has no BepInEx/: the plugin will not load without a BepInEx runtime",
      );
    }
    if (!(await exists(path.join(payloadDir, PLUGIN_SUBDIR)))) {
      warnings.push(
        `payload has no ${PLUGIN_SUBDIR}/: install will not add the translation plugin`,
      );
    }
  }

  const conflicts: string[] = [];
  if (blocked.length === 0) {
    for (const file of files) {
      const target = assertInside(gameDir, file.rel);
      try {
        const info = await lstat(target);
        if (info.isDirectory()) {
          blocked.push(
            `target is a directory, cannot replace with a file: ${file.rel}`,
          );
        } else {
          conflicts.push(file.rel);
        }
      } catch {
        // Missing target: a clean copy.
      }
    }
  }

  return {
    gameDir,
    payloadDir,
    entries,
    files,
    totalBytes: files.reduce((sum, file) => sum + file.size, 0),
    conflicts,
    warnings,
    blocked,
  };
}

export interface ApplyResult {
  readonly copied: number;
  readonly bytes: number;
}

export async function applyInstallPlan(
  plan: InstallPlan,
  onCopy?: (relative: string) => void,
): Promise<ApplyResult> {
  if (plan.blocked.length > 0) {
    throw new Error(`install plan is blocked:\n- ${plan.blocked.join("\n- ")}`);
  }

  let copied = 0;
  let bytes = 0;
  for (const file of plan.files) {
    assertNotGameData(file.rel);
    const target = assertInside(plan.gameDir, file.rel);
    await mkdir(path.dirname(target), { recursive: true });
    await copyFile(file.source, target);
    copied += 1;
    bytes += file.size;
    onCopy?.(file.rel);
  }
  return { copied, bytes };
}

export interface UninstallPlan {
  readonly gameDir: string;
  readonly dir: string;
  readonly present: boolean;
  readonly files: number;
  readonly bytes: number;
}

export async function planUninstall(
  gameDirInput: string,
): Promise<UninstallPlan> {
  const gameDir = path.resolve(gameDirInput);
  const dir = path.join(gameDir, PLUGIN_SUBDIR);
  if (!(await isDirectory(dir))) {
    return { gameDir, dir, present: false, files: 0, bytes: 0 };
  }
  const stats = await dirStats(dir);
  return {
    gameDir,
    dir,
    present: true,
    files: stats.files,
    bytes: stats.bytes,
  };
}

/** Deletes only `BepInEx/plugins/MunchkinMultilang/`. Nothing else. */
export async function applyUninstall(
  plan: UninstallPlan,
): Promise<{ removed: boolean; files: number }> {
  if (!plan.present) return { removed: false, files: 0 };
  const expected = path.join(plan.gameDir, PLUGIN_SUBDIR);
  if (path.resolve(plan.dir) !== path.resolve(expected)) {
    throw new Error(`refusing to delete unexpected path: ${plan.dir}`);
  }
  await rm(plan.dir, { recursive: true, force: true });
  return { removed: true, files: plan.files };
}

// ---------------------------------------------------------------------------
// BepInEx log parsing
// ---------------------------------------------------------------------------

export interface LocaleApplied {
  readonly locale: string;
  readonly applied: number;
  readonly total: number;
}

export interface LogFindings {
  readonly logPath: string;
  readonly found: boolean;
  readonly headers: readonly string[];
  readonly locales: readonly LocaleApplied[];
  readonly errors: readonly string[];
  readonly warnings: readonly string[];
  readonly expectedLocale: string | null;
  readonly expectedSeen: boolean;
  readonly ok: boolean;
}

const APPLIED_RE =
  /locale=([A-Za-z]{2,3}(?:[_-][A-Za-z]{2,4})?)\s+applied=(\d+)\/(\d+)/g;
const SEVERITY_RE =
  /^\[(Error|Fatal|Warning|Warn|Info|Debug)\s*:\s*([^\]]*)\]\s?(.*)$/;

function normalizeLocale(value: string): string {
  return value.replaceAll("-", "_").toLowerCase();
}

export function parseBepInExLog(
  text: string,
  logPath = "",
  expectedLocale?: string,
): LogFindings {
  const lines = text.split(/\r?\n/);
  const headers = lines.filter(
    (line) =>
      line.includes("Munchkin Multilang") ||
      line.includes("plugin directory:") ||
      line.startsWith("game=") ||
      line.includes("Harmony TextAsset.text hook installed"),
  );

  const locales = new Map<string, LocaleApplied>();
  for (const match of text.matchAll(APPLIED_RE)) {
    const locale = match[1] ?? "";
    const applied = Number(match[2] ?? 0);
    const total = Number(match[3] ?? 0);
    const previous = locales.get(normalizeLocale(locale));
    if (!previous || applied > previous.applied) {
      locales.set(normalizeLocale(locale), { locale, applied, total });
    }
  }

  const errors: string[] = [];
  const warnings: string[] = [];
  for (const line of lines) {
    const match = SEVERITY_RE.exec(line);
    if (!match) continue;
    const severity = match[1] ?? "";
    const source = (match[2] ?? "").trim();
    const message = match[3] ?? "";
    if (severity === "Error" || severity === "Fatal") {
      errors.push(`${source}: ${message}`.trim());
    } else if (severity === "Warning" || severity === "Warn") {
      warnings.push(`${source}: ${message}`.trim());
    }
  }

  const expected = expectedLocale ? normalizeLocale(expectedLocale) : null;
  const expectedSeen = expected
    ? [...locales.values()].some(
        (entry) => normalizeLocale(entry.locale) === expected,
      )
    : false;

  const hasApplied = [...locales.values()].some((entry) => entry.applied > 0);
  const expectedApplied =
    !expected ||
    [...locales.values()].some(
      (entry) =>
        normalizeLocale(entry.locale) === expected && entry.applied > 0,
    );

  return {
    logPath,
    found: text.length > 0,
    headers,
    locales: [...locales.values()],
    errors,
    warnings,
    expectedLocale: expectedLocale ?? null,
    expectedSeen,
    ok: text.length > 0 && hasApplied && expectedApplied && errors.length === 0,
  };
}

export async function readLogFindings(
  gameDir: string,
  expectedLocale?: string,
): Promise<LogFindings> {
  const logPath = path.join(gameDir, "BepInEx", "LogOutput.log");
  try {
    const text = await readFile(logPath, "utf8");
    return parseBepInExLog(text, logPath, expectedLocale);
  } catch {
    return parseBepInExLog("", logPath, expectedLocale);
  }
}

// ---------------------------------------------------------------------------
// Launch / capture / process checks
// ---------------------------------------------------------------------------

export interface LaunchOptions {
  readonly gameDir?: string | undefined;
  readonly mode?: "steam" | "exe" | undefined;
  readonly dryRun?: boolean | undefined;
}

export interface LaunchResult {
  readonly target: string;
  readonly mode: "steam" | "exe";
  readonly dryRun: boolean;
}

export function launchGame(options: LaunchOptions = {}): LaunchResult {
  const mode = options.mode ?? "steam";
  const dryRun = options.dryRun ?? false;
  let target: string;
  if (mode === "exe") {
    if (!options.gameDir)
      throw new Error("--game is required for --exe launch");
    target = path.join(options.gameDir, "Munchkin.exe");
  } else {
    target = `steam://rungameid/${STEAM_APP_ID}`;
  }
  if (dryRun) return { target, mode, dryRun };

  if (process.platform !== "win32") {
    throw new Error("launch is supported on Windows only");
  }
  if (mode === "exe") {
    spawn(target, [], { detached: true, stdio: "ignore" }).unref();
  } else {
    spawn("cmd.exe", ["/c", "start", "", target], {
      detached: true,
      stdio: "ignore",
      windowsHide: true,
    }).unref();
  }
  return { target, mode, dryRun };
}

export function isGameRunning(): boolean {
  if (process.platform !== "win32") return false;
  const result = spawnSync(
    "tasklist",
    ["/FI", "IMAGENAME eq Munchkin.exe", "/NH"],
    { encoding: "utf8" },
  );
  return (
    result.status === 0 &&
    (result.stdout ?? "").toLowerCase().includes("munchkin.exe")
  );
}

export async function waitForGame(seconds: number): Promise<boolean> {
  const deadline = Date.now() + seconds * 1000;
  do {
    if (isGameRunning()) return true;
    await sleep(2000);
  } while (Date.now() < deadline);
  return isGameRunning();
}

export interface CaptureOptions {
  readonly outDir?: string | undefined;
  readonly name?: string | undefined;
  readonly processName?: string | undefined;
  readonly width?: number | undefined;
  readonly height?: number | undefined;
  readonly jpeg?: boolean | undefined;
}

export interface CaptureResult {
  readonly path: string;
  readonly stdout: string;
}

/**
 * Raw grab of the game window via the adapted PowerShell helper. Requires the
 * game to be running and Windows (GDI + PowerShell). Never synthesises a frame.
 */
export async function captureWindow(
  options: CaptureOptions = {},
): Promise<CaptureResult> {
  if (process.platform !== "win32") {
    throw new Error("capture requires Windows (PowerShell + GDI)");
  }
  const outDir = options.outDir ?? DEFAULT_SHOTS;
  await mkdir(outDir, { recursive: true });
  const jpeg = options.jpeg ?? false;
  const extension = jpeg ? "jpg" : "png";
  const rawName = options.name
    ? options.name.toLowerCase().endsWith(`.${extension}`)
      ? options.name
      : `${options.name}.${extension}`
    : `${timestamp()}-munchkin.${extension}`;
  const outFile = path.join(outDir, rawName);

  const args = [
    "-NoProfile",
    "-NonInteractive",
    "-ExecutionPolicy",
    "Bypass",
    "-File",
    CAPTURE_SCRIPT,
    "-Process",
    options.processName ?? "Munchkin",
    "-Out",
    outFile,
  ];
  if (options.width && options.height) {
    args.push(
      "-Width",
      String(options.width),
      "-Height",
      String(options.height),
    );
  }
  if (jpeg) args.push("-Jpeg");

  const result = spawnSync("powershell.exe", args, {
    encoding: "utf8",
    timeout: 60_000,
  });
  if (result.error) throw result.error;
  if (result.status !== 0) {
    const detail = (result.stderr || result.stdout || "unknown error").trim();
    throw new Error(`window capture failed: ${detail}`);
  }
  return { path: outFile, stdout: (result.stdout ?? "").trim() };
}

// ---------------------------------------------------------------------------
// Manual screen checklist
// ---------------------------------------------------------------------------

export interface ManualScreen {
  readonly id: string;
  readonly title: string;
  readonly steps: string;
}

export const MANUAL_SCREENS: readonly ManualScreen[] = [
  {
    id: "01-main-menu",
    title: "Main menu (Russian selected)",
    steps:
      "Settings > Language > Russian. Return to the main menu. The menu must be Russian, with no empty labels.",
  },
  {
    id: "02-card-in-hand",
    title: "Card in hand",
    steps:
      "Start a solo game (or the tutorial) until a card is in your hand; open its details. Card name/type/rules must be Russian.",
  },
  {
    id: "03-combat",
    title: "Combat",
    steps:
      "Enter combat and open the combat UI. All combat labels, bonuses and buttons must be Russian.",
  },
  {
    id: "04-settings",
    title: "Settings",
    steps:
      "Open Settings/Options. Every label and value must be Russian; no English fallback lines.",
  },
  {
    id: "05-tutorial",
    title: "Tutorial",
    steps:
      "Open the tutorial (Training) and read the first steps. Text must be Russian, no tofu boxes.",
  },
];

async function ask(question: string): Promise<string> {
  const rl = createInterface({
    input: process.stdin,
    output: process.stdout,
  });
  try {
    return (await rl.question(question)).trim();
  } finally {
    rl.close();
  }
}

export interface ManualVerdict {
  readonly screen: string;
  readonly shot: string | null;
  readonly verdict: "pass" | "fail" | "skip" | "no-answer";
  readonly at: string;
}

// ---------------------------------------------------------------------------
// CLI
// ---------------------------------------------------------------------------

interface CliOptions {
  readonly command: string;
  readonly game: string | undefined;
  readonly payload: string | undefined;
  readonly out: string | undefined;
  readonly before: string | undefined;
  readonly locale: string | undefined;
  readonly apply: boolean;
  readonly interactive: boolean;
  readonly json: boolean;
  readonly exe: boolean;
  readonly uninstall: boolean;
  readonly dryRun: boolean;
  readonly saveLog: boolean;
  readonly wait: number;
  readonly pause: number;
  readonly help: boolean;
}

const USAGE = `Munchkin Multilang live-game E2E harness (dry-run by default)

Usage: node tools/e2e/e2e.mts <command> [options]

Commands:
  status                 Game path, buildid, our files, BepInEx, log
  snapshot               sha256 of game files -> tmp/e2e/hashes-before.json
  install                Plan a payload install (dry-run unless --apply)
  launch                 Start the game via Steam (or --exe)
  capture                Grab the game window -> tmp/e2e/shots/
  check-log              Parse BepInEx/LogOutput.log (locale=, applied=N/M, errors)
  verify                 Compare current hashes with the before snapshot
  uninstall              Remove BepInEx/plugins/MunchkinMultilang/ (dry-run unless --apply)
  all                    status -> snapshot -> install -> launch -> screens -> log -> verify

Options:
  --game <dir>           Game folder (default: Steam library detection)
  --payload <dir>        Extracted release payload for install/all
  --out <path>           Snapshot file (snapshot) or shots dir (capture)
  --before <file>        Baseline snapshot for verify
  --locale <code>        Expected locale in check-log, e.g. ru_RU
  --apply                Actually install/uninstall (without it: dry-run)
  --interactive          Human-driven screen checklist with Enter prompts (all)
  --exe                  Launch Munchkin.exe directly instead of steam://
  --uninstall            Remove the plugin at the end of all
  --json                 Machine-readable status/log/verify output
  --no-save              Do not copy the game log into tmp/e2e/logs/
  --wait <seconds>       Wait for the game process (default 180)
  --pause <seconds>      Pause for manual navigation in non-interactive all (default 45)
  --dry-run              Force dry-run for launch/all
  -h, --help             This help

Nothing is downloaded. UI navigation is human work; screenshots are raw grabs.`;

function parseArgs(argv: readonly string[]): CliOptions {
  let command = "help";
  let index = 0;
  if (argv[0] && !argv[0].startsWith("-")) {
    command = argv[0];
    index = 1;
  }

  const values: Record<string, string> = {};
  const flags = new Set<string>();
  const valueFlags = new Set([
    "--game",
    "--payload",
    "--out",
    "--before",
    "--locale",
    "--wait",
    "--pause",
  ]);

  for (; index < argv.length; index += 1) {
    const arg = argv[index] ?? "";
    if (valueFlags.has(arg)) {
      const value = argv[index + 1];
      if (value === undefined || value.startsWith("--")) {
        throw new Error(`${arg} requires a value`);
      }
      values[arg] = value;
      index += 1;
    } else if (arg.startsWith("-")) {
      flags.add(arg);
    } else {
      throw new Error(`unexpected argument: ${arg}`);
    }
  }

  const number = (name: string, fallback: number): number => {
    const raw = values[name];
    if (raw === undefined) return fallback;
    const parsed = Number(raw);
    if (!Number.isFinite(parsed) || parsed < 0) {
      throw new Error(`${name} expects a non-negative number`);
    }
    return parsed;
  };

  return {
    command,
    game: values["--game"],
    payload: values["--payload"],
    out: values["--out"],
    before: values["--before"],
    locale: values["--locale"],
    apply: flags.has("--apply"),
    interactive: flags.has("--interactive"),
    json: flags.has("--json"),
    exe: flags.has("--exe"),
    uninstall: flags.has("--uninstall"),
    dryRun: flags.has("--dry-run"),
    saveLog: !flags.has("--no-save"),
    wait: number("--wait", 180),
    pause: number("--pause", 45),
    help: flags.has("-h") || flags.has("--help"),
  };
}

const say = (line = ""): void => {
  console.log(line);
};

function printStatus(status: GameStatus): void {
  if (!status.gameDir) {
    say("game: not found");
    say(`  expected Steam app ${STEAM_APP_ID} (${GAME_DIR_NAME})`);
    say("  set MLX_GAME_DIR / MUNCHKIN_DIR or pass --game <dir>");
    return;
  }
  say(`game: ${status.gameDir}`);
  say(`  detected: ${status.detected ? "yes" : "no (Munchkin.exe missing)"}`);
  const build = status.buildId ?? "unknown";
  const buildMark = status.buildMatches ? "ok" : "WARNING";
  say(
    `  buildid: ${build} (expected ${status.expectedBuildId}) ${buildMark}` +
      (status.manifestPath ? `\n  manifest: ${status.manifestPath}` : ""),
  );
  if (!status.buildMatches) {
    say(
      "  warning: the mod is validated for build " +
        `${status.expectedBuildId}; re-run the E2E after a game update`,
    );
  }
  say(
    `  vanilla (no BepInEx/dotnet/winhttp/doorstop): ${status.vanilla ? "yes" : "no"}`,
  );
  say(
    `  BepInEx: root=${status.bepinex.root ? "yes" : "no"} ` +
      `core=${status.bepinex.core ? "yes" : "no"} ` +
      `plugin=${status.bepinex.pluginDir ? "yes" : "no"} ` +
      `files=${status.bepinex.pluginFiles} (${formatBytes(status.bepinex.pluginBytes)})`,
  );
  say(
    `  plugin locales: ${
      status.bepinex.locales.length > 0
        ? status.bepinex.locales.join(", ")
        : "none"
    }`,
  );
  say("  our files:");
  for (const entry of status.ourFiles) {
    const relative = status.gameDir
      ? toPosix(path.relative(status.gameDir, entry.path))
      : entry.path;
    const size = entry.bytes === null ? "" : ` (${formatBytes(entry.bytes)})`;
    say(`    ${relative}: ${entry.present ? `present${size}` : "absent"}`);
  }
  const logSize =
    status.log.bytes === null ? "" : `, ${formatBytes(status.log.bytes)}`;
  say(
    `  log: ${status.log.path} ` +
      `(${status.log.present ? `present${logSize}` : "absent"}` +
      `${status.log.modified ? `, ${status.log.modified}` : ""})`,
  );
}

function printPlan(plan: InstallPlan): void {
  say(`payload: ${plan.payloadDir}`);
  say(`entries: ${plan.entries.length > 0 ? plan.entries.join(", ") : "none"}`);
  say(`files: ${plan.files.length} (${formatBytes(plan.totalBytes)})`);
  for (const file of plan.files) {
    say(`  ${file.rel} (${formatBytes(file.size)})`);
  }
  if (plan.conflicts.length > 0) {
    say(`overwrites existing files: ${plan.conflicts.length}`);
    for (const conflict of plan.conflicts.slice(0, 10)) say(`  ! ${conflict}`);
    if (plan.conflicts.length > 10) say("  ...");
  }
  for (const warning of plan.warnings) say(`warning: ${warning}`);
  for (const reason of plan.blocked) say(`blocked: ${reason}`);
}

function printFindings(findings: LogFindings): void {
  say(`log: ${findings.logPath} (${findings.found ? "found" : "missing"})`);
  if (findings.headers.length > 0) {
    say("plugin header:");
    for (const header of findings.headers) say(`  ${header}`);
  }
  if (findings.locales.length === 0) {
    say("applied lines: none");
  } else {
    say("applied lines:");
    for (const entry of findings.locales) {
      const percent =
        entry.total > 0
          ? `${((entry.applied / entry.total) * 100).toFixed(1)}%`
          : "n/a";
      say(
        `  locale=${entry.locale} applied=${entry.applied}/${entry.total} (${percent})`,
      );
    }
  }
  if (findings.expectedLocale) {
    say(
      `expected locale ${findings.expectedLocale}: ` +
        (findings.expectedSeen ? "seen" : "NOT seen"),
    );
  }
  say(
    `errors: ${findings.errors.length}, warnings: ${findings.warnings.length}`,
  );
  for (const error of findings.errors.slice(0, 10)) say(`  [error] ${error}`);
  for (const warning of findings.warnings.slice(0, 5))
    say(`  [warn] ${warning}`);
}

function printDiff(diff: HashDiff): void {
  say(
    `unchanged: ${diff.unchanged}, changed: ${diff.changed.length}, ` +
      `added: ${diff.added.length}, removed: ${diff.removed.length}`,
  );
  for (const file of diff.changed.slice(0, 20)) say(`  changed: ${file}`);
  for (const file of diff.added.slice(0, 20)) say(`  added: ${file}`);
  for (const file of diff.removed.slice(0, 20)) say(`  removed: ${file}`);
  const total = diff.changed.length + diff.added.length + diff.removed.length;
  if (total > 60) say("  ... (see hashes-after.json for the full list)");
}

async function resolveGameOrThrow(explicit?: string): Promise<string> {
  if (explicit) {
    const resolved = path.resolve(explicit);
    if (!(await isDirectory(resolved))) {
      throw new Error(`game directory not found: ${resolved}`);
    }
    if (!(await isGameDir(resolved))) {
      throw new Error(
        `Munchkin.exe not found in ${resolved}; pass the game folder, not its parent`,
      );
    }
    return resolved;
  }
  const detected = await findGameDir();
  if (!detected) {
    throw new Error(
      "game not found; set MLX_GAME_DIR/MUNCHKIN_DIR or pass --game <dir>",
    );
  }
  return detected;
}

async function saveSnapshot(
  snapshot: HashSnapshot,
  target: string,
): Promise<void> {
  await mkdir(path.dirname(target), { recursive: true });
  await writeFile(target, `${JSON.stringify(snapshot, null, 2)}\n`, "utf8");
}

async function loadSnapshot(file: string): Promise<HashSnapshot> {
  const parsed: unknown = JSON.parse(await readFile(file, "utf8"));
  if (
    typeof parsed !== "object" ||
    parsed === null ||
    !("files" in parsed) ||
    typeof (parsed as { files?: unknown }).files !== "object"
  ) {
    throw new Error(`not a hash snapshot: ${file}`);
  }
  return parsed as HashSnapshot;
}

async function runInteractiveScreens(
  gameDir: string,
  outDir: string,
): Promise<ManualVerdict[]> {
  const verdicts: ManualVerdict[] = [];
  for (const screen of MANUAL_SCREENS) {
    say("");
    say(`=== ${screen.title} ===`);
    say(screen.steps);
    await ask("Press Enter when the screen is ready (Ctrl+C aborts)... ");
    let shot: string | null = null;
    try {
      const capture = await captureWindow({
        outDir,
        name: screen.id,
      });
      shot = capture.path;
      say(`captured: ${shot}`);
    } catch (error) {
      say(`capture failed: ${(error as Error).message}`);
    }
    const answer = (
      await ask(`Verdict for ${screen.id}: [p]ass / [f]ail / [s]kip > `)
    ).toLowerCase();
    const verdict: ManualVerdict["verdict"] = answer.startsWith("p")
      ? "pass"
      : answer.startsWith("f")
        ? "fail"
        : answer.startsWith("s")
          ? "skip"
          : "no-answer";
    verdicts.push({
      screen: screen.id,
      shot,
      verdict,
      at: new Date().toISOString(),
    });
  }

  const checklist = path.join(STATE_DIR, "manual-checklist.json");
  await mkdir(STATE_DIR, { recursive: true });
  await writeFile(
    checklist,
    `${JSON.stringify(
      { gameDir, generatedAt: new Date().toISOString(), verdicts },
      null,
      2,
    )}\n`,
    "utf8",
  );
  say(`manual checklist: ${checklist}`);
  return verdicts;
}

async function commandInstall(options: CliOptions): Promise<number> {
  if (!options.payload) throw new Error("install requires --payload <dir>");
  const gameDir = await resolveGameOrThrow(options.game);
  const plan = await buildInstallPlan(gameDir, options.payload);
  say(`install plan (${options.apply ? "apply" : "dry-run"})`);
  say(`game: ${plan.gameDir}`);
  printPlan(plan);
  if (plan.blocked.length > 0) return 2;
  if (!options.apply) {
    say("dry-run: nothing was written. Pass --apply to copy these files.");
    return 0;
  }
  if (isGameRunning()) {
    throw new Error(
      "Munchkin.exe is running; close the game before installing",
    );
  }
  say("copying...");
  const result = await applyInstallPlan(plan, (relative) =>
    say(`  ${relative}`),
  );
  say(`installed ${result.copied} files (${formatBytes(result.bytes)})`);
  say("next: restart the game and select Russian in Settings > Language");
  return 0;
}

async function commandUninstall(options: CliOptions): Promise<number> {
  const gameDir = await resolveGameOrThrow(options.game);
  const plan = await planUninstall(gameDir);
  say(`uninstall plan (${options.apply ? "apply" : "dry-run"})`);
  say(`target: ${plan.dir}`);
  if (!plan.present) {
    say("plugin directory is absent; nothing to remove");
    return 0;
  }
  say(`files: ${plan.files} (${formatBytes(plan.bytes)})`);
  if (!options.apply) {
    say(
      "dry-run: nothing was removed. Pass --apply to delete the plugin folder.",
    );
    return 0;
  }
  if (isGameRunning()) {
    throw new Error(
      "Munchkin.exe is running; close the game before uninstalling",
    );
  }
  const result = await applyUninstall(plan);
  say(
    result.removed
      ? `removed ${result.files} files from ${plan.dir}`
      : "plugin directory is absent; nothing to remove",
  );
  say(
    "BepInEx/, dotnet/, winhttp.dll and doorstop_config.ini were left in place; " +
      "remove them manually if no other BepInEx mod uses this game.",
  );
  return 0;
}

async function commandCheckLog(options: CliOptions): Promise<number> {
  const gameDir = await resolveGameOrThrow(options.game);
  const findings = await readLogFindings(gameDir, options.locale);
  if (options.json) {
    say(JSON.stringify(findings, null, 2));
  } else {
    printFindings(findings);
  }
  if (findings.found && options.saveLog) {
    await mkdir(DEFAULT_LOGS, { recursive: true });
    const saved = path.join(DEFAULT_LOGS, `${timestamp()}-LogOutput.log`);
    await copyFile(findings.logPath, saved);
    if (!options.json) say(`saved log copy: ${saved}`);
  }
  return findings.ok ? 0 : 1;
}

async function commandVerify(options: CliOptions): Promise<number> {
  const gameDir = await resolveGameOrThrow(options.game);
  const beforeFile = options.before
    ? path.resolve(options.before)
    : DEFAULT_BEFORE;
  if (!(await exists(beforeFile))) {
    throw new Error(
      `baseline snapshot not found: ${beforeFile} (run snapshot first)`,
    );
  }
  const before = await loadSnapshot(beforeFile);
  if (path.resolve(before.gameDir) !== path.resolve(gameDir)) {
    throw new Error(
      `baseline belongs to another game folder: ${before.gameDir}`,
    );
  }
  const after = await snapshotGame(gameDir);
  const diff = compareSnapshots(before, after);
  await saveSnapshot(after, DEFAULT_AFTER);
  say(`baseline: ${beforeFile} (${before.generatedAt})`);
  say(`current:  ${after.generatedAt} -> ${DEFAULT_AFTER}`);
  if (before.buildId !== after.buildId) {
    say(
      `warning: buildid changed ${before.buildId ?? "unknown"} -> ` +
        `${after.buildId ?? "unknown"}; the game was updated, re-snapshot`,
    );
  }
  if (options.json) say(JSON.stringify(diff, null, 2));
  else printDiff(diff);
  return diff.changed.length + diff.added.length + diff.removed.length === 0
    ? 0
    : 1;
}

async function commandAll(options: CliOptions): Promise<number> {
  const gameDir = await resolveGameOrThrow(options.game);
  if (!options.payload) throw new Error("all requires --payload <dir>");
  const failures: string[] = [];

  say("=== 1/9 status ===");
  const status = await getGameStatus(gameDir);
  printStatus(status);
  if (!status.detected)
    throw new Error("Munchkin.exe not found in game folder");

  say("");
  say("=== 2/9 install plan ===");
  const plan = await buildInstallPlan(gameDir, options.payload);
  printPlan(plan);
  if (plan.blocked.length > 0) return 2;
  if (!options.apply) {
    say("");
    say("dry-run: nothing was written and the game was not launched.");
    say("Pass --apply to run the real sequence.");
    return 0;
  }
  if (isGameRunning()) {
    throw new Error(
      "Munchkin.exe is running; close the game before installing",
    );
  }

  say("");
  say("=== 3/9 baseline snapshot ===");
  const before = await snapshotGame(gameDir);
  await saveSnapshot(before, DEFAULT_BEFORE);
  say(
    `snapshot: ${Object.keys(before.files).length} files -> ${DEFAULT_BEFORE}`,
  );

  say("");
  say("=== 4/9 install ===");
  await applyInstallPlan(plan);
  say(`installed ${plan.files.length} files (${formatBytes(plan.totalBytes)})`);

  say("");
  say("=== 5/9 launch ===");
  const launch = launchGame({
    gameDir,
    mode: options.exe ? "exe" : "steam",
    dryRun: options.dryRun,
  });
  say(`launched: ${launch.target}`);
  if (options.dryRun) {
    say("--dry-run: stopped after install/launch plan");
    return 0;
  }

  say("");
  say("=== 6/9 wait for the game ===");
  const running = await waitForGame(options.wait);
  if (!running) {
    failures.push("game process did not appear");
    say(
      "warning: Munchkin.exe was not detected; continuing with captures may fail",
    );
  } else {
    say("Munchkin.exe is running");
  }

  say("");
  say("=== 7/9 screens (human navigation) ===");
  const shotsDir = options.out ? path.resolve(options.out) : DEFAULT_SHOTS;
  if (options.interactive) {
    const verdicts = await runInteractiveScreens(gameDir, shotsDir);
    for (const verdict of verdicts) {
      if (verdict.verdict === "fail") {
        failures.push(`screen ${verdict.screen} marked fail`);
      }
    }
  } else {
    say(
      `Select Russian in Settings > Language, then visit the manual checklist ` +
        `screens (main menu, card in hand, combat, settings, tutorial).`,
    );
    say(`Waiting ${options.pause}s, then capturing one frame...`);
    await sleep(options.pause * 1000);
    try {
      const capture = await captureWindow({ outDir: shotsDir });
      say(`captured: ${capture.path}`);
    } catch (error) {
      failures.push(`capture failed: ${(error as Error).message}`);
      say(`capture failed: ${(error as Error).message}`);
    }
  }

  say("");
  say("=== 8/9 log ===");
  const findings = await readLogFindings(gameDir, options.locale);
  printFindings(findings);
  if (!findings.ok) failures.push("log check did not pass");
  if (findings.found && options.saveLog) {
    await mkdir(DEFAULT_LOGS, { recursive: true });
    const saved = path.join(DEFAULT_LOGS, `${timestamp()}-LogOutput.log`);
    await copyFile(findings.logPath, saved);
    say(`saved log copy: ${saved}`);
  }

  say("");
  say("=== 9/9 verify game hashes ===");
  const after = await snapshotGame(gameDir);
  const diff = compareSnapshots(before, after);
  await saveSnapshot(after, DEFAULT_AFTER);
  printDiff(diff);
  if (diff.changed.length + diff.added.length + diff.removed.length > 0) {
    failures.push("game files changed");
  }

  if (options.uninstall) {
    say("");
    say("=== cleanup: uninstall plugin ===");
    if (isGameRunning()) {
      say("warning: game is running; close it and run uninstall separately");
    } else {
      const uninstallPlan = await planUninstall(gameDir);
      const result = await applyUninstall(uninstallPlan);
      say(
        result.removed
          ? `removed ${result.files} plugin files`
          : "plugin directory was already absent",
      );
    }
  }

  say("");
  if (failures.length > 0) {
    say(`FAILED: ${failures.length} issue(s)`);
    for (const failure of failures) say(`  - ${failure}`);
    return 1;
  }
  say("PASS: install, launch, screens, log and hashes are consistent");
  return 0;
}

export async function main(
  argv: readonly string[] = process.argv.slice(2),
): Promise<number> {
  let options: CliOptions;
  try {
    options = parseArgs(argv);
  } catch (error) {
    say((error as Error).message);
    say("");
    say(USAGE);
    return 2;
  }

  if (options.help || options.command === "help") {
    say(USAGE);
    return 0;
  }

  try {
    switch (options.command) {
      case "status": {
        const status = await getGameStatus(options.game);
        if (options.json) say(JSON.stringify(status, null, 2));
        else printStatus(status);
        return status.detected ? 0 : 2;
      }
      case "snapshot": {
        const gameDir = await resolveGameOrThrow(options.game);
        const snapshot = await snapshotGame(gameDir);
        const target = options.out ? path.resolve(options.out) : DEFAULT_BEFORE;
        await saveSnapshot(snapshot, target);
        say(`game: ${snapshot.gameDir}`);
        say(`buildid: ${snapshot.buildId ?? "unknown"}`);
        say(
          `files: ${Object.keys(snapshot.files).length} -> ${target} ` +
            `(excluded: ${snapshot.excluded.join(", ")})`,
        );
        return 0;
      }
      case "install":
        return await commandInstall(options);
      case "launch": {
        const gameDir = options.game
          ? await resolveGameOrThrow(options.game)
          : await findGameDir();
        const result = launchGame({
          gameDir: gameDir ?? undefined,
          mode: options.exe ? "exe" : "steam",
          dryRun: options.dryRun,
        });
        say(`launch: ${result.target} (mode=${result.mode})`);
        if (result.dryRun) {
          say("dry-run: the game was not started");
          return 0;
        }
        if (options.wait > 0) {
          const running = await waitForGame(options.wait);
          say(
            running
              ? "Munchkin.exe is running"
              : "Munchkin.exe was not detected",
          );
          return running ? 0 : 1;
        }
        return 0;
      }
      case "capture": {
        const result = await captureWindow({
          outDir: options.out ? path.resolve(options.out) : DEFAULT_SHOTS,
        });
        say(`captured: ${result.path}`);
        return 0;
      }
      case "check-log":
        return await commandCheckLog(options);
      case "verify":
        return await commandVerify(options);
      case "uninstall":
        return await commandUninstall(options);
      case "all":
        return await commandAll(options);
      default:
        say(`unknown command: ${options.command}`);
        say("");
        say(USAGE);
        return 2;
    }
  } catch (error) {
    say(`error: ${(error as Error).message}`);
    return 2;
  }
}

const entry = process.argv[1];
const isEntrypoint =
  entry !== undefined &&
  import.meta.url === pathToFileURL(path.resolve(entry)).href;

if (isEntrypoint) {
  main()
    .then((code) => {
      process.exitCode = code;
    })
    .catch((error: unknown) => {
      console.error(error);
      process.exitCode = 2;
    });
}
