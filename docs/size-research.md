# Release size research — 2026-12-15

Question: why is the release ~41 MB (`main.7z` 25.4 MiB + manager exe 14.7 MiB)
and can it be smaller?

## `main.7z` — 25.4 MiB compressed from 83.1 MiB uncompressed

Archive listing (`7z l -slt`, 295 files):

- **`dotnet/` — 65.9 MiB (79% uncompressed, ~22.0 MiB compressed = 83% of
  archive).** This is the .NET 6 runtime BepInEx 6 IL2CPP needs to host the
  plugin. Biggest files: `System.Private.CoreLib.dll` 10.1 MiB,
  `System.Private.Xml.dll` 8.1 MiB, `coreclr.dll` 4.9 MiB,
  `System.Linq.Expressions.dll` 3.7 MiB, `System.Data.Common.dll` 2.9 MiB.
- **`BepInEx/` — 17.1 MiB (~4.6 MiB compressed).** BepInEx core + plugin:
  compiled language tables 7.8 MiB uncompressed (1.42 MiB compressed), plugin
  fonts 2.9 MiB uncompressed (1.22 MiB compressed), flags 0.04 MiB, plugin DLL
  0.07 MiB.
- Licenses/notice/winhttp/doorstop — 0.12 MiB total.
- Compression is already near the limit: `7z -mx=9` picks LZMA2 solid + BCJ2
  (two blocks). Increasing the dictionary to 256 MiB and tuning `fb/mc` saved
  only 43 KiB (0.16%). Switching format/level cannot materially shrink it.

### Possible reductions for `main.7z`

- **Safe: drop .NET debugger-only files** (`Microsoft.DiaSymReader.Native`,
  `mscordaccore*`, `mscordbi`, `dbgshim`): 4.34 MiB raw -> ~1.3 MiB compressed
  (archive ~24.1 MiB). Regular game launch does not use them; needs a smoke test
  of the game after removal.
- **Aggressive and risky: remove seemingly unused framework assemblies**
  (`System.Data.*`, `Microsoft.VisualBasic`, `System.Net.Mail`, etc.):
  ~8.5 MiB raw -> ~3.9 MiB compressed, archive ~22.5 MiB total with both
  trims. .NET loads assemblies on demand, but BepInEx/plugin reflection or a
  future feature can touch one; only do this with a live game regression test.
- Cannot remove the runtime entirely: Unity IL2CPP has no .NET runtime of its
  own, BepInEx ships the self-contained CoreCLR.
- Language tables and CJK subsets are already compact (2.6 MiB compressed
  combined) and required by feature coverage.

## Manager exe

Before: 15,414,784 B (14.7 MiB) — workspace default release profile had no LTO,
no symbol strip and `opt-level=3`.

After adding to `apps/manager/src-tauri/Cargo.toml`:

```toml
[profile.release]
opt-level = "z"
lto = true
codegen-units = 1
strip = true
panic = "abort"
```

the Tauri build produced **6,476,288 B (6.2 MiB)** including embedded frontend
assets — 2.4x smaller. (A bare `cargo build --release` without Tauri's
custom-protocol assets measured 4.5 MiB.) The exe compresses with 7z to
~1.5 MiB, but GitHub Releases ships a directly runnable portable exe; wrapping
it in an archive would add a manual unpack step and break the manager download
contract.

## Manager exe — second pass 2026-12-19

**Result: 6,484,480 B (6.18 MiB) → 3,826,176 B (3.65 MiB), −2,658,304 B /
−41.0 %.** The portable exe is now smaller than the old bare Tauri build
without assets (4.5 MiB).

What changed:

- **Manager-only font subsets (WOFF2).** The manager shipped the shared
  game-UI fonts (8 TTF, 3.72 MB raw / 1.74 MB brotli) although it renders only
  its own UI strings in 23 locales. `tools/fonts/build_manager_fonts.mts`
  (`npm run fonts:manager`) cuts WOFF2 subsets into
  `apps/manager/src/assets/fonts/` (524,972 B raw, already brotli-compressed);
  `fonts.test.ts` guards glyph coverage for every locale. A few CJK manager
  glyphs missing from the shared subsets were added to
  `packages/ui/assets/fonts/NotoSerif{JP,SC,TC,KR}.ttf` (≤ +3 KB each).
  Gotcha: new manager/common UI strings can introduce CJK glyphs missing from
  the WOFF2 subsets — rerun `npm run fonts:manager`; the fonts test fails until
  they are regenerated.
- **Fonts no longer leak through flag imports.** The manager imported
  `flagAssetUrl` from `@munchkin-multilang/ui/assets`, whose `new URL(...)`
  constants for all 8 TTF fonts pulled them into the Vite build. Flags now live
  in `packages/ui/src/flags.ts` (`@munchkin-multilang/ui/flags`); the manager
  imports only flags.
- **WinHTTP instead of reqwest + rustls on Windows.** `HttpDownloader` for
  Windows now uses WinHTTP/Schannel (`windows-sys`) with the same retry,
  Range-resume, progress, size/SHA-256 contract; non-Windows builds/tests keep
  reqwest + rustls. Full live download of `main.7z` (26.7 MB, verified SHA-256)
  and Range resume from a 1 MB `.part` were tested in 6–10 s.
- **Leaner Tauri features.** `default-features = false` with only `wry`,
  `compression`, `common-controls-v6` (drops unused `dynamic-acl`, `x11`,
  `dbus`; app commands/events verified in the live hidden-desktop UI).

Remaining size levers considered and rejected: UPX/self-extracting packing
(1–2 MB smaller compressed, but antivirus/SmartScreen false positives on an
unsigned fan exe — not acceptable), removing the folder picker (`rfd`) or
replacing `chrono`/`open` (small wins, more unsafe Windows code), and moving
fonts to a remote lazy download (only ~0.5 MB WOFF2, but breaks offline first
run; runtime payload `main.7z` is already downloaded lazily on install).

## Repository weight (not a user download)

`e2e/runs/` is ~100 MiB of compressed JPG E2E evidence (413 files), mostly the
2026-12-15 UI review screenshots. It does not affect the landing or release
download; if clone size matters later, downscale review shots from 1600 px to
1280 px or keep only representative frames.
