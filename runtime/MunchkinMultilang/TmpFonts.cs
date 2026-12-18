using System;
using System.IO;
using Il2CppInterop.Runtime.InteropTypes.Arrays;
using TMPro;
using UnityEngine;
using UnityEngine.TextCore;
using UnityEngine.TextCore.LowLevel;

namespace MunchkinMultilang;

/// <summary>
/// Runtime TMP font: builds a dynamic font asset straight from a shipped TTF
/// (the recipe proven in Neon: <c>FontEngine.LoadFontFace(byte[], size)</c> +
/// <c>TryAddGlyphToTexture</c>), rasterises the glyphs the loaded tables need
/// and puts the asset in front of the global fallback chain.
///
/// Extra fallback assets (small CJK UI subsets) are attached to the UI asset's
/// own fallback table only, so they never shadow the game's fonts elsewhere.
/// Only used when <c>Fonts.CustomFont</c> names a TTF under
/// <c>&lt;plugin&gt;/fonts/</c>. No game asset or font file is modified.
/// </summary>
internal static class TmpFonts
{
    private const int PointSize = 48;
    private const int Padding = 5;
    // 2048 fits only ~263 glyphs at 48 pt with SDF padding; the 22 tables need
    // 291 non-CJK glyphs (Polish/Turkish/Ukrainian letters were dropped after
    // the 263rd and rendered as tofu, e.g. "Українська"). 4096 holds them all.
    private const int AtlasSize = 4096;
    private const int ExtraAtlasSize = 512;
    private const int GlobalAtlasSize = 4096;

    private sealed class FontState
    {
        public TMP_FontAsset? Asset;
        public byte[]? Bytes;
        public string? Failure;
        public string? File;
        public int Preloaded;
    }

    private static readonly FontState Ui = new();
    private static readonly Dictionary<string, FontState> Extras = new(StringComparer.OrdinalIgnoreCase);
    private static readonly Dictionary<string, FontState> Globals = new(StringComparer.OrdinalIgnoreCase);
    private static readonly HashSet<string> AuditedLocales = new(StringComparer.OrdinalIgnoreCase);

    // Fixed fallback order for scripts that are not preferred by the active locale.
    private static readonly string[] GlobalCjkOrder =
    {
        "NotoSerifSC.cjk.ttf",
        "NotoSerifTC.cjk.ttf",
        "NotoSerifJP.cjk.ttf",
        "NotoSerifKR.cjk.ttf",
    };

    private static string? _preferredGlobalFile;

    internal static bool Active => Ui.Asset is not null;

    /// <summary>Dynamic asset for UI text that must use our own font consistently.</summary>
    internal static TMP_FontAsset? UiFont => Ui.Asset;

    /// <summary>Build once, add missing glyphs for <paramref name="text"/>, attach to the chain.</summary>
    internal static void Ensure(string fontFile, string text)
    {
        var state = Ui;
        if (!string.Equals(state.File, fontFile, StringComparison.OrdinalIgnoreCase))
        {
            state.File = fontFile;
            state.Asset = null;
            state.Failure = null;
            state.Bytes = null;
            state.Preloaded = 0;
        }

        if (state.Asset is null && state.Failure is null)
            Build(state, fontFile, AtlasSize);
        if (state.Asset is null)
            return;

        try
        {
            var added = AddChars(state, state.Asset, text);
            if (added > 0)
                state.Preloaded += added;
            ArrangeGlobal(_preferredGlobalFile);
            if (added > 0 || state.Preloaded > 0)
            {
                Plugin.Logger.LogInfo(
                    $"[font] tmp asset ready: glyphs={state.Preloaded} (last batch +{added}) chain={DescribeChain()}");
            }
        }
        catch (Exception error)
        {
            Warn($"ensure failed: {error.GetType().Name}: {error.Message}");
        }
    }

    /// <summary>
    /// Build a tiny extra dynamic asset (e.g. a CJK UI subset) and attach it to
    /// <paramref name="owner"/>'s local fallback table. Only glyphs for
    /// <paramref name="text"/> are added; missing characters fall through.
    /// </summary>
    internal static TMP_FontAsset? EnsureFallback(TMP_FontAsset owner, string fontFile, string text)
    {
        if (!Extras.TryGetValue(fontFile, out var state))
        {
            state = new FontState { File = fontFile };
            Extras[fontFile] = state;
        }

        if (state.Asset is null && state.Failure is null)
            Build(state, fontFile, ExtraAtlasSize);
        if (state.Asset is null)
            return null;

        try
        {
            var added = AddChars(state, state.Asset, text);
            if (added > 0)
                state.Preloaded += added;

            var table = owner.fallbackFontAssetTable;
            if (table is null)
            {
                table = new Il2CppSystem.Collections.Generic.List<TMP_FontAsset>();
                owner.fallbackFontAssetTable = table;
            }
            var present = false;
            for (var i = 0; i < table.Count; i++)
            {
                var item = table[i];
                if (item is not null && (ReferenceEquals(item, state.Asset) || item.Equals(state.Asset)))
                {
                    present = true;
                    break;
                }
            }
            if (!present)
                table.Add(state.Asset);

            if (added > 0 || state.Preloaded > 0)
            {
                Plugin.Logger.LogInfo(
                    $"[font] fallback ready: '{state.Asset.name}' glyphs={state.Preloaded} (last batch +{added}) file={Path.GetFileName(fontFile)}");
            }
            return state.Asset;
        }
        catch (Exception error)
        {
            Warn($"fallback {Path.GetFileName(fontFile)} failed: {error.GetType().Name}: {error.Message}");
            return null;
        }
    }

