/** Pure formatting helpers (no DOM, no i18n) used by widgets and tests. */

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
