import { SITE_DATA as GENERATED } from "./site.generated";
import type { SiteData } from "./site.types";

declare global {
  interface Window {
    /** E2E hook: lets tests render the release state from a manifest fixture. */
    __SITE_DATA_OVERRIDE__?: SiteData;
  }
}

function isSiteData(value: unknown): value is SiteData {
  return (
    typeof value === "object" &&
    value !== null &&
    "languages" in value &&
    "links" in value &&
    "release" in value
  );
}

/**
 * Generated landing data. E2E can override it before boot with
 * `window.__SITE_DATA_OVERRIDE__` to exercise the release/manifest state.
 */
export const SITE_DATA: SiteData =
  typeof window !== "undefined" && isSiteData(window.__SITE_DATA_OVERRIDE__)
    ? window.__SITE_DATA_OVERRIDE__
    : GENERATED;

export type { SiteData };
