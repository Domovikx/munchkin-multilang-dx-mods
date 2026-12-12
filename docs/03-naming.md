# Munchkin Digital — кастинг нейминга мода, репозитория и сайта

- **Статус:** DECIDED: мод `Munchkin Multilang`, репозиторий `munchkin-multilang-dx-mods` (DX = DomovikX). Остальные варианты — история кастинга.
- **Дата:** 2026-12-12
- **Связанные:** `01-research.md`, `02-brd.md`
- **Задача:** выбрать имя мода, имя репозитория и (опционально) домен сайта так, чтобы:
  - игроки находили проект по запросу «Munchkin Digital русификатор / localization»;
  - имя не выглядело официальным продуктом Dire Wolf / Steve Jackson Games;
  - оно масштабировалось на DLC и следующие языки;
  - не было коллизий с существующими модами, GitHub/npm/доменами.

## 1. Критерии

- **SEO:** в имени есть `Munchkin` (или точное `Munchkin Digital`), иначе теряется поиск.
- **Смысл:** понятно, что это перевод/языки, а не гайд, чит или мод на карты.
- **Краткость:** удобно в имени файла, папки, CLI, заголовке релиза.
- **Расширяемость:** DLC, новые языки, возможно, другие Unity-игры.
- **Юридическая осторожность:** подзаголовок «Unofficial fan translation» обязателен; без логотипов и арта игры.
- **Отсутствие 18+ и агрессии:** Munchkin — сатирическая игра, но имя должно быть безопасным для Steam/Nexus/поиска.
- **Коллизии:** GitHub, npm, Nexus, Steam, домены.

## 2. Что уже занято

- **Конкуренты:** `munchkin-ua` (Stockgolm), «Русская локализация Munchkin Digital» (Atanvaron), «Українізатор» (SkyNak), «Munchkin Digital 汉化» (橙月), японский XUnity.AutoTranslator. Мультиязычного пака нет.
- **Nexus:** страницы игры нет; моды с «Munchkin» в названии относятся к другим играм.
- **Steam Workshop:** отсутствует.
- **GitHub:** `munchkin-localization` — 1 турецкий мод (0★); `munchkin-ua` — 1; `kick-the-door` — 2 чужих; `duck-of-doom` — 8; `wandering-monster` — 7; `level-10` — 1 765 (не брать). `munchkin-multilang`, `munchkin-l10n`, `munchkin-babel`, `dungeon-polyglot`, `munchkin-polyglot` — 0.
- **npm:** заняты `munchkin` (пакет «Android Finder») и `gazebo`; остальные кандидаты свободны.
- **Домены:** `munchkin.com` — Steve Jackson Games; `kickthedoor.com` занят; свободны `munchkin-multilang.com/.dev`, `munchkinmultilang.com`, `munchkinbabel.com`, `dungeonpolyglot.com`, `kickthedoor.dev`, `domovikx.com/.dev`.
- **Товарный знак:** `Munchkin` принадлежит Steve Jackson Games; использовать в названии можно только с явным «unofficial fan translation» и без официального брендинга.

## 3. Кастинг (30 вариантов)

Стили: A — утилитарные/SEO, B — тематические/юмор, C — брендовые, D — технические.

