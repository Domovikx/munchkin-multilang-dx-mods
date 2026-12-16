# Landing UX copy review — Munchkin Multilang (2026-12-16)

Scope: `apps/site/**` copy only (report, no source edits). Owner complaints:
unclear card labels, repeated "Text coverage: 100 %", internal/technical wording,
stale FAQ answers, and copy that does not sell the mod clearly.

Key constraint discovered in code: **the i18n key is the English source string**
(`dict()` in `locales.ts`). Changing English copy means a **new key** (must be
translated into all 22 locales); keeping the English key lets us reuse existing
translations and only fix the Russian (or any other) value.

Facts used (verified from `site.generated.ts`, `manifest.json`, runtime, docs):

- 23 languages in registry: `en` + 22 translated catalogs. All 22 non-EULA PO
  catalogs are **100 %** (manifest `translated == lines`; 3065 or 3069 lines).
- **16 languages in game** = English original + **15 complete translations**
  (`ru, be, pl, it, cs, ja, zh-CN, uk, ko, pt, zh-TW, de, fr, es, tr`; runtime
  `ExtraLocales.cs` adds the 10 extra dropdown options incl. `be`; stock
  dropdown already has `en/fr/de/es/tr`). `be` caveat — see section E.
- **7 translations are ready but not selectable in game yet** (`pt-BR, nl, sv,
da, fi, he, ca`): full PO catalogs, but the game has no Locale asset for them.
- Hero currently computes `gameLocaleCount = languages.filter(stage !== "candidate")`
  = 16. `stage` in the generated data is stale/technical (`zh-CN, ja, pl, it,
cs, ko, tr, zh-TW, uk, pt` are fully shipped yet stored as `planned`; `be` is
  `in-progress` yet in game). **Only split on `stage === "candidate"`**; never
  render `stage` labels.
- Safety claim conflict: landing says "Steam Verify Integrity does not wipe the
  translation", but `README-INSTALL.md` says: _"If Steam removes `winhttp.dll` or
  the plugin, reinstall via the manager."_ Copy below does **not** promise Steam
  verification leaves the mod alone; it says game files are untouched and gives
  the reinstall instruction.
- First launch with BepInEx may take 1–2 minutes longer (`README-INSTALL.md`);
  worth stating once as expectation-setting in "Play".

---

## A. Confusing / stale / technical strings in the current landing

### A1. Language cards and hero stats (owner complaints 1–2)

