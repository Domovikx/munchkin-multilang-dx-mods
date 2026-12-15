# Munchkin Multilang — шрифты и покрытие глифов

- **Статус:** DRAFT
- **Дата:** 2026-12-12
- **Связанные:** `01-research.md` §2.7, `05-sa.md` §4.4, `specs/2026-12-12-munchkin-multilang-mvp.md`
- **Инструмент проверки:** `tools/fonts/check_glyphs.mts` (dev-only)

## 1. Краткий вывод

- **CaslonAntique-Bold** (основной шрифт карточек; 5 922 ссылки TMP-компонентов
  по бандлам, с дублями) не содержит кириллицу, польскую и чешскую диакритику.
  Турецкий и западноевропейские языки (DE/FR/ES/IT/PT) он покрывает полностью.
- **Глобальная fallback-цепочка TMP** — Noto JP (dynamic) → Noto KR (static) →
  Noto SC (static). **LiberationSans в неё не входит.** Он подключён только к
  `LiberationSans SDF` (static), на который ссылаются 314 TMP-компонента
  (также с дублями по бандлам).
- **RU:** глифы есть в Noto JP (dynamic, 66 кириллических знаков) — текст должен
  рендериться, но это sans-serif и **Thin** (`m_FaceInfo.m_StyleName = Thin`).
  Требуется проверка в живой игре и решение по весу/стилю.
- **PL/CS:** глобальная цепочка не покрывает 10 и 8 символов соответственно.
  Нужен fallback с Latin Extended. Глифы есть в игровом LiberationSans; его можно
  подключить к глобальной цепочке в рантайме, не поставляя шрифт в моде.
- **TR:** Caslon покрывает все 13 символов. **DE/FR/ES/IT/PT** — тоже.
- **JA:** Noto JP dynamic покрывает кану и 12 747 иероглифов; вероятно, достаточно.
- **ZH/KO:** локальные TMP-ассеты Noto **статические и почти пустые**: SC — 175
  символов (из них 7 ханьцзы), KR — 727 (726 слогов хангыля). Полный перевод
  невозможен без нового dynamic-ассета.
- **Игровые шрифты не распространяем.** Допустимо использовать их в рантайме
  (мод ссылается на ассеты установленной игры), но не извлекать и не класть в
  архив. Свой шрифт в архив — только OFL с лицензией и attribution.

## 2. Что фактически лежит в игре

### 2.1. TTF-шрифты (`Munchkin_Data/resources.assets`)

Числа ниже — `maxp.numGlyphs` и количество Unicode-кодов в `cmap` (fontTools), а
не «глифы» из инспектора Unity; поэтому они могут отличаться от §2.7
`01-research.md`.

| Шрифт               | Glyphs | Unicode | Cyrillic | Latin Ext |    CJK | Hangul | Примечание                 |
| ------------------- | -----: | ------: | -------: | --------: | -----: | -----: | -------------------------- |
| CaslonAntique-Bold  |    274 |     257 |        0 |        22 |      0 |      0 | основной шрифт карточек    |
| LiberationSans      |  2 587 |   2 294 |      256 |       336 |      0 |      0 | Latin Ext + кириллица      |
| NotoSansJP-Variable | 17 808 |  16 732 |       66 |        53 | 12 747 |      0 | variable, default wght 100 |
| NotoSansKR-Variable | 24 868 |  23 174 |       66 |        53 |  8 138 | 11 172 | variable, default wght 100 |
| NotoSansSC-Variable | 30 894 |  30 890 |       66 |        53 | 20 976 |      0 | variable, default wght 100 |
| Quasimodo Regular   |     95 |      91 |        0 |         0 |      0 |      0 | CAPS-заголовки             |
| PerfectDOSVGA437    |    256 |     256 |        0 |         6 |      0 |      0 | служебный/ретро            |

Важно: **TTF Noto полные**, но TMP-ассеты из них могут быть статическими
подмножествами (см. ниже). Покрытие TTF не равно покрытию TMP-ассета.

### 2.2. TMP-ассеты (`resources.assets`, path_id)

| TMP-ассет                     | path_id | Mode    | Символов | Атлас | Source Font    | Fallback |
| ----------------------------- | ------: | ------- | -------: | ----: | -------------- | -------- |
| CaslonAntique-Bold            |    1937 | Dynamic |      214 |   512 | Caslon 356     | нет      |
| CaslonAntique-Bold_3D         |    1938 | Static  |      207 |   512 | —              | нет      |
| CaslonAntique-NumeralStroke   |    1939 | Static  |      206 |  2048 | —              | нет      |
| LiberationSans SDF            |    1941 | Static  |      250 |  1024 | —              | 1940     |
| LiberationSans SDF - Fallback |    1940 | Dynamic |        0 |   512 | Liberation 363 | нет      |
| NotoSansJP SDF                |    1942 | Dynamic |      234 |  4096 | Noto JP 360    | нет      |
| NotoSansKR SDF                |    1943 | Static  |      727 |  2048 | нет            | нет      |
| NotoSansSC SDF                |    1944 | Static  |      175 |  1024 | нет            | нет      |
| Quasimodo-Numeral             |    1945 | Static  |       90 |   512 | —              | нет      |

