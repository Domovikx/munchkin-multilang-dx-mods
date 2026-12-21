using System;
using System.Collections.Generic;
using System.IO;
using MunchkinMultilang;

namespace MunchkinMultilang.SelfTest;

/// <summary>
/// Dependency-free test runner for the pure runtime logic. Exits with code 1 on any failure so CI
/// or a human can use it as a gate: <c>dotnet run --project runtime/MunchkinMultilang.SelfTest</c>.
/// </summary>
internal static class Program
{
    private static int _checks;
    private static int _failures;

    private static int Main()
    {
        ParseBasic();
        ParseBomAndCrLf();
        ParseInvalidAndDuplicate();
        MergeBasic();
        MergePreservesLayout();
        MergeEmptyAndUnknown();
        MergeBomAndCrLf();
        MergeMixedLineEndings();
        MergeKeepsPlaceholders();
        MergeAppendsMissingKeys();
        LocaleMapping();
        LocaleDiscovery();
        MergeCacheIdentity();
        MergeCacheAllLocaleTransitions();
        FallbackOrdering();

        Console.WriteLine(
            _failures == 0
                ? $"OK: {_checks} checks passed"
                : $"FAILED: {_failures} of {_checks} checks");
        return _failures == 0 ? 0 : 1;
    }

    private static void ParseBasic()
    {
        var parsed = TranslationTable.Parse("#_=_\nhello=Hello\nbrand=GAZEBO\nmath=1+1=2\n");
        Equal(3, parsed.KeyCount, "parse: three keys");
        Equal("Hello", parsed.Values["hello"], "parse: simple value");
        Equal("GAZEBO", parsed.Values["brand"], "parse: uppercase value");
        Equal("1+1=2", parsed.Values["math"], "parse: equals inside value");
        Equal(0, parsed.InvalidLines, "parse: no invalid lines");
        Equal(0, parsed.DuplicateKeys, "parse: no duplicates");
    }

    private static void ParseBomAndCrLf()
    {
        var parsed = TranslationTable.Parse("\uFEFF#_=_\r\nhello=Hello\r\nempty=\r\n");
        Equal(1, parsed.KeyCount, "bom/crlf: one non-empty key");
        Equal("Hello", parsed.Values["hello"], "bom/crlf: value without CR");
        Equal(1, parsed.EmptyValues, "bom/crlf: empty value counted");
    }

    private static void ParseInvalidAndDuplicate()
    {
        var parsed = TranslationTable.Parse("good=1\nno equals\n=bad\nother=2\ngood=3\n");
        Equal(2, parsed.KeyCount, "invalid: two valid keys");
        Equal(2, parsed.InvalidLines, "invalid: two malformed lines");
        Equal(1, parsed.DuplicateKeys, "invalid: one duplicate");
        Equal("1", parsed.Values["good"], "invalid: first duplicate wins");
    }

    private static void MergeBasic()
    {
        var translation = new Dictionary<string, string>(StringComparer.Ordinal)
        {
            ["a"] = "Один",
            ["b"] = "Два",
        };
        var merged = TranslationTable.Merge("a=One\nb=Two\nc=Three\n", translation);
        Equal("a=Один\nb=Два\nc=Three\n", merged.Text, "merge: translated and fallback");
        Equal(2, merged.Applied, "merge: applied count");
        Equal(2, merged.Total, "merge: total translation entries");
        Equal(3, merged.BaseKeys, "merge: base key lines");
    }

    private static void MergePreservesLayout()
    {
        var translation = new Dictionary<string, string>(StringComparer.Ordinal)
        {
            ["a"] = "Один",
        };
        const string original = "#_=_\na=One\n# keep me\nb=Two\n";
        var merged = TranslationTable.Merge(original, translation);
        Equal(
            "#_=_\na=Один\n# keep me\nb=Two\n",
            merged.Text,
            "layout: comments, blank lines and order preserved");
        Equal(1, merged.Applied, "layout: applied count");
        Equal(1, merged.Total, "layout: total");
        Equal(2, merged.BaseKeys, "layout: base keys");
    }