| Current key (EN source)                                                     | Current RU value                                                      | Why it hurts a regular player                                                                                                               |
| --------------------------------------------------------------------------- | --------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------- |
| `Base game`                                                                 | Базовая игра                                                          | Reads like "base edition of the game", not "original language of the game".                                                                 |
| `Released`                                                                  | Выпущено                                                              | Looks like "the game was released" on the English card; only `ru` has this status (arbitrary).                                              |
| `In progress`                                                               | В процессе                                                            | "Process of what?" — sounds unfinished even though `be` is 100 % translated and playable.                                                   |
| `Planned`                                                                   | Запланировано                                                         | Displayed on `zh-CN, ja, pl, ko, zh-TW, uk, it, cs, pt` — all fully translated and already selectable in game. Directly false for a player. |
| `Candidate`                                                                 | Кандидат                                                              | Candidate for what? Sounds like an internal HR/roadmap term; the text is already finished.                                                  |
| `Game locale`                                                               | Язык игры                                                             | Jargon ("locale"); unclear why some cards have it and others do not.                                                                        |
| `Extra locale`                                                              | Дополнительный язык                                                   | "Extra" relative to what? Implies second-class language.                                                                                    |
| `No game table`                                                             | Нет таблицы игры                                                      | Completely internal (game's localization table). Reads as "no game table" = broken / unsupported.                                           |
| `Text coverage: {percent}`                                                  | Охват текста: 100 %                                                   | Repeated 23× with the same 100 %; QA-sounding and makes a finished translation look like a progress bar.                                    |
| `The list follows the shared language registry and the Steam demand order.` | Список соответствует общему реестру языков и порядку спроса на Steam. | "Shared language registry", "Steam demand order" — internal data model; no value for the player.                                            |
| `Coverage comes from the PO files on every build.`                          | Охват текста рассчитывается по PO-файлам при каждой сборке.           | PO files / builds are developer details.                                                                                                    |
| `Interface languages` (stat `23`)                                           | Языки интерфейса                                                      | Misleading: 23 is the project's UI/site language count; only 16 can be used in game.                                                        |
| `Game locales` (stat `16`)                                                  | Локализации игры                                                      | Jargon + next to "23" looks like 7 languages are missing.                                                                                   |

### A2. Hero

| Current key / RU                                                                                                                           | Problem                                                                                                                                                                                                          |
| ------------------------------------------------------------------------------------------------------------------------------------------ | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `Play Munchkin in your language` / "Играйте в Munchkin на вашем языке"                                                                     | Fine, but "на вашем языке" → "на своём языке" is more natural; lead carries the stale "Cards, rules, jokes..." marketing.                                                                                        |
| Lead: `A free, unofficial fan translation... in the language you actually think in.` / "...на языке, на котором вы действительно думаете." | Slightly gimmicky; does not state the 15 complete translations / no game files changed.                                                                                                                          |
| `Unofficial fan work` / "Неофициальная фанатская работа"                                                                                   | "Работа" sounds like a job; "неофициальный фанатский перевод" is what it is.                                                                                                                                     |
| `No game files changed` / "Файлы игры не изменены"                                                                                         | Past tense; present "не изменяются" is a stronger, ongoing guarantee.                                                                                                                                            |
| `Download manager` / "Менеджер загрузок"                                                                                                   | **Wrong meaning**: every locale translated it as a _download manager_ (ru "Менеджер загрузок", es "Administrador de descargas", pl "Menedżer pobierania", de "Download-Manager"). It is a mod installer/updater. |
| Secondary CTA `GitHub Releases`                                                                                                            | Sends a regular player off GitHub before they saw the languages; better secondary anchor "See languages" (GitHub stays in Download/Footer).                                                                      |

### A3. How it works

| Current key / RU                                                                                                                                                                                                                            | Problem                                                                                                                                                                                                          |
| ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Lead `A runtime hook loads our tables next to the game. Munchkin_Data stays untouched, so Steam Verify Integrity does not wipe the translation.` / "Runtime-хук загружает наши таблицы рядом... Steam Verify Integrity не удаляет перевод." | "Runtime hook", "tables", `Munchkin_Data`, `Steam Verify Integrity` — four technical terms in one sentence; "does not wipe" is also contradicted by `README-INSTALL.md` (Steam can remove `winhttp.dll`/plugin). |
| Step 1 `Pick a language and install the runtime with the manager.` / "...установите runtime через менеджер."                                                                                                                                | "runtime" is jargon; player installs a translation, not a runtime.                                                                                                                                               |
| Step 2 `Launch Munchkin Digital from Steam. The hook appears before the main menu.` / "Хук появится перед основным меню."                                                                                                                   | "Hook appears" is meaningless/scary; also omits where to choose the language and the 1–2 min first launch.                                                                                                       |
| Step 3 `When a new release lands, update from the manager — no full reinstall.` / "Когда выйдет новое издание..."                                                                                                                           | "издание" = book edition, wrong word; "new release lands" is awkward EN.                                                                                                                                         |
| Adv `Survives game updates` / "Выдерживает обновления игры"                                                                                                                                                                                 | Russian "выдерживает" reads like "endures beatings"; body is snarky and absolute ("not a file-replacement ritual").                                                                                              |
| Adv body `Nothing is patched, repacked or replaced inside Munchkin_Data.` / "Ничто внутри Munchkin_Data не изменяется, не перепаковывается..."                                                                                              | Technical folder name; "Ничто ... не перепаковывается" grammatically stiff.                                                                                                                                      |
| Adv `OFL fonts only` + body `Alegreya, Yeseva One, PT Sans and Noto Serif CJK cover... No game fonts are redistributed.` / "Только шрифты OFL... покрывают латиницу..."                                                                     | Font-name dump and license acronym; the player benefit is "all scripts display correctly, no game fonts copied".                                                                                                 |
| Adv `Open, reviewable data` + body `...plain key=value tables built from reviewed PO files.` / "Открытые данные... таблицах ключ=значение... PO-файлов."                                                                                    | Pure developer phrasing; sounds like uncooked data, not an open, checkable translation.                                                                                                                          |

### A4. Download

| Current key / RU                                                                                                                                                      | Problem                                                                                              |
| --------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ---------------------------------------------------------------------------------------------------- |
| `Download` (section + nav) / "Загрузка"                                                                                                                               | "Загрузка" can mean "loading…"; as a nav item/action "Скачать" is natural.                           |
| Lead `Get the manager for Windows or the main archive for a manual install. Files come from GitHub Releases.` / "Скачайте менеджер для Windows или основной архив..." | "основной архив" is unclear for newcomers (main archive = manual install).                           |
| `Main archive` / "Основной архив"                                                                                                                                     | Does not tell the player it is the manual-install package (`main.7z`).                               |
| `Files are hosted on GitHub Releases only. This page never stores game data.` / "Эта страница никогда не хранит игровые данные."                                      | "never stores game data" is odd for a player; trust point should be "no trackers, collects no data". |
| `All releases` / "Все выпуски"                                                                                                                                        | "выпуски" = TV episodes/book issues; "Все релизы" is gamer-standard.                                 |
| `Watch GitHub Releases` / "Следите за выпусками на GitHub"                                                                                                            | Imperative "Следите" slightly pushy; fallback-only state, but fix wording.                           |
| `The first public release is being prepared. Until the legal review is complete...`                                                                                   | Internal legal process exposed; stale once release exists (fallback state).                          |

### A5. Screenshots

Note: screenshot set/ids are being changed in the working tree right now
(`screenshot-alts.ts` already references new keys `Local play in Russian`,
`Local lobby in Polish`, `Main menu in Japanese`, `Combat in Simplified
Chinese` that are not yet in `locales.ts`). Caption recommendations below are
by image content and work for both old and new ids.

| Current key / RU                                                                                                                                                                                      | Problem                                                                                                         |
| ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | --------------------------------------------------------------------------------------------------------------- |
| Lead `Real frames from the running game: Russian UI, Chinese CJK fallback and the runtime language switch. No mockups.` / "...китайский CJK-запасной вариант и переключение языка во время работы..." | "CJK fallback", "runtime language switch" are engine jargon; "Real frames from the running game" is awkward EN. |
| `Local lobby in Russian` / "Локальное лобби на русском языке"                                                                                                                                         | Game screen says "Локальная игра"; "лobby" calque.                                                              |
| `Match hand in Russian` / "Рука в матче на русском языке"                                                                                                                                             | "матч" is not Munchkin's term; frame is a game table with a hand of cards.                                      |
| `Card detail in Russian` / "Подробности карты на русском языке"                                                                                                                                       | Clunky; "текст карты" is what is shown.                                                                         |
| `Language dropdown with extra locales` / "Список языков с дополнительными локалями"                                                                                                                   | "локали" jargon; frame is language selection in the game settings.                                              |
| `Main menu in Simplified Chinese` / "Главное меню на упрощённом китайском"                                                                                                                            | Needs "языке" in Russian.                                                                                       |

### A6. FAQ (stale / technical)

| Current key                                                                                                                                                                                                                        | Current RU                                                                                                                                                                                   | Problem                                                                                                                                      |
| ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | -------------------------------------------------------------------------------------------------------------------------------------------- |
| `Which languages are included?` answer: `Every language from the shared registry appears in the interface. Coverage differs: Russian is complete, some official locales are nearly complete, and candidate languages are planned.` | "В интерфейсе появляются все языки из общего реестра. Поддержка разная: русский полностью готов, некоторые официальные локализации почти завершены, а для других языков планируются работы." | **Stale and contradicting the site**: all 22 catalogs are 100 %; "shared registry", "official locales nearly complete", "planned" are wrong. |
| `Can I help translate?` answer: `Yes. The PO files and the toolchain are open; open an issue or a pull request with your language.`                                                                                                | "Файлы PO и инструментарий открыты; откройте issue или pull request..."                                                                                                                      | PO files/toolchain jargon; stale implication that languages still need translating.                                                          |
| `Where does it install?` answer: `BepInEx, dotnet and the plugin folder sit next to the game. Nothing inside Munchkin_Data is modified.`                                                                                           | "BepInEx, dotnet и папка с плагинами размещаются рядом с игрой..."                                                                                                                           | Names dropped without explanation ("what is dotnet?"); no uninstall info; doesn't answer "will Steam verification wipe it?".                 |
| `What happens after a game update?` answer: `The runtime keeps working while BepInEx is compatible...`                                                                                                                             | "Программа продолжит работать, пока BepInEx остаётся совместимым..."                                                                                                                         | "runtime", "BepInEx compatible" internal; inaccurate tone ("keeps working" vs "usually").                                                    |
| `What are the requirements?` answer: `...The manager is portable and does not need admin rights unless the game folder is protected.`                                                                                              | "Менеджер портативный и не требует прав администратора..."                                                                                                                                   | Fine but "менеджер" first mentioned at FAQ after hero said "Менеджер загрузок"; clarify it installs everything needed.                       |
| `Does multiplayer still work?` answer ends `...follow the game's EULA.`                                                                                                                                                            | "...соблюдайте EULA игры."                                                                                                                                                                   | "EULA" acronym; "подбор игроков" is okay, "пользовательское соглашение игры" friendlier.                                                     |
| `Where are the source and licenses?` answer `...Everything is linked in the footer.`                                                                                                                                               | "Всё указано в футере."                                                                                                                                                                      | "футер" = developer slang; "внизу страницы".                                                                                                 |

### A7. Footer / header / meta

| Current key / RU                                                                                                                                                               | Problem                                                                                                                                                                          |
| ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `Overview` (nav aria-label) / "Обзор"                                                                                                                                          | Navigation landmark named "Overview" is odd for screen readers; "Разделы"/"Навигация" better.                                                                                    |
| `Issues` / "Проблемы"                                                                                                                                                          | "Проблемы" sounds like "the project has problems"; also literal "Problems/Problèmes/Probleme/Problemas" in most locales. Should be "Ошибки и предложения" / "Issues & feedback". |
| `Support (optional)` / "Поддержка (необязательно)"                                                                                                                             | Ambiguous ("support" = tech support?); "Поддержать проект (необязательно)".                                                                                                      |
| `All files stay free. Donations unlock nothing and buy no priority.` / "...Донаты ничего не разблокируют и не обеспечат приоритет."                                            | "разблокируют" calque; "Донаты ничего не открывают и не дают преимуществ."                                                                                                       |
| `Takedown contact` / "Контакт для удаления контента"                                                                                                                           | Scary legal wording for players; it's for rights holders. "Правообладателям" / "Rights holders".                                                                                 |
| `Munchkin is a trademark ... Game assets remain the property of their owners.` / "...Игровые ресурсы остаются собственностью..."                                               | "ресурсы" calque of assets; "Права на игру и её материалы принадлежат их владельцам."                                                                                            |
| Meta description in `App.tsx`: `...every interface language, runtime hook, no game files replaced...` / "...все языки интерфейса, хуки выполнения, без замены игровых файлов." | Google/OG snippet contains stale "every interface language" and the mistranslated "хуки выполнения"; also used by E2E `locales.spec.ts`.                                         |

---

## B. Proposed copy architecture for the Language section

### B1. Hero stats

Replace `23 Interface languages / 16 Game locales / .exe Portable manager` with:

| Value (computed)                                               | EN label                  | RU label               | Meaning                                                        |
| -------------------------------------------------------------- | ------------------------- | ---------------------- | -------------------------------------------------------------- |
| `16` (`languages.filter(l => l.stage !== "candidate").length`) | `Languages in game`       | `Языков в игре`        | English original + 15 complete translations selectable in game |
| `22` (`languages.filter(l => l.code !== "en").length`)         | `Complete translations`   | `Полных переводов`     | 15 in game + 7 ready not in game yet; all PO catalogs 100 %    |
| `.exe`                                                         | `Portable manager` (keep) | `Портативный менеджер` | no installer needed                                            |

This makes numbers add up (15 + 7 = 22 translations; 22 + English = 23 languages) and sells completeness without repeating 100 % on cards.

### B2. Language grid: split into two groups, no coverage UI

**Recommendation: hide neither group, but visually separate "Available in game"
(16) from "Translation ready, not in game yet" (7).** Candidate languages should
not be mixed into the main grid: they are not selectable and are the main source
of "Запланировано / Кандидат / Нет таблицы игры" confusion. Keep them visible in
a quieter secondary block so the 100 % work is shown honestly and players see
that their language is coming (and can ask about it), without pretending it is
available.

- Delete from cards: progress bar, `Text coverage: {percent}`, `STAGE_LABEL`
  badges, `Game locale / Extra locale / No game table` badges, and the PO note.
- One badge per card:
  - in-game group: `In game` / `В игре`, except English card = `Original` / `Оригинал`;
  - ready group: `Not in game yet` / `Пока не в игре` (neutral tone, secondary block visually quieter — no progress bars, no accent color that reads as warning).
- If partial coverage ever returns (`coverage < 1`), show the bar **only** on
  that card (conditional render), not on complete ones. Today all are 1, so no
  coverage UI is rendered at all.
- Section title stays `Languages` / `Языки`.
- Group headings carry live counts via `{count}`; cards stay sorted as generated
  (registry/Steam-share order) inside each group.

### B3. Reuse / delete map for `locales.ts`

- **Keep key unchanged, fix RU value only** (22 translations reused):
  `Download` → "Скачать"; `Play Munchkin in your language` → "Играйте в Munchkin
  на своём языке"; `Unofficial fan work` → "Неофициальный фанатский перевод";
  `No game files changed` → "Файлы игры не изменяются"; `Overview` → "Разделы";
  `Install` → "Установите"; `Play` → "Играйте"; `Update` → "Обновляйте";
  `Game files stay untouched` → "Файлы игры не изменяются"; `Survives game
updates` → "Работает после обновлений игры"; `All releases` → "Все релизы";
  `Released {date}` → "Опубликовано {date}"; `Watch GitHub Releases` → "Смотреть
  релизы на GitHub"; `Main menu in Simplified Chinese` → "Главное меню на
  упрощённом китайском языке"; `Where are the source and licenses?` answer →
  "...Ссылки — внизу страницы."; footer legal/support/fluency lines (see C.8).
- **Keep key unchanged as-is**: `Free`, `Portable manager`, `Languages`, `How it
works`, `Screenshots`, `FAQ`, `Skip to content`, `Manager for Windows`,
  `Portable .exe`, `Version {version}`, `Manifest`, `SHA-256 checksums`, `Size:
{size}`, `GitHub`/`Steam page`/`Steam guide`/`Licenses and notices`, license
  labels, `Back to top`, `Project`, `Licenses`, `Unofficial fan project...`,
  `Main menu in Russian`, and FAQ Q/answers not rewritten below.
- **Delete keys** (no longer rendered; old English texts must not stay in code):
  - stats/cards: `Interface languages`, `Game locales`, `The list follows the
shared language registry and the Steam demand order.`, `Text coverage:
{percent}`, `Base game`, `Released`, `In progress`, `Candidate`, `Game
locale`, `Extra locale`, `No game table`, `Coverage comes from the PO files
on every build.`
  - hero/download: `Download manager`, `GitHub Releases` (only used by hero
    secondary button; if no remaining usage remove key and drop it from
    `BRAND_IDENTICAL` in `locales.test.ts`), `Main archive`, old download lead,
    old footnote.
  - how-it-works: old lead, old step bodies, old advantage titles/bodies listed
    in C.3.
  - screenshots: old lead and old caption keys replaced in C.5.
  - FAQ: old stale answers (Q requirements/install/update/multiplayer/languages/
    help translate) and old meta description.
  - footer: `Issues`, `Takedown contact`.
  - coming-soon fallback: old "first public release is being prepared..." text.
  - Do **not** delete shared keys in `packages/ui/src/i18n/common.ts` (`Official`,
    `Planned`, `Coming soon`, `Support`, etc.) — the manager uses them.
- **New keys** (must be translated into all 22 locales with tooling; RU values
  below are final): numbered N1–N40 in section C.
- Note: the screenshot keys in the current working tree (`Local play in
Russian`, `Local lobby in Polish`, `Main menu in Japanese`, `Combat in
Simplified Chinese`) are not in `locales.ts` yet; coordinate caption keys with
  whoever is editing `screenshot-alts.ts`.

---

## C. Final rewritten copy (EN source key + RU)

### C.1 Hero

| #       | English key (source)                                                                                                                               | Russian                                                                                                                                     |
| ------- | -------------------------------------------------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------- |
| keep    | `Play Munchkin in your language`                                                                                                                   | Играйте в Munchkin на своём языке                                                                                                           |
| **N2**  | Free, unofficial fan translation for Munchkin Digital: 15 complete translations for menus, cards, rules, jokes and DLC. No game files are changed. | Бесплатный неофициальный фанатский перевод Munchkin Digital: 15 полных переводов меню, карт, правил, шуток и DLC. Файлы игры не изменяются. |
| keep    | `Free`                                                                                                                                             | Бесплатно                                                                                                                                   |
| keep    | `Unofficial fan work`                                                                                                                              | Неофициальный фанатский перевод                                                                                                             |
| keep    | `No game files changed`                                                                                                                            | Файлы игры не изменяются                                                                                                                    |
| **N23** | Download the manager                                                                                                                               | Скачать менеджер                                                                                                                            |
| **N1**  | See languages                                                                                                                                      | Посмотреть языки                                                                                                                            |
| **N3**  | Languages in game                                                                                                                                  | Языков в игре                                                                                                                               |
| **N4**  | Complete translations                                                                                                                              | Полных переводов                                                                                                                            |
| keep    | `Portable manager`                                                                                                                                 | Портативный менеджер                                                                                                                        |

Hero primary button uses N23 (`Download the manager`), secondary uses N1
(`See languages`, `href="#languages"`). `GitHub Releases` stays in Download /
Footer links.

### C.2 Languages section

| #       | English key                                                                                                                           | Russian                                                                                                             |
| ------- | ------------------------------------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------- |
| **N5**  | 15 complete translations plus the English original are already in the game. Every translation is finished — menus, cards, rules, DLC. | 15 полных переводов и английский оригинал уже доступны в игре. Все переводы завершены — меню, карты, правила и DLC. |
| **N6**  | Available in game ({count})                                                                                                           | Доступно в игре ({count})                                                                                           |
| **N8**  | In game                                                                                                                               | В игре                                                                                                              |
| **N9**  | Original                                                                                                                              | Оригинал                                                                                                            |
| **N7**  | Translation ready, not in game yet ({count})                                                                                          | Перевод готов, но пока не в игре ({count})                                                                          |
| **N11** | The text is fully translated, but the game does not support these languages yet, so they cannot be selected in the game menu.         | Текст переведён полностью, но игра пока не поддерживает эти языки, поэтому выбрать их в меню игры нельзя.           |
| **N10** | Not in game yet                                                                                                                       | Пока не в игре                                                                                                      |

Do not add "coming soon"/"planned" to N10: there is no committed release date;
"Пока не в игре" is honest and not scary. `{count}` values: 16 and 7.

### C.3 How it works

| #       | English key                                                                                                                                                    | Russian                                                                                                                                                              |
| ------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| **N12** | The mod runs alongside the game and loads the translation from its own files. No game files are changed or replaced.                                           | Мод работает рядом с игрой и загружает перевод из собственных файлов. Файлы игры не изменяются и не заменяются.                                                      |
| keep    | `Install`                                                                                                                                                      | Установите                                                                                                                                                           |
| **N13** | Run the manager, pick your language and install the translation.                                                                                               | Запустите менеджер, выберите язык и установите перевод.                                                                                                              |
| keep    | `Play`                                                                                                                                                         | Играйте                                                                                                                                                              |
| **N14** | Launch Munchkin Digital from Steam: the installed languages appear in the game settings. The first launch with the mod may take a minute or two longer.        | Запустите Munchkin Digital из Steam: установленные языки появятся в настройках игры. Первый запуск с модом может занять на 1–2 минуты дольше.                        |
| keep    | `Update`                                                                                                                                                       | Обновляйте                                                                                                                                                           |
| **N15** | When a new version is out, update the translation in the manager — no need to reinstall the game or start from scratch.                                        | Когда выйдет новая версия, обновите перевод через менеджер — переустанавливать игру или начинать заново не нужно.                                                    |
| keep    | `Game files stay untouched`                                                                                                                                    | Файлы игры не изменяются                                                                                                                                             |
| **N16** | Nothing in the game's data folder is patched, repacked or replaced. The mod only adds its own files next to the game.                                          | В папке с данными игры ничего не изменяется, не перепаковывается и не заменяется. Мод только добавляет свои файлы рядом с игрой.                                     |
| keep    | `Survives game updates`                                                                                                                                        | Работает после обновлений игры                                                                                                                                       |
| **N17** | The translation usually keeps working after game updates. If an update breaks it, install a fresh mod release from the manager — your language choice is kept. | Обычно перевод продолжает работать после обновлений игры. Если обновление его сломает, установите свежий выпуск перевода через менеджер — выбранный язык сохранится. |
| **N18** | Open-license fonts                                                                                                                                             | Шрифты с открытой лицензией                                                                                                                                          |
| **N19** | Cyrillic, Latin, CJK and Hebrew text displays correctly thanks to our own open-license fonts. No game fonts are redistributed.                                 | Кириллица, латиница, иероглифы и иврит отображаются корректно благодаря собственным шрифтам с открытой лицензией. Шрифты из игры не распространяются.                |
| **N20** | Open translation                                                                                                                                               | Открытый перевод                                                                                                                                                     |
| **N21** | Every line of every translation is stored as plain text on GitHub, so anyone can check it or suggest a fix.                                                    | Все строки переводов хранятся обычным текстом на GitHub — любой может их проверить или предложить исправление.                                                       |

Note: "runtime hook via BepInEx/dotnet" stays accurate and is explained in FAQ
(where it installs) for players who want details; the marketing layer says
"mod runs alongside the game".

### C.4 Download

| #                  | English key                                                                                                       | Russian                                                                                                   |
| ------------------ | ----------------------------------------------------------------------------------------------------------------- | --------------------------------------------------------------------------------------------------------- |
| keep               | `Download` (nav, section title, archive button)                                                                   | Скачать                                                                                                   |
| **N22**            | Download the portable manager for Windows, or the archive for a manual install. All files are on GitHub Releases. | Скачайте портативный менеджер для Windows или архив для ручной установки. Все файлы — на GitHub Releases. |
| keep               | `Manager for Windows`                                                                                             | Менеджер для Windows                                                                                      |
| keep               | `Portable .exe`                                                                                                   | Портативный .exe                                                                                          |
| keep               | `Released {date}`                                                                                                 | Опубликовано {date}                                                                                       |
| keep               | `Size: {size}`                                                                                                    | Размер: {size}                                                                                            |
| keep               | `Game files stay untouched`                                                                                       | Файлы игры не изменяются                                                                                  |
| keep               | `Survives game updates`                                                                                           | Работает после обновлений игры                                                                            |
| **N23**            | Download the manager                                                                                              | Скачать менеджер                                                                                          |
| keep               | `All releases`                                                                                                    | Все релизы                                                                                                |
| **N24**            | Manual install archive                                                                                            | Архив для ручной установки                                                                                |
| keep               | `Version {version}`                                                                                               | Версия {version}                                                                                          |
| keep               | `Manifest` / `SHA-256 checksums`                                                                                  | Манифест / Контрольные суммы SHA-256                                                                      |
| **N25**            | All downloads come from GitHub Releases. This page has no trackers and collects no data.                          | Все загрузки идут с GitHub Releases. На странице нет трекеров, и она не собирает данные.                  |
| **N26** (fallback) | The first public release is coming soon. In the meantime, follow the repository and GitHub Releases.              | Первый публичный выпуск скоро выйдет. А пока следите за репозиторием и GitHub Releases.                   |
| keep (fallback)    | `Coming soon` / `Watch GitHub Releases`                                                                           | Скоро / Смотреть релизы на GitHub                                                                         |

Optional layout note: the raw `sha256: …` line in the archive card wraps mid-hash
and looks technical; show short `sha256: 7cfd…6d93` with full hash in the
checksums link, or move it under a muted "Проверка файла" row.

### C.5 Screenshots

| #                               | English key                                                                                                                            | Russian                                                                                                                    | Maps to content                                                                |
| ------------------------------- | -------------------------------------------------------------------------------------------------------------------------------------- | -------------------------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------ |
| **N27**                         | Real screenshots from the game with the translation installed: Russian and Chinese interface, cards and the language menu. No mockups. | Настоящие скриншоты игры с установленным переводом: русский и китайский интерфейс, карты и меню выбора языка. Без макетов. | Section lead                                                                   |
| keep                            | `Main menu in Russian`                                                                                                                 | Главное меню на русском языке                                                                                              | main-menu-ru                                                                   |
| **N31**                         | Language selection in the game settings                                                                                                | Выбор языка в настройках игры                                                                                              | language-dropdown-ru (replaces `Language dropdown with extra locales`)         |
| **N28**                         | Local game in Russian                                                                                                                  | Локальная игра на русском языке                                                                                            | local-play-ru (replaces `Local lobby in Russian`)                              |
| **N29**                         | Game table in Russian                                                                                                                  | Игровой стол на русском языке                                                                                              | match-hand-ru (replaces `Match hand in Russian`)                               |
| **N30**                         | Card text in Russian                                                                                                                   | Текст карты на русском языке                                                                                               | card-detail-ru (replaces `Card detail in Russian`)                             |
| keep                            | `Main menu in Simplified Chinese`                                                                                                      | Главное меню на упрощённом китайском языке                                                                                 | main-menu-zh-cn                                                                |
| extra (new ids in working tree) | `Local lobby in Polish`                                                                                                                | Локальное лобби на польском языке                                                                                          | local-lobby-pl — keep/set RU value (key already added in `screenshot-alts.ts`) |
| extra                           | `Main menu in Japanese`                                                                                                                | Главное меню на японском языке                                                                                             | main-menu-ja                                                                   |
| extra                           | `Combat in Simplified Chinese`                                                                                                         | Бой на упрощённом китайском языке                                                                                          | combat-zh-cn                                                                   |
| extra                           | `Local play in Russian`                                                                                                                | Локальная игра на русском языке                                                                                            | local-play-ru (if key uses this wording instead of N28, reuse RU value)        |

Captions should name what is visibly on screen; avoid "локали", "CJK", "runtime".

### C.6 FAQ (questions kept where possible)

| Slot                     | English key                                                                                                                                                                                                                                                                                                                                                                                                                                                  | Russian                                                                                                                                                                                                                                                                                                                                                                                                                                                                |
| ------------------------ | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Q                        | `Is this official?`                                                                                                                                                                                                                                                                                                                                                                                                                                          | Это официально?                                                                                                                                                                                                                                                                                                                                                                                                                                                        |
| A                        | keep existing                                                                                                                                                                                                                                                                                                                                                                                                                                                | keep existing                                                                                                                                                                                                                                                                                                                                                                                                                                                          |
| Q                        | `Do I need to own the game?`                                                                                                                                                                                                                                                                                                                                                                                                                                 | Нужно ли мне владеть игрой?                                                                                                                                                                                                                                                                                                                                                                                                                                            |
| A                        | keep existing                                                                                                                                                                                                                                                                                                                                                                                                                                                | keep existing                                                                                                                                                                                                                                                                                                                                                                                                                                                          |
| Q                        | `Is it free?`                                                                                                                                                                                                                                                                                                                                                                                                                                                | Это бесплатно?                                                                                                                                                                                                                                                                                                                                                                                                                                                         |
| A                        | keep existing                                                                                                                                                                                                                                                                                                                                                                                                                                                | keep existing                                                                                                                                                                                                                                                                                                                                                                                                                                                          |
| Q                        | `What if the rights holders ask to remove it?`                                                                                                                                                                                                                                                                                                                                                                                                               | Что, если правообладатели потребуют удалить проект?                                                                                                                                                                                                                                                                                                                                                                                                                    |
| A                        | keep existing                                                                                                                                                                                                                                                                                                                                                                                                                                                | keep existing                                                                                                                                                                                                                                                                                                                                                                                                                                                          |
| Q                        | `What are the requirements?`                                                                                                                                                                                                                                                                                                                                                                                                                                 | Какие требования?                                                                                                                                                                                                                                                                                                                                                                                                                                                      |
| A **N32**                | Windows 10 or 11 and the Steam version of Munchkin Digital. The manager is a portable .exe: it needs no admin rights unless the game folder is protected, and it installs everything else the mod needs.                                                                                                                                                                                                                                                     | Windows 10 или 11 и версия Munchkin Digital из Steam. Менеджер — портативный .exe: он не требует прав администратора, если папка игры не защищена, и сам устанавливает всё необходимое для мода.                                                                                                                                                                                                                                                                       |
| Q                        | `Where does it install?`                                                                                                                                                                                                                                                                                                                                                                                                                                     | Куда он устанавливается?                                                                                                                                                                                                                                                                                                                                                                                                                                               |
| A **N33**                | The manager adds the mod's own files to the game folder: BepInEx, dotnet, the plugin and two loader files (winhttp.dll and doorstop_config.ini). Files of the game itself, including Munchkin_Data, are not modified. If Steam's file verification removes the loader files, reinstall the mod from the manager.                                                                                                                                             | Менеджер добавляет в папку игры только файлы мода: BepInEx, dotnet, плагин и два файла запуска (winhttp.dll и doorstop_config.ini). Файлы самой игры, включая Munchkin_Data, не изменяются. Если проверка целостности в Steam удалит файлы запуска, установите мод заново через менеджер.                                                                                                                                                                              |
| Q                        | `What happens after a game update?`                                                                                                                                                                                                                                                                                                                                                                                                                          | Что происходит после обновления игры?                                                                                                                                                                                                                                                                                                                                                                                                                                  |
| A **N34**                | The translation usually keeps working after game updates. If an update breaks it, install a fresh mod release from the manager — your language choice is kept.                                                                                                                                                                                                                                                                                               | Обычно перевод продолжает работать после обновлений игры. Если обновление его сломает, установите свежий выпуск перевода через менеджер — выбранный язык сохранится.                                                                                                                                                                                                                                                                                                   |
| Q                        | `Does multiplayer still work?`                                                                                                                                                                                                                                                                                                                                                                                                                               | Будет ли работать мультиплеер?                                                                                                                                                                                                                                                                                                                                                                                                                                         |
| A **N35**                | The mod changes displayed text only. It does not affect gameplay, matchmaking or account data. Use it at your own risk and follow the game's terms of service.                                                                                                                                                                                                                                                                                               | Мод изменяет только отображаемый текст и не влияет на игровой процесс, подбор игроков или данные аккаунта. Используйте его на свой страх и риск и соблюдайте пользовательское соглашение игры.                                                                                                                                                                                                                                                                         |
| Q                        | `Which languages are included?`                                                                                                                                                                                                                                                                                                                                                                                                                              | Какие языки включены?                                                                                                                                                                                                                                                                                                                                                                                                                                                  |
| A **N36**                | 16 languages are available in the game: English plus 15 complete translations — Russian, Belarusian, Polish, Italian, Czech, Japanese, Simplified Chinese, Traditional Chinese, Ukrainian, Korean, Portuguese, German, French, Spanish and Turkish. Seven more languages — Portuguese (Brazil), Dutch, Swedish, Danish, Finnish, Hebrew and Catalan — are also fully translated, but the game does not support them yet, so they cannot be selected in-game. | В игре доступно 16 языков: английский и 15 полных переводов — русский, белорусский, польский, итальянский, чешский, японский, упрощённый китайский, традиционный китайский, украинский, корейский, португальский, немецкий, французский, испанский и турецкий. Ещё 7 языков — португальский (Бразилия), нидерландский, шведский, датский, финский, иврит и каталанский — тоже переведены полностью, но игра пока их не поддерживает, поэтому выбрать их в игре нельзя. |
| Q                        | `Can I help translate?`                                                                                                                                                                                                                                                                                                                                                                                                                                      | Могу ли я помочь с переводом?                                                                                                                                                                                                                                                                                                                                                                                                                                          |
| A **N37**                | Yes. All 22 translations are complete, so the most useful help now is proofreading: report awkward wording or mistakes in GitHub Issues, or send a pull request with fixes.                                                                                                                                                                                                                                                                                  | Да. Все 22 перевода уже готовы, поэтому сейчас особенно нужна вычитка: сообщайте о неудачных фразах и ошибках в GitHub Issues или присылайте pull request с исправлениями.                                                                                                                                                                                                                                                                                             |
| Q                        | `Where are the source and licenses?`                                                                                                                                                                                                                                                                                                                                                                                                                         | Где исходники и лицензии?                                                                                                                                                                                                                                                                                                                                                                                                                                              |
| A keep key               | keep English, update RU: `Код — MIT, перевод — CC BY-NC 4.0, а шрифты — OFL 1.1. Ссылки — внизу страницы.`                                                                                                                                                                                                                                                                                                                                                   |                                                                                                                                                                                                                                                                                                                                                                                                                                                                        |
| Q **N41** (optional new) | How do I remove the mod?                                                                                                                                                                                                                                                                                                                                                                                                                                     | Как удалить мод?                                                                                                                                                                                                                                                                                                                                                                                                                                                       |
| A **N42** (optional)     | Open the manager and choose Remove mod. For a manual install, delete the BepInEx and dotnet folders, winhttp.dll, doorstop_config.ini and the plugin folder.                                                                                                                                                                                                                                                                                                 | Откройте менеджер и нажмите «Удалить мод». При ручной установке удалите папки BepInEx и dotnet, файлы winhttp.dll и doorstop_config.ini и папку плагина.                                                                                                                                                                                                                                                                                                               |

Optional Q41/Q42 is a strong trust point (easy removal) and fits FAQ; verify
against manager's actual labels ("Remove mod" exists in manager catalog:
"Удалить мод").

