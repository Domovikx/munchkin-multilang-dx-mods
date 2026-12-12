# Munchkin Digital — лицензии, дисклеймеры и сторонние уведомления

- **Статус:** DRAFT (внешний ресёрч по CC/BepInEx/Steam/Nexus ещё дополняется)
- **Дата:** 2026-12-12
- **Связанные:** `01-research.md`, `02-brd.md`, `03-naming.md`
- **Важно:** это инженерная рекомендация, а не юридическое заключение. Перед публикацией крупного релиза стоит показать текст юристу.

## 1. Задача

Сделать бесплатный фан-перевод/мод, у которого есть:

- понятная **free-лицензия** на наш код и наш перевод;
- **отказ от ответственности** (unofficial, not affiliated, as-is, no warranty, liability);
- **сторонние уведомления** для BepInEx/Doorstop (LGPL-2.1), Il2CppInterop (LGPL-3.0), Harmony (MIT), .NET (MIT), шрифтов OFL;
- правило **takedown** по первому требованию правообладателя;
- отсутствие платного доступа и paywall;
- минимум перераспространения оригинального текста игры.

## 2. Как это сделано в наших проектах

### 2.1. TSSR (`The-Survival-of-Sarah-Rose-Mods`)

- `LICENSE` — **CC BY-NC 4.0** на весь проект (перевод, озвучка, файлы), с кратким пересказом на русском, 18+ и disclaimer.
- README — блок `Legal notice`: unofficial fan work, not affiliated/endorsed, AI-generated content, 18+, as-is, free mods, donations never gate access.
- Плюс: просто, один файл, понятно игроку.
- Минус: CC BY-NC не рекомендуют для кода; нет отдельных third-party notices; нет разбора BepInEx/LGPL; `LICENSE` не попадает в релизный архив; нет takedown; CC «на всё» конфликтует с OFL-шрифтами (их нельзя перелицензировать под CC).

### 2.2. Neon (`Third-Crisis-Neon-Nights-Mods`)

- `LICENSE` — **MIT только для кода** (скрипты, дампер, рантайм, установщик); в шапке прямо сказано, что ассеты/тексты/голоса не лицензируются.
- `NOTICE-FANWORK.md` — права, отсутствие ассетов игры, голоса, takedown, деньги; двуязычный (RU/EN).
- `package.json` — `"license": "MIT"`.
- Плюс: юридически точнее; отделяет код от контента; есть takedown и money-блок; пофайловые лицензии шрифтов едут в релизе.
- Минус: нет `THIRD-PARTY-NOTICES` для BepInEx/Harmony/dotnet; Harmony MIT-текст лежит в `vendor/`, но не едет с DLL в релизе; `LICENSE`/`NOTICE-FANWORK` не попадают в релизный архив; нет EULA-раздела.

### 2.3. W40KRT (`w40krt-voicer-dx-mods`)

- В README заявлено: MIT для кода, некоммерческое использование аудио/данных, права у правообладателей.
- Отдельного `LICENSE` нет; `package.json` без `license`; нет `NOTICE`, `THIRD-PARTY`, takedown, донат-блока.
- В релиз едут BASS/BASSOPUS (free for non-commercial), Concentus, Newtonsoft.Json, System.* — без лицензионных текстов.
- Вывод: для Munchkin так не делаем; заявленный MIT должен быть файлом, сторонние компоненты — в notices.

### 2.4. `e33-defense-cue` — пример NOTICE производной работы

- `LICENSE` — MIT с сохранением copyright апстримов.
- `NOTICE.md` — поимённые кредиты Riposte, Graded Defense, исследовательских проектов; «derivative work»; trademark disclaimer.
- Это лучший образец того, как оформить «мы стоим на чужом коде/исследованиях»; берём структуру для `CREDITS.md`.

### 2.5. Вывод

Для Munchkin берём **гибрид**:

- от Neon — разделение «код / контент», `NOTICE-FANWORK`, takedown, money;
- от TSSR — простой CC BY-NC для перевода и понятный legal-блок в README;
- от e33 — `CREDITS.md`/NOTICE производной работы;
- добавляем то, чего нет ни там, ни там: **THIRD-PARTY-NOTICES**, **LGPL-2.1 для BepInEx/Doorstop**, **LGPL-3.0 для Il2CppInterop**, **EULA-RISK** и **лицензии в релизном архиве**.

