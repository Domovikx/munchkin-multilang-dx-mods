# Аудит структуры репозитория

- **Дата:** 2026-12-14
- **Область:** `munchkin-multilang-dx-mods` целиком (верхний уровень + `apps/`, `packages/`, `crates/`, `runtime/`, `tools/`, `scripts/`, `config/`, `docs/`, `specs/`, `po/`, `tests/`, `assets/`, `dist/`, `tmp/`)
- **Метод:** только чтение (`git ls-files`, `git log`, `git status`, `ls`, `find`, `grep`, `du`, чтение `package.json` / `tsconfig` / `Cargo.toml` / доков). Сборки не запускались, `po/*.po` не трогались (в фоне идёт `translate_po.mts --all`, поэтому `po/be.po`, `de.po`, `es.po`, `fr.po`, `tr.po` сейчас modified — это нормально).
- **Статус документа:** предложение. Ничего не перемещено и не удалено; правки делает владелец/отдельная задача.
- **Оговорка о снимке:** пока шёл аудит, параллельная сессия выносила языковые данные из `packages/core/src/index.ts` в новый `packages/core/src/languages.mts`. Ссылки ниже на «`packages/core`» относятся к пакету целиком, а не к конкретному файлу; выводы от этого не меняются (данные остаются внутри одного пакета, но по-прежнему дублируются в `tools/`).

## Краткий вывод

1. Каркас репозитория в целом здоровый: `apps / packages / crates / runtime / tools / po / docs / specs` разделены по смыслу, артефакты (`dist/`, `tmp/`, `target/`, `node_modules/`) корректно игнорируются.
2. Главная болезнь — не папки, а **один факт в 3–5 местах**: состав и порядок языков, «всего строк» (3 071 / 3 070 / 3 069 / 3 065), глоссарий и языковая матрица.
3. `config/language-priority.json` — **мёртвый «источник истины»**: его не читает ни один код, а порядок в нём не совпадает ни с кодом (`LANGUAGE_ROADMAP`), ни с текстом `docs/translation/languages.md`.
4. Доки отстали от кода там, где код уже переписали: экстрактор на TypeScript, а `tools/extract/README.md` до сих пор требует Python/UnityPy; `docs/05-sa.md` и спека держат «открытый вопрос UnityPy vs AssetRipper».
5. Устаревшие пути: `languages/` (удалён коммитом `23df0a4`, таблицы собираются в `dist/languages/`), `tmp/extract` vs `tmp/extract-ts`, `po/QA-REPORT.md` (не существует), дефолт `--base languages/ru.txt` в `compile_overlay.mjs`.
6. `docs/07-test-plan.md` врёт про CI: менеджерские `cargo test` и runtime SelfTest **уже** в CI, `test:e2e:dry` уже безусловный шаг.
7. `docs/translation/plan.md` — устаревший план (10 языков, «другие языки не входят», LiberationSans), противоречащий текущим `TARGET_LANGUAGES` и живой проверке шрифтов.
8. `scripts/README.md` («Nothing here is implemented yet») противоречит реальному `check_no_python.mts` в CI, а обещанного релизного пайплайна (`package/manifest/verify`) нет нигде.
9. Мусора, попавшего в git, мало: реально лишние — `tools/extract/.gitignore` (питоновский хвост) и, под вопросом, сгенерированные `docs/font-casting/*.html` (3,9 МБ на двоих).
10. Целевая структура — не переезд ради переезда: свести языковые данные в один машиночитаемый файл, дочинить доки, ввести правило «данные / инструменты / доки / доказательства» и один канонический счётчик строк.

## Инвентаризация

