# BUG-0021 — zh-CN: 4 иероглифа без глифов после вычитки традиционных строк (устаревший CJK-сабсет)

- **Статус:** FIXED (проверено `npm run fonts:audit` — 23/23 missing=0, `fonts:cjk` пересобран, `runtime_font_coverage` 3/3; релиз `v2026.12.21-0846`)
- **Серьёзность:** minor
- **Приоритет:** P2
- **Область:** runtime, шрифты (`runtime/MunchkinMultilang/fonts/NotoSerifSC.cjk.ttf`)
- **Дата:** 2026-12-21
- **Найдено:** при проверке всех языков после BUG-0020: в логе
  `[font-audit] locale=zh_cn chars=1789 missing=4 sample=档 缘 映 役`.

## Причина

B 2026-12-20 при чистке `po/zh-CN.po` (BUG-0016) появились 4 новых иероглифа
(`档`, `缘`, `映`, `役`), которых не было в ранее собранном сабсете
`NotoSerifSC.cjk.ttf`. Таблица изменилась, а команда `npm run fonts:cjk` не
была перезапущена — аудит покрытия шрифтов это поймал.

## Правка

- `npm run fonts:cjk` пересобраны сабсеты из `dist/languages/*.txt`:
  `NotoSerifSC.cjk.ttf` 690 432 → 692 116 B (4 глифа добавлены);
  JP/KR/TC без изменений.
- В `e2e/runs/2026-12-21-lang-switch-force/` живой цикл всех 23 языков после
  пересборки прошёл без `missing>0`.

## Проверка

- `npm run fonts:audit` — все 23 языка `missing=0` (было zh-CN missing=4).
- `node --test tools/fonts/runtime_font_coverage.test.mts` — 3/3.
- Живой запуск игры с переключением 23 языков подряд: `TestSwitch DONE
failed=0 switches=23`, `Error`/`Fatal` — 0.

## Кайдзен

- После любой правки `po/<lang>.po`/`dist/languages/<lang>.txt` для CJK
  запускать `npm run fonts:cjk` и `npm run fonts:audit` (или CI-гейт), иначе
  новые иероглифы могут выпасть в тофу.
