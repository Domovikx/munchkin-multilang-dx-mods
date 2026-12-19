# Manager v2 (Tauri 2 + React 19 + StyleX)

Desktop manager for installing, updating, verifying and removing the Munchkin
Multilang runtime and per-language data. It installs only the whitelisted mod
files and never writes to `Munchkin_Data/`, `Munchkin.exe` or other game files.

## Architecture

- **Pure Rust core — `crates/mlx-manager` (no Tauri):**
  - game detection (`MUNCHKIN_DIR`, Steam `libraryfolders.vdf` + registry roots,
    `appmanifest_1722860.acf` buildid);
  - release manifest v1 (`schemaVersion`, `tag`, `gameBuildMin/Max`,
    `mainArchive{url,size,sha256}`, `manager{asset,version}`, `languages[]`,
    `notes`) parsing + schema validation;
  - safe downloads through trait `Downloader` (HTTP implementation: Windows
    WinHTTP/Schannel, keeping the portable exe small; non-Windows tests use
    reqwest + rustls): retry/resume, `download-progress` byte callbacks, size + SHA-256
    verification before extraction; manifest cache fallback;
  - safe 7z extraction (`sevenz-rust`): path validation (no `..`/absolute/drive
    paths, no symlinks/reparse points, duplicate entry check), top-level
    whitelist, extract into temp dir → rename;
  - install/update/verify/uninstall/purge with atomic file copies and plugin
    folder swap, `install-manifest.json` v1, stale-file cleanup on update,
    unlisted-file detection on verify;
  - payload cache in `%LOCALAPPDATA%\MunchkinMultilang\` (`payload-<tag>/`,
    `manifest-cache.json`, `downloads/<tag>/main.7z`; override with
    `MLX_CACHE_DIR` for tests);
  - typed errors with stable codes (`game_not_found`, `file_locked`,
    `network_error`, `manifest_invalid`, `incompatible_build`, `hash_mismatch`,
    `purge_refused`, …) that the UI maps to localized catalog keys;
  - `--selftest` full cycle on a temporary fake game folder.
- **Thin Tauri layer — `apps/manager/src-tauri`:** commands `detect_game`,
  `get_status`, `system_locale`, `check_update`, `get_manifest_info`,
  `install_mod`, `update_mod`, `verify_mod`, `uninstall_mod`, `launch_game`
  (`steam://rungameid/1722860`), `open_url`, `open_folder`, `select_folder`,
  `read_manifest_file`; events `download-progress` and `install-progress`.
  The same exe runs in CLI mode when started with flags: `--status`,
  `--install`, `--update`, `--verify`, `--uninstall`, `--manifest-info`,
  `--selftest` (see `mlx-manager --help`).
- **UI — `apps/manager/src` (React 19 + Vite 8 + StyleX + FSD):**
  - `app/`, `widgets/`, `features/`, `core/`, `platform/`, `shared/`;
  - shared tokens/flags/fonts and 23-locale i18n engine from
    `@munchkin-multilang/ui`; app catalog
    `src/shared/i18n/locales.ts` (key = English text, 22 translations);
  - `platform/tauri.ts` + `platform/mock.ts` (browser mock backend for UI
    development and Playwright scenarios);
  - pure reducer/flow in `core/state.ts` / `core/flow.ts`.

## Payload and safety

The release payload (`main.7z`, Nexus-clean) extracts to `BepInEx/`, `dotnet/`,
`winhttp.dll`, `doorstop_config.ini` plus license/notice files. Only the first
four are copied into the game folder:

```text
BepInEx/core/...                              # BepInEx 6 (IL2CPP) core
BepInEx/config/BepInEx.cfg                    # preset: console window off, disk log on (BUG-0013)
BepInEx/plugins/MunchkinMultilang/
  MunchkinMultilang.dll                       # required
  fonts/... flags/...
  languages/<code>.txt                        # only languages listed in manifest
  install-manifest.json                       # v1: files path/size/sha256, tag, language, installedAt
  version.txt                                 # release tag
dotnet/...                                    # self-contained CoreCLR
winhttp.dll                                   # Doorstop proxy
doorstop_config.ini
```

- The selected language is written to `General.Language` of
  `BepInEx/config/com.domovikx.munchkinmultilang.cfg` (the in-game dropdown stays
  available; when the plugin saves a new language, `get_status` reflects it).