| Путь                                                                                                                                 | Что внутри                                                                                                          | В git                                                   | Оценка                                                      |
| ------------------------------------------------------------------------------------------------------------------------------------ | ------------------------------------------------------------------------------------------------------------------- | ------------------------------------------------------- | ----------------------------------------------------------- |
| `apps/` (36 файлов)                                                                                                                  | `manager` — Tauri 2 + React + TS; `src-tauri` (Rust, `Cargo.lock` закоммичен)                                       | да, кроме `dist/`, `node_modules/`, `src-tauri/target/` | на месте                                                    |
| `packages/core` (5)                                                                                                                  | TS-типы и константы языков/манифеста; `dist/` — сборка                                                              | да, кроме `dist/`                                       | на месте, но данные языков дублируются                      |
| `crates/` (7)                                                                                                                        | `mlx-l10n` (таблицы, PO, merge, QA), `mlx-cli`, 2 golden-фикстуры                                                   | да                                                      | на месте                                                    |
| `runtime/` (12)                                                                                                                      | C# BepInEx-плагин + `SelfTest`; `bin/obj` игнорируются                                                              | да                                                      | на месте, единственный C#                                   |
| `tools/` (26)                                                                                                                        | 8 подпапок: `build`, `e2e`, `extract`, `fonts`, `po`, `qa`, `stats`, `translate`                                    | да                                                      | на месте, но разнобой README/скриптов/расширений            |
| `scripts/` (3)                                                                                                                       | `check_no_python.mts` + `README.md` + `tsconfig.json`                                                               | да                                                      | код ок, README устарел                                      |
| `config/` (1)                                                                                                                        | `language-priority.json`                                                                                            | да                                                      | лишний слой: код его не читает                              |
| `docs/` (30)                                                                                                                         | 19 `.md` (ресёрч, БРД, СА, шрифты, тест-план, E2E, перевод), 9 `.jpg` (доказательства), 2 `.html` (сгенерированы)   | да                                                      | смешаны 5 жанров                                            |
| `specs/` (3)                                                                                                                         | SDD-спека MVP + шаблон + README                                                                                     | да                                                      | на месте                                                    |
| `po/` (23)                                                                                                                           | `template.pot` + 22 `.po`, ~14 МБ                                                                                   | да                                                      | на месте, это данные                                        |
| `tests/` (29)                                                                                                                        | Синтетические фикстуры таблиц/PO/allowlist                                                                          | да                                                      | на месте                                                    |
| `assets/` (25)                                                                                                                       | 23 SVG-флага + `LICENSE.md`/`README.md`                                                                             | да                                                      | dev-ассет только для docs-страницы                          |
| `dist/`                                                                                                                              | `languages/{be,pt,ru}.txt`                                                                                          | нет (`dist/` в `.gitignore`)                            | артефакт, ок                                                |
| `tmp/`                                                                                                                               | 361 МБ: `extract`, `extract-ts`, `bepinex`, `decomp`, `e2e`, `qa`, `translate`, `build`, `font-casting`, логи/дампы | нет (`tmp/` в `.gitignore`)                             | ок, но два корпуса-дубля                                    |
| `target/`, `apps/manager/src-tauri/target/`, `node_modules/`                                                                         | 140 МБ / 3,5 ГБ / 143 МБ                                                                                            | нет                                                     | ок                                                          |
| `LICENSES/` (9)                                                                                                                      | Полные тексты лицензий                                                                                              | да                                                      | на месте                                                    |
| Корень: `LICENSE`, `LICENSE-CONTENT`, `NOTICE-FANWORK.md`, `THIRD-PARTY-NOTICES.md`, `CREDITS.md`, `SOURCE-OFFER.md`, `EULA-RISK.md` | Юридический пакет + внутренний риск-регистр                                                                         | да                                                      | на месте; `EULA-RISK.md` — внутренний, но в публичном корне |
| `README.md`, `README-INSTALL.md`, `AGENTS.md`                                                                                        | Вход и правила                                                                                                      | да                                                      | README местами устарел                                      |

Проверено на момент снимка: `git status --short` показывал только изменённые `po/*.po` (фоновый перевод) и ни одного неотслеживаемого файла; позже параллельная сессия начала правку `packages/core` (см. оговорку о снимке выше). Пустых трекаемых файлов нет.

## Проблемы

### P0 — вводят в заблуждение и дешёво чинятся

