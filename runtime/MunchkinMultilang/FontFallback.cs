using System;
using System.Collections.Generic;
using System.Linq;
using System.Reflection;

namespace MunchkinMultilang;

/// <summary>
/// Optional, in-memory injection of the game's own <c>LiberationSans SDF - Fallback</c> into
/// <c>TMP_Settings.fallbackFontAssets</c>, before Noto. It never replaces Caslon/Quasimodo, never
/// edits atlases or materials, and never ships or extracts a font. The game's actual fallback chain
/// is Caslon → Noto JP (dynamic, Thin) → Noto KR (static) → Noto SC (static); Liberation is only
/// attached to <c>LiberationSans SDF</c>, so the injection is what makes RU/PL/CS text on
/// Caslon-path components use its regular-weight glyphs.
///
/// If TMP is not ready yet, <see cref="Plugin"/> retries on the first table merges. Any failure is
/// logged and the game keeps running with the stock chain.
/// </summary>
internal enum FontFallbackStatus
{
    Unknown,
    Injected,
    AlreadyPresent,
    Disabled,
    Failed,
}

internal static class FontFallback
{
    private const string AssetPath = "Fonts & Materials/LiberationSans SDF - Fallback";
    private const int MaxAttempts = 3;

    private static int _attempts;
    private static bool _finished;

    /// <summary>Exposed so the font probe can re-run when the fallback chain changes.</summary>
    public static FontFallbackStatus Status { get; private set; } = FontFallbackStatus.Unknown;

    public static void TryInject(string trigger)
    {
        if (_finished || _attempts >= MaxAttempts)
            return;

        if (!Plugin.InjectLiberationFallback)
        {
            Status = FontFallbackStatus.Disabled;
            _finished = true;
            return;
        }

        _attempts++;
        var outcome = TryInjectCore(out var order);
        var orderText = order.Count > 0 ? string.Join(", ", order) : "unavailable";

        if (outcome is InjectOutcome.Injected or InjectOutcome.AlreadyPresent)
        {
            // Do not mark the feature finished: TMP Settings may be reloaded after startup, so
            // the next calls (first/second merge, at most MaxAttempts) re-verify idempotently.
            if (Status is not (FontFallbackStatus.Injected or FontFallbackStatus.AlreadyPresent))
            {
                Status = outcome == InjectOutcome.Injected
                    ? FontFallbackStatus.Injected
                    : FontFallbackStatus.AlreadyPresent;
            }
            Plugin.Logger.LogInfo(
                $"font-fallback: {LastSource}=ok order=[{orderText}] "
                + "coverage=ru/pl/cs:liberation ja:noto-jp(thin) zh/ko:gap "
                + $"({trigger})");
            return;
        }

        Status = FontFallbackStatus.Unknown;
        if (_attempts >= MaxAttempts)
        {
            Status = FontFallbackStatus.Failed;
            Plugin.Logger.LogWarning(
                $"font-fallback: liberation=unknown order=[{orderText}] "
                + "coverage=ru:noto-jp(thin) pl/cs:gap ja:noto-jp(thin) zh/ko:gap; "
                + "Resources.Load/Addressables need a live spike. "
                + $"({outcome}, {trigger})");
            _finished = true;
            return;
        }

        Plugin.Logger.LogInfo(
            $"font-fallback: liberation=unknown ({outcome}, {trigger}); will retry");
    }

