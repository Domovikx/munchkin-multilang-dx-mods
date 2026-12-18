#!/usr/bin/env node
/**
 * Release builder: staging directory with `main.7z`, manager exe, `manifest.json`
 * and `SHA256SUMS.txt`.
 *
 * Safety model:
 * - dry-run / staging is the default; `--publish` is explicit;
 * - `--publish` is additionally blocked by the legal gate in `EULA-RISK.md`
 *   (`YYYY-MM-DD — GO — <who>`) and by the version/git gates;
 * - all git/gh/7z commands go through injectable Runner/Archiver interfaces,
 *   so tests never touch the network, git tags or the real repo.
 *
 * Usage:
 *   node tools/release/build_release.mts --tag v2026.12.15-1430 --dry
 *   node tools/release/build_release.mts --tag v2026.12.15-1430 --plan
 *   node tools/release/build_release.mts --tag v2026.12.15-1430 --publish
 *   node tools/release/build_release.mts --check-legal
 */
import { spawnSync } from "node:child_process";
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { LANGUAGE_REGISTRY } from "../../packages/core/src/languages.mts";
import { checkLegalFile, type LegalGateResult } from "./legal.mts";
import {
  SHA256SUMS_NAME,
  MANIFEST_NAME,
  MAIN_ARCHIVE_NAME,
  collectLanguages,
  createManifest,
  fileInfo,
  formatSha256Sums,
  managerAssetName,
  parseManifest,
  validateManifest,
  type ManifestLanguage,
  type ManifestV1,
} from "./manifest.mts";
import { checkVersion, parseTag, tagFromDate } from "./version.mts";

export interface CommandResult {
  readonly status: number;
  readonly stdout: string;
  readonly stderr: string;
}

export interface Runner {
  run(
    command: string,
    args: readonly string[],
    options?: { readonly cwd?: string },
  ): CommandResult;
}

export function createSystemRunner(): Runner {
  return {
    run(command, args, options) {
      const result = spawnSync(command, [...args], {
        cwd: options?.cwd,
        encoding: "utf8",
        windowsHide: true,
        shell: false,
      });
      return {
        status: result.status ?? (result.error ? 1 : 0),
        stdout: result.stdout ?? "",
        stderr: result.stderr ?? (result.error ? result.error.message : ""),
      };
    },
  };
}

export interface Archiver {
  isAvailable(): boolean;
  createArchive(
    archivePath: string,
    cwd: string,
    entries: readonly string[],
  ): void;
  testArchive(archivePath: string): void;
  listArchive(archivePath: string): string[];
}

export function findSevenZip(runner: Runner): string | null {
  const fromEnv =
    process.env.SEVEN_ZIP ?? process.env["7Z_EXE"] ?? process.env["7Z"];
  if (fromEnv && fs.existsSync(fromEnv)) return fromEnv;
  const candidates = [
    "C:\\Program Files\\7-Zip\\7z.exe",
    "C:\\Program Files (x86)\\7-Zip\\7z.exe",
  ];
  for (const candidate of candidates) {
    if (fs.existsSync(candidate)) return candidate;
  }
  const probe = runner.run("7z", ["i"]);
  if (probe.status === 0) return "7z";
  const probeZz = runner.run("7zz", ["i"]);
  if (probeZz.status === 0) return "7zz";
  return null;
}

export function createSevenZipArchiver(runner: Runner): Archiver {
  let cached: string | null | undefined;
  const exe = (): string | null => {
    if (cached === undefined) cached = findSevenZip(runner);
    return cached;
  };
  return {
    isAvailable() {
      return exe() !== null;
    },
    createArchive(archivePath, cwd, entries) {
      const bin = exe();
      if (!bin) throw new Error("7z executable not found");
      const result = runner.run(
        bin,
        ["a", "-mx=9", "-t7z", archivePath, ...entries],
        { cwd },
      );
      if (result.status !== 0) {
        throw new Error(
          `7z a failed (${result.status}): ${result.stderr || result.stdout}`,
        );
      }
    },
    testArchive(archivePath) {
      const bin = exe();
      if (!bin) throw new Error("7z executable not found");
      const result = runner.run(bin, ["t", archivePath]);
      if (result.status !== 0) {
        throw new Error(
          `7z t failed (${result.status}): ${result.stderr || result.stdout}`,
        );
      }
    },
    listArchive(archivePath) {
      const bin = exe();
      if (!bin) throw new Error("7z executable not found");
      const result = runner.run(bin, ["l", "-slt", archivePath]);
      if (result.status !== 0) {
        throw new Error(
          `7z l failed (${result.status}): ${result.stderr || result.stdout}`,
        );
      }
      return parseSevenZipList(result.stdout);
    },
  };
}

