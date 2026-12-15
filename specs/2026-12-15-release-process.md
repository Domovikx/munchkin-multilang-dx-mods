# Релизная ветка и релизный процесс — спека

- **Статус:** DONE
- **Дата:** 2026-12-15
- **Автор/владелец:** DomovikX
- **Связанные:** `docs/04-license.md`, `docs/05-sa.md`, `EULA-RISK.md`, `specs/2026-12-15-manager-v2.md`, `specs/2026-12-15-landing.md`, `specs/2026-12-12-munchkin-multilang-mvp.md`

## Зачем

Релиз сейчас ручной и разрозненный: архивы собираются вручную, манифеста и
единого скрипта нет, версия может разойтись между менеджером/плеером/лендингом,
а юридический гейт (`EULA-RISK.md`) легко забыть. Нужен воспроизводимый
контракт: одна ветка `main`, тег `vYYYY.MM.DD-HHMM`, скрипт релиза (dry-run по
умолчанию), manifest+sha256, гейты тестов/лицензий/юридического GO и ручная
публикация. Образцы — релизные практики TSSR (теги даты, `.7z` + `7z t`,
реестр дистрибуции) и Neon (version audit, release-runbook, каналы).

## Контракт (что именно делаем)

### 1. Ветки и теги

- `main` — единственная долгоживущая ветка; фичи/фиксы — короткие ветки →
  PR/merge в `main` после зелёного CI. Долгоживущей `release`-ветки нет.
- Релиз = аннотированный тег `vYYYY.MM.DD-HHMM` (UTC+локальное? фиксируем
  `YYYY.MM.DD-HHMM` в UTC; уникальность в пределах минуты) на коммите `main`.
- Hotfix: ветка от тега/`main`, после проверки merge в `main` и новый тег.
- Версия не дублируется руками: скрипт `tools/release/version.mts --expect <tag>`
  (или аналог) сверяет `package.json`, `Cargo.toml`/`Cargo.lock` пакетов,
  `tauri.conf.json`, manifest/generated-файлы; расхождение = exit 1.
  Semver-поля, если требуются, нормализуются из тега детерминированно.

### 2. Артефакты релиза (staging `dist/release/<tag>/`)

- `main.7z` — раскладка установки: `BepInEx/core`, `dotnet`, `winhttp.dll`,
  `doorstop_config.ini`, `BepInEx/plugins/MunchkinMultilang/{MunchkinMultilang.dll,
fonts/*, flags/*, languages/*.txt}` + лицензии/нотисы (`LICENSE`, `LICENSE-CONTENT`,
  `NOTICE-FANWORK.md`, `THIRD-PARTY-NOTICES.md`, OFL/LGPL тексты). Nexus-чистый:
  внутри нет `.exe/.cmd/.ps1`, нет `Munchkin_Data`, нет игровых шрифтов/ассетов/`en_US`.
- `MunchkinMultilang-Manager-<tag>.exe` — portable Windows exe (Tauri 2),
  кладётся **отдельным** ассетом GitHub Release (не внутрь `.7z`).
- `manifest.json` (schemaVersion=1): `tag`, `gameBuildMin/Max`, `mainArchive{url,size,sha256}`,
  `manager{asset,version}`, `languages[{code,lines,translated,sha256?,fontCoverage?}]`,
  `notes`; URL — относительные/`releases/download/<tag>/...`.
- `SHA256SUMS.txt` — хэши всех ассетов; `manifest.json` включает хэши.
- Сборка: `tools/release/build_release.mts` (TS; Python запрещён): `npm run
build:lang`, `npm run fonts:cjk`, компиляция runtime DLL (если доступны
  BepInEx interop/игра; иначе понятная ошибка/–skip с фиксацией), сборка менеджера,
  упаковка 7z (`7z a -mx=9`), `7z t` каждого архива, manifest/checksums, staging.
  По умолчанию — **dry-run/только staging**; флаг `--publish` требуется для
  тега/релиза и дополнительно блокируется юридическим гейтом.