| ID  | Название мода                  | Репозиторий                   | Стиль | Короткий комментарий                               |
| --- | ------------------------------ | ----------------------------- | ----- | -------------------------------------------------- |
| A1  | Munchkin Multilang             | `munchkin-multilang-dx-mods`  | A     | Лучший поиск; свободно; конвенция `-DX-Mods`       |
| A2  | Munchkin Digital Multilang     | `munchkin-digital-multilang`  | A     | Максимальный SEO, но длинно                        |
| A3  | Munchkin Localization          | `munchkin-localization`       | A     | Понятно, но сливается с гайдами                    |
| A4  | Munchkin L10n                  | `munchkin-l10n`               | A     | Коротко, но «l10n» не для игроков                  |
| A5  | Munchkin i18n                  | `munchkin-i18n`               | A     | Для devs, не для игроков                           |
| A6  | Munchkin Lang Pack             | `munchkin-langpack`           | A     | Нейтрально, но «pack» звучит как один язык         |
| A7  | Munchkin Fan Translation       | `munchkin-fan-translation`    | A     | Юридически безопасно, слабый бренд                 |
| A8  | Munchkin Translations Hub      | `munchkin-translations`       | A     | Обещает сообщество, которого может не быть         |
| B1  | Kick the Door                  | `kick-the-door`               | B     | Культовая фраза; слабый SEO без «Munchkin»         |
| B2  | Dungeon Polyglot               | `dungeon-polyglot`            | B     | Юмор + смысл; годится как бренд                    |
| B3  | Duck of Doom                   | `duck-of-doom`                | B     | Мило, но не про перевод; 8 чужих проектов          |
| B4  | Gazebo                         | `gazebo`                      | B     | Главный мем, но занято симулятором и npm           |
| B5  | Munchkin Babel                 | `munchkin-babel`              | B     | «Вавилон» = много языков; ассоциация с babeljs     |
| B6  | Boots of Butt-Kicking          | `boots-of-butt-kicking`       | B     | В духе игры, но длинно и «butt» в фильтрах         |
| B7  | Curse! Untranslated            | `curse-untranslated`          | B     | Шутка для фандома, плохой поиск                    |
| B8  | Go Up a Level                  | `go-up-a-level`               | B     | Позитив, но нет связи с Munchkin                   |
| B9  | Wandering Monster              | `wandering-monster`           | B     | Метафора, но 7 чужих проектов                      |
| C1  | DomovikX Munchkin              | `domovikx-munchkin`           | C     | Доверие автора, но слабый поиск по игре            |
| C2  | DomovikX L10n                  | `domovikx-l10n`               | C     | Зонтик под будущие игры, абстрактно                |
| C3  | DomovikX Babel                 | `domovikx-babel`              | C     | Два бренда, размытие                               |
| C4  | DomovikX Translations          | `domovikx-translations`       | C     | Ясно, но длинно и безлико                          |
| C5  | Munchkin Multilang by DomovikX | `domovikx-munchkin-multilang` | C     | SEO + доверие, но ~30 символов                     |
| D1  | Munchkin Rosetta               | `munchkin-rosetta`            | D     | Rosetta — сильная метафора, но Rosetta Stone/Apple |
| D2  | Tower of Babel                 | `tower-of-babel`              | D     | Полностью занято, нулевая различимость             |
| D3  | Munchkin Lingua                | `munchkin-lingua`             | D     | Коротко, но слабая узнаваемость                    |
| D4  | Polyglot Dungeon               | `polyglot-dungeon`            | D     | Звонко, свободно, но обратный порядок слов         |
| D5  | Babel Deck                     | `babel-deck`                  | D     | «Колода» + «Вавилон», непонятно без контекста      |
| D6  | Munchkin Polyglot              | `munchkin-polyglot`           | D     | Ясно «много языков», но dev-слово                  |

## 4. Топ-5

### 4.1. Munchkin Multilang — `munchkin-multilang-dx-mods`

- **Плюсы:** прямое совпадение с запросом; ноль коллизий на GitHub/npm; свободны домены; следует конвенции автора `<Game>-DX-Mods` (`w40krt-voicer-dx-mods`), где **DX = DomovikX**; в репозитории есть место под несколько модов/языковых паков/тулзов; нейтрально и понятно.
- **Минусы:** сухо, не мемно; `multilang` + `dx-mods` немного избыточно; 26 символов против 17 у `munchkin-multilang`.
- **Коллизии:** GitHub — 0; npm — свободно; Nexus — игры нет; Steam — свободно; DNS `munchkin-multilang-dx-mods.com/.dev` — свободны.
- **Итог:** лучший кандидат для репозитория, если следовать конвенции `<Game>-DX-Mods`; короткий `munchkin-multilang` — запасной, если репозиторий будет ровно под один мод.

### 4.2. Dungeon Polyglot — `dungeon-polyglot`

- **Плюсы:** звучит как продукт, а не «ещё один русификатор»; свободно везде; переживёт выход за пределы Munchkin.
- **Минусы:** без «Munchkin» в имени теряется поиск; нужен составной заголовок «Dungeon Polyglot — Munchkin Multilang».
- **Коллизии:** GitHub — 0; npm — свободно; домен `dungeonpolyglot.com` свободен.
- **Итог:** хороший бренд для лендинга/серии, но не для имени репозитория.

### 4.3. Munchkin Babel — `munchkin-babel`

- **Плюсы:** «Munchkin» + «Вавилон» = много языков; SEO и смысл вместе; свободно.
- **Минусы:** у разработчиков Babel = JS-компилятор; «вавилонское столпотворение» имеет негативный оттенок (хаос/непонимание), что плохо для качества перевода.
- **Коллизии:** GitHub — 0; npm — свободно; домен `munchkinbabel.com` свободен.
- **Итог:** допустимый второй вариант, но смысловой риск.

### 4.4. Kick the Door — `kick-the-door`

- **Плюсы:** лучший мем-бренд для лендинга и Steam-гайда; мгновенно узнаётся фандомом; `kickthedoor.dev` свободен.
- **Минусы:** нулевой SEO без «Munchkin»; 2 чужих GitHub-проекта; `.com` занят.
- **Итог:** не имя пакета, а бренд сайта/гайда. Схема: репозиторий `munchkin-multilang-dx-mods`, мод `Munchkin Multilang`, сайт `kickthedoor.dev`, слоган «Kick the door — the game speaks your language».

### 4.5. Munchkin Digital Multilang — `munchkin-digital-multilang`

- **Плюсы:** максимальный SEO (точное имя игры + multilang); свободно.
- **Минусы:** 28 символов, неудобно в ярлыке/exe/CLI; выглядит тяжело.
- **Итог:** запасной вариант, если приоритет — только поиск.

## 5. Проверка коллизий

