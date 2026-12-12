# @munchkin-multilang/core

Shared TypeScript types and constants for the manager:

- `LanguageCode`, `LocaleCode`, `LanguageInfo`;
- `LANGUAGES` — 11 selectable + 4 table-only locales with 2026-12 coverage;
- `GameInfo`, `ModStatus`, `UpdateManifest`;
- helpers: `formatPercent`, `isSupportedGameBuild`, `languageByCode`, `selectableLanguages`.

The Rust core (`crates/mlx-l10n`) is the source of truth for table parsing/merge/QA; this package is
for UI/API contracts.
