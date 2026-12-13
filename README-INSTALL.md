# Install / Установка (MVP)

> **Status:** the manager installer is implemented (dry-run + atomic copy, no auto-update);
> the C# runtime is ready for the live E2E phase. Live install/Steam verify/multiplayer are still
> prototype gates.

## Windows (Steam) — manager

1. Close the game.
2. Open the manager (`npm run tauri -- dev` in development, or the release build later).
3. Press «Найти игру»; check the detected path and buildid.
4. Choose the payload folder (`BepInEx/`, `dotnet/`, `winhttp.dll`, `doorstop_config.ini`,
   `BepInEx/plugins/MunchkinMultilang/` with `MunchkinMultilang.dll` and `languages/ru.txt`).
5. Choose the language and press «Dry-run» first; then «Установить».
6. Launch the game; the first BepInEx launch may take 1–2 minutes.
7. Select the language in the game (or use the manager).
   For a project-only language (Belarusian `be`) the game has no slot: select any
   non-English language in the game and set `General.Language = be` in
   `BepInEx/config/com.domovikx.munchkinmultilang.cfg`.

No files under `Munchkin_Data/` are modified. Foreign plugins in the payload are skipped.

## Manual

1. Close the game.
2. Install BepInEx 6 (IL2CPP) into the game folder if it is not installed yet.
3. Copy `BepInEx/plugins/MunchkinMultilang/` with `MunchkinMultilang.dll` and
   `languages/ru.txt`.
4. Launch the game; the first BepInEx launch may take 1–2 minutes.

## Uninstall

1. Close the game.
2. Manager → «Удалить мод» (default: only `BepInEx/plugins/MunchkinMultilang/`).
3. Purge BepInEx (`BepInEx/`, `dotnet/`, `winhttp.dll`, `doorstop_config.ini`) is blocked if foreign plugins or
   patchers are present — remove them first or leave BepInEx installed.

## Steam "Verify integrity"

If Steam removes `winhttp.dll` or the plugin, reinstall via the manager or repeat the manual steps.
A one-click repair action is not implemented yet.

## Legal footer

Unofficial fan work, not affiliated with or endorsed by Dire Wolf Digital or Steve Jackson Games.
Munchkin is a registered trademark of Steve Jackson Games. Requires a purchased copy of the game.
No game assets are distributed. Provided "as is", without warranty; authors are not liable for
damages, data loss or account issues. Takedown: open an issue or email domovikx@gmail.com. Files are
free; donations are optional and never gate access.
