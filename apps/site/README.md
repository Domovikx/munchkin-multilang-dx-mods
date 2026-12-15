# Landing page (`@munchkin-multilang/site`)

Static landing page for Munchkin Multilang: release downloads, the 23-language
UI catalog, screenshots from the real game and the legal/fan-work FAQ.

- React 19 + Vite 8 + StyleX + TypeScript, FSD (`app > widgets > features > shared`).
- Shared design tokens, OFL fonts, 23 SVG flags and the i18n engine come from
  `@munchkin-multilang/ui`; no Google Fonts, no CDN, no game assets.
- Every number, language, version and release URL comes from
  `scripts/site_data.mts` → `src/shared/config/site.generated.ts`. Do not edit the
  generated file by hand.

## Run

```bash
# once after a fresh clone (the UI package exports its built dist):
npm run build -w @munchkin-multilang/ui

cd apps/site
npm run dev            # http://127.0.0.1:5173/ (dev base "/")
npm run build          # site_data --write + tsc --noEmit + vite build
npm run preview        # http://127.0.0.1:4173/munchkin-multilang-dx-mods/
```

`dev` and `build` regenerate the data first. A full production build uses the
GitHub Pages project base `/munchkin-multilang-dx-mods/`; dev uses `/` so local
links are short.

### Base URL

The base is read from `VITE_BASE` (or `BASE_URL`) and defaults to the project
path for `vite build`/`vite preview` and to `/` for the dev server. Components
never hardcode asset paths: flags/fonts are imported from `@munchkin-multilang/ui`
and public screenshots use `import.meta.env.BASE_URL` via `joinBaseUrl`.

```bash
VITE_BASE=/ npm run build          # custom domain at the root
VITE_BASE=/some-subpath/ npm run build
```

`index.html` uses `%BASE_URL%` for `og:image` and the favicon; the canonical URL
is the GitHub Pages project URL and changes together with the deploy target.

## Data pipeline

```bash
node ../../scripts/site_data.mts            # write generated data (default)
node ../../scripts/site_data.mts --check    # exit 1 when stale
node ../../scripts/site_data.mts --no-manifest
node ../../scripts/site_data.mts --manifest path/to/manifest.json
```

Inputs:

- `packages/core/src/languages.mts` — `LANGUAGE_REGISTRY` (23 entries, order kept);
- `po/template.pot` + `po/<lang>.po` — PO coverage;
- `dist/languages/<lang>.txt` — compiled release tables when present;
- `dist/release/<tag>/manifest.json` (or `dist/release/latest/manifest.json`,
  `SITE_MANIFEST`, or `--manifest`) — tag, version, archive/manager size/sha,
  manifest/checksum URLs;
- `EULA-RISK.md` — the Steam guide link is exposed only after an explicit
  `YYYY-MM-DD — GO — <who>` line. Until then `release` stays `null` when no
  manifest exists and the download section shows the honest "coming soon" state.

`SITE_STEAM_GUIDE_URL` supplies the guide URL; it is only rendered when the legal
gate is GO.

## Tests

```bash
cd apps/site
npm run test              # vitest: catalog completeness, generated data, formatting
npm run test:data         # node --test ../../scripts/site_data.test.mts
npm run test:e2e          # Playwright: architecture, structure, locales, site
npx tsc --noEmit
```

The Playwright config builds and serves `vite preview` with the GitHub Pages
base, then runs against `http://127.0.0.1:4173/munchkin-multilang-dx-mods/`.
Bundled Chromium is used when installed; if Playwright browsers are missing, run
`SITE_E2E_CHANNEL=chrome npm run test:e2e` (or set `SITE_E2E_URL` to an already
running preview/dev server).

Visual review screenshots are written to `tmp/e2e/site/`:

- `site-en-360.png`, `site-en-768.png`, `site-en-1440.png`;
- `site-he-360.png` (RTL), `site-zh-CN-768.png` (CJK).

They are intentionally untracked (`tmp/` is gitignored) and must be reviewed
before a release.

Visual review checklist (the Playwright spec fails on the measurable parts):

- no horizontal overflow or clipping at 360/768/1440;
- Hebrew RTL has no mirrored overflow and the language menu stays inside the viewport;
- CJK text uses Noto Serif CJK fallbacks (no tofu);
- focus rings are visible on keyboard navigation, `Escape` closes the switcher;
- reduced-motion preference removes smooth scrolling/animations;
- contrast pairs come from `packages/ui` tokens and are covered by its AA tests.

## Deploy (gated)

`.github/workflows/pages.yml` is manual (`workflow_dispatch`) and runs the legal
gate before building this app; publication is blocked until GO in
`EULA-RISK.md`. Locally, `npm run build` produces `apps/site/dist`, which can be
served by any static host with the same base.

## Root scripts expected

These root `package.json` scripts are owned by the orchestrator/owner (this app
does not edit the root manifest):

```json
"dev:site": "npm --workspace @munchkin-multilang/site run dev",
"build:site": "npm run build -w @munchkin-multilang/ui && npm --workspace @munchkin-multilang/site run build",
"preview:site": "npm --workspace @munchkin-multilang/site run preview",
"test:ui": "vitest run packages/ui apps/site",
"e2e:site": "npm --workspace @munchkin-multilang/site run test:e2e",
"site:data": "node scripts/site_data.mts --check"
```

The root `tsconfig.json` currently references core, manager and ui only;
`apps/site` is deliberately non-composite and is typechecked with
`tsc -p apps/site/tsconfig.json --noEmit` (or `npm run typecheck` inside the
app), so the orchestrator can add it to the root typecheck step without a
project-reference/emit conflict. The app tsconfig also includes `e2e/` and
`vite.config.ts`.