Антипримеры среди конкурентов: у Atanvaron (RU) и Stockgolm (UA) нет ни LICENSE, ни дисклеймера; релиз Stockgolm вдобавок везёт атласы игровых шрифтов `CaslonAntique`/`Quasimodo` и BepInEx/.NET без единого LICENSE/NOTICE. Это ровно то, чего мы не повторяем.

## 3. Варианты лицензий

- **A. MIT на код + CC BY-NC 4.0 на перевод/данные (рекомендуется).**
  - Плюсы: код переиспользуемый; перевод нельзя продать; атрибуция; разделение ответственности; совместимо с BepInEx LGPL (наш плагин — отдельная сборка).
  - Минусы: два файла/две модели; CC не для кода; нужно объяснять, что покрывает что.
- **B. Одна CC BY-NC 4.0 на всё (как TSSR).**
  - Плюсы: просто, один файл.
  - Минусы: CC не рекомендуют для кода; MIT-совместимость и переиспользование кода хуже; всё равно нужны third-party notices.
- **C. MIT на всё.**
  - Плюсы: максимально просто для кода.
  - Минусы: кто угодно может продавать перевод; нет NC-защиты; плохо для фан-перевода.
- **D. GPL-3.0 / AGPL.**
  - Плюсы: копилефт, код остаётся открытым.
  - Минусы: тяжело для мода; требует раскрытия исходников; может конфликтовать с EULA игры и с LGPL-экосистемой; избыточно.
- **E. Своя «fan translation license» (free for non-commercial, attribution, no warranty).**
  - Плюсы: можно написать простыми словами.
  - Минусы: юридическая неопределённость; CC уже стандарт и понятен людям.

**Рекомендация: A.** Почему не одна CC на всё: Creative Commons прямо не рекомендует CC для программного обеспечения (нет патентных/исходных формулировок), а MIT — OSI-лицензия, привычная для кода и совместимая с BepInEx-экосистемой. CC BY-NC остаётся для перевода/данных, где важны атрибуция и запрет продажи.

**CC BY-NC 4.0 или CC BY-NC-SA 4.0?** Для перевода бери **CC BY-NC 4.0** (проще, как TSSR, совместимее с сообществом). SA-вариант (`CC BY-NC-SA 4.0`) имеет смысл, только если принципиально важно, чтобы форки перевода не закрывались; он конфликтует с чужим текстом внутри `.po` и усложняет совместимость. В любом случае нужен scope statement: лицензия покрывает **наш вклад** (переводческие решения, глоссарий, наши строки), а не оригинальный текст игры, который включён в файл как необходимый носитель.

## 4. Рекомендуемая модель

- **Код и инструменты** (плагин, дампер, сборка, установщик, скрипты): **MIT**.
- **Перевод и данные** (`*.po`, `*.txt`, глоссарий, собранные таблицы): **CC BY-NC 4.0** (при желании — CC BY-NC-SA 4.0).
  - Лицензия покрывает только наш вклад; права на оригинальный текст, персонажей и игру — у Dire Wolf Digital и Steve Jackson Games.
  - Scope statement: «лицензия не распространяется на оригинальный текст игры, включённый в файл как необходимый носитель перевода».
  - NonCommercial: нельзя продавать перевод/мод; донаты — не оплата контента.
- **Шрифты:** только **OFL 1.1** (Noto, Rubik, PT и т.п.); тексты лицензий — в `LICENSES/` и рядом со шрифтами.
- **Сторонние компоненты:** BepInEx — **LGPL-2.1**, Doorstop (`winhttp.dll`) — **LGPL-2.1**, Il2CppInterop — **LGPL-3.0**, Harmony — **MIT**, Cpp2IL/AsmResolver — **MIT**, .NET — **MIT** + third-party notices; всё в `THIRD-PARTY-NOTICES.md`.
- **Игра:** никаких ассетов игры в релизе; только наши тексты/код; требуется купленная копия.
- **Деньги:** проект бесплатный; донаты добровольные; нет платного доступа, нет «эксклюзива за подписку».

## 5. Что лицензируем и что нет

