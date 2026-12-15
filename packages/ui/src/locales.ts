/**
 * Single source of truth for UI locales: the 23 entries of LANGUAGE_REGISTRY
 * from @munchkin-multilang/core (16 game locales + 7 candidates, including he).
 * The order is the registry array order — never duplicate this list in apps.
 */
import {
  LANGUAGE_REGISTRY,
  type CandidateLanguageCode,
  type LanguageCode,
  type LanguageRegistryEntry,
  type LanguageScript,
} from "@munchkin-multilang/core";

export type LocaleCode = LanguageCode | CandidateLanguageCode;
export type TranslationLocale = Exclude<LocaleCode, "en">;

/** The 23 UI locales in registry order (objects are the core entries). */
export const UI_LOCALES: readonly LanguageRegistryEntry[] = LANGUAGE_REGISTRY;

/** The 23 locale codes in registry order. */
export const LOCALE_CODES: readonly LocaleCode[] = LANGUAGE_REGISTRY.map(
  (entry) => entry.code,
);

/** The 22 translated locales (everything except the `en` source locale). */
export const TRANSLATION_LOCALES: readonly TranslationLocale[] =
  LOCALE_CODES.filter((code): code is TranslationLocale => code !== "en");

export const DEFAULT_LOCALE: LocaleCode = "en";

export function isLocaleCode(value: string): value is LocaleCode {
  return (LOCALE_CODES as readonly string[]).includes(value);
}

export function isTranslationLocale(value: string): value is TranslationLocale {
  return (TRANSLATION_LOCALES as readonly string[]).includes(value);
}

export function localeEntry(code: string): LanguageRegistryEntry | undefined {
  return LANGUAGE_REGISTRY.find((entry) => entry.code === code);
}

export function localeScript(code: LocaleCode): LanguageScript {
  return localeEntry(code)?.script ?? "latin";
}

export function isRtl(code: LocaleCode): boolean {
  return code === "he";
}

export function textDirection(code: LocaleCode): "rtl" | "ltr" {
  return isRtl(code) ? "rtl" : "ltr";
}

const TAG_ALIASES: Readonly<Record<string, LocaleCode>> = {
  "zh-hans": "zh-CN",
  "zh-hans-cn": "zh-CN",
  "zh-sg": "zh-CN",
  "zh-hant": "zh-TW",
  "zh-hant-tw": "zh-TW",
  "zh-hk": "zh-TW",
  "zh-mo": "zh-TW",
  "pt-br": "pt-BR",
  "pt-pt": "pt",
  iw: "he",
};

/**
 * Match an OS/browser locale tag (e.g. `pt-BR`, `zh_Hans_CN`, `de-AT`)
 * against the 23 registry locales. Unknown tags return `null`.
 */
export function matchLocaleTag(
  tag: string | null | undefined,
): LocaleCode | null {
  if (!tag) return null;
  const normalized = tag.trim().replace(/_/g, "-").toLowerCase();
  if (!normalized) return null;

  if (isLocaleCode(normalized)) return normalized;
  if (isLocaleCode(tag.trim())) return tag.trim() as LocaleCode;

  const alias = TAG_ALIASES[normalized];
  if (alias) return alias;

  const base = normalized.split("-")[0];
  if (base) {
    if (isLocaleCode(base)) return base;
    const aliasBase = TAG_ALIASES[base];
    if (aliasBase) return aliasBase;
  }
  return null;
}

/** First matching tag wins; falls back to `en`. */
export function resolveLocale(
  tags: readonly (string | null | undefined)[] | string | null | undefined,
  fallback: LocaleCode = DEFAULT_LOCALE,
): LocaleCode {
  const list = typeof tags === "string" ? [tags] : (tags ?? []);
  for (const tag of list) {
    const match = matchLocaleTag(tag);
    if (match) return match;
  }
  return fallback;
}

/** Auto-detect from `navigator.languages` / `navigator.language`, fallback `en`. */
export function detectLocale(): LocaleCode {
  if (typeof navigator === "undefined") return DEFAULT_LOCALE;
  const languages = navigator.languages as readonly string[] | undefined;
  const candidates =
    languages && languages.length > 0
      ? languages
      : [navigator.language].filter(Boolean);
  return resolveLocale(candidates, DEFAULT_LOCALE);
}
