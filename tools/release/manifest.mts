#!/usr/bin/env node
/**
 * Release manifest v1: schema, validation, hashing, language stats.
 *
 * URLs are relative to the release tag and work with GitHub Releases
 * `releases/download/<tag>/<asset>` (including the `/releases/latest/download/`
 * fallback used by the manager and landing).
 */
import crypto from "node:crypto";
import fs from "node:fs";
import path from "node:path";
import { LANGUAGE_REGISTRY } from "../../packages/core/src/languages.mts";
import { parseTag, semverFromTag, tagFromVersion } from "./version.mts";

export const MANIFEST_SCHEMA_VERSION = 1;
export const MAIN_ARCHIVE_NAME = "main.7z";
export const MANIFEST_NAME = "manifest.json";
export const SHA256SUMS_NAME = "SHA256SUMS.txt";

export interface ManifestFileInfo {
  readonly size: number;
  readonly sha256: string;
}

export interface ManifestMainArchive extends ManifestFileInfo {
  readonly url: string;
}

export interface ManifestManager {
  readonly asset: string;
  readonly version: string;
}

export interface ManifestLanguage {
  readonly code: string;
  readonly lines: number;
  readonly translated: number;
  readonly sha256?: string;
  readonly fontCoverage?: number;
}

export interface ManifestV1 {
  readonly schemaVersion: 1;
  readonly tag: string;
  readonly gameBuildMin: string;
  readonly gameBuildMax: string;
  readonly mainArchive: ManifestMainArchive;
  readonly manager: ManifestManager;
  readonly languages: readonly ManifestLanguage[];
  readonly notes: string;
}

export interface ValidationResult {
  readonly ok: boolean;
  readonly errors: readonly string[];
}

const SHA256_RE = /^[a-f0-9]{64}$/;
const BUILD_RE = /^\d+$/;
const CODE_RE = /^[A-Za-z0-9-]+$/;

export function sha256Buffer(data: Uint8Array | string): string {
  return crypto.createHash("sha256").update(data).digest("hex");
}

export function sha256File(file: string): string {
  return sha256Buffer(fs.readFileSync(file));
}

export function fileInfo(file: string): ManifestFileInfo {
  const data = fs.readFileSync(file);
  return { size: data.byteLength, sha256: sha256Buffer(data) };
}

export function releaseAssetUrl(tag: string, asset: string): string {
  if (!asset || asset.includes("/") || asset.includes("\\")) {
    throw new Error(`invalid release asset name: ${asset}`);
  }
  return `releases/download/${tag}/${asset}`;
}

export function managerAssetName(tag: string): string {
  return `MunchkinMultilang-Manager-${tag}.exe`;
}

export interface LanguageTableStats {
  readonly lines: number;
  readonly translated: number;
}

/**
 * Count table entries (`lines`: non-comment, non-empty lines) and non-empty
 * translations (`translated`: values after the first `=` that are not blank).
 */
export function readLanguageTable(file: string): LanguageTableStats {
  const text = fs.readFileSync(file, "utf8").replace(/^\uFEFF/, "");
  let lines = 0;
  let translated = 0;
  for (const rawLine of text.replace(/\r\n/g, "\n").split("\n")) {
    const line = rawLine.trim();
    if (!line || line.startsWith("#")) continue;
    lines += 1;
    const eq = line.indexOf("=");
    if (eq >= 0 && line.slice(eq + 1).trim().length > 0) translated += 1;
  }
  return { lines, translated };
}

export interface CollectLanguagesOptions {
  readonly languagesDir: string;
  /** Defaults to LANGUAGE_REGISTRY (23 entries incl. base `en`). */
  readonly registry?: readonly { readonly code: string }[];
  /** Include `en` only if a table file exists (normally it never ships). */
  readonly includeBaseIfPresent?: boolean;
}

export function collectLanguages(
  options: CollectLanguagesOptions,
): ManifestLanguage[] {
  const dir = options.languagesDir;
  if (!fs.existsSync(dir) || !fs.statSync(dir).isDirectory()) {
    throw new Error(
      `language tables directory not found: ${dir}; run "npm run build:lang" first`,
    );
  }
  const registry = options.registry ?? LANGUAGE_REGISTRY;
  const entries: ManifestLanguage[] = [];
  const missing: string[] = [];
  for (const entry of registry) {
    const file = path.join(dir, `${entry.code}.txt`);
    if (!fs.existsSync(file)) {
      // `en` is the game's base language: its table is never shipped or
      // rewritten, so it has no compiled table in dist/languages.
      if (entry.code === "en" && !options.includeBaseIfPresent) continue;
      missing.push(entry.code);
      continue;
    }
    const stats = readLanguageTable(file);
    entries.push({
      code: entry.code,
      lines: stats.lines,
      translated: stats.translated,
      sha256: sha256File(file),
    });
  }
  if (missing.length > 0) {
    throw new Error(
      `missing compiled language table(s) in ${dir}: ${missing.join(", ")}; run "npm run build:lang" first`,
    );
  }
  if (entries.length === 0) {
    throw new Error(`no language tables found in ${dir}`);
  }
  return entries;
}

