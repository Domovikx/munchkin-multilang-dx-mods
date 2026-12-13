# Runtime plugin

C# BepInEx 6 IL2CPP plugin for Munchkin Digital. This is the only C# part of the project:
BepInEx and Harmony require a .NET assembly, and reimplementing an IL2CPP host in Rust/TS is out
of scope.

## What it does

- Harmony **postfix** on the `UnityEngine.TextAsset.text` getter.
- Loads every per-locale table from `languages/*.txt` (not just one hard-coded language):
  `ru.txt` → `ru_RU`, `pl.txt` → `pl_PL`, `cs.txt` → `cs_CZ`, `tr.txt` → `tr_TR`,
  `zh-CN.txt` → `zh_CN`, etc. A file may also be named `ru_RU.txt`; `-` and `_` are equivalent.
- `en_US` is never patched: it is the fallback base. `en.txt`/`en_US.txt` are ignored with a log line.
- Merge preserves keys, key order, comments, blank lines and the original line endings
  (LF or CRLF, BOM kept). Unknown translation keys are ignored; missing or blank translations keep
  the original value; a blank translation never blanks the English fallback.
- Health-check: on startup logs the plugin version, game version, data directory and every loaded
  locale; on the first successful merge of a table logs
  `locale=ru_RU applied=2987/3071 translation_keys=2987`.
- The merge result is cached per `TextAsset` name and original content, so repeated getter calls do
  not re-merge and do not spam the log. A changed content (for example a CDN refresh) re-merges once.
- Optional in-memory font fallback (`Fonts.InjectLiberationFallback`, default `true`): loads the
  game's own `Fonts & Materials/LiberationSans SDF - Fallback` via `Resources.Load` and moves it to
  the front of `TMP_Settings.fallbackFontAssets`, before Noto JP/KR/SC. It never duplicates an
  asset and never edits Caslon/Quasimodo, atlases or materials. If loading or mutation fails it
  logs a warning and leaves the stock chain untouched.
- Read-only font probe: asks the loaded TMP font chain whether representative Cyrillic,
  Latin Extended (PL/CS/TR), JA, ZH and Hangul glyphs exist. It never edits fonts, atlases or game
  files. If TMP is not loaded yet, it retries on the first merges and then logs a
  `visual check required` warning.

## Data format

```text
#_=_
hello=Привет {0}
name=[name] вышибает дверь. <b>Жирный</b>
newline=Строка один\nСтрока два
```

- UTF-8, optional BOM, LF or CRLF.
- First `=` separates key and value; the value may contain more `=`.
- `#` at the start of a line is a comment. Blank lines are skipped.
- Release data is **only `key=translation`**, without English values or game assets.
- Duplicate keys: first value wins, duplicates are counted and logged as a warning.
- Empty/whitespace values are counted and never applied.

Locale mapping is defined in `LocaleCatalog.cs`: two-letter stems get a default region
(`ru`→`ru_RU`, `pl`→`pl_PL`, `cs`→`cs_CZ`, `ja`→`ja_JP`, …), explicit `zh-CN`→`zh_CN`, and any
unknown stems (README, backups) are ignored with a warning. The game's TextAsset names use
underscores (`ru_RU`), while release files may use short/hyphenated stems; both are normalized.

## Config

BepInEx creates `BepInEx/config/com.domovikx.munchkinmultilang.cfg` on first run:

| Key                              | Default | Meaning                                                                |
| -------------------------------- | ------- | ---------------------------------------------------------------------- |
| `General.Enabled`                | `true`  | Master switch; `false` loads no hook, the game stays vanilla.          |
| `General.Language`               | `auto`  | `auto` = every `languages/*.txt`; otherwise `ru`, `ru_RU`, `zh-CN`, …  |
| `General.DataDirectory`          | empty   | Empty = `<plugin folder>/languages`; relative paths resolve to it.     |
| `General.Verbose`                | `false` | Extra debug: cache hits and per-key diagnostics.                       |
| `Fonts.InjectLiberationFallback` | `true`  | Insert the game's own LiberationSans fallback before Noto (in-memory). |

Config changes require a game restart. Selecting a language in the game menu still decides which
table the game requests; `General.Language` only restricts which files the plugin loads.

## Build

### Self-test (works without the game)

The pure parser/merge/locale logic has no Unity or BepInEx dependency and is covered by a
dependency-free console runner:

```bash
dotnet run --project runtime/MunchkinMultilang.SelfTest
# OK: 63 checks passed
```

