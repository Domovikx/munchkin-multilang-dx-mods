# Localization extraction (dev-only)

Extracts the Munchkin Digital localization table from the game's Unity AssetBundle
into a dev corpus under `tmp/extract/`.

This folder is **not part of the shipped product**. The extractor is TypeScript
(`extract_localization.mts`) on top of `unity-asset-reader` — it reads UnityFS
`TextAsset` data directly, no UnityPy/Python. Run it with Node 24:

```bash
node tools/extract/extract_localization.mts
node tools/extract/extract_localization.mts --game "D:\Games\Munchkin Digital" --out tmp/extract
node tools/extract/extract_localization.mts --self-check
```

## What it reads and writes

Reads:

```text
<game>/Munchkin_Data/StreamingAssets/Localization/win/localization
```

The bundle contains 15 `TextAsset` tables (`en_US`, `ru_RU`, `de_DE`, ...). Only
their text is read. Fonts, textures, audio, binaries and other assets are never
copied.

Writes (default `<repo>/tmp/extract/`):

| File                    | Contents                                                         |
| ----------------------- | ---------------------------------------------------------------- |
| `en_US.txt`             | Full `key=value` table, UTF-8, LF, `#_=_` header preserved       |
| `keys.txt`              | One key per line, source order                                   |
| `stats.json`            | Counts, prefix/DLC/category breakdown, language coverage, checks |
| `categories.json`       | `key -> category` and `key -> dlc` maps plus summaries           |
| `categories.rules.json` | Compact prefix/key rules for `mlx-cli pot --categories`          |

`tmp/` is ignored by git. Do not commit the extracted table: it contains the
game's copyrighted English text. The release data contains only our translations.

## Requirements

- Windows with the Steam version of Munchkin Digital installed.
- Node 24 (the extractor runs on TypeScript type stripping).
- `unity-asset-reader` from `npm install` (pure-JS UnityFS reader).

No administrator rights are needed. The tool only reads the game directory and
writes under `tmp/` (or `--out`).

## Usage

Default game path:

```text
C:\Program Files (x86)\Steam\steamapps\common\Munchkin Digital
```

Override it with `--game` or the `MUNCHKIN_DIR` environment variable:

```bash
node tools/extract/extract_localization.mts
node tools/extract/extract_localization.mts --game "D:\Games\Munchkin Digital"
MUNCHKIN_DIR="D:\Games\Munchkin Digital" node tools/extract/extract_localization.mts
```

Other options:

```bash
# Direct bundle path (skips the default Munchkin_Data/... layout)
node tools/extract/extract_localization.mts --bundle "D:\dump\localization"

# Custom output directory
node tools/extract/extract_localization.mts --out tmp/my-extract

# QA/CI gate: JSON report, no writes, exit 1 on mismatch
node tools/extract/extract_localization.mts --self-check
```

The tool is idempotent: repeated runs overwrite the same files with the same
content for the same game build. It contains no timestamps and no network calls.

## Self-check

`--self-check` extracts in memory, prints a JSON report to stdout and exits:

- `0` — all checks passed;
- `1` — a check failed, or the game/bundle is unavailable.

It writes no files. Checks:

- 15 `TextAsset` tables and the expected locale names.
- `en_US`: documented 3 132 keys / 3 071 non-empty / 61 empty, **and** canonical
  3 131 keys / 3 070 non-empty / 61 empty.
- The documented word/character counts (34 612 / 194 983).
- `#_=_` is the header and is not counted as a key.
- No exact duplicate keys; no trailing-space collision with different values.
- No real newline inside an `en_US` value.
- 522 unique card UUIDs, valid UUID format, no set conflicts, per-set counts.
- Card UUID sets in `de_DE`, `fr_FR`, `es_ES`, `tr_TR` match `en_US`.
- Translated counts: `ru_RU` 273, `de_DE` 2918, `fr_FR` 2951, `es_ES` 2951,
  `tr_TR` 2851; full locales are at least 90 % covered.
- `categories.rules.json` reproduces every `key -> category/dlc` mapping.

### Why both 3 132 and 3 131

`docs/01-research.md` counted every line containing `=` as a key. The header
`#_=_` also contains `=` and was counted once. It is a comment header, not a
localization key, so the canonical table has one fewer key. The self-check
checks both interpretations explicitly; this keeps the old documentation
numbers as a regression signal without making CI permanently red.

