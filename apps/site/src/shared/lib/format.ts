import type { LocaleCode } from "@munchkin-multilang/ui/locales";

function safeLocale(locale: LocaleCode): string {
  try {
    return Intl.NumberFormat.supportedLocalesOf([locale]).length > 0
      ? locale
      : "en";
  } catch {
    return "en";
  }
}

/** Localized percentage string, including the `%` sign. */
export function formatPercent(locale: LocaleCode, value: number): string {
  const clamped = Math.max(0, Math.min(1, value));
  // Never round a partial translation up to a misleading 100%.
  const digits =
    clamped > 0 && clamped < 0.1 ? 1 : clamped > 0.99 && clamped < 1 ? 1 : 0;
  try {
    return new Intl.NumberFormat(safeLocale(locale), {
      style: "percent",
      maximumFractionDigits: digits,
    }).format(clamped);
  } catch {
    return `${Math.round(clamped * 100)}%`;
  }
}

/** Localized binary size for release artifacts (bytes -> MB / GB). */
export function formatFileSize(locale: LocaleCode, bytes: number): string {
  const safe = Math.max(0, bytes);
  try {
    if (safe >= 1024 * 1024 * 1024) {
      return new Intl.NumberFormat(safeLocale(locale), {
        style: "unit",
        unit: "gigabyte",
        maximumFractionDigits: 1,
      }).format(safe / (1024 * 1024 * 1024));
    }
    return new Intl.NumberFormat(safeLocale(locale), {
      style: "unit",
      unit: "megabyte",
      maximumFractionDigits: 1,
    }).format(safe / (1024 * 1024));
  } catch {
    return `${(safe / (1024 * 1024)).toFixed(1)} MB`;
  }
}

/** Localized release date (tag timestamps are UTC). */
export function formatDate(locale: LocaleCode, iso: string): string {
  const date = new Date(iso);
  if (Number.isNaN(date.getTime())) return iso;
  try {
    return new Intl.DateTimeFormat(safeLocale(locale), {
      day: "numeric",
      month: "long",
      year: "numeric",
      timeZone: "UTC",
    }).format(date);
  } catch {
    return iso;
  }
}
