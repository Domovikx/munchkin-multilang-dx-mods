# scripts/

Repo-wide helpers that are not part of a single tool directory.

- `check_no_python.mts` — guard: fails on any `.py` outside the allowlist
  (see `AGENTS.md`). Run: `npm run check:no-python`; it is a CI step.

## Related commands (outside this folder)

- `npm run build:lang` — compile `po/*.po` into `dist/languages/*.txt`
  (`tools/build/compile_languages.mts`).
- `npm run fonts:check` / `fonts:page` / `fonts:coverage` — font tooling
  (`tools/fonts/`).
- `npm run i18n:languages` — language + flag registry check (`--list` for the
  table); read-only, dry by default.
- `npm run translate:po -- --lang be` / `--all` — local translation queue
  (`tools/translate/`), resumable.
- `npm run test:qa` — PO/table QA harness (`tools/qa/`).
- `npm run e2e` / `test:e2e:dry` — live/dry E2E (`tools/e2e/`).

Release packaging (archive + manifest + signature) is still planned; until it
exists the MVP uses `README-INSTALL.md` and `mlx-cli`.
