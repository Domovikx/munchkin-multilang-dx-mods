# PO-хаб — данные перевода

Как устроен `po/`: только данные (`.po` и `template.pot`), без README и
служебных файлов. Правила, глоссарий, план и статус — в `docs/translation/`.
Ничего из `po/` в релизный архив не входит.

```text
po/
  template.pot        # msgctxt = стабильный ключ, msgid = английский текст
  <lang>.po           # переводы: msgstr = релизный текст (ru, be, …)
```

Батчей здесь нет: они рабочие и генерируются в `tmp/batches/<lang>/`
(gitignored). После merge в `<lang>.po` их можно удалить.

Канон имён: короткий код языка (`ru.po`, `pt.po`); регион добавляется только
когда вариантов несколько (`zh-CN.po`, `zh-TW.po`).

## Языки (2026-12-14)

Заполнено = непустые `msgstr` из 3069 записей. Официальные языки засеяны
текстом из игры — это стартовая точка для добора, а не наш перевод.

| Файл       | Язык              |     Заполнено | Источник      |
| ---------- | ----------------- | ------------: | ------------- |
| `ru.po`    | Русский           | 3065 (99.9 %) | наш перевод   |
| `be.po`    | Белорусский       |   170 (5.5 %) | наш, в работе |
| `de.po`    | Немецкий          | 3048 (99.3 %) | официальный   |
| `fr.po`    | Французский       | 3050 (99.4 %) | официальный   |
| `es.po`    | Испанский         | 3046 (99.3 %) | официальный   |
| `tr.po`    | Турецкий          | 2936 (95.7 %) | официальный   |
| `pl.po`    | Польский          |  470 (15.3 %) | официальный   |
| `it.po`    | Итальянский       |  467 (15.2 %) | официальный   |
| `cs.po`    | Чешский           |  447 (14.6 %) | официальный   |
| `ja.po`    | Японский          |  469 (15.3 %) | официальный   |
| `zh-CN.po` | Китайский (упр.)  |  461 (15.0 %) | официальный   |
| `ko.po`    | Корейский         |  369 (12.0 %) | официальный   |
| `pt.po`    | Португальский     |   302 (9.8 %) | официальный   |
| `uk.po`    | Украинский        |  345 (11.2 %) | официальный   |
| `zh-TW.po` | Китайский (трад.) |  365 (11.9 %) | официальный   |

Кандидаты (настолка издана, в игре локали нет) — пустые PO под будущий перевод:
`pt-BR.po`, `nl.po`, `sv.po`, `da.po`, `fi.po`, `he.po`, `ca.po` — 0 / 3069.

Английский (`en`) — база в `template.pot`, отдельного `en.po` нет. Итого
23 языка = 22 `.po` + `template.pot`.

## Как это работает

- Ключ строки — `msgctxt` (стабильный), английский оригинал — `msgid`.
- В релиз едет только `key=translation` (компилятор PO → таблица); английский
  `msgid` в релизные данные не попадает.
- Экранирование таблицы: перенос строки — литеральные `\n` (в PO `\\n`),
  таб — настоящий TAB (в PO `\t`), кавычка — `"` (в PO `\"`). Секундарное
  экранирование (`\\\\n`, `\\t`, `\\\"`) — дефект: его ловит `po-qa` (класс
  `escape`) и чинит `npm run po:normalize-escapes` (`--check` для гейта).
- Батчи — временные файлы по 200–600 строк. Язык живёт в своей папке, чтобы
  merge не смешал ru и be.

## Команды

```bash
# QA всего языка (0 missing/empty — гейт)
cargo run -q -p mlx-cli -- po-qa po/template.pot po/ru.po --allowlist tests/fixtures/qa-allowlist.txt

# Нарезать батчи (в tmp/batches/be/) и слить обратно
node tools/po/split_batches.mjs --pot po/template.pot --lang be
cargo run -q -p mlx-cli -- po-qa po/template.pot tmp/batches/be/be_ui.po --present-only
node tools/po/merge_batches.mjs --base po/be.po

# Проверить/нормализовать экранирование в po/*.po (атомарно)
npm run po:normalize-escapes -- --check
npm run po:normalize-escapes

# Скомпилировать таблицы для игры (артефакт сборки, в git не лежит)
npm run build:lang                 # -> dist/languages/<lang>.txt
# то же вручную:
cargo run -q -p mlx-cli -- po-compile po/ru.po --base tmp/extract-ts/en_US.txt --out dist/languages/ru.txt

# Языки без Locale-ассета в игре (be): overlay поверх русского
node tools/po/compile_overlay.mjs --po po/be.po --base dist/languages/ru.txt --out dist/languages/be.txt

# Полный QA-харнесс
npm run test:qa
```

`tests/fixtures/qa-allowlist.txt` — 6 ключей, где `msgstr == msgid` допустим (бренд
«Pathfinder», имена в `set.name.*`/`store.product.*`). Без него `po-qa`
считает такие строки непереведёнными.

## Документация

- `docs/translation/languages.md` — точный список языков, приоритет и порядок расширения.
- `docs/translation/demand.md` — спрос: что публично, замер языка отзывов.
- `docs/translation/plan.md` — стратегия, батчи, приёмка.
- `docs/translation/progress.md` — что сделано по языкам и батчам.
- `docs/translation/glossary.md` — термины и имена.
- `docs/translation/style.md` — стиль и тон.
- `docs/translation/batch-brief.md` — бриф для переводчика одного батча.

## Безопасность

- PO содержат английский оригинал (`msgid`). Для публичного репозитория это
  юридический риск (см. `docs/04-license.md`); релизные данные его не содержат.
- Запись PO — атомарная (`.part` → rename), иначе убийство процесса обнуляет файл.
- Игровые ассеты, шрифты и полные `en_US`-таблицы вне PO-хаба не коммитим.