export function parseSevenZipList(output: string): string[] {
  const lines = output.replace(/\r\n/g, "\n").split("\n");
  let separator = -1;
  for (let index = 0; index < lines.length; index += 1) {
    if ((lines[index] ?? "").trim().startsWith("----------")) {
      separator = index;
      break;
    }
  }
  const body = separator >= 0 ? lines.slice(separator + 1) : lines;
  const entries: string[] = [];
  let currentPath: string | null = null;
  let isFolder = false;
  const flush = (): void => {
    if (currentPath && !isFolder) {
      entries.push(currentPath.replace(/\\/g, "/").replace(/^\.\//, ""));
    }
  };
  for (const line of body) {
    const trimmed = line.trim();
    if (!trimmed) {
      flush();
      currentPath = null;
      isFolder = false;
      continue;
    }
    if (trimmed.startsWith("Path = ")) {
      currentPath = trimmed.slice("Path = ".length).trim();
    } else if (trimmed === "Folder = +") {
      isFolder = true;
    }
  }
  flush();
  return entries;
}

export const FORBIDDEN_EXTENSIONS: readonly string[] = [
  ".exe",
  ".cmd",
  ".ps1",
  ".bat",
];

export interface EntryValidationResult {
  readonly ok: boolean;
  readonly errors: readonly string[];
}

function normalizeEntry(entry: string): string {
  return entry.replace(/\\/g, "/").replace(/^\.\//, "");
}

/**
 * Nexus-clean checks for archive entries: no executables/scripts, no game
 * data directory, no game assembly/exe, no base `en_US` table.
 */
export function validateArchiveEntries(
  entries: readonly string[],
): EntryValidationResult {
  const errors: string[] = [];
  for (const raw of entries) {
    const entry = normalizeEntry(raw);
    if (!entry) continue;
    if (entry.startsWith("/") || /^[A-Za-z]:/.test(entry)) {
      errors.push(`forbidden absolute path: ${entry}`);
      continue;
    }
    const segments = entry.split("/");
    if (segments.some((segment) => segment === "..")) {
      errors.push(`forbidden path traversal: ${entry}`);
      continue;
    }
    const lower = entry.toLowerCase();
    const basename = (segments[segments.length - 1] ?? "").toLowerCase();
    const ext = path.posix.extname(basename);
    if (FORBIDDEN_EXTENSIONS.includes(ext)) {
      errors.push(`forbidden file extension (${ext}): ${entry}`);
    }
    if (segments.some((segment) => segment.toLowerCase() === "munchkin_data")) {
      errors.push(`forbidden game data path (Munchkin_Data): ${entry}`);
    }
    if (basename === "munchkin.exe" || basename === "gameassembly.dll") {
      errors.push(`forbidden game file: ${entry}`);
    }
    if (
      basename === "en.txt" ||
      basename === "en_us.txt" ||
      basename === "en-us.txt" ||
      lower.includes("en_us")
    ) {
      errors.push(`forbidden base en_US table: ${entry}`);
    }
  }
  return { ok: errors.length === 0, errors };
}

const REQUIRED_ROOT_LICENSES = [
  "LICENSE",
  "LICENSE-CONTENT",
  "NOTICE-FANWORK.md",
  "THIRD-PARTY-NOTICES.md",
] as const;

const REQUIRED_LICENSE_TEXTS = [
  "LICENSES/LGPL-2.1.txt",
  "LICENSES/LGPL-3.0.txt",
  "LICENSES/OFL-1.1.txt",
] as const;

export function validateReleaseArchive(
  entries: readonly string[],
): EntryValidationResult {
  const normalized = entries.map(normalizeEntry);
  const baseErrors = validateArchiveEntries(normalized).errors.slice();
  const lower = new Set(normalized.map((entry) => entry.toLowerCase()));
  const errors: string[] = [...baseErrors];
  for (const required of REQUIRED_ROOT_LICENSES) {
    if (!normalized.includes(required)) {
      errors.push(`missing license/notice file in archive: ${required}`);
    }
  }
  for (const required of REQUIRED_LICENSE_TEXTS) {
    if (!lower.has(required.toLowerCase())) {
      errors.push(`missing license text in archive: ${required}`);
    }
  }
  if (!lower.has("winhttp.dll")) errors.push("missing winhttp.dll in archive");
  if (!lower.has("doorstop_config.ini")) {
    errors.push("missing doorstop_config.ini in archive");
  }
  if (!lower.has("bepinex/config/bepinex.cfg")) {
    errors.push("missing BepInEx/config/BepInEx.cfg preset in archive");
  }
  const pluginPrefix = "bepinex/plugins/munchkinmultilang/";
  if (!lower.has(`${pluginPrefix}munchkinmultilang.dll`)) {
    errors.push(
      "missing BepInEx/plugins/MunchkinMultilang/MunchkinMultilang.dll in archive",
    );
  }
  if (
    !normalized.some(
      (entry) =>
        entry.toLowerCase().startsWith(`${pluginPrefix}languages/`) &&
        entry.toLowerCase().endsWith(".txt"),
    )
  ) {
    errors.push(
      "missing BepInEx/plugins/MunchkinMultilang/languages/*.txt in archive",
    );
  }
  if (
    !normalized.some((entry) => entry.toLowerCase().startsWith("bepinex/core/"))
  ) {
    errors.push("missing BepInEx/core files in archive");
  }
  if (!normalized.some((entry) => entry.toLowerCase().startsWith("dotnet/"))) {
    errors.push("missing dotnet files in archive");
  }
  return { ok: errors.length === 0, errors };
}

function walkFiles(dir: string, prefix = ""): string[] {
  const out: string[] = [];
  for (const entry of fs
    .readdirSync(dir, { withFileTypes: true })
    .sort((a, b) => a.name.localeCompare(b.name))) {
    const rel = prefix ? `${prefix}/${entry.name}` : entry.name;
    const full = path.join(dir, entry.name);
    if (entry.isDirectory()) {
      out.push(...walkFiles(full, rel));
    } else if (entry.isFile()) {
      out.push(rel);
    }
  }
  return out;
}

function collectTree(
  sourceDir: string,
  destPrefix: string,
  label: string,
  map: Map<string, string>,
): void {
  if (!fs.existsSync(sourceDir) || !fs.statSync(sourceDir).isDirectory()) {
    throw new Error(`${label} directory not found: ${sourceDir}`);
  }
  const files = walkFiles(sourceDir);
  if (files.length === 0) {
    throw new Error(`${label} directory is empty: ${sourceDir}`);
  }
  for (const rel of files) {
    map.set(`${destPrefix}/${rel}`, path.join(sourceDir, rel));
  }
}

function addRequiredFile(
  file: string,
  dest: string,
  label: string,
  map: Map<string, string>,
): void {
  if (!fs.existsSync(file) || !fs.statSync(file).isFile()) {
    throw new Error(`${label} not found: ${file}`);
  }
  map.set(dest, file);
}

export interface PayloadPaths {
  readonly bepinexRoot: string;
  readonly dotnetDir: string;
  readonly runtimeDir: string;
  readonly dllPath: string;
  readonly fontsDir: string;
  readonly flagsDir: string;
  readonly languagesDir: string;
  readonly managerExe: string | null;
}

export interface PayloadPlan {
  /** dest path in archive (posix) -> absolute source file */
  readonly files: ReadonlyMap<string, string>;
  readonly topLevel: readonly string[];
  readonly paths: PayloadPaths;
}

function detectManagerExe(root: string): string | null {
  const releaseDir = path.join(
    root,
    "apps",
    "manager",
    "src-tauri",
    "target",
    "release",
  );
  if (!fs.existsSync(releaseDir)) return null;
  const preferred = [
    "munchkin-multilang-manager.exe",
    "Munchkin Multilang.exe",
  ];
  for (const name of preferred) {
    const candidate = path.join(releaseDir, name);
    if (fs.existsSync(candidate) && fs.statSync(candidate).isFile()) {
      return candidate;
    }
  }
  const exes = fs
    .readdirSync(releaseDir)
    .filter(
      (name) =>
        name.toLowerCase().endsWith(".exe") &&
        !name.toLowerCase().startsWith("build-script-"),
    )
    .sort();
  for (const name of exes) {
    const candidate = path.join(releaseDir, name);
    if (fs.statSync(candidate).isFile()) return candidate;
  }
  return null;
}

export interface ResolvedBuildPaths {
  readonly eulaFile: string;
  readonly staging: string;
  readonly bepinexRoot: string;
  readonly dotnetDir: string;
  readonly runtimeDir: string;
  readonly dllPath: string;
  readonly fontsDir: string;
  readonly flagsDir: string;
  readonly languagesDir: string;
  readonly managerExe: string | null;
}

export interface BuildReleaseOptions {
  readonly root: string;
  readonly tag?: string;
  readonly staging?: string;
  readonly dry?: boolean;
  readonly publish?: boolean;
  readonly strict?: boolean;
  readonly planOnly?: boolean;
  readonly checkLegalOnly?: boolean;
  readonly bepinexDir?: string;
  readonly dotnetDir?: string;
  readonly payloadDir?: string;
  readonly dllPath?: string;
  readonly runtimeDir?: string;
  readonly fontsDir?: string;
  readonly flagsDir?: string;
  readonly languagesDir?: string;
  readonly managerExe?: string;
  readonly buildManager?: boolean;
  readonly buildRuntime?: boolean;
  readonly bepinexInteropDir?: string;
  readonly eulaFile?: string;
  readonly gameBuildMin?: string;
  readonly gameBuildMax?: string;
  readonly notes?: string;
  readonly notesFile?: string;
  readonly archiver?: Archiver;
  readonly runner?: Runner;
  readonly now?: Date;
  readonly log?: (line: string) => void;
  /** Test hook: allow version mismatch when publishing (never used by CLI). */
  readonly allowVersionMismatch?: boolean;
}

export interface PublishStep {
  readonly command: string;
  readonly args: readonly string[];
  readonly cwd: string;
}

export interface ReleaseResult {
  readonly exitCode: number;
  readonly tag: string;
  readonly staging: string | null;
  readonly manifest: ManifestV1 | null;
  readonly warnings: readonly string[];
  readonly errors: readonly string[];
  readonly legal: LegalGateResult | null;
  readonly publishSteps: readonly PublishStep[];
  readonly executedCommands: readonly PublishStep[];
  readonly planOnly: boolean;
}

type CliOptionsBag = {
  -readonly [K in keyof BuildReleaseOptions]?: BuildReleaseOptions[K];
} & { checkLegalOnly?: boolean };

interface CliOptions {
  readonly parseError?: string;
  readonly help?: boolean;
  readonly options: CliOptionsBag;
}

function parseCli(argv: string[]): CliOptions {
  const repoRoot = path.resolve(
    path.dirname(fileURLToPath(import.meta.url)),
    "..",
    "..",
  );
  const options: CliOptionsBag = {
    root: repoRoot,
    dry: true,
  };
  let sawDry = false;
  let sawPublish = false;
  let parseError: string | null = null;
  const stringFlags = new Map<string, keyof BuildReleaseOptions>([
    ["--tag", "tag"],
    ["--staging", "staging"],
    ["--bepinex-dir", "bepinexDir"],
    ["--dotnet-dir", "dotnetDir"],
    ["--payload", "payloadDir"],
    ["--dll", "dllPath"],
    ["--runtime-dir", "runtimeDir"],
    ["--fonts-dir", "fontsDir"],
    ["--flags-dir", "flagsDir"],
    ["--languages-dir", "languagesDir"],
    ["--manager-exe", "managerExe"],
    ["--bepinex-interop-dir", "bepinexInteropDir"],
    ["--eula-file", "eulaFile"],
    ["--game-build-min", "gameBuildMin"],
    ["--game-build-max", "gameBuildMax"],
    ["--notes", "notes"],
    ["--notes-file", "notesFile"],
  ]);
  const pathFlags = new Set<string>([
    "--staging",
    "--bepinex-dir",
    "--dotnet-dir",
    "--payload",
    "--dll",
    "--runtime-dir",
    "--fonts-dir",
    "--flags-dir",
    "--languages-dir",
    "--manager-exe",
    "--bepinex-interop-dir",
    "--eula-file",
    "--notes-file",
  ]);
  for (let i = 0; i < argv.length; i += 1) {
    const arg = argv[i] ?? "";
    if (arg === "--help" || arg === "-h") return { help: true, options };
    if (arg === "--root") {
      const value = argv[++i];
      if (value === undefined) {
        parseError = "--root requires a value";
        break;
      }
      options.root = path.resolve(value);
      continue;
    }
    if (arg === "--dry" || arg === "--dry-run") {
      sawDry = true;
      continue;
    }
    if (arg === "--publish") {
      sawPublish = true;
      continue;
    }
    if (arg === "--strict") {
      options.strict = true;
      continue;
    }
    if (arg === "--plan") {
      options.planOnly = true;
      continue;
    }
    if (arg === "--check-legal") {
      options.checkLegalOnly = true;
      continue;
    }
    if (arg === "--build-manager") {
      options.buildManager = true;
      continue;
    }
    if (arg === "--build-runtime") {
      options.buildRuntime = true;
      continue;
    }
    if (arg === "--allow-version-mismatch") {
      options.allowVersionMismatch = true;
      continue;
    }
    const key = stringFlags.get(arg);
    if (key) {
      const value = argv[++i];
      if (value === undefined) {
        parseError = `${arg} requires a value`;
        break;
      }
      const resolved = pathFlags.has(arg) ? path.resolve(value) : value;
      (options as Record<string, unknown>)[key] = resolved;
      continue;
    }
    parseError = `unknown argument: ${arg}`;
    break;
  }
  if (parseError) return { parseError, options };
  if (sawDry && sawPublish) {
    return {
      parseError: "--dry and --publish are mutually exclusive",
      options,
    };
  }
  if (sawPublish) {
    options.publish = true;
    options.dry = false;
  } else if (sawDry) {
    options.dry = true;
  }
  return { options };
}

function printUsage(): void {
  console.log(
    [
      "usage: build_release.mts [options]",
      "",
      "Release preparation (dry-run/staging by default):",
      "  --tag <vYYYY.MM.DD-HHMM>   release tag (default: current UTC minute)",
      "  --dry, --dry-run           stage only, never tag/release (default)",
      "  --plan                     print the payload/staging plan only, no writes",
      "  --staging <dir>            staging dir (default: dist/release/<tag>)",
      "  --root <dir>               repository root (default: this repo)",
      "  --strict                   missing manager exe / version mismatch fail",
      "  --eula-file <file>         legal gate file (default: EULA-RISK.md)",
      "  --game-build-min <id>      minimum supported game buildid",
      "  --game-build-max <id>      maximum supported game buildid",
      "  --notes <text> | --notes-file <file>",
      "",
      "Sources:",
      "  --bepinex-dir <dir>        dir with BepInEx/core, dotnet, winhttp.dll, doorstop_config.ini",
      "  --dotnet-dir <dir>         dotnet runtime dir (default: <bepinex-dir>/dotnet)",
      "  --payload <dir>            prebuilt payload root (overrides bepinex/dotnet sources)",
      "  --dll <file>               plugin DLL (default: runtime/MunchkinMultilang/bin/Release/net6.0/MunchkinMultilang.dll)",
      "  --runtime-dir <dir>        runtime dir with fonts/ and flags/",
      "  --fonts-dir <dir> --flags-dir <dir> --languages-dir <dir>",
      "  --build-runtime            build plugin with dotnet (needs interop)",
      "  --bepinex-interop-dir <dir>",
      "  --manager-exe <file>       portable manager exe",
      "  --build-manager            run Tauri release build before packaging",
      "",
      "Publication (blocked without legal GO):",
      "  --publish                  build staging, check gates, tag/push/gh release, ledger",
      "  --check-legal              only check EULA-RISK.md decision line",
    ].join("\n"),
  );
}

const DEFAULT_GAME_BUILD = "22202510";

export interface ReleasePlanSummary {
  readonly tag: string;
  readonly staging: string;
  readonly topLevel: readonly string[];
  readonly files: readonly string[];
  readonly managerExe: string | null;
  readonly languages: readonly ManifestLanguage[];
}

function resolvePaths(
  options: BuildReleaseOptions,
  tag: string,
): ResolvedBuildPaths {
  const root = path.resolve(options.root);
  const bepinexRoot = options.payloadDir
    ? path.resolve(options.payloadDir)
    : options.bepinexDir
      ? path.resolve(options.bepinexDir)
      : path.join(root, "tmp", "bepinex", "ext");
  const dotnetDir = options.dotnetDir
    ? path.resolve(options.dotnetDir)
    : path.join(bepinexRoot, "dotnet");
  const runtimeDir = options.runtimeDir
    ? path.resolve(options.runtimeDir)
    : path.join(root, "runtime", "MunchkinMultilang");
  const dllPath = options.dllPath
    ? path.resolve(options.dllPath)
    : path.join(
        runtimeDir,
        "bin",
        "Release",
        "net6.0",
        "MunchkinMultilang.dll",
      );
  const fontsDir = options.fontsDir
    ? path.resolve(options.fontsDir)
    : path.join(runtimeDir, "fonts");
  const flagsDir = options.flagsDir
    ? path.resolve(options.flagsDir)
    : path.join(runtimeDir, "flags");
  const languagesDir = options.languagesDir
    ? path.resolve(options.languagesDir)
    : path.join(root, "dist", "languages");
  const managerExe = options.managerExe
    ? path.resolve(options.managerExe)
    : null;
  const staging = options.staging
    ? path.resolve(options.staging)
    : path.join(root, "dist", "release", tag);
  const eulaFile = options.eulaFile
    ? path.resolve(options.eulaFile)
    : path.join(root, "EULA-RISK.md");
  return {
    eulaFile,
    staging,
    bepinexRoot,
    dotnetDir,
    runtimeDir,
    dllPath,
    fontsDir,
    flagsDir,
    languagesDir,
    managerExe,
  };
}

function buildPayloadPlan(
  options: BuildReleaseOptions,
  paths: ResolvedBuildPaths,
  warnings: string[],
  runner: Runner,
  log: (line: string) => void,
): PayloadPlan {
  const root = path.resolve(options.root);
  if (options.buildRuntime) {
    const interop = options.bepinexInteropDir;
    if (!interop) {
      throw new Error(
        "--build-runtime requires --bepinex-interop-dir <game>/BepInEx/interop",
      );
    }
    const project = path.join(
      root,
      "runtime",
      "MunchkinMultilang",
      "MunchkinMultilang.csproj",
    );
    const npm = process.platform === "win32" ? "dotnet.exe" : "dotnet";
    log(`building runtime plugin: ${project}`);
    const result = runner.run(
      npm,
      [
        "build",
        project,
        "-c",
        "Release",
        "-p:BepInExCoreDir=" + path.join(paths.bepinexRoot, "BepInEx", "core"),
        "-p:BepInExInteropDir=" + interop,
      ],
      { cwd: root },
    );
    if (result.status !== 0) {
      throw new Error(
        `dotnet build runtime failed (${result.status}): ${result.stderr || result.stdout}`,
      );
    }
  }

  const files = new Map<string, string>();
  const bepinexName = "BepInEx";
  collectTree(
    path.join(paths.bepinexRoot, bepinexName, "core"),
    "BepInEx/core",
    "BepInEx/core",
    files,
  );
  addRequiredFile(
    path.join(paths.bepinexRoot, "winhttp.dll"),
    "winhttp.dll",
    "winhttp.dll",
    files,
  );
  addRequiredFile(
    path.join(paths.bepinexRoot, "doorstop_config.ini"),
    "doorstop_config.ini",
    "doorstop_config.ini",
    files,
  );
  // Preset hides the BepInEx console/terminal window (BUG-0013); BepInEx merges
  // it into the full config on first launch and keeps disk logging enabled.
  addRequiredFile(
    path.join(root, "runtime", "BepInEx.cfg"),
    "BepInEx/config/BepInEx.cfg",
    "BepInEx config preset (runtime/BepInEx.cfg)",
    files,
  );
  collectTree(paths.dotnetDir, "dotnet", "dotnet", files);

  addRequiredFile(
    paths.dllPath,
    "BepInEx/plugins/MunchkinMultilang/MunchkinMultilang.dll",
    "plugin DLL (build runtime/MunchkinMultilang or pass --dll)",
    files,
  );
  collectTree(
    paths.fontsDir,
    "BepInEx/plugins/MunchkinMultilang/fonts",
    "runtime fonts",
    files,
  );
  collectTree(
    paths.flagsDir,
    "BepInEx/plugins/MunchkinMultilang/flags",
    "runtime flags",
    files,
  );
  if (
    !fs.existsSync(paths.languagesDir) ||
    !fs.statSync(paths.languagesDir).isDirectory()
  ) {
    throw new Error(
      `language tables directory not found: ${paths.languagesDir}; run "npm run build:lang" first`,
    );
  }
  const languageFiles = fs
    .readdirSync(paths.languagesDir)
    .filter((name) => name.toLowerCase().endsWith(".txt"))
    .sort();
  if (languageFiles.length === 0) {
    throw new Error(
      `no language tables (*.txt) in ${paths.languagesDir}; run "npm run build:lang" first`,
    );
  }
  for (const name of languageFiles) {
    files.set(
      `BepInEx/plugins/MunchkinMultilang/languages/${name}`,
      path.join(paths.languagesDir, name),
    );
  }

  for (const name of REQUIRED_ROOT_LICENSES) {
    addRequiredFile(path.join(root, name), name, name, files);
  }
  const sourceOffer = path.join(root, "SOURCE-OFFER.md");
  if (fs.existsSync(sourceOffer) && fs.statSync(sourceOffer).isFile()) {
    files.set("SOURCE-OFFER.md", sourceOffer);
  }
  const licensesDir = path.join(root, "LICENSES");
  collectTree(licensesDir, "LICENSES", "LICENSES", files);
  for (const required of REQUIRED_LICENSE_TEXTS) {
    if (!files.has(required)) {
      throw new Error(
        `required license text missing: ${path.join(root, required)}`,
      );
    }
  }

  let managerExe = paths.managerExe;
  if (managerExe) {
    if (!fs.existsSync(managerExe) || !fs.statSync(managerExe).isFile()) {
      throw new Error(`manager exe not found: ${managerExe}`);
    }
  } else {
    if (options.buildManager) {
      log("building manager (Tauri release)...");
      const npm = process.platform === "win32" ? "npm.cmd" : "npm";
      const result = runner.run(
        npm,
        [
          "run",
          "tauri",
          "--workspace",
          "@munchkin-multilang/manager",
          "--",
          "build",
        ],
        { cwd: root },
      );
      if (result.status !== 0) {
        throw new Error(
          `manager build failed (${result.status}): ${result.stderr || result.stdout}`,
        );
      }
    }
    managerExe = detectManagerExe(root);
    if (!managerExe) {
      const missing = path.join(
        root,
        "apps",
        "manager",
        "src-tauri",
        "target",
        "release",
      );
      if (options.strict || options.publish) {
        throw new Error(
          `manager exe not found under ${missing}; build it (npm run tauri -- build) and pass --manager-exe <path>`,
        );
      }
      warnings.push(
        `manager exe not found under ${missing}; skipping manager asset in non-strict dry run (pass --manager-exe <path> or --strict)`,
      );
    }
  }

  const entries = [...files.keys()].sort();
  const validation = validateArchiveEntries(entries);
  if (!validation.ok) {
    throw new Error(
      `payload violates archive rules:\n${validation.errors.map((e) => `  - ${e}`).join("\n")}`,
    );
  }
  // Check the constructed file map as a full release archive too.
  const releaseValidation = validateReleaseArchive(entries);
  if (!releaseValidation.ok) {
    throw new Error(
      `payload is incomplete:\n${releaseValidation.errors.map((e) => `  - ${e}`).join("\n")}`,
    );
  }

  const topLevelSet = new Set<string>();
  for (const entry of entries) {
    const first = entry.split("/")[0];
    if (first) topLevelSet.add(first);
  }
  const topLevel = [...topLevelSet].sort();
  return {
    files,
    topLevel,
    paths: { ...paths, managerExe },
  };
}

function collectLanguagesSafe(languagesDir: string): ManifestLanguage[] {
  return collectLanguages({
    languagesDir,
    registry: LANGUAGE_REGISTRY,
  });
}

function ensureDir(dir: string): void {
  fs.mkdirSync(dir, { recursive: true });
}

function atomicWriteFile(file: string, content: string): void {
  const temp = `${file}.part-${process.pid}-${Date.now()}`;
  fs.writeFileSync(temp, content, "utf8");
  try {
    fs.renameSync(temp, file);
  } catch (error) {
    try {
      fs.rmSync(file, { force: true });
      fs.renameSync(temp, file);
    } catch {
      fs.rmSync(temp, { force: true });
      throw error;
    }
  }
}

function swapStagingDir(tempDir: string, finalDir: string): void {
  ensureDir(path.dirname(finalDir));
  const backup = `${finalDir}.old-${process.pid}-${Date.now()}`;
  let hadFinal = false;
  if (fs.existsSync(finalDir)) {
    fs.renameSync(finalDir, backup);
    hadFinal = true;
  }
  try {
    fs.renameSync(tempDir, finalDir);
  } catch (error) {
    if (hadFinal && fs.existsSync(backup)) {
      try {
        fs.renameSync(backup, finalDir);
      } catch {
        // best effort rollback
      }
    }
    throw error;
  }
  if (hadFinal) fs.rmSync(backup, { recursive: true, force: true });
}

function formatBuildArgs(step: PublishStep): string {
  return [step.command, ...step.args]
    .map((part) => (/[\s"]/.test(part) ? JSON.stringify(part) : part))
    .join(" ");
}

export function buildPublishPlan(input: {
  readonly root: string;
  readonly tag: string;
  readonly staging: string;
  readonly manifest: ManifestV1;
  readonly managerAsset: string | null;
}): PublishStep[] {
  const assets = [
    path.join(input.staging, MAIN_ARCHIVE_NAME),
    ...(input.managerAsset
      ? [path.join(input.staging, input.managerAsset)]
      : []),
    path.join(input.staging, MANIFEST_NAME),
    path.join(input.staging, SHA256SUMS_NAME),
  ];
  return [
    {
      command: "git",
      args: ["tag", "-a", input.tag, "-m", `Release ${input.tag}`],
      cwd: input.root,
    },
    {
      command: "git",
      args: ["push", "origin", input.tag],
      cwd: input.root,
    },
    {
      command: "gh",
      args: [
        "release",
        "create",
        input.tag,
        ...assets,
        "--title",
        `Munchkin Multilang ${input.tag}`,
        "--notes",
        input.manifest.notes,
        "--verify-tag",
      ],
      cwd: input.root,
    },
  ];
}

export function appendDistributionLedger(
  root: string,
  row: {
    readonly date: string;
    readonly tag: string;
    readonly channel: string;
    readonly files: string;
    readonly who: string;
    readonly notes: string;
  },
): string {
  const file = path.join(root, "docs", "distribution-ledger.md");
  ensureDir(path.dirname(file));
  let existing = "";
  if (fs.existsSync(file)) existing = fs.readFileSync(file, "utf8");
  if (!existing.trim()) {
    existing = [
      "# Distribution ledger",
      "",
      "| Date (UTC) | Tag | Channel | Files / hashes | Who | Notes |",
      "| --- | --- | --- | --- | --- | --- |",
      "",
    ].join("\n");
  }
  const safe = (value: string): string =>
    value.replace(/\|/g, "\\|").replace(/\r?\n/g, " ");
  const line = `| ${safe(row.date)} | ${safe(row.tag)} | ${safe(row.channel)} | ${safe(row.files)} | ${safe(row.who)} | ${safe(row.notes)} |`;
  const next = `${existing.replace(/\s*$/, "\n")}${line}\n`;
  atomicWriteFile(file, next);
  return file;
}

export function runRelease(options: BuildReleaseOptions): ReleaseResult {
  const log = options.log ?? ((line: string) => console.log(line));
  const warnings: string[] = [];
  const errors: string[] = [];
  const executedCommands: PublishStep[] = [];
  let manifestResult: ManifestV1 | null = null;
  let legalResult: LegalGateResult | null = null;
  let publishSteps: PublishStep[] = [];
  const root = path.resolve(options.root);
  const runner = options.runner ?? createSystemRunner();
  const archiver = options.archiver ?? createSevenZipArchiver(runner);

  if (options.checkLegalOnly) {
    const eulaFile = options.eulaFile
      ? path.resolve(options.eulaFile)
      : path.join(root, "EULA-RISK.md");
    legalResult = checkLegalFile(eulaFile);
    if (legalResult.ok) {
      log(legalResult.message);
      return {
        exitCode: 0,
        tag: "",
        staging: null,
        manifest: null,
        warnings,
        errors,
        legal: legalResult,
        publishSteps,
        executedCommands,
        planOnly: false,
      };
    }
    errors.push(legalResult.message);
    log(legalResult.message);
    return {
      exitCode: 1,
      tag: "",
      staging: null,
      manifest: null,
      warnings,
      errors,
      legal: legalResult,
      publishSteps,
      executedCommands,
      planOnly: false,
    };
  }

  const tag = (options.tag ?? tagFromDate(options.now ?? new Date())).trim();
  const parsedTag = parseTag(tag);
  if (!parsedTag) {
    const message = `invalid tag "${tag}": expected vYYYY.MM.DD-HHMM (UTC)`;
    errors.push(message);
    console.error(message);
    return {
      exitCode: 2,
      tag,
      staging: null,
      manifest: null,
      warnings,
      errors,
      legal: null,
      publishSteps,
      executedCommands,
      planOnly: options.planOnly === true,
    };
  }
  const canonicalTag = parsedTag.tag;
  const paths = resolvePaths(options, canonicalTag);

  // Legal gate: check for --publish and --check-legal; dry-run only reports.
  legalResult = checkLegalFile(paths.eulaFile);
  if (options.publish) {
    log(legalResult.message);
    if (!legalResult.ok) {
      errors.push(legalResult.message);
      return {
        exitCode: 1,
        tag: canonicalTag,
        staging: null,
        manifest: null,
        warnings,
        errors,
        legal: legalResult,
        publishSteps,
        executedCommands,
        planOnly: false,
      };
    }
  }

  // Version gate: warning in dry-run, fatal for --publish (or non-strict warning).
  if (!options.planOnly || options.publish) {
    const versionCheck = checkVersion({
      root,
      expectedTag: canonicalTag,
    });
    if (versionCheck.ok) {
      log(
        `version check OK: all sources match ${canonicalTag} (${versionCheck.expectedVersion})`,
      );
    } else {
      const message = `version check failed: ${versionCheck.errors.join("; ")}`;
      if (options.publish && !options.allowVersionMismatch) {
        errors.push(message);
        log(`ERROR ${message}`);
        return {
          exitCode: 1,
          tag: canonicalTag,
          staging: null,
          manifest: null,
          warnings,
          errors,
          legal: legalResult,
          publishSteps,
          executedCommands,
          planOnly: false,
        };
      }
      if (options.strict) {
        errors.push(message);
        log(`ERROR ${message}`);
        return {
          exitCode: 1,
          tag: canonicalTag,
          staging: null,
          manifest: null,
          warnings,
          errors,
          legal: legalResult,
          publishSteps,
          executedCommands,
          planOnly: options.planOnly === true,
        };
      }
      warnings.push(message);
      log(`WARN ${message}`);
    }
  }

  // Publication preconditions: clean git tree, tag does not exist.
  if (options.publish) {
    const status = runner.run("git", ["status", "--porcelain"], { cwd: root });
    if (status.status !== 0 || status.stdout.trim() !== "") {
      const message =
        status.status !== 0
          ? `git status failed: ${status.stderr || status.stdout}`
          : "git working tree is not clean (git status --porcelain is non-empty)";
      errors.push(message);
      log(`ERROR ${message}`);
      return {
        exitCode: 1,
        tag: canonicalTag,
        staging: null,
        manifest: null,
        warnings,
        errors,
        legal: legalResult,
        publishSteps,
        executedCommands,
        planOnly: false,
      };
    }
    const existingTag = runner.run(
      "git",
      ["rev-parse", "-q", "--verify", `refs/tags/${canonicalTag}`],
      { cwd: root },
    );
    if (existingTag.status === 0) {
      const message = `tag ${canonicalTag} already exists; releases are immutable, use a new tag`;
      errors.push(message);
      log(`ERROR ${message}`);
      return {
        exitCode: 1,
        tag: canonicalTag,
        staging: null,
        manifest: null,
        warnings,
        errors,
        legal: legalResult,
        publishSteps,
        executedCommands,
        planOnly: false,
      };
    }
  }

  let payload: PayloadPlan;
  let languages: ManifestLanguage[];
  try {
    payload = buildPayloadPlan(options, paths, warnings, runner, log);
    languages = collectLanguagesSafe(paths.languagesDir);
  } catch (error) {
    const message = error instanceof Error ? error.message : String(error);
    errors.push(message);
    log(`ERROR ${message}`);
    return {
      exitCode: 1,
      tag: canonicalTag,
      staging: null,
      manifest: null,
      warnings,
      errors,
      legal: legalResult,
      publishSteps,
      executedCommands,
      planOnly: options.planOnly === true,
    };
  }

  if (options.planOnly) {
    const summary: ReleasePlanSummary = {
      tag: canonicalTag,
      staging: paths.staging,
      topLevel: payload.topLevel,
      files: [...payload.files.keys()].sort(),
      managerExe: payload.paths.managerExe,
      languages,
    };
    log(JSON.stringify(summary, null, 2));
    return {
      exitCode: 0,
      tag: canonicalTag,
      staging: null,
      manifest: null,
      warnings,
      errors,
      legal: legalResult,
      publishSteps,
      executedCommands,
      planOnly: true,
    };
  }

  if (!archiver.isAvailable()) {
    const message =
      "7z executable not found (install 7-Zip/p7zip or set SEVEN_ZIP); use --plan for a dry plan without archiving";
    errors.push(message);
    log(`ERROR ${message}`);
    return {
      exitCode: 1,
      tag: canonicalTag,
      staging: null,
      manifest: null,
      warnings,
      errors,
      legal: legalResult,
      publishSteps,
      executedCommands,
      planOnly: false,
    };
  }

  const staging = paths.staging;
  const tempDir = `${staging}.tmp-${process.pid}-${Date.now()}`;
  const workDir = path.join(tempDir, ".payload-work");
  try {
    ensureDir(workDir);
    for (const [dest, source] of payload.files) {
      const target = path.join(workDir, ...dest.split("/"));
      ensureDir(path.dirname(target));
      fs.copyFileSync(source, target);
    }
    const payloadFilesOnDisk = walkFiles(workDir);
    const payloadValidation = validateReleaseArchive(payloadFilesOnDisk);
    if (!payloadValidation.ok) {
      throw new Error(
        `payload validation failed:\n${payloadValidation.errors.map((e) => `  - ${e}`).join("\n")}`,
      );
    }

    const archivePath = path.join(tempDir, MAIN_ARCHIVE_NAME);
    log(
      `packing ${MAIN_ARCHIVE_NAME} (${payload.topLevel.length} top-level entries)...`,
    );
    archiver.createArchive(archivePath, workDir, payload.topLevel);
    archiver.testArchive(archivePath);
    const archiveEntries = archiver.listArchive(archivePath);
    const archiveValidation = validateReleaseArchive(archiveEntries);
    if (!archiveValidation.ok) {
      throw new Error(
        `archive validation failed:\n${archiveValidation.errors.map((e) => `  - ${e}`).join("\n")}`,
      );
    }
    fs.rmSync(workDir, { recursive: true, force: true });

    const managerAsset = managerAssetName(canonicalTag);
    let managerCopied = false;
    if (payload.paths.managerExe) {
      fs.copyFileSync(
        payload.paths.managerExe,
        path.join(tempDir, managerAsset),
      );
      managerCopied = true;
    }

    const notes =
      options.notes ??
      (options.notesFile
        ? fs.readFileSync(path.resolve(options.notesFile), "utf8")
        : `Munchkin Multilang ${canonicalTag}: free unofficial fan translation (see manifest.json for languages and hashes).`);
    const buildMin = options.gameBuildMin ?? DEFAULT_GAME_BUILD;
    const buildMax = options.gameBuildMax ?? buildMin;
    const mainInfo = fileInfo(archivePath);
    const manifest = createManifest({
      tag: canonicalTag,
      gameBuildMin: buildMin,
      gameBuildMax: buildMax,
      mainArchive: mainInfo,
      managerAsset,
      languages,
      notes,
    });
    const manifestValidation = validateManifest(manifest);
    if (!manifestValidation.ok) {
      throw new Error(
        `manifest validation failed:\n${manifestValidation.errors.map((e) => `  - ${e}`).join("\n")}`,
      );
    }
    const manifestJson = `${JSON.stringify(manifest, null, 2)}\n`;
    atomicWriteFile(path.join(tempDir, MANIFEST_NAME), manifestJson);
    // Re-parse the written manifest as a guard against accidental drift.
    parseManifest(fs.readFileSync(path.join(tempDir, MANIFEST_NAME), "utf8"));

    const checksumEntries = [
      { name: MAIN_ARCHIVE_NAME, sha256: mainInfo.sha256 },
      ...(managerCopied
        ? [
            {
              name: managerAsset,
              sha256: fileInfo(path.join(tempDir, managerAsset)).sha256,
            },
          ]
        : []),
      {
        name: MANIFEST_NAME,
        sha256: fileInfo(path.join(tempDir, MANIFEST_NAME)).sha256,
      },
    ];
    atomicWriteFile(
      path.join(tempDir, SHA256SUMS_NAME),
      formatSha256Sums(checksumEntries),
    );

    swapStagingDir(tempDir, staging);
    manifestResult = manifest;
    log(`staging ready: ${staging}`);
    for (const entry of checksumEntries) {
      log(`  ${entry.sha256}  ${entry.name}`);
    }
    if (!managerCopied) {
      log(`WARN manager exe skipped: ${managerAsset} is not in staging`);
    }

    publishSteps = buildPublishPlan({
      root,
      tag: canonicalTag,
      staging,
      manifest,
      managerAsset: managerCopied ? managerAsset : null,
    });

    if (options.publish) {
      for (const step of publishSteps) {
        log(`publish: ${formatBuildArgs(step)}`);
        const result = runner.run(step.command, step.args, { cwd: step.cwd });
        executedCommands.push(step);
        if (result.status !== 0) {
          throw new Error(
            `publish command failed (${result.status}): ${formatBuildArgs(step)}\n${result.stderr || result.stdout}`,
          );
        }
      }
      const date = (options.now ?? new Date()).toISOString().slice(0, 10);
      const filesSummary = checksumEntries
        .map((entry) => `${entry.name} sha256=${entry.sha256}`)
        .join("; ");
      const ledger = appendDistributionLedger(root, {
        date,
        tag: canonicalTag,
        channel: "GitHub Releases",
        files: filesSummary,
        who: legalResult?.decision.who ?? "unknown",
        notes: "published by tools/release/build_release.mts --publish",
      });
      log(`distribution ledger updated: ${ledger}`);
    } else {
      log("publish plan (NOT executed; pass --publish after legal GO):");
      for (const step of publishSteps) {
        log(`  ${formatBuildArgs(step)}`);
      }
    }
    return {
      exitCode: 0,
      tag: canonicalTag,
      staging,
      manifest: manifestResult,
      warnings,
      errors,
      legal: legalResult,
      publishSteps,
      executedCommands,
      planOnly: false,
    };
  } catch (error) {
    fs.rmSync(tempDir, { recursive: true, force: true });
    const message = error instanceof Error ? error.message : String(error);
    errors.push(message);
    log(`ERROR ${message}`);
    return {
      exitCode: 1,
      tag: canonicalTag,
      staging: null,
      manifest: null,
      warnings,
      errors,
      legal: legalResult,
      publishSteps,
      executedCommands,
      planOnly: false,
    };
  }
}

function main(argv: string[]): number {
  const parsed = parseCli(argv);
  if (parsed.help) {
    printUsage();
    return 0;
  }
  if (parsed.parseError) {
    console.error(parsed.parseError);
    return 2;
  }
  const result = runRelease(parsed.options as BuildReleaseOptions);
  return result.exitCode;
}

if (
  process.argv[1] &&
  path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)
) {
  process.exitCode = main(process.argv.slice(2));
}