### C.7 Footer

| #                      | English key                                                                                         | Russian                                                                                               |
| ---------------------- | --------------------------------------------------------------------------------------------------- | ----------------------------------------------------------------------------------------------------- |
| keep                   | `Unofficial fan project. Not affiliated with Dire Wolf Digital or Steve Jackson Games.`             | Неофициальный фанатский проект. Не связан с Dire Wolf Digital или Steve Jackson Games.                |
| keep (RU value update) | `Munchkin is a trademark of Steve Jackson Games. Game assets remain the property of their owners.`  | Munchkin — товарный знак Steve Jackson Games. Права на игру и её материалы принадлежат их владельцам. |
| keep                   | `Project`, `Licenses`, `GitHub`, `Steam page`, `Steam guide`, `Licenses and notices`, `Back to top` | as is                                                                                                 |
| **N38**                | Issues & feedback                                                                                   | Ошибки и предложения                                                                                  |
| keep (RU value update) | `All releases`                                                                                      | Все релизы                                                                                            |
| keep (RU value update) | `Support (optional)`                                                                                | Поддержать проект (необязательно)                                                                     |
| keep (RU value update) | `All files stay free. Donations unlock nothing and buy no priority.`                                | Перевод остаётся бесплатным. Донаты ничего не открывают и не дают преимуществ.                        |
| keep (RU value update) | `Code MIT · Translation CC BY-NC 4.0 · Fonts OFL`                                                   | Код MIT · Перевод CC BY-NC 4.0 · Шрифты OFL                                                           |
| **N39**                | Rights holders                                                                                      | Правообладателям                                                                                      |
| keep (RU value update) | `Built with TypeScript, React and Vite. No trackers, no external CDNs.`                             | Сайт сделан на TypeScript, React и Vite. Без трекеров и внешних CDN.                                  |

