# BUG-0006 — PL: пустая подпись чекбокса в лобби и непереведённая карта

- **Статус:** FIXED
- **Серьёзность:** minor
- **Приоритет:** P1
- **Область:** Переводы PL (`po/pl.po` → `dist/languages/pl.txt`)
- **Дата:** 2026-12-14
- **Версия/сборка:** Munchkin Multilang 0.1.0, E2E-прогон AI-матча

## Что видно

В лобби локальной игры у чекбокса «Opcje timera» пустая подпись; карта
`SWITCH CHARACTER SHEETS` не переведена (в `pl.txt` ключ присутствует с
английским названием; в be/ru/uk переведена).

## Доказательства

- `e2e/runs/2026-12-14-ai-match/pl/04-setup.png`, `pl/08-card.png`;
- в `pl.txt` отсутствует `gameoptions.endturnjumpin` (в ru/be/uk есть);
  `unnaturalaxe.treasure.0e8d25eb-….name=SWITCH CHARACTER SHEETS`.

## Гипотеза / разбор

Нужны ключ `gameoptions.endturnjumpin` в `po/pl.po` (перевод подписи) и перевод
названия карты; после — `npm run build:lang`.

## Правка

- файлы: `po/pl.po`
- коммит: не закоммичено
- проверка: лобби и карта на польском без пустых подписей и английского.

## История

- 2026-12-14 — заведён по итогам E2E AI-матча.
- 2026-12-15 — исправлено: `gameoptions.endturnjumpin` добавлен/переведён
  (`Zakończ turę – dozwolone wchodzenie`), карта переведена
  (`ZMIEŃ KARTY POSTACI`), экранирование карты нормализовано. Пересобраны
  `dist/languages`; нужен повторный скрин лобби/карты.