    private static InjectOutcome TryInjectCore(out List<string> order)
    {
        order = new List<string>();

        var fontType = ReflectionUtil.FindType("TMPro.TMP_FontAsset", "Unity.TextMeshPro");
        if (fontType is null)
            return InjectOutcome.TmpUnavailable;

        var settingsType = ReflectionUtil.FindType("TMPro.TMP_Settings", "Unity.TextMeshPro");
        if (settingsType is null)
            return InjectOutcome.SettingsUnavailable;

        var list = ReflectionUtil.GetStaticProperty(settingsType, "fallbackFontAssets");
        if (list is null)
            return InjectOutcome.SettingsUnavailable;

        var existing = ReadList(list);
        if (existing is null)
            return InjectOutcome.ListUnavailable;

        order = existing.Select(ReflectionUtil.GetObjectName).OfType<string>().ToList();

        var asset = LoadAsset(fontType);
        var source = "liberation";
        if (asset is null)
        {
            asset = CreateOsFallbackFont(fontType);
            source = "os-font";
        }

        if (asset is null)
            return InjectOutcome.AssetUnavailable;
        LastSource = source;

        var target = FallbackOrder.PrependUnique(
            existing,
            asset,
            item => ReflectionUtil.GetObjectName(item));
        var targetNames = target.Select(ReflectionUtil.GetObjectName).OfType<string>().ToList();

        if (existing.Count == target.Count && order.SequenceEqual(targetNames, StringComparer.Ordinal))
        {
            order = targetNames;
            return InjectOutcome.AlreadyPresent;
        }

        if (!ReplaceList(list, target))
            return InjectOutcome.MutationFailed;

        // Re-fetch through TMP Settings: if the property returns a copy instead of the live list,
        // the mutation did not stick and we must report failure, not a false "ok".
        var verifyList = ReflectionUtil.GetStaticProperty(settingsType, "fallbackFontAssets");
        var verified = verifyList is null ? null : ReadList(verifyList);
        if (verified is null || verified.Count == 0)
            return InjectOutcome.MutationFailed;

        order = verified.Select(ReflectionUtil.GetObjectName).OfType<string>().ToList();
        var expected = ReflectionUtil.GetObjectName(asset);
        var actual = ReflectionUtil.GetObjectName(verified[0]);
        if (expected is not null && !string.Equals(actual, expected, StringComparison.Ordinal))
            return InjectOutcome.MutationFailed;

        return InjectOutcome.Injected;
    }

    /// <summary>Which asset the last successful injection used (<c>liberation</c> or <c>os-font</c>).</summary>
    public static string LastSource { get; private set; } = "none";

    /// <summary>
    /// The stock chain is Caslon → Noto JP/KR/SC and has no Belarusian/Ukrainian `і`,`ў`.
    /// When the game's Liberation asset is not loadable through Resources, synthesize a dynamic
    /// TMP font from an installed Windows font and put it in front of the chain. No game asset is
    /// edited and no font file is shipped.
    /// </summary>
    private static object? CreateOsFallbackFont(Type fontType)
    {
        var osFontName = Plugin.OsFallbackFont;
        if (string.IsNullOrWhiteSpace(osFontName))
            return null;

        try
        {
            var fontClass = Type.GetType("UnityEngine.Font, UnityEngine.TextRenderingModule")
                ?? ReflectionUtil.FindType("UnityEngine.Font", "UnityEngine.TextRenderingModule");
            if (fontClass is null)
            {
                Plugin.Logger.LogWarning("os-font: UnityEngine.Font type not found");
                return null;
            }

            var createFont = fontClass.GetMethod(
                "CreateDynamicFontFromOSFont",
                BindingFlags.Public | BindingFlags.Static,
                binder: null,
                types: new[] { typeof(string), typeof(int) },
                modifiers: null);
            if (createFont is null)
            {
                Plugin.Logger.LogWarning("os-font: Font.CreateDynamicFontFromOSFont(string,int) not found");
                return null;
            }

            var unityFont = createFont.Invoke(null, new object[] { osFontName, 32 });
            if (unityFont is null)
            {
                Plugin.Logger.LogWarning($"os-font: '{osFontName}' not available on this system");
                return null;
            }

            // The built-in LegacyRuntime font (Liberation Sans) ships with every player and has
            // Belarusian/Ukrainian glyphs; prefer it over an OS font when it loads.
            // Force the dynamic atlas to materialize; TMP's factory bails out on a font
            // that has no material yet.
            var request = fontClass.GetMethod(
                "RequestCharactersInTexture",
                BindingFlags.Public | BindingFlags.Instance,
                binder: null,
                types: new[] { typeof(string), typeof(int) },
                modifiers: null);
            request?.Invoke(unityFont, new object[] { "іўІЎ", 32 });

            var builtin = LoadBuiltinFont(fontClass);
            if (builtin is not null)
            {
                var builtinAsset = TryCreateFontAsset(fontType, fontClass, builtin);
                if (builtinAsset is not null)
                    return builtinAsset;
            }

            return TryCreateFontAsset(fontType, fontClass, unityFont);
        }
        catch (Exception error)
        {
            Plugin.Logger.LogWarning($"os-font failed: {error.GetType().Name}: {error.Message}");
            return null;
        }
    }

