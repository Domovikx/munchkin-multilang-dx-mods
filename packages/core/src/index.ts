/** Shared types and constants for the Munchkin Multilang manager and tools. */

export * from "./languages.mjs";

import type { LanguageCode } from "./languages.mjs";

export interface GameInfo {
  readonly path: string;
  readonly buildId: string | null;
  readonly version: string | null;
  readonly detected: boolean;
}

export interface ModStatus {
  readonly installed: boolean;
  readonly modVersion: string | null;
  readonly language: LanguageCode | null;
  readonly translatedLines: number;
  readonly totalLines: number;
  readonly runtimeLoaded: boolean;
  readonly gameBuildId: string | null;
}

export interface ManifestFile {
  readonly path: string;
  readonly sha256: string;
  readonly size: number;
  readonly url: string;
}

export interface UpdateManifest {
  readonly schemaVersion: 1;
  readonly modVersion: string;
  readonly gameBuildMin: string;
  readonly gameBuildMax: string;
  readonly languages: readonly LanguageCode[];
  readonly files: readonly ManifestFile[];
}

export function formatPercent(value: number, digits = 1): string {
  const clamped = Math.max(0, Math.min(1, value));
  return `${(clamped * 100).toFixed(digits)}%`;
}

export function isSupportedGameBuild(
  buildId: string,
  manifest: UpdateManifest,
): boolean {
  const n = Number(buildId);
  const min = Number(manifest.gameBuildMin);
  const max = Number(manifest.gameBuildMax);
  if (!Number.isFinite(n) || !Number.isFinite(min) || !Number.isFinite(max))
    return false;
  return n >= min && n <= max;
}
