using System;
using System.Collections.Generic;
using System.IO;

namespace MunchkinMultilang;

/// <summary>
/// Pure locale-file discovery and name mapping. Unity names localization TextAssets with
/// underscores (<c>ru_RU</c>, <c>zh_CN</c>), while release files use short stems
/// (<c>ru.txt</c>, <c>zh-CN.txt</c>); this class is the single place that bridges the two.
/// It has no Unity/BepInEx dependency so the SelfTest project can exercise it.
/// </summary>
internal static class LocaleCatalog
{
    /// <summary>Default region for a two-letter file stem. Keep in sync with packages/core LANGUAGES.</summary>
    private static readonly Dictionary<string, string> DefaultRegions = new(StringComparer.Ordinal)
    {
        ["en"] = "US",
        ["ru"] = "RU",
        ["be"] = "BY",
        ["pl"] = "PL",
        ["it"] = "IT",
        ["cs"] = "CZ",
        ["ja"] = "JP",
        ["de"] = "DE",
        ["fr"] = "FR",
        ["es"] = "ES",
        ["tr"] = "TR",
        ["ko"] = "KR",
        ["uk"] = "UA",
        ["pt"] = "PT",
        ["nl"] = "NL",
        ["sv"] = "SE",
        ["da"] = "DK",
        ["fi"] = "FI",
        ["he"] = "IL",
        ["ca"] = "ES",
        ["zh"] = "CN",
    };

    /// <summary>Canonical lookup form: lowercase, underscore separator (<c>ru-RU</c> → <c>ru_ru</c>).</summary>
    public static string NormalizeLocale(string name)
    {
        if (string.IsNullOrWhiteSpace(name))
            return string.Empty;

        return name.Trim().Replace('-', '_').ToLowerInvariant();
    }

    /// <summary>
    /// True when a TextAsset name can be a localization table (<c>ru_RU</c>, <c>zh_CN</c>,
    /// <c>en</c>). Force-language mode uses this gate so unrelated TextAssets (deep-link
    /// configs, news payloads) are never rewritten.
    /// </summary>
    public static bool LooksLikeLocale(string name) => LocaleFromFileStem(name) is not null;

    /// <summary>English is the fallback base and is never patched from a translation file.</summary>
    public static bool IsBaseLocale(string locale)
    {
        var normalized = NormalizeLocale(locale);
        return normalized is "en" or "en_us";
    }

    /// <summary>
    /// Map a file stem to the game locale name, e.g. <c>ru</c> → <c>ru_RU</c>,
    /// <c>zh-CN</c> → <c>zh_CN</c>, <c>pt</c> → <c>pt_PT</c>. Returns <c>null</c> for names that
    /// cannot be a locale (README, backups, …).
    /// </summary>
    public static string? LocaleFromFileStem(string stem)
    {
        if (string.IsNullOrWhiteSpace(stem))
            return null;

        var trimmed = stem.Trim();
        var separator = trimmed.IndexOfAny(new[] { '-', '_' });
        if (separator >= 0)
        {
            var language = trimmed[..separator].ToLowerInvariant();
            var region = trimmed[(separator + 1)..].ToUpperInvariant();
            if (language.Length is < 2 or > 3 || region.Length is < 2 or > 3)
                return null;

            return language + "_" + region;
        }

        var lower = trimmed.ToLowerInvariant();
        if (lower.Length == 2 && DefaultRegions.TryGetValue(lower, out var defaultRegion))
            return lower + "_" + defaultRegion;

        return null;
    }

    /// <summary>
    /// Locale whose fonts must back the current table: force-language mode
    /// overlays the configured table onto the base game locale, so the base
    /// locale (often <c>en_US</c>) must not decide the CJK/Hebrew fallback.
    /// </summary>
    public static string EffectiveFontLocale(string? forcedLocale, string? baseLocale)
    {
        if (!string.IsNullOrWhiteSpace(forcedLocale))
            return NormalizeLocale(forcedLocale);
        return NormalizeLocale(baseLocale ?? string.Empty);
    }

    /// <summary>Resolve the configured language filter: empty/<c>auto</c> = all installed locales.</summary>
    public static string? ResolveFilter(string? languageFilter)
    {
        if (string.IsNullOrWhiteSpace(languageFilter))
            return null;

        var filter = languageFilter.Trim();
        if (filter.Equals("auto", StringComparison.OrdinalIgnoreCase))
            return null;

        return LocaleFromFileStem(filter) ?? NormalizeLocale(filter);
    }

    /// <summary>
    /// Enumerate <c>*.txt</c> files in <paramref name="directory"/>, map their names to locales,
    /// and skip the English base. The result is sorted by locale for stable logs.
    /// </summary>
    public static LocaleDiscovery Discover(string directory, string? languageFilter)
    {
        var discovery = new LocaleDiscovery
        {
            WantedLocale = ResolveFilter(languageFilter),
        };

        if (!Directory.Exists(directory))
            return discovery;

        foreach (var path in Directory.GetFiles(directory, "*.txt", SearchOption.TopDirectoryOnly))
        {
            var stem = Path.GetFileNameWithoutExtension(path);
            var locale = LocaleFromFileStem(stem);
            if (locale is null)
            {
                discovery.Ignored.Add(path);
                continue;
            }

            if (IsBaseLocale(locale))
            {
                discovery.BaseSkipped.Add(path);
                continue;
            }

            if (discovery.WantedLocale is not null
                && !string.Equals(
                    NormalizeLocale(locale),
                    NormalizeLocale(discovery.WantedLocale),
                    StringComparison.Ordinal))
            {
                continue;
            }

            discovery.Files.Add(new LocaleFile(locale, path));
        }

        discovery.Files.Sort(
            (left, right) => string.Compare(left.Locale, right.Locale, StringComparison.OrdinalIgnoreCase));
        discovery.Ignored.Sort(StringComparer.OrdinalIgnoreCase);
        discovery.BaseSkipped.Sort(StringComparer.OrdinalIgnoreCase);
        return discovery;
    }
}

internal readonly struct LocaleFile
{
    public LocaleFile(string locale, string path)
    {
        Locale = locale;
        Path = path;
    }

    /// <summary>Game locale name with an underscore (<c>ru_RU</c>).</summary>
    public string Locale { get; }

    public string Path { get; }
}

internal sealed class LocaleDiscovery
{
    /// <summary>Resolved filter (<c>null</c> when all locales are wanted).</summary>
    public string? WantedLocale { get; internal set; }

    public List<LocaleFile> Files { get; } = new();

    /// <summary><c>*.txt</c> files whose names are not locale codes.</summary>
    public List<string> Ignored { get; } = new();

    /// <summary>English/base files, deliberately ignored.</summary>
    public List<string> BaseSkipped { get; } = new();
}