    /// <summary>Build a TMP font asset from a Unity <c>Font</c>, trying both factory overloads.</summary>
    private static object? TryCreateFontAsset(Type fontType, Type fontClass, object unityFont)
    {
        try
        {
            var simple = fontType.GetMethods(BindingFlags.Public | BindingFlags.Static)
                .FirstOrDefault(candidate =>
                    candidate.Name == "CreateFontAsset"
                    && candidate.GetParameters().Length == 1
                    && candidate.GetParameters()[0].ParameterType == fontClass);
            if (simple is not null)
            {
                var asset = simple.Invoke(null, new[] { unityFont });
                if (asset is not null && fontType.IsInstanceOfType(asset))
                    return asset;
            }

            var full = fontType.GetMethods(BindingFlags.Public | BindingFlags.Static)
                .FirstOrDefault(candidate =>
                    candidate.Name == "CreateFontAsset"
                    && candidate.GetParameters().Length == 8
                    && candidate.GetParameters()[0].ParameterType == fontClass);
            if (full is not null)
            {
                var parameters = full.GetParameters();
                var renderMode = Enum.Parse(parameters[3].ParameterType, "SDFAA");
                var population = Enum.Parse(parameters[6].ParameterType, "Dynamic");
                var asset = full.Invoke(
                    null,
                    new object[] { unityFont, 90, 9, renderMode, 1024, 1024, population, true });
                if (asset is not null && fontType.IsInstanceOfType(asset))
                    return asset;
            }
        }
        catch (Exception error)
        {
            Plugin.Logger.LogWarning($"create font asset failed: {error.GetType().Name}: {error.Message}");
        }

        return null;
    }

    /// <summary>Built-in Liberation Sans that Unity keeps for every player (LegacyRuntime.ttf).</summary>
    private static object? LoadBuiltinFont(Type fontClass)
    {
        try
        {
            var resourcesType = ReflectionUtil.FindType("UnityEngine.Resources", "UnityEngine.CoreModule");
            if (resourcesType is null)
                return null;

            var method = resourcesType.GetMethod(
                "GetBuiltinResource",
                BindingFlags.Public | BindingFlags.Static,
                binder: null,
                types: new[] { typeof(Type), typeof(string) },
                modifiers: null);
            if (method is null)
                return null;

            foreach (var name in new[] { "LegacyRuntime.ttf", "Arial.ttf" })
            {
                var font = method.Invoke(null, new object[] { fontClass, name });
                if (font is not null && fontClass.IsInstanceOfType(font))
                    return font;
            }
        }
        catch
        {
            // Optional: the built-in font may be stripped.
        }

        return null;
    }

    private static object? LoadAsset(Type fontType)
    {
        try
        {
            var resourcesType = ReflectionUtil.FindType("UnityEngine.Resources", "UnityEngine.CoreModule");
            if (resourcesType is null)
                return null;

            // The TMP assets live in the built-in resources.assets, but their Resources path is
            // not guaranteed to match the stock TMP layout, so enumerate and match by name.
            foreach (var loadedAsset in FindLoadedAssets(fontType))
            {
                var loadedName = ReflectionUtil.GetObjectName(loadedAsset);
                if (loadedName is not null
                    && loadedName.Contains("Liberation", StringComparison.OrdinalIgnoreCase))
                {
                    return loadedAsset;
                }
            }

            var fromAll = LoadFromAll(fontType, resourcesType);
            if (fromAll is not null)
                return fromAll;

            foreach (var candidate in new[]
                     {
                         "Fonts & Materials/LiberationSans SDF - Fallback",
                         "LiberationSans SDF - Fallback",
                         "Fonts/LiberationSans SDF - Fallback",
                         "Fonts & Materials/LiberationSans SDF",
                         "LiberationSans SDF",
                     })
            {
                var typedFont = resourcesType.GetMethod("Load", new[] { typeof(string), typeof(Type) });
                var result = typedFont?.Invoke(null, new object[] { candidate, fontType });
                if (result is not null && fontType.IsInstanceOfType(result))
                    return result;
            }

            var typed = resourcesType.GetMethod("Load", new[] { typeof(string), typeof(Type) });
            if (typed is not null)
            {
                var typedResult = typed.Invoke(null, new object[] { AssetPath, fontType });
                if (typedResult is not null && fontType.IsInstanceOfType(typedResult))
                    return typedResult;
            }

            var plain = resourcesType.GetMethod("Load", new[] { typeof(string) });
            if (plain is not null)
            {
                var plainResult = plain.Invoke(null, new object[] { AssetPath });
                if (plainResult is not null && fontType.IsInstanceOfType(plainResult))
                    return plainResult;
            }
        }
        catch
        {
            // Optional feature: Resources.Load may be stripped or fail under IL2CPP.
        }

        return null;
    }

