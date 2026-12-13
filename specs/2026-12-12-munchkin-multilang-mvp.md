# Munchkin Multilang MVP — спека

- **Статус:** IMPLEMENTING (RU translation + runtime/manager source done; live E2E pending)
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
- Устанавливает BepInEx + плагин + `languages/ru.txt`; проверяет хэши файлов из локального
  manifest/фикстуры (автообновление — Phase 2).
- Удаляет только наши файлы; возвращает ваниль.
- Не требует админских прав; если папка игры защищена — понятная ошибка.
- MVP-менеджер тонкий; zip + README — fallback.

### 5. Манифест и обновление (Phase 2, не MVP)

- MVP: ручная установка/замена наших файлов; автообновление не входит.
- Phase 2: `manifest.json` (`schemaVersion`, `modVersion`, `gameBuildMin/Max`, `languages`,
  `files[{path,sha256,size,url}]`), проверка buildid/хэша, обновление без переустановки BepInEx,
  офлайн-fallback. Подпись — Phase 2+.
- Несовпадение buildid/хэша → предупреждение, не установка.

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
- Автообновление по манифесту, подпись Ed25519/minisign, сборка релизного архива — Phase 2.
- Озвучка, изменение игровой логики, сетевой слой, античит — нет.

## Прототип-гейты (до полного перевода)

- **P0 — hook/CDN:** на buildid `22202510` hook `TextAsset.text` применяет ru-строки и с сетью, и
  без; лог `locale=ru_RU applied=N/M`. Если CDN-версия не перехватывается — остановиться и
  пересмотреть архитектуру, не править `game.cfg` в MVP.
- **P1 — шрифты:** RU рендерится без «тофу»; фактическая цепочка Caslon → Noto JP даёт Thin,
  поэтому спайк: добавить игровой `LiberationSans SDF - Fallback` в `TMP_Settings.fallbackFontAssets`
  перед Noto (RU/PL/CS). Если `Resources.Load`/Addressables не сработает — свой OFL
  `TMP_FontAsset`. PL/CS — диакритика; ZH/KO — отдельные гейты и OFL Noto SC/KR; TR покрыт Caslon.
- **P2 — Steam verify:** после «Проверить целостность» мод работает или восстанавливается
  документированной командой; `winhttp.dll` не удалён.
- **P3 — DLC:** база + все 4 DLC доступны для теста; если DLC не куплены — зафиксировать
  ограничение и не обещать полное покрытие.

## Приёмка (проверяемое)

1. `npm install && npm run typecheck && npm test` → exit 0.
2. `cargo test --workspace` → exit 0; `cargo run -p mlx-cli -- --help` → usage.
3. `cargo run -p mlx-cli -- stats crates/mlx-l10n/tests/fixtures/en_sample.txt` → JSON;
   `merge ... --out <tmp>` пишет файл; `qa` на фикстуре с дефектом → exit 2. Фикстуры
   синтетические, не игровой текст.
4. `npm run build` собирает React; `cargo test`/`cargo check` в `apps/manager/src-tauri` зелёные
   (21 тест на temp-папках: install/dry-run/uninstall/purge/чужие плагины); `detect_game` на
   установленной игре отдаёт path+buildid, на отсутствующей — `detected=false` без падения; при
   buildid ≠ `22202510` UI показывает предупреждение; `Munchkin_Data` не меняется.
5. На живой игре: установка → в меню выбран русский → экраны «главное меню», «карта в руке»,
   «бой», «настройки», «обучение» без английского/пустых/«тофу»; скриншоты в `tmp/shots/`;
   `applied=N/M` в логе; хэши файлов игры до/после совпадают.
6. Steam «Проверить целостность» → мод работает или восстанавливается командой из `README-INSTALL`.
7. 10 онлайн-матчей с ванильным клиентом → без краша/рассинхрона (BR-F-09).
8. Удаление → игра возвращается в ваниль; в папке игры нет наших файлов.
9. Архив (Phase 2) содержит license-файлы, `key=translation`, ни одного игрового ассета;
   `7z t`/zip OK. В MVP достаточно zip-раскладки без автообновления.
10. `NOTICE-FANWORK` содержит формулу SJG и trademark; `EULA-RISK` содержит дату и решение
    владельца (формат: `YYYY-MM-DD — GO/NO-GO — кто`).
11. Повторный getter того же `TextAsset` не перемерживает таблицу (cache hit); старт/память/FPS —
    в пределах BR-NF-02 (≤10 с после первого запуска, ≤150 МБ, ≤5 % FPS).

## Влияние

- Новый репозиторий `munchkin-multilang-dx-mods`; GitHub Releases.
- `docs/` и `specs/` — источник истины по требованиям.
- Установка в папку игры: `BepInEx/`, `dotnet/`, `winhttp.dll`, `doorstop_config.ini`, `BepInEx/plugins/
MunchkinMultilang/`; никаких записей в `Munchkin_Data/`.
- Сайт/Steam guide/ZOG — витрины, не хостинг файлов.

## Риски и решения

- **IL2CPP-хук ломается при обновлении.** Health-check + buildid из appmanifest в менеджере,
  fallback на английский, быстрый релиз; манифест/автообновление — Phase 2. Альтернатива —
  file-based режим; не выбираем из-за Steam integrity.
- **CDN игнорирует локальные файлы.** Гипотеза: hook на итоговый TextAsset срабатывает и для
  CDN-версии; проверяется гейтом P0. `game.cfg` в MVP не трогаем; если не подтвердится — отдельная
  спека с исключением из BR-F-03 и rollback.
- **Шрифты.** Сначала динамический fallback LiberationSans; свой OFL-шрифт — только если нужно.
- **Локали без Locale-ассета.** Спайк по инжекту; иначе отложить.
- **Юридический риск.** EULA/ToS запрещают; решение владельца, см. `EULA-RISK.md`.
- **Tauri/WebView2.** Проверить на чистой Windows 10/11; fallback — zip+README.

## Открытые вопросы

- [ ] Юридическое решение владельца: go / no-go (единственный источник — BRD §14 + `EULA-RISK.md`).
- [ ] Extraction: UnityPy vs AssetRipper vs Rust-декодер.
- [ ] Публичный репозиторий/PO или приватный до релиза.
- [ ] Манифест/подпись/автообновление — Phase 2; в MVP только ручная установка/замена файлов.
- [x] Менеджер в MVP — тонкий (detect/status/install zip); zip+README — fallback.
- [ ] Запрашивать ли разрешение у Dire Wolf/SJG.

## История

- 2026-12-12 — DRAFT: контракт MVP, границы, приёмка.
- 2026-12-12 — IMPLEMENTING: RU translation 3 065/3 065, `po-qa` 0, `languages/ru.txt` compiled; runtime/manager source + tests; live E2E, human review and release packaging pending.
