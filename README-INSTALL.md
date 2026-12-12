# Install / Установка (MVP placeholder)

> **Status:** scaffold. The real installer and runtime are not implemented yet; this file is the
> contract for the steps and the legal footer.

## Windows (Steam)

1. Close the game.
2. Install BepInEx 6 (IL2CPP) into the game folder if it is not installed yet.
3. Copy `BepInEx/plugins/MunchkinMultilang/` with `MunchkinMultilang.dll` and
   `languages/ru.txt`.
4. Launch the game; the first BepInEx launch may take 1–2 minutes.
5. Select Russian in the game's language menu (or use the manager).

No files under `Munchkin_Data/` are modified.

## Uninstall

1. Close the game.
2. Delete `BepInEx/plugins/MunchkinMultilang/`.
3. If this is the only BepInEx mod, remove the BepInEx files you added (`winhttp.dll`,
   `doorstop_config.ini`, `BepInEx/`) — or leave BepInEx for other mods.

## Steam "Verify integrity"

If Steam removes `winhttp.dll` or the plugin, reinstall BepInEx and the plugin. The manager's
"repair" action is planned; until then, re-run the install steps.

## Legal footer

Unofficial fan work, not affiliated with or endorsed by Dire Wolf Digital or Steve Jackson Games.
Munchkin is a registered trademark of Steve Jackson Games. Requires a purchased copy of the game.
No game assets are distributed. Provided "as is", without warranty; authors are not liable for
damages, data loss or account issues. Takedown: open an issue or email domovikx@gmail.com. Files are
free; donations are optional and never gate access.
