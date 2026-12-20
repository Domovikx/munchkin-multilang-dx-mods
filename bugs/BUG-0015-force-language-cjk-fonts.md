# BUG-0015 — Китайский (и любой CJK) перевод в «квадратиках» при force-языке на английской базе игры

- **Статус:** FIXED (проверено на чистой Steam-установке: `zh-CN`, меню без тофу; релиз `v2026.12.20-1648`)
- **Серьёзность:** critical / blocker
- **Приоритет:** P0
- **Область:** runtime, подключение CJK-шрифтов (`runtime/MunchkinMultilang/Plugin.cs`)
- **Дата:** 2026-12-20
- **Найдено:** саб-агент в роли свежего китайского пользователя (zh-CN), E2E с чистой Steam-установки
- **Окружение:** Windows 11, Munchkin Digital 2.1.0, buildid 22202510, чистая установка (базовая локаль игры `en_US`)

## Что видно

Лендинг и менеджер на китайском работают, установка `zh-CN` проходит, в игре перевод
применяется (`locale=en_US applied=3069/3069`), но в главном меню часть иероглифов —
пустые квадратики: `本地游□`, `□上游□` вместо `本地游戏`, `线上游戏`.

Лог `BepInEx/LogOutput.log`:

```text
[Info   :Munchkin Multilang] locale=en_US applied=3069/3069 base_keys=3135
[Info   :Munchkin Multilang] [font] tmp asset ready: glyphs=291 ... chain=MM Alegreya, NotoSansJP...,
[Warning:Munchkin Multilang] [font-audit] locale=en_us chars=1849 missing=1759 ...
```

`NotoSerifSC.cjk.ttf` в цепочке отсутствует, хотя файл лежит в `fonts/`.

## Причина

При чистой установке базовая локаль игры — `en_US`. Менеджер пишет `Language = zh-CN`,
plugin работает в force-language режиме: `GetTable("en_US")` возвращает китайскую таблицу,
но `EnsureLocaleFonts` выбирал CJK-шрифт по имени TextAsset (`en_US`), а не по реально
показанной таблице (`zh-CN`). `CjkFontsForLocale("en_US")` возвращал `null`, поэтому
`NotoSerifSC.cjk.ttf` не собирался и не ставился в глобальный fallback — отсюда тофу.
На русской локали баг не проявлялся: `Alegreya` покрывает кириллицу.

## Правка

- `LocaleCatalog.EffectiveFontLocale(forcedLocale, baseLocale)` — единый выбор локали
  шрифтов: force-язык важнее базовой локали игры.
- `Plugin.EnsureLocaleFonts` использует `EffectiveFontLocale(ForcedLocale, localeName)` и
  для подключения CJK-шрифта, и для `font-audit`.
- `Plugin.SetActiveLanguage` (переключение языка из игрового дропдауна) сразу подключает
  шрифты для выбранного языка, не дожидаясь повторного merge TextAsset.
- `MunchkinMultilang.SelfTest`: проверка `EffectiveFontLocale("zh-CN", "en_US") == "zh_cn"`.

## Проверка

- До правки: `[font-audit] locale=en_us missing=1759`, меню `本地游□` / `□上游□` (2 запуска).
- После правки на чистой Steam-базе с `Language = zh-CN`:
  - `[font] global asset ready: 'MM NotoSerifSC.cjk' glyphs=1766 file=NotoSerifSC.cjk.ttf`
  - `[font-audit] locale=zh_cn chars=1849 missing=0`
  - скриншот главного меню: `新手教程`, `本地游戏`, `线上游戏`, `商店`, `退出` — все иероглифы на месте;
  - `Error`/`Fatal` — 0.
- `dotnet run --project runtime/MunchkinMultilang.SelfTest` — 84 checks passed.

## Кайдзен

- Готча: «force-language меняет только текст, а шрифты выбираются по базовой локали» —
  теперь выбор шрифта вынесен в чистую функцию и покрыт SelfTest; при добавлении новых
  скриптовых шрифтов проверять force-режим на чистой установке (`en_US` база).
- P1-хвосты китайской таблицы (смесь традиционных иероглифов и несколько английских строк)
  вынесены в отдельную задачу/баг-карточку, не смешивать с P0-фиксом шрифтов.