- **GitHub API:** `munchkin-multilang-dx-mods` — 0; `munchkin-multilang`, `munchkin-l10n`, `munchkin-i18n`, `munchkin-langpack`, `munchkin-babel`, `munchkin-polyglot`, `munchkin-lingua`, `dungeon-polyglot`, `polyglot-dungeon`, `babel-deck`, `duck-of-doom`, `munchkin-digital-multilang`, `curse-untranslated`, `domovikx-*` — 0 релевантных результатов. `munchkin-localization` — 1 турецкий мод (0★). `kick-the-door` — 2 чужих, не про Munchkin. `level-10` — 1 765, не использовать.
- **npm:** `munchkin` и `gazebo` заняты; `munchkin-multilang-dx-mods` — 404 (свободно); остальные кандидаты свободны. Если будем публиковать CLI — имя `munchkin` не брать.
- **Nexus GraphQL:** игры с «munchkin» нет; моды с «Munchkin» — для других игр. Страницу игры придётся запрашивать.
- **Steam:** 4 DLC; в Guides есть RU/UA/CN/PT-BR, мультиязычного пака нет.
- **Домены (DNS/RDAP, без покупки):** свободны `munchkinl10n.com/.dev`, `munchkin-multilang.com/.dev`, `munchkin-multilang-dx-mods.com/.dev`, `munchkinmultilang.com`, `munchkinbabel.com`, `dungeonpolyglot.com`, `kickthedoor.dev`, `domovikx.com/.dev`; заняты `munchkin.com` (SJG), `kickthedoor.com`.
- **Не проверено:** ручной поиск в Google/Reddit/Discord/itch.io (веб-поиск из песочницы отдавал 403). Перед фиксацией — один ручной прогон по `"munchkin digital" multilang` и `"munchkin" "fan translation"`.

## 6. Рекомендация

- **Имя мода:** **Munchkin Multilang**.
- **Репозиторий:** **`munchkin-multilang-dx-mods`** (URL `munchkin-multilang-dx-mods`; конвенция автора `<Game>-DX-Mods`, **DX = DomovikX**, пример — `w40krt-voicer-dx-mods`).
- **Подзаголовок везде:** «Unofficial fan translation».
- **Бренд/лендинг (опционально):** **Dungeon Polyglot**, домен **`kickthedoor.dev`** (слоган «Kick the door — the game speaks your language»).
- **Почему:** лучшее сочетание SEO, понятности, свободных имён и расширяемости. `-DX-Mods` сразу говорит, что это репозиторий модов от DomovikX, и оставляет место под языковые паки/тулзы; короткий `munchkin-multilang` — запасной, если репозиторий будет ровно под один мод. «Munchkin Polyglot» — хороший запасной, но `multilang` точнее совпадает с тем, как ищут игроки.

### 6.1. Почему `-DX-Mods`

- **DX = DomovikX** — авторский маркер, который уже используется в `w40krt-voicer-dx-mods`; по имени репозитория сразу видно и «моды», и автора.
- Совпадает с конвенцией проектов: `The-Survival-of-Sarah-Rose-Mods`, `Third-Crisis-Neon-Nights-Mods`, `w40krt-voicer-dx-mods`.
- Репозиторий — контейнер: мод, языковые паки, инструменты дампа/сборки, сайт, тесты. `-DX-Mods` не обещает «ровно один мод».
- 26 символов — нормально для GitHub; в установке и заголовках всё равно используется короткое имя мода `Munchkin Multilang`.
- GitHub отображает имя так, как его назовёшь; URL работает в любом регистре. Канон для CLI/папок — `munchkin-multilang-dx-mods`, отображаемое имя можно оставить `Munchkin Multilang DX Mods`.

## 7. Что не брать

- **Gazebo** — занято robotics-симулятором и npm; вне фандома нет смысла.
- **Cheat!** — в мультиплеере читается как читерство; у игры и так есть проблема десинков.
- **Kneepads of Allure и другие 18+ карты** — противоречит правилу «без 18+ в имени».
- **Rosetta** — Rosetta Stone/Apple, сильная занятость смысла.
- **Tower of Babel** — тысячи проектов, нулевая различимость.
- **Level 10** — 1 765 GitHub-проектов, не найти.
- **Munchkin Localization** — сливается с существующими гайдами и звучит официально.

## 8. Открытые вопросы

- [x] Владелец выбрал: мод `Munchkin Multilang`, репозиторий `munchkin-multilang-dx-mods`.
- [ ] Нужен ли отдельный домен или страница на существующем сайте автора.
- [ ] Нужен ли npm-пакет CLI (если да — имя `munchkin` занято, брать `munchkin-multilang`).
- [ ] Проверить вручную Google/Reddit/Discord на «munchkin digital multilang» перед публичным релизом.

## История

- 2026-12-12 — DRAFT: кастинг 30 вариантов, проверка коллизий, топ-5.
- 2026-12-12 — DECIDED: `munchkin-multilang-dx-mods` (DX = DomovikX).
