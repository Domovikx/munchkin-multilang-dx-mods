/**
 * Tiny typed i18n engine for 23 locales.
 *
 * Key = English source text (so `en` never needs its own table).
 * Value = translations for the other 22 registry locales.
 * Missing language/key is a compile-time error through `dict()`.
 * Runtime fallback is ONLY to the English key; empty translations fall back to
 * English instead of showing another language.
 */
import {
  DEFAULT_LOCALE,
  isTranslationLocale,
  type LocaleCode,
  type TranslationLocale,
} from "../locales.js";

export type InterpolationVars = Readonly<Record<string, string | number>>;

/** One locale's translations keyed by English text. */
export type Messages<Key extends string = string> = Readonly<
  Record<Key, string>
>;

/** Translations for the 22 non-English locales (en is the key itself). */
export type TranslationMessages = Readonly<Record<TranslationLocale, string>>;

/** Catalog shape: English key -> translations for all 22 other locales. */
export type Dictionary<Key extends string = string> = Readonly<
  Record<Key, TranslationMessages>
>;

export type AnyDictionary = Dictionary<string>;
/** Distributive so `MessageKeyOf<A | B>` is the UNION of keys, not their intersection. */
export type MessageKeyOf<D extends AnyDictionary> = D extends AnyDictionary
  ? Extract<keyof D, string>
  : never;

const PLACEHOLDER_PATTERN = /\{([A-Za-z_][A-Za-z0-9_]*)\}/g;

/**
 * Identity helper that validates a catalog at compile time: every English key
 * must provide all 22 translated locales. `en` is not repeated in the table.
 */
export function dict<const D extends Dictionary>(messages: D): D {
  return messages;
}

/** Extract sorted unique placeholder names (`name` from `{name}`). */
export function placeholders(template: string): readonly string[] {
  const found = new Set<string>();
  for (const match of template.matchAll(PLACEHOLDER_PATTERN)) {
    const name = match[1];
    if (name) found.add(name);
  }
  return [...found].sort();
}

/** Replace `{name}` placeholders; unknown placeholders are left intact. */
export function interpolate(
  template: string,
  vars?: InterpolationVars,
): string {
  if (!vars) return template;
  return template.replace(PLACEHOLDER_PATTERN, (whole, name: string) => {
    if (Object.prototype.hasOwnProperty.call(vars, name)) {
      return String(vars[name]);
    }
    return whole;
  });
}

function resolveTranslation(
  dictionary: AnyDictionary,
  locale: LocaleCode,
  key: string,
): string {
  if (locale === DEFAULT_LOCALE) return key;
  if (!isTranslationLocale(locale)) return key;
  const entry = dictionary[key];
  const raw = entry?.[locale];
  if (typeof raw === "string" && raw.trim().length > 0) return raw;
  return key;
}

/** Pure translate: lookup in a dictionary with English fallback + interpolation. */
export function translate<D extends AnyDictionary>(
  dictionary: D,
  locale: LocaleCode,
  key: MessageKeyOf<D>,
  vars?: InterpolationVars,
): string {
  return interpolate(
    resolveTranslation(dictionary, locale, key as string),
    vars,
  );
}

/** Alias of `translate()` (dictionary first, then locale/key/vars). */
export function localize<D extends AnyDictionary>(
  dictionary: D,
  locale: LocaleCode,
  key: MessageKeyOf<D>,
  vars?: InterpolationVars,
): string {
  return translate(dictionary, locale, key, vars);
}

export interface Catalog<Key extends string> {
  /** Merged dictionary (English key -> 22 translations). */
  readonly dictionary: Dictionary<Key>;
  /** English keys in insertion order. */
  readonly keys: readonly Key[];
  /** Translate a key for a locale with `{placeholder}` interpolation. */
  readonly t: (
    locale: LocaleCode,
    key: Key,
    vars?: InterpolationVars,
  ) => string;
  /** Alias of `t` with the same (locale, key, vars) signature. */
  readonly localize: (
    locale: LocaleCode,
    key: Key,
    vars?: InterpolationVars,
  ) => string;
  readonly has: (key: string) => key is Key;
}

/**
 * Build a catalog from one or more dictionaries, e.g.
 * `createCatalog(COMMON_MESSAGES, APP_MESSAGES)`. Later dictionaries override
 * the same English key. The returned `t(locale, key, vars)` is typed to the
 * union of keys of all supplied dictionaries.
 */
export function createCatalog<const D extends AnyDictionary>(
  messages: D,
): Catalog<MessageKeyOf<D>>;
export function createCatalog<
  const DS extends readonly [AnyDictionary, ...AnyDictionary[]],
>(...dictionaries: DS): Catalog<MessageKeyOf<DS[number]>>;
export function createCatalog(
  ...dictionaries: AnyDictionary[]
): Catalog<string> {
  const merged: Record<string, TranslationMessages> = {};
  for (const dictionary of dictionaries) {
    for (const [key, translations] of Object.entries(dictionary)) {
      merged[key] = {
        ...merged[key],
        ...translations,
      } as TranslationMessages;
    }
  }
  const keys = Object.keys(merged);
  const t = (
    locale: LocaleCode,
    key: string,
    vars?: InterpolationVars,
  ): string => interpolate(resolveTranslation(merged, locale, key), vars);

  return {
    dictionary: merged,
    keys,
    t,
    localize: t,
    has: (key: string): key is string =>
      Object.prototype.hasOwnProperty.call(merged, key),
  };
}
