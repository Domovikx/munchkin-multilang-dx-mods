# BUG-0020 — Регрессия BUG-0001: живое переключение из force-language `ru` (база `en_US`) в `be` оставляет русский UI

- **Статус:** FIXED (проверено SelfTest 90/90, живой запуск игры с force-language `ru` → `be`, релиз `v2026.12.21-0514`)
- **Серьёзность:** major
- **Приоритет:** P1
- **Область:** runtime, `TextAssetPatch` cache + live localizer injection
- **Дата:** 2026-12-21
- **Найдено:** владелец прислал скрин настроек: выбран «Беларуская», а вкладки/кнопки остались русскими. Регрессия BUG-0001 в новом сценарии.

## Что видно

Настройки игры на русском, в дропдауне «Языки» выбрана «Беларуская» (флаг и
подпись правильные), но весь UI — «Общие / Игра / Видео / Звук / Обратная связь
/ Лицензионное соглашение / Аккаунт» — остаётся на русском. В логе:

```text
force-language mode: 'ru' is applied on top of the game locale
...
locale=en_US applied=3065/3065 base_keys=3135   # старт: overlay ru поверх базы en_US
...
extra locales: selected be (Беларуская) -> en_US
localizers refreshed: text=95 ... (run-change-locale)
# нет нового locale=en_US applied — вернулся старый ru-merge
```

## Причина

1. В менеджере при установке пишется `General.Language = ru`, при этом базовая
   локаль игры на чистой установке `SavedLocale = 0` (`en_US`).
2. На старте `TextAssetPatch` видит `en_US`, мержит туда таблицу `ru` и кладёт
   результат в `Cache["en_US"]`. Ключ кэша был **только имя ассета**.
3. При выборе «Беларуская» (и `Català`) `ExtraLocales` запускает
   `RunChangeLocale(en_US)`: база та же `en_US`. `TextAssetPatch` находит
   `Cache["en_US"]` с уже вмерженным **русским** текстом и возвращает его,
   вместо того чтобы мержить `be`. Живой словарь остаётся русским, `localizers
refreshed` перечитывает те же русские строки.
4. Старый E2E BUG-0001 стартовал с базовой `ru_RU`: первый `en_US`-кэш там
   создавался уже с `be`, поэтому дефект не ловился. В новом сценарии
   force-language `ru` на базе `en_US` — кэш успевал закэшировать `ru`.

## Правка

- `runtime/MunchkinMultilang/MergeCache.cs` — кэш мержа хранит `(asset name,
original CSV, table reference)`: при смене активной/forced-таблицы запись
  промахивается и CSV мержится заново с новой таблицей.
- `runtime/MunchkinMultilang/Plugin.cs` — `TextAssetPatch` переведён на
  `MergeCache`, логирует новый merge (`locale=en_US applied=...`) при смене
  таблицы.
- `runtime/MunchkinMultilang/LocalizerPatch.cs` — дополнительно патчатся
  `LocalizationLookup.Localize` и `LocalizeWithWarning` (как `TryLocalize`/
  `Has`): даже если живой словарь не перезагружен, ключ получает строку из
  текущей таблицы.
- `runtime/MunchkinMultilang.SelfTest` — добавлен `MergeCacheIdentity`: кэш
  попадает только при совпадении имени, original и таблицы; смена
  `ru → be → ru` и другой CSV дают промах.

## Проверка

- `dotnet run --project runtime/MunchkinMultilang.SelfTest` — **OK: 90 checks
  passed**.
- Живой запуск на скрытом desktop: `Language = ru`, `SavedLocale = 0` (чистая
  база `en_US`), через тестовый harness в 35 c выполнено `SetActiveLanguage("be")
  - RunChangeLocale(en_US)`.
  * лог: `locale=en_US applied=3065/3065 base_keys=3135`, `[font-audit]
locale=be_by chars=168 missing=0`, `localizers refreshed: text=25 ...`;
  * скрин `e2e/runs/2026-12-21-lang-switch-force/menu-after-switch.jpg` —
    интерфейс на белорусском («Злучэнне спынілася падчас ініцыялізацыі…»,
    «Пацвердзіць»), а не русский; `Error`/`Fatal` — 0.
- Сценарий `e2e/scenarios/language-switch.md` дополнен шагом 0: force-language
  `ru` на `SavedLocale=0` → `be`.

## Кайдзен

- Кэш мержа локализации обязан включать идентичность активной таблицы, а не
  только имя TextAsset: force-language overlay меняет содержимое при той же
  базовой локали.
- E2E сценарий переключения языков должен включать старт из force-language
  конфигурации менеджера (`Language=ru` + чистая `en_US` база), а не только
  старт из stock `ru_RU`.
