import {
  DEFAULT_LOCALE,
  isLocaleCode,
  resolveLocale,
  type LocaleCode,
} from "@munchkin-multilang/ui/locales";

export const LOCALE_STORAGE_KEY = "mlx.manager.locale";

export function readStoredLocale(): LocaleCode | null {
  try {
    const raw = globalThis.localStorage?.getItem(LOCALE_STORAGE_KEY);
    if (raw && isLocaleCode(raw)) return raw;
  } catch {
    // localStorage may be unavailable (privacy mode / tests)
  }
  return null;
}

export function storeLocale(locale: LocaleCode): void {
  try {
    globalThis.localStorage?.setItem(LOCALE_STORAGE_KEY, locale);
  } catch {
    // ignore storage failures
  }
}

/** Resolve the initial UI locale: stored choice > Windows locale > browser > en. */
export function resolveUiLocale(
  stored: string | null | undefined,
  systemTag: string | null | undefined,
  browserTags: readonly (string | null | undefined)[] = [],
): LocaleCode {
  if (stored && isLocaleCode(stored)) return stored;
  return resolveLocale([systemTag, ...browserTags], DEFAULT_LOCALE);
}
