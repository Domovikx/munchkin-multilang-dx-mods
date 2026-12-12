# QA fixtures (synthetic)

These tables and PO files are **invented** for tests. They contain no
Munchkin Digital text, no game assets and no official locale data.

Layout:

- `tables/` — `key=value` tables for `stats`, `merge` and `qa`:
  - `en_valid.txt` / `ru_valid.txt` — a clean pair (`qa` exits 0);
  - `ru_valid_extra.txt` — clean pair plus one unknown key (`merge.extra = 1`);
  - `ru_missing_placeholder.txt` — translation drops `{0}`;
  - `ru_extra_tag.txt` — translation adds `<i>`;
  - `ru_empty_msgstr.txt` — empty translation of a non-empty source;
  - `ru_same_as_en.txt` — one line equals the source (brand case);
  - `ru_cjk_contamination.txt` — Cyrillic text with CJK characters and vice versa;
  - `en_bom_crlf.txt` — UTF-8 BOM + CRLF line endings;
  - `duplicate_key.txt` — the same key twice (parse error, exit 1);
  - `en_equals_quotes.txt` — values with `=`, `"` (round-trip check);
  - `en_eula.txt` / `ru_eula.txt` — `eula.*` is intentionally not translated;
  - `locales/` — minimal locale tables used for format checks
    (`en.txt` + `ru/pl/de/ja/zh/cs/tr/ko.txt`).
- `po/` — gettext fixtures:
  - `ru_filled.po` — complete translation of `tables/en_valid.txt`;
  - `ru_real_newline.po` — real newline inside `msgstr` (newline class);
  - `keys_tricky.po` — `msgctxt`/`msgid`/`msgstr` with `=` and `"`;
  - `pot_categories.json` — category rules for `pot --categories`.

Expected outcomes and owners are recorded in `docs/07-test-plan.md`.
Evidence from a run is written to `tmp/qa/report.json` and `tmp/qa/report.txt`.