- Offline payloads are supported with the payload folder input / `Select folder`
  or CLI `--payload <dir>` (a `manifest.json` next to/inside the payload is used
  automatically when present; `--manifest <file>` overrides it).
- `Check only (dry run)` / `--dry-run` plans the install/update/uninstall
  without touching the game folder.
- Foreign plugins in the payload are skipped; uninstall removes only our plugin
  folder by default. `Uninstall with BepInEx` (`--purge`) also removes `BepInEx/`,
  `dotnet/`, `winhttp.dll` and `doorstop_config.ini`, and is refused when other
  plugins or patchers exist.
- Locked files (game running) return `file_locked`; install/update are refused
  for an incompatible buildid unless forced (`Install anyway` / `--force`).
- Manifest fetch tries `releases/latest/download/manifest.json`, falls back to
  the GitHub API latest-release lookup, then to the cached manifest offline.

## Scripts

From the repository root:

```bash
cargo test -p mlx-manager
cargo clippy -p mlx-manager --all-targets -- -D warnings
cargo run -p mlx-manager -- --selftest

cd apps/manager/src-tauri && cargo test && cargo clippy --all-targets -- -D warnings

npm run build -w @munchkin-multilang/manager     # tsc -b --force && vite build
npx vitest run apps/manager                      # TS core/catalog/formatter tests
npx playwright test -c apps/manager/playwright.config.ts   # mock E2E + guards
npm --workspace @munchkin-multilang/manager run dev        # Vite dev (mock unless in Tauri)
npm run tauri -- --workspace @munchkin-multilang/manager -- build  # portable exe
```

Local checks used while developing:

```bash
cd apps/manager
npx tsc --noEmit && npx vite build
npm run e2e        # playwright test -c playwright.config.ts
```

Playwright artifacts (failure traces, visual review screenshots) go to
`tmp/e2e/manager/` (gitignored, never committed). The mock backend scenario is
selected by URL query: `?scenario=no-game|no-network|locked|build-mismatch|update|installed|verify-failed|corrupt-manifest|hash-fail|limited`,
plus `&systemLocale=de-DE` for locale auto-detection tests.

## UI states

- boot/detect → game card (path, buildid, compatibility range, mod/language/
  runtime status) → translation language grid (manifest/installed languages
  only, flags, coverage/lines) → install/update with progress, dry-run, offline
  payload → verify integrity (missing/modified/unlisted) → uninstall with
  confirmation + optional BepInEx purge;
- human-readable error banner with actions (`Retry`, `Use offline payload` /
  `Select folder`, `Open log`, `Install anyway`, `Dismiss`) and expandable
  details;
- 23-language switcher with native names + local SVG flags, `localStorage`
  persistence, Windows locale auto-detection (`system_locale`) and `en`
  fallback; `he` renders RTL;
- dark dungeon/parchment/teal theme from `@munchkin-multilang/ui` tokens,
  responsive 800–1400 px, ≥40 px tap targets, visible focus rings, keyboard
  menu navigation, modal focus trap and `prefers-reduced-motion`.

## Tauri config

`tauri.conf.json`: portable Windows exe (`bundle.active: false`, system WebView2
via `webviewInstallMode: skip`), window 1040×760, minimum 800×600, identifier
`com.domovikx.munchkinmultilang`. No admin elevation, no installer service.

## Known limitations

- No auto-update or code signing of the manager exe (manual download of a new
  executable, separate decision).
- Windows only; no macOS/Linux support.
- No file picker for the game folder in Tauri (detection uses `MUNCHKIN_DIR` /
  Steam libraries); the folder picker is used for the offline payload.
- `manifest.json`/artifacts are read from GitHub Releases; publishing is gated
  by the legal decision (`EULA-RISK.md`) and the release script.
- Antivirus may flag `winhttp.dll` (Doorstop/BepInEx) — false positive of the
  proxy loader.

## Legal footer

Unofficial fan work, not affiliated with or endorsed by Dire Wolf Digital or
Steve Jackson Games. Munchkin is a registered trademark of Steve Jackson Games.
Requires a purchased copy of the game. No game assets are distributed. Provided
"as is", without warranty; authors are not liable for damages, data loss or
account issues. Takedown: open an issue or email domovikx@gmail.com. Files are
free; donations are optional and never gate access.
