# E2E — сквозное тестирование Munchkin Multilang

Здесь живут **сценарии, прогоны и доказательства** E2E-проверок игры с нашим
плагином. Общий каталог сценариев/чек-листов — [`CASES.md`](CASES.md),
исторический чек-лист из ТЗ — [`docs/08-e2e.md`](../docs/08-e2e.md).

## Главные правила

- **Только безопасные режимы.** Для проверки переводов играем в **локальную
  игру с ИИ** (`Local Play` + AI-боты). Никакого `Online Play`, live-матчей,
  матчмейкинга, сетевых оппонентов, магазина/покупок.
- **Файлы игры не меняем.** Плагин и переводы живут только в
  `<game>/BepInEx/plugins/MunchkinMultilang/`. Артефакты тестов — в репозитории.
- **Скриншоты — сырые кадры окна** (`tools/e2e/cap_window.ps1`), без монтажа и
  правок текста.
- **Один прогон = одна папка** в [`runs/`](runs/) с датой и коротким слагом:
  `REPORT.md`, скрины по языкам, выдержки лога. Шаблон —
  [`templates/run-report.md`](templates/run-report.md).
- **Находки фиксируем, а не прячем:** проблемы переводов/UI/шрифтов идут в
  `REPORT.md` и (если не чинятся сразу) в [`bugs/`](../bugs/README.md).
- **Окружение:** Windows 11, игра 3440×1440 (DPI 125%), BepInEx
  6.0.0-be.793, плагин `runtime/MunchkinMultilang`. В скриптах клика
  координаты **логические** (физические / 1.25).

## Как переключать язык для прогона

Надёжнее задать локаль до запуска игры (затем перезапуск 35–45 с):

- реестр `HKCU\Software\Dire Wolf Digital\Munchkin` →
  `SavedLocale_h2388595624` = индекс enum минус 1:
  `en=0, pl=15, ru=17, ko=12, zh-CN=22, zh-TW=24, ja=25, cs=26, it=11, uk=35`;
- файл `<game>\BepInEx\config\com.domovikx.munchkinmultilang.cfg`:
  `Language = auto` (или код языка); для `be` обязательно `Language = be`
  и `SavedLocale=0`, т.к. Locale-ассета `be_BY` в игре нет.
- После запуска проверь лог `<game>\BepInEx\LogOutput.log`:
  `locale=<LOCALE> applied=...`, для CJK — `[font] global asset ready`,
  и всегда `[font-audit] locale=... missing=0`.

## Структура

```text
e2e/
  README.md              # этот файл: правила и как запускать
  CASES.md               # реестр E2E-кейсов (ID, статус, где смотреть)
  scenarios/             # подробные сценарии
    ai-match-translations.md
    language-switch.md
  runs/
    YYYY-MM-DD-<slug>/   # REPORT.md + скриншоты + логи прогона
  templates/
    run-report.md        # шаблон отчёта прогона
  tools/
    click.ps1            # клик по логическим координатам
    scroll2.ps1          # колесо мыши (с фокусом окна)
    drag.ps1             # протяжка (скроллбары)
```

Запуск/остановка игры и общие утилиты:

```powershell
Start-Process 'steam://rungameid/1722860'          # запуск (Steam)
taskkill /F /IM Munchkin.exe /T                    # остановка
powershell -ExecutionPolicy Bypass -File tools/e2e/cap_window.ps1 -Out tmp/shot.png
powershell -ExecutionPolicy Bypass -File e2e/tools/click.ps1 -X 2332 -Y 100
powershell -ExecutionPolicy Bypass -File e2e/tools/scroll2.ps1 -X 1400 -Y 620 -Delta -720 -Times 35
```

Автоматические (без игры) проверки:

```bash
npm run test:e2e:dry      # установка/хэши/удаление на временных папках
npm run fonts:audit       # покрытие глифов всех таблиц рантайм-шрифтами
```

## Что проверяем в игре

1. **Переводы в AI-матче** — скрины меню/локальной игры, лобби с ботами,
   стартовой руки, карт, промптов, боя, лога, конца хода; поиск тофу,
   обрезаний, английских/русских остатков, битых плейсхолдеров. Сценарий:
   [`scenarios/ai-match-translations.md`](scenarios/ai-match-translations.md).
2. **Живое переключение языка** — 3 переключения подряд + угловые случаи
   (наши языки и stock, `be`→English, CJK, возврат на русский). Сценарий:
   [`scenarios/language-switch.md`](scenarios/language-switch.md).
3. **Установка/целостность/логи** — `tools/e2e`, `docs/08-e2e.md`
   (Steam verify, удаление в ваниль, 10 сетевых матчей — отдельно и вручную).
