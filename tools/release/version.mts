#!/usr/bin/env node
/**
 * Release version audit.
 *
 * Canonical release tag:   vYYYY.MM.DD-HHMM   (UTC, e.g. v2026.12.15-1430)
 * Semver-compatible form:  YYYY.MM.DD-tHHMM   (e.g. 2026.12.15-t1430)
 *
 * Why `tHHMM`: npm/Cargo/Tauri require strict SemVer, and a numeric
 * prerelease identifier must not have leading zeroes (hours 00..09 would
 * break `-0930`). The `t` prefix keeps the four-digit timestamp intact and
 * makes the mapping tag <-> version deterministic and reversible.
 *
 * Exit codes: 0 = all checked sources agree with the expected tag,
 *             1 = mismatch / missing file / invalid tag,
 *             2 = CLI usage error.
 *
 * Usage:
 *   node tools/release/version.mts --expect v2026.12.15-1430
 *   node tools/release/version.mts --expect v2026.12.15-1430 --root <repo>
 *   node tools/release/version.mts --manifest dist/release/<tag>/manifest.json
 */
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

export interface ParsedTag {
  readonly tag: string;
  readonly version: string;
  readonly year: string;
  readonly month: string;
  readonly day: string;
  readonly hour: string;
  readonly minute: string;
}

const TAG_RE = /^v(\d{4})\.(\d{2})\.(\d{2})-(\d{2})(\d{2})$/;
const VERSION_RE = /^v?(\d{4})\.(\d{2})\.(\d{2})-t?(\d{2})(\d{2})$/;

function validTagParts(
  year: string,
  month: string,
  day: string,
  hour: string,
  minute: string,
): boolean {
  const monthNumber = Number(month);
  const dayNumber = Number(day);
  const hourNumber = Number(hour);
  const minuteNumber = Number(minute);
  if (monthNumber < 1 || monthNumber > 12) return false;
  if (dayNumber < 1 || dayNumber > 31) return false;
  if (hourNumber > 23 || minuteNumber > 59) return false;
  const date = new Date(
    Date.UTC(
      Number(year),
      monthNumber - 1,
      dayNumber,
      hourNumber,
      minuteNumber,
    ),
  );
  if (Number.isNaN(date.getTime())) return false;
  return (
    date.getUTCFullYear() === Number(year) &&
    date.getUTCMonth() === monthNumber - 1 &&
    date.getUTCDate() === dayNumber &&
    date.getUTCHours() === hourNumber &&
    date.getUTCMinutes() === minuteNumber
  );
}

export function parseTag(tag: string): ParsedTag | null {
  const match = TAG_RE.exec(tag.trim());
  if (!match) return null;
  const [, year = "", month = "", day = "", hour = "", minute = ""] = match;
  if (!validTagParts(year, month, day, hour, minute)) return null;
  return {
    tag: `v${year}.${month}.${day}-${hour}${minute}`,
    version: `${year}.${month}.${day}-t${hour}${minute}`,
    year,
    month,
    day,
    hour,
    minute,
  };
}

export function isCanonicalTag(tag: string): boolean {
  return parseTag(tag) !== null;
}

/** UTC tag for a moment in time (minute precision). */
export function tagFromDate(date: Date): string {
  const year = String(date.getUTCFullYear()).padStart(4, "0");
  const month = String(date.getUTCMonth() + 1).padStart(2, "0");
  const day = String(date.getUTCDate()).padStart(2, "0");
  const hour = String(date.getUTCHours()).padStart(2, "0");
  const minute = String(date.getUTCMinutes()).padStart(2, "0");
  return `v${year}.${month}.${day}-${hour}${minute}`;
}

export function semverFromTag(tag: string): string | null {
  return parseTag(tag)?.version ?? null;
}

/** Map a version string (tag or semver-compatible form) back to a tag. */
export function tagFromVersion(value: string): string | null {
  const trimmed = value.trim();
  const direct = parseTag(trimmed);
  if (direct) return direct.tag;
  const match = VERSION_RE.exec(trimmed);
  if (!match) return null;
  const [, year = "", month = "", day = "", hour = "", minute = ""] = match;
  if (!validTagParts(year, month, day, hour, minute)) return null;
  return `v${year}.${month}.${day}-${hour}${minute}`;
}

