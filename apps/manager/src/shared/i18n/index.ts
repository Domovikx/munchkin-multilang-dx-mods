export {
  catalog,
  t,
  localizeError,
  errorKeyVars,
  ERROR_MESSAGE_KEYS,
} from "./catalog";
export type { MessageKey, ErrorKeyInfo } from "./catalog";
export { MANAGER_MESSAGES } from "./locales";
export type { ManagerKey } from "./locales";
export { I18nProvider, useI18n } from "./I18nProvider";
export {
  readStoredLocale,
  storeLocale,
  resolveUiLocale,
  LOCALE_STORAGE_KEY,
} from "./locale-utils";
export type { I18nValue } from "./I18nProvider";
