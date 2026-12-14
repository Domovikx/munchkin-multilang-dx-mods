# PO hub — данные перевода

Здесь только данные. Правила, глоссарий, план и статус — в `docs/translation/`.
Ничего из этой папки в релизный архив не входит.

```text
po/
  template.pot        # msgctxt = стабильный ключ, msgid = английский текст
  <lang>.po           # переводы: msgstr = релизный текст (ru, be, …)
  qa-allowlist.txt    # строки, которым разрешено совпадать с английским
```

Батчей здесь нет: они рабочие и генерируются в `tmp/batches/<lang>/`
(gitignored). После merge в `<lang>.po` их можно удалить.

## Как это работает

- Ключ строки — `msgctxt` (стабильный), английский оригинал — `msgid`.
- В релиз едет только `key=translation` (компилятор PO → таблица); английский
  `msgid` в релизные данные не попадает.
- Батчи — временные файлы по 200–600 строк. Язык живёт в своей папке, чтобы
  merge не смешал ru и be.

## Команды

```bash
# QA всего языка (0 missing/empty — гейт)
cargo run -q -p mlx-cli -- po-qa po/template.pot po/ru.po --allowlist po/qa-allowlist.txt

# Нарезать батчи (в tmp/batches/be/) и слить обратно
node tools/po/split_batches.mjs --pot po/template.pot --lang be
cargo run -q -p mlx-cli -- po-qa po/template.pot tmp/batches/be/be_ui.po --present-only
node tools/po/merge_batches.mjs --base po/be.po

# Скомпилировать таблицы для игры (артефакт сборки, в git не лежит)
npm run build:lang                 # -> dist/languages/<lang>.txt
# то же вручную:
cargo run -q -p mlx-cli -- po-compile po/ru.po --base tmp/extract-ts/en_US.txt --out dist/languages/ru.txt

# Языки без Locale-ассета в игре (be): overlay поверх русского
node tools/po/compile_overlay.mjs --po po/be.po --base dist/languages/ru.txt --out dist/languages/be.txt

# Полный QA-харнесс
npm run test:qa
```

`qa-allowlist.txt` — 7 ключей, где `msgstr == msgid` допустим (бренд
«Pathfinder», имена в `set.name.*`/`store.product.*`). Без него `po-qa`
считает такие строки непереведёнными.

## Документация

- `docs/translation/languages.md` — точный список языков, приоритет и порядок расширения.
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
