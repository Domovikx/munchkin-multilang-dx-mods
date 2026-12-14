# Munchkin Multilang — тест-план (переводы, языки, шрифты)

- **Статус:** DRAFT
- **Дата:** 2026-12-12
- **Связанные:** `docs/05-sa.md`, `docs/04-license.md`,
  `specs/2026-12-12-munchkin-multilang-mvp.md`, `docs/translation/plan.md`,
  `docs/08-e2e.md` (E2E-контур), `tools/e2e/`.
- **Границы документа:** unit/CLI/форматные гейты переводов и языков, менеджер,
  runtime-логика, release/legal. Живая игра, скриншоты и «тофу» — в
  `docs/08-e2e.md`; здесь только ссылки и отдельный гейт `test:e2e:dry`.

## 1. Принципы

- **Не дублировать `mlx-l10n`.** Проверки читают вывод CLI (exit code, JSON) и
  файлы, а не переписывают парсер/QA второй раз.
- **Синтетические фикстуры.** Все таблицы и PO в `tests/fixtures/` придуманы;
  игрового текста, ассетов и полной `en_US` в тестах нет.
- **Явный SKIP лучше ложного PASS.** Гейт, которого ещё нет в `mlx-l10n`,
  помечается SKIP с причиной, а не «проходит» молча.
- **Доказательство — файл.** У каждого теста указано, где лежит результат
  (лог, JSON, скрин), а не «проверено глазами».

## 2. Статусы

| Статус          | Значение                                                      |
| --------------- | ------------------------------------------------------------- |
| `есть`          | тест реализован и запускается командой из строки              |
| `нужно`         | теста нет; место и владелец известны                          |
| `ждёт Rust-суб` | нужна возможность в `mlx-l10n` (или CLI), фикстура уже готова |
| `ручной/E2E`    | проверка на живой игре или глазами; детали — `docs/08-e2e.md` |
| `ждёт перевод`  | гейт готов, но нет данных (`po/ru.po` ещё не собран)          |
| `не в CI`       | тест есть, но CI его пока не зовёт                            |

## 3. Как запускать

```bash
# Rust-ядро и CLI (unit + golden в коде)
cargo test --workspace

# TS-типы и константы
npm test

# Golden-контур CLI на фикстурах (этот план)
npm run test:qa

# Менеджер (temp-dir установка/удаление)
cargo test --manifest-path apps/manager/src-tauri/Cargo.toml

# Runtime pure-logic (без игры)
dotnet run --project runtime/MunchkinMultilang.SelfTest

# E2E-контур (владелец — E2E-саб; см. docs/08-e2e.md)
npm run test:e2e:dry
```

Доказательства `test:qa`:

- `tmp/qa/report.txt` — человекочитаемый список PASS/FAIL/SKIP;
- `tmp/qa/report.json` — машинный отчёт (команды, статусы, детали);
- `tmp/` в git не входит — это расходник, а не релизный артефакт.

## 4. Матрица тестов

### 4.1. Unit: Rust (`mlx-l10n`)