    /// <summary>
    /// Build a full per-script CJK asset (all glyphs of the loaded locale) and
    /// put it into the global TMP fallback chain, so game text that the stock
    /// fonts cannot draw no longer renders as tofu.
    /// </summary>
    internal static TMP_FontAsset? EnsureGlobal(string fontFile, string text)
    {
        if (!Globals.TryGetValue(fontFile, out var state))
        {
            state = new FontState { File = fontFile };
            Globals[fontFile] = state;
        }

        if (state.Asset is null && state.Failure is null)
            Build(state, fontFile, GlobalAtlasSize);
        if (state.Asset is null)
            return null;

        try
        {
            var added = AddChars(state, state.Asset, text);
            if (added > 0)
                state.Preloaded += added;
            var preferred = Path.GetFileName(fontFile);
            _preferredGlobalFile = preferred;
            ArrangeGlobal(preferred);
            if (added > 0 || state.Preloaded > 0)
            {
                Plugin.Logger.LogInfo(
                    $"[font] global asset ready: '{state.Asset.name}' glyphs={state.Preloaded} "
                    + $"(last batch +{added}) file={preferred}");
            }
            return state.Asset;
        }
        catch (Exception error)
        {
            Warn($"global {Path.GetFileName(fontFile)} failed: {error.GetType().Name}: {error.Message}");
            return null;
        }
    }

    /// <summary>
    /// Rebuild the head of TMP_Settings.fallbackFontAssets as:
    /// our UI font, our built CJK assets (active script first), then the game's
    /// original chain (Liberation fallback, stock Noto, ...).
    /// </summary>
    internal static void ArrangeGlobal(string? preferredFile)
    {
        if (preferredFile is not null)
            _preferredGlobalFile = preferredFile;

        try
        {
            var list = TMP_Settings.fallbackFontAssets;
            if (list is null)
                return;

            var managed = new List<TMP_FontAsset>();
            if (Ui.Asset is not null)
                managed.Add(Ui.Asset);

            var files = new List<string>();
            if (_preferredGlobalFile is not null
                && Globals.TryGetValue(_preferredGlobalFile, out var preferred)
                && preferred.Asset is not null)
            {
                files.Add(_preferredGlobalFile);
            }
            foreach (var name in GlobalCjkOrder)
            {
                if (ContainsFile(files, name))
                    continue;
                if (Globals.TryGetValue(name, out var state) && state.Asset is not null)
                    files.Add(name);
            }
            foreach (var pair in Globals)
            {
                if (pair.Value.Asset is null || ContainsFile(files, pair.Key))
                    continue;
                files.Add(pair.Key);
            }
            foreach (var name in files)
                managed.Add(Globals[name].Asset!);

            for (var i = list.Count - 1; i >= 0; i--)
            {
                var item = list[i];
                if (item is null)
                    continue;
                if (managed.Exists(asset => ReferenceEquals(asset, item) || asset.Equals(item)))
                    list.RemoveAt(i);
            }

            for (var i = 0; i < managed.Count; i++)
                list.Insert(i, managed[i]);
        }
        catch (Exception error)
        {
            Warn($"arrange global chain failed: {error.GetType().Name}: {error.Message}");
        }
    }

    private static bool ContainsFile(List<string> files, string name)
    {
        foreach (var file in files)
        {
            if (string.Equals(file, name, StringComparison.OrdinalIgnoreCase))
                return true;
        }
        return false;
    }

