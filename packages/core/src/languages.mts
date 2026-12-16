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
  | "pt"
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
    code: "pt",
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
  "pt",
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

/**
 * Roadmap for every language the project knows about. Names, native labels and
 * coverage come from `LANGUAGES`; this table adds planning facts only, so the
 * landing page and the installer can render one list without duplicating data.
 *
 * `steamShare` — Steam Hardware Survey, November 2026 (percent), the public
 * demand proxy used for ordering language lists. `priority` — work order
 * (1 = next); 0 = not in the translation queue.
 */
export type LanguageStage =
  "base" | "official" | "released" | "in-progress" | "planned";

export interface LanguageRoadmapEntry {
  readonly code: LanguageCode;
  readonly steamShare: number | null;
  readonly stage: LanguageStage;
  readonly priority: number;
  /** The game ships a translation table for this language. */
  readonly gameTable: boolean;
  /** The game has a Locale asset, so the language is selectable in its menu. */
  readonly localeAsset: boolean;
  /** A Locale asset must be registered before the language can be selected. */
  readonly needsLocale: boolean;
  /** An extra font layer is required (Cyrillic ext / Latin ext / dynamic CJK). */
  readonly needsFont: boolean;
  /** Official translation has gaps we may top up. */
  readonly topUp: boolean;
  /** Owner-requested language without Steam demand (be, uk). */
  readonly fan: boolean;
}

export const LANGUAGE_ROADMAP: readonly LanguageRoadmapEntry[] = [
  {
    code: "en",
    steamShare: 39.5,
    stage: "base",
    priority: 0,
    gameTable: true,
    localeAsset: true,
    needsLocale: false,
    needsFont: false,
    topUp: false,
    fan: false,
  },
  {
    code: "zh-CN",
    steamShare: 21.9,
    stage: "planned",
    priority: 7,
    gameTable: true,
    localeAsset: true,
    needsLocale: false,
    needsFont: true,
    topUp: false,
    fan: false,
  },
  {
    code: "ru",
    steamShare: 10.22,
    stage: "released",
    priority: 1,
    gameTable: true,
    localeAsset: true,
    needsLocale: false,
    needsFont: false,
    topUp: false,
    fan: false,
  },
  {
    code: "es",
    steamShare: 4.68,
    stage: "official",
    priority: 0,
    gameTable: true,
    localeAsset: true,
    needsLocale: false,
    needsFont: false,
    topUp: true,
    fan: false,
  },
  {
    code: "pt",
    steamShare: 0.37,
    stage: "planned",
    priority: 10,
    gameTable: true,
    localeAsset: false,
    needsLocale: true,
    needsFont: false,
    topUp: false,
    fan: false,
  },
  {
    code: "de",
    steamShare: 2.89,
    stage: "official",
    priority: 0,
    gameTable: true,
    localeAsset: true,
    needsLocale: false,
    needsFont: false,
    topUp: true,
    fan: false,
  },
  {
    code: "ja",
    steamShare: 2.27,
    stage: "planned",
    priority: 6,
    gameTable: true,
    localeAsset: true,
    needsLocale: false,
    needsFont: false,
    topUp: false,
    fan: false,
  },
  {
    code: "fr",
    steamShare: 2.44,
    stage: "official",
    priority: 0,
    gameTable: true,
    localeAsset: true,
    needsLocale: false,
    needsFont: false,
    topUp: true,
    fan: false,
  },
  {
    code: "pl",
    steamShare: 1.78,
    stage: "planned",
    priority: 3,
    gameTable: true,
    localeAsset: true,
    needsLocale: false,
    needsFont: true,
    topUp: false,
    fan: false,
  },
  {
    code: "tr",
    steamShare: 1.28,
    stage: "official",
    priority: 0,
    gameTable: true,
    localeAsset: true,
    needsLocale: false,
    needsFont: false,
    topUp: true,
    fan: false,
  },
  {
    code: "ko",
    steamShare: 1.3,
    stage: "planned",
    priority: 9,
    gameTable: true,
    localeAsset: false,
    needsLocale: true,
    needsFont: true,
    topUp: false,
    fan: false,
  },
  {
    code: "zh-TW",
    steamShare: 1.27,
    stage: "planned",
    priority: 11,
    gameTable: true,
    localeAsset: false,
    needsLocale: true,
    needsFont: true,
    topUp: false,
    fan: false,
  },
  {
    code: "it",
    steamShare: 0.66,
    stage: "planned",
    priority: 4,
    gameTable: true,
    localeAsset: true,
    needsLocale: false,
    needsFont: true,
    topUp: false,
    fan: false,
  },
  {
    code: "uk",
    steamShare: 0.77,
    stage: "planned",
    priority: 8,
    gameTable: true,
    localeAsset: false,
    needsLocale: true,
    needsFont: true,
    topUp: false,
    fan: true,
  },
  {
    code: "cs",
    steamShare: 0.59,
    stage: "planned",
    priority: 5,
    gameTable: true,
    localeAsset: true,
    needsLocale: false,
    needsFont: true,
    topUp: false,
    fan: false,
  },
  {
    code: "be",
    steamShare: null,
    stage: "in-progress",
    priority: 2,
    gameTable: false,
    localeAsset: false,
    needsLocale: true,
    needsFont: true,
    topUp: false,
    fan: true,
  },
];

