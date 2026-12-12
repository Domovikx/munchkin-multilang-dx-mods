using BepInEx;
using BepInEx.Logging;
using BepInEx.Unity.IL2CPP;
using HarmonyLib;
using System;
using System.Collections.Generic;
using System.IO;
using UnityEngine;

namespace MunchkinMultilang;

[BepInPlugin(PluginGuid, PluginName, PluginVersion)]
[BepInProcess("Munchkin.exe")]
public sealed class Plugin : BasePlugin
{
    public const string PluginGuid = "com.domovikx.munchkinmultilang";
    public const string PluginName = "Munchkin Multilang";
    public const string PluginVersion = "0.1.0";

    internal static ManualLogSource Logger = null!;
    internal static string PluginDirectory = string.Empty;

    /// <summary>Translation dictionaries keyed by normalized locale (<c>ru_ru</c>).</summary>
    private static readonly Dictionary<string, IReadOnlyDictionary<string, string>> Tables =
        new(StringComparer.OrdinalIgnoreCase);

    public override void Load()
    {
        Logger = base.Log;
        PluginDirectory = Path.GetDirectoryName(typeof(Plugin).Assembly.Location) ?? ".";

        var enabled = Config.Bind(
            "General",
            "Enabled",
            true,
            "Master switch. When false the plugin loads but installs no TextAsset hook. Requires a game restart.");
        var language = Config.Bind(
            "General",
            "Language",
            "auto",
            "Translation to apply: 'auto' loads every languages/*.txt, otherwise a code such as 'ru' or 'ru_RU'. Requires a game restart.");
        var dataDirectory = Config.Bind(
            "General",
            "DataDirectory",
            string.Empty,
            "Directory with per-locale *.txt tables. Empty = <plugin folder>/languages. Relative paths are resolved against the plugin folder.");
        var verbose = Config.Bind(
            "General",
            "Verbose",
            false,
            "Log every loaded key set and cache decisions. Cache hits are never logged; the first successful merge per table is always logged once.");
        var injectFallback = Config.Bind(
            "Fonts",
            "InjectLiberationFallback",
            true,
            "Insert the game's own 'LiberationSans SDF - Fallback' before Noto in TMP_Settings.fallbackFontAssets. Read-only: no game files, fonts or atlases are modified. Requires a game restart.");

        Verbose = verbose.Value;
        InjectLiberationFallback = injectFallback.Value;
        LogHealthHeader();

        var dataDir = ResolveDataDirectory(dataDirectory.Value);
        if (!enabled.Value)
        {
            Logger.LogInfo("disabled by config (General.Enabled=false); no TextAsset hook installed");
            return;
        }

        LoadTables(dataDir, language.Value);
        FontFallback.TryInject("startup");
        if (!InjectLiberationFallback)
            Logger.LogInfo("font-fallback: disabled by config (Fonts.InjectLiberationFallback=false)");

        FontProbe.Probe("startup");

        Harmony.CreateAndPatchAll(typeof(TextAssetPatch));
        Logger.LogInfo($"Harmony TextAsset.text hook installed; locales loaded={Tables.Count}");
    }

    internal static bool Verbose { get; private set; }

    internal static bool InjectLiberationFallback { get; private set; } = true;

    /// <summary>Look up a translation table by the game's TextAsset name.</summary>
    internal static IReadOnlyDictionary<string, string>? GetTable(string localeName)
    {
        var normalized = LocaleCatalog.NormalizeLocale(localeName);
        return Tables.TryGetValue(normalized, out var table) ? table : null;
    }

    private static string ResolveDataDirectory(string configured)
    {
        if (string.IsNullOrWhiteSpace(configured))
            return Path.Combine(PluginDirectory, "languages");

        var path = Environment.ExpandEnvironmentVariables(configured.Trim());
        return Path.IsPathRooted(path) ? path : Path.Combine(PluginDirectory, path);
    }

    private static void LogHealthHeader()
    {
        Logger.LogInfo($"Munchkin Multilang {PluginVersion}");
        try
        {
            Logger.LogInfo($"game={Application.productName} version={Application.version} unity={Application.unityVersion}");
        }
        catch (Exception error)
        {
            Logger.LogDebug($"game version unavailable: {error.Message}");
        }

        Logger.LogInfo($"plugin directory: {PluginDirectory}");
    }