1. **README описывает раскладку, которой нет.** `README.md` (блок «Repository layout») перечисляет `languages/ ru.txt — Compiled release table: 3 065 lines`. Папки `languages/` нет: таблицы собирает `tools/build/compile_languages.mts` в `dist/languages/`, а старые `languages/ru.txt` и `languages/be.txt` удалены коммитом `23df0a4`. В `.gitignore` при этом живёт `/languages/` — след старой схемы.
2. **`config/language-priority.json` — мёртвый источник.** `grep -rn language-priority` по `apps packages tools scripts crates runtime` даёт 0 попаданий в коде; файл упоминают только доки (`AGENTS.md`, `docs/01`, `docs/02`, `docs/translation/languages.md`). Порядок в файле — `en, ru, be, de, fr, es, pl, it, cs, tr, ja, zh-CN, ko, pt, uk, zh-TW`; `landingLanguages()` в `packages/core` сортирует по `steamShare` — `en, zh-CN, ru, es, pt, de, …`; `docs/translation/languages.md` §5 приписывает конфигу именно второй порядок, которого в файле нет.
3. **`docs/translation/languages.md` противоречит сама себе.** §5: «UI-порядок (`config/language-priority.json`)… Его используют менеджер и любые списки языков». §6: «Единый источник для UI — `LANGUAGE_ROADMAP` в `packages/core`». Два «единственных» источника в одном документе, и оба расходятся с файлом из п. 2.
4. **`tools/po/compile_overlay.mjs` по умолчанию ищет несуществующий файл.** `const basePath = get("base", "languages/ru.txt")` и примеры в шапке (`--base languages/ru.txt`). Реальный вызов из `compile_languages.mts` передаёт `dist/languages/...` явно, поэтому баг не проявляется, но документация инструмента врёт.
5. **`scripts/README.md` врёт про себя.** «Nothing here is implemented yet», при этом `scripts/check_no_python.mts` реализован, вызывается из CI (`npm run check:no-python`) и заявлен в `AGENTS.md`. Обещанные `package/manifest/sign/verify/release` не существуют нигде, хотя `SOURCE-OFFER.md` и `LICENSES/README.md` ссылаются на «release script».

### P1 — устаревшие знания и рассинхрон

6. **`tools/extract/README.md` описывает Python-версию.** «Requirements: Python 3.10+, UnityPy 1.25, `pip install UnityPy`», «UnityPy version risk», «UnityPy.load() fallback» — при том что экстрактор `tools/extract/extract_localization.mts` на `unity-asset-reader` (TS), а `AGENTS.md` фиксирует: allowlist Python пуст. Там же ошибка: README требует не коммитить `po/template.pot` / `po/ru.po`, а они и есть данные репозитория.
7. **`tools/extract/.gitignore`** (`__pycache__/`, `*.pyc`) — хвост удалённой Python-версии, игнорировать нечего.
8. **`docs/05-sa.md` §5** (стр. ~177) и «Открытые решения» (стр. ~250) всё ещё считают extraction открытым вопросом «UnityPy (Python) vs AssetRipper vs Rust-декодер», хотя TS-экстрактор уже в репо и в CI (`npm run test:qa` его не покрывает, но `--self-check` есть). Спека `specs/2026-12-12-...-mvp.md` («Открытые вопросы») повторяет тот же устаревший пункт.
9. **Два имени временного корпуса.** `tools/extract/README.md` и сам экстрактор пишут в `tmp/extract/`; `docs/translation/po.md`, `demand.md`, `plan.md`, `style.md` и `tools/po/fill_po_from_table.mts` — в `tmp/extract-ts/`. Сейчас существуют оба каталога с дублирующим содержимым (в `tmp`, 361 МБ).
10. **`po/QA-REPORT.md` не существует**, но упоминается 4 раза: `docs/07-test-plan.md` (Q-01, Q-09, §приёмка), `docs/translation/plan.md` (Merge/QA п. 5). Реальные отчёты QA — `tmp/qa/report.txt` / `report.json` (их пишет `tools/qa/run_qa.mts`).
11. **`docs/07-test-plan.md` §6–§7 устарел про CI.** Фактический `.github/workflows/ci.yml`: job `manager-rust` запускает `cargo test`, job `runtime-selftest` запускает `dotnet run`, `npm run test:e2e:dry` — безусловный шаг. Документ утверждает обратное («менеджерские тесты не в CI», «runtime SelfTest не в CI», «E2E включается только при `hashFiles('tools/e2e/**')`»).
12. **`docs/translation/plan.md` — устаревший план.** Противоречит текущему состоянию:
    - «Целевой набор автора: 10 языков — `de, es, fr, it, ja, ko, pl, pt, ru, zh`» против `TARGET_LANGUAGES` = `ru, be, pl, it, cs, ja, zh-CN, uk, ko, pt, zh-TW`;
    - «Не входит: другие языки» при запущенном `translate_po.mts --all`;
    - «MVP-план: добавить игровой `LiberationSans SDF - Fallback` в цепочку» — живая проверка 2026-12-13 показала, что ассет не грузится (`docs/06-fonts.md` §10);
    - та же «десятка языков» продублирована в `docs/02-brd.md` (стр. 276, 324).
