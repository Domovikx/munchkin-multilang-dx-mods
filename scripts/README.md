# Scripts

Release/dev helpers planned for the MVP and Phase 2. Nothing here is implemented yet; this file
keeps the repository layout honest.

Planned commands:

- `package` — build the release zip/7z: BepInEx + plugin + `languages/*.txt` + license files;
  reject any game asset or full `en_US`.
- `manifest` — generate `manifest.json` with `modVersion`, `gameBuildMin/Max`, `sha256`, `size`.
- `sign` — sign the manifest (Ed25519/minisign) for Phase 2 auto-update.
- `verify` — check archive hashes, license files, no game assets, no `en_US`.
- `release` — create a GitHub Release and attach the archive.

Until they exist, the MVP uses manual install (`README-INSTALL.md`) and `mlx-cli` for table
merge/QA.
