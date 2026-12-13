# `tools/e2e` — live-game harness

Node-stdlib harness for the Munchkin Multilang E2E run. It prepares a clean
install, launches the game, captures real window frames, parses the BepInEx log
and proves that game files were not modified.

The full scenario catalogue (what is automatic, semi-automatic and manual) is in
[`docs/08-e2e.md`](../../docs/08-e2e.md). This README is the operator quick start.

## Safety

- `install`, `uninstall` and `all` are **dry-run by default**.
- Only `--apply` writes or deletes.
- The whitelist is fixed: `BepInEx/`, `dotnet/`, `winhttp.dll`, `doorstop_config.ini`
  (the plugin lives inside `BepInEx/plugins/MunchkinMultilang/`).
- Nothing is ever written to `Munchkin_Data/` or to other game files.
- `uninstall` removes only `BepInEx/plugins/MunchkinMultilang/`.
- `capture` takes real frames; it never synthesizes a screenshot.
- No network calls, no downloads, no UI clicking.

## What runs without the game

```bash
npm run test:e2e:dry   # temp folders: payload -> install -> hashes -> uninstall
```

CI runs this command. It needs no game, no Steam, no PowerShell and works on
Linux.

Typecheck of this folder is part of `npm run typecheck`; lint is part of
`npm run lint`.

## Commands

```bash
npm run e2e -- status
npm run e2e -- snapshot
npm run e2e -- install --payload <dir>            # dry-run plan
npm run e2e -- install --payload <dir> --apply
npm run e2e -- launch
npm run e2e -- capture --out tmp/e2e/shots
npm run e2e -- check-log --locale ru_RU
npm run e2e -- verify
npm run e2e -- uninstall                          # dry-run plan
npm run e2e -- uninstall --apply
npm run e2e -- all --payload <dir> --apply --interactive --locale ru_RU
```

Useful flags: `--game <dir>`, `--payload <dir>`, `--out <path>`, `--before
<file>`, `--locale <code>`, `--json`, `--wait <sec>`, `--pause <sec>`, `--exe`,
`--dry-run`. `npm run e2e -- --help` prints the whole list.

Exit codes: `0` pass, `1` check failed (log/hashes), `2` usage or environment
error.

## What the operator must do

The harness cannot drive the Unity UI or Steam. A human must:

1. Have the game installed and closed before `install --apply`.
2. Provide an extracted payload (BepInEx + plugin + `languages/ru.txt`).
3. In the game: Settings > Language > Русский.
4. Visit the five screens (main menu, card in hand, combat, settings, tutorial)
   and confirm there is no English, no empty labels and no tofu.
5. Click Steam → Verify integrity and retest/repair.
6. Close the game before `uninstall --apply`.
7. For multiplayer: 10 matches with a vanilla client, recorded in the protocol
   table in `docs/08-e2e.md`.

With `all --interactive`, the harness prints each screen's instructions, waits
for Enter, captures the window and records a `pass/fail/skip` verdict in
`tmp/e2e/manual-checklist.json`. Without `--interactive`, it waits for
`--pause` seconds and takes one frame.

## Evidence

All output lives in `tmp/e2e/` (gitignored):

- `hashes-before.json`, `hashes-after.json`
- `shots/` — raw window frames
- `logs/` — BepInEx log copies
- `manual-checklist.json`

If a capture fails (game covered, black frame), the harness reports the failure;
do not replace it with an edited image.

## Limitations

- Windows only for `launch`, `capture` and process detection.
- The first BepInEx launch may take 1–2 minutes.
- Hash baseline is tied to the game build; re-snapshot after a Steam update.
- The game window must be visible/focusable for a screen capture.
- The harness never decides that translated text is good; that is the human
  verdict.