| ID   | Проверка                                                     | Команда/шаг                                                     | Ожидание                                                  | Доказательство                             | Статус        |
| ---- | ------------------------------------------------------------ | --------------------------------------------------------------- | --------------------------------------------------------- | ------------------------------------------ | ------------- |
| R-01 | Парсер таблицы: `#`-комментарий, первый `=`, пустое значение | `cargo test --workspace`                                        | `Table::parse` сохраняет `key=value`, `#_=_` пропускается | лог `cargo test`                           | есть          |
| R-02 | Дубликат ключа                                               | `cargo test --workspace`                                        | `ParseError::DuplicateKey` с номером строки               | лог `cargo test`                           | есть          |
| R-03 | BOM и CRLF                                                   | `npm run test:qa` → `stats/bom-crlf`                            | BOM снят, `\r` не ломает ключи; `keys=2`                  | `tmp/qa/report.txt`                        | есть          |
| R-04 | PO escape/unescape, кавычки, `\n`, `\t`                      | `cargo test --workspace`                                        | round-trip без потерь                                     | лог `cargo test`                           | есть          |
| R-05 | PO continuation-строки                                       | `cargo test --workspace`                                        | склейка `"one " "two"` в одно значение                    | лог `cargo test`                           | есть          |
| R-06 | Трики-ключи PO: `=` и кавычки                                | `cargo test --workspace`; `test:qa` → `po/po-stats-tricky-keys` | `msgctxt "a=b=c"` парсится                                | лог + `tmp/qa/report.txt`                  | есть          |
| R-07 | Merge: порядок базы, missing/extra, пустые значения          | `cargo test --workspace`                                        | порядок сохранён, `extra` считается                       | лог `cargo test`                           | есть          |
| R-08 | QA-классы: missing, untranslated, placeholder, tag, newline  | `cargo test --workspace`                                        | каждый класс находится на своей фикстуре                  | лог `cargo test`                           | есть          |
| R-09 | PO-цепочка POT → init → compile → QA                         | `cargo test --workspace`                                        | пустой PO даёт 0 перевода, полный — 100 %                 | лог `cargo test`                           | есть          |
| R-10 | `eula.*` не требуется переводить                             | `test:qa` → `qa/eula-exempt`                                    | exit 0, 0 issues                                          | `tmp/qa/report.txt`                        | есть          |
| R-11 | Контаминация алфавитов (кириллица в CJK и наоборот)          | `test:qa` → `qa/alphabet-contamination`                         | issue класса contamination, exit 2                        | фикстура `tables/ru_cjk_contamination.txt` | ждёт Rust-суб |
| R-12 | CAPS-карты (названия карт капсом)                            | unit в `mlx-l10n`                                               | CAPS-нарушение = issue                                    | —                                          | ждёт Rust-суб |
| R-13 | `msgstr == msgid` allowlist (бренды/имена)                   | unit в `mlx-l10n`                                               | равенство вне allowlist = issue, внутри = 0               | —                                          | ждёт Rust-суб |

### 4.2. Unit: TypeScript (`packages/core`)

| ID   | Проверка                                    | Команда/шаг | Ожидание                                                          | Доказательство | Статус |
| ---- | ------------------------------------------- | ----------- | ----------------------------------------------------------------- | -------------- | ------ |
| T-01 | 15 локалей: 11 selectable + 4 table-only    | `npm test`  | `LANGUAGES.length === 15`, table-only = `ko/pt-PT/uk/zh-TW`       | лог vitest     | есть   |
| T-02 | Поиск языка по коду                         | `npm test`  | `ru` → «Русский», неизвестный → `undefined`                       | лог vitest     | есть   |
| T-03 | `formatPercent` clamp                       | `npm test`  | 0 → `0.0%`, 1.5 → `100.0%`                                        | лог vitest     | есть   |
| T-04 | Диапазон buildid                            | `npm test`  | внутри диапазона true, мусор false                                | лог vitest     | есть   |
| T-05 | Уникальность `code`/`locale`                | `npm test`  | нет дублей; все 10 целевых языков присутствуют                    | —              | нужно  |
| T-06 | Coverage 0..1 и согласованность со статусом | `npm test`  | нет значений вне [0,1]; `official` не ниже `partial` по контракту | —              | нужно  |

### 4.3. CLI golden (фикстуры, без игры)

Все строки запускает `npm run test:qa`. Если команда отсутствует в `--help`
(например, ветка без PO-саба), раннер печатает SKIP с причиной и не падает.