Разбор статических таблиц:

- `NotoSansJP SDF`: 103 CJK, 52 хираганы, 35 катаканы, 0 хангыля. Dynamic,
  поэтому может добирать глифы из TTF.
- `NotoSansKR SDF`: 726 слогов хангыля, 0 CJK. Static — расти не может.
- `NotoSansSC SDF`: 7 ханьцзы, остальное — Latin-1/пунктуация. Static и выглядит
  как заготовка, а не рабочий китайский атлас.
- **Все три Noto SDF — Thin:** `m_FaceInfo.m_StyleName = Thin`; variable-шрифты
  имеют default `wght = 100`. Это влияет на визуальный вес как CJK, так и
  динамически добавленной кириллицы.
- `LiberationSans SDF`: 250 Latin-1 символов; полноценный Latin Ext/кириллица
  появляются только через dynamic-fallback `LiberationSans SDF - Fallback`.

### 2.3. Fallback-цепочка (факты)

`TMP Settings` (path_id 1948) в `resources.assets`:

- `m_defaultFontAsset` → 1937 `CaslonAntique-Bold`;
- `m_fallbackFontAssets` → 1942 `NotoSansJP SDF`, 1943 `NotoSansKR SDF`,
  1944 `NotoSansSC SDF`;
- `m_missingGlyphCharacter = 0`, `m_warningsDisabled = 1`.

Практическая цепочка:

```text
Текст с Caslon (карточки, большинство UI):
  CaslonAntique-Bold (dynamic, локальных fallback нет)
    → TMP Settings: Noto JP (dynamic) → Noto KR (static) → Noto SC (static)
    → default font = Caslon

Текст с LiberationSans (314 компонента):
  LiberationSans SDF (static 250)
    → LiberationSans SDF - Fallback (dynamic, полный LiberationSans)
    → TMP Settings: Noto JP → Noto KR → Noto SC
```

- **`LiberationSans SDF - Fallback` в цепочке Caslon отсутствует.** Он не
  глобальный fallback и не локальный fallback Caslon.
- Механика TMP подтверждена по исходникам TMP 3.0.6: `TMP_Text` ищет символ в
  локальных fallback, затем в `TMP_Settings.fallbackFontAssets`, затем в
  `TMP_Settings.defaultFontAsset`.
- В Addressables-бандлах лежат свои копии Caslon (48 бандлов) и LiberationSans
  (21 бандл); у бандловых копий Caslon `m_FallbackFontAssetTable` тоже пустой.
  Глобальные настройки при этом общие.
- **TMP-ассетов Noto в локальных Addressables-бандлах нет.** Они есть только в
  `resources.assets`. Утверждение §2.7 «Noto SDF в Addressables» для этой
  установки не подтвердилось. Возможно, полные CJK-бандлы тянутся с CDN при
  выборе языка — это отдельная проверка в живой игре.

**Следствие для P1-критерия.** В `specs/2026-12-12-munchkin-multilang-mvp.md`
P1 сформулирован как «кириллица рендерится через `LiberationSans SDF - Fallback`».
Фактически для Caslon-текста этот fallback **не подключён**: кириллица уйдёт в
Noto JP, а LiberationSans нужно явно добавить в глобальную цепочку (или в
локальный fallback Caslon). P1 надо переформулировать в один из двух вариантов:

1. «кириллица рендерится без пропусков через Noto JP» (ничего не меняем, но
   проверяем стиль/вес);
2. «LiberationSans SDF - Fallback добавлен в глобальную цепочку и кириллица
   рендерится через него» (инжект в рантайме, без поставки шрифта).

## 3. Матрица покрытия

Обозначения: **OK** — все нужные символы есть; **FALLBACK** — покрыто только
через fallback; **GAP** — есть отсутствующие символы; **LIVE** — статически
покрыто, но нужна проверка в живой игре.

