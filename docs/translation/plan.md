# План реализации переводов (RU MVP)

- **Статус:** DRAFT, оркестрация запущена 2026-12-12.
- **Цель:** полный русский перевод базы и 4 DLC (3 071 непустая строка, ~34,6 тыс. слов) в `po/ru.po`, затем `dist/languages/ru.txt` (`key=translation`) и проверка в игре.
- **Не входит:** другие языки, озвучка, автообновление (Phase 2).

## Экспертные роли

- **Unity extraction** — дамп `Localization/win/localization`, `tmp/extract/en_US.txt`, stats/categories.
- **Rust PO pipeline** — PO/POT, `po-init`, `po-compile`, `po-qa`, CLI.
- **Domain/glossary** — `docs/translation/glossary.md`, `docs/translation/style.md`, официальная терминология Munchkin.
- **Translators (4–5)** — батчи по категориям, отдельные файлы `tmp/batches/<lang>/<lang>_*.po`
  (RU живёт в `tmp/batches/ru/`; папка на язык, чтобы `merge` не смешал языки).
- **Merge/QA** — слияние батчей в `po/ru.po`, механический QA, отчёт покрытия.
- **C# runtime** — per-locale hook, cache, health-check.
- **Tauri manager** — безопасная установка/удаление, статус.
- **Release/CI** — упаковка, лицензии, CI, публикация (позже).

## Языки и шрифты (не терять из виду)

- **Целевой набор автора:** 10 языков — `de, es, fr, it, ja, ko, pl, pt, ru, zh`. **MVP — только `ru`**, но архитектура (PO, runtime, manager) обязана поддерживать все языки с первого дня.
- **Локали игры:** 11 selectable (`en, fr, de, es-ES, tr, it, ja, pl, ru, cs, zh-CN`) + 4 table-only (`ko, pt-PT, uk, zh-TW`). `ko/pt/uk/zh-TW` требуют Locale-инъекции — отдельный спайк, не блокер RU.
- **Фазы языков:** RU → PL/IT/CS → JA/ZH-CN → KO/PT/UK/ZH-TW (по спросу и силам). Не смешивать языки в одном PO: `po/ru.po`, `po/pl.po`, …
- **Шрифты (фактическая цепочка):** `CaslonAntique-Bold` (default) → `NotoSansJP SDF` → `NotoSansKR SDF` → `NotoSansSC SDF`. `LiberationSans SDF - Fallback` **не входит** в цепочку Caslon; он подключён только к `LiberationSans SDF` (314 TMP-компонента).
- **Покрытие:** RU — Noto JP покрывает кириллицу, но Thin; PL/CS — не хватает `ĄąĘęŚśŹźŻż` / `ĎďŘřŤťŮů`; TR/DE/FR/ES/IT/PT — Caslon покрывает; JA — Noto JP достаточно; ZH — JP не знает часть упрощённых, SC static почти пуст; KO — KR static 727 слогов, мало.
- **MVP-план:** в рантайме добавить игровой `LiberationSans SDF - Fallback` (dynamic, кириллица + Latin Extended) в fallback-цепочку **перед** Noto — закрывает RU/PL/CS без поставки шрифта. Проверить `Resources.Load`/Addressables.
- **ZH/KO:** нужен свой dynamic OFL `Noto Sans SC/KR` (Regular, не Thin); ZH — SC **перед** JP, иначе японские формы. Игровые шрифты не распространяем; свой — только OFL.
- **MVP-гейт P1:** RU без «тофу» (Liberation Regular предпочтительнее Thin); PL/CS/TR — диакритика; JA/ZH/KO — отдельные гейты перед соответствующим языком. Для каждого — E2E-скриншоты.

## Батчи

Точные числа — после extraction; ориентиры из аудита 2026-12:

1. `ru_cards_a` — карты base + Unnatural Axe (165 + 102 UUID, ~5–6 тыс. слов).
2. `ru_cards_b` — карты Clerical Errors + Pixels & Paper Promos + Pathfinder (103 + 5 + 147 UUID, ~5–6 тыс. слов).
3. `ru_ui` — UI/меню/мультиплеер/настройки/маркетинг/термины/подсказки (~5–6 тыс. слов).
4. `ru_messages_a` — `kin.*` (740 ключей, ~7 тыс. слов).
5. `ru_messages_b` — `log.*`, `ai.*`, `dialogmessages.*`, `prompt.*` (~5–6 тыс. слов).
6. `ru_tutorial_rules` — `t1.*`, `t2.*`, `rules.*` (155 ключей, ~5,8 тыс. слов).

