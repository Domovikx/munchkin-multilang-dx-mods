# @munchkin-multilang/ui

Shared UI foundation for the manager and the landing page:

- **23 UI locales** from `LANGUAGE_REGISTRY` (`packages/core/src/languages.mts`), in registry order (16 game locales + 7 candidates, including `he`).
- **StyleX design tokens** — one dark "dungeon / parchment / teal / orange" theme matching the game's settings panel, with WCAG AA contrast guards.
- **Typed 23-locale i18n engine** — `en` text is the key, the other 22 locales are required by `tsc`; interpolation `{name}`; English-only fallback.
- **Local assets** — 23 SVG flags and OFL fonts (Alegreya, Yeseva One, PT Sans, Noto Serif CJK JP/KR/SC/TC, Noto Serif Hebrew) with licenses. No CDN requests, no game fonts/assets.
- **No React/Tauri runtime dependency** — apps add their own components and StyleX styles.

## Usage

### 1. Fonts and StyleX tokens

Import local `@font-face` rules once in the app entry (no Google Fonts/CDN):

```ts
import "@munchkin-multilang/ui/fonts.css";
```

Create styles in `*.styles.ts` next to the component using StyleX variables:

```ts
// Button.styles.ts
import * as stylex from "@stylexjs/stylex";
import {
  colors,
  fonts,
  fontSizes,
  fontWeights,
  radii,
  sizes,
  spacing,
  motion,
  focusRing,
  reducedMotion,
} from "@munchkin-multilang/ui/tokens.stylex";

export const styles = stylex.create({
  button: {
    minHeight: sizes.tapTarget, // 40px minimum clickable target
    paddingInline: spacing.lg,
    borderRadius: radii.md,
    borderWidth: sizes.borderWidth,
    borderStyle: "solid",
    borderColor: colors.borderStrong,
    backgroundColor: colors.accent,
    color: colors.textOnAccent,
    fontFamily: fonts.ui,
    fontSize: fontSizes.md,
    fontWeight: fontWeights.semibold,
    cursor: "pointer",
    transitionDuration: motion.durationFast,
    transitionTimingFunction: motion.easing,
    ":hover": { backgroundColor: colors.accentHover },
  },
});
```

Apply with `stylex.props(styles.button, focusRing.ring, reducedMotion.safe)`.

`@munchkin-multilang/ui/tokens.stylex` exports StyleX variables:

- `colors` — `bg`, `bgElevated`, `bgRaised`, `bgSunken`, `panel`, `panelRaised`, `text`, `textMuted`, `textSubtle`, `textOnAccent`, `textOnLight`, `accent`, `accentHover`, `accentPressed`, `accentText`, `link`, `teal`, `tealSurface`, `danger`, `dangerSurface`, `success`, `focusRing`, `border`, `borderStrong`, `selection`, `overlay`.
- `fonts` — `body`, `title`, `ui`, `bodyJa`, `bodyZhCn`, `bodyZhTw`, `bodyKo`, `bodyHe`, `mono`.
- `fontSizes` (`xs`…`hero`), `fontWeights`, `lineHeights`, `radii`, `spacing`, `sizes` (`tapTarget: 40px`, focus ring widths, icon/flag sizes, content widths), `motion`, `shadows`.
- `focusRing` (`stylex.create` style with `:focus-visible`) and `reducedMotion` (`@media (prefers-reduced-motion: reduce)`).

`@munchkin-multilang/ui/tokens` exports the same values as plain TypeScript constants (`palette`, `colors`, `fontFamilies`, `fontSizes`, `fontWeights`, `lineHeights`, `radii`, `spacing`, `sizes`, `motion`, `shadows`) plus `fontFamilyForLocale(locale, role?)`. Raw values in `src/tokens.ts` and StyleX variables in `src/tokens.stylex.ts` are checked for drift by `tokens.test.ts`. Contrast pairs (AA 4.5:1 text, 3:1 focus/borders) are verified in the same test.

### 2. Locales and flags