| Язык  | Нужные символы                 | Caslon    | Глобальная цепочка                     | Liberation-путь | Статус MVP       |
| ----- | ------------------------------ | --------- | -------------------------------------- | --------------- | ---------------- |
| RU    | 66 (кириллица)                 | GAP 0/66  | FALLBACK: Noto JP dynamic              | OK              | LIVE, стиль/вес  |
| PL    | 18 (`ąćęłńóśźż` + uppercase)   | GAP 6/18  | GAP: нет `ĄąĘęŚśŹźŻż` (10)             | OK              | нужен fallback   |
| CS    | 30 (`áčďéěíňóřšťúůýž` + upper) | GAP 18/30 | GAP: нет `ĎďŘřŤťŮů` (8)                | OK              | нужен fallback   |
| TR    | 13 (`çğıİöşü` + upper)         | OK        | OK                                     | OK              | OK               |
| DE    | 7 (`äöüß` + upper)             | OK        | OK                                     | OK              | OK               |
| FR    | 33 (диакритика, `œ`, `Ÿ`)      | OK        | OK                                     | OK              | OK               |
| ES    | 18 (`áéíóúüñ¿¡` + upper)       | OK        | OK                                     | OK              | OK               |
| IT    | 22 (диакритика)                | OK        | OK                                     | OK              | OK               |
| PT    | 23 (диакритика, `ã`, `õ`)      | OK        | OK                                     | OK              | OK               |
| JA    | кана + 97 иероглифов в тесте   | GAP       | FALLBACK: Noto JP dynamic (12 747 CJK) | GAP             | LIVE, вес        |
| ZH-CN | 100 частых ханьцзы в тесте     | GAP       | GAP: JP не знает 12, SC static — 7     | GAP             | нужен dynamic SC |
| KO    | 72 слога в тесте               | GAP       | GAP: KR static — 727, JP без хангыля   | GAP             | нужен dynamic KR |

Пояснения к «GAP»:

- **PL:** Caslon содержит `Ćć Łł Óó`, но не содержит `Ąą Ęę Ńń Śś Źź Żż`.
  Noto JP добавляет `Ńń`, но десять символов остаются непокрытыми:
  `Ą ą Ę ę Ś ś Ź ź Ż ż`.
- **CS:** Caslon не содержит `Ďď Ěě Ňň Řř Ťť Ůů`; Noto JP добавляет `Ěě Ňň`,
  остаются `Ď ď Ř ř Ť ť Ů ů`.
- **RU:** Caslon не содержит ни одного кириллического знака. Noto JP dynamic
  содержит все 66 (включая `Ёё`). Это функционально, но типографически это
  другой шрифт (sans, Thin).
- **ZH:** проверка шла по 100 самым частым иероглифам; Noto JP не знает 12 из
  них (`为们军发对时经说过还这进`). Noto SC TTF знает все, но его TMP-ассет
  статический и содержит только 7 ханьцзы. Для полного перевода нужен dynamic
  ассет из Noto SC.
- **KO:** Noto KR TTF содержит все 11 172 слога хангыля, но TMP-ассет статический
  и содержит 727 символов. Частые слоги вроде `퍼` уже отсутствуют.

## 4. Безопасный путь

### 4.1. MVP RU

По глифам есть два рабочих варианта:

1. **Ничего не менять.** Caslon-текст уйдёт в Noto JP dynamic. Это самый
   дешёвый путь, но:
   - кириллица будет sans-serif внутри антиквенного Caslon;
   - Noto variable font имеет default weight 100 (Thin), и у TMP-ассета
     `m_StyleName = Thin` — динамически добавленная кириллица будет тонкой;
   - всё зависит от того, что dynamic-атлас Noto JP действительно пополняется в
     IL2CPP-сборке.
2. **Подключить существующий игровой `LiberationSans SDF - Fallback`** к
   глобальной цепочке в рантайме:
   - получить ассет (`Resources.Load<TMP_FontAsset>("Fonts & Materials/LiberationSans SDF - Fallback")`
     или через Addressables);
   - вставить в `TMP_Settings.fallbackFontAssets` перед Noto;
   - не заменять атлас/материал Caslon, не менять файлы игры.
     Это покрывает не только RU, но и PL/CS/TR (полный Latin Ext + кириллица) без
     поставки шрифта в моде. Стиль — тоже sans, но вес Regular и метрики
     предсказуемее.

**Рекомендация:** основной MVP-путь — вариант 2. Thin у Noto JP подтверждён,
поэтому для RU сразу подключаем игровой LiberationSans (Regular) в глобальную
цепочку; вариант 1 остаётся аварийным, если `Resources.Load`/Addressables не
отдаёт ассет. P1-гейт: после инжекта кириллица рендерится Regular, PL/CS-глифы
есть, английский интерфейс не изменился. Свой OFL-шрифт для RU не обязателен.

Что проверить в игре:

- карточку в руке (имя + текст) — Caslon-путь;
- меню/настройки — Liberation-путь;
- длинный текст правил и туториала;
- отсутствие «пустых» букв (не только квадратов: при
  `m_missingGlyphCharacter = 0` пропавший глиф может быть невидимым);
- вес кириллицы относительно латиницы, базовую линию, кернинг, переносы;
- повторный вход в экран после пополнения dynamic-атласа.

### 4.2. PL/CS/TR

- **TR** уже покрыт Caslon; отдельный шрифт не нужен, но проверить вёрстку и
  `İ/ı`.
- **PL/CS** требуют fallback. Самый дешёвый путь — тот же игровой
  `LiberationSans SDF - Fallback` (вариант 2 выше): он содержит все нужные
  символы. Если по стилю нужен антиквенный шрифт — поставить OFL-шрифт с Latin
  Extended (см. 4.4).
- Гейт: `check_glyphs.py` на реальном TTF кандидата с `--lang ru,pl,cs,tr`
  должен давать 0 пропусков; затем E2E-скриншоты карточек (Caslon-путь) и меню.

### 4.3. JA/ZH/KO

- **JA:** текущий Noto JP dynamic покрывает кану и 12 747 иероглифов. Скорее
  всего, достаточно; учесть Thin-вес и проверить редкие имена. Новый ассет не
  нужен.
- **ZH:** нужен dynamic-ассет из Noto SC. Два способа:
  1. в рантайме создать `TMP_FontAsset` из игрового `Font` NotoSansSC
     (если `Resources.Load`/Addressables отдают Font-ассет);
  2. поставить свой OFL Noto Sans SC (static Regular) как TMP-ассет.
- **KO:** аналогично, из Noto KR; иначе 727 статических слогов недостаточно.
- Создание из игрового variable Noto даст **Thin** (default `wght = 100`). Если
  нужен нормальный вес, лучше поставить OFL Noto Regular/Bold статическим
  TTF, а не создавать из игрового variable-ассета.
- Для ZH ассет нужно ставить **перед** Noto JP в цепочке, иначе общие иероглифы
  будут рисоваться японскими вариантами. Для KO — перед JP/KR. Для JA — JP
  остаётся первым.
- Порядок переключать по локали и пересобирать текст (`ForceMeshUpdate`), иначе
  уже сгенерированные меши останутся на старом шрифте.
- CJK-шрифты большие (10–17 МБ TTF); их лучше выносить в отдельные
  language/font-паки, а не в базовый MVP-архив. Для MVP RU они не нужны.

### 4.4. Свой OFL `TMP_FontAsset`, если игровых не хватает

Требования:

- только OFL/Apache-шрифт с файлом лицензии и attribution в
  `THIRD-PARTY-NOTICES.md`/`LICENSES/`;
- **не** извлекать Caslon/Quasimodo/Noto из игры и не класть их в архив;
- не подменять `CaslonAntique-Bold`/`Quasimodo` и их материалы/атласы;
- добавлять новый ассет в `fallbackFontAssetTable`/глобальный fallback, а не
  менять существующие.

Кандидаты для Latin Ext + Cyrillic (по стилю ближе к антикве, чем sans):

- **Old Standard TT** (OFL) — антиква, кириллица + Latin Extended;
- **PT Serif** (OFL) — кириллица + Latin Extended, нейтральнее;
- **Alegreya** (OFL) — кириллица + Latin Extended, живее;
- **Noto Serif** (OFL) — кириллица + Latin Ext, но заметно современнее.

Для CJK: **Noto Sans SC/JP/KR** (OFL), статические Regular/Bold, не variable
Thin.

Два способа получить TMP-ассет:

1. **Офлайн AssetBundle (рекомендуется для предсказуемости).** Собрать в Unity
   2022.3.62f2 + TMP 3.0.6 бандл с `Font` (TTF) + динамическим `TMP_FontAsset`
   (свой атлас/материал). Плагин грузит бандл, добавляет ассет в fallback.
   Плюсы: одинаковый результат у всех, не зависит от OS. Минусы: нужен Unity
   Editor той же версии, бандл надо пересобирать при смене шрифта.
2. **Рантайм-создание.** Загрузить `Font` (из AssetBundle или зарегистрировать
   TTF в процессе через `AddFontResourceExW` с `FR_PRIVATE | FR_NOT_ENUM` и
   взять `Font.CreateDynamicFontFromOSFont`), затем:

   ```csharp
   TMP_FontAsset.CreateFontAsset(
       font, 90, 9, GlyphRenderMode.SDFAA,
       2048, 2048, AtlasPopulationMode.Dynamic, true);
   ```

   Плюсы: не нужен Unity Editor. Минусы: Windows-only, зависимость от family
   name, P/Invoke, обязательный `RemoveFontResourceExW` при выгрузке; нужен
   spike. `CreateFontAsset` в IL2CPP-метаданных игры присутствует.

