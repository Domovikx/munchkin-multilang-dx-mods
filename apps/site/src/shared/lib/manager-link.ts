import type { LocaleCode } from "@munchkin-multilang/ui/locales";

export const MANAGER_PROTOCOL = "munchkin-multilang";

export type ManagerDeepLinkAction = "install" | "uninstall";

/**
 * Custom-scheme link handled by the installed manager. English site locale
 * omits `lang` (the manager keeps its saved/first available language); other
 * site locales pass their locale code as the preferred translation language.
 */
export function managerDeepLink(
  action: ManagerDeepLinkAction,
  locale?: LocaleCode,
): string {
  if (action === "uninstall") return `${MANAGER_PROTOCOL}://uninstall`;
  const base = `${MANAGER_PROTOCOL}://install`;
  return locale && locale !== "en"
    ? `${base}?lang=${encodeURIComponent(locale)}`
    : base;
}
