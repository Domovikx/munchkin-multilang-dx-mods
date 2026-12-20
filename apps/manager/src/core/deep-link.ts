import { LANGUAGE_REGISTRY } from "@munchkin-multilang/core";
import type { DeepLinkRequest, ReleaseManifest } from "../shared/api/types";
import { availableLanguages } from "./flow";

export const DEEP_LINK_SCHEME = "munchkin-multilang";
export const MAX_DEEP_LINK_LENGTH = 512;

const SCHEME_PREFIX = /^munchkin-multilang:\/\//i;
const LANGUAGE_CODE = /^[A-Za-z]{2,3}(?:-[A-Za-z0-9]{2,4})?$/;

function hasUnsafeChars(value: string): boolean {
  for (const char of value) {
    const code = char.codePointAt(0) ?? 0;
    if (code <= 0x20 || code === 0x7f || /\s/.test(char)) return true;
  }
  return false;
}

/**
 * Normalize a language code and map it to its canonical registry code
 * (case-insensitive). English and unknown codes return null.
 */
export function normalizeLanguageCode(
  value: string | null | undefined,
): string | null {
  if (!value) return null;
  const trimmed = value.trim();
  if (!LANGUAGE_CODE.test(trimmed)) return null;
  const lower = trimmed.toLowerCase();
  const entry = LANGUAGE_REGISTRY.find(
    (item) => item.code !== "en" && item.code.toLowerCase() === lower,
  );
  return entry ? entry.code : null;
}

/**
 * Parse a `munchkin-multilang://` deep link into a whitelisted action.
 * Anything invalid, foreign or unexpected returns null — callers ignore it.
 */
export function parseDeepLink(raw: string): DeepLinkRequest | null {
  if (typeof raw !== "string") return null;
  if (raw.length === 0 || raw.length > MAX_DEEP_LINK_LENGTH) return null;
  if (hasUnsafeChars(raw)) return null;
  if (!SCHEME_PREFIX.test(raw)) return null;

  let url: URL;
  try {
    url = new URL(raw);
  } catch {
    return null;
  }
  if (url.protocol.toLowerCase() !== `${DEEP_LINK_SCHEME}:`) return null;
  if (url.username || url.password || url.port || url.hash) return null;

  let actionRaw: string;
  if (url.host) {
    const extraSegments = url.pathname.split("/").filter(Boolean);
    if (extraSegments.length > 0) return null;
    actionRaw = url.host;
  } else {
    const segments = url.pathname.split("/").filter(Boolean);
    if (segments.length !== 1) return null;
    actionRaw = segments[0] ?? "";
  }

  const action = actionRaw.toLowerCase();
  if (action === "uninstall") {
    return { action: "uninstall" };
  }
  if (action === "install") {
    return {
      action: "install",
      lang: normalizeLanguageCode(url.searchParams.get("lang")),
    };
  }
  return null;
}

/**
 * Pick the translation language for an install deep link: prefer the requested
 * language when it is part of the release manifest (or any non-English
 * registry code when no manifest is available), otherwise keep the current
 * selection / manifest fallback.
 */
export function resolveDeepLinkLanguage(
  request: DeepLinkRequest | null,
  manifest: ReleaseManifest | null | undefined,
  current: string | null | undefined,
): string | null {
  const requested = request?.action === "install" ? request.lang : null;
  if (request?.action === "install" && !requested && current === "auto") {
    return "auto";
  }
  const languages = availableLanguages(manifest);
  if (manifest) {
    if (requested && languages.some((entry) => entry.code === requested)) {
      return requested;
    }
    if (current && languages.some((entry) => entry.code === current)) {
      return current;
    }
    return languages[0]?.code ?? current ?? null;
  }
  if (requested && normalizeLanguageCode(requested) === requested) {
    return requested;
  }
  if (current) return current;
  return LANGUAGE_REGISTRY.find((entry) => entry.code !== "en")?.code ?? null;
}
