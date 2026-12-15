import i18next, { type i18n as I18nInstance } from "i18next";
import { initReactI18next, useTranslation } from "react-i18next";
import {
  COMMON_MESSAGES,
  createCatalog,
  type InterpolationVars,
  type MessageKeyOf,
} from "@munchkin-multilang/ui/i18n";
import {
  LOCALE_CODES,
  textDirection,
  type LocaleCode,
} from "@munchkin-multilang/ui/locales";
import { SITE_MESSAGES } from "./locales";
import {
  applyDocumentLocale,
  normalizeLocale,
  persistLocale,
  readInitialLocale,
} from "./locale";

export const siteCatalog = createCatalog(COMMON_MESSAGES, SITE_MESSAGES);
export type SiteCatalogKey = MessageKeyOf<typeof siteCatalog.dictionary>;

function buildResources(): Record<
  string,
  { translation: Record<string, string> }
> {
  const resources: Record<string, { translation: Record<string, string> }> = {};
  for (const code of LOCALE_CODES) {
    const translation: Record<string, string> = {};
    for (const key of siteCatalog.keys) {
      translation[key] = siteCatalog.t(code, key);
    }
    resources[code] = { translation };
  }
  return resources;
}

function createI18n(): I18nInstance {
  const instance = i18next.createInstance();
  void instance.use(initReactI18next).init({
    resources: buildResources(),
    lng: readInitialLocale(),
    fallbackLng: "en",
    supportedLngs: [...LOCALE_CODES],
    nonExplicitSupportedLngs: false,
    load: "currentOnly",
    initImmediate: false,
    keySeparator: false,
    nsSeparator: false,
    // The shared catalog uses single-brace placeholders ({percent}, {size}),
    // while i18next defaults to {{double}} braces.
    interpolation: { escapeValue: false, prefix: "{", suffix: "}" },
    returnNull: false,
    parseMissingKeyHandler: (key) => key,
  });
  instance.on("languageChanged", (language) => {
    applyDocumentLocale(normalizeLocale(language));
  });
  return instance;
}

export const i18n = createI18n();

/** Called once from the app entry before React renders. */
export function setupI18n(): void {
  const locale = normalizeLocale(i18n.resolvedLanguage ?? i18n.language);
  applyDocumentLocale(locale);
}

export async function setSiteLocale(code: LocaleCode): Promise<void> {
  persistLocale(code);
  applyDocumentLocale(code);
  await i18n.changeLanguage(code);
}

export interface SiteI18n {
  readonly locale: LocaleCode;
  readonly dir: "ltr" | "rtl";
  readonly t: (key: SiteCatalogKey, vars?: InterpolationVars) => string;
  readonly setLocale: (code: LocaleCode) => Promise<void>;
}

/** Typed wrapper around react-i18next for the site catalog. */
export function useSiteI18n(): SiteI18n {
  const { t, i18n: instance } = useTranslation();
  const locale = normalizeLocale(
    instance.resolvedLanguage ?? instance.language,
  );
  const rawT = t as unknown as (
    key: string,
    options?: Record<string, string | number>,
  ) => string;
  const translate = (key: SiteCatalogKey, vars?: InterpolationVars): string => {
    const options: Record<string, string | number> = vars ? { ...vars } : {};
    return String(rawT(key, options));
  };
  return {
    locale,
    dir: textDirection(locale),
    t: translate,
    setLocale: setSiteLocale,
  };
}

export type { LocaleCode };
