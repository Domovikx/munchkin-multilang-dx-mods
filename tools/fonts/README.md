# tools/fonts — покрытие глифов и кастинг (dev-only)

Три инструмента:

- `check_glyphs.mts` — ответ на вопрос «есть ли в шрифте все символы, которые
  нужны языку». Используется на извлечённых из игры TTF (только анализ) или на
  OFL-кандидатах. Не входит в мод, шрифты не копирует и не распространяет.
- `casting_page.mts` — собирает `docs/font-casting/compare.html`: одна страница
  со всеми кандидатами (RU/BE/UK/PL/JA/ZH/KO), шрифты встроены сабсетами.
  Если в `tmp/font-casting/game-fonts/` лежат шрифты игры, дополнительно пишет
  локальную страницу `tmp/font-casting/compare-native.html` с нативными
  шрифтами (в репозиторий не попадает).
- `coverage_demo.mts` — собирает `docs/font-casting/coverage.html`: карточка
  на каждый язык (23), реальная строка из `po/`, покрытие по cmap.
- `extract_game_fonts.mts` — выгружает шрифты игры из `resources.assets` в
  `tmp/font-casting/game-fonts/` для сравнения. **Только локально**: игровые
  шрифты не коммитим и не распространяем.

Оба на TypeScript (проект — Rust/TS, Python не используем). Зависимости уже в
`devDependencies`: `fontkit` (разбор cmap), `subset-font` (сабсеты через
harfbuzz wasm).

## Проверка покрытия

```bash
# Один шрифт, один язык
node tools/fonts/check_glyphs.mts path/to/font.ttf --lang ru

# Директория со шрифтами, четыре языка
node tools/fonts/check_glyphs.mts C:\temp\game-fonts --lang ru,pl,cs,tr

# Все пресеты (ru, pl, cs, tr, ja, zh, ko, de, fr, es, it, pt, uk, sk)
node tools/fonts/check_glyphs.mts path/to/font.ttf

# Своя строка (пунктуация, тестовый корпус)
node tools/fonts/check_glyphs.mts path/to/font.ttf --text "«»—…№"
node tools/fonts/check_glyphs.mts path/to/font.ttf --text-file tmp/sample_ru.txt

# Кодовые точки / диапазоны
node tools/fonts/check_glyphs.mts path/to/font.ttf --cps "U+0400-04FF,U+2116"

# Все отсутствующие символы и Unicode-коды
node tools/fonts/check_glyphs.mts path/to/font.ttf --lang pl --full --names

# JSON для скриптов
node tools/fonts/check_glyphs.mts path/to/font.ttf --lang ru --json
```

Или через npm-скрипт: `npm run fonts:check -- path/to/font.ttf --lang ru`.

## Что печатает

```text
  ru             MISSING 66/66: Ё А Б В ...   [U+0401 U+0410 U+0411 ...]
  tr             OK        13/13
```

- `OK` — все символы пресета есть.
- `MISSING k/n` — сколько из `n` уникальных символов отсутствует.
- Для отсутствующих печатаются символы и кодовые точки (по умолчанию до 40;
  `--full` — все, `--names` — ещё и коды).

Код возврата: `0` — всё покрыто, `1` — есть пропуски, `2` — ошибка ввода/чтения
шрифта. Годится как CI-гейт:

```bash
node tools/fonts/check_glyphs.mts fonts/ofl/*.ttf --lang ru,pl,cs,tr
```

## Нативные шрифты игры (локально)

```bash
npm run fonts:game-fonts          # -> tmp/font-casting/game-fonts/*.ttf
npm run fonts:page                # -> docs/font-casting/compare.html
                                   #  + tmp/font-casting/compare-native.html
```

`compare-native.html` — та же страница плюс блок «Нативные шрифты игры»:
Caslon Antique, Quasimodo, Liberation Sans и Noto JP/KR/SC из самой игры, с
проверкой покрытия по каждому языку и строкой «+fb» (как это выглядит через
игровой фолбэк). Файл лежит в `tmp/` и в git не попадает.

## Кастинг (страница сравнения)

```bash
node tools/fonts/casting_page.mts   # -> docs/font-casting/compare.html
```

Нужны TTF кандидатов в `tmp/font-casting/fonts/` (скачиваются с Google Fonts,
в git не попадают). Страница самодостаточна: шрифты встроены WOFF2-сабсетами,
открывается офлайн.

## Формат TTC/OTC

Для коллекций выбирается одно лицо:

```bash
node tools/fonts/check_glyphs.mts font.ttc --ttc-index 1 --lang ja
```

## Где взять TTF для анализа

Игровые шрифты лежат в `Munchkin_Data/resources.assets`; извлекаются
UnityPy-скриптом (см. `docs/06-fonts.md`, раздел «Проверка»). Извлечённые файлы
кладутся **только во временную папку** (`tmp/`, `%TEMP%`), в git не попадают и в
дистрибутив не уходят.

## Чего инструмент НЕ делает

- не проверяет TMP-ассет (у него может быть своя статическая таблица символов,
  даже если TTF полный) — для TMP-таблиц смотри `docs/06-fonts.md`;
- не проверяет лицензию шрифта;
- не проверяет вёрстку, кегль, обрезание и переносы — это E2E-скриншоты.

## Связанные документы

- `docs/06-fonts.md` — фактическое покрытие, fallback-цепочка, безопасный путь
  для MVP и следующих языков.
- `docs/font-casting/README.md` — кастинг, рекомендации, живая проверка.
- `docs/01-research.md` §2.7, `docs/05-sa.md` §4.4.

## Manager font subsets

- `tools/fonts/build_manager_fonts.mts` (`npm run fonts:manager`) — build
  manager-only WOFF2 subsets (UI strings in all 23 locales) from
  `packages/ui/assets/fonts` into `apps/manager/src/assets/fonts/`; glyph
  coverage is guarded by `apps/manager/src/assets/fonts.test.ts`.

## Runtime chain audit

- `tools/fonts/build_cjk_subsets.mts` (`npm run fonts:cjk`) — build
  `runtime/MunchkinMultilang/fonts/NotoSerif{JP,SC,TC,KR}.cjk.ttf` from the local
  Noto TTF sources, compiled tables (`dist/languages`) and game base tables
  (`tmp/extract-ts`, optional).
- `tools/fonts/audit_runtime_fonts.mts` (`npm run fonts:audit`) — verify that
  Alegreya + the per-script CJK subset covers every character of every compiled
  table; exits non-zero on a gap. `tmp/extract-ts` is optional; in CI only
  `dist/languages` is checked.