export function roadmapEntry(
  code: LanguageCode,
): LanguageRoadmapEntry | undefined {
  return LANGUAGE_ROADMAP.find((entry) => entry.code === code);
}

/** Languages in the order a landing page should show them (Steam share, fan last). */
export function landingLanguages(): readonly LanguageInfo[] {
  return orderByRoadmap(LANGUAGES);
}

/** Languages in the order an installer should list them. */
export function installerLanguages(): readonly LanguageInfo[] {
  return orderByRoadmap(LANGUAGES);
}

/** Translation queue only, in work order. */
export function workQueue(): readonly LanguageRoadmapEntry[] {
  return LANGUAGE_ROADMAP.filter((entry) => entry.priority > 0).sort(
    (left, right) => left.priority - right.priority,
  );
}

function orderByRoadmap(languages: readonly LanguageInfo[]): LanguageInfo[] {
  return [...languages].sort((left, right) => {
    const a = roadmapEntry(left.code)?.steamShare ?? -1;
    const b = roadmapEntry(right.code)?.steamShare ?? -1;
    return b - a;
  });
}

/**
 * Languages the board game is officially published in, but the digital game
 * does not support at all (no table, no Locale asset). They are planned
 * candidates: each needs its own locale, font layer and a full translation.
 * See docs/translation/demand.md.
 */
export type CandidateLanguageCode =
  "pt-BR" | "nl" | "sv" | "da" | "fi" | "he" | "ca";

export interface CandidateLanguage {
  readonly code: CandidateLanguageCode;
  readonly nativeLabel: string;
  readonly label: string;
  /** Publisher of the board game edition, when known. */
  readonly publisher: string | null;
  /** Wikipedia has an article about Munchkin in this language. */
  readonly wikipedia: boolean;
  /** Why it is not shippable yet. */
  readonly blocker: string;
}

export const CANDIDATE_LANGUAGES: readonly CandidateLanguage[] = [
  {
    code: "pt-BR",
    nativeLabel: "Português (Brasil)",
    label: "Portuguese (Brazil)",
    publisher: "Galápagos Jogos",
    wikipedia: true,
    blocker: "в игре только pt_PT — нужна отдельная локаль pt-BR",
  },
  {
    code: "nl",
    nativeLabel: "Nederlands",
    label: "Dutch",
    publisher: "White Goblin Games",
    wikipedia: true,
    blocker: "нет таблицы и Locale-ассета — локаль с нуля",
  },
  {
    code: "sv",
    nativeLabel: "Svenska",
    label: "Swedish",
    publisher: "Alga",
    wikipedia: true,
    blocker: "нет таблицы и Locale-ассета — локаль с нуля",
  },
  {
    code: "da",
    nativeLabel: "Dansk",
    label: "Danish",
    publisher: null,
    wikipedia: true,
    blocker: "издатель не подтверждён, локали в игре нет",
  },
  {
    code: "fi",
    nativeLabel: "Suomi",
    label: "Finnish",
    publisher: null,
    wikipedia: true,
    blocker: "издатель не подтверждён, локали в игре нет",
  },
  {
    code: "he",
    nativeLabel: "עברית",
    label: "Hebrew",
    publisher: null,
    wikipedia: true,
    blocker: "RTL-текст, отдельный шрифт и вёрстка — локаль с нуля",
  },
  {
    code: "ca",
    nativeLabel: "Català",
    label: "Catalan",
    publisher: null,
    wikipedia: true,
    blocker: "нет таблицы и Locale-ассета — локаль с нуля",
  },
];

export function candidateLanguage(
  code: CandidateLanguageCode,
): CandidateLanguage | undefined {
  return CANDIDATE_LANGUAGES.find((entry) => entry.code === code);
}

export function languageByCode(code: string): LanguageInfo | undefined {
  return LANGUAGES.find((language) => language.code === code);
}