13. **Числа «всего строк» живут в пяти значениях:** 3 071 (README, `docs/01`, `docs/02`, `plan.md`, `apps/manager/src-tauri/src/installer.rs::TOTAL_LINES`, знаменатели в `packages/core`), 3 070 (канонический non-empty), 3 069 (записей в POT, `po.md`/`progress.md`), 3 065 (переведено и строк в `dist/languages/ru.txt`). Каждое объяснимо, но нигде нет одного места, где это сказано; UI берёт 3 071, а релизная таблица — 3 065.
14. **`docs/font-casting/README.md` противоречит себе.** Шапка: «Статус: выбор сделан — текст карт `Alegreya`, заголовки `Yeseva One`, мелкий UI `PT Sans`». Конец: «Что нужно от владельца: подтвердить пары… Предложение по умолчанию: **Yeseva One + Literata + PT Sans**». Скриншоты названы `shot-*-literata.jpg`. Alegreya или Literata — не определить из документа.
15. **Дубли в `docs/`:** `docs/02-brd.md` Приложение A (языковая матрица с цифрами покрытия) дублирует `docs/translation/languages.md`; Приложение B (глоссарий) дублирует `docs/translation/glossary.md`, хотя оба целевых файла объявлены источниками истины.
16. **`docs/translation/progress.md` и `po.md` — ручные снимки чисел, уже разошлись.** `be` указан как 170/3069, фактически в `po/be.po` заполнено ~2 400 записей (идёт фоновый перевод). У снимка нет ни даты генерации, ни инструмента — он будет расходиться всегда.
17. **Языковые списки продублированы в коде минимум пять раз:** `packages/core` (`LanguageCode`, `LANGUAGES`, `LOCALES`, `LANGUAGE_ROADMAP`, `CANDIDATE_LANGUAGES`), `tools/translate/translate_po.mts` (`LANGUAGE_NAMES`, `ALL_ORDER`), `tools/fonts/coverage_demo.mts` (свой список 23 языков), `tools/fonts/check_glyphs.mts` (пресеты алфавитов), `runtime/MunchkinMultilang/LocaleCatalog.cs` (маппинг локаль-ассетов), плюс 23 SVG в `assets/flags/`. Инструменты `tools/` не импортируют `@munchkin-multilang/core` вообще.

### P2 — гигиена