| ID   | Проверка                         | Команда/шаг                                                       | Ожидание                                             | Доказательство                   | Статус                    |
| ---- | -------------------------------- | ----------------------------------------------------------------- | ---------------------------------------------------- | -------------------------------- | ------------------------- |
| G-01 | `--help` и состав команд         | `cargo run -q -p mlx-cli -- --help`                               | usage + список команд                                | `tmp/qa/report.json`             | есть                      |
| G-02 | `stats` на валидной таблице      | `mlx-cli stats tests/fixtures/tables/en_valid.txt`                | JSON `keys=6`, `non_empty=5`, `empty=1`              | `tmp/qa/report.txt`              | есть                      |
| G-03 | `stats` на дубликате             | то же с `duplicate_key.txt`                                       | exit 1, stderr «duplicate key»                       | `tmp/qa/report.txt`              | есть                      |
| G-04 | `merge` валидной пары            | `merge en_valid ru_valid --out tmp/qa/...`                        | 5/5 translated, заголовок `#_=_`                     | `tmp/qa/merge-valid.txt`         | есть                      |
| G-05 | `merge` лишнего ключа            | `ru_valid_extra.txt`                                              | `extra=1`                                            | `tmp/qa/report.txt`              | есть                      |
| G-06 | `merge` значений с `=`/кавычками | `en_equals_quotes.txt`                                            | значения round-trip байт-в-байт                      | `tmp/qa/merge-equals-quotes.txt` | есть                      |
| G-07 | `qa` чистой пары                 | `qa en_valid ru_valid`                                            | exit 0, `[]`                                         | `tmp/qa/report.txt`              | есть                      |
| G-08 | `qa` потерянного `{0}`           | `qa ... ru_missing_placeholder.txt`                               | exit 2, class `placeholder`                          | `tmp/qa/report.txt`              | есть                      |
| G-09 | `qa` лишнего тега                | `qa ... ru_extra_tag.txt`                                         | exit 2, class `tag`                                  | `tmp/qa/report.txt`              | есть                      |
| G-10 | `qa` пустого `msgstr`            | `qa ... ru_empty_msgstr.txt`                                      | exit 2, class `missing`, message «empty»             | `tmp/qa/report.txt`              | есть                      |
| G-11 | `qa` `msgstr == msgid`           | `qa ... ru_same_as_en.txt`                                        | exit 2, class `untranslated`                         | `tmp/qa/report.txt`              | есть                      |
| G-12 | `pot` + категории                | `mlx-cli pot en_valid --categories pot_categories.json --out ...` | 6 in / 5 emitted / 1 skipped; `#. category`/`#. dlc` | `tmp/qa/template.pot`            | есть (детект по `--help`) |
| G-13 | `po-init`                        | `mlx-cli po-init template.pot --lang ru --out ...`                | `Language: ru`, `nplurals=3`, все `msgstr` пустые    | `tmp/qa/ru_empty.po`             | есть (детект)             |
| G-14 | `po-compile` пустого PO          | `mlx-cli po-compile ru_empty.po --base en_valid --out ...`        | `total=5 translated=0 missing=5`, файл = `#_=_\n`    | `tmp/qa/compiled-empty.txt`      | есть (детект)             |
| G-15 | `po-compile` полного PO          | `mlx-cli po-compile po/ru_filled.po ...`                          | 5/5, нет английских значений                         | `tmp/qa/compiled-ru.txt`         | есть (детект)             |
| G-16 | `po-qa` чистого PO               | `mlx-cli po-qa template.pot po/ru_filled.po`                      | exit 0, `[]`                                         | `tmp/qa/report.txt`              | есть (детект)             |
| G-17 | `po-qa` пустого PO               | `mlx-cli po-qa template.pot ru_empty.po`                          | exit 2, 5 × `missing`                                | `tmp/qa/report.txt`              | есть (детект)             |
| G-18 | `po-qa` реального переноса       | `mlx-cli po-qa template.pot po/ru_real_newline.po`                | exit 2, class `newline`                              | `tmp/qa/report.txt`              | есть (детект)             |
| G-19 | `po-stats` трики-ключей          | `mlx-cli po-stats po/keys_tricky.po`                              | `total=1 translated=1`                               | `tmp/qa/report.txt`              | есть (детект)             |
| G-20 | `po-init` для de/pl/ja/zh        | цикл `--lang`                                                     | `Language: <lang>` + правильные `Plural-Forms`       | `tmp/qa/lang-*.po`               | есть (детект)             |

Примечание: на 2026-12-12 PO-команды уже есть в CLI, поэтому строки G-12…G-20
реально выполняются. Детект по `--help` оставлен, чтобы откат ветки не ломал
раннер.

### 4.4. Перевод (RU и будущие языки)