### 3. Гейты перед публикацией

- `npm run typecheck`, `npm run lint`, `npm run format:check`, `npm test`,
  `npm run test:qa`, `npm run test:fonts`, `npm run test:po`, `npm run test:ui`,
  `npm run test:e2e:dry`, `cargo test --workspace`, `cargo clippy --workspace --all-targets -- -D warnings`,
  `cargo test`/`clippy` в `apps/manager/src-tauri`, `dotnet run --project
runtime/MunchkinMultilang.SelfTest`, `npm run fonts:audit` — все exit 0.
- Playwright-стражи `e2e:site`/`e2e:manager` зелёные; визуальный отчёт ревью
  приложен (скрины + чек-лист).
- Юридический гейт: `EULA-RISK.md` содержит строку решения
  `YYYY-MM-DD — GO — <кто>`; при `PENDING/NO-GO` `--publish` и Pages-деплой
  завершаются ошибкой (staging при этом разрешён). Статус в `README.md` и
  лендинге обновляется по факту GO.
- Архивы проверены: `7z t` OK; хэши совпадают; в `main.7z` нет запрещённых
  расширений/игровых файлов; `manifest.json` валиден по схеме; ссылки лендинга
  соответствуют manifest.
- `git status --porcelain` пуст; тег не существует; коммит содержит версию.

### 4. Публикация и учёт

- `--publish` (после GO): создать тег `vYYYY.MM.DD-HHMM`, GitHub Release с
  ассетами из staging (gh CLI/API), приложить `manifest.json`/`SHA256SUMS.txt`,
  описание из `notes`; после публикации — запись в `docs/distribution-ledger.md`
  (дата, тег, канал, файлы/хэши, кто) и, при необходимости, ручной деплой
  лендинга (`workflow_dispatch`/`npm run deploy:site`) с проверкой `base`.
- Nexus/Boosty/Ko-fi/Steam guide — внешние каналы, используют готовые ассеты/
  тексты по отдельным скиллам; в этой спеке только staging/manifest и запись учёта.
- Откат: если релиз сломан — новый тег с исправлением, старый не перезаписываем;
  на лендинге допускается вернуть ссылку на предыдущий manifest (без удаления
  старых GitHub Release, если политика канала позволяет).

### 5. CI/автоматизация

- Обычный CI на push/PR: все unit/QA/font/po/e2e-dry, сборка менеджера/лендинга
  (без публикации), Rust/C# selftest.
- Release workflow/скрипт — ручной запуск (`workflow_dispatch` или локально),
  без авто-публикации по тегу/пушу; Pages workflow — только ручной и только
  после GO.
- Единый источник версии/ссылок для лендинга/менеджера — manifest/генерат.

## Границы (out of scope)

- Автоподпись exe (Authenticode) и автообновление менеджера — отдельное решение.
- Автопубликация в Nexus/Boosty/Steam guide/ZOG/4PDA; автоматические твиты/анонсы.
- macOS/Linux-сборки, Steam Workshop, Vortex-пакет (может быть позже отдельной
  спекой; текущий FOMOD/Vortex-контур MVP не ломаем).
- Хостинг файлов на сайте; замена лицензий; юридическое решение «GO» за владельца.

## Приёмка (проверяемое)

1. `npm run release -- --dry-run` (или `node tools/release/build_release.mts --dry`)
   собирает `dist/release/<tag>/`, печатает план и не создаёт тег/релиз; staging
   содержит `main.7z`, exe, `manifest.json`, `SHA256SUMS.txt`.
2. `7z t` на `main.7z` → OK; `sha256` ассетов совпадают с manifest/checksums;
   в архиве нет `.exe/.cmd/.ps1` и `Munchkin_Data`; лицензии/нотисы присутствуют.
