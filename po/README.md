# PO hub — данные перевода

Здесь только данные. Правила, глоссарий, план и статус — в `docs/translation/`.
Ничего из этой папки в релизный архив не входит.

```text
po/
  template.pot        # msgctxt = стабильный ключ, msgid = английский текст
  <lang>.po           # переводы: msgstr = релизный текст (ru, be, …)
  qa-allowlist.txt    # строки, которым разрешено совпадать с английским
  batches/<lang>/     # рабочие батчи языка; после merge их можно удалять
```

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

# QA одного батча (--present-only: чужие батчи не считаются пропущенными)
cargo run -q -p mlx-cli -- po-qa po/template.pot po/batches/be/be_ui.po --present-only

# Нарезать батчи и слить обратно
node tools/po/split_batches.mjs --pot po/template.pot --lang be
node tools/po/merge_batches.mjs --base po/ru.po

# Скомпилировать таблицу для игры
cargo run -q -p mlx-cli -- po-compile po/ru.po --base tmp/extract/en_US.txt --out languages/ru.txt

# Языки без Locale-ассета в игре (be): overlay поверх русского
node tools/po/compile_overlay.mjs --po po/be.po --base languages/ru.txt --out languages/be.txt

# Полный QA-харнесс
npm run test:qa
```

## Документация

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
