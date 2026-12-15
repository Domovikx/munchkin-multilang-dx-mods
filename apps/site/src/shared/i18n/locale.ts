import {
  LOCALE_CODES,
  detectLocale,
  isLocaleCode,
  matchLocaleTag,
  textDirection,
  type LocaleCode,
} from "@munchkin-multilang/ui/locales";
import { fontFamilyForLocale } from "@munchkin-multilang/ui/tokens";

export const LOCALE_STORAGE_KEY = "munchkin-multilang.site.locale";

/** Stored choice, or the browser/OS locale, or English. */
export function readInitialLocale(): LocaleCode {
  const stored = readStoredLocale();
  if (stored) return stored;
  return detectLocale();
}

export function readStoredLocale(): LocaleCode | null {
  if (typeof localStorage === "undefined") return null;
  try {
    const value = localStorage.getItem(LOCALE_STORAGE_KEY);
    return value !== null && isLocaleCode(value) ? value : null;
  } catch {
    return null;
  }
}

export function persistLocale(code: LocaleCode): void {
  if (typeof localStorage === "undefined") return;
  try {
    localStorage.setItem(LOCALE_STORAGE_KEY, code);
  } catch {
    // Private mode / storage disabled: the in-memory language still works.
  }
}

/**
 * Keep `<html lang>`/`dir` and the locale-aware font stacks in sync with the
 * selected UI language. `he` is the only RTL locale in the registry.
 */
export function applyDocumentLocale(code: LocaleCode): void {
  if (typeof document === "undefined") return;
  const root = document.documentElement;
  root.lang = code;
  root.dir = textDirection(code);
  root.dataset.locale = code;
  root.style.setProperty("--site-font-body", fontFamilyForLocale(code, "body"));
  root.style.setProperty(
    "--site-font-title",
    fontFamilyForLocale(code, "title"),
  );
  root.style.setProperty("--site-font-ui", fontFamilyForLocale(code, "ui"));
}

/** Normalize i18next's resolved language back to a registry code. */
export function normalizeLocale(value: string | undefined): LocaleCode {
  if (!value) return "en";
  const lower = value.toLowerCase();
  const exact = LOCALE_CODES.find((code) => code.toLowerCase() === lower);
  return exact ?? matchLocaleTag(value) ?? "en";
}