    private static void MergeEmptyAndUnknown()
    {
        var translation = new Dictionary<string, string>(StringComparer.Ordinal)
        {
            ["a"] = "A",
            ["b"] = "   ",
            ["missing"] = "X",
        };
        var merged = TranslationTable.Merge("a=One\nb=Two\nc=\n", translation);
        Equal(
            "a=A\nb=Two\nc=\nmissing=X\n",
            merged.Text,
            "empty/unknown: blank translation ignored, unknown key appended");
        Equal(2, merged.Applied, "empty/unknown: two non-blank translations applied");
        Equal(2, merged.Total, "empty/unknown: total counts non-blank entries only");
        Equal(3, merged.BaseKeys, "empty/unknown: base keys");
    }

    private static void MergeBomAndCrLf()
    {
        var translation = new Dictionary<string, string>(StringComparer.Ordinal)
        {
            ["a"] = "Один",
        };
        var merged = TranslationTable.Merge("\uFEFF#_=_\r\na=One\r\nb=Two", translation);
        Equal("\uFEFF#_=_\r\na=Один\r\nb=Two", merged.Text, "bom/crlf merge: BOM and CRLF preserved, no added newline");
        Equal(1, merged.Applied, "bom/crlf merge: applied");
        Equal(1, merged.Total, "bom/crlf merge: total");
        Equal(2, merged.BaseKeys, "bom/crlf merge: base keys");
    }

    private static void MergeMixedLineEndings()
    {
        var translation = new Dictionary<string, string>(StringComparer.Ordinal)
        {
            ["a"] = "A",
            ["b"] = "B",
        };
        var merged = TranslationTable.Merge("a=One\r\nb=Two\nc=Three\r\n", translation);
        Equal(
            "a=A\r\nb=B\nc=Three\r\n",
            merged.Text,
            "mixed: per-line terminators preserved without dropping lines");
        Equal(2, merged.Applied, "mixed: applied");
        Equal(2, merged.Total, "mixed: total");
    }

    private static void MergeKeepsPlaceholders()
    {
        var translation = new Dictionary<string, string>(StringComparer.Ordinal)
        {
            ["hello"] = "Привет {0}",
            ["name"] = "[name] вышибает дверь. <b>Жирный</b>",
            ["math"] = "1+1=2!",
        };
        var merged = TranslationTable.Merge(
            "hello=Hello {0}\nname=[name] kicks the door. <b>Bold</b>\nmath=1+1=2\n",
            translation);
        Equal(
            "hello=Привет {0}\nname=[name] вышибает дверь. <b>Жирный</b>\nmath=1+1=2!\n",
            merged.Text,
            "placeholders: {0}, [name], <b> and = in value survive");
    }

    private static void MergeAppendsMissingKeys()
    {
        var translation = new Dictionary<string, string>(StringComparer.Ordinal)
        {
            ["a"] = "Один",
            ["zzz"] = "Последний",
            ["mmm"] = "Середина",
        };
        var merged = TranslationTable.Merge("a=One\nb=Two", translation);
        Equal(
            "a=Один\nb=Two\nmmm=Середина\nzzz=Последний\n",
            merged.Text,
            "append: missing keys added sorted, existing line kept");
        Equal(3, merged.Applied, "append: every non-blank translation applied");
        Equal(3, merged.Total, "append: total");
        Equal(2, merged.BaseKeys, "append: base keys");
    }