- **Лицензируем:** наш код, наши переводы, наши метаданные/глоссарии, наши инструменты.
- **Не лицензируем и не распространяем:** оригинальный текст игры, таблицу `en_US` целиком, шрифты/текстуры/звуки игры, персонажей, логотипы, торговые марки.
- **Release data:** только `key=translation` (стабильный ключ → наш перевод). Английский оригинал остаётся в игре; мы не кладём его в архив. PO-файлы для разработки могут содержать `msgid`, но в релизный архив они не входят.
- **Торговые марки:** `Munchkin`, `Munchkin Digital`, `Dire Wolf`, `Steve Jackson Games` — собственность правообладателей; используем только для описания совместимости, без логотипов и официального брендинга.

## 6. Файлы и их содержание

### 6.1. `LICENSE`

- MIT для кода (полный текст).
- Шапка: «MIT — только код; перевод/данные — CC BY-NC 4.0; ассеты игры не лицензируются».
- Copyright: `© 2026 Domovikx`.

### 6.2. `LICENSE-CONTENT` (или раздел в `LICENSE`)

- CC BY-NC 4.0: ссылка на legalcode, краткий пересказ (attribution, non-commercial, no additional restrictions, no warranty, liability, termination).
- Явно: «покрывает только наш перевод; оригинальный текст — Dire Wolf/SJG».
- Русский и английский.

### 6.3. `NOTICE-FANWORK.md`

Двуязычный (RU/EN), по образцу Neon:

- некоммерческая фан-работа; не связаны с Dire Wolf/SJG, не представляем их;
- точная формула SJG: «This material is not official and is not endorsed by Steve Jackson Games» / «Этот материал не является официальным и не одобрен Steve Jackson Games»;
- товарные знаки: «Munchkin is a registered trademark of Steve Jackson Games. All rights reserved»; игра — «© Dire Wolf Digital, LLC, under license from Steve Jackson Games»; ссылка на официальную страницу продукта; без логотипов и trade dress;
- права на игру/текст/персонажей — у правообладателей;
- не распространяем ассеты игры; перевод — производный текст, работает только поверх купленной копии;
- наш код — MIT, перевод — CC BY-NC 4.0; это не лицензия на игру; scope statement/carve-out на оригинальный текст;
- EULA/ToS игры могут запрещать модификацию/перевод; установка — на ответственность пользователя; мы не призываем к нарушению EULA и не поддерживаем пиратство;
- takedown: контакт (GitHub Issues + email), удаление по первому обращению;
- деньги: бесплатно, донаты не оплата, платного доступа нет;
- приватность: нет телеметрии; сеть — только обновления;
- «as is», без гарантий; автор не отвечает за ущерб, потерю данных, проблемы с аккаунтом.

### 6.4. `THIRD-PARTY-NOTICES.md`

- **BepInEx** — LGPL-2.1; версия, ссылка на репозиторий/тег, copyright BepInEx Team; полный текст в `LICENSES/LGPL-2.1.txt`; предложение исходников (source offer) на 3 года.
- **Doorstop (UnityDoorstop, `winhttp.dll`)** — LGPL-2.1; copyright NeighTools/UnityDoorstop; текст в `LICENSES/LGPL-2.1.txt`; source offer.
- **Il2CppInterop** — LGPL-3.0; copyright BepInEx Team/Il2CppInterop contributors; полный текст в `LICENSES/LGPL-3.0.txt`; source offer.
- **Harmony/HarmonyX (0Harmony)** — MIT; copyright Andreas Pardeike/BepInEx; текст в `LICENSES/MIT.txt` (общий MIT; Harmony — тот же текст).
- **Cpp2IL / MonoMod / Mono.Cecil / AsmResolver / Iced / LibCpp2IL** — MIT (проверить по конкретным репозиториям); тексты в `LICENSES/`.
- **Gee.External.Capstone** — MIT; **dobby** — Apache-2.0; тексты в `LICENSES/`.
- **.NET 6 runtime** — MIT; `LICENSES/MIT.txt` + ссылка на Microsoft `THIRD-PARTY-NOTICES.TXT` в `LICENSES/README.md`.
- **Шрифты** — OFL 1.1; `LICENSES/OFL-*.txt`.
- **UnityPy/AssetRipper** (если попадут в релиз/тулзу) — их лицензии; если только dev-dependency, не обязаны, но лучше указать. Сам AssetRipper-приложение — GPL-3.0, `AssetRipper.Primitives/CIL` — MIT; не путать.

### 6.5. `EULA-RISK.md` (внутренний, не для игроков)

