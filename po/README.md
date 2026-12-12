# PO hub

Translation sources live here. **Nothing in this folder is shipped in the release archive.**

- `template.pot` — generated from the game's `en_US` table; keys are stable (`msgctxt`), English
  text is `msgid`.
- `<lang>.po` — translations; `msgstr` is the release text.
- The release compiler turns PO into `key=translation` tables; the English `msgid` is **not**
  included in release data.

## Why PO

- stable key-based merge on game updates;
- one file per language, easy review;
- metadata (`category`, `dlc`, `source`) for QA and glossary.

## Safety

- PO files contain the original English text as `msgid`. If the repository is public, this is a
  known legal risk (see `docs/04-license.md`); the release data does not contain it.
- Write files atomically (`.part` → rename) once the pipeline is implemented.
- Do not commit game assets, fonts or full `en_US` tables outside the PO hub.

## Current state

The hub is empty: extraction and POT generation are part of the MVP prototype. The `mlx-cli`
already supports `key=value` tables; PO support is the next step.
