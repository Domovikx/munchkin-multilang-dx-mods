# Munchkin Multilang — правила проекта

Фан-перевод **Munchkin Digital** (Steam 1722860) и DLC. Неофициальная работа; права на игру —
у Dire Wolf Digital и Steve Jackson Games. См. `NOTICE-FANWORK.md`, `EULA-RISK.md`.

## Где что живёт

- `docs/` — ресёрч, БТ, нейминг, лицензии, системный анализ. Источник требований.
- `docs/translation/languages.md` — точный список языков, приоритет и порядок
  расширения (источник истины; UI-порядок — `config/language-priority.json`).
- `specs/` — SDD-спеки: один контракт = один файл; статусы `DRAFT → APPROVED → IMPLEMENTING → DONE`.
- `crates/mlx-l10n` — Rust-ядро: таблицы `key=value`, merge, QA.
- `crates/mlx-cli` — CLI пайплайна.
- `packages/core` — TS-типы и константы (языки, статусы, манифест).
- `apps/manager` — Tauri 2 + React менеджер установки/обновления.
- `runtime/MunchkinMultilang` — C# BepInEx 6 IL2CPP плагин (единственный C#; вынужденно).
- `po/` — PO-хаб; в релиз не входит.
- `dist/` — артефакты сборки (не коммитить).

## Стек: Rust и TypeScript, Python — только вынужденно (портфолио)

Решение владельца 2026-12-14: проект идёт **как портфолио**, поэтому язык — часть
результата. Если задачу можно решить на Rust или TS — решаем только на них.

- **TypeScript + Rust + Tauri 2 + React** — продукт и тулзы.
- **Rust** — системы, CLI, разбор форматов, обработка данных (`crates/`).
- **TS** — UI, менеджер, инструменты, тесты (`packages/`, `apps/`, `tools/`, `scripts/`).
- **C#** — только runtime-плагин BepInEx/Harmony; не тащить C# в остальное.
- **Python — технический долг.** Если убирается без потери функциональности —
  убираем полностью. Допустим только там, где нет зрелого Rust/TS-эквивалента
  (например, UnityPy для чтения UnityFS/SerializedFile), и тогда:
  один изолированный скрипт, CLI-обёртка, запись причины здесь, allowlist guard'а.
- **Новый `.py` — только с явного согласия владельца** и с записанной причиной.
- Guard: `npm run check:no-python` (`scripts/check_no_python.mts`) падает на `.py`
  вне allowlist; он же в CI.
- Текущий allowlist: **пуст** — Python в репозитории нет. Извлечение таблиц
  переписано на TS (`tools/extract/extract_localization.mts`, пакет
  `unity-asset-reader`), проверка глифов и кастинг — тоже TS.
- Извлечение ассетов — dev-only; не входит в релиз.

## Команды

```bash
npm install
npm run typecheck
npm test
npm run lint
npm run test:qa        # PO/table QA harness (после QA-саба)
npm run test:e2e:dry   # E2E dry-run на temp-папках (после E2E-саба)
cargo test --workspace
cargo run -p mlx-cli -- --help
npm run dev:manager
```

## Тесты и приёмка

- Unit: `cargo test --workspace` + `npm test`; CLI/QA — `npm run test:qa` (см. `docs/07-test-plan.md`).
- E2E dry-run — `npm run test:e2e:dry`; живая игра — `docs/08-e2e.md`/`tools/e2e/` (установка, скриншоты, лог, хэши, Steam verify, удаление).
- Перевод принимается только после `po-qa` (0 missing/empty), glyph-теста шрифтов, выборочной вычитки и E2E-скриншотов; машинный перевод без проверки — fail.
- Мультиплеер — 10 матчей с ванильным клиентом (BR-F-09) на финальном этапе.
- CI должен быть зелёным; Tauri-крейт проверяется отдельным Windows-job.

## Правила

- **KISS → DRY → YAGNI.** Сначала простая вещь под реальную задачу; абстракция — после второго
  случая. Не строить «на вырост».
- **Один источник истины.** Требования — `docs/` + `specs/`; не дублировать в README.
- **Приёмка проверяема.** «Работает» — не критерий; нужна команда/тест/скрин/счётчик.
- **Файлы игры не менять.** Только `BepInEx/`, `dotnet/`, `winhttp.dll`,
  `doorstop_config.ini`, `BepInEx/plugins/MunchkinMultilang/`; ничего в `Munchkin_Data/`
  (`dotnet/` — самостоятельный рантайм CoreCLR, без него BepInEx 6 не стартует).
- **Никаких игровых ассетов/шрифтов в релизе.** Релизные данные — `key=translation`.
- **Лицензии едут в архив.** `LICENSE`, `LICENSE-CONTENT`, `NOTICE-FANWORK`,
  `THIRD-PARTY-NOTICES`, `LICENSES/`, `CREDITS.md`, `SOURCE-OFFER`.
- **Без платного доступа.** Донаты — только добровольные.
- **Не коммитить без явной просьбы человека.** Коммит/пуш — отдельное разрешение.
- **Перед релизом:** `cargo fmt`, `cargo clippy`, `npm run lint`, `npm run typecheck`, `npm test`,
  E2E на живой игре, проверка архива, юридический чек-лист.

## Юридический статус

EULA/ToS Dire Wolf запрещают модификацию и перевод; политика SJG не разрешает использовать текст
без разрешения. Проект — серая зона, не «разрешено». Решение о публикации принимает владелец;
`EULA-RISK.md` — внутренний документ, не для игроков. Takedown — по первому требованию.

## Ссылки

- `docs/05-sa.md` — архитектура MVP.
- `specs/2026-12-12-munchkin-multilang-mvp.md` — контракт MVP.
- `docs/01-research.md` — факты и источники.
