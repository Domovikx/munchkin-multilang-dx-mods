# tools/fonts — проверка покрытия глифов (dev-only)

Инструмент для ответа на вопрос «есть ли в шрифте все символы, которые нужны
языку». Он **не входит** в мод, не копирует и не распространяет шрифты.
Используется на извлечённых из игры TTF (только анализ) или на OFL-шрифтах —
кандидатах в fallback-цепочку.

Требуется Python 3.9+ и `fontTools`:

```powershell
python -m pip install fonttools
```

## Быстрый старт

```powershell
# Один шрифт, один язык
python tools/fonts/check_glyphs.py path/to/font.ttf --lang ru

# Директория со шрифтами, четыре языка
python tools/fonts/check_glyphs.py C:\temp\game-fonts --lang ru,pl,cs,tr

# Все пресеты (ru, pl, cs, tr, ja, zh, ko, de, fr, es, it, pt, uk, sk)
python tools/fonts/check_glyphs.py path/to/font.ttf

# Своя строка (пунктуация, тестовый корпус)
python tools/fonts/check_glyphs.py path/to/font.ttf --text "«»—…№"
python tools/fonts/check_glyphs.py path/to/font.ttf --text-file tmp\sample_ru.txt

# Кодовые точки / диапазоны
python tools/fonts/check_glyphs.py path/to/font.ttf --cps "U+0400-04FF,U+2116"

# Показать все отсутствующие символы и их Unicode-имена
python tools/fonts/check_glyphs.py path/to/font.ttf --lang pl --full --names
```

## Что печатает

```text
ttf_CaslonAntique-Bold.ttf  [Caslon Antique Bold]
  glyphs=274 unicodes=257
  ru             MISSING 66/66: Ё А Б В ...   [U+0401 U+0410 U+0411 ...]  (+26 more, use --full)
  pl             MISSING 12/18: Ą ą Ę ę Ń ń ...   [U+0104 U+0105 U+0118 ...]
  tr             OK        13/13
```

- `glyphs` — число глифов в шрифте, `unicodes` — число Unicode-кодов в `cmap`.
- `OK` — все символы пресета есть.
- `MISSING k/n` — сколько из `n` уникальных символов отсутствует.
- Для отсутствующих печатаются сами символы и кодовые точки (по умолчанию до
  40; `--full` — все, `--names` — ещё и Unicode-имена).

Код возврата: `0` — всё покрыто, `1` — есть пропуски, `2` — ошибка ввода/чтения
шрифта. Удобно для CI/гейта:

```powershell
python tools/fonts/check_glyphs.py fonts\ofl\*.ttf --lang ru,pl,cs,tr
if ($LASTEXITCODE -ne 0) { throw "font coverage gate failed" }
```

## Формат TTC/OTC

Для коллекций выбирается одно лицо:

```powershell
python tools/fonts/check_glyphs.py font.ttc --ttc-index 1 --lang ja
```

## Где взять TTF для анализа

Игровые шрифты лежат в `Munchkin_Data/resources.assets`. Их можно извлечь
UnityPy-скриптом (см. `docs/06-fonts.md`, раздел «Проверка»). Извлечённые файлы
кладутся **только во временную папку** (`tmp/`, `%TEMP%`), в git не попадают
и в дистрибутив не уходят.

## Чего инструмент НЕ делает

- не проверяет TMP-ассет (у него может быть своя статическая таблица символов,
  даже если TTF полный) — для TMP-таблиц смотри `docs/06-fonts.md`;
- не проверяет лицензию шрифта;
- не проверяет вёрстку, кегль, обрезание и переносы — это E2E-скриншоты.

## Связанные документы

- `docs/06-fonts.md` — фактическое покрытие, fallback-цепочка, безопасный путь
  для MVP и следующих языков.
- `docs/01-research.md` §2.7, `docs/05-sa.md` §4.4.
