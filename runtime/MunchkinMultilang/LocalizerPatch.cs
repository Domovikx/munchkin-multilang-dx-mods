using System;
using System.Reflection;
using Canis.utils.localization;
using HarmonyLib;
using localization;

namespace MunchkinMultilang;

/// <summary>
/// The game does not read the localization CSV TextAssets at runtime: it keeps a
/// <see cref="LocalizationLookup"/> dictionary and resolves every key through it.
/// The plugin writes its translations into that live dictionary before the game
/// looks the key up, so formatting ({0}, SmartFormat) stays with the game.
/// </summary>
internal static class LocalizerPatches
{
    internal static void Install(Harmony harmony)
    {
        PatchMethod(harmony, "TryLocalize", 3, nameof(OnTryLocalizePrefix));
        PatchMethod(harmony, "Localize", 2, nameof(OnLocalizePrefix));
        PatchMethod(harmony, "LocalizeWithWarning", 3, nameof(OnLocalizeWithWarningPrefix));
        PatchMethod(harmony, "Has", 1, nameof(OnHasPrefix));
    }

    private static void PatchMethod(Harmony harmony, string name, int arity, string prefixName)
    {
        var method = FindDeclaredMethod(typeof(LocalizationLookup), name, arity);
        if (method is null)
        {
            Plugin.Logger.LogError($"localizer patch: {name} with {arity} parameter(s) not found; skipping");
            return;
        }

        var prefix = typeof(LocalizerPatches).GetMethod(
            prefixName,
            BindingFlags.NonPublic | BindingFlags.Static);
        try
        {
            harmony.Patch(method, prefix: new HarmonyMethod(prefix));
            Plugin.Logger.LogInfo($"localizer patch installed: {name} -> {method}");
        }
        catch (Exception error)
        {
            Plugin.Logger.LogError($"localizer patch {name} failed: {error.GetType().Name}: {error.Message}");
        }
    }

    /// <summary>
    /// Picks the native interop method (e.g. <c>TryLocalize(string, out string, Il2CppReferenceArray&lt;object&gt;)</c>)
    /// instead of the convenience overload that ends with <c>params object[]</c>.
    /// </summary>
    private static MethodInfo? FindDeclaredMethod(Type type, string name, int arity)
    {
        foreach (var method in type.GetMethods(
                     BindingFlags.Public | BindingFlags.NonPublic | BindingFlags.Instance | BindingFlags.DeclaredOnly))
        {
            if (method.Name != name)
                continue;
            var parameters = method.GetParameters();
            if (parameters.Length != arity)
                continue;
            if (parameters[^1].ParameterType == typeof(Il2CppSystem.Object[]))
                continue;
            return method;
        }

        return null;
    }

    private static void OnTryLocalizePrefix(LocalizationLookup __instance, string __0)
    {
        try
        {
            Plugin.InjectKey(__instance, __0);
        }
        catch (Exception error)
        {
            Plugin.NotePatchFailure("TryLocalize", error);
        }
    }

    private static void OnLocalizePrefix(LocalizationLookup __instance, string __0)
    {
        try
        {
            Plugin.InjectKey(__instance, __0);
        }
        catch (Exception error)
        {
            Plugin.NotePatchFailure("Localize", error);
        }
    }

    private static void OnLocalizeWithWarningPrefix(LocalizationLookup __instance, string __0)
    {
        try
        {
            Plugin.InjectKey(__instance, __0);
        }
        catch (Exception error)
        {
            Plugin.NotePatchFailure("LocalizeWithWarning", error);
        }
    }

    private static void OnHasPrefix(LocalizationLookup __instance, string __0)
    {
        try
        {
            Plugin.InjectKey(__instance, __0);
        }
        catch (Exception error)
        {
            Plugin.NotePatchFailure("Has", error);
        }
    }
}

internal static class LocaleProbe
{
    /// <summary>Current game locale as a table code (<c>ru_RU</c>) or null when unavailable.</summary>
    internal static string? CurrentLocaleCode()
    {
        try
        {
            return TextLocalization.CurrentLocale.ToString();
        }
        catch
        {
            return null;
        }
    }
}