Вставка в цепочку:

```csharp
// список живой, property возвращает его напрямую
var fallbacks = TMP_Settings.fallbackFontAssets;
if (!fallbacks.Contains(myFont))
    fallbacks.Insert(0, myFont); // или перед Noto, но после Latin-шрифта
```

- Для Latin/Cyrillic — в начало списка.
- Для ZH/KO — в начало списка на время выбранной локали, JP/KR/SC — следом.
- Не добавлять дубликаты (проверять `GetInstanceID()`).
- После вставки — `ForceMeshUpdate()` для активных `TMP_Text` или перезагрузка
  экрана.
- Предварительный прогрев: `myFont.TryAddCharacters(charset, out missing)` на
  загрузочном экране, чтобы не ловить фризы на первом показе карточки. Для CJK
  греть уникальные символы корпуса, а не весь блок Unicode.

### 4.5. Runtime health-check (обязательный гейт)

Так как `m_warningsDisabled = 1` и `m_missingGlyphCharacter = 0`, пропуски могут
быть беззвучными (пустые места вместо «тофу»). Нужен программный чек:

```csharp
foreach (var t in Resources.FindObjectsOfTypeAll<TMP_Text>()) {
    if (!t.font.HasCharacters(t.text, out uint[] missing,
                              searchFallbacks: true, tryAddCharacter: true)
        && missing.Length > 0) {
        // log: screen/key, U+XXXX list
    }
}
```

- Вызывать на смене языка и после загрузки экрана, в debug-сборке — с оверлеем.
- `tryAddCharacter: true` может пополнять dynamic-атласы; это ожидаемо, но
  делать на загрузке, не в бою.
- В E2E health-report должен быть пустым для целевого языка; иначе — блокер.

## 5. Риски

- **Беззвучные пропуски.** `m_warningsDisabled = 1` скрывает предупреждения;
  `m_missingGlyphCharacter = 0` может дать невидимую букву. Логи не являются
  доказательством — нужны скриншоты и health-check.
- **Вес и стиль.** Noto variable default = Thin (wght 100), у TMP-ассетов
  `m_StyleName = Thin`. Динамическая кириллица из Noto JP будет тонкой;
  LiberationSans — Regular, но sans. Решение — визуальный гейт, при
  необходимости OFL-антиква.
- **Порядок CJK.** JP впереди SC даёт японские варианты общих иероглифов для
  китайского. Для ZH SC должен быть раньше JP.
- **Dynamic-атласы.** Рост атласа в бою = фриз/память; нужен прогрев и
  multi-atlas. Атласы Noto (4096) и Caslon (512) не резиновые.
- **Статические Noto KR/SC.** Нельзя «включить dynamic» правкой игровых
  файлов: у ассетов нет source font, а модификация игры ломает целостность.
  Нужен новый ассет.
- **Addressables vs resources.** Бандловые копии Caslon имеют пустой локальный
  fallback; глобальные настройки общие. Если игра загрузит другой `TMP Settings`
  или обновит бандлы — перепроверить.
- **CDN/обновления.** Возможно, полные CJK-бандлы тянутся с CDN; офлайн-игрок
  может их не иметь. Свой шрифт надёжнее для CJK.
- **Обновление игры.** Steam-апдейт может пересоздать шрифты/TMP-ассеты. Нужен
  повторный прогон анализа и версия в манифесте.
- **Лицензии.** Caslon/Quasimodo — коммерческие; Noto/Liberation — OFL, но
  копии из игры всё равно не распространяем. Для своего шрифта — полный текст
  лицензии и attribution.
- **IL2CPP/OS interop.** `AddFontResourceExW`/`CreateDynamicFontFromOSFont` —
  Windows-only и требует spike; на Proton/других платформах не проверить в MVP.
- **Длина текста.** PL/CS/DE/FR длиннее EN; проверить переносы, обрезание,
  автоподбор кегля; это не проблема глифов, но гейт тот же.

## 6. Чего нельзя делать

- Заменять `CaslonAntique-Bold`/`Quasimodo` и их атласы/материалы.
- Править игровые TMP-ассеты Noto, включать им dynamic, менять `m_SourceFontFile`.
- Извлекать и поставлять игровые шрифты (Caslon, Quasimodo, копии Noto из игры).
- Добавлять fallback только в `LiberationSans SDF`: карточки используют Caslon,
  эффекта не будет.
- Полагаться на `Resources.Load`/`defaultFontAssetPath` без проверки, что ассет
  действительно лежит в `Resources`.
