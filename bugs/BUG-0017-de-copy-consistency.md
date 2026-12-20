# BUG-0017 — de: разнобой обращения/рода, опечатки и сырой код активного языка

- **Статус:** FIXED (проверено юнит/E2E-тестами, живым менеджером v2026.12.20-1712 и сборкой таблицы; устранено в `v2026.12.20-1712` и `v2026.12.20-1720`)
- **Серьёзность:** minor–major (текст/UX, без блокеров)
- **Приоритет:** P1
- **Область:** лендинг `apps/site`, менеджер `apps/manager`, игровая таблица `po/de.po`
- **Дата:** 2026-12-20
- **Найдено:** саб-агент в роли свежего немецкого пользователя (de-DE) при E2E-прогоне

## Что видно

Немецкий путь работает end-to-end, но носитель замечает:

- смешение обращения Sie / du / ihr на лендинге и в менеджере;
- род слова Mod скачет: «Der Mod» / «das Mod»;
- опечатки и кальки на лендинге: «Zyrillic» (нужно «Kyrillische»), заглавные
  после дефисов, «unoffizielle» в `<title>` и «Unoffizielles Fan-Projekt»;
- в `de.txt`: `auto.update.body=Ein Update is verfügbar.` (пропущена `t`);
- в менеджере: «Log leeren» при том, что раздел называется «Protokoll»,
  «Offline-Payload» (англицизм для обычного игрока);
- в карточке игры «Aktive Sprache» показывает сырой код `de` вместо «Deutsch (de)»
  (китайский саб тоже жаловался на `zh-CN` вместо «简体中文»);
- «шаг 01» на лендинге говорил «выбери свой язык», будто в менеджере выбирают
  язык перевода, хотя ставятся все 22 языка сразу.

## Правка

- Лендинг: единый вежливый регистр Sie, «der Mod», «Kyrillische, lateinische,
  CJK- und hebräische Texte», «inoffizielle»/«Inoffizielles», шаг 01 переписан
  на «Starten Sie den Manager und installieren Sie die Übersetzung – alle 22
  Sprachen werden auf einmal installiert.» (все 23 локали).
- Менеджер: «Protokoll leeren»/«Protokolleinträge», «der Mod», «Offline-Paket»
  вместо «Payload»; активный язык показывается как `nativeLabel (code)`
  (`Deutsch (de)`, `简体中文 (zh-CN)`), для `auto` — «Automatisch (Spielsprache)»
  (`activeLanguageDisplay` в `core/flow.ts`).
- Игра: `po/de.po` → `auto.update.body=Ein Update ist verfügbar.`, таблица
  пересобрана `npm run build:lang`.
- Зазор между бейджем «Kompatibel» и «Getesteter Build» проверен по скрину:
  фактически 8px, правка стилей не понадобилась.

## Проверка

- `vitest` 160/160, manager E2E 46/46, site E2E 35/35, typecheck/lint/prettier — OK;
- живой менеджер v2026.12.20-1712 на установленном `de`: активный язык
  `Deutsch (de)`, «Installiert», «Protokoll öffnen», «Offline-Paket»;
- в лендинге после деплоя бандл содержит исправленные строки, старого тега нет.

## Кайдзен

- Готча: «force-language/локализация — это не только строки, но и выбор письма
  и терминов» — для новых локалей проверять пары «регистр/род/термин» и
  прогонять E2E со свежим пользователем; сырой код языка в статусе — общий
  дефект, чинится один раз в `activeLanguageDisplay`.
