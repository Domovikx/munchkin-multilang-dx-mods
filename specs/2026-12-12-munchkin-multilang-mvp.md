# Munchkin Multilang MVP — спека

- **Статус:** DRAFT
- **Дата:** 2026-12-12
- **Автор/владелец:** DomovikX
- **Связанные:** `docs/02-brd.md`, `docs/04-license.md`, `docs/05-sa.md`

## Зачем

Русскоязычный игрок Munchkin Digital не может играть на родном языке: официальная русская
таблица заполнена на 8,9 %, а существующий русификатор заменяет файлы игры и слетает после
каждого обновления. MVP должен дать полный русский текст в базе и DLC, не трогая файлы игры,
и пережить обновление Steam.

## Контракт (что именно делаем)

### 1. Репозиторий и инструменты

- Репозиторий `munchkin-multilang-dx-mods`: Rust workspace (`crates/mlx-l10n`, `crates/mlx-cli`),
  TS workspaces (`packages/core`, `apps/manager`), C# runtime (`runtime/MunchkinMultilang`).
- `npm install`, `npm run typecheck`, `npm test`, `cargo test --workspace` проходят на чистой машине.
- `mlx-cli` умеет:
  - `stats <file>` — JSON со статистикой таблицы;
  - `merge <base> <translation> [--out <file>]` — merge по стабильным ключам + отчёт;
  - `qa <base> <translation>` — JSON с issues, exit 2 при дефектах.
- Формат таблицы: `key=value`, UTF-8, LF, первый `#` — комментарий; значения могут содержать
  `=`, `{0}`, `[name]`, `<b>`, `<br>`, `\n`.

### 2. Runtime (C# BepInEx 6 IL2CPP)

- Плагин `MunchkinMultilang.dll` грузится BepInEx 6 IL2CPP.
- Harmony **postfix** на `UnityEngine.TextAsset.text` (getter).
- Для `ru_RU` подменяет значения из `languages/ru.txt`; `en_US` не трогает.
- Ключи и порядок строк сохраняются; неизвестные ключи игнорируются; отсутствующие — fallback на en.
- Health-check: лог `locale=ru_RU applied=N/M`, версия игры, версия мода.
- Файлы игры не меняются: `Munchkin.exe`, `GameAssembly.dll`, `resources.assets`, бандлы,
  `Localization/win/localization` остаются нетронутыми.

### 3. Перевод MVP

- Русский язык, база + DLC (Unnatural Axe, Clerical Errors, Pixels & Paper Promos, Pathfinder).
- 100 % переводимых строк, кроме `eula.*` и пустых `pathfinder.*.badstuff`.
- Глоссарий Munchkin (официальная русская настольная терминология), вычитка носителем.
- Никакой релизной строки без человеческой проверки; машинный перевод — только черновик.
- Релизные данные: `languages/ru.txt` = `key=translation`, без `en_US` и без ассетов игры.

### 4. Менеджер (Tauri 2 + React)

- Определяет папку игры (Steam-путь, `MUNCHKIN_DIR`, registry/libraryfolders — по возможности).
- Показывает buildid, версию мода, выбранный язык, покрытие, статус runtime.
- Устанавливает BepInEx + плагин + `languages/ru.txt`; проверяет sha256 из манифеста.
- Обновляет перевод по манифесту; удаляет только наши файлы; возвращает ваниль.
- Не требует админских прав; если папка игры защищена — понятная ошибка.
- MVP-менеджер может быть тонким: zip + README как fallback.

### 5. Манифест и обновление

- `manifest.json`: `schemaVersion`, `modVersion`, `gameBuildMin`, `gameBuildMax`, `languages`,
  `files[{path,sha256,size,url}]`.
- Несовпадение buildid/хэша → предупреждение, не установка.
- Обновление перевода не требует переустановки BepInEx/плагина.
- Офлайн: работает встроенная версия; сеть — только обновления.

### 6. Лицензии и дисклеймер

