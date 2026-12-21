/** Pure formatting helpers (no DOM, no i18n) used by widgets and tests. */

import type { ProgressEvent } from "../api/types";

export function clampPercent(value: number): number {
  if (!Number.isFinite(value)) return 0;
  return Math.max(0, Math.min(100, value));
}

export function formatPercent(fraction: number, digits = 1): string {
  if (!Number.isFinite(fraction)) return "0%";
  const clamped = Math.max(0, Math.min(1, fraction));
  const value = clamped * 100;
  const text = Number.isInteger(value) ? String(value) : value.toFixed(digits);
  return `${text}%`;
}

export function formatBytes(bytes: number): string {
  if (!Number.isFinite(bytes) || bytes <= 0) return "0 B";
  const units = ["B", "KB", "MB", "GB", "TB"] as const;
  let value = bytes;
  let unit = 0;
  while (value >= 1024 && unit < units.length - 1) {
    value /= 1024;
    unit += 1;
  }
  const rounded =
    value >= 10 || unit === 0 ? Math.round(value) : Math.round(value * 10) / 10;
  return `${rounded} ${units[unit]}`;
}

export function formatInteger(value: number): string {
  if (!Number.isFinite(value)) return "0";
  return Math.round(value).toLocaleString("en-US");
}

/** Display name for a tag without the leading `v` (e.g. `2026.12.15-1430`). */
export function shortTag(tag: string | null | undefined): string {
  if (!tag) return "—";
  return tag.replace(/^v/, "");
}

export function progressOf(current: number, total: number): number {
  if (total <= 0) return 0;
  return clampPercent((current / total) * 100);
}

export interface DownloadRateState {
  readonly startedAt: number;
  readonly startBytes: number;
  readonly bytesPerSecond: number;
  readonly etaSeconds: number | null;
}

/**
 * Average download speed/ETA from the first byte event of the current download.
 * Pure clock-injected helper so the manager UI can show rate without backend state.
 */
export function updateDownloadRate(
  previous: DownloadRateState | null,
  event: Pick<ProgressEvent, "phase" | "current" | "total">,
  now: number,
): DownloadRateState | null {
  if (
    event.phase !== "download" ||
    !Number.isFinite(now) ||
    !Number.isFinite(event.current) ||
    !Number.isFinite(event.total) ||
    event.total <= 0 ||
    event.current < 0
  ) {
    return null;
  }
  if (!previous) {
    return {
      startedAt: now,
      startBytes: event.current,
      bytesPerSecond: 0,
      etaSeconds: null,
    };
  }
  const elapsedSeconds = (now - previous.startedAt) / 1000;
  if (elapsedSeconds <= 0) return previous;
  const movedBytes = Math.max(0, event.current - previous.startBytes);
  const bytesPerSecond = movedBytes / elapsedSeconds;
  const remainingBytes = Math.max(0, event.total - event.current);
  return {
    startedAt: previous.startedAt,
    startBytes: previous.startBytes,
    bytesPerSecond,
    etaSeconds: bytesPerSecond > 0 ? remainingBytes / bytesPerSecond : null,
  };
}

/** Compact human duration for ETA (`42s`, `2m 5s`, `1h 3m`). */
export function formatEta(seconds: number | null): string | null {
  if (seconds === null || !Number.isFinite(seconds) || seconds < 0) return null;
  const rounded = Math.ceil(seconds);
  if (rounded < 60) return `${rounded}s`;
  const totalMinutes = Math.floor(rounded / 60);
  const remainingSeconds = rounded % 60;
  if (totalMinutes < 60) {
    return remainingSeconds > 0
      ? `${totalMinutes}m ${remainingSeconds}s`
      : `${totalMinutes}m`;
  }
  const hours = Math.floor(totalMinutes / 60);
  const minutes = totalMinutes % 60;
  return minutes > 0 ? `${hours}h ${minutes}m` : `${hours}h`;
}
