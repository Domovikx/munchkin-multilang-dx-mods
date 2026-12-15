import {
  createContext,
  useContext,
  useLayoutEffect,
  useMemo,
  type ReactNode,
} from "react";
import type { InterpolationVars } from "@munchkin-multilang/ui/i18n";
import { textDirection, type LocaleCode } from "@munchkin-multilang/ui/locales";
import { t as translate, type MessageKey } from "./catalog";
import { storeLocale } from "./locale-utils";

export {
  LOCALE_STORAGE_KEY,
  readStoredLocale,
  storeLocale,
  resolveUiLocale,
} from "./locale-utils";

export interface I18nValue {
  readonly locale: LocaleCode;
  readonly setLocale: (locale: LocaleCode) => void;
  readonly dir: "ltr" | "rtl";
  readonly t: (key: MessageKey, vars?: InterpolationVars) => string;
}

const I18nContext = createContext<I18nValue | null>(null);

interface ProviderProps {
  readonly locale: LocaleCode;
  readonly onLocaleChange: (locale: LocaleCode) => void;
  readonly children: ReactNode;
}

export function I18nProvider({
  locale,
  onLocaleChange,
  children,
}: ProviderProps) {
  useLayoutEffect(() => {
    if (typeof document !== "undefined") {
      document.documentElement.lang = locale;
      document.documentElement.dir = textDirection(locale);
    }
  }, [locale]);

  const value = useMemo<I18nValue>(
    () => ({
      locale,
      setLocale: (next) => {
        storeLocale(next);
        onLocaleChange(next);
      },
      dir: textDirection(locale),
      t: (key, vars) => translate(locale, key, vars),
    }),
    [locale, onLocaleChange],
  );

  return <I18nContext.Provider value={value}>{children}</I18nContext.Provider>;
}

export function useI18n(): I18nValue {
  const value = useContext(I18nContext);
  if (!value) throw new Error("useI18n must be used inside I18nProvider");
  return value;
}