| ID   | Проверка                                | Команда/шаг                                          | Ожидание                                                  | Доказательство                      | Статус        |
| ---- | --------------------------------------- | ---------------------------------------------------- | --------------------------------------------------------- | ----------------------------------- | ------------- |
| Q-01 | Полнота RU: 0 missing/empty             | `mlx-cli po-qa po/template.pot po/ru.po`             | exit 0; `eula.*` исключён, пустые badstuff не в POT       | `po/QA-REPORT.md`                   | ждёт перевод  |
| Q-02 | Плейсхолдеры/теги 1:1                   | `test:qa` → `qa/missing-placeholder`, `qa/extra-tag` | `{0}`, `[name]`, `<b>`, `\n` не теряются и не добавляются | `tmp/qa/report.txt`                 | есть          |
| Q-03 | Реальный перенос строки внутри значения | `test:qa` → `po/po-qa-real-newline`                  | class `newline`, exit 2                                   | `tmp/qa/report.txt`                 | есть          |
| Q-04 | CAPS-карты                              | unit/CLI-гейт                                        | CAPS-названия остаются CAPS; нарушение = issue            | —                                   | ждёт Rust-суб |
| Q-05 | `msgstr == msgid` только allowlist      | `test:qa` → `qa/same-as-en` + allowlist-тест         | равенство бренда допустимо, остальное — issue             | фикстура `ru_same_as_en.txt`        | ждёт Rust-суб |
| Q-06 | Контаминация алфавитов                  | `test:qa` → `qa/alphabet-contamination`              | кириллица в CJK и CJK в кириллице = issue                 | фикстура `ru_cjk_contamination.txt` | ждёт Rust-суб |
| Q-07 | `eula.*` не переводим                   | `test:qa` → `qa/eula-exempt`                         | exit 0 без перевода `eula.*`                              | `tmp/qa/report.txt`                 | есть          |
| Q-08 | Релизный файл без английского           | `test:qa` → `release/compiled-no-en-leak`            | ни одно значение не равно источнику, нет ключей `en_US`   | `tmp/qa/compiled-release.txt`       | есть          |
| Q-09 | Машинный перевод без вычитки            | процессный гейт                                      | строка без человеческой проверки в релиз не идёт          | `po/QA-REPORT.md`                   | ручной        |

### 4.5. Языки и локали

| ID   | Проверка                                         | Команда/шаг                           | Ожидание                                           | Доказательство            | Статус |
| ---- | ------------------------------------------------ | ------------------------------------- | -------------------------------------------------- | ------------------------- | ------ |
| L-01 | 10 целевых / 11 selectable / 4 table-only        | `npm test`                            | состав совпадает с `docs/translation/plan.md`      | лог vitest                | есть   |
| L-02 | Наличие всех 10 целевых кодов                    | `npm test`                            | `de es fr it ja ko pl pt ru zh` присутствуют       | —                         | нужно  |
| L-03 | `ru/pl/de/ja/zh` не ломают формат таблицы        | `test:qa` → `locales/format-*`        | 3/3, точный round-trip значений                    | `tmp/qa/merge-<lang>.txt` | есть   |
| L-04 | `cs/tr/ko` (диакритика/скрипт) не ломают формат  | `test:qa` → `locales/format-cs/tr/ko` | 3/3, точный round-trip                             | `tmp/qa/merge-<lang>.txt` | есть   |
| L-05 | Plural-Forms в PO по языку                       | `test:qa` → `po/po-init-*`            | ru/pl — 3, de — 2, ja/zh — 1                       | `tmp/qa/lang-*.po`        | есть   |
| L-06 | Table-only локали (`ko`, `pt-PT`, `uk`, `zh-TW`) | спайк Locale-инъекции                 | без инъекции язык не выбирается; с инъекцией — E2E | `docs/08-e2e.md`          | ручной |

### 4.6. Шрифты (глифы и «тофу»)

Детали, экраны и раннер — `docs/08-e2e.md`, `tools/e2e/`,
`runtime/MunchkinMultilang/FontProbe.cs`. Отдельный CI-гейт — `test:e2e:dry`.

| ID   | Проверка                                                      | Команда/шаг               | Ожидание                                    | Доказательство         | Статус       |
| ---- | ------------------------------------------------------------- | ------------------------- | ------------------------------------------- | ---------------------- | ------------ |
| F-01 | Кириллица RU без «тофу»                                       | E2E на живой игре         | ни одного □ в ключевых экранах              | скриншоты `tmp/shots/` | ручной/E2E   |
| F-02 | PL/CS/TR диакритика (`ą ć ę ł ń ś ź ż`, `č ř š ž`, `ğ ı İ ş`) | E2E                       | все глифы рендерятся                        | скриншоты              | ручной/E2E   |
| F-03 | JA/ZH/KO (Noto)                                               | E2E                       | иероглифы без квадратов и обрезания         | скриншоты              | ручной/E2E   |
| F-04 | «Тофу» = fail, а не предупреждение                            | `test:e2e:dry`/E2E-ассерт | тест падает при □                           | лог `test:e2e:dry`     | ждёт E2E-саб |
| F-05 | Игровые шрифты не в релизе                                    | ручной чек-лист архива    | нет `CaslonAntique`/`Quasimodo`, только OFL | список файлов архива   | ручной       |