    private static void LoadTables(string dataDir, string languageFilter)
    {
        if (!Directory.Exists(dataDir))
        {
            Logger.LogWarning($"languages directory not found: {dataDir}; translations disabled, originals stay");
            return;
        }

        var discovery = LocaleCatalog.Discover(dataDir, languageFilter);
        Logger.LogInfo(
            $"data directory: {dataDir}; filter={(discovery.WantedLocale ?? "auto")}; files={discovery.Files.Count}");

        foreach (var ignored in discovery.Ignored)
            Logger.LogWarning($"ignoring {Path.GetFileName(ignored)}: file name is not a locale code");

        foreach (var skipped in discovery.BaseSkipped)
            Logger.LogInfo($"ignoring {Path.GetFileName(skipped)}: English base is never translated from a file");

        if (discovery.WantedLocale is not null && discovery.Files.Count == 0)
        {
            Logger.LogWarning(
                $"language '{languageFilter}' selected but no matching <locale>.txt in {dataDir}; originals stay");
        }

        var loaded = new List<string>();
        foreach (var file in discovery.Files)
        {
            var name = Path.GetFileName(file.Path);
            try
            {
                var text = File.ReadAllText(file.Path, System.Text.Encoding.UTF8);
                var parsed = TranslationTable.Parse(text);
                if (parsed.KeyCount == 0)
                {
                    Logger.LogWarning($"{name}: no usable key=value lines; file skipped");
                    continue;
                }

                if (parsed.InvalidLines > 0)
                    Logger.LogWarning($"{name}: skipped {parsed.InvalidLines} invalid line(s)");

                if (parsed.DuplicateKeys > 0)
                {
                    Logger.LogWarning(
                        $"{name}: ignored {parsed.DuplicateKeys} duplicate key(s); the first value wins");
                }

                Tables[LocaleCatalog.NormalizeLocale(file.Locale)] = parsed.Values;
                loaded.Add($"{file.Locale} ({parsed.KeyCount} keys, {name})");

                Logger.LogInfo(
                    $"loaded locale={file.Locale} keys={parsed.KeyCount} empty_values={parsed.EmptyValues} file={name}");
            }
            catch (Exception error)
            {
                Logger.LogWarning($"{name}: failed to load ({error.GetType().Name}: {error.Message}); file skipped");
            }
        }

        if (loaded.Count > 0)
            Logger.LogInfo($"loaded locales: {string.Join(", ", loaded)}");
        else
            Logger.LogWarning("no translation tables loaded; the game stays in original languages");
    }
}

[HarmonyPatch(typeof(TextAsset), "text", MethodType.Getter)]
internal static class TextAssetPatch
{
    /// <summary>Localization tables are large; short TextAssets are never patched.</summary>
    private const int MinimumLocaleTableLength = 1000;

    private static readonly object CacheLock = new();

    /// <summary>One entry per TextAsset name; a content mismatch (CDN refresh) forces a re-merge.</summary>
    private static readonly Dictionary<string, CachedMerge> Cache = new(StringComparer.Ordinal);

    [HarmonyPostfix]
    private static void Postfix(TextAsset __instance, ref string __result)
    {
        try
        {
            if (__result is null || __result.Length < MinimumLocaleTableLength)
                return;

            var name = __instance.name;
            if (string.IsNullOrEmpty(name) || LocaleCatalog.IsBaseLocale(name))
                return;

            var table = Plugin.GetTable(name);
            if (table is null)
                return;

            lock (CacheLock)
            {
                if (Cache.TryGetValue(name, out var cached)
                    && string.Equals(cached.Original, __result, StringComparison.Ordinal))
                {
                    __result = cached.Merged;
                    if (Plugin.Verbose)
                        Plugin.Logger.LogDebug($"locale={name} cache hit keys={table.Count}");
                    return;
                }

                var merged = TranslationTable.Merge(__result, table);
                Cache[name] = new CachedMerge(__result, merged.Text);
                __result = merged.Text;
                Plugin.Logger.LogInfo(
                    $"locale={name} applied={merged.Applied}/{merged.Total} translation_keys={table.Count}");
                // Fonts usually finish loading after the plugin starts; retry both here.
                FontFallback.TryInject("first-merge");
                FontProbe.Probe("first-merge");
            }
        }
        catch (Exception error)
        {
            // A broken translation must never take the game down.
            Plugin.Logger.LogError($"TextAsset.text hook failed: {error}");
        }
    }

    private sealed class CachedMerge
    {
        public CachedMerge(string original, string merged)
        {
            Original = original;
            Merged = merged;
        }

        public string Original { get; }

        public string Merged { get; }
    }
}