3. `node tools/release/version.mts --expect vYYYY.MM.DD-HHMM` → 0 на согласованных
   файлах и 1 при расхождении (тест с намеренной порчей).
4. При `EULA-RISK.md` = PENDING/NO-GO: `--publish` и Pages-деплой → exit≠0 с
   понятным сообщением; при подставном GO в temp-фикстуре (или `--allow-publish`
   в тесте) — план публикации корректен без реальной сети (mock gh/git).
5. Тест-фикстура manifest валидирует схему; битый manifest/хэш → ошибка до
   распаковки/установки; менеджер на staging-архиве проходит
   install→verify→update→uninstall (E2E на temp-папке).
6. `npm run build:site`/`build` с base project-page и `workflow_dispatch`-конфиг
   проходят `actionlint`/локальную проверку; ссылки на релиз не 404 после
   симуляции manifest.
7. В `docs/` есть release-runbook/чек-лист и `docs/distribution-ledger.md`;
   после тестового dry-run запись не создаётся.

## Влияние

- `tools/release/` (build_release, version, manifest), `package.json` scripts
  `release:*`, `.github/workflows/` (ci + ручной release/pages).
- `apps/manager` / `apps/site` читают manifest/generated; `docs/channels.md`/
  `docs/distribution-ledger.md`/`docs/release-runbook.md`.
- Артефакты `dist/` остаются gitignored; в GitHub Releases попадают только
  собранные ассеты.

## Риски и решения

- **Случайный публичный релиз до GO.** Двойной барьер: `--publish` только
  явным флагом + проверка `EULA-RISK.md`; Pages workflow ручной.
- **Зависимость сборки C# от игры.** Если interop игры недоступен (CI), сборка
  DLL проверяется локально/на релизной машине; в CI — selftest/контрактные
  проверки, а релизный скрипт требует готовый DLL и падает, если его нет.
- **GitHub API/лимиты и 7z.** Fallback на прямые `releases/download`; `7z t`
  после упаковки; хэши в manifest.
- **Vortex/Nexus ограничения.** Архивы Nexus-чистые; exe не кладём в `.7z`;
  помним, что на Nexus файл/версию нельзя удалить (только архивировать).
- **CRLF/форматирование.** CI строгий (`format:check`), локально не откатывать
  `po/`/`runtime/` без нужды.

## Открытые вопросы

- [x] Модель ветки: `main` + теги `vYYYY.MM.DD-HHMM` + GitHub Releases — решение
      владельца 2026-12-15.
- [x] Публикация: готовить локально, релиз/Pages после юридического GO — решение
      владельца 2026-12-15.
- [ ] Нужна ли кодовая подпись exe (Authenticode) для публичного релиза? —
      решить перед первым публичным выпуском.

## История

- 2026-12-15 — DRAFT → APPROVED: ветка/теги/артефакты/гейты/локальная подготовка
  до GO зафиксированы владельцем.

## Приёмка — факт (2026-12-15)

- `node --test tools/release/*.test.mts` — 35 passed; `tsc -p tools/tsconfig.json`, oxlint, prettier — OK.
- Реальный dry-run на текущем репо: `main.7z` 26.5 МБ, 295 файлов, `7z t` OK, sha256 совпали, запрещённых файлов/игровых ассетов нет.
- `EULA-RISK.md` PENDING: `node tools/release/legal.mts --require-go` → exit 1; `--publish` заблокирован. Release/pages workflows — только `workflow_dispatch`, Pages с GO-гейтом.
- В `docs/` добавлены `release-runbook.md`, `distribution-ledger.md`; root-скрипты `release*`/`test:release` и CI-шаг добавлены. Реальная публикация — после GO владельца (вне рамок приёмки).

## История (завершение)

- 2026-12-15 — DONE: релизный конвейер и гейты реализованы и проверены на dry-run/fixtures; публикация ждёт GO в EULA-RISK.md.