### 4.7. Менеджер (Tauri, temp-dir)

| ID   | Проверка                             | Команда/шаг                                                      | Ожидание                                           | Доказательство | Статус        |
| ---- | ------------------------------------ | ---------------------------------------------------------------- | -------------------------------------------------- | -------------- | ------------- |
| M-01 | Установка в temp-dir                 | `cargo test --manifest-path apps/manager/src-tauri/Cargo.toml`   | файлы плагина/BepInEx на месте, статус `installed` | лог тестов     | есть, не в CI |
| M-02 | `Munchkin_Data` не меняется          | там же (`installs_whitelisted_files_and_keeps_game_data_intact`) | байты `Munchkin_Data/*` те же                      | лог тестов     | есть, не в CI |
| M-03 | Удаление трогает только нашу папку   | там же (`uninstall_removes_only_our_folder`)                     | чужой плагин и `BepInEx/` живы                     | лог тестов     | есть, не в CI |
| M-04 | Purge отказывает при чужих плагинах  | там же (`purge_refuses_when_other_plugins_exist`)                | ошибка, файлы не удалены                           | лог тестов     | есть, не в CI |
| M-05 | Dry-run ничего не пишет              | там же (`dry_run_reports_plan_without_writing`)                  | в игре нет новых файлов                            | лог тестов     | есть, не в CI |
| M-06 | Проверка sha256 из манифеста         | unit в `installer.rs`                                            | несовпадение = отказ установки                     | —              | нужно         |
| M-07 | Buildid из `appmanifest_1722860.acf` | `cargo test` (`steam.rs`)                                        | путь/buildid читаются, мусор → `None`              | лог тестов     | есть, не в CI |

### 4.8. Runtime (C# pure-logic и живая игра)

| ID    | Проверка                                     | Команда/шаг                                               | Ожидание                                     | Доказательство                            | Статус        |
| ----- | -------------------------------------------- | --------------------------------------------------------- | -------------------------------------------- | ----------------------------------------- | ------------- |
| RT-01 | Парсер и merge без Unity                     | `dotnet run --project runtime/MunchkinMultilang.SelfTest` | перевод > en, неизвестные ключи игнорируются | stdout SelfTest                           | есть, не в CI |
| RT-02 | Per-locale словари и fallback на en          | там же                                                    | `ru_RU` подменяется, `en_US` не трогается    | stdout SelfTest                           | есть, не в CI |
| RT-03 | Health-check `applied=N/M`                   | E2E на живой игре                                         | строка в логе, N/M сходится                  | `BepInEx/LogOutput.log`, `docs/08-e2e.md` | ручной/E2E    |
| RT-04 | Cache hit: повторный getter не перемерживает | E2E/лог                                                   | нет повторного merge, время/FPS в норме      | лог                                       | ручной/E2E    |
| RT-05 | CDN и офлайн (гейт P0)                       | ручной прогон с сетью и без                               | hook применяет ru в обоих случаях            | лог `applied`                             | ручной        |
| RT-06 | Steam «Проверить целостность» (P2)           | ручной прогон                                             | мод работает или восстанавливается по README | лог, скрин                                | ручной        |
| RT-07 | Мультиплеер (BR-F-09)                        | 10 матчей с ванильным клиентом                            | нет краша/рассинхрона                        | протокол матчей                           | ручной        |

### 4.9. Release и legal

| ID     | Проверка                                   | Команда/шаг                                         | Ожидание                                                                                                         | Доказательство                | Статус                          |
| ------ | ------------------------------------------ | --------------------------------------------------- | ---------------------------------------------------------------------------------------------------------------- | ----------------------------- | ------------------------------- |
| REL-01 | License-файлы внутри архива                | `7z l dist/<archive>.7z`                            | `LICENSE`, `LICENSE-CONTENT`, `NOTICE-FANWORK`, `THIRD-PARTY-NOTICES`, `LICENSES/`, `CREDITS.md`, `SOURCE-OFFER` | листинг архива                | ручной                          |
| REL-02 | Нет игровых ассетов/шрифтов/полной `en_US` | листинг + `test:qa` → `release/compiled-no-en-leak` | в архиве только код/текст/лицензии                                                                               | листинг + `tmp/qa/report.txt` | есть (таблица) / ручной (архив) |
| REL-03 | Целостность архива                         | `7z t dist/<archive>.7z`                            | CRC OK, распаковка без ошибок                                                                                    | лог `7z t`                    | ручной                          |
| REL-04 | Нет paywall/телеметрии; takedown-контакт   | чек-лист `docs/04-license.md` §12                   | все пункты отмечены                                                                                              | чек-лист                      | ручной                          |

