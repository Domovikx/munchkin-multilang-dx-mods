/**
 * Shape of the generated landing data. The generator is
 * `scripts/site_data.mts`; never edit `site.generated.ts` by hand.
 */
import type { LocaleCode } from "@munchkin-multilang/ui/locales";

export interface SiteScreenshot {
  readonly id: string;
  readonly file: string;
  readonly width: number;
  readonly height: number;
}

export interface PoStats {
  readonly translated: number;
  readonly total: number;
}

export interface TableStats {
  readonly lines: number;
  readonly translated: number;
  readonly sha256: string | null;
}

export type SiteStage =
  "base" | "official" | "released" | "in-progress" | "planned" | "candidate";

export interface SiteLanguage {
  readonly code: LocaleCode;
  readonly nativeLabel: string;
  readonly label: string;
  readonly flag: string;
  readonly script: string;
  readonly stage: SiteStage;
  readonly priority: number;
  readonly steamShare: number | null;
  readonly gameTable: boolean;
  readonly localeAsset: boolean;
  readonly needsLocale: boolean;
  readonly needsFont: boolean;
  readonly fan: boolean;
  /** Non-empty `msgstr` entries vs. the POT entry count. */
  readonly po: PoStats;
  /** 0..1; `en` is the base language and is always 1. */
  readonly coverage: number;
  /** Compiled release table (`dist/languages/<code>.txt`) or manifest stats. */
  readonly table: TableStats | null;
}

export interface SiteReleaseLanguage {
  readonly code: string;
  readonly lines: number;
  readonly translated: number;
  readonly sha256: string | null;
}

export interface SiteRelease {
  readonly tag: string;
  readonly version: string;
  /** ISO timestamp derived from the tag (`vYYYY.MM.DD-HHMM`, UTC). */
  readonly date: string;
  readonly pageUrl: string;
  readonly notes: string;
  readonly manager: {
    readonly asset: string;
    readonly version: string;
    readonly url: string;
    readonly size: number | null;
  };
  readonly archive: {
    readonly name: string;
    readonly url: string;
    readonly size: number;
    readonly sha256: string;
  };
  readonly manifestUrl: string;
  readonly checksumsUrl: string;
  readonly languages: readonly SiteReleaseLanguage[];
  readonly gameBuildMin: string;
  readonly gameBuildMax: string;
}

export interface SiteData {
  readonly repo: {
    readonly owner: string;
    readonly name: string;
    readonly url: string;
    readonly defaultBranch: string;
  };
  readonly links: {
    readonly github: string;
    readonly releases: string;
    readonly issues: string;
    readonly steam: string;
    readonly notice: string;
    readonly license: string;
    readonly licenseContent: string;
    readonly thirdParty: string;
    readonly boosty: string;
    readonly kofi: string;
    readonly steamGuide: string | null;
  };
  readonly contactEmail: string;
  /** True only for an explicit `YYYY-MM-DD — GO — <who>` line in EULA-RISK.md. */
  readonly legalGo: boolean;
  readonly release: SiteRelease | null;
  readonly languages: readonly SiteLanguage[];
  readonly screenshots: readonly SiteScreenshot[];
}