18. **Разнобой внутри `tools/`.** README есть у `e2e`, `extract`, `fonts`, `po`; нет у `build`, `qa`, `stats`, `translate`. npm-скрипт есть у всех, кроме `extract` и `fill_po_from_table`. Три файла в `tools/po` — `.mjs` при общем стандарте `.mts` (`compile_overlay.mjs`, `merge_batches.mjs`, `split_batches.mjs`).
19. **`tools/po/fill_po_from_table.mts` — сирота:** нет упоминания в доках, нет npm-скрипта, в шапке пути `tmp/extract-ts/*.txt`. Нужен ли — неизвестно.
20. **`docs/` смешивает жанры.** В одной папке: требования (`01–08`), хаб перевода (`translation/`), юридические формулировки (`legal/`), доказательства E2E (`docs/e2e/2026-12-13/*.jpg`) и сгенерированные страницы (`docs/font-casting/compare.html` 3,2 МБ, `coverage.html` 677 КБ). При этом `.prettierignore` прямо называет эти HTML сгенерированными («rebuilding is the source of truth»), а публикации (GitHub Pages) в репо нет.
21. **Два набора фикстур:** `tests/fixtures` (29 файлов, синтетика для CLI/QA) и `crates/mlx-l10n/tests/fixtures` (2 golden-файла, подключаются через `include_str!`). `docs/07-test-plan.md` утверждает «Все таблицы и PO в `tests/fixtures/`» — неверно. Идиоматично для Rust держать golden рядом с крейтом, но правило нигде не записано.
22. **`packages/core` (нынешний `languages.mts`):** комментарий «The 11 selectable locales and the 4 table-only locales» — фактически 5 невыбираемых (`be, ko, pt, uk, zh-TW`), тест ожидает 16 = 11 + 5. Мелочь, но вводит в заблуждение.
23. **`apps/manager/src-tauri/Cargo.toml`:** `edition = "2021"`, workspace-крейты — `2024`. Консистентность.
24. **`.gitignore` описывает несуществующее:** `apps/manager/src-tauri/target/` (избыточно, `target/` уже покрывает), `/languages/` (старая схема), `game/`, `dump/` (старые проверки). Не вредит, но маскирует смысл.
25. **`README.md` неполон:** в раскладке нет `tools/`, `config/`, `tests/`, `assets/`; в списке документации нет `docs/06–08` и `docs/translation/`; статус «MVP language: Russian only» устарел относительно 22 `.po`.
26. **`EULA-RISK.md` — внутренний документ в публичном корне** (сам себя так называет: «Internal document, not for players»). Это решение владельца, но стоит осознанно: либо корень, либо `docs/legal/internal/` с явной пометкой.

## Целевая структура

```text
.
├── apps/manager/                  # Tauri 2 + React (продукт)
├── packages/core/                 # TS-типы и реэкспорт языковых данных
├── crates/                        # Rust: mlx-l10n (ядро), mlx-cli
├── runtime/MunchkinMultilang/     # C# BepInEx (вынужденно)
├── data/                          # НОВОЕ: единственные машиночитаемые данные
│   └── languages.json             # коды, имена, локаль, steam share, стадия,
│                                  #   needsLocale/needsFont/fan, флаг, порядок работ
├── po/                            # данные перевода: template.pot + <lang>.po
├── tools/                         # dev-пайплайн (TS), по стадиям
│   ├── extract/  build/  fonts/  po/  qa/  stats/  translate/  e2e/
│   └── release/                   # НОВОЕ: package/manifest/verify (обещано в доках)
├── scripts/                       # стражи репозитория/CI, не продуктовые тулзы
├── tests/fixtures/                # синтетика для CLI/QA
├── docs/                          # требования и правила (проза)
│   ├── translation/               # глоссарий, стиль, языки, PO-правила
│   ├── legal/                     # формулировки донатов/лицензий
│   ├── font-casting/              # кастинг шрифтов + README-решение
│   └── evidence/                  # НОВОЕ: скриншоты прогонов (из docs/e2e)
├── specs/                         # SDD-контракты
├── assets/                        # dev-ассеты (флаги), в релиз не идут
├── LICENSES/                      # тексты лицензий
├── dist/                          # артефакты сборки (gitignored)
└── tmp/                           # черновики, дампы, логи (gitignored)
```

Правило «что куда кладём» на будущее:

- **Данные** — то, что создаётся/правится вручную и живёт долго: `po/` (перевод), `data/` (языки), `config`-подобные JSON. Один факт — один файл; код читает его, доки на него ссылаются.
- **Артефакты** — то, что можно пересобрать: `dist/` (релизные таблицы), `tmp/` (черновики), `target/`, `node_modules/`. В git не попадают никогда, даже «маленькие».
- **Инструменты** — исполняемые TS/Rust-утилиты: `tools/<стадия>/`. Каждая папка: README (что/когда), npm-скрипт, тест при нетривиальной логике. `.mts` — стандарт; `.mjs` не заводим.
- **Правила и знания** — `docs/` (проза, ресёрч, процедуры) и `specs/` (контракты). `docs/` не дублирует цифры из кода и меню; вместо копии — ссылка и команда, которая цифру считает.
- **Доказательства** — `docs/evidence/<дата>/` (коммитятся, если нужны как приёмка), сырьё прогонов — `tmp/e2e/`.
- **Юридические файлы** — корень (`LICENSE*`, `NOTICE-*`, `THIRD-PARTY-NOTICES`, `SOURCE-OFFER`, `CREDITS`), потому что они едут в архив. `EULA-RISK` — по решению владельца (корень или `docs/legal/internal/`).
- **Общие для нескольких проектов тулзы** — не здесь, а в `indie-ops/skills/` (правило глобального `AGENTS.md`); в этом репо таких сейчас нет, так что переносить нечего.

