# Russian translation progress

- **Source:** `po/template.pot` (3 069 entries after skipping 61 empty values and 1 identical duplicate; eula.* excluded from batches).
- **Target:** `po/ru.po` and `dist/languages/ru.txt`
- **Rule:** one batch = one file; no direct edits to `po/ru.po` by translators.

| Batch               | Entries | Status | Notes                                           |
| ------------------- | ------: | ------ | ----------------------------------------------- |
| `ru_cards_a_1`      |     280 | done   | base, part 1; 280/280, present-only QA clean    |
| `ru_cards_a_2`      |     266 | done   | base + Unnatural Axe, part 2; 266/266, QA clean |
| `ru_cards_b_1`      |     280 | done   | Clerical/Pixels/Pathfinder, part 1; QA clean    |
| `ru_cards_b_2`      |     275 | done   | Clerical/Pixels/Pathfinder, part 2; QA clean    |
| `ru_messages_a_1`   |     280 | done   | `kin.*`, part 1; 280/280, present-only QA clean |
| `ru_messages_a_2`   |     280 | done   | `kin.*`, part 2; 280/280, allowlist QA clean    |
| `ru_messages_a_3`   |     179 | done   | `kin.*`, part 3; 179/179, allowlist QA clean    |
| `ru_messages_b_1`   |     280 | done   | `log/ai/dialog`, part 1; 280/280, QA clean      |
| `ru_messages_b_2`   |     280 | done   | `log/ai/dialog`, part 2; 280/280, QA clean      |
| `ru_messages_b_3`   |      13 | done   | `log/ai/dialog`, part 3; 13/13, QA clean        |
| `ru_ui_1`           |     280 | done   | UI, part 1; 280/280, present-only QA clean      |
| `ru_ui_2`           |     207 | done   | UI, part 2; 207/207, allowlist QA clean         |
| `ru_misc`           |      10 | done   | direbytes/news; 10/10, present-only QA clean    |
| `ru_tutorial_rules` |     155 | done   | tutorial + rules; 155/155, QA clean             |

## Acceptance per batch

- every `msgstr` filled (except none);
- `po-qa` on `template.pot` + batch → 0 issues;
- report with ambiguous terms;
- no edits outside the batch file.

## After all batches

1. Merge into `po/ru.po` by `msgctxt`.
2. `po-qa po/template.pot po/ru.po` → 0 missing/empty.
3. `po-compile` → `dist/languages/ru.txt`.
4. Glyph test + E2E screenshots (RU).
5. Human sample review ≥30 lines per category.

## Result (2026-12-12)

- 14/14 batches filled; 3 065/3 065 translatable entries translated (4 `eula.*` intentionally skipped).
- `po-qa po/template.pot po/ru.po --allowlist tests/fixtures/qa-allowlist.txt` → **0 issues**.
- `dist/languages/ru.txt` → **3 066 lines** (header + 3 065 `key=translation`); `mlx-cli qa` against `en_US` → **0 issues**.
- E2E/live game and human sample review are still pending.

# Belarusian translation progress

- **Source:** `po/template.pot` (3 069 entries), target `po/be.po` → `dist/languages/be.txt`.
- **Batches:** `tmp/batches/be/` (one folder per language; `merge_batches.mjs` never
  mixes languages).
- **Status 2026-12-13:** infra + first pass of the UI batch (170/487 entries:
  кнопки, меню, логин, лобби, мультиплеер). Остальные батчи пустые.
- **Release table:** `dist/languages/be.txt` собрана как overlay поверх `dist/languages/ru.txt`
  (`tools/po/compile_overlay.mjs`): непереведённые строки остаются русскими,
  поэтому язык сразу играбелен, а не показывает сырые ключи.
- **Known limitation:** шрифт игры не содержит `і`/`ў` — две буквы дают «тофу».
  Нужен шрифтовой слой (`docs/font-casting/README.md`, `docs/06-fonts.md` §10).
- **Как включить:** в игре выбрать русский, в конфиге плагина
  `BepInEx/config/com.domovikx.munchkinmultilang.cfg` → `General.Language = be`
  (force-language: файл be.txt накладывается на выбранную локаль).

## Полная картина (2026-12-14)

Все локали игры заведены в `po/`; официальные засеяны текстом из таблиц игры
(стартовая точка для добора, не наш перевод).

| Язык              | Код     |            Заполнено | Источник      |
| ----------------- | ------- | -------------------: | ------------- |
| Русский           | `ru`    | 3065 / 3069 (99.9 %) | наш перевод   |
| Белорусский       | `be`    |   170 / 3069 (5.5 %) | наш, в работе |
| Немецкий          | `de`    | 3048 / 3069 (99.3 %) | официальный   |
| Французский       | `fr`    | 3050 / 3069 (99.4 %) | официальный   |
| Испанский         | `es`    | 3046 / 3069 (99.3 %) | официальный   |
| Турецкий          | `tr`    | 2936 / 3069 (95.7 %) | официальный   |
| Польский          | `pl`    |  470 / 3069 (15.3 %) | официальный   |
| Итальянский       | `it`    |  467 / 3069 (15.2 %) | официальный   |
| Чешский           | `cs`    |  447 / 3069 (14.6 %) | официальный   |
| Японский          | `ja`    |  469 / 3069 (15.3 %) | официальный   |
| Китайский (упр.)  | `zh-CN` |  461 / 3069 (15.0 %) | официальный   |
| Корейский         | `ko`    |  369 / 3069 (12.0 %) | официальный   |
| Португальский     | `pt`    |   302 / 3069 (9.8 %) | официальный   |
| Украинский        | `uk`    |  345 / 3069 (11.2 %) | официальный   |
| Китайский (трад.) | `zh-TW` |  365 / 3069 (11.9 %) | официальный   |