export type VersionSourceKind = "json-field" | "cargo-toml" | "cargo-lock";

export interface VersionSource {
  readonly id: string;
  /** Repo-relative POSIX path. */
  readonly file: string;
  readonly kind: VersionSourceKind;
  /** JSON field path for `json-field`. */
  readonly jsonPath?: readonly string[];
  /** `[section] key = "value"` for `cargo-toml`. */
  readonly section?: string;
  readonly key?: string;
  /** Package name for `cargo-lock` (`[[package]]`). */
  readonly packageName?: string;
  /** Absence is reported as skipped instead of an error. */
  readonly optional?: boolean;
}

/**
 * Explicit list of files that carry the release version.
 * Add new entries here when a new app/package/generated file appears.
 */
export const VERSION_SOURCES: readonly VersionSource[] = [
  {
    id: "root package.json",
    file: "package.json",
    kind: "json-field",
    jsonPath: ["version"],
  },
  {
    id: "manager package.json",
    file: "apps/manager/package.json",
    kind: "json-field",
    jsonPath: ["version"],
  },
  {
    id: "manager tauri.conf.json",
    file: "apps/manager/src-tauri/tauri.conf.json",
    kind: "json-field",
    jsonPath: ["version"],
  },
  {
    id: "manager Cargo.toml",
    file: "apps/manager/src-tauri/Cargo.toml",
    kind: "cargo-toml",
    section: "package",
    key: "version",
  },
  {
    id: "manager Cargo.lock",
    file: "apps/manager/src-tauri/Cargo.lock",
    kind: "cargo-lock",
    packageName: "munchkin-multilang-manager",
  },
  {
    id: "workspace Cargo.toml",
    file: "Cargo.toml",
    kind: "cargo-toml",
    section: "workspace.package",
    key: "version",
  },
  {
    id: "mlx-l10n Cargo.toml",
    file: "crates/mlx-l10n/Cargo.toml",
    kind: "cargo-toml",
    section: "package",
    key: "version",
  },
  {
    id: "mlx-cli Cargo.toml",
    file: "crates/mlx-cli/Cargo.toml",
    kind: "cargo-toml",
    section: "package",
    key: "version",
  },
  {
    id: "workspace Cargo.lock mlx-l10n",
    file: "Cargo.lock",
    kind: "cargo-lock",
    packageName: "mlx-l10n",
  },
  {
    id: "workspace Cargo.lock mlx-cli",
    file: "Cargo.lock",
    kind: "cargo-lock",
    packageName: "mlx-cli",
  },
  {
    id: "site package.json",
    file: "apps/site/package.json",
    kind: "json-field",
    jsonPath: ["version"],
    optional: true,
  },
];

export interface SourceCheck {
  readonly id: string;
  readonly file: string;
  readonly status: "ok" | "mismatch" | "missing" | "skipped" | "error";
  readonly expected: string;
  readonly actual: string | null;
  readonly message: string;
}

export interface VersionCheckResult {
  readonly expectedTag: string;
  readonly expectedVersion: string;
  readonly ok: boolean;
  readonly checks: readonly SourceCheck[];
  readonly errors: readonly string[];
  readonly skipped: readonly string[];
  readonly warnings: readonly string[];
}

export interface CheckVersionOptions {
  readonly root: string;
  readonly expectedTag: string;
  readonly extraSources?: readonly VersionSource[];
  /** Optional generated manifest to verify (`tag` + `manager.version`). */
  readonly manifestPath?: string;
}

interface TomlTable {
  readonly sections: ReadonlyMap<string, ReadonlyMap<string, string>>;
}

function stripTomlComment(line: string): string {
  let inString = false;
  let escaped = false;
  for (let index = 0; index < line.length; index += 1) {
    const ch = line[index];
    if (inString) {
      if (escaped) escaped = false;
      else if (ch === "\\") escaped = true;
      else if (ch === '"') inString = false;
    } else if (ch === '"') {
      inString = true;
    } else if (ch === "#") {
      return line.slice(0, index);
    }
  }
  return line;
}

