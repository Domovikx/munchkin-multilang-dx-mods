# Release runbook

Пошаговый процесс подготовки и публикации релиза Munchkin Multilang.

- **Статус:** рабочий документ (процесс зафиксирован `specs/2026-12-15-release-process.md`).
- **Ветка:** только `main`; фичи/фиксы — короткие ветки через PR. Долгоживущей `release`-ветки нет.
- **Тег:** аннотированный `vYYYY.MM.DD-HHMM` в UTC, ставится на коммит `main`. Старые теги и релизы не перезаписываются.
- **Публикация:** только вручную после юридического GO в `EULA-RISK.md`. Скрипт по умолчанию делает dry-run/staging.

## 1. Юридический гейт

Решение владельца записывается в `EULA-RISK.md` отдельной строкой:

```text
2026-12-16 — GO — DomovikX
```

Допустимые статусы: `GO`, `PENDING`, `NO-GO`. Если строк несколько — действует последняя.
Свободный текст вида `- **Decision:** PENDING OWNER` не считается решением и блокирует публикацию.
Строка `GO` без имени принявшего решение тоже блокирует.

Проверка:

```bash
node tools/release/legal.mts --file EULA-RISK.md --require-go
# exit 0 только при GO; PENDING/NO-GO/отсутствие строки -> exit 1
```

До GO разрешены только локальная сборка staging, тесты и dry-run. `--publish` и workflow Pages заблокированы.

## 2. Версии и теги

Канонический тег: `vYYYY.MM.DD-HHMM` (UTC, минута, например `v2026.12.15-1430`).

Semver-совместимая форма (для `package.json`, `Cargo.toml`, `tauri.conf.json`):
`YYYY.MM.DD-tHHMM` (например `2026.12.15-t1430`). Префикс `t` нужен потому,
что строгий SemVer запрещает ведущие нули в числовом prerelease-идентификаторе
(`-0930`), а `t0930` — допустимый alphanumeric-идентификатор. Соответствие
обратимое: `version.mts` понимает обе формы.

Проверяемые источники (`VERSION_SOURCES` в `tools/release/version.mts`, список явный и расширяемый):

- `package.json`
- `apps/manager/package.json`
- `apps/manager/src-tauri/tauri.conf.json`
- `apps/manager/src-tauri/Cargo.toml` и `Cargo.lock` (`munchkin-multilang-manager`)
- `Cargo.toml` (`[workspace.package]`) и `Cargo.lock` (`mlx-l10n`, `mlx-cli`)
- `crates/mlx-l10n/Cargo.toml`, `crates/mlx-cli/Cargo.toml` (`version.workspace = true` резолвится из workspace)
- `apps/site/package.json` — опционален, пока `apps/site` нет; отсутствие фиксируется в выводе как `SKIP`, не ошибка
- дополнительно: `--manifest <file>` проверяет `tag` в собранном `manifest.json`

Команды:

```bash
# кандидат на текущую UTC-минуту (тег + semver-форма)
node tools/release/version.mts

# сверка всех источников с тегом; 0 — совпали, 1 — расхождение/нет файла
node tools/release/version.mts --expect v2026.12.15-1430
node tools/release/version.mts --expect v2026.12.15-1430 --root .

# список источников
node tools/release/version.mts --list
```

Порядок выпуска:

1. Поднять версию во всех перечисленных файлах до `YYYY.MM.DD-tHHMM` (и тег `vYYYY.MM.DD-HHMM` в одном коммите).
2. `node tools/release/version.mts --expect <tag>` → exit 0.
3. `version.mts` не правит файлы сам — расхождение это ошибка релиз-инженера/CI, а не автопатч.

## 3. Гейты перед публикацией

Все команды должны завершиться с exit 0 (список из спеки; в CI/локально):

```bash
npm run typecheck
npm run lint
npm run format:check
npm test
npm run test:qa
npm run test:fonts
npm run test:po
npm run test:ui
npm run test:e2e:dry
cargo test --workspace
cargo clippy --workspace --all-targets -- -D warnings
(cd apps/manager/src-tauri && cargo test && cargo clippy --all-targets -- -D warnings)
dotnet run --project runtime/MunchkinMultilang.SelfTest
npm run fonts:audit
node --test tools/release/*.test.mts
```

Дополнительно:

- Playwright-стражи `e2e:site` / `e2e:manager` зелёные; визуальный отчёт ревью приложен.
- `EULA-RISK.md` содержит действующую строку `YYYY-MM-DD — GO — <кто>`.
- `main.7z` прошёл `7z t`; в нём нет `.exe/.cmd/.ps1/.bat`, `Munchkin_Data`, `Munchkin.exe`, `GameAssembly.dll`, `en_US`/`en.txt`; лицензии/нотисы на месте (это проверяет скрипт).
- `manifest.json` валиден по схеме v1; хэши ассетов совпадают с `SHA256SUMS.txt`.
- `git status --porcelain` пуст; тег не существует; коммит содержит версию.
- Для публикации: `gh` CLI авторизован (`GH_TOKEN`/`gh auth status`), доступ к `origin`.

## 4. Dry-run и staging

Скрипт: `tools/release/build_release.mts`. По умолчанию — dry-run: собирает staging и печатает план публикации, но не вызывает `git tag/push` и `gh release`.

```bash
# план без записи на диск и без 7z (удобно для проверки источников)
node tools/release/build_release.mts --tag v2026.12.15-1430 --plan

# dry-run: staging в dist/release/<tag>/
node tools/release/build_release.mts --tag v2026.12.15-1430 --dry

# строгий dry-run: расхождение версий/отсутствие exe менеджера — ошибка
node tools/release/build_release.mts --tag v2026.12.15-1430 --dry --strict
```

Если tag не указан — берётся текущая UTC-минута (`vYYYY.MM.DD-HHMM`).

### Источники payload

| Что                                                            | По умолчанию                                                                                                             | Флаг                                          |
| -------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------ | --------------------------------------------- |
| BepInEx (`BepInEx/core`, `winhttp.dll`, `doorstop_config.ini`) | `tmp/bepinex/ext`                                                                                                        | `--bepinex-dir <dir>` или `--payload <dir>`   |
| .NET runtime (`dotnet/`)                                       | `<bepinex-dir>/dotnet`                                                                                                   | `--dotnet-dir <dir>`                          |
| DLL плагина                                                    | `runtime/MunchkinMultilang/bin/Release/net6.0/MunchkinMultilang.dll`                                                     | `--dll <file>`                                |
| Шрифты/флаги                                                   | `runtime/MunchkinMultilang/fonts`, `.../flags`                                                                           | `--fonts-dir`, `--flags-dir`, `--runtime-dir` |
| Языковые таблицы                                               | `dist/languages/*.txt` (сначала `npm run build:lang`)                                                                    | `--languages-dir <dir>`                       |
| Exe менеджера                                                  | `apps/manager/src-tauri/target/release/*.exe`                                                                            | `--manager-exe <file>`, `--build-manager`     |
| Лицензии/нотисы                                                | корень репо: `LICENSE`, `LICENSE-CONTENT`, `NOTICE-FANWORK.md`, `THIRD-PARTY-NOTICES.md`, `SOURCE-OFFER.md`, `LICENSES/` | —                                             |

Особенности:

- Скрипт требует готовый `MunchkinMultilang.dll` (сборка runtime зависит от BepInEx interop/игры). Можно передать `--build-runtime --bepinex-interop-dir <game>/BepInEx/interop`, но по умолчанию используется готовый DLL; если его нет — понятная ошибка.
- Exe менеджера собирается отдельно (`npm run tauri -- build` в `apps/manager` или `--build-manager`) либо берётся через `--manager-exe`. Если exe нет: в нестрогом dry-run — предупреждение и пропуск актива (манифест всё равно пишется), в `--strict` и `--publish` — ошибка.
- `7z` обязателен для реальной упаковки; ищется в `PATH` / `C:\Program Files\7-Zip\7z.exe` / env `SEVEN_ZIP`. Для `--plan` не нужен.
- Перед упаковкой и после (по листингу архива) проверяются запрещённые расширения/игровые файлы, `7z t` и наличие лицензий.
- Staging пишется атомарно: сборка во временной соседней папке, затем swap.
- Расхождение `version.mts` в dry-run — предупреждение (чтобы можно было готовить staging до поднятия версий); в `--strict` и `--publish` — ошибка.

### Артефакты staging `dist/release/<tag>/`