```ts
import {
  LOCALE_CODES,
  TRANSLATION_LOCALES,
  DEFAULT_LOCALE,
  UI_LOCALES,
  localeEntry,
  localeScript,
  isLocaleCode,
  isTranslationLocale,
  isRtl,
  textDirection,
  matchLocaleTag,
  resolveLocale,
  detectLocale,
} from "@munchkin-multilang/ui/locales";

import {
  flagAssetUrl,
  flagUrl,
  flagFileName,
  FLAG_ASSET_URLS,
  FONT_FILES,
  FONT_ASSET_URLS,
  fontAssetUrl,
  joinBaseUrl,
} from "@munchkin-multilang/ui/assets";
```

- `LOCALE_CODES` — 23 codes in `LANGUAGE_REGISTRY` order. Never keep a second language list in an app.
- `matchLocaleTag("pt-PT")` / `resolveLocale(["de-AT", "en-US"])` / `detectLocale()` — OS/browser tag matching with `en` fallback.
- `isRtl("he")` / `textDirection("he")` — `he` is the only RTL locale.
- **Flags:** prefer `flagAssetUrl(locale)`; it resolves the local `assets/flags/<code>.svg` via `new URL(..., import.meta.url)` so Vite bundles the SVG and applies `base` (GitHub Pages path) automatically:

```ts
<img src={flagAssetUrl(locale)} alt="" width={24} height={24} />
```

If flags are copied to `public/flags/`, use `flagUrl(locale, import.meta.env.BASE_URL)` → `${BASE_URL}/flags/<code>.svg`. `flagUrl` defaults to `import.meta.env.BASE_URL` (or `/` outside Vite). Emoji flags are not used.

### 3. i18n

The engine is in `@munchkin-multilang/ui/i18n` (also re-exported from the package root):

```ts
import {
  COMMON_MESSAGES,
  COMMON_CATALOG,
  tCommon,
  dict,
  createCatalog,
  localize,
  translate,
  interpolate,
  placeholders,
  type Messages,
  type Dictionary,
  type TranslationMessages,
  type InterpolationVars,
  type Catalog,
} from "@munchkin-multilang/ui/i18n";
```

- **Dictionary shape:** `key` = English source text (`en` is never duplicated), value = translations for the 22 non-English locales (`TranslationLocale = Exclude<LocaleCode, "en">`).
- **`dict(table)`** is an identity helper that enforces compile-time completeness: every key must provide all 22 locales. Missing a locale/key is a `tsc` error.
- **`COMMON_MESSAGES`** — 22 shared strings (`Language`, `Close`, `Back`, `Retry`, `Loading…`, `Error`, `Copy`, `Open folder`, `Select folder`, `Cancel`, `Confirm`, `Download`, `Open log`, `Support`, `Official`, `Partial`, `Planned`, `Coming soon`, `Version {version}`, `Progress: {done} of {total}`, …).
- **`createCatalog(...dicts)`** merges dictionaries (later overrides the same key) and returns:
  - `t(locale, key, vars?)` / `localize(locale, key, vars?)` — translate with `{placeholder}` interpolation;
  - `keys`, `dictionary`, `has(key)`.
- **`localize(dictionary, locale, key, vars?)`** / **`translate(...)`** — standalone pure functions with the same fallback/interpolation rules.
- **Fallback:** only to the English key (`en`, or missing/empty translation in another locale); an absent translation never falls back to a third language.
- **Placeholders:** `{name}`, `{count}`; translations must contain exactly the same placeholder set as the English key (guarded by tests).

`t(locale, key, vars)` is typed to the keys of merged dictionaries:

```ts
// apps/manager/src/shared/i18n/locales.ts
import {
  dict,
  createCatalog,
  COMMON_MESSAGES,
} from "@munchkin-multilang/ui/i18n";
import { locale } from "./locale"; // your reactive store / hook

export const MANAGER_MESSAGES = dict({
  "Install mod": {
    ru: "Установить мод",
    be: "Устанавіць мод",
    pl: "Zainstaluj mod",
    it: "Installa mod",
    cs: "Nainstalovat mod",
    ja: "MODをインストール",
    "zh-CN": "安装模组",
    de: "Mod installieren",
    fr: "Installer le mod",
    es: "Instalar mod",
    tr: "Modu kur",
    ko: "모드 설치",
    pt: "Instalar mod",
    uk: "Встановити мод",
    "zh-TW": "安裝模組",
    "pt-BR": "Instalar mod",
    nl: "Mod installeren",
    sv: "Installera mod",
    da: "Installer mod",
    fi: "Asenna modi",
    he: "התקנת מוד",
    ca: "Instal·la el mod",
  },
  // ... every app string, all 22 languages
});

export const catalog = createCatalog(COMMON_MESSAGES, MANAGER_MESSAGES);
export const t = catalog.t; // t("ru", "Install mod") -> "Установить мод"
```