function unquoteToml(value: string): string {
  const trimmed = value.trim();
  if (
    trimmed.length >= 2 &&
    ((trimmed.startsWith('"') && trimmed.endsWith('"')) ||
      (trimmed.startsWith("'") && trimmed.endsWith("'")))
  ) {
    return trimmed.slice(1, -1);
  }
  return trimmed;
}

function parseToml(text: string): TomlTable {
  const sections = new Map<string, Map<string, string>>();
  let current = sections.get("");
  if (!current) {
    current = new Map();
    sections.set("", current);
  }
  for (const rawLine of text.replace(/\r\n/g, "\n").split("\n")) {
    const line = stripTomlComment(rawLine).trim();
    if (!line) continue;
    const sectionMatch = /^\[([^\]]+)\]$/.exec(line);
    if (sectionMatch) {
      const name = (sectionMatch[1] ?? "").trim();
      let table = sections.get(name);
      if (!table) {
        table = new Map();
        sections.set(name, table);
      }
      current = table;
      continue;
    }
    const eq = line.indexOf("=");
    if (eq < 0) continue;
    const key = line.slice(0, eq).trim();
    const value = unquoteToml(line.slice(eq + 1));
    current.set(key, value);
  }
  return { sections };
}

interface CargoLockPackage {
  readonly name: string;
  readonly version: string;
}

export function parseCargoLock(text: string): CargoLockPackage[] {
  const packages: CargoLockPackage[] = [];
  const blocks = text.replace(/\r\n/g, "\n").split(/^\[\[package\]\]\s*$/m);
  for (const block of blocks.slice(1)) {
    const name = /^name\s*=\s*"([^"]+)"/m.exec(block)?.[1];
    const version = /^version\s*=\s*"([^"]+)"/m.exec(block)?.[1];
    if (name && version) packages.push({ name, version });
  }
  return packages;
}

interface Extracted {
  readonly value: string | null;
  readonly note?: string;
  readonly error?: string;
}

function readSource(
  root: string,
  source: VersionSource,
  workspaceVersion: string | null,
): Extracted {
  const file = path.join(root, source.file);
  if (!fs.existsSync(file)) {
    return {
      value: null,
      error: source.optional ? "missing (optional)" : "file not found",
    };
  }
  let text: string;
  try {
    text = fs.readFileSync(file, "utf8");
  } catch (error) {
    return { value: null, error: String(error) };
  }

  if (source.kind === "json-field") {
    try {
      let current: unknown = JSON.parse(text);
      for (const segment of source.jsonPath ?? []) {
        if (
          current &&
          typeof current === "object" &&
          segment in (current as Record<string, unknown>)
        ) {
          current = (current as Record<string, unknown>)[segment];
        } else {
          return {
            value: null,
            error: `field "${(source.jsonPath ?? []).join(".")}" not found`,
          };
        }
      }
      return typeof current === "string"
        ? { value: current }
        : { value: null, error: "field is not a string" };
    } catch (error) {
      return { value: null, error: `invalid JSON: ${String(error)}` };
    }
  }

  if (source.kind === "cargo-toml") {
    const table = parseToml(text);
    const sectionName = source.section ?? "package";
    const section = table.sections.get(sectionName);
    if (!section) {
      return { value: null, error: `section [${sectionName}] not found` };
    }
    const key = source.key ?? "version";
    const direct = section.get(key);
    if (direct !== undefined) return { value: direct };
    if (section.get(`${key}.workspace`) === "true") {
      if (!workspaceVersion) {
        return {
          value: null,
          error: "version.workspace = true but workspace version is missing",
        };
      }
      return {
        value: workspaceVersion,
        note: "version.workspace = true",
      };
    }
    return { value: null, error: `[${sectionName}] ${key} not found` };
  }

  const packages = parseCargoLock(text);
  const found = packages.find((pkg) => pkg.name === source.packageName);
  if (!found) {
    return {
      value: null,
      error: `package "${source.packageName ?? ""}" not found in Cargo.lock`,
    };
  }
  return { value: found.version };
}