### C.8 Meta / header

| #                      | English key                                                                                                                                          | Russian                                                                                                                                                          |
| ---------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| keep                   | `Munchkin Multilang — unofficial multilingual fan translation for Munchkin Digital`                                                                  | keep existing                                                                                                                                                    |
| **N40**                | Free fan translation for Munchkin Digital: 15 complete translations in game, 22 in total, no game files changed. Portable manager, releases and FAQ. | Бесплатный фанатский перевод Munchkin Digital: 15 полных переводов в игре, 22 всего, файлы игры не изменяются. Портативный менеджер, релизы и ответы на вопросы. |
| keep (RU value update) | `Overview` (nav aria-label)                                                                                                                          | Разделы                                                                                                                                                          |

---

## D. Locale catalog checks (quick pass)

What was checked: all 99 keys, 22 locale values each (extraction + Latin-word
scan for non-Latin locales + sampled semantic check); previous review's 124
fixes are present. No untranslated English duplicates were found (the existing
`locales.test.ts` guard already enforces this outside brand tokens). The main
problems are **wrong-meaning translations of ambiguous English keys**, which the
key renames above eliminate:

- `Download manager` — wrong in **all 22 locales** (it is a generic download
  manager/utility, not a mod installer): ru "Менеджер загрузок", be "Менеджэр
  спампоўвання", pl "Menedżer pobierania", es "Administrador de descargas", pt
  "Gestor de transferências", pt-BR "Gerenciador de downloads", it "Gestore
  download", nl "Downloadbeheerder", he "מנהל הורדות", etc. → replaced by N23.