## 5. Приёмка RU-перевода (жёсткий гейт)

Финальный русский перевод **не принимается**, пока не выполнено всё:

1. `po-qa` на реальной паре `po/template.pot` + `po/ru.po` — **0 missing и 0
   empty** (кроме исключений: `eula.*` и пустые `pathfinder.*.badstuff`,
   которых нет в POT); `msgstr == msgid` допускается только для allowlist
   брендов/имён.
2. Глиф-тест на живой игре: RU рендерится без «тофу» на ключевых экранах;
   скриншоты в `tmp/shots/` (см. `docs/08-e2e.md`).
3. Выборочная вычитка носителем/владельцем: не менее 30 строк на категорию;
   флаги и решения — в `po/QA-REPORT.md`.
4. `dist/languages/ru.txt` собран `po-compile` и проходит `mlx-cli qa` против
   `en_US`; в файле только `key=translation`, без английских значений.
5. **Машинный перевод без человеческой проверки — fail.** Черновик LLM не
   считается переводом; ни одна релизная строка не выходит без вычитки.

## 6. CI-гейты

Существующие джобы (не менять): `node` (lint/format/typecheck/test/build),
`rust` (fmt/clippy/test), `manager-rust` (fmt/check/clippy).

Добавлено:

- **`qa`** — checkout, Node 24, Rust stable, `npm ci`,
  `cargo build -p mlx-cli`, `npm run test:qa`. Джоба падает при любом FAIL;
  SKIP не валит сборку и виден в логе.
- **E2E dry — отдельный гейт** `test:e2e:dry` (владелец — E2E-саб,
  `docs/08-e2e.md`). В CI шаг включается только когда есть `tools/e2e/**`
  (`if: hashFiles('tools/e2e/**') != ''`), а `--if-present` делает его no-op,
  пока скрипт не объявлен в `package.json`. Это разные гейты: `test:qa` — про
  формат данных, `test:e2e:dry` — про живой рендер.

Известные пробелы CI:

- `cargo test` менеджера (`apps/manager/src-tauri`) в CI не запускается, хотя
  тесты установки/удаления там есть — добавить шаг в `manager-rust` или в `qa`.
- `runtime/MunchkinMultilang.SelfTest` (`dotnet run`) в CI не запускается —
  нужен отдельный .NET-джоб.
- Проверка архива (`7z t`, листинг лицензий) остаётся ручной до появления
  релизной сборки.

## 7. Известные пробелы и владельцы

| Пробел                                        | Владелец            | Что нужно                                                           |
| --------------------------------------------- | ------------------- | ------------------------------------------------------------------- |
| Нет класса contamination в `qa`               | Rust-суб            | класс + тест на `ru_cjk_contamination.txt`, затем снять SKIP        |
| Нет allowlist `msgstr == msgid`               | Rust-суб            | allowlist (бренды/имена) + тест, затем снять SKIP                   |
| Нет проверки CAPS-карт                        | Rust-суб            | CAPS-гейт по глоссарию                                              |
| Нет unit-тестов на BOM/CRLF в `mlx-l10n`      | Rust-суб            | перенести кейс из CLI-раннера в unit                                |
| Менеджерские тесты не в CI                    | CI/менеджер-суб     | шаг `cargo test` для `apps/manager/src-tauri`                       |
| Runtime SelfTest не в CI                      | runtime-суб         | .NET-джоб `dotnet run --project runtime/MunchkinMultilang.SelfTest` |
| Глифы/«тофу» только руками                    | E2E-суб             | `test:e2e:dry` + скриншоты, см. `docs/08-e2e.md`                    |
| Семантика перевода не проверяется автоматикой | переводчик/владелец | вычитка; `po-qa` ловит только формат                                |

## 8. История

- 2026-12-12 — DRAFT: матрица unit/CLI/перевод/языки/шрифты/менеджер/runtime/
  release; раннер `tools/qa/run_qa.mts`; явные SKIP для будущих гейтов.
