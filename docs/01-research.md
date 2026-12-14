# Munchkin Digital — ресёрч перед БТ

- **Статус:** DRAFT
- **Дата:** 2026-12-12
- **Метод:** локальный анализ установленной Steam-копии (buildid 22202510) + открытые источники. Каждый факт — с источником и датой проверки; непроверенное помечено.
- **Связанные документы:** `02-brd.md`, `03-naming.md`, исходная задача: `indie-ops/tasks/2026-12-12-munchkin-digital-localization.md`.

## 0. TL;DR

- Игра на Unity 2022.3.62f2, IL2CPP, Addressables + Unity Localization. Текст лежит в обычном `TextAsset` (`key=value`), 15 языковых таблиц, 3 132 ключа, ~34,6 тыс. слов.
- В меню игры есть 11 Locale-ассетов: en, fr, de, es-ES, tr, it, ja, pl, ru, cs, zh-CN. Полные официальные — en/de/fr/es/tr; русский, польский, итальянский, японский, китайский и чешский заполнены на 8,9–13,0 % (максимум — ja 398/3071).
- Ключи стабильные: 99,91 % ключей переживают апдейт; +786 / −2, изменено 79. Это делает PO-мёрж при апдейте дешёвым.
- Все существующие локализации — моноязычные и в основном файловые. Лучший технический образец — `Stockgolm/munchkin-ua`: BepInEx 6 IL2CPP + Harmony-патч `TextAsset.text`, файлы игры не меняются, перевод обновляется с GitHub. Но он только для украинского, с машинным добором строк, и поддержка AutoMod остановлена 22.11.2026.
- Главная техническая ловушка — CDN: `game.cfg` содержит `BroadcastingLocalizationURL`, игра тянет локализацию с сервера Dire Wolf и может игнорировать локальные файлы; строку нельзя удалить (зависание), моды подменяют значение. Рантайм-перехват загруженного текста безопаснее файловой замены.
- Шрифты: `CaslonAntique-Bold` не содержит кириллицу и часть диакритики; в игре есть динамический `LiberationSans SDF - Fallback` (кириллица) и Noto SC/JP/KR (CJK). Нужен прототип, чтобы проверить, хватает ли фолбэка для русского/польского/чешского.
- Юридически это серая зона с прямым запретом: EULA Dire Wolf запрещает modify/reverse engineer/derivative works, ToS Dire Wolf отдельно запрещает **translate**, политика Steve Jackson Games не разрешает использовать copyrighted text без разрешения. Решение идти в проект — за владельцем; документ фиксирует риск.
- Nexus: страницы игры нет, Steam Workshop нет. Каналы — GitHub + лендинг + Steam guide/ZOG/PlayGround/4PDA; Steam-гайд уже удаляли в 2023.

## 1. Игра и рынок