## План миграций

Приоритеты: P0 — фактическая ошибка, чинится быстро; P1 — рассинхрон знаний; P2 — структурная уборка.

| №   | Текущий путь                                       | Действие            | Новый путь                                          | Приоритет | Причина / риск                                                                                       |
| --- | -------------------------------------------------- | ------------------- | --------------------------------------------------- | --------- | ---------------------------------------------------------------------------------------------------- |
| 1   | `config/language-priority.json`                    | merge               | `data/languages.json` (или удалить, оставив `core`) | P0        | код не читает; порядок противоречит docs и `core`. Риск: выбрать один источник                       |
| 2   | `docs/translation/languages.md` §5–§6              | edit                | тот же файл                                         | P0        | убрать второго «источника», сослаться на один                                                        |
| 3   | `README.md` (layout, status, docs)                 | edit                | тот же файл                                         | P0        | `languages/` заменён на `dist/languages/`, добавить `tools/` и актуальный статус                     |
| 4   | `scripts/README.md`                                | rewrite             | тот же файл                                         | P0        | описать `check_no_python`; план релиза — отдельным пунктом                                           |
| 5   | `tools/extract/README.md`                          | rewrite             | тот же файл                                         | P0        | убрать Python/UnityPy, описать TS-ридер и `--self-check`                                             |
| 6   | `tools/po/compile_overlay.mjs` (дефолт)            | edit                | тот же файл                                         | P0        | `languages/ru.txt` → `dist/languages/ru.txt`                                                         |
| 7   | `tools/extract/.gitignore`                         | delete              | —                                                   | P1        | питоновский хвост, игнорировать нечего                                                               |
| 8   | `docs/05-sa.md` §5, §10                            | edit                | тот же файл                                         | P1        | extraction закрыт TS-инструментом                                                                    |
| 9   | `specs/2026-12-12-...-mvp.md` («Открытые вопросы») | edit                | тот же файл                                         | P1        | убрать «UnityPy vs AssetRipper»                                                                      |
| 10  | `docs/07-test-plan.md` §6–§7                       | edit                | тот же файл                                         | P1        | CI уже содержит менеджер, SelfTest, E2E                                                              |
| 11  | `po/QA-REPORT.md` (упоминания)                     | edit                | ссылки на `tmp/qa/report.*`                         | P1        | файла нет; отчёт генерится раннером                                                                  |
| 12  | `docs/translation/plan.md`                         | rewrite             | тот же файл                                         | P1        | статус «superseded», убрать 10 языков и LiberationSans                                               |
| 13  | `docs/02-brd.md` Прил. A/B                         | edit                | ссылки на `translation/*`                           | P1        | убрать дубли матрицы и глоссария                                                                     |
| 14  | `docs/02-brd.md` стр. 276/324                      | edit                | тот же файл                                         | P1        | «10 языков» vs `TARGET_LANGUAGES`                                                                    |
| 15  | `docs/font-casting/README.md`                      | edit                | тот же файл                                         | P1        | зафиксировать Alegreya **или** Literata                                                              |
| 16  | счётчики 3071/3070/3069/3065                       | define              | `data/languages.json` + ссылки                      | P1        | один канонический счётчик; риск: UI и тест `TOTAL_LINES`                                             |
| 17  | `tmp/extract` (старый корпус)                      | delete              | —                                                   | P1        | дубль `tmp/extract-ts`; каталог в `tmp` (gitignored)                                                 |
| 18  | `docs/font-casting/*.html`                         | delete / move       | `dist/` (если не публикуем)                         | P2        | 3,9 МБ сгенерированного; `.prettierignore` уже считает их сборкой                                    |
| 19  | `docs/e2e/2026-12-13/`                             | move                | `docs/evidence/2026-12-13/`                         | P2        | отделить доказательства от требований; обновить 2 ссылки                                             |
| 20  | `tools/*` README + npm                             | add                 | `tools/*/README.md`                                 | P2        | `build`, `qa`, `stats`, `translate`, `extract` без README/скрипта                                    |
| 21  | `tools/po/*.mjs`                                   | rename              | `*.mts`                                             | P2        | единый стандарт; обновить вызовы в `compile_languages.mts` и доках                                   |
| 22  | `tools/po/fill_po_from_table.mts`                  | keep + doc / delete | —                                                   | P2        | нет ни одного упоминания; решение владельца                                                          |
| 23  | языковые списки в `tools/`                         | refactor            | чтение `data/languages.json`                        | P2        | убрать 3–4 копии; риск средний (несколько файлов)                                                    |
| 24  | `packages/core` комментарий 4→5                    | edit                | тот же файл                                         | P2        | фактическая ошибка в комментарии                                                                     |
| 25  | `apps/manager/src-tauri/Cargo.toml`                | edit                | тот же файл                                         | P2        | edition 2021 → 2024                                                                                  |
| 26  | `.gitignore` (`/languages/`, `apps/.../target/`)   | edit                | тот же файл                                         | P2        | описать только сущее; `/languages/` оставить, если это защита от случайного коммита таблицы в корень |
| 27  | `docs/translation/progress.md`, `po.md`            | regenerate / edit   | `data`-отчёт или снимок с датой                     | P2        | ручные числа уже разошлись; риск: нужен генератор                                                    |
| 28  | `tools/release/`                                   | create              | новый каталог                                       | P2        | закрыть обещание `scripts/README` и `SOURCE-OFFER`                                                   |