- Цитаты EULA/ToS Dire Wolf и политики SJG (с датой и ссылкой).
- Решение владельца «идём / не идём» и дата.
- Takedown-runbook: кто удаляет, что удаляет, как отвечает, где зеркала.
- Запрет на платный доступ и «донат за ранний доступ».
- Список того, что нельзя шипить: игровые шрифты, ассеты, оригинальное аудио, `eula.*` без юрпроверки.

### 6.6. `CREDITS.md`

- BepInEx, Doorstop, Harmony, Il2CppInterop, Cpp2IL/AsmResolver, .NET — с лицензиями и ссылками.
- Шрифты — OFL/Apache, пофайлово.
- AI-модели (если используются для перевода/озвучки) — название, версия, лицензия, ссылка; веса не едут, но кредит нужен.
- Исследовательские проекты/дамперы/референсы — по образцу `e33-defense-cue/NOTICE.md`.
- Dire Wolf / Steve Jackson Games — как правообладатели, без намёка на одобрение.

### 6.7. `README` — legal-блок

Коротко, 5–7 пунктов:

- unofficial fan work, not affiliated/endorsed;
- requires purchased copy; no game assets;
- code MIT, translation CC BY-NC 4.0;
- as-is, no warranty/liability;
- EULA/ToS risk — user responsibility;
- takedown contact;
- free, donations never gate access.

### 6.8. `README-INSTALL` — юридический футер

- те же 3–4 строки + takedown-ссылка;
- «в архиве нет игровых ассетов и полной `en_US`»;
- «удаление — удалить папку/файлы, игра возвращается в ваниль».

### 6.9. Сайт/лендинг — футер и FAQ

- «Unofficial fan translation… not affiliated with Dire Wolf / Steve Jackson Games»;
- «requires a purchased copy»;
- «free; donations are optional and unlock nothing»;
- ссылка на takedown;
- 18+ не добавляем: Munchkin — не adult-игра (не копируем блок TSSR автоматически).

### 6.10. `docs/legal/donations.md`

- формулировки для Boosty/Patreon/Ko-fi/Nexus;
- «донат — благодарность, не оплата контента»;
- запрет «донат за ранний доступ»;
- ссылки на `nexus-ops/MAP.md` и `indie-ops/docs/selling-posts.md`.

### 6.11. В игре (опционально)

- Пункт «About / Legal» в меню мода: версия, лицензии, ссылка на NOTICE, «not affiliated», кнопка «открыть папку с лицензиями».
- Это не заменяет файлы, но повышает доверие.

## 7. BepInEx/Doorstop LGPL-2.1 и Il2CppInterop LGPL-3.0: что обязаны сделать мы

