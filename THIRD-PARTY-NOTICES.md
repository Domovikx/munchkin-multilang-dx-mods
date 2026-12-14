# Third-party notices

This project redistributes or depends on third-party components. Each component is licensed under
its own terms; this file does not relicense them. Full license texts are in `LICENSES/`.

## Runtime

- **BepInEx 6 (IL2CPP)** — LGPL-2.1. Copyright (C) BepInEx Team.
  Source: <https://github.com/BepInEx/BepInEx>. Exact build is pinned in `SOURCE-OFFER.md`.
  The official BepInEx release archive does not include license files; this project supplies them.
- **UnityDoorstop** (`winhttp.dll`) — LGPL-2.1. Copyright (C) NeighTools/UnityDoorstop.
  Source: <https://github.com/NeighTools/UnityDoorstop>.
- **Il2CppInterop** — LGPL-3.0. Copyright (C) BepInEx Team and contributors.
  Source: <https://github.com/BepInEx/Il2CppInterop>.
- **Harmony / HarmonyX** (`0Harmony.dll`) — MIT. Copyright (C) Andreas Pardeike / BepInEx.
  Source: <https://github.com/pardeike/Harmony>, <https://github.com/BepInEx/HarmonyX>.
- **Cpp2IL** — MIT. Copyright (C) Sam Byass. Source: <https://github.com/SamboyCoding/Cpp2IL>.
- **MonoMod** — MIT. **Mono.Cecil** — MIT. **AsmResolver** — MIT. **Iced** — MIT.
- **Gee.External.Capstone** — MIT. **dobby** — Apache-2.0.
- **.NET 6 runtime** — MIT. Copyright (C) .NET Foundation and Contributors.
  The .NET version is dictated by BepInEx 6 IL2CPP (not our choice; .NET 6 is EOL upstream). We
  follow the BepInEx-pinned runtime and include Microsoft's upstream `THIRD-PARTY-NOTICES.TXT` link
  in `LICENSES/README.md`; we do not ship a newer/older runtime without a BepInEx upgrade.

## Documentation assets

- **circle-flags** (`assets/flags/*.svg`) — MIT. Copyright (C) HatScripts.
  Source: <https://github.com/HatScripts/circle-flags>. Text: `assets/flags/LICENSE.md`.
  Flags are visual hints for languages, not claims about countries.

## Fonts

Only OFL 1.1 fonts are shipped. Game fonts (`CaslonAntique`, `Quasimodo`) are **not** shipped.

- **Noto Sans / Noto Serif** — SIL Open Font License 1.1.
- **Rubik** — SIL Open Font License 1.1.
- Other fonts: exact list and per-font license files are added when the font subset is built.

## Tooling (development / build)

- **UnityPy** — MIT (dev dependency; used to inspect the installed game).
- **AssetRipper** — the application is GPL-3.0; `AssetRipper.Primitives/CIL` packages are MIT.
  Not redistributed in the mod unless explicitly added; if added, their notices go here.
- **Node.js / TypeScript / Vite / React / Tauri** — MIT/Apache-2.0 and related licenses.
  Build dependencies are not shipped in the mod archive.

## Source offer

For LGPL components, the complete corresponding source is available at the upstream links above.
A written offer valid for at least three years is in `SOURCE-OFFER.md`; you may also request the
source from the maintainer.

## Notes

- We do not modify BepInEx, Doorstop, Il2CppInterop or Harmony. If that changes, the changes are
  published under the same license and noted here.
- We keep third-party DLLs as separate files; we do not ILMerge/ILRepack or obfuscate them into our
  assembly.
- This file is not legal advice. See `NOTICE-FANWORK.md` for the fan-work disclaimer.
