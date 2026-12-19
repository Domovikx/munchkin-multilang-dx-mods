# Живая проверка релиза `v2026.12.18-1948` (и первый проход 0812) — установка, удаление и запуск игры (2026-12-18)

- **Спека:** [`specs/2026-12-18-boosty-steam-announce.md`](../../../specs/2026-12-18-boosty-steam-announce.md) (раздел 5)
- **Финальный релиз:** [`v2026.12.18-1948`](https://github.com/Domovikx/munchkin-multilang-dx-mods/releases/tag/v2026.12.18-1948)
  (исправления BUG-0013 — окно-консоль BepInEx и BUG-0014 — краш шрифта; см. раздел 5 ниже)
- **Первый проход:** [`v2026.12.18-0812`](https://github.com/Domovikx/munchkin-multilang-dx-mods/releases/tag/v2026.12.18-0812)
- **Игра:** Munchkin Digital, Steam App ID `1722860`, buildid `22202510`, версия `2.1.0` (`2.1.0.1303` в `Player.log`), Unity `2022.3.62f2`, Windows 11
- **Папка игры:** `C:\Program Files (x86)\Steam\steamapps\common\Munchkin Digital`
- **Метод:** скачанные с GitHub релизные ассеты → CLI-режим того же exe менеджера
  (`--status/--verify/--install/--uninstall`, окно не открывает) → запуск игры на
  **скрытом рабочем столе** (`CreateDesktop` + `CreateProcess`, `SW_SHOWNORMAL` на
  скрытом desktop — фокус рабочего стола владельца не отбирался). Для эмуляции
  запуска из Steam без клика по Steam выставлены штатные env-переменные Steam:
  `SteamAppId=1722860`, `SteamGameId=1722860`, `SteamClientLaunch=1`; без них
  игра сама пишет `Steam restart necessary, quitting application` и выходит (это
  штатное поведение `SteamAPI_RestartAppIfNecessary`, не дефект мода).
- **Итог:** блокеров нет. Удаление возвращает ваниль, хэши игровых файлов
  совпадают с baseline до/после; ручная установка из `main.7z` и установка
  менеджером с чистым кэшем (реальное скачивание с GitHub) проходят; игра
  запускается, плагин применяет перевод (`locale=ru_RU applied=3065/3065`),
  `[font-audit]` — `missing=0`, `Error`/`Fatal` в логе — 0. Свежий кадр
  главного меню на русском: [`01-main-menu-ru.jpg`](01-main-menu-ru.jpg).

## 1. Сводка шагов

| #   | Шаг                                       | Команда/действие                                                                                                                                                                                                                                | Результат                                                                                                                                                                                                                                                                                                                                                                                                                                            |
| --- | ----------------------------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| 1   | Скачивание ассетов релиза с GitHub        | `curl -L` для `MunchkinMultilang-Manager-v2026.12.18-0812.exe`, `main.7z`, `manifest.json`, `SHA256SUMS.txt`                                                                                                                                    | файлы скачаны, размеры и SHA-256 совпали с `SHA256SUMS.txt`                                                                                                                                                                                                                                                                                                                                                                                          |
| 2   | Целостность архива                        | `7z t main.7z`; листинг + поиск запрещённых файлов                                                                                                                                                                                              | `Everything is Ok`; 9 папок + 303 файла, 87 350 053 Б распакованных / 26 713 826 Б архив; запрещённых `.exe/.cmd/.ps1/.bat`, `Munchkin_Data`, `Munchkin.exe`, `GameAssembly.dll`, `en_US`/`en.txt` нет; лицензии/нотисы на месте                                                                                                                                                                                                                     |
| 3   | Живые ссылки                              | HTTP-запросы к лендингу, тегу релиза и всем 4 ассетам                                                                                                                                                                                           | все отвечают 2xx (206 на range-запрос `-r 0-0`), редиректы ведут на те же файлы                                                                                                                                                                                                                                                                                                                                                                      |
| 4   | Baseline до удаления                      | `node tmp/e2e/live-verify/hashcheck.mjs` (сверка с `tmp/e2e/hashes-before.json` от 2026-12-12, 239 игровых файлов, исключая наши пути/лицензии)                                                                                                 | `changed=0, missing=0, addedOutsideMod=0`                                                                                                                                                                                                                                                                                                                                                                                                            |
| 5   | `--uninstall --purge --dry-run`           | план удаления                                                                                                                                                                                                                                   | план: plugin folder, `BepInEx`, `dotnet`, `winhttp.dll`, `doorstop_config.ini`; ФС не изменена                                                                                                                                                                                                                                                                                                                                                       |
| 6   | `--uninstall --purge`                     | реальное удаление                                                                                                                                                                                                                               | exit 0; удалены `BepInEx/plugins/MunchkinMultilang`, `BepInEx`, `dotnet`, `winhttp.dll`, `doorstop_config.ini` (см. [`uninstall-purge.json`](uninstall-purge.json))                                                                                                                                                                                                                                                                                  |
| 7   | Уборка residue прототипа                  | вручную удалены `.doorstop_version` (5 Б) и `changelog.txt` (6154 Б)                                                                                                                                                                            | это остатки самого первого ручного распаковывания BepInEx 6 (идентичны `tmp/bepinex/ext/.doorstop_version` и `changelog.txt`), в `main.7z` и в установке менеджера их нет; без них папка игры = чистая ваниль                                                                                                                                                                                                                                        |
| 8   | Статус после удаления                     | `--status` → [`status-vanilla.json`](status-vanilla.json)                                                                                                                                                                                       | `installed=false`, `modVersion=null`, `runtimePresent=false`; в папке игры нет `BepInEx/`, `dotnet/`, `winhttp.dll`, `doorstop_config.ini`                                                                                                                                                                                                                                                                                                           |
| 9   | Хэши после удаления                       | `hashcheck.mjs`                                                                                                                                                                                                                                 | `changed=0, missing=0, addedOutsideMod=0` — игровые файлы не тронуты                                                                                                                                                                                                                                                                                                                                                                                 |
| 10  | Ручная установка из `main.7z`             | `7z x main.7z` → копирование всего содержимого в папку игры (как в шагах лендинга); `BepInEx/config/com.domovikx.munchkinmultilang.cfg`: `Language = ru` (эквивалент выбора русского в игре; сам выбор в игре проверен прошлыми live-прогонами) | файлы на месте: `BepInEx/`, `dotnet/`, `winhttp.dll`, `doorstop_config.ini`, `MunchkinMultilang.dll` + 22 таблицы; игра запущена на скрытом desktop                                                                                                                                                                                                                                                                                                  |
| 11  | Лог ручного запуска                       | [`LogOutput-manual-ru.log`](LogOutput-manual-ru.log)                                                                                                                                                                                            | `game=Munchkin version=2.1.0 unity=2022.3.62f2`; `Chainloader startup complete`; `locale=ru_RU applied=3065/3065 base_keys=3135`; `[font-audit] locale=ru_ru chars=152 missing=0`; `Error`/`Fatal` — 0; процесс прожил 60 с до принудительной остановки, `Player.log` дошёл до `Got catalog response`                                                                                                                                                |
| 12  | Уборка ручной установки                   | вручную удалены `BepInEx`, `dotnet`, `LICENSES`, `winhttp.dll`, `doorstop_config.ini`, `LICENSE`, `LICENSE-CONTENT`, `NOTICE-FANWORK.md`, `SOURCE-OFFER.md`, `THIRD-PARTY-NOTICES.md`                                                           | `--status` → `installed=false`; `hashcheck` → `changed=0, missing=0, addedOutsideMod=0`                                                                                                                                                                                                                                                                                                                                                              |
| 13  | Установка менеджером (как у пользователя) | `MunchkinMultilang-Manager-v2026.12.18-0812.exe --install --language ru --cache-dir <пустой tmp-кэш>`                                                                                                                                           | exit 0; менеджер сам скачал `manifest.json` и `main.7z` (26 713 826 Б) с GitHub; `copied=290`, `warnings=[]`; лицензии/нотисы вне whitelist пропущены (`skipped`, ожидаемо); `config language set to ru`                                                                                                                                                                                                                                             |
| 14  | Проверка установки                        | `--verify`, `--status` → [`verify-manager.json`](verify-manager.json), [`status-installed-manager.json`](status-installed-manager.json)                                                                                                         | `verify`: `ok=true`, `checked=290`, `missing/modified/unlisted=[]`; `status`: `installed=true`, `modVersion=v2026.12.18-0812`, `language=ru`, 22 языка в `installedLanguages`, `installManifestValid=true`, `runtimePresent=true`; staging/backup вне `BepInEx/plugins` не найдены                                                                                                                                                                   |
| 15  | Хэши после установки менеджером           | `hashcheck.mjs`                                                                                                                                                                                                                                 | `changed=0, missing=0, addedOutsideMod=0`                                                                                                                                                                                                                                                                                                                                                                                                            |
| 16  | Запуск игры после установки менеджером    | скрытый desktop, окно `Munchkin` 1038×614, ожидание 65 с, снимок `PrintWindow`, затем остановка процесса                                                                                                                                        | лог [`LogOutput-manager-install-ru.log`](LogOutput-manager-install-ru.log): `locale=ru_RU applied=3065/3065`, `[font-audit] … missing=0`, `Error`/`Fatal` — 0; `Player.log` без `Steam restart necessary`, есть `GameInit` и `Got catalog response`; свежий кадр [`01-main-menu-ru.jpg`](01-main-menu-ru.jpg) (обрезан только заголовок окна, масштаб 1280×720) — русское главное меню: «Обучение / Локальная игра / Сетевая игра / Магазин / Выйти» |
| 17  | Итоговое состояние                        | `--status` → [`status-final.json`](status-final.json); `--verify`; `hashcheck.mjs`                                                                                                                                                              | `installed=true`, `language=ru`, `runtimeLoaded=true`, `installManifestValid=true`; `verify ok=true (290)`; `changed=0, missing=0, addedOutsideMod=0`; игра оставлена с установленным релизом `v2026.12.18-0812` (ru); процессов Munchkin/менеджера нет; протокол `munchkin-multilang://` указывает на `tmp/e2e/manager/release/MunchkinMultilang-Manager-v2026.12.18-0812.exe`                                                                      |

## 2. Хэши ассетов (скачано с GitHub 2026-12-18)

| Файл                                             |       Размер | SHA-256 (факт = `SHA256SUMS.txt`)                                  |
| ------------------------------------------------ | -----------: | ------------------------------------------------------------------ |
| `MunchkinMultilang-Manager-v2026.12.18-0812.exe` |  6 484 480 Б | `fa13b8373fee5531769da72f3d6ffc071dabb95f08eb12e9f4e50cc228bb683c` |
| `main.7z`                                        | 26 713 826 Б | `f235c9866904b634794e0ac4299426b6a51a734b8fc92ec13a1fd0ce3cb4c0a0` |
| `manifest.json`                                  |      4 382 Б | `345dbe01787fb19ffcc5ea0bc328855231dd208ab2dcdafe7a92cb2a7b877f6f` |

`SHA256SUMS.txt` сам проверен побайтово по выгрузке из релиза; `manifest.json`
указывает `tag=v2026.12.18-0812`, `gameBuildMin/Max=22202510`, тот же
`mainArchive.sha256` и `manager.asset` текущего релиза.

## 3. Выдержки логов

Ручная установка (`LogOutput-manual-ru.log`):

```text
[Info   :Munchkin Multilang] game=Munchkin version=2.1.0 unity=2022.3.62f2
[Message:   BepInEx] Chainloader startup complete
[Info   :Munchkin Multilang] locale=ru_RU applied=3065/3065 base_keys=3135
[Info   :Munchkin Multilang] [font-audit] locale=ru_ru chars=152 missing=0
```

Установка менеджером (`LogOutput-manager-install-ru.log`): те же ключевые
строки (`Chainloader startup complete`, `locale=ru_RU applied=3065/3065`,
`[font-audit] … missing=0`), `Error`/`Fatal` — 0. `Player.log` обеих сессий:
`GameInit: Client: kin Version: 2.1.0.1303`, `Got catalog response: …`; в
успешных запусках (со Steam env) нет `Steam restart necessary`.

## 4. Замечания и что осталось за рамками

- **Уборка residue прототипа.** `.doorstop_version` и `changelog.txt` в папке
  игры остались от ручной распаковки BepInEx 6 при prototyping (13.12), а не от
  `main.7z`/менеджера: в архиве их нет, менеджер их не создаёт. После проверки
  удалены вручную; в отчёте это явно отмечено, чтобы «ваниль» была честной.
- **Лицензии при ручной установке.** Лендинг говорит «распаковать всё в папку
  игры» — вместе с `BepInEx/`, `dotnet/`, `winhttp.dll`, `doorstop_config.ini`
  в папку попадают `LICENSE`, `LICENSE-CONTENT`, `LICENSES/`, `NOTICE-FANWORK.md`,
  `SOURCE-OFFER.md`, `THIRD-PARTY-NOTICES.md`. На игру они не влияют; в
  Steam-гайд (раздел «Как удалить») добавлено, что их можно удалить вручную.
  Менеджер эти файлы в игру не копирует (whitelist), это ожидаемо.
- **Запуск игры без фокуса.** Игра запускалась на скрытом desktop с окном
  `SW_SHOWNORMAL` (фокус рабочего стола владельца не переключался) и env-переменными
  Steam; без env игра штатно выходит с `Steam restart necessary` (запуск не через
  Steam). Реальный пользователь запускает из Steam (или кнопкой «Играть» в
  менеджере — `steam://rungameid/1722860`); CLI-установка/удаление использует тот
  же Rust-код, что и кнопки GUI. GUI-клики менеджера и deep-link в этом прогоне
  не перепроверялись (покрыты mock E2E `npm run e2e:manager`, 46 тестов, и
  предыдущей живой проверкой протокола).
- **Что не входит:** Steam «Проверить целостность» (ручной шаг владельца, описан
  в FAQ), 10 сетевых матчей с ванильным клиентом (E2E-14, ручной гейт), ручное
  переключение языка кликами в этом прогоне (живое переключение и 23 языка
  подтверждены прошлыми live-прогонами и скриншотами `docs/e2e/`,
  `apps/site/public/docs/`).
- **Воспроизводимость.** Скрипты/логи прогона — в `tmp/e2e/live-verify/`
  (не коммитятся): `hashcheck.mjs`, `launch_hidden.ps1`, `assets/`, `logs/`,
  `shots/manager-installed-ru.png`. В этом каталоге сохранены копии
  доказательств: логи, статусы, `uninstall-purge.json`, `verify-manager.json`,
  свежий кадр `01-main-menu-ru.jpg`.

## 5. Ре-верификация `v2026.12.18-1948` (после BUG-0013 / BUG-0014)

Первый проход 0812 выявил два дефекта: лишнее окно-консоль BepInEx (BUG-0013) и
периодический краш `0xC0000005` в `coreclr.dll` при предзагрузке динамического
шрифта (BUG-0014, 3 падения из 6 запусков). В 1948 исправлено:
`TmpFonts.AddChars` дедуплицирует символы до обращения к IL2CPP-словарю; в
payload добавлен пресет `runtime/BepInEx.cfg` → `BepInEx/config/BepInEx.cfg`
(`[Logging.Console] Enabled = false`, `[Logging.Disk] Enabled = true`).

| #   | Шаг                               | Команда/действие                                                                                                             | Результат                                                                                                                                                                                                                                                                                                                                                                              |
| --- | --------------------------------- | ---------------------------------------------------------------------------------------------------------------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| 1   | Ассеты 1948 с GitHub              | `curl -L` 4 файлов релиза                                                                                                    | SHA-256 = `SHA256SUMS.txt`: `main.7z` `e8d87c7053cba1792e8d8725ee083b37823a0b116d935a632cbf08b6555b262e` (26 714 808 Б), менеджер `fe298fb0c62a948023cf5c629ba2737a4c1d2179a0292578e1a53ce6df73d62e` (6 484 480 Б), `manifest.json` `5a04a70f77adbd3527dba3fe06e37e71f0a56b93082b76bfa144f114bf740582` (4 160 Б)                                                                       |
| 2   | Обновление с 0812 менеджером 1948 | `--update --language ru --cache-dir <пустой Temp-кэш>` → [`update-1948.json`](update-1948.json)                              | exit 0; `tag=v2026.12.18-1948`; скачан новый `main.7z` с GitHub; `copied=BepInEx/config/BepInEx.cfg`, `updated=MunchkinMultilang.dll + version.txt`, 288 unchanged, `warnings=[]`                                                                                                                                                                                                      |
| 3   | Проверка после обновления         | `--verify` → [`verify-1948.json`](verify-1948.json); `--status` → [`status-installed-1948.json`](status-installed-1948.json) | `ok=true`, `checked=291`, `missing/modified/unlisted=[]`; `modVersion=v2026.12.18-1948`, `language=ru`, 22 языка, `installManifestValid=true`                                                                                                                                                                                                                                          |
| 4   | Пресет конфига                    | чтение `BepInEx/config/BepInEx.cfg` до запуска                                                                               | 291 Б пресет: `[Logging.Console] Enabled = false`, `[Logging.Disk] Enabled = true`                                                                                                                                                                                                                                                                                                     |
| 5   | Запуск игры из 1948               | скрытый desktop, окно 1038×614, ожидание 25 с, снимок `PrintWindow`, остановка                                               | окно только `UnityWndClass \| Munchkin`; `ConsoleWindowClass` отсутствует (`console_window_lines=0`); [`LogOutput-1948.log`](LogOutput-1948.log): `Chainloader startup complete`, `locale=ru_RU applied=3065/3065`, `tmp asset ready: glyphs=291`, `font-audit locale=ru_ru chars=152 missing=0`, `Error`/`Fatal` — 0; свежий кадр [`01-main-menu-ru.jpg`](01-main-menu-ru.jpg) (1948) |
| 6   | Стабильность (10 запусков)        | 10 × скрытый desktop, 10 с на запуск                                                                                         | **10/10 OK**, 0 крашей, 0 окон-консолей, 10/10 `glyphs=291`                                                                                                                                                                                                                                                                                                                            |
| 7   | Итоговое состояние                | `--status` → [`status-final-1948.json`](status-final-1948.json); `hashcheck.mjs`                                             | установлен 1948 (ru), `runtimeLoaded=true`, `installManifestValid=true`; 239 игровых файлов = baseline (`changed=0, missing=0, addedOutsideMod=0`); после запуска BepInEx развернул пресет в полный `BepInEx.cfg` (7612 Б) с `Enabled = false`                                                                                                                                         |

Примечание: повторные попытки `--update` с кэшем внутри `tmp/` репозитория
падали на `move payload-v2026.12.18-1948: Отказано в доступе (os error 5)`
(похоже на блокировку/сканер в рабочей папке); с кэшем в
`%LOCALAPPDATA%\Temp` и в штатном `%LOCALAPPDATA%\MunchkinMultilang` обновление
проходит. Реальный пользователь использует штатный кэш `%LOCALAPPDATA%`.

Первый проход 0812 и его артефакты (`LogOutput-manual-ru.log`,
`LogOutput-manager-install-ru.log`, `status-*.json`, `verify-manager.json`,
`uninstall-purge.json`) сохранены выше как история; финальный статус — 1948.

## 6. Реальный UI-путь «удалить → установить» через диплинки (2026-12-19)

Проверен реальный exe менеджера `MunchkinMultilang-Manager-v2026.12.18-1948.exe`
из `C:\Users\Domo\Downloads` (тот же путь, что в `HKCU\Software\Classes\munchkin-multilang`),
запущенный на скрытом desktop с аргументом-диплинком; UI Tauri/WebView2 управлялся
через `WEBVIEW2_ADDITIONAL_BROWSER_ARGUMENTS=--remote-debugging-port=9335` и
Playwright `connectOverCDP` (фокус рабочего стола владельца не трогался).

- **Причина жалобы «Установить перевод не работает»:** ключ протокола указывал на
  `C:\Users\Domo\Downloads\MunchkinMultilang-Manager-v2026.12.18-1948.exe`, а
  файла там не было (портативный exe был перемещён/удалён). Файл восстановлен из
  релиза (sha256 совпадает), лендинг дополнительно получил фолбэк: если обработчик
  протокола не открыл приложение / сломан, после возврата фокуса или через 1.6 с
  автоматически скачивается менеджер (`fix(site): fall back ...`, `c8b6bc5`).
- **Удаление через диплинк:** запуск exe с `munchkin-multilang://uninstall` →
  открылся реальный `ConfirmDialog` («Удалить мод из этой установки игры?») →
  клик «Удалить мод» → статус «Не установлено», журнал «Мод удалён»; папка игры
  очищена до ванильных файлов (`BepInEx/`, `dotnet/`, `winhttp.dll`,
  `doorstop_config.ini` удалены), CLI `--status` → `installed=false`.
  Скриншоты: [`manager-confirm-uninstall-ru.png`](manager-confirm-uninstall-ru.png),
  [`manager-uninstalled-ru.png`](manager-uninstalled-ru.png).
- **Установка через диплинк:** запуск exe с `munchkin-multilang://install?lang=ru`
  → установка запустилась автоматически, реальный UI показал «В актуальном
  состоянии», «Установлено: 291 файлов», язык `ru`, версия `v2026.12.18-1948`:
  [`manager-installed-1948-real-ui.png`](manager-installed-1948-real-ui.png).
  CLI `--verify` → `ok=true`, 291 файл, без missing/modified; `--status` →
  установлен 1948, `ru`, 22 языка.
- **Запуск игры после переустановки:** первый запуск после свежей установки
  занял больше времени (BepInEx заново генерировал interop; ранний запуск с
  ожиданием 25 с был прерван — это не дефект, в гайде уже написано «первый
  запуск 1–2 минуты»); повторный запуск с ожиданием 110 с дошёл до окна
  `Munchkin`, лог [`LogOutput-1948-after-ui-reinstall.log`](LogOutput-1948-after-ui-reinstall.log):
  `Chainloader startup complete`, `locale=ru_RU applied=3065/3065`,
  `tmp asset ready: glyphs=291`, `font-audit missing=0`, `Error`/`Fatal` — 0,
  окно-консоль отсутствует; свежий кадр [`01-main-menu-ru.jpg`](01-main-menu-ru.jpg)
  переснят после переустановки.
- **Итог:** игра оставлена с установленным 1948 (ru), `--verify` ok (291),
  239 игровых файлов = baseline, процессы игры/менеджера не запущены.
  Статусы: [`status-final-after-ui-flow.json`](status-final-after-ui-flow.json),
  [`verify-final-after-ui-flow.json`](verify-final-after-ui-flow.json).