#### Adding a string

1. Add one entry to an app's `dict({...})` (or to `COMMON_MESSAGES` if both apps need it).
2. Key is the English text; provide all 22 locale keys (`npm run typecheck` fails if one is missing).
3. Keep `{placeholders}` identical to the English key.
4. Run `npx vitest run packages/ui` — completeness, English-duplicate and placeholder guards run on `COMMON_MESSAGES`. App catalogs should have equivalent guards in the app.

`en` is not listed in a catalog: `t("en", key)` returns the key itself. Other locales fall back to the same key if a translation is empty/missing at runtime.

## Assets

- `packages/ui/assets/flags/*.svg` — 23 circle-flags copied from repo `assets/flags` (MIT, `flags/LICENSE.md`); one SVG per registry code.
- `packages/ui/assets/fonts/` — local OFL TTFs: `Alegreya.ttf`, `YesevaOne-Regular.ttf`, `PTSans-Regular.ttf`, `NotoSerifHebrew.ttf`, `NotoSerifJP.ttf`, `NotoSerifKR.ttf`, `NotoSerifSC.ttf`, `NotoSerifTC.ttf`.
- `OFL-*.txt` licenses sit next to the fonts. CJK fonts are per-script subsets (Noto Serif, wght 600) covering the game tables plus all common UI strings; Hebrew is a Noto Serif Hebrew subset.
- The package intentionally contains **no game fonts/assets** (no Caslon Antique, Quasimodo, Liberation, textures/screenshots) and no external URLs.

## Verify

From the repository root:

```bash
npx tsc -b packages/ui --force   # package typecheck/build -> packages/ui/dist
npx vitest run packages/ui       # 4 test files: locales, i18n, tokens/contrast, assets/fonts
npm run typecheck                # whole repo
```

Build the package before apps consume `@munchkin-multilang/ui/*` subpath exports (the package exports `dist/*.js` + `dist/*.d.ts`, like `@munchkin-multilang/core`).

## Package entry points

| Import                                 | Contents                                                                                                                               |
| -------------------------------------- | -------------------------------------------------------------------------------------------------------------------------------------- |
| `@munchkin-multilang/ui`               | Barrel: locales + i18n + plain tokens + assets helpers                                                                                 |
| `@munchkin-multilang/ui/i18n`          | `dict`, `createCatalog`, `localize`, `translate`, `interpolate`, `placeholders`, `COMMON_MESSAGES`, `COMMON_CATALOG`, `tCommon`, types |
| `@munchkin-multilang/ui/locales`       | `LOCALE_CODES`, `TRANSLATION_LOCALES`, `UI_LOCALES`, `DEFAULT_LOCALE`, tag matching, RTL/script helpers                                |
| `@munchkin-multilang/ui/tokens`        | Plain tokens and `fontFamilyForLocale`                                                                                                 |
| `@munchkin-multilang/ui/tokens.stylex` | StyleX variables (`colors`, `fonts`, `spacing`, …), `focusRing`, `reducedMotion`                                                       |
| `@munchkin-multilang/ui/assets`        | `flagAssetUrl`, `flagUrl`, `flagFileName`, `FLAG_ASSET_URLS`, `FONT_FILES`, `FONT_ASSET_URLS`, `fontAssetUrl`, `joinBaseUrl`           |
| `@munchkin-multilang/ui/fonts.css`     | Local `@font-face` declarations                                                                                                        |
| `@munchkin-multilang/ui/assets/*`      | Raw asset files (flags, fonts, licenses)                                                                                               |