function readWorkspaceCargoVersion(root: string): string | null {
  const file = path.join(root, "Cargo.toml");
  if (!fs.existsSync(file)) return null;
  try {
    const parsed = parseToml(fs.readFileSync(file, "utf8"));
    return parsed.sections.get("workspace.package")?.get("version") ?? null;
  } catch {
    return null;
  }
}

export function checkVersion(options: CheckVersionOptions): VersionCheckResult {
  const errors: string[] = [];
  const skipped: string[] = [];
  const warnings: string[] = [];
  const checks: SourceCheck[] = [];
  const parsedTag = parseTag(options.expectedTag);
  if (!parsedTag) {
    return {
      expectedTag: options.expectedTag,
      expectedVersion: "",
      ok: false,
      checks,
      errors: [
        `invalid tag "${options.expectedTag}": expected vYYYY.MM.DD-HHMM (UTC), e.g. v2026.12.15-1430`,
      ],
      skipped,
      warnings,
    };
  }
  const expected = parsedTag;
  const workspaceVersion = readWorkspaceCargoVersion(options.root);

  const sources: VersionSource[] = [
    ...VERSION_SOURCES,
    ...(options.extraSources ?? []),
  ];
  for (const source of sources) {
    const extracted = readSource(options.root, source, workspaceVersion);
    if (source.optional && extracted.value === null) {
      checks.push({
        id: source.id,
        file: source.file,
        status: "skipped",
        expected: expected.version,
        actual: null,
        message: `${source.file}: ${extracted.error ?? "missing"}`,
      });
      skipped.push(source.file);
      continue;
    }
    if (extracted.value === null) {
      const message = `${source.file}: ${extracted.error ?? "no version"}`;
      checks.push({
        id: source.id,
        file: source.file,
        status: "error",
        expected: expected.version,
        actual: null,
        message,
      });
      errors.push(message);
      continue;
    }
    const actual = extracted.value;
    const actualTag = tagFromVersion(actual);
    const ok =
      actual === expected.tag ||
      actual === expected.version ||
      actualTag === expected.tag;
    const note = extracted.note ? ` (${extracted.note})` : "";
    checks.push({
      id: source.id,
      file: source.file,
      status: ok ? "ok" : "mismatch",
      expected: expected.version,
      actual,
      message: ok
        ? `${source.file}: ${actual}${note}`
        : `${source.file}: ${actual}${note}, expected ${expected.version} (tag ${expected.tag})`,
    });
    if (!ok) {
      errors.push(
        checks[checks.length - 1]?.message ?? `${source.file}: mismatch`,
      );
    }
  }

  if (options.manifestPath) {
    const manifestSource: VersionSource = {
      id: "release manifest",
      file: path
        .relative(options.root, options.manifestPath)
        .split(path.sep)
        .join("/"),
      kind: "json-field",
      jsonPath: ["tag"],
    };
    const extracted = readSource(
      options.root,
      manifestSource,
      workspaceVersion,
    );
    if (extracted.value === null) {
      const message = `${manifestSource.file}: ${extracted.error ?? "no tag"}`;
      errors.push(message);
      checks.push({
        id: manifestSource.id,
        file: manifestSource.file,
        status: "error",
        expected: expected.version,
        actual: null,
        message,
      });
    } else if (tagFromVersion(extracted.value) !== expected.tag) {
      const message = `${manifestSource.file}: tag ${extracted.value}, expected ${expected.tag}`;
      errors.push(message);
      checks.push({
        id: manifestSource.id,
        file: manifestSource.file,
        status: "mismatch",
        expected: expected.version,
        actual: extracted.value,
        message,
      });
    } else {
      checks.push({
        id: manifestSource.id,
        file: manifestSource.file,
        status: "ok",
        expected: expected.version,
        actual: extracted.value,
        message: `${manifestSource.file}: tag ${extracted.value}`,
      });
    }
  }

  return {
    expectedTag: expected.tag,
    expectedVersion: expected.version,
    ok: errors.length === 0,
    checks,
    errors,
    skipped,
    warnings,
  };
}