- `LICENSE` (MIT), `LICENSE-CONTENT` (CC BY-NC 4.0), `NOTICE-FANWORK.md`,
  `THIRD-PARTY-NOTICES.md`, `LICENSES/`, `CREDITS.md`, `SOURCE-OFFER.md`.
- В архиве — те же файлы; BepInEx/Doorstop LGPL-2.1, Il2CppInterop LGPL-3.0, Harmony MIT,
  .NET MIT + third-party notices.
- Нет ассетов игры, игровых шрифтов, полной `en_US`, платного доступа.

## Границы (out of scope)

- Полный перевод всех 10–14 языков — после MVP и решения по спросу.
- macOS/Linux/Steam Deck — после MVP.
- Автоматический машинный перевод в релиз — нет.
- Nexus-страница, Steam Workshop, лендинг — после MVP (Nexus-страницы игры пока нет).
- Публичный релиз до юридического решения владельца — нет.
- Озвучка, изменение игровой логики, сетевой слой, античит — нет.

## Приёмка (проверяемое)

1. `npm install && npm run typecheck && npm test` → exit 0.
2. `cargo test --workspace` → exit 0; `cargo run -p mlx-cli -- --help` → usage.
3. `mlx-cli stats <fixture>` → JSON с `keys/words/chars`; `merge` пишет файл; `qa` на дефектном
   fixture → exit 2.
4. `npm run build` собирает React; `cargo check` в `apps/manager/src-tauri` проходит (Windows).
5. На живой игре: установка → в меню выбран русский → ключевые экраны без английского/пустых/
   «тофу»; `applied=N/M` в логе; файлы игры не изменены (хэши до/после).
6. Steam «Проверить целостность» → мод либо работает, либо восстанавливается одной командой.
7. Онлайн-матч с ванильным клиентом → без краша/рассинхрона (минимум 2 матча).
8. Удаление → игра возвращается в ваниль; в папке игры нет наших файлов.
9. Архив содержит license-файлы, `key=translation`, ни одного игрового ассета; `7z t`/zip OK.
10. `NOTICE-FANWORK` содержит формулу SJG и trademark; `EULA-RISK` подписан владельцем.

## Влияние

- Новый репозиторий `munchkin-multilang-dx-mods`; GitHub Releases.
- `docs/` и `specs/` — источник истины по требованиям.
- Установка в папку игры: `BepInEx/`, `winhttp.dll`, `doorstop_config.ini`, `BepInEx/plugins/
MunchkinMultilang/`; никаких записей в `Munchkin_Data/`.
- Сайт/Steam guide/ZOG — витрины, не хостинг файлов.

## Риски и решения

- **IL2CPP-хук ломается при обновлении.** Версия игры в манифесте, health-check, fallback,
  быстрый релиз. Альтернатива — file-based режим; не выбираем из-за Steam integrity.
- **CDN игнорирует локальные файлы.** Хук на итоговый TextAsset; опциональная подмена
  `BroadcastingLocalizationURL` с бэкапом `game.cfg`.
- **Шрифты.** Сначала динамический fallback LiberationSans; свой OFL-шрифт — только если нужно.
- **Локали без Locale-ассета.** Спайк по инжекту; иначе отложить.
- **Юридический риск.** EULA/ToS запрещают; решение владельца, см. `EULA-RISK.md`.
- **Tauri/WebView2.** Проверить на чистой Windows 10/11; fallback — zip+README.

## Открытые вопросы

- [ ] Юридическое решение владельца: go / no-go.
- [ ] Extraction: UnityPy vs AssetRipper vs Rust-декодер.
- [ ] Публичный репозиторий/PO или приватный до релиза.
- [ ] Манифест: подпись Ed25519/minisign в MVP или Phase 2.
- [ ] Менеджер в MVP или zip+README.
- [ ] Запрашивать ли разрешение у Dire Wolf/SJG.

## История

- 2026-12-12 — DRAFT: контракт MVP, границы, приёмка.