It exits with code 1 on any failure. It covers: `key=value`, `=` inside a value, BOM, CRLF, blank
translation, unknown key, duplicate key, `[name]`/`{0}`/`<b>` preservation, locale mapping /
discovery (`ru`→`ru_RU`, `zh-CN`→`zh_CN`, `en` skipped, filter), and fallback-list ordering /
deduplication (`Liberation` first, existing asset moved not duplicated). It targets `net6.0` to match the
plugin; a newer .NET SDK prints an `NETSDK1138` (EOL framework) warning, which is expected and does
not affect the result.

### Plugin DLL (after BepInEx first run)

BepInEx generates the IL2CPP interop assemblies on the **first game launch** (1–2 minutes). The
target framework is `net6.0` because BepInEx 6 IL2CPP pins .NET 6 (EOL upstream); this is not our
choice. After the first run, point the project at the generated `BepInEx/interop` and
`BepInEx/core` folders:

```bash
dotnet build runtime/MunchkinMultilang/MunchkinMultilang.csproj \
  -p:BepInExCoreDir="<game>/BepInEx/core" \
  -p:BepInExInteropDir="<game>/BepInEx/interop"
```

Expected references: `BepInEx.Core.dll`, `BepInEx.Unity.IL2CPP.dll`, `0Harmony.dll`,
`Il2CppInterop.Runtime.dll`, `UnityEngine.CoreModule.dll`.

`dotnet build` of the plugin **fails before BepInEx has generated interop** (CS0246 for
`BepInEx.*`, `HarmonyLib`, `UnityEngine`). That is expected, not a regression: the same skeleton
already required the interop folders. Only the SelfTest project builds on a clean checkout.

## Install layout

```text
<game>/
  dotnet/          # self-contained CoreCLR shipped with BepInEx 6 IL2CPP
  winhttp.dll
  doorstop_config.ini
  BepInEx/
    core/...
    plugins/MunchkinMultilang/
      MunchkinMultilang.dll
      languages/
        ru.txt            # one file per locale; can coexist
        pl.txt
      manifest.json       # optional; reserved for the manager/update flow
```

The plugin currently does not read `manifest.json`; it is for the future manager/update flow.
No files under `Munchkin_Data/` are created or modified, and `game.cfg` is not touched.
`LocalizationDB.db` in LocalLow is the game's cache; the plugin does not read or write it.

## Logs to expect

```text
Munchkin Multilang 0.1.0
game=Munchkin version=2.1.0.1303 unity=2022.3.62f2
plugin directory: .../BepInEx/plugins/MunchkinMultilang
data directory: .../languages; filter=auto; files=2
loaded locale=ru_RU keys=2987 empty_values=0 file=ru.txt
loaded locales: pl_PL (… keys, pl.txt), ru_RU (2987 keys, ru.txt)
font-fallback: liberation=ok order=[LiberationSans SDF - Fallback, NotoSansJP SDF, NotoSansKR SDF, NotoSansSC SDF] coverage=ru/pl/cs:liberation ja:noto-jp(thin) zh/ko:gap (startup)
font-probe: cyrillic=ok latin-ext=ok cjk-ja=ok cjk-zh=missing hangul=missing fonts=1 (first-merge)
Harmony TextAsset.text hook installed; locales loaded=2
locale=ru_RU applied=2987/3071 translation_keys=2987
```

Missing directory, unreadable file, malformed lines and duplicate keys produce warnings, not
crashes. A completely empty `languages/` keeps the game in vanilla languages.

## Fonts (in-memory injection, live-spike required)

Facts from `docs/06-fonts.md`:

- Caslon-path text uses `CaslonAntique-Bold` → `NotoSansJP SDF` (dynamic, **Thin**) →
  `NotoSansKR SDF` (static) → `NotoSansSC SDF` (static).
- `LiberationSans SDF - Fallback` is attached only to `LiberationSans SDF`; it is **not** in the
  Caslon chain.
- RU glyphs exist in Noto JP, but that TMP asset is Thin. PL/CS glyphs are not covered by the stock
  global chain at all.

With `Fonts.InjectLiberationFallback=true` the plugin loads the game's own asset
`Fonts & Materials/LiberationSans SDF - Fallback` and moves it to the front of
`TMP_Settings.fallbackFontAssets`. It does not modify any `TMP_FontAsset`, atlas, material or
game file, and it never ships or extracts a font.

Coverage after a successful injection:

- **RU** — LiberationSans (Regular). Without injection: Noto JP (Thin risk).
- **PL / CS** — LiberationSans. Without injection: gap (`ĄąĘęŚśŹźŻż`, `ĎďŘřŤťŮů`).
- **TR / DE / FR / ES / IT / PT** — Caslon covers them; no extra fallback needed.
- **JA** — Noto JP dynamic; still Thin, verify weight/look.
- **ZH-CN / KO** — still a gap: Noto SC has 7 hanzi, Noto KR has 727 static syllables. A full
  translation needs a separate OFL dynamic Noto SC / Noto KR font pack (out of this stage).