- **Steam:** App ID 1722860, разработчик и издатель Dire Wolf, релиз 2023-03-09, Early Access 2022-12-01. Жанр — цифровая настольная карточная игра по Munchkin (Steve Jackson Games). Онлайн PvP, cross-platform, достижения, требуется аккаунт Dire Wolf. [Steam AppDetails](https://store.steampowered.com/api/appdetails?appids=1722860&l=english), [страница](https://store.steampowered.com/app/1722860/Munchkin_Digital/).
- **Обзоры:** 1 380 обзоров, 76 % положительных; последние 30 дней — 10 обзоров, 80 % положительных. [Steam Store](https://store.steampowered.com/app/1722860/Munchkin_Digital/).
- **Цена:** 360 ₽ (на 2026-12-12), DLC по 82–385 ₽.
- **DLC:** Unnatural Axe (2392090, 2023-06-28), Clerical Errors (2840360, 2024-07-15), Pixels & Paper Promos (3008510, 2024-11-25), Pathfinder (4130930, 2025-12-09). [Steam search](https://store.steampowered.com/search/?term=Munchkin).
- **Официальные языки:** Steam-метаданные перечисляют 6 (EN, FR, ES-ES, ES-LatAm, DE, TR), но в самой игре 5 полных Locale-ассетов: `en-US`, `fr-FR`, `de-DE`, `es-ES`, `tr-TR`; отдельного `es-419` в бандле нет — LatAm, вероятно, обслуживается `es-ES`. В таблице локализации языков больше (15), но не все имеют Locale-ассет.
- **Установленная копия:** `C:\Program Files (x86)\Steam\steamapps\common\Munchkin Digital`, buildid `22202510`, `LastUpdated` 2026-03-14, размер 358 259 482 байта, depots 1722861. [appmanifest_1722860.acf](<file:///C:/Program%20Files%20(x86)/Steam/steamapps/appmanifest_1722860.acf>).
- **Версия игры:** по независимым трекерам — 2.1.0 (обновление 10–11.03.2026); клиент из комментария к UA-гайду — 2.1.0.1303, сервер — 2.1.1.380. [TouchArcade](https://toucharcade.com/games/munchkin-digital), [iPa4Fun](https://ipa4fun.com/history/640499), [Steam guide stockgolm](https://steamcommunity.com/sharedfiles/filedetails/?id=3306410065).
- **Спрос:**
  - RU-русификатор Atanvaron: 200 оценок, 11 460 уникальных посетителей Steam-гайда, 312 добавлений в избранное, 201 комментарий; на ZOG — 4 261 скачивание файла, 16 823 просмотра профиля. [Steam guide](https://steamcommunity.com/sharedfiles/filedetails/?id=2967045028), [ZOG](https://zoneofgames.ru/games/munchkin_digital/files/7811.html).
  - UA stockgolm: 53 оценки, 1 308 посетителей, 57 избранных. [Steam guide](https://steamcommunity.com/sharedfiles/filedetails/?id=3306410065).
  - UA SkyNak: 36 оценок, 1 057 посетителей; мод мёртв. [Steam guide](https://steamcommunity.com/sharedfiles/filedetails/?id=3132269900).
  - CN 橙月: 139 посетителей, 5 избранных; файловая замена. [Steam guide](https://steamcommunity.com/sharedfiles/filedetails/?id=3661079978).
- **Вывод:** спрос на русский подтверждён, но рынок занят одним актуальным игроком (Atanvaron). Наша ниша — не «ещё один русификатор», а мультиязычный пакет, который не ломается обновлениями.

## 2. Технический профиль

### 2.1. Движок и сборка

- **Unity 2022.3.62f2** (ProductVersion `2022.3.62f2 (7670c08855a9)`, заголовок AssetBundle `2022.3.62f2`). [Munchkin.exe version info, локально].
- **IL2CPP:** `GameAssembly.dll` 61,6 МБ + `Munchkin_Data/il2cpp_data/Metadata/global-metadata.dat` 16,8 МБ. Значит Harmony напрямую не работает; нужен BepInEx 6 IL2CPP + Il2CppInterop (как в UA-моде).
- **Addressables:** 147 бандлов в `Munchkin_Data/StreamingAssets/aa/StandaloneWindows64`, каталог `aa/catalog.json`. В каталоге — `localization-locales_assets_all.bundle` и ассеты `Assets/… (ru-RU).asset` и т.п.
- **Unity Localization + SmartFormat:** в метаданных есть `UnityEngine.Localization`, `LocalizationSettings`, `LocalizedString`, `SmartFormat`, `Canis.utils.localization`, `GetLocalizationKey`, `LocalizationManager_RealType`. [global-metadata.dat, локально].
- **TMP:** текст рисуется TextMeshPro; в метаданных — `TMP_FontAsset`, `TMP_Text`, `TextMeshProUGUI`.

### 2.2. Раскладка файлов (важное)

```text
Munchkin Digital/
  Munchkin.exe
  GameAssembly.dll
  Munchkin_Data/
    game.cfg
    resources.assets
    StreamingAssets/
      Localization/win/localization        # AssetBundle с 15 TextAsset (таблица строк)
      aa/StandaloneWindows64/              # 147 Addressables-бандлов
      aa/StandaloneWindows64/localization-locales_assets_all.bundle  # 11 Locale-ассетов
      Data/Base-Door.bin, Base-Treasure.bin, ...  # данные карт (не текст)
```

- `Localization/win/localization` — 443 721 байт, UnityFS AssetBundle; внутри 15 `TextAsset` с именами локалей (`en_US`, `ru_RU`, …) и один `AssetBundle`.
- `localization-locales_assets_all.bundle` — 2 782 байта, 11 `MonoBehaviour`-ассетов `UnityEngine.Localization.Locale`.
- `Data/*.bin` — .NET BinaryFormatter-подобные данные карт (`kin.canis.archetypes.KinArchetype`), текст карт в них не лежит: имена/описания берутся из таблицы локализации по ключам.

### 2.3. Таблица локализации

- Формат: построчный `key=value`, UTF-8, заголовок `#_=_`. Пример: `button.back=Back`, `base.door.<uuid>.name=PLUTONIUM DRAGON`, `base.door.<uuid>.text=+3 against...`.
- 15 таблиц: `cs_CZ`, `de_DE`, `en_US`, `es_ES`, `fr_FR`, `it_IT`, `ja_JP`, `ko_KR`, `pl_PL`, `pt_PT`, `ru_RU`, `tr_TR`, `uk_UA`, `zh_CN`, `zh_TW`.
- `en_US` в текущей версии: **3 132 ключа**, **3 071 непустой**, **34 612 слов**, **194 983 символа**. 61 пустое значение — это в основном `pathfinder.*.badstuff` (у монстра нет Bad Stuff); заполнять их нельзя. В старой версии (бэкап): 2 348 ключей. Канонически без заголовка `#_=_`: 3 131 ключ / 3 070 непустых; POT пропускает 61 пустую строку и 1 identical duplicate → **3 069 записей** (`docs/translation/progress.md`).
- **Контентные классы:**

| Класс                                | Ключей | Слов   | Доля слов | Комментарий                                                                        |
| ------------------------------------ | ------ | ------ | --------- | ---------------------------------------------------------------------------------- |
| Карты (5 наборов)                    | 1 162  | 13 966 | 40 %      | 522 UUID: base 165, unnaturalaxe 102, clericalerrors 103, pixels 5, pathfinder 147 |
| Сообщения (kin/log/prompt/ai/dialog) | 1 310  | 11 190 | 32 %      | игровые события, лог, подсказки                                                    |
| UI (меню, мультиплеер, магазин)      | 407    | 3 318  | 10 %      | кнопки, настройки, ошибки                                                          |
| Обучение t1/t2                       | 100    | 2 233  | 6 %       | длинные реплики                                                                    |
| Правила                              | 55     | 3 590  | 10 %      | самый длинный средний текст                                                        |
| Игровые термины                      | 89     | 299    | 1 %       | типы карт, фазы                                                                    |
| Прочее                               | 9      | 16     | —         | —                                                                                  |

- Ключи: `kin.*` — 740, `base.*` — 323, `log.*` — 323, `pathfinder.*` — 369, `clericalerrors.*` — 233, `unnaturalaxe.*` — 224, `prompt.*` — 158, `t1.*` — 67, `button.*` — 61, `rules.*` — 55, `ai.*` — 55, `multiplayer.*` — 50, `settings.*` — 48, `marketing.*` — 41.
- `eula.*` — 4 ключа, 974 слова (юридический текст). Не переводить без юридической проверки; исключение из покрытия.
- `marketing.*` — 41 ключ, 634 слова (описания игры внутри игры). Можно переводить.

### 2.4. Языки и Locale-ассеты

- **В меню игры (Locale-ассеты, 11):** `en-US`, `fr-FR`, `de-DE`, `es-ES`, `tr-TR`, `it-IT`, `ja-JP`, `pl-PL`, `ru-RU`, `cs-CZ`, `zh-CN`.
- **В таблице, но без Locale-ассета (4):** `ko_KR`, `pt_PT`, `uk_UA`, `zh_TW` — в файле только 395 ключей; выбрать их в штатном меню нельзя.
- **Покрытие (переведено / 3 071 непустой `en_US`):**
  - `de_DE` — 2 918; `es_ES` — 2 951; `fr_FR` — 2 951; `tr_TR` — 2 851 (официальные, почти полные, но есть дыры Pathfinder и устаревшие строки).
  - `ja_JP` — 398; `pl_PL` — 397; `zh_CN` — 392; `it_IT` — 391; `cs_CZ` — 378; `ru_RU` — **273** (8,9 %).
  - `ko_KR` — 359; `zh_TW` — 359; `uk_UA` — 343; `pt_PT` — 297. В этих файлах только 395 ключей: отсутствуют 2 737 ключей из 3 132 (3 132 − 395), поэтому покрытие по ключам — 12,6 %, хотя внутри файла переведено 359 из 395.
- У всех частичных локалей **0 карт, 0 правил, 0 обучения** — только UI/меню/мультиплеер.
- Найдена контаминация в официальных файлах: TR `button.purchase = 구매` (корейский), TR `date.today = 本日`, PL `button.purchase = 購買`, PT `button.purchase = Придбати`, UK `button.restart = 다시 시작`. Это класс дефектов для QA-гейта.
- **Вывод:** для русского, польского, итальянского, чешского, японского и китайского нужно перевести ~30–32 тыс. слов на язык (весь корпус, не только UI). Для ko/pt/uk/zh-TW сначала нужна регистрация Locale-ассета.

### 2.5. Стабильность ключей и трудозатраты

- Переход old → new: 2 348 → 3 132 ключа; **+786 / −2**, изменено 79 значений (19 косметических, 60 смысловых).
- Стабильность: UUID-ключи **100 %** (791/791), семантические **99,9 %** (1 555/1 557), итого **99,91 %** ключей переиспользуемы.
- Рост: pathfinder +369 (новый DLC), messages +284, UI +112, game terms +18, rules +2.
- EN менял терминологию: `Kick Down the Door → Kick Open the Door`, `Expansions → Sets`, убрал префикс `CURSE!` у названий карт. Это не «новые строки», а смысловые изменения — нужен триаж, а не только добор.
- Дубли: 2 808 уникальных значений на 3 071 ключ (263 «лишних», 8,6 %); 40 повторов названий карт, 83 повтора текстов; 46 из 786 новых ключей закрываются translation memory (5,9 %).
- **Трудозатраты (оценка @300 слов/час):**

| Пакет                              | Слов        | Часов      |
| ---------------------------------- | ----------- | ---------- |
| 4 официальных: добор               | 1 799       | ~6         |
| 6 частичных (ru/ja/zh_CN/cs/it/pl) | 190 960     | ~637       |
| 4 заглушки (ko/pt/uk/zh_TW)        | 128 785     | ~429       |
| **Итого 14 локалей**               | **321 544** | **~1 072** |

- 10 языков автора — подмножество: `de/fr/es` (официальные) + `it/ja/pl/ru/zh` (частичные) + `ko/pt` (заглушки). `tr`, `cs`, `uk`, `zh-TW` в этот набор не входят; для них оценка считается отдельно.

- Русский: ~32 тыс. слов, ~107 часов «с нуля» при 300 словах/час; с LLM-черновиком и вычиткой — быстрее, но QA всё равно нужен.
- Расширение длины: FR ×1,22, DE ×1,19, ES ×1,15, TR ×1,09 — учитывать в UI-лимитах.
- Это в 2 раза меньше, чем у Neon (17 389 переводимых записей), и в 20 раз меньше, чем у TSSR (68 тысяч строк).

### 2.6. Разметка и плейсхолдеры

- В тексте встречаются `<i>`, `<b>`, `<br>`, `\n`, `{0}`, `[name]`, `%`, кавычки-ёлочки/типографские, CAPS-названия карт.
- Примеры: `base.door.<uuid>.text=+1 to Run Away.\nYou go up one level for every monster you <i>help someone else</i> kill.`; `log.curse.effect.bo=[name] is cursed...`; `multiplayer.blockplayer=Blocking {0} will hide their messages...`.
- QA должен проверять сохранность токенов, парность тегов, количество переносов, CAPS-стиль и отсутствие машинных артефактов.
- `\n` и `<br>` — разные способы переноса; нельзя заменять один на другой без проверки вёрстки.

### 2.7. Шрифты

- В `resources.assets` 9 Font-ассетов:
  - `CaslonAntique-Bold` (TTF 294 глифа, нет кириллицы, нет части польской/чешской диакритики);
  - `Quasimodo Regular` (101 глиф, CAPS-заголовки);
  - `LiberationSans` (2 331 глиф, есть кириллица и Latin Extended);
  - `NotoSansSC-VariableFont_wght` (30 890 глифов), `NotoSansJP` (16 732), `NotoSansKR` (23 174);
  - `PerfectDOSVGA437` (281 глиф);
  - дубли `CaslonAntique-Bold` и `Quasimodo`.
- В Addressables есть TMP-ассеты `CaslonAntique-Bold` (214 символов), `LiberationSans SDF` (250 символов, 1 fallback), `LiberationSans SDF - Fallback` (0 символов, dynamic), `NotoSansSC/JP/KR SDF`.
- `CaslonAntique-Bold` TMP-ассет — dynamic (m_AtlasPopulationMode = 1), источник — TTF без кириллицы. `LiberationSans SDF - Fallback` — dynamic, источник — LiberationSans с кириллицей.
- Практический вывод: кириллица, скорее всего, рендерится через динамический fallback LiberationSans; но это нужно проверить в живой игре. Если нет — понадобится свой динамический TMP-шрифт (свободный OFL-шрифт с кириллицей), а не шрифты игры.
- CJK: Noto SC/JP/KR покрывают иероглифы; для китайского/японского/корейского нужна проверка вёрстки и кеглей.
- Нельзя распространять шрифты, извлечённые из игры (в т.ч. `data/fonts` из UA-релиза).

### 2.8. CDN, обновления, кэш

- `game.cfg`:
  - `BroadcastingLocalizationURL=https://munchkin.cdn.direwolfdigital.com/content/{0}/localization`
  - `BroadcastingVersionURL=https://munchkin.cdn.direwolfdigital.com/content/{0}/AssetBundles`
  - `UpdateCheckURL=https://munchkin.cdn.direwolfdigital.com/update/{0}.json?cb={1}`
- В метаданных: `BroadcastProvider`, `BroadcastingLocalizationURL`, `BroadcastingAssetURL`, `BroadcastingCachedVersion`, `BroadcastingVersionURL`, `Asset bundle {0} of version {1} was not in the cache. Downloading...`, `Offline localization not found.`
- По разбору на ZOG: при наличии интернета игра тянет локализацию с CDN и игнорирует локальные файлы; без интернета берёт локальные. Удалить строку нельзя — игра зависает; можно подставить своё значение. Моды используют `BroadcastingLocalizationURL=localization atnvru` (macOS-инструкция stockgolm) или заменяют файлы. [ZOG-тред](https://forum.zoneofgames.ru/topic/71843-poisk-igrovogo-teksta-v-igrah-ot-dire-wolf/).
- Дополнительно игра держит зашифрованную `LocalizationDB.db` в `%APPDATA%\..\LocalLow\Dire Wolf Digital\`; кэш пересоздаётся при смене языка. [ZOG-тред](https://forum.zoneofgames.ru/topic/71843-poisk-igrovogo-teksta-v-igrah-ot-dire-wolf/).
- **Следствие:** рантайм-хук на `TextAsset.text` должен срабатывать и для локальной, и для скачанной таблицы; файловая замена без нейтрализации CDN может не работать. Это ключевой пункт прототипа.

### 2.9. Мультиплеер

- Online PvP, cross-platform, требуется аккаунт Dire Wolf. [Steam AppDetails](https://store.steampowered.com/api/appdetails?appids=1722860&l=english).
- Типичная ошибка при входе с русификатором: «не удалось войти в систему, пожалуйста убедитесь что ваш клиент обновлён». По гайду лечится VPN на момент логина; после входа пароль не спрашивается. Это региональная доступность сервиса, а не следствие мода. [Steam guide](https://steamcommunity.com/sharedfiles/filedetails/?id=3008573383).
- Версия перевода жёстко привязана к билду: Atanvaron указывает отдельные версии для 1.7.3.1053 и 1.7.3.1090; при рассинхроне — краш. [ZOG](https://forum.zoneofgames.ru/topic/71969-munchkin-digital/?page=3).
- Десинки и фризы есть и в ванильной игре; официальный фикс — «close+reload, Do Not resign»; Dire Wolf закрывал пачку софтлоков в 2.0.6. [Steam guide MaruPig](https://steamcommunity.com/sharedfiles/filedetails/?id=2959204520), [patch notes 2.0.6](https://store.steampowered.com/news/app/1722860).
- Совместимость DLC (Pathfinder Interoperability) — зона разработчика; не вмешиваться в логику DLC.
- **Требование:** мод меняет только текст/шрифты, не сетевой слой и не логику; при несовпадении версий — предупреждение.

## 3. Существующие решения

### 3.1. Atanvaron — русский (текущий лидер)

- Установка: exe-инсталлятор (Windows) или `autorun.command` (macOS) с бэкапом; скачивание с Яндекс.Диска, Boosty-бандла, Google Drive, 4PDA; Steam-гайд + ZOG.
- Актуальная версия: 2.1.0.1303 от 11.03.2026 (ZOG), под текущую игру. В гайде прямо: «при обновлении игры русская локализация слетает, необходимо переустанавливать в соответствии с версией игры».
- Охват: текст, DLC (обновляет под версии игры); 4 261 скачивание на ZOG, 200 оценок, 196 подписчиков Boosty, подписка 100 ₽/мес, 68 проектов в каталоге.
- Риски: файловая замена, exe-инсталлятор (дважды ложные срабатывания антивируса), привязка к билду, один язык.
- [Steam guide](https://steamcommunity.com/sharedfiles/filedetails/?id=2967045028), [ZOG](https://zoneofgames.ru/games/munchkin_digital/files/7811.html), [каталог](https://atanvaron90.github.io/russifiers/), [Boosty](https://boosty.to/atanvaron_).

### 3.2. Stockgolm — украинский AutoMod+

- Установка: распаковать `MunchkinUA-x.y.z.zip` в папку игры (BepInEx, `winhttp.dll`, `doorstop_config.ini`, `dotnet`); первый запуск 1–2 минуты.
- Версии: Doorstop 4.6.0, BepInEx **6.0.0-be.793**, .NET 6.0.7, Harmony 2.10.2, Il2CppInterop 1.5.3. Плагин `MunchkinUA.dll` (32 КБ).
- Технология: Harmony-**postfix** на `UnityEngine.TextAsset.text` (getter); фильтр по имени (`en_US`/`uk_UA`/`ru_RU`) и длине (>1000). Слои: встроенный `uk_UA.txt` → remote с GitHub (ETag, `If-None-Match`) → машинный `uk_UA.auto.txt` (TSV `key\thash\tvalue`, `hash = SHA1(english)[:10]`; при изменении EN машинный перевод инвалидируется).
- Шрифты: подменяет внутренние таблицы `TMP_FontAsset` (faceInfo, glyphTable, characterTable, atlas) и текстуру атласа, принудительно `Static`; только `CaslonAntique-Bold`, `CaslonAntique-NumeralStroke`, `Quasimodo-Numeral`. Кириллица — 74 глифа (ru+uk), польских/чешских диакритик нет.
- Плюсы: файлы игры не меняются, переживает обновления и проверку целостности Steam, перевод тянется с GitHub, есть автодобор новых строк через Google Translate, per-locale архитектура легко расширяется.
- Минусы: только украинский; машинный перевод новых строк без человеческой вычитки; `remoteTask.Wait(4s)` в главном потоке (фриз при медленной сети); remote без подписи/пиннинга; Google Translate отправляет строки игры наружу; поддержка AutoMod остановлена 22.11.2026; код плагина не в репозитории (только `README.md` и `uk_UA.txt`); шрифты из игры в релизе — юридический риск.
- Уроки для нас: per-locale словари вместо жёсткого `en_US`; remote-манифест с sha256 и версией игры; не блокировать главный поток; не форсить `en_US`; не свапать атлас, а добавлять fallback; health-check «применено N/M строк»; собственные OFL-шрифты.
- [GitHub](https://github.com/Stockgolm/munchkin-ua), [Steam guide](https://steamcommunity.com/sharedfiles/filedetails/?id=3306410065).

### 3.3. SkyNak — украинский (мёртв)

- Версия 1.1 от 11.08.2023 под игру 1.3.3.6; файловая замена, включая шрифты; поддержка DLC не планировалась; автор пишет, что мод не работает и не поддерживается. 36 оценок, 1 057 посетителей.
- [Steam guide](https://steamcommunity.com/sharedfiles/filedetails/?id=3132269900).

### 3.4. 橙月 — китайский

- «解压后复制到游戏根目录»; раздача alipan.com; обновлён 06.02 (год не указан), в комментариях 07.02: «已更新 修复俄语显示方框问题» (правил квадраты вместо кириллицы). 139 посетителей.
- Файловая замена, без автообновления.
- [Steam guide](https://steamcommunity.com/sharedfiles/filedetails/?id=3661079978).

### 3.5. Японский — XUnity.AutoTranslator

- Автор suraimuman, вне Steam: BepInEx + XUnity.AutoTranslator, `GoogleTranslate`, `MaxCharactersPerTranslation=2000`, подмена шрифта `arialuni_sdf_u2018`; метод менялся 17.10.2025. Машинный перевод на лету, хрупко.
- [note.com](https://note.com/suraimuman1/n/na9b3f7351a71?hl=en).

### 3.6. Сводка

- **Моноязычность:** у всех конкурентов один язык.
- **Файловая замена:** RU, UA SkyNak, CN; BepInEx — только UA Stockgolm.
- **Автообновление:** только Stockgolm (remote + machine fallback), и оно остановлено.
- **DLC:** RU Atanvaron обновляет; UA SkyNak — нет; CN/JP — неизвестно.
- **Мультиязычного пакета с нормальным QA и автообновлением нет.**

## 4. Что переиспользуем из наших проектов

### 4.1. TSSR (Ren'Py, 10 языков)

- PO-хаб: `po/template.pot` + `po/<lang>.po`, `po_update` с правилами exact/retarget/legacy/new, атомарная запись, `po_check`.
- QA: механическое ревью классов дефектов, судья-флагатель, журнал инцидентов, глоссарий, гендер/канон имён.
- CJK-типографика и сабсеты шрифтов (для Munchkin — проверить, нужны ли).
- Сайт с прогрессом, порядок языков из `config/language-priority.json`, релизный пайплайн.

### 4.2. Neon Nights (Unity, 10 языков)

- BepInEx/loader-паттерны, Harmony-хуки на текст, deploy/manifest, атомарная установка, E2E, шрифтовой контур TMP.
- Важно: Neon на Mono, Munchkin на IL2CPP — код хуков не копируется, но архитектура «dump → POT/PO → data → runtime» переносится.
- Опыт `po_update`, POT-инварианты, QA, golden-фикстуры.

### 4.3. Новое, чего нет в наших проектах

- Дамп Unity Localization `TextAsset` из AssetBundle (UnityPy/AssetRipper) и сборка обратно.
- Формат `key=value` вместо gettext-строк Ren'Py; ключ = стабильный UUID/семантический ключ.
- Locale-ассеты Unity Localization; регистрация новых локалей (ko/pt/uk/zh-TW).
- CDN `BroadcastingLocalizationURL` и `LocalizationDB.db`.
- TMP-шрифты и динамический fallback.

## 5. Правовые и платформенные ограничения

- **EULA Dire Wolf:** «You shall not, and shall not attempt to, modify, reverse engineer, disassemble, or decompile the Game. You shall not create any derivative works…»; запрет на cheats/bots/hacks/software that changes functionality; нарушение — прекращение лицензии. [EULA](https://store.steampowered.com/eula/1722860_eula_0).
- **ToS Dire Wolf:** «You will not copy or reproduce, **translate**, reverse engineer, derive source code from, modify…»; Dire Wolf может приостановить/отозвать лицензию. [ToS](https://direwolfdigital.com/eula).
- **Steve Jackson Games:** copyrighted text (rules, vignette text) нельзя использовать без разрешения; «create my own computer game based on a SJ Games property? In general, no»; SJG зарабатывает на лицензировании переводов. [Online Policy](https://sjgames.com/general/online_policy.html).
- **Практика:** Atanvaron живёт на бесплатных файлах + донатах/подписке с 2022 года; Stockgolm — бесплатный файл + monobank. Платного доступа к файлу нет. Претензий/банов не зафиксировано.
- **Онлайн:** ошибка «клиент не обновлён» — региональная/логин, не мод; банов за русификатор не найдено; технический риск — несовпадение билда.
- **Nexus:** страницы игры нет (0 результатов), Workshop нет; если нужен Nexus — сначала запрос страницы игры.
- **Steam:** гайд может быть удалён (один уже удаляли в 2023); файлы нельзя хранить только в Steam.
- **Ассеты:** нельзя распространять шрифты, текстуры, звуки, таблицы `en_US` целиком; только собственный перевод и код.

## 6. Языковая матрица и спрос

- **Полные официальные:** en, de, fr, es-ES, tr. Не переводим; следим за новыми строками DLC.
- **Частичные официальные, есть Locale-ассет:** ru, pl, it, ja, zh-CN, cs. Это наши цели.
- **Только таблица, нет Locale-ассета:** ko, pt-PT, uk, zh-TW. Нужна регистрация локали или замена слота; фаза 6.
- **Приоритет:** RU (спрос, конкуренция, размер), затем PL/IT/CS (европейские, проще QA), затем JA/ZH-CN (CJK, конкуренция), затем KO/PT/UK/ZH-TW (нужна локализация).
- **Спрос по языкам:** Steam Hardware Survey (см. `config/language-priority.json`), но для Munchkin важнее:
  - RU — 200 оценок/4 261 скачивание у конкурента;
  - UA — 53+36 оценок у двух модов;
  - CN — 139 посетителей;
  - JP — есть автопереводчик;
  - PL/IT/CS — сигналов мало, но официальная частичная локализация уже есть.
- **Конкуренция:** RU — сильная (Atanvaron), UA — средняя (Stockgolm, но остановлен), CN — слабая/неизвестная, JP — машинная, PL/IT/CS — почти нет.

## 7. Проверено / требует прототипа

### Проверено

- Unity 2022.3.62f2, IL2CPP, Addressables, Unity Localization.
- Таблица локализации — `TextAsset` `key=value`, 15 языков, 3 132 ключа.
- 11 Locale-ассетов; 4 языка без Locale-ассета.
- Стабильность ключей (99,9 % сохранения).
- TMP-шрифты: Caslon без кириллицы, LiberationSans с кириллицей, Noto для CJK.
- CDN-механизм `BroadcastingLocalizationURL` и кэш `LocalizationDB.db` (по исходникам/разбору ZOG).
- Открытый BepInEx-мод Stockgolm работает по схеме `TextAsset.text`; файлы игры не меняются.
- Нет страницы Nexus и Workshop.
- Юридические ограничения EULA/ToS/SJG.

### Требует прототипа

- [ ] Хук `TextAsset.text` на текущей сборке 2.1.0.1303: перехватывает ли он и локальную, и CDN-таблицу.
- [ ] Нужно ли менять `BroadcastingLocalizationURL` для BepInEx-мода, или хук сам перекрывает CDN.
- [ ] `LocalizationDB.db`: когда создаётся, можно ли инвалидировать, влияет ли на смену языка.
- [ ] Кириллица/диакритика: хватает ли динамического `LiberationSans SDF - Fallback`; если нет — какой свободный шрифт и как его подключить.
- [ ] Регистрация Locale-ассета для ko/pt/uk/zh-TW через Unity Localization API (IL2CPP).
- [ ] Steam «Проверить целостность»: выживает ли BepInEx/`winhttp.dll`.
- [ ] Первый запуск BepInEx: 1–2 минуты, можно ли ускорить/предупребить.
- [ ] Мультиплеер: 10 матчей с ванильным клиентом, версии/языки.
- [ ] DLC: доступны ли данные Pathfinder без покупки DLC; как тестировать все DLC.
- [ ] Размер/производительность: hook + кэш таблиц.

## 8. Риски

- **Юридический:** прямой запрет EULA/ToS; политика SJG; возможен takedown. См. БТ, раздел 9.
- **Технический:** IL2CPP-хук ломается при обновлении; CDN/локальный кэш; шрифты; Locale-ассеты.
- **Конкурентный:** Atanvaron актуален и имеет аудиторию; Stockgolm сделал BepInEx-мод (но UA и остановлен).
- **Качество:** юмор Munchkin, CAPS-карты, плейсхолдеры, CJK-вёрстка.
- **Поддержка:** 10 языков и DLC — много; нужен поэтапный rollout и сообщество.
- **Репутационный:** exe-инсталлятор/антивирус; не копировать чужие переводы; не выдавать за официальный.

## 9. Источники

### Локальные

- `C:\Program Files (x86)\Steam\steamapps\appmanifest_1722860.acf` — buildid, размер, дата.
- `Munchkin_Data/game.cfg` — CDN URL.
- `Munchkin_Data/StreamingAssets/Localization/win/localization` — таблица (UnityPy).
- `Munchkin_Data/StreamingAssets/aa/StandaloneWindows64/localization-locales_assets_all.bundle` — Locale-ассеты (UnityPy).
- `Munchkin_Data/resources.assets` — Font-ассеты (UnityPy/fontTools).
- `Munchkin_Data/il2cpp_data/Metadata/global-metadata.dat` — строки `BroadcastProvider`, `Localization`, `DynamicOSFontAssets`.

### Внешние

- Steam: [страница](https://store.steampowered.com/app/1722860/Munchkin_Digital/), [AppDetails](https://store.steampowered.com/api/appdetails?appids=1722860&l=english), [EULA](https://store.steampowered.com/eula/1722860_eula_0), [patch notes 2.0.6](https://store.steampowered.com/news/app/1722860).
- Steam guides: [Atanvaron RU](https://steamcommunity.com/sharedfiles/filedetails/?id=2967045028), [Stockgolm UA](https://steamcommunity.com/sharedfiles/filedetails/?id=3306410065), [SkyNak UA](https://steamcommunity.com/sharedfiles/filedetails/?id=3132269900), [CN](https://steamcommunity.com/sharedfiles/filedetails/?id=3661079978), [онлайн-логин](https://steamcommunity.com/sharedfiles/filedetails/?id=3008573383), [десинки](https://steamcommunity.com/sharedfiles/filedetails/?id=2959204520).
- ZOG: [файл Atanvaron](https://zoneofgames.ru/games/munchkin_digital/files/7811.html), [тема игры](https://forum.zoneofgames.ru/topic/71969-munchkin-digital/), [разбор локализации Dire Wolf](https://forum.zoneofgames.ru/topic/71843-poisk-igrovogo-teksta-v-igrah-ot-dire-wolf/).
- GitHub: [Stockgolm/munchkin-ua](https://github.com/Stockgolm/munchkin-ua).
- Atanvaron: [каталог](https://atanvaron90.github.io/russifiers/), [Boosty](https://boosty.to/atanvaron_).
- SJG: [Online Policy](https://sjgames.com/general/online_policy.html).
- Dire Wolf ToS: [direwolfdigital.com/eula](https://direwolfdigital.com/eula).
- Nexus: [поиск игр](https://www.nexusmods.com/games?keyword=munchkin) — 0 результатов.
- Steam Workshop: [app workshop](https://steamcommunity.com/app/1722860/workshop/) — отсутствует.

## История

- 2026-12-12 — DRAFT: локальный анализ + внешний ресёрч.
