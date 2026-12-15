import {
  COMMON_MESSAGES,
  createCatalog,
  type InterpolationVars,
} from "@munchkin-multilang/ui/i18n";
import type { LocaleCode } from "@munchkin-multilang/ui/locales";
import type { ApiError } from "../api/types";
import { MANAGER_MESSAGES } from "./locales";

export const catalog = createCatalog(COMMON_MESSAGES, MANAGER_MESSAGES);

export type MessageKey =
  keyof typeof COMMON_MESSAGES | keyof typeof MANAGER_MESSAGES;

const translate = catalog.t as (
  locale: LocaleCode,
  key: MessageKey,
  vars?: InterpolationVars,
) => string;

export function t(
  locale: LocaleCode,
  key: MessageKey,
  vars?: InterpolationVars,
): string {
  return translate(locale, key, vars);
}

/** Human-readable catalog key for each stable backend error code. */
export const ERROR_MESSAGE_KEYS: Readonly<Record<string, MessageKey>> = {
  game_not_found:
    "The game was not found. Install it in Steam or select the game folder manually.",
  not_a_game_dir:
    "This folder does not look like Munchkin Digital (Munchkin.exe and Munchkin_Data are required).",
  file_locked: "A game file is locked. Close Munchkin Digital and try again.",
  network_error:
    "Could not connect to GitHub. Check your internet connection or use an offline payload.",
  manifest_invalid: "The release manifest is invalid or corrupted.",
  manifest_fetch_failed:
    "Could not load the release manifest. Try again or use an offline payload.",
  incompatible_build: "This mod release is not tested with your game build.",
  size_mismatch:
    "The downloaded file size does not match the manifest. Please try again.",
  hash_mismatch:
    "The downloaded archive failed the SHA-256 integrity check. Please try again.",
  download_failed: "Download failed. Check your connection and retry.",
  archive_invalid: "The release archive is damaged or cannot be extracted.",
  unsafe_path: "The archive contains an unsafe path and was rejected.",
  not_whitelisted:
    "The archive tries to install files outside the allowed folders and was rejected.",
  payload_invalid: "The payload folder is invalid or incomplete.",
  missing_plugin_dll: "The payload does not contain MunchkinMultilang.dll.",
  missing_language: "The selected language is not available in this release.",
  invalid_language: "Invalid language code.",
  purge_refused:
    "BepInEx was not removed because other plugins or patchers are installed: {items}",
  not_installed: "The mod is not installed.",
  io_error: "File operation failed: {path}",
  install_manifest_invalid: "The installed file list is invalid or corrupted.",
  invalid_argument: "Invalid request.",
  unsupported: "This operation is not supported.",
  no_update: "The mod is already up to date.",
  cache_missing: "No cached manifest is available offline.",
};

export interface ErrorKeyInfo {
  readonly key: MessageKey;
  readonly vars: InterpolationVars;
  readonly known: boolean;
}

/** Pick the localized catalog key and placeholder values for a backend error. */
export function errorKeyVars(error: ApiError): ErrorKeyInfo {
  const key = ERROR_MESSAGE_KEYS[error.code];
  const details = error.details ?? [];
  if (!key) {
    return { key: "Error", vars: {}, known: false };
  }
  if (error.code === "purge_refused") {
    return {
      key,
      vars: { items: details.join(", ") || error.message },
      known: true,
    };
  }
  if (error.code === "io_error") {
    return {
      key,
      vars: { path: error.path ?? details[0] ?? error.message },
      known: true,
    };
  }
  return { key, vars: {}, known: true };
}

export function localizeError(locale: LocaleCode, error: ApiError): string {
  const info = errorKeyVars(error);
  const text = t(locale, info.key, info.vars);
  return info.known ? text : `${text}: ${error.message}`;
}