- Считать, что «нет предупреждений в логе» = «глифы есть».
- Проверять только строчные буквы: пропуск заглавных/пунктуации — такой же
  дефект.
- Менять `TMP_Settings` на диске или патчить `resources.assets`.

## 7. E2E-скриншоты

Снимать в живой игре, на 1920×1080 (и проверить 2560×1440), с включённым целевым
языком. Для каждого языка — минимум:

- главное меню и выбор языка;
- настройки;
- рука с карточками: имя + текст (Caslon-путь);
- тултип/правила: длинный текст, переносы, теги `<i>`, `{0}`, `[name]`;
- лог боя/подсказки (Liberation-путь);
- колода/сброс, CAPS-названия карт;
- карточка DLC (Pathfinder/Pixels) — там же проверить редкие символы.

Что именно искать:

- **RU:** нет пустых мест в кириллице, `Ёё`, вес не тоньше латиницы.
- **PL:** `Ąą Ćć Ęę Łł Ńń Óó Śś Źź Żż` на карточке и в меню.
- **CS:** `Áá Čč Ďď Éé Ěě Íí Ňň Óó Řř Šš Ťť Úú Ůů Ýý Žž`.
- **TR:** `ç ğ ı İ ö ş ü`, включая заглавные `Ç Ğ I İ Ö Ş Ü`.
- **DE/FR/ES/IT/PT:** `äöüß`, `œ Ÿ`, `ñ ¿ ¡`, `à è ì ò ù`, `ã õ`.
- **JA:** хирагана, катакана, кандзи, японская пунктуация, отсутствие обрезания.
- **ZH:** упрощённые иероглифы `为们军发对时经说过还这进` и другие; проверить, что
  не японские варианты; китайская пунктуация.
- **KO:** хангыль за пределами 727 предзапечённых слогов (например, `퍼`),
  базовая линия и ширина.
- Во всех случаях: нет «тофу», нет невидимых букв, нет наложения/обрезки,
  переносы не ломают слова, кегль не скачет между латиницей и fallback-ом.

Скриншоты складывать в `tmp/shots/` (вне git) и прикладывать к отчёту QA.

## 8. Проверка (команды)

Проверка TTF (dev-only, шрифты — во временной папке, не в репо):

```powershell
node tools/fonts/check_glyphs.mts <fonts-dir> --lang ru,pl,cs,tr
node tools/fonts/check_glyphs.mts <fonts-dir> --lang ja,zh,ko
node tools/fonts/check_glyphs.mts <fonts-dir> --lang de,fr,es,it,pt
```

Ожидаемые результаты для шрифтов этой установки:

- `LiberationSans`: OK для RU/PL/CS/TR/DE/FR/ES/IT/PT; GAP для JA/ZH/KO.
- `CaslonAntique-Bold`: OK для TR/DE/FR/ES/IT/PT; GAP для RU/PL/CS/JA/ZH/KO.
- `NotoSansJP`: OK для RU/JA; GAP для PL/CS/TR/ZH/KO.
- `NotoSansSC`: OK для RU/JA/ZH; GAP для PL/CS/TR/KO.
- `NotoSansKR`: OK для RU/JA/KO; GAP для PL/CS/TR/ZH.

Проверка конкретной строки/пунктуации:

```powershell
node tools/fonts/check_glyphs.mts <font.ttf> --text "«»—…№"
node tools/fonts/check_glyphs.mts <font.ttf> --text-file tmp\ru_sample.txt
```

Как получены данные по TMP (для повторной проверки после апдейта игры):

- UnityPy 1.25 читает `resources.assets`; TTF `Font`-ассеты извлекаются как
  `m_FontData`.
- У MonoBehaviour в `resources.assets` нет type tree; для TMP нужен
  `TypeTreeGeneratorAPI` + typetree `TMPro.TMP_FontAsset`/`TMPro.TMP_Settings`
  (Unity 2022.3.62f2, IL2CPP `GameAssembly.dll` + `global-metadata.dat`).
- В Addressables-бандлах type tree TMP-ассетов уже встроены; там достаточно
  `obj.read_typetree()`.
- Скрипт разбора TMP — разовый dev-инструмент, в репозиторий не коммитился;
  факты (path_id, режимы, fallback-списки) зафиксированы в этой доке.

## 9. Открытые вопросы (live-check)

- [ ] Рендерится ли RU в Caslon-тексте через Noto JP в IL2CPP-сборке?
- [ ] Устраивает ли визуально Thin-кириллица из Noto JP (или нужен Regular-
      fallback)?