## Что удалить

### Безопасно удалить сейчас (не трекается или бесполезно)

- `tmp/extract/` — старый корпус, дубль `tmp/extract-ts/`; каталог в gitignored `tmp/`.
- `tools/extract/.gitignore` — единственные правила про `__pycache__`/`*.pyc`, Python в репо нет.
- Локальные кэши сборки (`apps/manager/src-tauri/target/` 3,5 ГБ, `target/` 140 МБ) — не в git, восстановимы; удалять только если нужен диск.

### Удалить после подтверждения владельца

- `config/language-priority.json` — но только после того, как его данные переедут в `data/languages.json` (или будет явно решено, что источник — `packages/core`).
- `docs/font-casting/compare.html`, `coverage.html` — если страницы нигде не публикуются и пересобираются скриптом.
- `tools/po/fill_po_from_table.mts` — если ручной сценарий «залить официальную таблицу в PO» больше не нужен.
- Строки `.gitignore` `/languages/`, `game/`, `dump/`, `apps/manager/src-tauri/target/` — если подтверждено, что это не защитные правила.

### Не трогать

- `po/*.po`, `po/template.pot` — данные перевода; сейчас в них пишет фоновый `translate_po.mts --all`.
- `dist/`, `tmp/` (кроме старого `tmp/extract`) — артефакты/черновики, в git не попадают.
- `LICENSE*`, `NOTICE-FANWORK.md`, `THIRD-PARTY-NOTICES.md`, `LICENSES/`, `SOURCE-OFFER.md`, `CREDITS.md` — едут в релизный архив.
- `crates/mlx-l10n/tests/fixtures/` и `tests/fixtures/` — оба набора используются; вопрос только в правиле, не в удалении.
- `assets/flags/` — нужны генератору `coverage.html`; удалять только вместе со страницей.
- `runtime/MunchkinMultilang/` — единственный C#; переписывать не в рамках уборки.

## Источники истины

