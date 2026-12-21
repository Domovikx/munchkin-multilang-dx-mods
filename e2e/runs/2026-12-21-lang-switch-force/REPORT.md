# E2E — force-language RU на базе en_US → BE (BUG-0020)

- **Статус:** PASS
- **Дата:** 2026-12-21
- **Сборка:** Munchkin Digital 2.1.0 (build 22202510), BepInEx 6.0.0-be.793, Munchkin Multilang (фикс BUG-0020)
- **Окружение:** скрытый desktop, окно 1038×614
- **Сценарий:** `e2e/scenarios/language-switch.md` шаг 0

## Конфигурация до запуска

- реестр `HKCU\Software\Dire Wolf Digital\Munchkin\SavedLocale_h2388595624 = 0` (`en_US`);
- `BepInEx/config/com.domovikx.munchkinmultilang.cfg`: `Language = ru`;
- в `BepInEx/plugins/_TestSwitch` — временный harness (не входит в релиз), который
  на 35-й секунде вызывает `Plugin.SetActiveLanguage("be")` +
  `RunChangeLocale(en_US)` — тот же путь, что и выбор «Беларуская» в дропдауне.

## Результат

- на старте: `locale=en_US applied=3065/3065 base_keys=3135` (overlay `ru`);
- после переключения:
  - `[font-audit] locale=be_by chars=168 missing=0`
  - **новый** `locale=en_US applied=3065/3065 base_keys=3135` (кэш промахнулся
    по смене таблицы и перемержил `en_US` с `be`);
  - `localizers refreshed: text=25 ... (run-change-locale)`;
- скрин `menu-after-switch.jpg`: весь видимый UI на белорусском —
  «Злучэнне спынілася падчас ініцыялізацыі. Магчымыя памылкі.» / «Пацвердзіць»;
- `Error`/`Fatal` в логе — 0.

## До/после

- До фикса: после `selected be -> en_US` новый `locale=en_US applied` не
  появлялся (кэш отдавал старый `en_US+ru`), UI оставался русским (скрин
  владельца в чате).
- После фикса: см. лог и скрин выше.

## Артефакты

- `e2e/runs/2026-12-21-lang-switch-force/menu-after-switch.jpg`
- `e2e/runs/2026-12-21-lang-switch-force/log-excerpt.txt`
- SelfTest: `dotnet run --project runtime/MunchkinMultilang.SelfTest` → `OK: 114 checks passed`

## Проверка всех языков подряд (2026-12-21)

- **Сценарий:** force-language `ru` на базе `en_US` → 23 переключения подряд:
  `be → ca → en → ru → zh-CN → ja → ko → pl → uk → it → cs → pt → pt-BR → sv →
nl → da → fi → he → fr → de → es → tr → be`.
- **Проверка:** после каждого переключения читается
  `Canis.utils.localization.L.Localize("settings.title")` и сравнивается со
  значением из текущей таблицы; дополнительно проверяется `fonts:audit` и
  отсутствие `Error`/`Fatal`.
- **Результат:** `TestSwitch DONE failed=0 switches=23` — **23/23 PASS**;
  `Error`/`Fatal` — 0; `[font-audit] ... missing=0` для всех языков.
  Лог: `all-locales-log-excerpt.txt`.
- Во время прогона также закрыты:
  - `TryCustomFont` не пересобирает 6.7M-строку на каждый merge (иначе
    `AccessViolationException` в `TmpFonts.AddChars` при быстром переключении);
  - BUG-0021: пересобран `NotoSerifSC.cjk.ttf` под 4 новых иероглифа zh-CN.
- SelfTest: `dotnet run --project runtime/MunchkinMultilang.SelfTest` →
  `OK: 114 checks passed` (`MergeCacheAllLocaleTransitions`: 22 кода → 22
  уникальные локали, 0 чужих merge на 22×21 переходах).
