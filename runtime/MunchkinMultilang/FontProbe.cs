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
    private static readonly char[] CjkJaChars = { '日', '中', '漢', 'あ', 'カ' };
    private static readonly char[] CjkZhChars = { '为', '们', '军', '发', '对' };
    private static readonly char[] HangulChars = { '한', '글', '퍼', '습' };

    private static int _attempts;
    private static bool _finished;
    private static bool _hasProbed;
    private static FontFallbackStatus _probedStatus = FontFallbackStatus.Unknown;
    private static bool _inventoryLogged;

    public static void Probe(string trigger)
    {
        var fallbackStatus = FontFallback.Status;
        if (_hasProbed && _probedStatus == fallbackStatus && (_finished || _attempts >= MaxAttempts))
            return;

        // The fallback chain changed (for example Liberation was injected after startup): probe
        // again with a fresh budget instead of keeping a stale pre-injection result.
        if (_hasProbed && _probedStatus != fallbackStatus)
        {
            _attempts = 0;
            _finished = false;
        }

        _hasProbed = true;
        _probedStatus = fallbackStatus;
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
            + $"cjk-ja={Format(result.CjkJa)} cjk-zh={Format(result.CjkZh)} "
            + $"hangul={Format(result.Hangul)} fonts={result.FontCount} ({trigger})");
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
        var fontType = ReflectionUtil.FindType("TMPro.TMP_FontAsset", "Unity.TextMeshPro");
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

        if (!_inventoryLogged)
        {
            _inventoryLogged = true;
            var all = new List<string>();
            foreach (var font in FontFallback.FindLoadedAssets(fontType))
                all.Add(ReflectionUtil.GetObjectName(font) ?? "<unnamed>");
            if (Plugin.Verbose)
                Plugin.Logger.LogInfo($"[probe] TMP fonts ({all.Count}): {string.Join(", ", all)}");
            var settingsType = ReflectionUtil.FindType("TMPro.TMP_Settings", "Unity.TextMeshPro");
            var chain = settingsType is null
                ? null
                : ReflectionUtil.GetStaticProperty(settingsType, "fallbackFontAssets");
            if (chain is not null)
            {
                var chainNames = new List<string>();
                var count = chain.GetType().GetProperty("Count")?.GetValue(chain);
                if (count is int length)
                {
                    var itemProperty = chain.GetType().GetProperty("Item");
                    for (var i = 0; i < length; i++)
                    {
                        var item = itemProperty?.GetValue(chain, new object[] { i });
                        chainNames.Add(ReflectionUtil.GetObjectName(item) ?? "<unnamed>");
                    }
                }
                Plugin.Logger.LogInfo($"fallback chain: {string.Join(", ", chainNames)}");
            }
        }

        // Fonts exist but a TMP method may be inaccessible through IL2CPP reflection. Returning a
        // result with `unknown` fields is more honest than pretending that fonts were not found.
        return new ProbeResult(
            ProbeGroup(fonts, CyrillicChars),
            ProbeGroup(fonts, LatinExtendedChars),
            ProbeGroup(fonts, CjkJaChars),
            ProbeGroup(fonts, CjkZhChars),
            ProbeGroup(fonts, HangulChars),
            fonts.Count);
    }

    private static object? FindDefaultFontAsset(Type fontType)
    {
        try
        {
            var settingsType = ReflectionUtil.FindType("TMPro.TMP_Settings", "Unity.TextMeshPro");
            var value = ReflectionUtil.GetStaticProperty(settingsType, "defaultFontAsset");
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
            var resourcesType = ReflectionUtil.FindType("UnityEngine.Resources", "UnityEngine.CoreModule");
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
                .Where(candidate =>
                    candidate.Name == "HasCharacter"
                    && candidate.GetParameters().Length > 0
                    && candidate.GetParameters()[0].ParameterType == typeof(char))
                // Prefer the overload with searchFallbacks/tryAddCharacter over the plain one.
                .OrderByDescending(candidate => candidate.GetParameters().Length)
                .FirstOrDefault();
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
        public ProbeResult(
            bool? cyrillic,
            bool? latinExtended,
            bool? cjkJa,
            bool? cjkZh,
            bool? hangul,
            int fontCount)
        {
            Cyrillic = cyrillic;
            LatinExtended = latinExtended;
            CjkJa = cjkJa;
            CjkZh = cjkZh;
            Hangul = hangul;
            FontCount = fontCount;
        }

        public bool? Cyrillic { get; }

        public bool? LatinExtended { get; }

        public bool? CjkJa { get; }

        public bool? CjkZh { get; }

        public bool? Hangul { get; }

        public int FontCount { get; }
    }
}