    /// <summary>
    /// Check that every non-control character of a translation table is covered
    /// by our shipped assets (UI font + global CJK assets). Logs one line per
    /// locale; a missing glyph is a warning with the offending characters.
    /// </summary>
    internal static void Audit(string locale, string text)
    {
        if (string.IsNullOrEmpty(locale) || !AuditedLocales.Add(locale))
            return;

        try
        {
            var seen = new HashSet<uint>();
            var chars = 0;
            var missing = 0;
            var sample = new System.Text.StringBuilder();
            foreach (var ch in text)
            {
                if (char.IsControl(ch) || char.IsWhiteSpace(ch) || char.IsSurrogate(ch))
                    continue;
                var unicode = (uint)ch;
                if (!seen.Add(unicode))
                    continue;
                chars++;
                if (Covered(unicode))
                    continue;
                missing++;
                if (sample.Length < 32)
                {
                    if (sample.Length > 0)
                        sample.Append(' ');
                    sample.Append(ch).Append("(U+").Append(unicode.ToString("X4")).Append(')');
                }
            }

            var line = $"[font-audit] locale={locale} chars={chars} missing={missing}";
            if (missing > 0)
                Plugin.Logger.LogWarning($"{line} sample={sample}");
            else
                Plugin.Logger.LogInfo(line);
        }
        catch (Exception error)
        {
            Warn($"audit {locale} failed: {error.GetType().Name}: {error.Message}");
        }
    }

    private static bool Covered(uint unicode)
    {
        if (LookupHas(Ui.Asset, unicode))
            return true;
        foreach (var pair in Globals)
        {
            if (LookupHas(pair.Value.Asset, unicode))
                return true;
        }
        foreach (var pair in Extras)
        {
            if (LookupHas(pair.Value.Asset, unicode))
                return true;
        }
        return false;
    }

    private static bool LookupHas(TMP_FontAsset? asset, uint unicode)
    {
        if (asset is null)
            return false;
        try
        {
            var lookup = asset.characterLookupTable;
            return lookup is not null && lookup.ContainsKey(unicode);
        }
        catch
        {
            return false;
        }
    }

    private static void Build(FontState state, string fontFile, int atlasSize)
    {
        try
        {
            if (!File.Exists(fontFile))
            {
                state.Failure = "file not found";
                Warn($"tmp font file not found: {fontFile}");
                return;
            }

            state.Bytes = File.ReadAllBytes(fontFile);
            FontEngine.InitializeFontEngine();
            var load = FontEngine.LoadFontFace(new Il2CppStructArray<byte>(state.Bytes), PointSize);
            if (load != FontEngineError.Success)
            {
                state.Failure = $"LoadFontFace={load}";
                Warn($"LoadFontFace failed: {load}");
                return;
            }

            var face = FontEngine.GetFaceInfo();
            var asset = ScriptableObject.CreateInstance<TMP_FontAsset>();
            asset.name = "MM " + Path.GetFileNameWithoutExtension(fontFile);
            asset.m_Version = "1.1.0";
            asset.m_FaceInfo = face;
            asset.m_AtlasPopulationMode = AtlasPopulationMode.Dynamic;
            asset.m_AtlasWidth = atlasSize;
            asset.m_AtlasHeight = atlasSize;
            asset.m_AtlasPadding = Padding;
            asset.m_AtlasRenderMode = GlyphRenderMode.SDFAA;

            var texture = new Texture2D(atlasSize, atlasSize, TextureFormat.Alpha8, false);
            texture.name = asset.name + " Atlas";
            texture.SetPixels32(new Il2CppStructArray<Color32>(new Color32[atlasSize * atlasSize]));
            texture.Apply(false, false);

            asset.m_AtlasTexture = texture;
            asset.atlasTextures = new Il2CppReferenceArray<Texture2D>(new[] { texture });
            asset.m_AtlasTextureIndex = 0;
            asset.atlasPopulationMode = AtlasPopulationMode.Dynamic;
            asset.isMultiAtlasTexturesEnabled = false;

            var free = new Il2CppSystem.Collections.Generic.List<GlyphRect>();
            free.Add(new GlyphRect(0, 0, atlasSize - 1, atlasSize - 1));
            asset.m_FreeGlyphRects = free;
            asset.m_UsedGlyphRects = new Il2CppSystem.Collections.Generic.List<GlyphRect>();
            asset.material = MakeMaterial(texture, atlasSize);
            asset.ReadFontAssetDefinition();

            state.Asset = asset;
            Plugin.Logger.LogInfo(
                $"[font] built dynamic TMP asset '{asset.name}' point={face.pointSize} "
                + $"atlas={atlasSize} padding={Padding} file={Path.GetFileName(fontFile)}");
        }
        catch (Exception error)
        {
            state.Failure = $"{error.GetType().Name}: {error.Message}";
            Warn($"build failed: {error.GetType().Name}: {error.Message}");
        }
    }