- В архив кладём **полные тексты LGPL-2.1 и LGPL-3.0** и copyright notices BepInEx/Doorstop/Il2CppInterop. Официальный архив BepInEx **не содержит** LICENSE/NOTICE — обязанность закрывает распространитель сборки, то есть мы.
- Пишем, что BepInEx, Doorstop и Il2CppInterop используются, покрыты LGPL и что мы их не модифицировали (или публикуем изменения). Держим их отдельными DLL, без ILMerge/ILRepack/обфускации.
- Даём **source offer**: ссылки на точные теги/релизы (BepInEx build #, Doorstop tag, Il2CppInterop tag) + обещание прислать исходники по запросу; письменное предложение действует минимум 3 года. Для сборок BepInEx фиксируем номер build/хеш.
- Наш плагин — отдельная сборка, лицензирован MIT; это не делает BepInEx/Doorstop/Il2CppInterop MIT. LGPL-2.1 §5 прямо говорит, что «work that uses the Library» само по себе не производная; §6 разрешает распространять связку на наших условиях при выполнении notices/source offer.
- Если мы модифицируем BepInEx/Doorstop/Il2CppInterop — изменения публикуем под соответствующей LGPL.
- `.NET` runtime: версию диктует BepInEx 6 IL2CPP (сейчас .NET 6, EOL upstream) — это не наш выбор; следуем BepInEx и не подменяем runtime отдельно. Включаем MIT-текст и ссылку на Microsoft `THIRD-PARTY-NOTICES.TXT`; не выдаём за наш код.
- Если не хотим тащить LGPL-бинарники в архив — можно сделать установщик, который скачивает BepInEx с официального релиза; UX хуже, но обязанностей распространителя меньше.

## 8. Шрифты

- Только OFL 1.1 (Noto, Rubik, PT Serif/Sans и т.п.).
- Текст лицензии — рядом со шрифтом и в `LICENSES/`.
- Если шрифт имеет Reserved Font Name и мы его модифицируем/сабсетим — переименовываем (требование OFL).
- Шрифты из игры (`CaslonAntique`, `Quasimodo`) **не распространяем**; если нужен кириллический дисплейный шрифт — берём OFL-аналог.
- В README/NOTICE перечисляем шрифты и их лицензии.

## 9. Релизные данные и приватность

- В релизе — только `key=translation`; никакой полной таблицы `en_US`, никаких оригинальных ассетов.
- В PO-репозитории `msgid` может быть английским (нужен для перевода), но это не релизный артефакт; если репозиторий публичный, это остаётся риском, который фиксируем.
- Никакой телеметрии; сеть — только проверка/скачивание обновлений.
- Логи не содержат личных данных; никнеймы/аккаунты не логируем.

## 10. Донаты и площадки

- Файлы бесплатны; донаты — добровольная поддержка, не оплата и не подписка на контент.
- Нет платного доступа, нет «раннего доступа за деньги», нет «эксклюзивных языков за подписку».
- Steam guide/ZOG/PlayGround/4PDA — витрины; файлы — GitHub Releases/лендинг. В Steam-гайде — только лендинг и техссылки, без донат-ссылок в «Основной информации» (правило автора).
- **Steam:** Online Conduct запрещает рекламу, продажу контента и «попрошайничество»; SSA §2 — личный некоммерческий use; §4.B формально называет моды «unauthorized» (кроме явно разрешённых); §6.A даёт Valve широкую лицензию на UGC, которую наш CC не может отменить. Поэтому Steam-гайд — витрина, а не хостинг и не место для донат-давления.
- **Nexus:** страницы игры нет; если появится — File Submission Guidelines требуют соблюдать лицензии/соглашения игры, переводы — только как дополнение к оригиналу со ссылкой на него, без рекламы других сайтов; донаты — только внешние ссылки, без paywall и «донат за развитие»; AI-контент тегировать.
- Boosty/Ko-fi — ссылки в README/посте, не в установщике как обязательный шаг; файлы бесплатны, подписка не гейтит контент.

## 11. Takedown

- Контакт: GitHub Issues репозитория + email автора (указать в NOTICE).
- «Удалим материал по первому обращению, без споров и условий».
- Не спорить публично, не переносить контент на зеркала после требования.
- Если удалили перевод — оставить в репозитории только код/тулзы, если они не нарушают прав.

## 12. Чек-лист релиза

- [ ] `LICENSE` (MIT + пояснение про контент).
- [ ] `LICENSE-CONTENT` (CC BY-NC 4.0, RU/EN).
- [ ] `NOTICE-FANWORK.md` (RU/EN: права, ассеты, EULA, takedown, деньги, приватность; точная формула SJG + trademark).
- [ ] `THIRD-PARTY-NOTICES.md` (BepInEx LGPL-2.1, Doorstop LGPL-2.1, Il2CppInterop LGPL-3.0, Harmony MIT, .NET MIT + THIRD-PARTY-NOTICES, шрифты OFL).
- [ ] `LICENSES/` с полными текстами LGPL-2.1, LGPL-3.0, MIT, OFL.
- [ ] `CREDITS.md` (компоненты, шрифты, AI-модели, исследования).
- [ ] `EULA-RISK.md` (внутренний, с решением владельца).
- [ ] `SOURCE-OFFER.md` (точные версии/хеши BepInEx/Doorstop/Il2CppInterop/.NET и порядок запроса исходников).
- [ ] README legal-блок + `README-INSTALL` футер.
- [ ] Сайт/лендинг: футер и FAQ с fanwork/disclaimer.
- [ ] `docs/legal/donations.md` (формулировки для Boosty/Nexus/Steam).
- [ ] В архиве нет ассетов игры и полной `en_US`.
- [ ] BepInEx/Doorstop/Il2CppInterop source offer/ссылки на теги.
- [ ] Harmony MIT-текст едет с DLL.
- [ ] Шрифты OFL + тексты.
- [ ] Нет paywall; донаты добровольные.
- [ ] Takedown-контакт.
- [ ] Проверка архива: `7z t`, список файлов, хэши; лицензии внутри архива, не только в репозитории.

## 13. Открытые вопросы

- [ ] CC BY-NC 4.0 или CC BY-NC-SA 4.0 для перевода? Рекомендация: CC BY-NC 4.0 (проще, как TSSR); SA — если важно, чтобы форки не закрывались.
- [ ] Публичный репозиторий с PO (msgid = английский) или приватный? Влияет на риск перераспространения текста.
- [ ] Нужен ли отдельный EULA для мода или достаточно NOTICE + README?
- [ ] Кто контакт для takedown: GitHub Issues, email, и то и другое?
- [ ] Запрашивать ли разрешение у Dire Wolf support / SJG licensing до релиза? Рекомендация: да, хотя бы попытка; отказ фиксируем в `EULA-RISK.md`.
- [ ] Нужна ли юридическая консультация перед релизом (рекомендация: да, если проект выходит за 1–2 языка).
- [ ] Включать ли `THIRD-PARTY-NOTICES` в игру (About) или только в архив?
- [ ] Публиковать ли Steam-гайд с учётом SSA §4.B (моды «unauthorized») или ограничиться лендингом/GitHub/ZOG?

## 14. История

- 2026-12-12 — DRAFT: модель MIT + CC BY-NC 4.0, файлы, LGPL, шрифты, takedown.

## 15. Источники (проверено 2026-12-12)

- BepInEx 6 — LGPL-2.1: [LICENSE](https://github.com/BepInEx/BepInEx/blob/master/LICENSE), [README](https://github.com/BepInEx/BepInEx), [docs](https://docs.bepinex.dev/master/), [BE builds](https://builds.bepinex.dev/projects/bepinex_be).
- BepInEx 5 — MIT (не наш случай): [v5.4.23.6 LICENSE](https://raw.githubusercontent.com/BepInEx/BepInEx/v5.4.23.6/LICENSE).
- UnityDoorstop — LGPL-2.1: [NeighTools/UnityDoorstop](https://github.com/NeighTools/UnityDoorstop).
- Il2CppInterop — LGPL-3.0: [LICENSE](https://raw.githubusercontent.com/BepInEx/Il2CppInterop/master/LICENSE), [NuGet](https://api.nuget.org/v3/registration5-semver1/il2cppinterop.runtime/index.json).
- Harmony — MIT: [LICENSE](https://raw.githubusercontent.com/pardeike/Harmony/master/LICENSE); HarmonyX — MIT: [BepInEx/HarmonyX](https://github.com/BepInEx/HarmonyX).
- Cpp2IL — MIT: [LICENSE](https://raw.githubusercontent.com/SamboyCoding/Cpp2IL/development/LICENSE).
- .NET — MIT: [LICENSE.TXT](https://raw.githubusercontent.com/dotnet/runtime/main/LICENSE.TXT), [THIRD-PARTY-NOTICES](https://raw.githubusercontent.com/dotnet/runtime/main/THIRD-PARTY-NOTICES.TXT).
- LGPL-2.1/3.0: [LGPL-2.1](https://www.gnu.org/licenses/old-licenses/lgpl-2.1.html), [LGPL-3.0](https://www.gnu.org/licenses/lgpl-3.0.html).
- CC: [FAQ](https://creativecommons.org/faq/), [NonCommercial](https://wiki.creativecommons.org/wiki/NonCommercial_interpretation), [CC BY-NC 4.0](https://creativecommons.org/licenses/by-nc/4.0/legalcode).
- Производные работы: [US Copyright Office Circular 14](https://www.copyright.gov/circs/circ14.pdf), [Berne Art. 8](https://www.law.cornell.edu/treaties/berne/8.html).
- SJG: [Online Policy](https://www.sjgames.com/general/online_policy.html) (обновлено 12.08.2026).
- Dire Wolf: [EULA/ToS](https://www.direwolfdigital.com/eula/).
- Steam: [SSA](https://store.steampowered.com/subscriber_agreement/?l=english), [Online Conduct](https://store.steampowered.com/online_conduct/?l=english).
- Nexus: [Donation guidelines](https://help.nexusmods.com/article/77-donation-options-guidelines), [File submission guidelines](https://help.nexusmods.com/article/28-file-submission-guidelines).
- Практика: [Atanvaron guide](https://steamcommunity.com/sharedfiles/filedetails/?id=2967045028), [Stockgolm/munchkin-ua](https://github.com/Stockgolm/munchkin-ua), [Wand RU Patcher](https://github.com/LockBB1/Wand-RU-Patcher).