- [ ] Работает ли `Resources.Load<TMP_FontAsset>("Fonts & Materials/LiberationSans SDF - Fallback")`?
- [ ] Работает ли `Resources.Load<Font>("Fonts & Materials/NotoSansSC-VariableFont_wght")`?
- [ ] Тянет ли игра полные CJK-бандлы с CDN при выборе ja/zh/ko? Что без сети?
- [ ] Как выглядит ванильный zh/ko: это рабочий шрифт или заготовка?
- [ ] Достаточно ли 727 слогов KR для официальных 359 ключей? (для полного
      перевода — заведомо нет)
- [ ] Нужен ли OFL-антиква для RU/PL/CS или игрового LiberationSans достаточно?
- [ ] Сколько памяти/времени занимает прогрев dynamic CJK-атласа на слабой машине?
- [ ] Не ломает ли вставка в `TMP_Settings.fallbackFontAssets` ванильные
      en/ja/zh экраны?

## 10. Живая проверка 2026-12-13 (build 22202510, BepInEx 6.0.0-be.793)

Проверено на русском и белорусском UI (скриншоты — `docs/e2e/2026-12-13/`,
`docs/font-casting/`).

- **RU рендерится полностью**, «тофу» нет: меню, лобби, карты, длинное описание
  карты (Хафлинг) — всё читается. То есть цепочка Caslon → Noto JP для
  кириллицы в этой сборке работает.
- **BE ломается на двух буквах:** `і` (U+0456) и `ў` (U+045E) дают «□»
  («Выйсц□», «Увайшл□ як»). Программная проверка (`fontTools`) подтвердила:
  Noto Sans JP и Noto Sans SC этих кодпойнтов не содержат. Значит be/uk
  требуют отдельного шрифтового слоя.
- **UK тестируется так же:** `ґ є і ї` в игровых Noto отсутствуют (проверено
  на извлечённых TTF), поэтому украинский без нового слоя даст те же «□».
  В кастинге у каждого кандидата есть строка UK.
- **Инъекция в `TMP_Settings.fallbackFontAssets` не удалась:** ассет
  `LiberationSans SDF - Fallback` не грузится ни `Resources.Load` (любой из
  стандартных путей), ни `Resources.LoadAll`, ни через
  `Resources.FindObjectsOfTypeAll` (0 объектов — метод, похоже, вырезан).
  `TMP_FontAsset.CreateFontAsset(Font)` от OS-шрифта и от встроенного
  `LegacyRuntime.ttf` возвращает `null`.
- **Ассет в игре есть:** он лежит в `resources.assets` (path_id 1940) и в
  Addressables-каталоге по ключу `Fonts & Materials/LiberationSans SDF - Fallback`.
  Следующий шаг — грузить его через Addressables (`LoadAssetAsync` +
  `WaitForCompletion`) либо поставлять собственный TMP-ассет, собранный офлайн.
- **Кастинг (OFL) и рекомендации:** `docs/font-casting/README.md`;
  `Alegreya` проверена на RU 66/66, BE 64/64, UK 66/66, PL 18/18, пунктуация 5/5.
- **CJK: Noto Serif достаточно по глифам.** Проверено на реальных таблицах игры
  (`tools/fonts/check_glyphs.mts --text-file`): Noto Serif JP — 643/643 символа
  из `ja_JP`, Noto Serif SC — 819/819 из `zh_CN`, Noto Serif KR — 484/484 из
  `ko_KR`. Это текущий официальный корпус; для полного перевода запас есть
  (JP ~17.9k глифов, SC ~31k, KR ~24.9k, все 11 172 слога хангыля).
- **Но одного TTF мало:** TMP нужен ассет, а не файл. У игры Noto JP —
  dynamic, а Noto SC/KR — **статические и почти пустые** (SC 175, KR 727
  символов), поэтому для zh/ko нужен новый dynamic TMP-ассет (или инъекция
  своего атласа). Для JA штатной цепочки, скорее всего, хватит.
- **Региональные варианты:** «Noto Serif» — это три разных шрифта
  (JP/SC/KR); один и тот же иероглиф рисуется по-разному. Выбирать по языку.
  Корейский вдобавок не имеет Locale-ассета в игре (только таблица), ему нужна
  регистрация локали — отдельная задача.
- **Размер:** полные TTF — JP ~13.5 МБ, SC ~25 МБ, KR ~23.8 МБ; релизный сабсет
  по фактическому корпусу будет значительно меньше, и это ещё один аргумент
  ставить один язык за раз (SC для zh, JP для ja, KR для ko).

## 11. Рабочий динамический шрифт и языковой свитчер (2026-12-14)

