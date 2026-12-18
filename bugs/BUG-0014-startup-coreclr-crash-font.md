# BUG-0014 — Периодический краш при запуске: `0xC0000005` в `coreclr.dll` при сборке шрифта

- **Статус:** FIXED (проверено 10/10 запусков; живой релиз — после публикации)
- **Серьёзность:** critical / blocker
- **Приоритет:** P0
- **Область:** runtime, динамический TMP-шрифт (`runtime/MunchkinMultilang/TmpFonts.cs`)
- **Дата:** 2026-12-18
- **Окружение:** Windows 11, Munchkin Digital 2.1.0, BepInEx 6.0.0-be.793, .NET 6.0.7

## Что видно

Игра **периодически падает сразу при запуске** (не всегда): окно не появляется
или закрывается; в журнале Windows:

```text
Application Error 1000: Munchkin.exe, faulting module coreclr.dll 6.0.722.32202,
exception 0xc0000005, fault offset 0x00000000001d1fdd
.NET Runtime 1023: internal error in the .NET Runtime ... exit code c0000005
```

В `BepInEx/LogOutput.log` последняя строка перед падением:

```text
[Info   :Munchkin Multilang] [font] built dynamic TMP asset 'MM Alegreya' point=48 atlas=4096 padding=5 file=Alegreya.ttf
```

Воспроизведено на 3 из 6 запусков (и владельцем 2026-12-18 в 22:35); в
успешных запусках далее шло `tmp asset ready: glyphs=291` и игра работала.

## Причина

`TmpFonts.AddChars` получает `text` — конкатенацию значений и ключей всех 22
таблиц (~6.7 млн символов). В цикле по каждому символу сначала вызывался
метод IL2CPP-словаря `charLookup.ContainsKey(unicode)` (reverse P/Invoke), и
только потом managed-дедупликация `seen.Add(unicode)`. То есть миллионы
вызовов интеропа подряд на старте; на ~4000 уникальных символах это давало
нестабильный сбой CoreCLR во время предзагрузки шрифта.

## Правка

Порядок проверок в `TmpFonts.AddChars` изменён на дедупликацию в managed-коде
до обращения к IL2CPP-словарю:

```csharp
if (!seen.Add(unicode) || charLookup.ContainsKey(unicode))
    continue;
```

Теперь `charLookup.ContainsKey` вызывается один раз на уникальный символ
(~4 тыс. вместо ~6.7 млн), а не по каждому сырому символу.

## Проверка

- До правки: 3 падения из 6 запусков (отладочный лог остановился между
  `tables fetched` и концом цикла `AddChars`).
- После правки: **10/10 запусков успешны**, `tmp asset ready: glyphs=291`,
  `[font-audit] locale=ru_ru chars=152 missing=0`, `Error`/`Fatal` — 0; окно
  игры появляется, консоли BepInEx нет (BUG-0013).
- `dotnet run --project runtime/MunchkinMultilang.SelfTest` — 82 checks passed.

## История

- 2026-12-18 — найден владельцем и воспроизведён локально; исправлен, проверен
  10 запусками; войдёт в следующий релиз.
