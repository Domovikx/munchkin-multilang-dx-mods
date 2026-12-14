/** Shared types and constants for the Munchkin Multilang manager and tools. */

export type LanguageCode =
  | "en"
  | "ru"
  | "be"
  | "pl"
  | "it"
  | "cs"
  | "ja"
  | "zh-CN"
  | "de"
  | "fr"
  | "es"
  | "tr"
  | "ko"
  | "pt-PT"
  | "uk"
  | "zh-TW";

export type LocaleCode =
  | "en-US"
  | "ru-RU"
  | "be-BY"
  | "pl-PL"
  | "it-IT"
  | "cs-CZ"
  | "ja-JP"
  | "zh-CN"
  | "de-DE"
  | "fr-FR"
  | "es-ES"
  | "tr-TR"
  | "ko-KR"
  | "pt-PT"
  | "uk-UA"
  | "zh-TW";

export type LanguageStatus = "official" | "partial" | "stub" | "target";

export interface LanguageInfo {
  readonly code: LanguageCode;
  readonly locale: LocaleCode;
  readonly label: string;
  readonly nativeLabel: string;
  /** Whether the game exposes this locale in its own menu. */
  readonly selectable: boolean;
  /** Translated non-empty lines / 3071, from the 2026-12 audit. */
  readonly coverage: number;
  readonly status: LanguageStatus;
}

/**
 * The 11 selectable locales and the 4 table-only locales of Munchkin Digital.
 * Coverage is translated lines / 3071 non-empty en_US lines (2026-12 audit).
 */
export const LANGUAGES: readonly LanguageInfo[] = [
  {
    code: "en",
    locale: "en-US",
    label: "English",
    nativeLabel: "English",
    selectable: true,
    coverage: 1,
    status: "official",
  },
  {
    code: "ru",
    locale: "ru-RU",
    label: "Russian",
    nativeLabel: "Русский",
    selectable: true,
    coverage: 273 / 3071,
    status: "partial",
  },
  {
    code: "be",
    locale: "be-BY",
    label: "Belarusian",
    nativeLabel: "Беларуская",
    // The game ships no be_BY table and no Locale asset: the runtime applies
    // be.txt on top of the selected non-English locale (force-language mode).
    selectable: false,
    coverage: 0,
    status: "target",
  },
  {
    code: "pl",
    locale: "pl-PL",
    label: "Polish",
    nativeLabel: "Polski",
    selectable: true,
    coverage: 397 / 3071,
    status: "partial",
  },
  {
    code: "it",
    locale: "it-IT",
    label: "Italian",
    nativeLabel: "Italiano",
    selectable: true,
    coverage: 391 / 3071,
    status: "partial",
  },
  {
    code: "cs",
    locale: "cs-CZ",
    label: "Czech",
    nativeLabel: "Čeština",
    selectable: true,
    coverage: 378 / 3071,
    status: "partial",
  },
  {
    code: "ja",
    locale: "ja-JP",
    label: "Japanese",
    nativeLabel: "日本語",
    selectable: true,
    coverage: 398 / 3071,
    status: "partial",
  },
  {
    code: "zh-CN",
    locale: "zh-CN",
    label: "Chinese (Simplified)",
    nativeLabel: "简体中文",
    selectable: true,
    coverage: 392 / 3071,
    status: "partial",
  },
  {
    code: "de",
    locale: "de-DE",
    label: "German",
    nativeLabel: "Deutsch",
    selectable: true,
    coverage: 2918 / 3071,
    status: "official",
  },
  {
    code: "fr",
    locale: "fr-FR",
    label: "French",
    nativeLabel: "Français",
    selectable: true,
    coverage: 2951 / 3071,
    status: "official",
  },
  {
    code: "es",
    locale: "es-ES",
    label: "Spanish (Spain)",
    nativeLabel: "Español",
    selectable: true,
    coverage: 2951 / 3071,
    status: "official",
  },
  {
    code: "tr",
    locale: "tr-TR",
    label: "Turkish",
    nativeLabel: "Türkçe",
    selectable: true,
    coverage: 2851 / 3071,
    status: "official",
  },
  {
    code: "ko",
    locale: "ko-KR",
    label: "Korean",
    nativeLabel: "한국어",
    selectable: false,
    coverage: 359 / 3071,
    status: "stub",
  },
  {
    code: "pt-PT",
    locale: "pt-PT",
    label: "Portuguese (Portugal)",
    nativeLabel: "Português",
    selectable: false,
    coverage: 297 / 3071,
    status: "stub",
  },
  {
    code: "uk",
    locale: "uk-UA",
    label: "Ukrainian",
    nativeLabel: "Українська",
    selectable: false,
    coverage: 343 / 3071,
    status: "stub",
  },
  {
    code: "zh-TW",
    locale: "zh-TW",
    label: "Chinese (Traditional)",
    nativeLabel: "繁體中文",
    selectable: false,
    coverage: 359 / 3071,
    status: "stub",
  },
];

/**
 * Languages the project actually translates (work set), in work order.
 * `de/fr/es/tr` are official in the game and are not here; they remain
 * available under "all game locales". `be` has no table in the game and is
 * applied via force-language. Full table: docs/translation/languages.md.
 */
export const TARGET_LANGUAGES: readonly LanguageCode[] = [
  "ru",
  "be",
  "pl",
  "it",
  "cs",
  "ja",
  "zh-CN",
  "uk",
  "ko",
  "pt-PT",
  "zh-TW",
];

/** The only language shipped in the MVP. */
export const MVP_LANGUAGE: LanguageCode = "ru";

export function isTargetLanguage(code: string): boolean {
  return (TARGET_LANGUAGES as readonly string[]).includes(code);
}

export function targetLanguages(): readonly LanguageInfo[] {
  return LANGUAGES.filter((language) => isTargetLanguage(language.code));
}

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

export function languageByCode(code: string): LanguageInfo | undefined {
  return LANGUAGES.find((language) => language.code === code);
}

export function selectableLanguages(): readonly LanguageInfo[] {
  return LANGUAGES.filter((language) => language.selectable);
}