Current `en_US` numbers:

| Metric     | Canonical | Header-inclusive (docs) |
| ---------- | --------- | ----------------------- |
| Keys       | 3 131     | 3 132                   |
| Non-empty  | 3 070     | 3 071                   |
| Empty      | 61        | 61                      |
| Words      | 34 611    | 34 612                  |
| Characters | 194 982   | 194 983                 |

## Parsing rules

- UTF-8, no BOM in the output; `\r\n` and `\r` are normalized to LF.
- The first `#` line is a comment; `#_=_` is preserved as the header.
- The split is on the first `=`; values may contain more `=`.
- Keys are preserved exactly, including trailing spaces and internal spaces.
- Empty values stay empty; they are not filled with English or placeholders.
- A line without `=` immediately after a row is treated as a real newline inside
  the previous value. This occurs once in `fr_FR` and is recorded in
  `stats.json -> anomalies.realNewlineValues`.
- Values are not trimmed. Trailing spaces/tabs in values are preserved.

## Categories

Categories are prefix-based, first match wins. The full map is
`categories.json`; `stats.json -> byCategory` has the same counts.

- **`cards`** — `<set>.(door|treasure).<uuid>.<field>` where `<set>` is one of
  `base`, `unnaturalaxe`, `clericalerrors`, `pixelsandpaperpromos`, `pathfinder`.
- **`messages`** — `kin`, `log`, `prompt`, `prompts`, `ai`, `dialogmessages`.
- **`tutorial`** — `t1`, `t2`, `tutorial`, `Tutorial`.
- **`rules`** — `rules`.
- **`eula`** — `eula`.
- **`terms`** — `card`, `character`, `deck`, `dragtarget`, `equip`, `monster`,
  `name`, `placement`, `sell`, `set`, `sex`, `tooltip`, `trade`.
- **`other`** — `direbytes`, `dwd`, `gen`, `nsa`, `nso`.
- **`ui`** — everything else, including `pixelsandpaperpromos.purchase.*`.

Card field suffixes may be `name`, `text`, `badstuff` or a variant such as
`text.new` / `text.ChallengeOrcSiege2`; variants are still cards.

## DLC

DLC is prefix-based, longest/most-specific prefix wins. The fallback is `base`
(base game plus shared UI).

- Top-level card sets: `base`, `unnaturalaxe`, `clericalerrors`,
  `pixelsandpaperpromos`, `pathfinder`.
- Aliases inside shared message prefixes:
  - `kin.set2` -> `unnaturalaxe` (Munchkin 2);
  - `kin.set3` -> `clericalerrors` (Munchkin 3);
  - `kin.ce` -> `clericalerrors`;
  - `kin.path` / `kin.pathfinder` -> `pathfinder`;
  - `kin.pixels` -> `pixelsandpaperpromos`.
- DLC marketing, store and set-name blocks map to their DLC:
  `marketing.<dlc>`, `store.product.<dlc>`, `set.name.<dlc>`.
- Pathfinder-specific message/rules blocks map to `pathfinder`:
  `prompt.pathfinder`, `rules.monsters.pathfinder`,
  `log.pathfinder`, `log.curse.effect.losepathfinder`,
  `waitingforplayers.dlcrequired.pathfinder`.
- `log.curse.clerical.error` maps to `clericalerrors`.

Five base-tagged keys mention Pathfinder by name but stay in `base` because
their shared prefix is not DLC-specific. They are listed in
`stats.json -> anomalies.dlcTaggedBaseButMentionsDlc`.

## `categories.rules.json` contract

This is the compact rule table for the Rust `mlx-cli pot --categories` step:

```json
{
  "rules": [
    { "prefix": "base.", "category": "cards", "dlc": "base" },
    { "key": "set.name.pathfinder", "category": "terms", "dlc": "pathfinder" }
  ]
}
```

- Exact `key` rules win over `prefix` rules.
- Among prefixes, the longest matching prefix wins.
- Rules are emitted exact-key first, then longest prefix, so a first-match
  consumer also works.
- The object contains only `rules`; no metadata. `categories.json` remains the
  full authoritative `key -> category/dlc` map.
