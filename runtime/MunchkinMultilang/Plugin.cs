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
            "Translation to apply at startup: 'auto' follows the game locale; a code such as 'ru' or 'be' overlays that table. All tables are loaded so the in-game dropdown can switch live. Requires a game restart.");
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
        var addExtraLocales = Config.Bind(
            "General",
            "AddExtraLocales",
            true,
            "Append the project languages (zh-CN, ru, pt-BR, ja, pl, ko, zh-TW, uk, it, cs, pt, sv, nl, da, fi, ca, he, be) to the game's own language dropdown.");
        var customFont = Config.Bind(
            "Fonts",
            "CustomFont",
            "Alegreya.ttf",
            "OFL TTF under <plugin>/fonts/ that becomes a dynamic TMP fallback (Alegreya). Empty = off. Requires a game restart.");
        var osFallbackFont = Config.Bind(
            "Fonts",
            "OsFallbackFont",
            "Segoe UI",
            "If the game's own LiberationSans SDF asset cannot be loaded, a dynamic TMP font is created from this installed Windows font and put in front of the fallback chain. Empty = skip. Belarusian/Ukrainian letters (і, ў) are missing from the stock chain.");
        var injectFallback = Config.Bind(
            "Fonts",
            "InjectLiberationFallback",
            true,
            "Insert the game's own 'LiberationSans SDF - Fallback' before Noto in TMP_Settings.fallbackFontAssets. Read-only: no game files, fonts or atlases are modified. Requires a game restart.");

        _languageConfig = language;
        Verbose = verbose.Value;
        InjectLiberationFallback = injectFallback.Value;
        OsFallbackFont = osFallbackFont.Value;
        CustomFont = customFont.Value;
        AddExtraLocales = addExtraLocales.Value;
        Enabled = enabled.Value;
        LogHealthHeader();

        var dataDir = ResolveDataDirectory(dataDirectory.Value);
        if (!enabled.Value)
        {
            Logger.LogInfo("disabled by config (General.Enabled=false); no TextAsset hook installed");
            return;
        }

        var configured = language.Value?.Trim();
        ConfiguredLanguage = string.IsNullOrEmpty(configured)
            || configured.Equals("auto", StringComparison.OrdinalIgnoreCase)
            ? null
            : configured;
        LoadTables(dataDir, configured ?? "auto");
        // Font preloading happens on the first TextAsset merge, not here:
        // during Plugin.Load the game is still initialising its own fonts and
        // FontEngine's global face can change under us (AccessViolation).
        FontFallback.TryInject("startup");
        if (!InjectLiberationFallback)
            Logger.LogInfo("font-fallback: disabled by config (Fonts.InjectLiberationFallback=false)");

        FontProbe.Probe("startup");

        // Primary path: the game resolves strings through LocalizationLookup, not
        // through the CSV TextAssets (verified on build 22202510).
        var harmony = new Harmony(PluginGuid);
        ExtraLocales.Install(harmony);
        LocalizerPatches.Install(harmony);
        // Secondary path: still merge if a locale table is ever read as a TextAsset.
        harmony.PatchAll(typeof(TextAssetPatch));
        Logger.LogInfo($"Harmony localizer hook installed; locales loaded={Tables.Count}");
    }

    internal static bool Verbose { get; private set; }

    internal static bool InjectLiberationFallback { get; private set; } = true;

    /// <summary>Installed font used to synthesize a dynamic fallback asset.</summary>
    internal static string OsFallbackFont { get; private set; } = "Segoe UI";

    /// <summary>Add table-only locales to the game's language dropdown.</summary>
    internal static bool AddExtraLocales { get; private set; } = true;

    /// <summary>TTF file name under &lt;plugin&gt;/fonts that becomes a dynamic TMP fallback.</summary>
    internal static string CustomFont { get; private set; } = "Alegreya.ttf";

    private static readonly Dictionary<string, string[]> CjkLocaleFonts = new(StringComparer.OrdinalIgnoreCase)
    {
        ["ja_jp"] = new[] { "NotoSerifJP.cjk.ttf" },
        ["ja"] = new[] { "NotoSerifJP.cjk.ttf" },
        ["zh_cn"] = new[] { "NotoSerifSC.cjk.ttf" },
        ["zh_tw"] = new[] { "NotoSerifTC.cjk.ttf", "NotoSerifSC.cjk.ttf" },
        ["ko_kr"] = new[] { "NotoSerifKR.cjk.ttf" },
        ["ko"] = new[] { "NotoSerifKR.cjk.ttf" },
        ["he_il"] = new[] { "NotoSerifHebrew.ttf" },
        ["he"] = new[] { "NotoSerifHebrew.ttf" },
    };

    /// <summary>Font files (under fonts/), in fallback order, covering this game locale.</summary>
    internal static string[]? CjkFontsForLocale(string? localeName)
    {
        if (string.IsNullOrWhiteSpace(localeName))
            return null;
        var key = LocaleCatalog.NormalizeLocale(localeName);
        return CjkLocaleFonts.TryGetValue(key, out var files) ? files : null;
    }

    /// <summary>Build/attach the CJK fallback asset for a locale table and audit its glyphs.</summary>
    internal static void EnsureLocaleFonts(string localeName, string tableText, IReadOnlyDictionary<string, string> table)
    {
        try
        {
            // Force-language mode overlays the configured table onto the base
            // game locale (en_US on a fresh install). Pick fonts for the table
            // that is actually shown, not for the base TextAsset name: without
            // this zh-CN on an English base locale never loads NotoSerifSC and
            // renders tofu in the main menu.
            var effectiveLocale = LocaleCatalog.EffectiveFontLocale(ForcedLocale, localeName);
            var files = CjkFontsForLocale(effectiveLocale);
            if (files is not null)
            {
                foreach (var file in files)
                    TmpFonts.EnsureGlobal(Path.Combine(PluginDirectory, "fonts", file), tableText);
                TmpFonts.ArrangeGlobal(files[0]);
            }
            else
            {
                TmpFonts.ArrangeGlobal(null);
            }

            var audit = new System.Text.StringBuilder();
            foreach (var value in table.Values)
                audit.Append(value);
            TmpFonts.Audit(LocaleCatalog.NormalizeLocale(effectiveLocale), audit.ToString());
        }
        catch (Exception error)
        {
            Logger.LogWarning($"[font] locale fonts ({localeName}) failed: {error.GetType().Name}: {error.Message}");
        }
    }

    private static bool _customFontPreloaded;

    /// <summary>Build the dynamic TMP fallback and preload the glyphs our tables use.</summary>
    internal static void TryCustomFont(string trigger)
    {
        if (string.IsNullOrWhiteSpace(CustomFont))
            return;
        // All tables are loaded before the first TextAsset merge; rebuilding
        // the full ~6.7M-character preload string on every language switch is
        // both slow and crash-prone (BUG-0014 regression on rapid switches).
        if (_customFontPreloaded && TmpFonts.Active)
            return;
        try
        {
            var file = Path.Combine(PluginDirectory, "fonts", CustomFont.Trim());
            var text = new System.Text.StringBuilder();
            foreach (var table in Tables.Values)
            {
                foreach (var value in table.Values)
                    text.Append(value);
                foreach (var key in table.Keys)
                    text.Append(key);
            }
            TmpFonts.Ensure(file, text.ToString());
            if (TmpFonts.Active)
                _customFontPreloaded = true;
        }
        catch (Exception error)
        {
            Logger.LogWarning($"[font] custom font ({trigger}) failed: {error.GetType().Name}: {error.Message}");
        }
    }

    internal static bool Enabled { get; private set; } = true;

    /// <summary>
    /// Set when <c>General.Language</c> names a specific file. The game has no
    /// table for project-only locales (e.g. <c>be</c>), so that translation is
    /// applied on top of whatever non-English locale the game selected.
    /// </summary>
    internal static string? ForcedLocale { get; private set; }

    /// <summary>Language code picked from the in-game dropdown this session.</summary>
    internal static string? ActiveLanguage { get; private set; }

    /// <summary>Language value from the config file ('auto' is stored as null).</summary>
    internal static string? ConfiguredLanguage { get; private set; }

    private static BepInEx.Configuration.ConfigEntry<string>? _languageConfig;

    /// <summary>Apply our table for <paramref name="code"/> and remember it in the config.</summary>
    internal static void SetActiveLanguage(string code)
    {
        ActiveLanguage = code;
        ConfiguredLanguage = code;
        var locale = LocaleCatalog.LocaleFromFileStem(code);
        ForcedLocale = locale is null ? null : LocaleCatalog.NormalizeLocale(locale);
        if (ForcedLocale is not null && Tables.TryGetValue(ForcedLocale, out var table))
        {
            var text = new System.Text.StringBuilder();
            foreach (var value in table.Values)
                text.Append(value);
            EnsureLocaleFonts(locale ?? ForcedLocale, text.ToString(), table);
        }
        if (_languageConfig is not null)
        {
            _languageConfig.Value = code;
            try
            {
                _languageConfig.ConfigFile.Save();
            }
            catch (Exception error)
            {
                Logger.LogWarning($"config save failed: {error.Message}");
            }
        }
    }

    /// <summary>Back to stock locales: drop our overlay and return to auto mode.</summary>
    internal static void ClearActiveLanguage()
    {
        ActiveLanguage = null;
        ConfiguredLanguage = null;
        ForcedLocale = null;
        if (_languageConfig is not null)
        {
            _languageConfig.Value = "auto";
            try
            {
                _languageConfig.ConfigFile.Save();
            }
            catch (Exception error)
            {
                Logger.LogWarning($"config save failed: {error.Message}");
            }
        }
    }

    private static int _injectedKeys;
    private static bool _firstInjectionLogged;
    private static bool _firstPrefixLogged;

    private static readonly HashSet<string> PatchFailures = new(StringComparer.Ordinal);

    /// <summary>
    /// Writes one translation into the live lookup dictionary right before the game
    /// reads it. Idempotent: a key already holding our text is left untouched.
    /// </summary>
    internal static void InjectKey(Canis.utils.localization.LocalizationLookup lookup, string key)
    {
        if (!Enabled || string.IsNullOrEmpty(key) || lookup is null)
            return;

        var localeCode = LocaleProbe.CurrentLocaleCode();
        if (string.IsNullOrEmpty(localeCode))
            return;

        var table = GetTable(localeCode);
        if (!_firstPrefixLogged)
        {
            _firstPrefixLogged = true;
            Logger.LogInfo(
                $"[probe] localizer key='{key}' locale={localeCode} table={(table is null ? "none" : table.Count.ToString())} dict={(lookup.lookup is null ? -1 : lookup.lookup.Count)}");
        }

        if (table is null)
            return;

        if (!table.TryGetValue(key, out var value) || string.IsNullOrEmpty(value))
            return;

        var dict = lookup.lookup;
        if (dict is null)
            return;

        if (dict.ContainsKey(key) && string.Equals(dict[key], value, StringComparison.Ordinal))
            return;

        dict[key] = value;

        var count = System.Threading.Interlocked.Increment(ref _injectedKeys);
        if (!_firstInjectionLogged)
        {
            _firstInjectionLogged = true;
            Logger.LogInfo(
                $"localizer injection active: locale={localeCode} first_key={key} dict_size={dict.Count}");
            FontFallback.TryInject("first-injection");
            FontProbe.Probe("first-injection");
        }
        else if (Verbose && count % 500 == 0)
        {
            Logger.LogInfo($"localizer injection: {count} keys written for {localeCode}");
        }
    }

    internal static void NotePatchFailure(string patch, Exception error)
    {
        if (PatchFailures.Add(patch))
            Logger.LogError($"localizer patch {patch} failed: {error.GetType().Name}: {error.Message}");
    }

    /// <summary>Look up a translation table by the game's TextAsset name.</summary>
    internal static IReadOnlyDictionary<string, string>? GetTable(string localeName)
    {
        // Dropdown choice wins over whatever game locale is active.
        if (ActiveLanguage is not null && LocaleCatalog.LooksLikeLocale(localeName))
        {
            var activeLocale = LocaleCatalog.LocaleFromFileStem(ActiveLanguage);
            if (activeLocale is not null
                && Tables.TryGetValue(LocaleCatalog.NormalizeLocale(activeLocale), out var active))
                return active;
        }

        var normalized = LocaleCatalog.NormalizeLocale(localeName);
        if (Tables.TryGetValue(normalized, out var table))
            return table;

        // Force-language mode: `be` (and any future project-only locale) has no
        // be_BY table in the game, so it replaces the selected locale's text.
        // The name gate keeps unrelated TextAssets (deep links, news payloads) out.
        if (ForcedLocale is not null
            && LocaleCatalog.LooksLikeLocale(localeName)
            && Tables.TryGetValue(ForcedLocale, out var forced))
            return forced;

        return null;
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

        var wanted = LocaleCatalog.ResolveFilter(languageFilter);
        ForcedLocale = wanted is null ? null : LocaleCatalog.NormalizeLocale(wanted);
        if (ForcedLocale is not null)
            Logger.LogInfo($"force-language mode: '{languageFilter}' is applied on top of the game locale");
        // Always load every shipped table: the dropdown switches languages live
        // and needs the other tables already in memory.
        var discovery = LocaleCatalog.Discover(dataDir, null);
        Logger.LogInfo(
            $"data directory: {dataDir}; filter={(wanted ?? "auto")}; files={discovery.Files.Count}");

        foreach (var ignored in discovery.Ignored)
            Logger.LogWarning($"ignoring {Path.GetFileName(ignored)}: file name is not a locale code");

        foreach (var skipped in discovery.BaseSkipped)
            Logger.LogInfo($"ignoring {Path.GetFileName(skipped)}: English base is never translated from a file");

        if (wanted is not null && discovery.Files.Count == 0)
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

    /// <summary>One entry per TextAsset name, keyed by original CSV + active table identity.</summary>
    private static readonly MergeCache Cache = new();

    /// <summary>Names already reported by the probe, so the log stays readable.</summary>
    private static readonly HashSet<string> ProbedNames = new(StringComparer.Ordinal);

    [HarmonyPostfix]
    private static void Postfix(TextAsset __instance, ref string __result)
    {
        try
        {
            if (__result is null || __result.Length < MinimumLocaleTableLength)
                return;

            var name = __instance.name;
            if (Plugin.Verbose && ProbedNames.Add(name ?? "<null>"))
                Plugin.Logger.LogInfo(
                    $"[probe] textasset name='{name}' length={__result.Length} locale={LocaleProbe.CurrentLocaleCode() ?? "null"}");
            if (string.IsNullOrEmpty(name))
                return;
            // English is never translated by a file on its own, but it is the
            // base we overlay project-only locales onto (be has no game locale).
            if (LocaleCatalog.IsBaseLocale(name) && Plugin.ActiveLanguage is null && Plugin.ForcedLocale is null)
                return;

            var table = Plugin.GetTable(name);
            if (table is null)
                return;

            lock (CacheLock)
            {
                if (Cache.TryGet(name, __result, table, out var cached))
                {
                    __result = cached.Merged;
                    Plugin.EnsureLocaleFonts(name, cached.Original + " " + cached.Merged, table);
                    if (Plugin.Verbose)
                        Plugin.Logger.LogDebug($"locale={name} cache hit keys={table.Count}");
                    return;
                }

                var original = __result;
                var merged = TranslationTable.Merge(original, table);
                Cache.Store(name, original, merged.Text, table);
                __result = merged.Text;
                Plugin.Logger.LogInfo(
                    $"locale={name} applied={merged.Applied}/{merged.Total} base_keys={merged.BaseKeys}");
                // Fonts usually finish loading after the plugin starts; retry both here.
                Plugin.TryCustomFont("first-merge");
                Plugin.EnsureLocaleFonts(name, original + " " + merged.Text, table);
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
}
