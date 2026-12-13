# Manager (Tauri 2 + React + TS)

Desktop manager for installing/updating the Munchkin Multilang runtime and per-language data.
The manager is deliberately thin: it never downloads anything and never modifies game files under
`Munchkin_Data/`.

## Scripts

```bash
npm run dev          # Vite dev server (browser preview)
npm run build        # tsc + Vite production build
npm run tauri -- dev    # Tauri dev window
npm run tauri -- build  # Tauri bundle (Windows)
```

From the repository root:

```bash
npm run typecheck
npm test
npm run build
cd apps/manager/src-tauri && cargo test && cargo check
```

## What works now

- `detect_game` — finds the game from `MUNCHKIN_DIR` or Steam:
  - checks `ProgramFiles`/`ProgramFiles(x86)` (plus conventional paths) for a Steam root;
  - parses `steamapps/libraryfolders.vdf` (modern `"path"` and legacy numeric entries), so games in
    extra libraries on other drives are found;
  - reads `buildid` from `steamapps/appmanifest_1722860.acf`.
- `get_status` — per-language status from `BepInEx/plugins/MunchkinMultilang/`:
  - plugin installed, optional `version.txt`, installed `languages/*.txt`, translated line count for
    the selected language, total lines (3071), and a "runtime loaded" hint from `BepInEx/LogOutput.log`.
- `install_mod(payloadDir, language, dryRun)` — installs from a local payload folder.
- `uninstall_mod(purgeBepInEx)` — removes only our plugin folder by default.

All 15 locales from `@munchkin-multilang/core` are selectable in the UI; nothing is hard-coded to
`ru`. Whether a locale appears in the game's own menu still depends on its `Locale` asset
(`selectable` in the shared catalogue).

## Payload layout

The payload is a local folder that mirrors the game installation:

```text
payload/
  BepInEx/
    core/...                              # BepInEx 6 (IL2CPP) core files
    plugins/
      MunchkinMultilang/
        MunchkinMultilang.dll             # required
        languages/<code>.txt              # optional: language inside the plugin
  dotnet/                                 # self-contained CoreCLR used by BepInEx 6
  winhttp.dll                             # Doorstop proxy
  doorstop_config.ini
  languages/
    <code>.txt                            # selected language, e.g. ru.txt / de.txt / ja.txt
```

The installer copies only `BepInEx/`, `dotnet/`, `winhttp.dll` and `doorstop_config.ini` into the game folder.
Any other payload entry (including `Munchkin_Data/`, `Munchkin.exe`, README files) is listed as
skipped and never copied. The selected language is copied to
`BepInEx/plugins/MunchkinMultilang/languages/<code>.txt`; other language files in `payload/languages/`
are ignored, so install one language at a time.

`MunchkinMultilang.dll` is required; a payload without it is rejected before anything is written.
`BepInEx/core` is recommended — if missing, the run warns that only the plugin is installed and
BepInEx must already be present.

## Using the UI

1. Close the game: `winhttp.dll` and `MunchkinMultilang.dll` are locked while it runs.
2. Start the app; it detects the game automatically. If detection fails, set `MUNCHKIN_DIR` to the
   game folder (the folder with `Munchkin.exe` and `Munchkin_Data/`) and press "Найти игру".
3. Pick a language in the grid (all 15 locales, coverage from the shared audit).
4. Paste the payload folder path into the field.
5. Optional: enable "только проверить (dry-run)" and press the button to see the plan without
   touching the disk.
6. Press "Установить из папки". The log shows copied files, warnings and skipped entries.
7. To remove: "Удалить мод" removes `BepInEx/plugins/MunchkinMultilang`. Enable the purge checkbox
   to also remove `BepInEx/`, `dotnet/`, `winhttp.dll` and `doorstop_config.ini` — refused if another plugin or
   patcher is present in `BepInEx/`.

`buildid` different from the tested `22202510` shows a compatibility warning but does not block
installation.

## Fonts

The manager does not ship, copy or patch fonts. The game's font must cover the chosen script; the
status card shows a per-locale hint:

- **RU / UK** — Cyrillic; needs a TMP fallback with Cyrillic glyphs (otherwise "tofu" boxes).
- **PL / CS / TR** — Latin diacritics (`ą`, `č`, `ğ`, …) must exist in the font.
- **JA / ZH-CN / ZH-TW / KO** — CJK; needs a Japanese/Chinese/Korean TMP fallback.
- **EN / DE / FR / ES / IT / PT-PT** — base Latin coverage of the game.

Font fallback is a runtime (`MunchkinMultilang.dll`) concern, not a manager feature.

## Safety and failure behaviour

- Never writes to `Munchkin_Data/`, `Munchkin.exe`, `GameAssembly.dll` or bundles.
- Whitelist-only copy; relative paths from the payload are validated (no `..`, no absolute paths,
  symlinks are skipped).
- Files are copied through a temporary neighbour and renamed; the plugin folder is staged and swapped
  atomically, with the old folder restored if the swap fails.
- Installation refuses a folder that does not look like the game (needs `Munchkin.exe` +
  `Munchkin_Data/`).
- Foreign plugin folders inside `payload/BepInEx/plugins/` are skipped, never copied over an
  existing mod.
- Deleting BepInEx is refused when other plugins or patchers are installed.
- Steam "Verify integrity" may remove `winhttp.dll`; reinstall the payload. The manager cannot
  restore it automatically yet.

## Known limitations (not implemented)

- No download, release manifest, sha256 check, signature or auto-update (Phase 2).
- No file-picker dialog: the payload path is a text field (keeps dependencies minimal).
- No backup of replaced files; only the atomic rename/rollback for the plugin folder.
- No Steam registry lookup (libraryfolders + environment variables only).
- No game version detection (`version` is shown as "—").
- No macOS/Linux support; Windows only.
- No admin elevation. If the game folder is protected (for example under `Program Files`), the OS
  may reject writes; the log shows the error and the user must fix permissions.
- Antivirus may quarantine `winhttp.dll` (Doorstop/BepInEx): this is a false positive of the proxy
  loader; verify the file source before allowing it.
- The real plugin/runtime is developed separately; status works against any payload that follows the
  layout above.

## Release TODOs

- Replace `app.security.csp: null` with a strict CSP before a public release.
- Add the real release manifest/update flow and test on a clean Windows 10/11 machine.
- Keep the `icons/` set generated by `tauri icon` (multi-size `.ico` included).
