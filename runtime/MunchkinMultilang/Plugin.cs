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

    internal static ManualLogSource Log = null!;
    internal static string PluginDirectory = string.Empty;
    internal static IReadOnlyDictionary<string, string> Russian = new Dictionary<string, string>();

    public override void Load()
    {
        Log = base.Log;
        PluginDirectory = Path.GetDirectoryName(typeof(Plugin).Assembly.Location) ?? ".";
        Russian = TranslationTable.Load(Path.Combine(PluginDirectory, "languages", "ru.txt"));

        Harmony.CreateAndPatchAll(typeof(TextAssetPatch));
        Log.LogInfo($"Munchkin Multilang {PluginVersion} loaded; ru keys={Russian.Count}");
    }
}

internal static class TranslationTable
{
    public static IReadOnlyDictionary<string, string> Load(string path)
    {
        var result = new Dictionary<string, string>(StringComparer.Ordinal);
        if (!File.Exists(path))
        {
            Plugin.Log.LogWarning($"translation file not found: {path}");
            return result;
        }

        foreach (var raw in File.ReadLines(path))
        {
            var line = raw.TrimEnd('\r').TrimStart('\uFEFF');
            if (line.Length == 0 || line[0] == '#') continue;
            var split = line.IndexOf('=');
            if (split <= 0) continue;
            var key = line[..split];
            var value = line[(split + 1)..];
            if (value.Length > 0) result[key] = value;
        }
        return result;
    }

    public static string Merge(string original, IReadOnlyDictionary<string, string> translation, out int applied, out int total)
    {
        applied = 0;
        total = 0;
        var output = new System.Text.StringBuilder(original.Length + 1024);
        foreach (var raw in original.Split('\n'))
        {
            var line = raw.TrimEnd('\r');
            if (line.Length == 0 || line[0] == '#')
            {
                output.Append(raw).Append('\n');
                continue;
            }

            var split = line.IndexOf('=');
            if (split <= 0)
            {
                output.Append(raw).Append('\n');
                continue;
            }

            total++;
            var key = line[..split];
            var value = line[(split + 1)..];
            if (translation.TryGetValue(key, out var translated) && translated.Length > 0)
            {
                output.Append(key).Append('=').Append(translated).Append('\n');
                applied++;
            }
            else
            {
                output.Append(raw).Append('\n');
            }
        }
        return output.ToString();
    }
}

[HarmonyPatch(typeof(TextAsset), "text", MethodType.Getter)]
internal static class TextAssetPatch
{
    private static readonly HashSet<string> LocaleNames = new(StringComparer.Ordinal)
    {
        "ru_RU",
    };

    private static readonly Dictionary<string, (int Hash, string Merged)> Cache = new(StringComparer.Ordinal);

    [HarmonyPostfix]
    private static void Postfix(TextAsset __instance, ref string __result)
    {
        try
        {
            if (__result is null || __result.Length < 1000) return;
            var name = __instance.name;
            if (!LocaleNames.Contains(name)) return;

            var hash = __result.GetHashCode();
            if (Cache.TryGetValue(name, out var cached) && cached.Hash == hash)
            {
                __result = cached.Merged;
                return;
            }

            var merged = TranslationTable.Merge(__result, Plugin.Russian, out var applied, out var total);
            Cache[name] = (hash, merged);
            __result = merged;
            Plugin.Log.LogInfo($"locale={name} applied={applied}/{total}");
        }
        catch (Exception error)
        {
            Plugin.Log.LogError($"TextAsset hook: {error}");
        }
    }
}
