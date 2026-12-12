# Munchkin Multilang — DX Mods

Unofficial, free, multi-language fan translation for **Munchkin Digital** (Steam, App ID 1722860) and its DLC.

> **Status: MVP IMPLEMENTATION IN PROGRESS.** The RU translation is complete (3 065/3 065 translatable lines, `po-qa` 0), the runtime plugin and manager installer are implemented in source, and the E2E harness is ready. Live game E2E, final legal review and release packaging are still pending.

- **Repository:** `Domovikx/munchkin-multilang-dx-mods` (private until the legal/release review)
- **Incubator task:** `indie-ops/tasks/2026-12-12-munchkin-digital-localization.md` (DONE)

- **Game:** Munchkin Digital (Dire Wolf, under license from Steve Jackson Games)
- **Steam:** <https://store.steampowered.com/app/1722860/Munchkin_Digital/>
- **DLC in scope:** Unnatural Axe, Clerical Errors, Pixels & Paper Promos, Pathfinder
- **MVP language:** Russian only; other partially translated locales come after the MVP and demand review
- **Runtime:** BepInEx 6 (IL2CPP) + Harmony; no game files are replaced
- **Tooling/manager:** TypeScript + Rust + Tauri 2 + React

## Why

The game ships 15 localization tables but only 11 selectable locales; Russian has 273 translated lines out of 3 071 (8.9 %). The existing Russian russifier replaces game files and must be reinstalled after every game update. This project keeps the game files untouched, ships only our translation deltas, and updates translations automatically.

## Repository layout

```text
apps/
  manager/            Tauri 2 + React + TS desktop manager (install/status; update Phase 2)
crates/
  mlx-l10n/           Rust core: key=value tables, PO, merge, QA
  mlx-cli/            Rust CLI: stats/merge/qa/pot/po-init/po-compile/po-qa/po-stats
packages/
  core/               TS types and shared API
po/                    Translation hub (POT/PO, batches, glossary), no game assets in release data
runtime/
  MunchkinMultilang/   C# BepInEx 6 IL2CPP plugin (forced by BepInEx/Harmony)
languages/
  ru.txt               Compiled release table: key=translation, 3 065 lines
docs/                  Research, BRD, naming, license, fonts, tests, E2E, legal/donations
specs/                 SDD specs (one contract per file)
scripts/               Planned release/dev helpers (see scripts/README.md)
README-INSTALL.md      Install/uninstall + legal footer (MVP placeholder)
```

The C# runtime is the only non-TS/Rust/Tauri piece: BepInEx 6 IL2CPP and Harmony require a .NET assembly. Everything around it is TS/Rust.

## Quick start (scaffold)

Requirements: Node.js 24+, Rust stable, .NET SDK 8+ (for the C# plugin later), Windows 10/11 for the game.

```bash
npm install
npm run typecheck
npm test
cargo test --workspace
cargo run -p mlx-cli -- --help
```

Manager development:

```bash
npm run dev:manager
```

## Documentation

- `docs/01-research.md` — game/engine/localization research, competitors, legal landscape.
- `docs/02-brd.md` — business requirements (scope, goals, requirements, risks, acceptance).
- `docs/03-naming.md` — naming casting; chosen name and repo convention.
- `docs/04-license.md` — licenses, disclaimers, third-party notices, takedown, donations.
- `docs/05-sa.md` — system analysis/architecture (MVP).
- `specs/2026-12-12-munchkin-multilang-mvp.md` — SDD spec for the MVP.

## Legal

This is an **unofficial fan work**, not affiliated with or endorsed by Dire Wolf Digital or Steve Jackson Games. Munchkin is a registered trademark of Steve Jackson Games. The game's EULA/ToS prohibit modification and translation; this project is distributed free of charge, without permission, and will be removed on a rights holder's request. A purchased copy of the game is required.

- Code: MIT (`LICENSE`)
- Translation/data: CC BY-NC 4.0 (`LICENSE-CONTENT`)
- Fonts: OFL 1.1 only; no game fonts or assets are redistributed
- Third-party notices: `THIRD-PARTY-NOTICES.md`
- Full fan-work notice: `NOTICE-FANWORK.md`
- Provided **as is**, without warranty; authors are not liable for damages, data loss or account issues
- Takedown: open an issue or email **domovikx@gmail.com**; we remove on the first request
- Files are free; **donations are optional and unlock nothing**
- Install/uninstall: `README-INSTALL.md`

## License

MIT for code and tooling; CC BY-NC 4.0 for our translation/data. See `LICENSE`, `LICENSE-CONTENT`, `NOTICE-FANWORK.md`.