    private static void LocaleMapping()
    {
        Equal("ru_RU", LocaleCatalog.LocaleFromFileStem("ru"), "locale: ru");
        Equal(false, LocaleCatalog.LooksLikeLocale("UniversalDeepLink"), "locale gate: deep link is not a locale");
        Equal(true, LocaleCatalog.LooksLikeLocale("be_BY"), "locale gate: be_BY is a locale");
        Equal("ru_RU", LocaleCatalog.LocaleFromFileStem("ru_RU"), "locale: ru_RU");
        Equal("ru_RU", LocaleCatalog.LocaleFromFileStem("ru-RU"), "locale: ru-RU");
        Equal("be_BY", LocaleCatalog.LocaleFromFileStem("be"), "locale: be");
        Equal("pl_PL", LocaleCatalog.LocaleFromFileStem("pl"), "locale: pl");
        Equal("cs_CZ", LocaleCatalog.LocaleFromFileStem("cs"), "locale: cs");
        Equal("tr_TR", LocaleCatalog.LocaleFromFileStem("tr"), "locale: tr");
        Equal("zh_CN", LocaleCatalog.LocaleFromFileStem("zh-CN"), "locale: zh-CN");
        Equal("zh_TW", LocaleCatalog.LocaleFromFileStem("zh-TW"), "locale: zh-TW");
        Equal("pt_BR", LocaleCatalog.LocaleFromFileStem("pt-BR"), "locale: pt-BR");
        Equal("nl_NL", LocaleCatalog.LocaleFromFileStem("nl"), "locale: nl");
        Equal("sv_SE", LocaleCatalog.LocaleFromFileStem("sv"), "locale: sv");
        Equal("da_DK", LocaleCatalog.LocaleFromFileStem("da"), "locale: da");
        Equal("fi_FI", LocaleCatalog.LocaleFromFileStem("fi"), "locale: fi");
        Equal("he_IL", LocaleCatalog.LocaleFromFileStem("he"), "locale: he");
        Equal("ca_ES", LocaleCatalog.LocaleFromFileStem("ca"), "locale: ca");
        Equal("pt_PT", LocaleCatalog.LocaleFromFileStem("pt"), "locale: pt");
        Check(LocaleCatalog.LocaleFromFileStem("readme") is null, "locale: readme is not a locale");
        Check(LocaleCatalog.LocaleFromFileStem("backup-2026") is null, "locale: backup name is not a locale");
        Check(LocaleCatalog.IsBaseLocale("en"), "locale: en is base");
        Check(LocaleCatalog.IsBaseLocale("en-US"), "locale: en-US is base");
        Check(!LocaleCatalog.IsBaseLocale("ru_RU"), "locale: ru_RU is not base");
        Equal("ru_ru", LocaleCatalog.NormalizeLocale("ru-RU"), "locale: normalize");
        Equal("zh_cn", LocaleCatalog.EffectiveFontLocale("zh-CN", "en_US"), "locale: forced zh font over en base");
        Equal("en_us", LocaleCatalog.EffectiveFontLocale(null, "en-US"), "locale: base font when auto");
        Check(LocaleCatalog.ResolveFilter("auto") is null, "locale: auto filter");
        Equal("ru_RU", LocaleCatalog.ResolveFilter("ru"), "locale: filter ru");
    }

    private static void LocaleDiscovery()
    {
        var directory = Path.Combine(
            Path.GetTempPath(),
            "munchkin-multilang-selftest-" + Guid.NewGuid().ToString("N"));
        Directory.CreateDirectory(directory);
        try
        {
            File.WriteAllText(Path.Combine(directory, "ru.txt"), "a=1\n");
            File.WriteAllText(Path.Combine(directory, "en.txt"), "a=1\n");
            File.WriteAllText(Path.Combine(directory, "zh-CN.txt"), "a=1\n");
            File.WriteAllText(Path.Combine(directory, "notes.txt"), "x\n");

            var all = LocaleCatalog.Discover(directory, "auto");
            Equal(2, all.Files.Count, "discover: only locale files");
            Equal("ru_RU", all.Files[0].Locale, "discover: sorted ru first");
            Equal("zh_CN", all.Files[1].Locale, "discover: sorted zh second");
            Equal(1, all.BaseSkipped.Count, "discover: en skipped");
            Equal(1, all.Ignored.Count, "discover: notes ignored");

            var russian = LocaleCatalog.Discover(directory, "ru");
            Equal(1, russian.Files.Count, "discover: filter ru");
            Equal("ru_RU", russian.Files[0].Locale, "discover: filter resolves ru");

            var german = LocaleCatalog.Discover(directory, "de");
            Equal(0, german.Files.Count, "discover: missing language yields no files");
        }
        finally
        {
            Directory.Delete(directory, recursive: true);
        }
    }

    private static void MergeCacheIdentity()
    {
        var cache = new MergeCache();
        var ru = new Dictionary<string, string> { ["settings.title"] = "Настройки" };
        var be = new Dictionary<string, string> { ["settings.title"] = "Настройкі" };
        const string original = "settings.title=Settings\n";
        const string ruMerged = "settings.title=Настройки\n";
        const string beMerged = "settings.title=Настройкі\n";

        cache.Store("en_US", original, ruMerged, ru);
        Check(
            cache.TryGet("en_US", original, ru, out var hit) && hit.Merged == ruMerged,
            "merge cache: same asset/original/table hits");
        Check(
            !cache.TryGet("en_US", original, be, out _),
            "merge cache: different table misses (force ru -> be on en base)");

        cache.Store("en_US", original, beMerged, be);
        Check(
            cache.TryGet("en_US", original, be, out var beHit) && beHit.Merged == beMerged,
            "merge cache: new table stores its own merge");
        Check(
            !cache.TryGet("en_US", original, ru, out _),
            "merge cache: switching back misses stale be merge");
        Check(
            !cache.TryGet("en_US", original + "# changed\n", be, out _),
            "merge cache: changed original CSV misses");
        Equal(1, cache.Count, "merge cache: one entry per asset name");
    }