The probe log is best-effort and never crashes the game:

- `cyrillic=ok|missing|unknown`
- `latin-ext=ok|missing|unknown` (PL `Ł`, CS `Č`, TR `Ş`/`Ğ`, …)
- `cjk-ja=ok|missing|unknown`
- `cjk-zh=ok|missing|unknown`
- `hangul=ok|missing|unknown`

The injection has two honest failure modes: `Resources.Load` may be stripped in an IL2CPP build, or
the TMP Settings instance may be reloaded after our early attempt. In both cases the log says
`font-fallback: liberation=unknown`; the game keeps the stock chain and a live spike is required.
Addressables is **not** attempted in the runtime because synchronous `WaitForCompletion` would block
the main thread; it is a documented live-spike option.

If the probe reports `missing`, or reports `unknown` and a live screen shows empty boxes (tofu),
the fix is a separate task: add our own OFL-licensed font as a TMP fallback chain, never replace
the game atlas or ship game fonts. Until then the UI may show tofu for that script even when the
translation is applied.

## Manual live verification (prototype)

1. Install BepInEx 6 (`be.793`), run the game once to generate interop, build the DLL with the
   command above, and copy `MunchkinMultilang.dll` + `languages/ru.txt` into
   `BepInEx/plugins/MunchkinMultilang/`.
2. Start the game, select Russian, and check `BepInEx/LogOutput.log` for the version, loaded
   locales, `locale=ru_RU applied=N/3071`, `font-fallback` and `font-probe` lines. Expected order
   after injection: `LiberationSans SDF - Fallback` first, then Noto JP/KR/SC.
3. Check key screens: main menu, hand/cards, combat, settings, tutorial. No English left where a
   translation exists, no blank lines, no tofu. Check that Cyrillic weight matches Latin and is not
   the Thin Noto look. Take screenshots into `tmp/shots/`.
4. Re-open a screen that reads the same table again: no second `locale=ru_RU applied=` line
   (cache hit). A second line is expected only after the game actually reloads/updates the table.
5. Rename `languages/ru.txt`, restart: a clear warning, no crash, vanilla Russian returned.
6. Corrupt a few lines (no `=`, duplicate key): warnings are logged, the rest still applies.
7. Repeat with a second locale file (for example `pl.txt`) while Polish is selectable in the game;
   expect `locale=pl_PL applied=N/M` and PL diacritics rendered via Liberation. For table-only
   locales (`ko_KR`, `pt_PT`, `uk_UA`, `zh_TW`) the runtime patches the table but the stock menu
   cannot select them yet.
8. Set `Fonts.InjectLiberationFallback=false` and restart: expect the disabled log, no injection,
   no crash. Then set it back to `true`; if injection fails, expect `liberation=unknown` warnings
   and an unchanged stock chain.
9. Verify hashes of `Munchkin.exe`, `GameAssembly.dll`, `Munchkin_Data/` before and after: they
   must be unchanged.

## Limitations and not verified

- **CDN (P0 gate):** `game.cfg` has `BroadcastingLocalizationURL`; the game may download the table.
  The hypothesis is that the hook sees the final `TextAsset.text`, but this is **not verified**.
  `game.cfg` is deliberately not modified in this stage.
- **Steam integrity (P2):** BepInEx and the plugin live outside `Munchkin_Data/`; the mod should
  survive “Verify integrity of game files”, but this is not verified yet.
- **Multiplayer (BR-F-09):** only text values are patched, keys/IDs are not; nevertheless 10 online
  matches against a vanilla client are still required before release.
- **DLC:** base + 4 DLC must be checked; if DLC is not owned, coverage cannot be claimed.
- **Fonts:** injection and probe are best-effort reflection over TMP. Under IL2CPP they may return
  `unknown`; that is not a crash, but a visual check is mandatory. Addressables loading and a
  persistent re-inject after a TMP Settings reload are live-spike work, not implemented here.
- **Font weight:** even with Liberation injected for RU/PL/CS, JA remains Noto JP Thin; ZH/KO
  remain gaps and need an OFL Noto SC/KR font pack.
- **Locale assets:** the runtime can only patch locales the game already exposes (`ru_RU` is
  selectable). Injecting new Locale assets for table-only languages is out of scope here.
- **Build:** real plugin compilation was not verified in this repository because the game's
  BepInEx interop is not present; the SelfTest covers pure logic only.