- `No game table` — literal "game table" in all locales (ru "Нет таблицы игры",
  de "Keine Spieltabelle", fr "Aucune table de jeu"...). Deleted.
- `Candidate` — zh-CN "候选版本", zh-TW "候選版本" = "release candidate"
  (wrong); de/fr "Version candidate" same. Deleted.
- `The list follows the shared language registry...` — literal calque of
  "registry"/"demand order" in all locales. Deleted.
- `Issues` — ru "Проблемы", be "Проблемы", cs "Problémy", de "Probleme", es
  "Problemas", pt-BR "Problemas", nl "Problemen", sv "Problem", da "Problemer",
  fi "Ongelmat", ca "Problemes" — reads as "problems with the project" instead
  of bug tracker. Renamed N38 (needs 22-locale translation).
- `Takedown contact` — literal legal scare in ru/be/uk ("Контакт для удаления
  контента/матэрыялаў/контенту") and calques elsewhere. Renamed N39.
- `In progress` de "Im Gange" (idiomatic but odd on a card), pl "W toku" —
  deleted anyway.
- `Overview` ru "Обзор" — value updated to "Разделы" (other locales: update
  later if needed).
- Stale/incorrect claims in ru: meta description "хуки выполнения" (wrong
  sense of runtime hooks), hero lead "...в языке, на котором вы действительно
  думаете" (slightly gimmicky), FAQ "Планируются работы" (stale), "футере"
  (dev slang), "Выдерживает обновления" (awkward) — all replaced.

New keys needing translations: **N1–N40** (all 22 non-en locales; `{count}`
placeholder in N6/N7 must be preserved; N9 "Original" and N8 "In game" are short
badges — check length in cards for de/fr/es/cs/fi). N38/N39/N23/N18/N20 are
short titles; tooling can batch-translate them. `locales.test.ts` guards to
update: `BRAND_IDENTICAL` (remove `GitHub Releases` if the hero key is deleted;
`Manifest` / `Portable .exe` remain), keys count `>= 80` still satisfied
(99 − ~43 removed + ~40 new ≈ 96). E2E `apps/site/e2e/locales.spec.ts` hardcodes
the old meta description (line 34, 208) and a Danish phrase from the old
Screenshots lead (line 615); `site.spec.ts` checks "Interface languages" and
old stats — update tests with implementation. `screenshot-alts.ts` is already
mid-edit in the working tree and references keys not yet present in
`locales.ts`; sync caption keys (section C.5).

---

## E. Additional issues spotted

1. **Data model is misleading for display.** `LANGUAGE_REGISTRY` stages store
   shipped languages as `planned` (zh-CN, ja, pl, ko, zh-TW, uk, it, cs, pt) and
   `be` as `in-progress` while all are 100 % and selectable. Any future UI that
   renders `stage` literally will lie again. Either derive display state from
   `stage === "candidate"` only (as proposed) or fix stages in
   `packages/core/src/languages.mts` so `planned` means "not implemented yet"
   (out of scope for copy, worth a follow-up).
2. **"Steam Verify Integrity does not wipe the translation" is not guaranteed**
   (`README-INSTALL.md` says Steam may remove `winhttp.dll` or plugin and asks to
   reinstall via manager). The new copy removes that promise and explains the
   reinstall path in FAQ N33 instead.
3. **Belarusian (`be`) special case.** `README-INSTALL.md` says `be` has no game
   slot and requires `General.Language = be` in the plugin config, while
   `ExtraLocales.cs` lists `be` in the dropdown and the landing counts it among
   the 16 in-game languages. Verify what a fresh manager install actually does
   for `be`; if manual config is still needed, either add a footnote in the
   Languages block/FAQ or update `README-INSTALL.md`. This report follows the
   owner's stated count (16 in game incl. `en` with `be`).
4. **README.md is stale** ("MVP... RU only; status in progress; 23 languages,
   MVP Russian only") relative to landing/release manifest; not landing copy,
   but a player clicking GitHub from the landing sees conflicting status. Worth
   a separate sync.
5. **First launch expectation**: BepInEx first launch may take 1–2 minutes
   (README-INSTALL); included in N14 so players don't think the game hung.
6. **Uninstall answer** absent from FAQ; optional N41/N42 adds a trust signal
   ("easy to remove").
7. **Raw SHA-256 display**: long hash wraps in the archive card and reads as
   noise; consider truncated display/copy button (visual change, optional).
8. **Screenshot alt/caption dual use**: captions double as `alt`; the proposed
   captions stay descriptive for screen readers. With new screenshot ids
   (`main-menu-ja`, `combat-zh-cn`, `local-lobby-pl`, `local-play-ru`), ensure
   `SCREENSHOT_ALT_KEYS` covers every id in generated `SITE_DATA.screenshots`
   and has no English fallback leaking ("Main menu in Russian" fallback in
   Hero/Screenshots is currently a hardcoded literal fallback key — fine only
   if all ids are mapped).
9. **`GitHub Releases` secondary CTA** sends players away from the page; moving
   it down to Download/Footer and using `See languages` (N1) keeps players on
   the sales path. `All releases` remains right next to the download cards.
10. **Russian nav labels**: `FAQ` currently "Часто задаваемые вопросы" is long
    in header at 1440 (fits, but "Вопросы и ответы" is shorter/cleaner); optional
    RU value change for `FAQ` key. `Screenshots` "Скриншоты" fine.