    private static Material MakeMaterial(Texture2D atlas, int atlasSize)
    {
        Material? template = null;
        try
        {
            template = TMP_Settings.defaultFontAsset?.material;
        }
        catch
        {
            // default font may be unavailable; fall through to the TMP shader
        }

        Material material;
        if (template is not null)
        {
            material = new Material(template);
        }
        else
        {
            var shader = Shader.Find("TextMeshPro/Mobile/Distance Field")
                ?? Shader.Find("TextMeshPro/Distance Field")
                ?? Shader.Find("UI/Default");
            material = new Material(shader);
        }

        material.name = "MM Dynamic Atlas Material";
        material.SetTexture("_MainTex", atlas);
        material.SetFloat("_TextureWidth", atlasSize);
        material.SetFloat("_TextureHeight", atlasSize);
        material.SetFloat("_GradientScale", Padding + 1f);
        return material;
    }

    private static int AddChars(FontState state, TMP_FontAsset asset, string text)
    {
        if (state.Bytes is null || string.IsNullOrEmpty(text))
            return 0;

        if (FontEngine.LoadFontFace(new Il2CppStructArray<byte>(state.Bytes), PointSize) != FontEngineError.Success)
        {
            Warn("face reload failed");
            return 0;
        }

        var glyphs = asset.glyphTable;
        var chars = asset.characterTable;
        var glyphLookup = asset.glyphLookupTable;
        var charLookup = asset.characterLookupTable;
        if (glyphs is null || chars is null || glyphLookup is null || charLookup is null)
        {
            asset.ReadFontAssetDefinition();
            glyphs = asset.glyphTable;
            chars = asset.characterTable;
            glyphLookup = asset.glyphLookupTable;
            charLookup = asset.characterLookupTable;
        }
        if (glyphs is null || chars is null || glyphLookup is null || charLookup is null)
            return 0;

        var free = asset.m_FreeGlyphRects;
        var used = asset.m_UsedGlyphRects;
        var texture = asset.atlasTextures[0];
        var renderMode = asset.m_AtlasRenderMode;
        var added = 0;
        var missing = 0;
        var seen = new HashSet<uint>();

        foreach (var ch in text)
        {
            if (ch == 10 || ch == 13 || ch == 9 || ch == 32 || char.IsControl(ch))
                continue;
            if (char.IsSurrogate(ch))
                continue;

            // Deduplicate in managed code before touching the IL2CPP dictionary:
            // `text` is all tables concatenated (~6.7M chars), while only a few
            // thousand are unique. Calling charLookup.ContainsKey for every raw
            // char caused millions of interop calls and intermittent 0xC0000005
            // crashes in coreclr during preload (BUG-0014).
            var unicode = (uint)ch;
            if (!seen.Add(unicode) || charLookup.ContainsKey(unicode))
                continue;

            if (!FontEngine.TryGetGlyphIndex(unicode, out var glyphIndex) || glyphIndex == 0)
            {
                if (unicode == 0xA0)
                    FontEngine.TryGetGlyphIndex(0x20, out glyphIndex);
                else if (unicode == 0xAD || unicode == 0x2011)
                    FontEngine.TryGetGlyphIndex(0x2D, out glyphIndex);
                if (glyphIndex == 0)
                {
                    missing++;
                    continue;
                }
            }

            if (!glyphLookup.TryGetValue(glyphIndex, out var glyph) || glyph is null)
            {
                var ok = FontEngine.TryAddGlyphToTexture(
                    glyphIndex,
                    Padding,
                    GlyphPackingMode.BestShortSideFit,
                    free,
                    used,
                    renderMode,
                    texture,
                    out glyph);
                if (!ok || glyph is null)
                {
                    missing++;
                    continue;
                }
                glyph.atlasIndex = 0;
                glyphs.Add(glyph);
                glyphLookup.Add(glyphIndex, glyph);
            }

            var character = new TMP_Character(unicode, asset, glyph);
            chars.Add(character);
            charLookup.Add(unicode, character);
            added++;
        }
        texture.Apply(false, false);
        if (missing > 0 && Plugin.Verbose)
            Plugin.Logger.LogInfo($"[font] glyphs missing in TTF: {missing}");
        return added;
    }

    private static void Attach(TMP_FontAsset asset)
    {
        var list = TMP_Settings.fallbackFontAssets;
        if (list is null)
            return;
        for (var i = list.Count - 1; i >= 0; i--)
        {
            if (ReferenceEquals(list[i], asset) || (list[i] is not null && list[i].Equals(asset)))
                list.RemoveAt(i);
        }
        list.Insert(0, asset);
    }

    private static string DescribeChain()
    {
        try
        {
            var list = TMP_Settings.fallbackFontAssets;
            if (list is null)
                return "none";
            var names = new System.Collections.Generic.List<string>();
            for (var i = 0; i < list.Count && i < 6; i++)
                names.Add(list[i]?.name ?? "<null>");
            return string.Join(", ", names);
        }
        catch
        {
            return "?";
        }
    }

    private static void Warn(string message)
    {
        Plugin.Logger.LogWarning($"[font] tmp font: {message}");
    }
}