- `main.7z` — раскладка установки: `BepInEx/core`, `BepInEx/config/BepInEx.cfg` (пресет `runtime/BepInEx.cfg`: консоль BepInEx выключена, лог на диске включён — BUG-0013), `dotnet`, `winhttp.dll`, `doorstop_config.ini`, `BepInEx/plugins/MunchkinMultilang/{MunchkinMultilang.dll, fonts/, flags/, languages/*.txt}`, в корне архива `LICENSE`, `LICENSE-CONTENT`, `NOTICE-FANWORK.md`, `THIRD-PARTY-NOTICES.md`, `SOURCE-OFFER.md` (если есть), `LICENSES/`.
- `MunchkinMultilang-Manager-<tag>.exe` — отдельный ассет GitHub Release (не внутри `.7z`).
- `manifest.json` — schemaVersion 1:
  - `tag`, `gameBuildMin`, `gameBuildMax` (по умолчанию `22202510`, переопределяются `--game-build-min/--game-build-max`),
  - `mainArchive{url,size,sha256}`, где `url = releases/download/<tag>/main.7z`,
  - `manager{asset,version}`,
  - `languages[{code,lines,translated,sha256?}]` — 22 поставляемых языка в порядке `LANGUAGE_REGISTRY` из `packages/core/src/languages.mts` (23 записи включая базовый `en`; `en` не шипится, его таблицу не патчим/не кладём). `lines` — число строк-записей `key=value` в скомпилированной таблице, `translated` — число непустых переводов.
  - `notes`.
- `SHA256SUMS.txt` — `sha256  filename` для всех ассетов staging (`main.7z`, exe при наличии, `manifest.json`), сортировка по имени.

## 5. Публикация (после GO)

1. Убедиться: все гейты из раздела 3 зелёные; `EULA-RISK.md` содержит действующую строку `YYYY-MM-DD — GO — <кто>`; версии подняты; `git status --porcelain` пуст; тег ещё не существует.
2. Выполнить:

```bash
node tools/release/build_release.mts --tag vYYYY.MM.DD-HHMM --publish
```

Что делает `--publish`:

- проверяет юридический гейт и `version.mts` (ошибка → exit 1, ничего не публикуется);
- проверяет `git status --porcelain` (пуст) и отсутствие тега `refs/tags/<tag>`;
- собирает staging (как dry-run);
- выполняет план публикации через runner (`git`, `gh`):
  1. `git tag -a <tag> -m "Release <tag>"`
  2. `git push origin <tag>`
  3. `gh release create <tag> <staging/main.7z> <staging/Manager.exe> <staging/manifest.json> <staging/SHA256SUMS.txt> --title ... --notes <notes> --verify-tag`
- после успешных команд дописывает строку в `docs/distribution-ledger.md` (дата, тег, канал, файлы/хэши, кто из GO-строки).

Перед реальным запуском можно посмотреть план команд в dry-run выводе (строки `publish plan (NOT executed...)`).

Workflow `.github/workflows/release.yml`: только ручной `workflow_dispatch` (тег + явный `publish` boolean), без триггеров на push/тег. Он прогоняет тесты `tools/release`, `version.mts --expect`, при `publish=true` — юридический гейт и `--publish`. Для реальной сборки на runner нужны payload-исходники (BepInEx/готовый DLL/таблицы), т.е. это релизная машина/self-hosted; локальный запуск — основной путь.

Лендинг (отдельно, вручную, после GO):

```bash
# через GitHub Actions: Actions -> pages -> Run workflow (workflow_dispatch)
# или локально: npm run deploy:site (когда скрипт появится), проверить base project-page
```

Pages workflow (`.github/workflows/pages.yml`) ручной и начинается с `node tools/release/legal.mts --require-go`; при `PENDING/NO-GO` деплой падает до сборки.

Внешние каналы (Nexus, Boosty, Ko-fi, Steam guide) используют готовые ассеты/тексты из staging по своим скиллам; этот скрипт их не публикует.

## 6. Учёт

- После публикации строка автоматически пишется в `docs/distribution-ledger.md`.
- При ручной публикации в другие каналы строку добавляют вручную по шаблону таблицы (см. файл).
- Dry-run/`--plan` в ledger ничего не пишут.

## 7. Откат

- Сломанный релиз не перезаписываем: исправление → новый коммит в `main` → новый тег `vYYYY.MM.DD-HHMM` и новый GitHub Release.
- Старые GitHub Releases не удаляем (если политика канала позволяет); на лендинге можно вернуть ссылку на предыдущий manifest/релиз.
- Если релиз ещё не скачан/не проиндексирован и требуется удалить: `gh release delete <tag> --yes` + удаление тега — только по решению владельца, с записью в ledger/`EULA-RISK.md` при необходимости.

## 8. Скрипты npm (добавляются в корневой `package.json` отдельно)

Ожидаемые алиасы (в текущем дереве могут ещё отсутствовать):

```json
{
  "scripts": {
    "release": "node tools/release/build_release.mts",
    "release:version": "node tools/release/version.mts",
    "release:legal": "node tools/release/legal.mts",
    "test:release": "node --test tools/release/*.test.mts"
  }
}
```

До их добавления запускать напрямую через `node tools/release/<script>.mts`.