    /// <summary>Enumerate every loaded asset of a type through the generic API (the non-generic
    /// overload is stripped in this build). Used to find the game's own TMP font assets.</summary>
    internal static List<object> FindLoadedAssets(Type assetType)
    {
        var result = new List<object>();
        try
        {
            var resourcesType = ReflectionUtil.FindType("UnityEngine.Resources", "UnityEngine.CoreModule");
            if (resourcesType is null)
                return result;

            var method = resourcesType
                .GetMethods(BindingFlags.Public | BindingFlags.Static)
                .FirstOrDefault(candidate =>
                    candidate.Name == "FindObjectsOfTypeAll"
                    && candidate.IsGenericMethodDefinition
                    && candidate.GetParameters().Length == 0);
            if (method is null)
                return result;

            var typed = method.MakeGenericMethod(assetType);
            if (typed.Invoke(null, null) is not Array array)
                return result;

            foreach (var item in array)
            {
                if (item is not null && assetType.IsInstanceOfType(item))
                    result.Add(item);
            }
        }
        catch
        {
            // Optional diagnostics: a stripped build simply reports nothing.
        }

        return result;
    }

    private static object? LoadFromAll(Type fontType, Type resourcesType)
    {
        var loadAll = resourcesType.GetMethod(
            "LoadAll",
            BindingFlags.Public | BindingFlags.Static,
            binder: null,
            types: new[] { typeof(string), typeof(Type) },
            modifiers: null);
        if (loadAll is null)
            return null;

        foreach (var folder in new[] { string.Empty, "Fonts & Materials", "Fonts" })
        {
            try
            {
                var loaded = loadAll.Invoke(null, new object[] { folder, fontType });
                if (loaded is not Array array)
                    continue;

                foreach (var item in array)
                {
                    if (item is null || !fontType.IsInstanceOfType(item))
                        continue;
                    var name = ReflectionUtil.GetObjectName(item);
                    if (name is not null
                        && name.Contains("LiberationSans", StringComparison.OrdinalIgnoreCase))
                    {
                        return item;
                    }
                }
            }
            catch
            {
                // Try the next folder.
            }
        }

        return null;
    }

    private static List<object>? ReadList(object list)
    {
        try
        {
            var count = GetCount(list);
            if (count < 0)
                return null;

            var result = new List<object>(count);
            for (var i = 0; i < count; i++)
            {
                var item = GetItem(list, i);
                if (item is not null)
                    result.Add(item);
            }

            return result;
        }
        catch
        {
            return null;
        }
    }

    private static int GetCount(object list)
    {
        var type = list.GetType();
        var property = type.GetProperty("Count", BindingFlags.Public | BindingFlags.Instance);
        if (property is not null)
            return Convert.ToInt32(property.GetValue(list));

        var getter = type.GetMethod("get_Count", BindingFlags.Public | BindingFlags.Instance);
        return getter is null ? -1 : Convert.ToInt32(getter.Invoke(list, null));
    }

    private static object? GetItem(object list, int index)
    {
        var type = list.GetType();
        var property = type.GetProperty("Item", BindingFlags.Public | BindingFlags.Instance);
        if (property is not null)
            return property.GetValue(list, new object[] { index });

        var getter = type.GetMethod("get_Item", BindingFlags.Public | BindingFlags.Instance);
        return getter?.Invoke(list, new object[] { index });
    }

    private static bool ReplaceList(object list, IReadOnlyList<object> items)
    {
        try
        {
            var type = list.GetType();
            // Pick an Add overload compatible with every item before clearing, so a signature
            // mismatch cannot empty the stock fallback chain.
            var add = type.GetMethods(BindingFlags.Public | BindingFlags.Instance)
                .Where(candidate => candidate.Name == "Add" && candidate.GetParameters().Length == 1)
                .FirstOrDefault(candidate =>
                {
                    var elementType = candidate.GetParameters()[0].ParameterType;
                    return items.All(item => elementType.IsInstanceOfType(item));
                });
            if (add is null)
                return false;

            var clear = type.GetMethod(
                "Clear",
                BindingFlags.Public | BindingFlags.Instance,
                binder: null,
                types: Type.EmptyTypes,
                modifiers: null);
            if (clear is null)
                return false;

            clear.Invoke(list, null);
            foreach (var item in items)
                add.Invoke(list, new[] { item });

            return true;
        }
        catch
        {
            return false;
        }
    }

    private enum InjectOutcome
    {
        Injected,
        AlreadyPresent,
        TmpUnavailable,
        SettingsUnavailable,
        AssetUnavailable,
        ListUnavailable,
        MutationFailed,
    }
}
