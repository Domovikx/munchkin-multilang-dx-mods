# Живой E2E релиза `v2026.12.19-0612` — удаление (включая менеджер) → чистая установка → запуск игры (2026-12-19)

- **Релиз:** [`v2026.12.19-0612`](https://github.com/Domovikx/munchkin-multilang-dx-mods/releases/tag/v2026.12.19-0612)
- **Что нового:** облегчённый портативный менеджер **3 825 152 Б (3.65 МиБ)** вместо
  6 484 480 Б (6.18 МиБ), **−2 658 304 Б / −41.0 %** (см. `docs/size-research.md`):
  менеджерские WOFF2-сабсеты шрифтов, WinHTTP/Schannel вместо reqwest+rustls на
  Windows, урезанные фичи Tauri; переработанная секция загрузки лендинга.
- **Игра:** Munchkin Digital, Steam App ID `1722860`, buildid `22202510`, версия `2.1.0`
- **Папка игры:** `C:\Program Files (x86)\Steam\steamapps\common\Munchkin Digital`
- **Метод:** только скрытый рабочий стол (`CreateDesktop`/`CreateProcess`), фокус
  рабочего стола владельца не трогался; UI менеджера — через WebView2 CDP
  (`WEBVIEW2_ADDITIONAL_BROWSER_ARGUMENTS=--remote-debugging-port=9335`).
- **Итог:** удаление через deep-link UI менеджера вернуло чистую ваниль; после
  удаления менеджера (exe + протокол + `%LOCALAPPDATA%` данные/кэш) чистая
  установка с GitHub прошла одним deep-link `install?lang=ru`, менеджер сам
  скачал payload через WinHTTP; игра запустилась с русским переводом,
  `locale=ru_RU applied=3065/3065`, `glyphs=291`, `font-audit missing=0`,
  `Error`/`Fatal` — 0, лишнего окна-консоли нет.

## 1. Ассеты релиза (скачано с GitHub)

`sha256sum -c SHA256SUMS.txt` — все три файла `OK`; `7z t main.7z` —
`Everything is Ok` (304 файла, 87 350 344 Б распакованных / 26 712 363 Б архив).

| Файл                                             |       Размер | SHA-256                                                            |
| ------------------------------------------------ | -----------: | ------------------------------------------------------------------ |
| `MunchkinMultilang-Manager-v2026.12.19-0612.exe` |  3 825 152 Б | `1794ba529df71e9288f4deb8143d3547241abacb4a3681eb34abaa0ca1e80fba` |
| `main.7z`                                        | 26 712 363 Б | `454afe775707a7bf8b395641426e7cb2c6ea5be699e0f409a993a8ec77f11a55` |
| `manifest.json`                                  |      4 160 Б | `7ac61e322e394cc3ab1a876b2cccd52a1a814988bad129df46a846819edb47ee` |

## 2. Удаление через UI менеджера (deep link)

- До удаления: установлен `v2026.12.18-1948` (`status-before` — 239 игровых
  файлов = baseline, [`hashcheck-before.json`](hashcheck-before.json)).
- Новый менеджер `v2026.12.19-0612` запущен с `munchkin-multilang://uninstall`
  на скрытом desktop; UI показал «Доступно обновление … установлена 1948» и
  открыл `ConfirmDialog` («Удалить мод из этой установки игры?»).
- Клик «Удалить мод» → статус «Не установлено», журнал «Мод удалён. Удалено: 5
  файлов».
- Папка игры: только ванильные файлы; `--status` →
  `installed=false, modVersion=null, runtimePresent=false`
  ([`status-after-uninstall.json`](status-after-uninstall.json));
  [`hashcheck-after-uninstall.json`](hashcheck-after-uninstall.json) —
  `checkedBaseFiles=239, changed=0, missing=0, addedOutsideMod=0`.

## 3. Удаление менеджера целиком

После удаления мода удалены:

- `C:\Users\Domo\Downloads\MunchkinMultilang-Manager-v2026.12.19-0612.exe`;
- ключ протокола `HKCU\Software\Classes\munchkin-multilang`;
- `%LOCALAPPDATA%\MunchkinMultilang` (кэш payload/манифеста);
- `%LOCALAPPDATA%\com.domovikx.munchkinmultilang` (данные WebView2 менеджера).

Проверено: в `Downloads` менеджера нет, ключ протокола отсутствует, каталоги
`%LOCALAPPDATA%` отсутствуют, процессов менеджера/игры нет.

## 4. Чистая установка с нуля

- Менеджер заново скачан с GitHub Release в
  `C:\Users\Domo\Downloads\MunchkinMultilang-Manager-v2026.12.19-0612.exe`
  (SHA-256 совпал с релизом).
- Запуск на скрытом desktop с `munchkin-multilang://install?lang=ru`:
  менеджер открыл UI, сам скачал `manifest.json` и `main.7z` (через WinHTTP,
  кэш был удалён) и установил 291 файл; UI:
  «В актуальном состоянии · установлена `v2026.12.19-0612`», язык `ru`,
  журнал «Установлено: 291 файлов» —
  [`manager-installed-0612-ru.png`](manager-installed-0612-ru.png).
- Протокол зарегистрирован на путь в `Downloads`:
  `"C:\Users\Domo\Downloads\MunchkinMultilang-Manager-v2026.12.19-0612.exe" "%1"`.
- `--status` → `installed=true, modVersion=v2026.12.19-0612, language=ru, 22 языка`
  ([`status-installed.json`](status-installed.json));
  `--verify` до первого запуска → `ok=true, checked=291, missing/modified/unlisted=[]`
  ([`verify-installed.json`](verify-installed.json)).
- [`hashcheck-after-install.json`](hashcheck-after-install.json) —
  `checkedBaseFiles=239, changed=0, missing=0, addedOutsideMod=0`.

## 5. Запуск игры и проверка перевода

Запуск `Munchkin.exe` на скрытом desktop с env `SteamAppId=1722860`,
`SteamGameId=1722860`, `SteamClientLaunch=1`, `-screen-fullscreen 0
-screen-width 1280 -screen-height 720`:

- окно `UnityWndClass | Munchkin | 1038x614`;
- `LogOutput.log` ([`LogOutput-0612-fresh-install.log`](LogOutput-0612-fresh-install.log)):
  - `[Info :Munchkin Multilang] game=Munchkin version=2.1.0 unity=2022.3.62f2`
  - `[Message: BepInEx] Chainloader startup complete`
  - `[Info :Munchkin Multilang] locale=ru_RU applied=3065/3065 base_keys=3135`
  - `[Info :Munchkin Multilang] [font] tmp asset ready: glyphs=291 (last batch +291) ...`
  - `[Info :Munchkin Multilang] [font-audit] locale=ru_ru chars=152 missing=0`
  - `Error`/`Fatal` — `0`; окон `ConsoleWindowClass` — `0`;
- свежий кадр главного меню на русском: [`01-main-menu-ru.jpg`](01-main-menu-ru.jpg).

После первого запуска BepInEx штатно разворачивает пресет `BepInEx.cfg`
(291 Б) в полный конфиг (7612 Б), сохраняя `[Logging.Console] Enabled = false`;
поэтому `--verify` после запуска показывает `modified: BepInEx/config/BepInEx.cfg`
([`verify-after-launch.json`](verify-after-launch.json)) — это ожидаемое
поведение BepInEx (как и в релизе 1948), проверка до запуска была `ok=true`.

## 6. Итоговое состояние

- Игра: установлен `v2026.12.19-0612`, язык `ru`, `runtimeLoaded=true`,
  `installManifestValid=true` ([`status-final-0612.json`](status-final-0612.json));
  [`hashcheck-final-0612.json`](hashcheck-final-0612.json) — 239 игровых файлов =
  baseline (`changed=0, missing=0, addedOutsideMod=0`).
- Менеджер: лежит в `C:\Users\Domo\Downloads\MunchkinMultilang-Manager-v2026.12.19-0612.exe`,
  протокол `munchkin-multilang://` зарегистрирован на него; процессов
  игры/менеджера не осталось.

## 7. Лендинг и проверки

- `scripts/site_data.mts --write` синхронизировал `site.generated.ts` на
  `v2026.12.19-0612` (manager `3 825 152` Б, `main.7z` `26 712 363` Б, sha256
  из опубликованного `manifest.json`).
- GitHub Pages workflow `50453755272` (`pages.yml`, run по `main`) — success
  (legal gate, build, deploy).
- Живой бандл `assets/index-DPItvKM6.js` содержит `v2026.12.19-0612`,
  `One-click install`, `Download main.7z`, `Verify download` и новый hint;
  старого `v2026.12.18-1948` в бандле нет. Ссылка на exe релиза отдаёт
  `302 → 200` и размер `3 825 152` Б.
- Проверки кода: `npm test` 160/160, `npm run e2e:site` 35/35,
  `npm run e2e:manager` 46/46, `cargo test --workspace`,
  `cargo test` в `apps/manager/src-tauri` — зелёные; `typecheck`, `lint`,
  `format:check` — чисто.

## 8. Лендинг: полировка дизайнером и ревью всего ленда (2026-12-19)

- Шаги менеджера переделаны в общий компонент `ManagerInstallSteps`: вертикальная
  rail-последовательность с номерными бейджами `1` (скачать) → стрелка → `2`
  (установить), primary/secondary иерархия, ручная установка — текстовая ссылка.
- Третий стат героя: `2 / Steps to install` (ru «Шага до установки»); убраны
  устаревшие «one-click» формулировки в лиде загрузки и заголовке карточки
  (теперь «Manager for Windows»).
- Полное ревью ленда: P0 нет; исправлены P1 (устаревшие one-click заявления,
  порядок шагов), P2 (тап-цели миниатюр 72 px, `h3` вместо `h4` в ручной
  инструкции, выравнивание кнопок/подсказки в карточке). Осталось на решение
  владельца: 49 неиспользуемых старых ключей локали (не рендерятся), можно
  добавить в hero пометку Windows/.exe, мелкая косметика формулировок.
- Деплой Pages run `50459748658`; живой бандл `assets/index-CjUG5axY.js`
  содержит `Steps to install`, новый лид и `manager-download`, без
  `one-click install` и с версией `v2026.12.19-0612`.
- Steam-тема: заголовок обновлён на
  `[2.1.0+] Full Munchkin Digital translation in 23 languages — free, 2-step install`
  (после правки тема снова временно на автопроверке — это норма, не пересоздавать).
