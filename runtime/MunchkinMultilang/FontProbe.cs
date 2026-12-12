using System;
using System.Collections.Generic;
using System.Linq;
using System.Reflection;

namespace MunchkinMultilang;

/// <summary>
/// Best-effort, read-only font coverage probe. It never edits fonts, atlases or TMP assets; it
/// only asks the loaded TMP font chain whether representative glyphs exist. If TMP is not loaded
/// yet (common during plugin startup) the probe retries on the first table merges and then gives
/// up with a clear "visual check required" warning.
/// </summary>
internal static class FontProbe
{
    private const int MaxAttempts = 3;

    // Representative glyphs, not full alphabets: one missing glyph is enough to see tofu.
    private static readonly char[] CyrillicChars = { 'Ж', 'я', 'ё' };
    private static readonly char[] LatinExtendedChars = { 'Ł', 'ł', 'Č', 'č', 'Ş', 'ş', 'Ğ', 'ğ', 'ů' };
    private static readonly char[] CjkChars = { '日', '中', '漢' };

    private static int _attempts;
    private static bool _finished;

    public static void Probe(string trigger)
    {
        if (_finished || _attempts >= MaxAttempts)
            return;

        _attempts++;
        if (TryProbe() is not ProbeResult result)
        {
            if (_attempts >= MaxAttempts)
            {
                Plugin.Logger.LogWarning(
                    $"font-probe: TMP font assets not found after {_attempts} attempts ({trigger}); "
                    + "visual check required for cyrillic/latin-ext/cjk");
                _finished = true;
            }
            else
            {
                Plugin.Logger.LogInfo($"font-probe: TMP font assets not loaded yet ({trigger}); will retry");
            }

            return;
        }

        Plugin.Logger.LogInfo(
            $"font-probe: cyrillic={Format(result.Cyrillic)} latin-ext={Format(result.LatinExtended)} "
            + $"cjk={Format(result.Cjk)} fonts={result.FontCount} ({trigger})");
        _finished = true;
    }

    private static string Format(bool? value) => value switch
    {
        true => "ok",
        false => "missing",
        _ => "unknown",
    };

    private static ProbeResult? TryProbe()
    {
        var fontType = FindType("TMPro.TMP_FontAsset");
        if (fontType is null)
            return null;

        var fonts = new List<object>();
        var defaultFont = FindDefaultFontAsset(fontType);
        if (defaultFont is not null && fontType.IsInstanceOfType(defaultFont))
        {
            // The default font plus its fallback chain is what the dialogue UI actually uses.
            fonts.Add(defaultFont);
        }
        else
        {
            fonts.AddRange(FindFontAssets(fontType));
        }

        if (fonts.Count == 0)
            return null;

        // Fonts exist but a TMP method may be inaccessible through IL2CPP reflection. Returning a
        // result with `unknown` fields is more honest than pretending that fonts were not found.
        return new ProbeResult(
            ProbeGroup(fonts, CyrillicChars),
            ProbeGroup(fonts, LatinExtendedChars),
            ProbeGroup(fonts, CjkChars),
            fonts.Count);
    }

    private static Type? FindType(string fullName)
    {
        try
        {
            var direct = Type.GetType(fullName + ", Unity.TextMeshPro", throwOnError: false);
            if (direct is not null)
                return direct;
        }
        catch
        {
            // Fall through to the assembly scan.
        }

        foreach (var assembly in AppDomain.CurrentDomain.GetAssemblies())
        {
            try
            {
                var type = assembly.GetType(fullName, throwOnError: false);
                if (type is not null)
                    return type;
            }
            catch
            {
                // Some IL2CPP proxy assemblies throw on type resolution; ignore and continue.
            }
        }

        return null;
    }

    private static object? FindDefaultFontAsset(Type fontType)
    {
        try
        {
            var settingsType = FindType("TMPro.TMP_Settings");
            var property = settingsType?.GetProperty(
                "defaultFontAsset",
                BindingFlags.Public | BindingFlags.Static);
            var value = property?.GetValue(null);
            return value is not null && fontType.IsInstanceOfType(value) ? value : null;
        }
        catch
        {
            return null;
        }
    }

    private static IEnumerable<object> FindFontAssets(Type fontType)
    {
        try
        {
            // Reflection keeps this probe optional: if a stripped IL2CPP build lacks
            // Resources.FindObjectsOfTypeAll, the plugin still compiles and only logs "unknown".
            var resourcesType = FindType("UnityEngine.Resources");
            var method = resourcesType?.GetMethod("FindObjectsOfTypeAll", new[] { typeof(Type) });
            if (method is null)
                return Array.Empty<object>();

            if (method.Invoke(null, new object[] { fontType }) is not Array all)
                return Array.Empty<object>();

            var result = new List<object>();
            foreach (var item in all)
            {
                if (item is not null)
                    result.Add(item);
            }

            return result;
        }
        catch
        {
            return Array.Empty<object>();
        }
    }

    /// <summary>True only if every glyph is confirmed; false if any glyph is missing.</summary>
    private static bool? ProbeGroup(IReadOnlyList<object> fonts, IReadOnlyList<char> chars)
    {
        var sawUnknown = false;
        foreach (var value in chars)
        {
            var covered = ProbeChar(fonts, value);
            if (covered is null)
            {
                sawUnknown = true;
                continue;
            }

            if (!covered.Value)
                return false;
        }

        return sawUnknown ? null : true;
    }

    private static bool? ProbeChar(IReadOnlyList<object> fonts, char value)
    {
        var sawUnknown = false;
        foreach (var font in fonts)
        {
            var covered = HasCharacter(font, value);
            if (covered is null)
            {
                sawUnknown = true;
                continue;
            }

            if (covered.Value)
                return true;
        }

        return sawUnknown ? null : false;
    }

    private static bool? HasCharacter(object fontAsset, char value)
    {
        try
        {
            var method = fontAsset.GetType()
                .GetMethods(BindingFlags.Public | BindingFlags.Instance)
                .FirstOrDefault(candidate =>
                    candidate.Name == "HasCharacter"
                    && candidate.GetParameters().Length > 0
                    && candidate.GetParameters()[0].ParameterType == typeof(char));
            if (method is null)
                return null;

            var parameters = method.GetParameters();
            var arguments = new object?[parameters.Length];
            arguments[0] = value;
            var boolIndex = 0;
            for (var i = 1; i < parameters.Length; i++)
            {
                if (parameters[i].ParameterType == typeof(bool))
                {
                    // First bool = search the fallback chain; second = never add glyphs.
                    arguments[i] = boolIndex == 0;
                    boolIndex++;
                }
                else
                {
                    arguments[i] = parameters[i].DefaultValue;
                }
            }

            var result = method.Invoke(fontAsset, arguments);
            return result is bool covered ? covered : null;
        }
        catch
        {
            return null;
        }
    }

    private readonly struct ProbeResult
    {
        public ProbeResult(bool? cyrillic, bool? latinExtended, bool? cjk, int fontCount)
        {
            Cyrillic = cyrillic;
            LatinExtended = latinExtended;
            Cjk = cjk;
            FontCount = fontCount;
        }

        public bool? Cyrillic { get; }

        public bool? LatinExtended { get; }

        public bool? Cjk { get; }

        public int FontCount { get; }
    }
}
