# Кастинг шрифтов мода

- **Статус:** выбор сделан — текст карт `Alegreya`, заголовки `Yeseva One`, мелкий UI `PT Sans`; CJK — Noto Serif JP/SC/TC/KR
- **Дата:** 2026-12-13
- **Страница сравнения (одна длинная страница):** `compare.html` — все
  кандидаты подряд, у каждого подписано имя; строки RU / BE / UK / PL / JA / ZH / KO,
  затем заголовки, мелкий UI и раздел иероглифических шрифтов (Noto JP/SC/KR).
  Шрифты встроены сабсетами, работает офлайн.
- **Демо покрытия по языкам:** `coverage.html` — 23 карточки (16 рабочих +
  7 кандидатов): реальная строка из `po/<lang>.po` в Alegreya / Noto Serif
  JP/SC/TC/KR / Noto Serif Hebrew, название языка — в заголовочном шрифте.
  Бейджи считаются по cmap, а не по фолбэку браузера. Пересборка:
  `npm run fonts:coverage`.
- **Нативные шрифты игры (локально):** `npm run fonts:game-fonts`, затем
  `npm run fonts:page` → `tmp/font-casting/compare-native.html`. Там те же
  строки для Caslon Antique, Quasimodo, Liberation Sans и Noto JP/KR/SC из
  игры, с покрытием по языкам и строкой «+fb» (через игровой фолбэк). Игровые
  TTF не коммитятся и в релиз не входят.
- **Скриншоты:** `shot-1-literata.jpg`, `shot-2-coverage-and-titles.jpg`,
  `shot-3-body-and-ui.jpg`, `shot-4-cards-and-menu.jpg`
- **Сборка страниц:** `npm run fonts:page` (compare.html) и
  `npm run fonts:coverage` (coverage.html); нужны TTF кандидатов в
  `tmp/font-casting/fonts/`, они не коммитятся
- **Зачем:** кириллица + белорусские `і`/`ў` + латинская диакритика (pl/cs/tr)
  должны читаться в игре, а встроенная цепочка игры этого не покрывает.

## Что проверено (не на глаз)

Покрытие глифов посчитано по cmap реальных TTF (`fontkit`, TS) из репозитория Google
Fonts (cmap): кириллица (66 символов), белорусские `Ў ў І і`, латинская
диакритика `Ł ł Č č Ş ş Ğ ğ Ů ů Ő ő Ń ń`, пунктуация `— « » … №`.

Итог: **все кандидаты, кроме Philosopher и Prata, покрывают ru + be + латинскую
диакритику полностью**. CJK нет ни у одного — для ja/zh/ko нужен отдельный слой
Noto Sans/Serif JP/SC/KR.

Отдельно проверены «книжные» кандидаты под текст карт: **Literata**,
**Source Serif 4**, **Bitter**, **Vollkorn**, **Merriweather** — все 5 дают
66/66 кириллицы, 4/4 белорусских, 14/14 латинской диакритики и 5/5 пунктуации.

## Карта «где что болит» (живая игра, build 22202510)

- Штатная цепочка TMP: `CaslonAntique` → `NotoSansJP` → `NotoSansKR` →
  `NotoSansSC`.
- Русский текст рендерится полностью.
- **Белорусские `і` (U+0456) и `ў` (U+045E) дают «тофу»**: в меню видно
  «Выйсц□» и «Увайшл□ як». Проверено, что ни Noto Sans JP, ни Noto Sans SC не
  содержат этих кодпойнтов (fontTools, 2026-12-13).
- Значит для be/uk нужен свой шрифтовой слой, даже при идеальном переводе.

## Что уже пробовали в рантайме (и почему не сработало)

1. `Resources.Load("Fonts & Materials/LiberationSans SDF - Fallback")` — null.
2. `Resources.LoadAll("", TMP_FontAsset)` — пусто.
3. `Resources.FindObjectsOfTypeAll` (и generic-вариант через `MakeGenericMethod`)
   — 0 объектов (в этом IL2CPP-билде метод, похоже, вырезан).
4. `TMP_FontAsset.CreateFontAsset(Font)` от `Font.CreateDynamicFontFromOSFont`
   и от встроенного `LegacyRuntime.ttf` — возвращает null.

Вывод: ассет `LiberationSans SDF - Fallback` в игре **есть** (в
`resources.assets` и в Addressables-каталоге по ключу
`Fonts & Materials/LiberationSans SDF - Fallback`), но в рантайме он не грузится
ни через `Resources`, ни через фабрику TMP. Следующий шаг — загрузка через
Addressables по ключу (`LoadAssetAsync<TMP_FontAsset>` + `WaitForCompletion`)
или поставка собственного TMP-ассета, собранного офлайн в Unity Editor.

## Рекомендация

- **Названия карт / заголовки:** `Yeseva One` — тяжёлый книжный serif, ближе
  всего к рисованному стилю игры. Альтернатива — `Russo One` (плакатнее).
- **Текст карт (выбор владельца):** `Alegreya` — тёплая книжная антиква;
  проверено: RU 66/66, BE 64/64, UK 66/66, PL 18/18, пунктуация 5/5.
  Альтернативы: `Literata` (крупнее x-height), `PT Serif`, `Source Serif 4`.
- **Мелкий UI:** `PT Sans` — компактный и разборчивый в 14–16 px.
- **CJK:** отдельный слой Noto Serif JP/SC/KR (по языку). Проверено на
  таблицах игры: JP 643/643, SC 819/819, KR 484/484 символа — глифов хватает.
  Но нужен TMP-ассет: игровые Noto SC/KR статические и почти пустые, поэтому
  для zh/ko понадобится новый dynamic-ассет; JA, вероятно, закроется штатной
  цепочкой. Один язык за раз (SC для zh, JP для ja, KR для ko) экономит размер:
  полные TTF — 13.5/25/23.8 МБ.
- **Не берём:** `Prata` (нет латинской диакритики и части пунктуации),
  `Philosopher` (нет диакритики).

Все семейства — SIL OFL 1.1. В релиз едут только выбранные TTF + текст
лицензии; игровые шрифты и атласы не используются и не распространяются.

## Что нужно от владельца

Подтвердить пары «заголовки + текст». Предложение по умолчанию:
**Yeseva One + Literata + PT Sans**. После подтверждения: положить TTF в
`runtime/assets/` (OFL), собрать TMP-ассет офлайн и подключить его в цепочку
фолбэков рантайма — это закроет be/uk и станет базой для pl/cs/tr.