| Что                                  | Сейчас                                                                         | Должно быть                                                                  |
| ------------------------------------ | ------------------------------------------------------------------------------ | ---------------------------------------------------------------------------- |
| Состав, коды, имена, порядок языков  | 3–5 мест: `config/*.json`, `packages/core`, `languages.md`, списки в `tools/*` | один `data/languages.json`; `packages/core` реэкспортирует, `tools/*` читают |
| Порядок UI (лендинг/инсталлер)       | `core.landingLanguages()` (по steamShare) и отдельно текст в docs              | `core` + ссылка из docs; `config/` убрать                                    |
| Текст перевода                       | `po/template.pot` + `po/<lang>.po`                                             | без изменений (уже верно, закреплено в `docs/translation/po.md`)             |
| Релизные таблицы                     | `dist/languages/*.txt` (артефакт)                                              | без изменений; нигде не коммитить                                            |
| Логика таблиц/PO/merge/QA            | `crates/mlx-l10n` (единственная реализация)                                    | без изменений; TS не переписывает парсер, а зовёт CLI                        |
| Счётчик строк                        | 3 071 / 3 070 / 3 069 / 3 065 в 5 местах                                       | одно число в `data/languages.json` (или вычисление), UI и доки ссылаются     |
| Терминология                         | `docs/translation/glossary.md` + дубль в `docs/02` Прил. B                     | только `glossary.md`                                                         |
| Языковая матрица и спрос             | `languages.md` + дубль в `docs/02` Прил. A                                     | только `languages.md` (+ `demand.md` для источников)                         |
| Требования                           | `docs/01–08` + `specs/`                                                        | без изменений; спека ссылается на доки, не копирует                          |
| Типы/контракты UI                    | `packages/core`                                                                | без изменений                                                                |
| Поведение рантайма и маппинг локалей | код + `runtime/README.md` + `LocaleCatalog.cs`                                 | без изменений (код первичен)                                                 |
| Шрифты: факты покрытия               | `docs/06-fonts.md`                                                             | без изменений                                                                |
| Шрифты: выбор                        | `docs/font-casting/README.md` (сейчас противоречит себе)                       | один зафиксированный выбор + скриншоты                                       |
| E2E-процедура                        | `docs/08-e2e.md` + `tools/e2e/README.md`                                       | без изменений; доказательства — в `docs/evidence/`                           |
| Лицензии (что едет в архив)          | корневые файлы + `LICENSES/`                                                   | без изменений; `docs/04` — обоснование, не копия                             |
| Python-политика                      | `AGENTS.md` + `scripts/check_no_python.mts` (allowlist пуст)                   | без изменений; почистить доки, которые ещё зовут Python                      |

## Открытые вопросы владельцу

1. **Какой счётчик строк канонический для UI** — 3 071 (непустые `en_US` с заголовком), 3 070 (без заголовка), 3 069 (записи POT) или 3 065 (строки релизной `ru.txt`)? От ответа зависит `TOTAL_LINES`, знаменатели в `packages/core` и текст в доках.
2. **Шрифт текста карт — Alegreya или Literata?** `docs/font-casting/README.md` содержит оба варианта как «выбранный» и «предложение».
3. **Нужен ли `config/` как слой** или языковые данные живут в `data/languages.json` + `packages/core`? И готовы ли на рефактор, где `tools/` начнут читать общий JSON (п. 23)?
4. **Публикуются ли `docs/font-casting/compare.html` / `coverage.html`** (GitHub Pages, лендинг) или это чисто локальные артефакты, которые можно не коммитить (3,9 МБ)?
5. **Нужен ли ещё `tools/po/fill_po_from_table.mts`** (ручная заливка официальной таблицы в PO)? Сейчас он нигде не упомянут.
6. **Где делать релизный пайплайн** (`package/manifest/verify`), который обещают `scripts/README.md`, `SOURCE-OFFER.md` и `LICENSES/README.md` — новый `tools/release/`?
7. **Переименовывать ли `tools/po/*.mjs` в `.mts`** ради единого стандарта (затронет `compile_languages.mts` и 4 дока)?
8. **Переносить ли доказательства** `docs/e2e/2026-12-13/` в `docs/evidence/` (обновить 2 ссылки в `docs/06`, `docs/08`) — или оставить рядом с E2E-доком?
9. **`EULA-RISK.md`** остаётся в публичном корне или переезжает в `docs/legal/internal/`?
10. **Что делать с `tmp/extract`** (старый корпус) и кэшем `apps/manager/src-tauri/target/` (3,5 ГБ) — удалять локально? Оба вне git, удаление не влияет на репозиторий.
11. **Оставлять ли `/languages/` в `.gitignore`** как защиту от случайного коммита релизной таблицы в корень репозитория — или это уже ненужный след?