- **Динамический TMP-ассет собирается из TTF-байтов в рантайме:** рецепт из
  Neon (`FontEngine.LoadFontFace(byte[], size)` + `TryAddGlyphToTexture`),
  атлас 2048×2048 SDFAA, `m_FreeGlyphRects`/`m_UsedGlyphRects`, затем ассет
  ставится **первым** в `TMP_Settings.fallbackFontAssets`. Код —
  `runtime/MunchkinMultilang/TmpFonts.cs`, шрифт — OFL Alegreya в
  `runtime/MunchkinMultilang/fonts/`, настройка `Fonts.CustomFont`
  (пусто = выключить). Проверено: `[font] built dynamic TMP asset 'MM Alegreya'`,
  `[font] tmp asset ready: glyphs=292`, русское меню рисуется Alegreya.
- **Предзагрузка перенесена на первый TextAsset-merge.** В `Plugin.Load` игра
  ещё инициализирует свои шрифты и меняет глобальный face `FontEngine`;
  `TryAddGlyphToTexture` в этот момент падал с `AccessViolationException`
  (воспроизведено на Alegreya и PT Serif). Поэтому `TryCustomFont("startup")`
  удалён: первый `TryCustomFont("first-merge")` вызывается из
  `TextAssetPatch` уже после загрузки локали. Это обязательный порядок, не
  «оптимизация».
- **Игровой дропдаун языков расширен на 11 наших языков.** Игра показывает 5
  stock-локалей (en/fr/de/es/tr); `ExtraLocales.cs` добавляет после них
  русский, белорусский, польский, итальянский, чешский, японский, zh-CN,
  украинский, корейский, португальский и zh-TW. Выбор пишется в
  `General.Language`, вызывает `RunChangeLocale` (для `be`, у которого нет
  Locale-ассета, — `en_US` + наш overlay) и подпись сохраняется после рестарта.
  Настройка — `General.AddExtraLocales` (по умолчанию true).
- **Проверка:** `docs/e2e/2026-12-14-locale/`: 01 — дропдаун с нашими 11
  языками; 02 — живое переключение на белорусский (меню обновилось сразу,
  панель настроек — после повторного открытия/рестарта, это кэш TMP-локализатора
  игры); 03 — белорусский интерфейс и подпись «Беларуская» после рестарта.
- **Ограничение:** предзагружаются глифы всех загруженных таблиц; для CJK
  Alegreya их нет (лог `glyphs missing in TTF`), нужен отдельный dynamic-ассет
  Noto Serif JP/SC/KR. Сейчас это следующий шаг шрифтового слоя.

## 12. Глобальный CJK-fallback и проверка шрифтов (2026-12-14)

- **Почему был тофу в китайском меню:** штатные Noto SC/KR — статические и
  почти пустые, а `NotoSerifSC.cjk.ttf` в цепочке не было. Теперь при загрузке
  локали с CJK-скриптом (`ja`, `zh-CN`, `zh-TW`, `ko`) плагин собирает
  динамический TMP-ассет из сабсета `runtime/MunchkinMultilang/fonts/*.cjk.ttf`
  (все символы таблицы + базовой таблицы игры + подпись, `wght=600`, атлас 4096) и ставит его в глобальную `TMP_Settings.fallbackFontAssets` сразу после
  Alegreya. Для `zh-TW` дополнительно подключается `SC` (в базовой `zh_TW` есть
  упрощённые формы). Проверено в игре: китайское главное меню (zh-CN и zh-TW)
  без «□» — `docs/e2e/2026-12-14-cjk/`.
- **Проверка шрифтов — два уровня:**
  1. Офлайн: `npm run fonts:audit` (`tools/fonts/audit_runtime_fonts.mts`)
     проверяет каждый символ `dist/languages/*.txt` (+ базовые таблицы из
     `tmp/extract-ts`, если есть) против цепочки Alegreya + нужный CJK-сабсет;
     падает с кодом 1 и печатает язык/символы. Сборка сабсетов:
     `npm run fonts:cjk` (`tools/fonts/build_cjk_subsets.mts`).
  2. Рантайм: после merge каждой таблицы плагин пишет в лог
     `[font-audit] locale=zh_cn chars=1810 missing=0` (или Warning с примерами
     непокрытых символов). Это ловит тофу прямо в живой игре.
- **Аудит сразу нашёл не шрифтовые, а переводческие дефекты:** инородные
  письменности в строках (армянские/арабские/тайские/деванагари вставки в
  be/pl/ko/zh-CN, корейский/японский в uk/tr), смесь упрощённых и традиционных
  в zh-TW, `鹦鹉` вместо `オウム` в ja. Все целевые языки (11) и штатные
  de/fr/es/tr после точечных правок `po/*.po` проходят аудит с `missing=0`;
  кандидаты `he` (нужен Noto Serif Hebrew) и `nl`/`tr`-остатки не входят в
  обязательный контур.