export interface CreateManifestInput {
  readonly tag: string;
  readonly gameBuildMin: string;
  readonly gameBuildMax: string;
  readonly mainArchive: ManifestFileInfo;
  readonly managerAsset: string;
  readonly managerVersion?: string;
  readonly languages: readonly ManifestLanguage[];
  readonly notes: string;
}

export function createManifest(input: CreateManifestInput): ManifestV1 {
  const parsed = parseTag(input.tag);
  if (!parsed) {
    throw new Error(`invalid release tag: ${input.tag}`);
  }
  const version = input.managerVersion ?? semverFromTag(parsed.tag);
  if (!version) throw new Error(`cannot normalize tag: ${input.tag}`);
  const manifest: ManifestV1 = {
    schemaVersion: MANIFEST_SCHEMA_VERSION,
    tag: parsed.tag,
    gameBuildMin: input.gameBuildMin,
    gameBuildMax: input.gameBuildMax,
    mainArchive: {
      url: releaseAssetUrl(parsed.tag, MAIN_ARCHIVE_NAME),
      size: input.mainArchive.size,
      sha256: input.mainArchive.sha256,
    },
    manager: {
      asset: input.managerAsset,
      version,
    },
    languages: input.languages,
    notes: input.notes,
  };
  const validation = validateManifest(manifest);
  if (!validation.ok) {
    throw new Error(
      `built manifest is invalid:\n${validation.errors.map((e) => `  - ${e}`).join("\n")}`,
    );
  }
  return manifest;
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

function checkKeys(
  value: Record<string, unknown>,
  allowed: readonly string[],
  label: string,
  errors: string[],
): void {
  for (const key of Object.keys(value)) {
    if (!allowed.includes(key)) errors.push(`${label}: unknown field "${key}"`);
  }
  for (const key of allowed) {
    if (!(key in value)) errors.push(`${label}: missing field "${key}"`);
  }
}

export function validateManifest(value: unknown): ValidationResult {
  const errors: string[] = [];
  if (!isRecord(value)) {
    return { ok: false, errors: ["manifest: expected a JSON object"] };
  }
  const required = [
    "schemaVersion",
    "tag",
    "gameBuildMin",
    "gameBuildMax",
    "mainArchive",
    "manager",
    "languages",
    "notes",
  ];
  for (const key of required) {
    if (!(key in value)) errors.push(`manifest: missing field "${key}"`);
  }
  for (const key of Object.keys(value)) {
    if (!required.includes(key))
      errors.push(`manifest: unknown field "${key}"`);
  }

  if (value.schemaVersion !== MANIFEST_SCHEMA_VERSION) {
    errors.push(
      `manifest.schemaVersion: expected ${MANIFEST_SCHEMA_VERSION}, got ${String(value.schemaVersion)}`,
    );
  }

  const tag = typeof value.tag === "string" ? value.tag : "";
  const parsedTag = parseTag(tag);
  if (!parsedTag) {
    errors.push(
      `manifest.tag: expected vYYYY.MM.DD-HHMM, got ${JSON.stringify(value.tag)}`,
    );
  }

  for (const field of ["gameBuildMin", "gameBuildMax"] as const) {
    const build = value[field];
    if (typeof build !== "string" || !BUILD_RE.test(build)) {
      errors.push(`manifest.${field}: expected a numeric buildid string`);
    }
  }
  if (
    typeof value.gameBuildMin === "string" &&
    typeof value.gameBuildMax === "string" &&
    BUILD_RE.test(value.gameBuildMin) &&
    BUILD_RE.test(value.gameBuildMax)
  ) {
    try {
      if (BigInt(value.gameBuildMin) > BigInt(value.gameBuildMax)) {
        errors.push("manifest: gameBuildMin is greater than gameBuildMax");
      }
    } catch {
      errors.push("manifest: gameBuildMin/gameBuildMax are not valid numbers");
    }
  }

  if (!isRecord(value.mainArchive)) {
    errors.push("manifest.mainArchive: expected an object");
  } else {
    checkKeys(
      value.mainArchive,
      ["url", "size", "sha256"],
      "manifest.mainArchive",
      errors,
    );
    const archive = value.mainArchive;
    if (typeof archive.url !== "string") {
      errors.push("manifest.mainArchive.url: expected a string");
    } else {
      const expectedUrl = parsedTag
        ? releaseAssetUrl(parsedTag.tag, MAIN_ARCHIVE_NAME)
        : null;
      if (
        archive.url.startsWith("/") ||
        /^[a-z]+:\/\//i.test(archive.url) ||
        archive.url.includes("..")
      ) {
        errors.push(
          "manifest.mainArchive.url: must be a relative releases/download URL",
        );
      } else if (
        parsedTag &&
        !/^releases\/download\/[^/]+\/[^/]+$/.test(archive.url)
      ) {
        errors.push(
          "manifest.mainArchive.url: expected releases/download/<tag>/<asset>",
        );
      } else if (expectedUrl && archive.url !== expectedUrl) {
        errors.push(
          `manifest.mainArchive.url: expected ${expectedUrl}, got ${archive.url}`,
        );
      }
    }
    if (
      typeof archive.size !== "number" ||
      !Number.isInteger(archive.size) ||
      archive.size <= 0
    ) {
      errors.push("manifest.mainArchive.size: expected a positive integer");
    }
    if (typeof archive.sha256 !== "string" || !SHA256_RE.test(archive.sha256)) {
      errors.push(
        "manifest.mainArchive.sha256: expected 64 lowercase hex chars",
      );
    }
  }

  if (!isRecord(value.manager)) {
    errors.push("manifest.manager: expected an object");
  } else {
    checkKeys(value.manager, ["asset", "version"], "manifest.manager", errors);
    const manager = value.manager;
    if (
      typeof manager.asset !== "string" ||
      !manager.asset ||
      manager.asset.includes("/") ||
      manager.asset.includes("\\") ||
      manager.asset.includes("..")
    ) {
      errors.push(
        "manifest.manager.asset: expected a plain file name (no directories)",
      );
    } else if (!manager.asset.toLowerCase().endsWith(".exe")) {
      errors.push("manifest.manager.asset: expected a Windows .exe asset");
    }
    if (
      typeof manager.version !== "string" ||
      !manager.version ||
      (parsedTag && tagFromVersion(manager.version) !== parsedTag.tag)
    ) {
      errors.push(
        `manifest.manager.version: expected version for tag ${parsedTag?.tag ?? "?"}, got ${JSON.stringify(manager.version)}`,
      );
    }
  }

  if (!Array.isArray(value.languages) || value.languages.length === 0) {
    errors.push("manifest.languages: expected a non-empty array");
  } else {
    const seen = new Set<string>();
    value.languages.forEach((entry, index) => {
      const label = `manifest.languages[${index}]`;
      if (!isRecord(entry)) {
        errors.push(`${label}: expected an object`);
        return;
      }
      const allowed = ["code", "lines", "translated", "sha256", "fontCoverage"];
      for (const key of Object.keys(entry)) {
        if (!allowed.includes(key))
          errors.push(`${label}: unknown field "${key}"`);
      }
      for (const key of ["code", "lines", "translated"]) {
        if (!(key in entry)) errors.push(`${label}: missing field "${key}"`);
      }
      if (typeof entry.code !== "string" || !CODE_RE.test(entry.code)) {
        errors.push(`${label}.code: expected a language code`);
      } else if (seen.has(entry.code)) {
        errors.push(`${label}.code: duplicate language "${entry.code}"`);
      } else {
        seen.add(entry.code);
      }
      const linesOk =
        typeof entry.lines === "number" &&
        Number.isInteger(entry.lines) &&
        entry.lines >= 0;
      const translatedOk =
        typeof entry.translated === "number" &&
        Number.isInteger(entry.translated) &&
        entry.translated >= 0;
      if (!linesOk)
        errors.push(`${label}.lines: expected a non-negative integer`);
      if (!translatedOk) {
        errors.push(`${label}.translated: expected a non-negative integer`);
      }
      if (
        linesOk &&
        translatedOk &&
        (entry.translated as number) > (entry.lines as number)
      ) {
        errors.push(`${label}: translated > lines`);
      }
      if ("sha256" in entry && entry.sha256 !== undefined) {
        if (typeof entry.sha256 !== "string" || !SHA256_RE.test(entry.sha256)) {
          errors.push(`${label}.sha256: expected 64 lowercase hex chars`);
        }
      }
      if ("fontCoverage" in entry && entry.fontCoverage !== undefined) {
        if (
          typeof entry.fontCoverage !== "number" ||
          !Number.isFinite(entry.fontCoverage) ||
          entry.fontCoverage < 0 ||
          entry.fontCoverage > 1
        ) {
          errors.push(`${label}.fontCoverage: expected a number in [0, 1]`);
        }
      }
    });
  }

  if (typeof value.notes !== "string") {
    errors.push("manifest.notes: expected a string");
  }

  return { ok: errors.length === 0, errors };
}

export function assertValidManifest(
  value: unknown,
): asserts value is ManifestV1 {
  const result = validateManifest(value);
  if (!result.ok) {
    throw new Error(
      `invalid manifest:\n${result.errors.map((e) => `  - ${e}`).join("\n")}`,
    );
  }
}

export function parseManifest(text: string): ManifestV1 {
  let value: unknown;
  try {
    value = JSON.parse(text);
  } catch (error) {
    throw new Error(`manifest is not valid JSON: ${String(error)}`);
  }
  assertValidManifest(value);
  return value;
}

export interface ChecksumEntry {
  readonly name: string;
  readonly sha256: string;
}

export function formatSha256Sums(entries: readonly ChecksumEntry[]): string {
  return (
    [...entries]
      .sort((left, right) => left.name.localeCompare(right.name))
      .map((entry) => `${entry.sha256}  ${entry.name}`)
      .join("\n") + "\n"
  );
}