export function selectableLanguages(): readonly LanguageInfo[] {
  return LANGUAGES.filter((language) => language.selectable);
}

/** Writing system of a language: selects the font stack and CJK variant. */
export type LanguageScript =
  | "latin"
  | "cyrillic"
  | "cjk-ja"
  | "cjk-zh-cn"
  | "cjk-zh-tw"
  | "cjk-ko"
  | "hebrew";

const SCRIPT_BY_CODE: Readonly<Record<string, LanguageScript>> = {
  ru: "cyrillic",
  be: "cyrillic",
  uk: "cyrillic",
  ja: "cjk-ja",
  "zh-CN": "cjk-zh-cn",
  "zh-TW": "cjk-zh-tw",
  ko: "cjk-ko",
  he: "hebrew",
};

/**
 * One machine-readable list of every language the project knows about:
 * name, flag, script and planning facts. Site, installer and tools read this
 * instead of keeping their own copies. `flag` is repo-relative.
 */
export interface LanguageRegistryEntry {
  readonly code: LanguageCode | CandidateLanguageCode;
  readonly nativeLabel: string;
  readonly label: string;
  readonly flag: string;
  readonly script: LanguageScript;
  readonly stage: LanguageStage | "candidate";
  /** Work order (1 = next); 0 = not in the queue. */
  readonly priority: number;
  readonly steamShare: number | null;
  readonly gameTable: boolean;
  readonly localeAsset: boolean;
  readonly needsLocale: boolean;
  readonly needsFont: boolean;
  readonly fan: boolean;
}

/**
 * Steam Hardware Survey shares for candidate languages that are still served
 * by a different game locale (pt-BR uses the Portuguese-Brazil row) or have
 * no table/locale in the game yet. Null = below the survey's reporting cutoff.
 */
const CANDIDATE_STEAM_SHARE: Readonly<
  Partial<Record<CandidateLanguageCode, number>>
> = {
  "pt-BR": 4.34,
  nl: 0.26,
  sv: 0.27,
  da: 0.22,
  fi: 0.15,
};

function registryDemand(
  left: LanguageRegistryEntry,
  right: LanguageRegistryEntry,
): number {
  const a = left.steamShare ?? -1;
  const b = right.steamShare ?? -1;
  if (a !== b) return b - a;
  // Below the Steam survey threshold: keep the owner's fan language last.
  if (left.code === "be") return 1;
  if (right.code === "be") return -1;
  return left.code.localeCompare(right.code);
}

const REGISTRY_UNSORTED: readonly LanguageRegistryEntry[] = [
  ...LANGUAGES.map((language): LanguageRegistryEntry => {
    const road = LANGUAGE_ROADMAP.find((entry) => entry.code === language.code);
    return {
      code: language.code,
      nativeLabel: language.nativeLabel,
      label: language.label,
      flag: `assets/flags/${language.code}.svg`,
      script: SCRIPT_BY_CODE[language.code] ?? "latin",
      stage: road?.stage ?? "official",
      priority: road?.priority ?? 0,
      steamShare: road?.steamShare ?? null,
      gameTable: road?.gameTable ?? true,
      localeAsset: road?.localeAsset ?? language.selectable,
      needsLocale: road?.needsLocale ?? !language.selectable,
      needsFont: road?.needsFont ?? false,
      fan: road?.fan ?? false,
    };
  }),
  ...CANDIDATE_LANGUAGES.map((entry): LanguageRegistryEntry => ({
    code: entry.code,
    nativeLabel: entry.nativeLabel,
    label: entry.label,
    flag: `assets/flags/${entry.code}.svg`,
    script: SCRIPT_BY_CODE[entry.code] ?? "latin",
    // The runtime now registers all 7 extra locales in the in-game dropdown
    // (TextLocalization.Locale enum or English-base overlay for ca/be).
    stage: "released",
    priority: 0,
    steamShare: CANDIDATE_STEAM_SHARE[entry.code] ?? null,
    gameTable: false,
    localeAsset: false,
    needsLocale: true,
    needsFont: entry.code === "he",
    fan: false,
  })),
];

/**
 * Both apps and the landing page list languages in Steam demand order:
 * measured November 2026 survey share, then unmeasured candidates and the
 * owner's Belarusian fan locale last. UI order is not the translation work
 * queue — that is `workQueue()`.
 */
export const LANGUAGE_REGISTRY: readonly LanguageRegistryEntry[] = [
  ...REGISTRY_UNSORTED,
].sort(registryDemand);

export function registryEntry(code: string): LanguageRegistryEntry | undefined {
  return LANGUAGE_REGISTRY.find((entry) => entry.code === code);
}