Каждый файл — самостоятельный PO с теми же `msgctxt`/`msgid`, что в `po/template.pot`; перевод только в `msgstr`.

Фактическая нарезка — **14 файлов ≤280 записей** (`ru_cards_a_1/_2`, `ru_cards_b_1/_2`, `ru_messages_a_1/_2/_3`, `ru_messages_b_1/_2/_3`, `ru_ui_1/_2`, `ru_tutorial_rules`, `ru_misc`); статусы и числа — `docs/translation/progress.md`.

## Правила переводчика

- Читать `docs/translation/glossary.md` и `docs/translation/style.md`; сомнительные термины — в отчёт, не выдумывать.
- Не менять `msgctxt`/`msgid`; не добавлять/удалять записи.
- Сохранять `{0}`, `[name]`, `[card]`, `[cardlist]`, `<b>`, `<i>`, `<br>`, `<size=…>`, `\n` — 1:1.
- CAPS-названия карт — CAPS по-русски; не переводить бренды (`Munchkin`, `Pathfinder` — решение глоссария).
- Юмор адаптировать, не калькировать; без канцелярита; 18+ нет.
- `eula.*` — не переводить (оставить пусто/исключить), это юридический текст.
- Никаких чужих переводов (Atanvaron/Stockgolm) — только собственная работа.
- В конце — отчёт: сколько строк, какие термины уточнить, какие строки оставлены как бренд.

## Merge/QA

1. `po/ru.po` = `template.pot` + все батчи (по `msgctxt`).
2. `po-qa template.pot ru.po` → 0 missing/empty; допустимые `msgstr == msgid` — бренды/имена из allowlist.
3. Механический QA: плейсхолдеры, теги, реальные переносы, контаминация алфавитов, CAPS.
4. `po-compile ru.po --base en_US.txt --out dist/languages/ru.txt`.
5. Выборочная вычитка носителем/владельцем; флаги — в `po/QA-REPORT.md`.

## Коммиты

Не мельчить: один коммит на веху.

- `feat: translation pipeline + extracted corpus` — extraction + Rust PO + glossary.
- `feat: runtime plugin` — C# + README.
- `feat: manager installer` — Tauri + tests.
- `feat: russian translation (base + DLC)` — все батчи + merge + QA report + `dist/languages/ru.txt`.
- `chore: release packaging` — позже.

## Приёмка перевода

- 100 % переводимых строк (кроме `eula.*` и пустых badstuff) имеют непустой `msgstr`.
- 0 потерянных плейсхолдеров/тегов; 0 реальных переносов строк.
- Глоссарий применён; CAPS-карты; бренды не переведены.
- `po-qa` — 0 missing/empty; `msgstr == msgid` только allowlist.
- `dist/languages/ru.txt` собирается и проходит `mlx-cli qa` против `en_US`.
- Выборочная вычитка: не менее 30 строк на категорию.

## E2E-приёмка (живая игра)

- Установка payload → запуск → русский язык → экраны «главное меню», «карта в руке», «бой», «настройки», «обучение» без английского/пустых/«тофу»; скриншоты в `tmp/e2e/shots/`.
- Лог `BepInEx/LogOutput.log` содержит `locale=ru_RU applied=N/M`; ошибок загрузки нет.
- Хэши файлов игры до/после совпадают (кроме наших добавленных `BepInEx/`, `dotnet/`, `winhttp.dll`, `doorstop_config.ini`); `game.cfg` и `Munchkin_Data/` не менялись.
- Steam «Проверить целостность» → мод работает или восстанавливается по `README-INSTALL.md`.
- Удаление → игра возвращается в ваниль; чужие плагины не тронуты.
- Языки/шрифты: RU, затем PL/CS/TR, затем JA/ZH/KO — glyph-тест + скриншоты ключевых экранов.
- Мультиплеер: 10 матчей с ванильным клиентом (BR-F-09) — после базового E2E.
- Харнесс и чек-лист: `docs/08-e2e.md`, `tools/e2e/`; UI-навигация может быть полуавтоматической — не подделывать доказательства.