- Current rule count: 113 (9 exact keys, 104 prefixes). The self-check verifies
  that applying the rules reproduces all 3 131 map entries.

## Verified corpus

Table: 15 locales. `en_US`: 3 131 keys (3 070 non-empty, 61 empty), 34 611 words.

Coverage relative to 3 070 non-empty `en_US` keys:

| Locale  | Translated (`!= en`) | Non-empty | Coverage |
| ------- | -------------------- | --------- | -------- |
| `ru_RU` | 273                  | 337       | 8.89 %   |
| `de_DE` | 2 918                | 3 057     | 95.05 %  |
| `fr_FR` | 2 951                | 3 058     | 96.12 %  |
| `es_ES` | 2 951                | 3 054     | 96.12 %  |
| `tr_TR` | 2 851                | 2 944     | 92.87 %  |

Cards: 522 unique UUIDs, all valid, no cross-set conflicts:

| Set                    | UUID cards |
| ---------------------- | ---------- |
| `base`                 | 165        |
| `unnaturalaxe`         | 102        |
| `clericalerrors`       | 103        |
| `pixelsandpaperpromos` | 5          |
| `pathfinder`           | 147        |

The four full official locales contain the same 522 card UUID keys as `en_US`,
which is the structural key-stability check. There is no old game build in the
repository, so update-to-update stability (+/- keys) cannot be measured here.

Category counts: cards 1 160, messages 1 313, UI 401, tutorial 100, terms 88,
rules 55, other 10, eula 4 (sum 3 131).

DLC counts: base 2 012, pathfinder 427, clericalerrors 339, unnaturalaxe 327,
pixelsandpaperpromos 26 (sum 3 131).

## Known data quirks

These are properties of the current game table, not extractor bugs:

- 8 keys have trailing spaces (for example
  `kin.ce.door.freudianslippers.choose `). They are preserved exactly and listed
  in `stats.json -> anomalies.edgeWhitespaceKeys`.
- `log.curse.effect.lose class` contains an internal space in the key.
- `kin.unnaturalaxe.door.wishingring.prevent` and
  `kin.unnaturalaxe.door.wishingring.prevent ` both exist with identical values.
  This is a trailing-space collision after key trimming; it is reported in
  `stats.json -> en_US.duplicates.afterTrim`.
- `en_US` has 8 CRLF line endings among mostly LF lines; output is normalized to
  LF.
- `fr_FR` has one real newline inside a value (`unnaturalaxe.door.c5f292dd-...text`).
  It is preserved as `\n` and reported.
- Empty values are concentrated in DLC blockers: `pathfinder.*.badstuff` 57,
  `clericalerrors` 3, `unnaturalaxe` 1.

## Integration note for the Rust pipeline

Resolved: `mlx-l10n::Table::parse` now keeps the first entry when two keys are
identical after trim and their values are identical; a duplicate with a
different value is still an error. This matches the real game data:
`kin.unnaturalaxe.door.wishingring.prevent` + trailing-space twin have the same
value. `cargo run -p mlx-cli -- stats tmp/extract/en_US.txt` and `pot` now work.
The extractor still preserves the raw keys; do not silently strip them here.

## What not to commit

- `tmp/extract/` (ignored by git; contains the game's English text).
- Any game font, texture, audio or binary.
- Generated `po/template.pot` / `po/ru.po`: those belong to the Rust pipeline,
  not to this dev extractor.

## Risks

- **Reader version.** The UnityFS reader is `unity-asset-reader` (TypeScript);
  its version is pinned in `package.json`. A future major version may change
  the asset API and need a small adjustment.
- **Game updates.** The local bundle is buildid `22202510`. A Steam update can
  change keys/values; `--self-check` fails intentionally so the corpus is
  reviewed before reuse.
- **CDN.** The game may download a newer localization table at runtime
  (`BroadcastingLocalizationURL` in `game.cfg`). This tool reads the local
  bundle only; a CDN table can differ from the installed build.
- **Category/DLC heuristics.** Rules are prefix-based. The full maps are
  generated from the current keys and verified by `--self-check`; new keys may
  need a rule review.
- **Legal.** The English table is copyrighted game text. Keep it in `tmp/` and
  never ship it.