interface CliOptions {
  expect: string | null;
  root: string;
  json: boolean;
  manifest: string | null;
  list: boolean;
}

function parseCli(argv: string[]): CliOptions | string {
  const repoRoot = path.resolve(
    path.dirname(fileURLToPath(import.meta.url)),
    "..",
    "..",
  );
  let expect: string | null = null;
  let root = repoRoot;
  let json = false;
  let manifest: string | null = null;
  let list = false;
  for (let i = 0; i < argv.length; i += 1) {
    const arg = argv[i];
    if (arg === "--expect") {
      const value = argv[++i];
      if (!value) return "--expect requires a tag";
      expect = value;
    } else if (arg === "--root") {
      const value = argv[++i];
      if (!value) return "--root requires a directory";
      root = path.resolve(value);
    } else if (arg === "--manifest") {
      const value = argv[++i];
      if (!value) return "--manifest requires a file";
      manifest = path.resolve(value);
    } else if (arg === "--json") {
      json = true;
    } else if (arg === "--list") {
      list = true;
    } else if (arg === "--help" || arg === "-h") {
      return "help";
    } else {
      return `unknown argument: ${arg}`;
    }
  }
  return { expect, root, json, manifest, list };
}

function printUsage(): void {
  console.log(
    [
      "usage: version.mts --expect <vYYYY.MM.DD-HHMM> [--root <dir>] [--manifest <file>] [--json] [--list]",
      "",
      "  --expect <tag>   verify all version sources match the release tag",
      "  --root <dir>     repository root (default: this repo)",
      "  --manifest <f>   also verify a release manifest.json tag",
      "  --list           list the version sources and exit",
      "  --json           machine-readable output",
    ].join("\n"),
  );
}

function main(argv: string[]): number {
  const parsed = parseCli(argv);
  if (typeof parsed === "string") {
    if (parsed === "help") {
      printUsage();
      return 0;
    }
    console.error(parsed);
    return 2;
  }
  if (parsed.list) {
    for (const source of VERSION_SOURCES) {
      console.log(
        `${source.optional ? "optional" : "required"}  ${source.file}  (${source.kind})`,
      );
    }
    return 0;
  }
  if (!parsed.expect) {
    const now = tagFromDate(new Date());
    const parsedNow = parseTag(now);
    if (parsed.json) {
      console.log(
        JSON.stringify(
          { candidateTag: now, candidateVersion: parsedNow?.version ?? null },
          null,
          2,
        ),
      );
    } else {
      console.log(`candidate tag: ${now}`);
      console.log(`semver-compatible version: ${parsedNow?.version ?? "?"}`);
      console.log("pass --expect <tag> to verify version files");
    }
    return 0;
  }
  const result = checkVersion({
    root: parsed.root,
    expectedTag: parsed.expect,
    ...(parsed.manifest ? { manifestPath: parsed.manifest } : {}),
  });
  if (parsed.json) {
    console.log(JSON.stringify(result, null, 2));
  } else {
    for (const check of result.checks) {
      const mark =
        check.status === "ok"
          ? "OK  "
          : check.status === "skipped"
            ? "SKIP"
            : check.status === "mismatch"
              ? "DIFF"
              : "ERR ";
      console.log(`${mark} ${check.message}`);
    }
    for (const file of result.skipped) {
      console.log(`note: optional source absent: ${file}`);
    }
    if (result.ok) {
      console.log(
        `\nOK: all version sources match ${result.expectedTag} (${result.expectedVersion}).`,
      );
    } else {
      console.error(`\nFAIL: ${result.errors.length} version problem(s).`);
      for (const error of result.errors) console.error(`  - ${error}`);
    }
  }
  return result.ok ? 0 : 1;
}

if (
  process.argv[1] &&
  path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)
) {
  process.exitCode = main(process.argv.slice(2));
}
