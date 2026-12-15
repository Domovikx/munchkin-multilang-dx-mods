# E2E — живое переключение языка — 2026-12-15

- **Статус:** PASS
- **Языки:** RU → BE → stock English → RU, затем RU → stock French → RU, RU → BE → JA
- **Режим:** настройки игры, без сети/AI-матча (переключение UI)
- **Сборка:** Munchkin Multilang 0.1.0, BepInEx 6.0.0-be.793
- **Скрины:** `shots/final01…final07`; полный лог — `logs-session1.log`

## Результаты

| Шаг                         | Что проверено                                | Результат                                                             | Доказательства                                                               |
| --------------------------- | -------------------------------------------- | --------------------------------------------------------------------- | ---------------------------------------------------------------------------- |
| RU → BE                     | панель настроек, фон, caption, флаги         | PASS: всё белорусское, флаги цветные, `localizers refreshed: text=95` | `final03-switch1-be.jpg`, лог                                                |
| BE → stock English          | угловой случай `SavedLocale=en_US` + overlay | PASS: overlay снят, принудительный reload en_US, полный английский UI | `final04-switch2-en.jpg`, `extra locales: forcing stock locale reload en_US` |
| English → RU                | возврат на наш язык                          | PASS: полный русский UI, панель обновлена                             | `final05-switch3-ru.jpg`                                                     |
| RU → stock French → RU      | stock-локаль после overlay                   | PASS: fr_FR загружен, localizers refreshed, возврат на RU             | `11-switch4-stock-fr.jpg`, `12-fr-to-ru.jpg`, лог                            |
| RU → BE → JA                | CJK live switch                              | PASS: глобальный CJK-ассет собран, тофу нет, панель японская          | `final06-ru-to-be.jpg`, `final07-be-to-ja.jpg`, лог                          |
| Флаги после 3+ переключений | BUG-0003                                     | PASS: цветные, белых квадратов нет                                    | все final-скрины                                                             |

## Лог (ключевые строки)

```text
localizers refreshed: text=95 ... (run-change-locale)
extra locales: stock locale selected; overlay cleared
extra locales: forcing stock locale reload en_US
extra locales: selected ja (日本語) -> ja_JP
locale=ja_JP applied=2750/2750 base_keys=3135
[font-audit] locale=ja_jp chars=1279 missing=0
```

## Осталось

- JA-стартовый промпт в AI-матче (BUG-0007) — не связан с переключением языка;
  вынесен в отдельную карточку.
- Повторный живой скрин польской карты/лобби после правки переводов (BUG-0006).
- Игра после прогона возвращена на русский (`SavedLocale=17`, `Language=auto`).