    private static void MergeCacheAllLocaleTransitions()
    {
        // Every shipped non-English table (22 translations, including stock
        // fr/de/es/tr which we also overlay and base-en_US overlays be/ca).
        var codes = new[]
        {
            "zh-CN", "ru", "es", "pt-BR", "de", "fr", "ja", "pl", "ko", "tr",
            "zh-TW", "uk", "it", "cs", "pt", "nl", "sv", "da", "fi", "he",
            "ca", "be",
        };
        var tables = new Dictionary<string, Dictionary<string, string>>(StringComparer.Ordinal);
        var locales = new HashSet<string>(StringComparer.Ordinal);
        foreach (var code in codes)
        {
            var locale = LocaleCatalog.LocaleFromFileStem(code);
            Check(locale is not null, $"all locales: {code} maps to a game locale");
            if (locale is null) continue;
            locales.Add(LocaleCatalog.NormalizeLocale(locale));
            tables[code] = new Dictionary<string, string>(StringComparer.Ordinal)
            {
                ["settings.title"] = $"TITLE:{code}",
            };
        }
        Equal(codes.Length, locales.Count, "all locales: 22 non-English codes map to 22 distinct game locales");

        const string original = "settings.title=Settings\n";
        var cache = new MergeCache();
        var stale = new List<string>();
        foreach (var from in codes)
        {
            var fromTable = tables[from];
            var fromMerged = TranslationTable.Merge(original, fromTable).Text;
            cache.Clear();
            cache.Store("en_US", original, fromMerged, fromTable);
            foreach (var to in codes)
            {
                if (to == from) continue;
                if (cache.TryGet("en_US", original, tables[to], out _))
                    stale.Add($"{from}->{to}");
            }
        }
        Equal(0, stale.Count, "all locales: no stale merge across any pair of the 22 tables");
    }

    private static void FallbackOrdering()
    {
        const string liberation = "LiberationSans SDF - Fallback";
        var stock = new List<string> { "NotoSansJP SDF", "NotoSansKR SDF", "NotoSansSC SDF" };

        var injected = FallbackOrder.PrependUnique(stock, liberation, name => name);
        Equal(4, injected.Count, "fallback: inject adds one item");
        Equal(liberation, injected[0], "fallback: injected asset is first");
        Equal("NotoSansJP SDF", injected[1], "fallback: stock order preserved");

        var moved = FallbackOrder.PrependUnique(stock, "NotoSansJP SDF", name => name);
        Equal(3, moved.Count, "fallback: existing asset is not duplicated");
        Equal("NotoSansJP SDF", moved[0], "fallback: existing asset moves to front");
        Equal("NotoSansKR SDF", moved[1], "fallback: remaining order preserved");

        var withSameReference = new List<string> { liberation, "NotoSansJP SDF" };
        var sameReference = FallbackOrder.PrependUnique(withSameReference, liberation, name => name);
        Equal(2, sameReference.Count, "fallback: same reference is not duplicated");

        var withSameName = new List<string> { new string(liberation.ToCharArray()), "NotoSansJP SDF" };
        var sameName = FallbackOrder.PrependUnique(withSameName, liberation, name => name);
        Equal(2, sameName.Count, "fallback: duplicate name is not duplicated");

        var empty = FallbackOrder.PrependUnique(Array.Empty<string>(), liberation, name => name);
        Equal(1, empty.Count, "fallback: empty list accepts the injected asset");
        Equal(liberation, empty[0], "fallback: empty list order");
    }

    private static void Equal<T>(T expected, T actual, string message)
    {
        _checks++;
        if (EqualityComparer<T>.Default.Equals(expected, actual))
            return;

        _failures++;
        Console.WriteLine($"FAIL: {message} (expected={expected}, actual={actual})");
    }

    private static void Check(bool condition, string message)
    {
        _checks++;
        if (condition)
            return;

        _failures++;
        Console.WriteLine($"FAIL: {message}");
    }
}
