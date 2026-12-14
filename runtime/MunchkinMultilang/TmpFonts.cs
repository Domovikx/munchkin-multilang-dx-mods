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
/// Only used when <c>Fonts.CustomFont</c> names a TTF under
/// <c>&lt;plugin&gt;/fonts/</c>. No game asset or font file is modified.
/// </summary>
internal static class TmpFonts
{
    private const int PointSize = 48;
    private const int Padding = 5;
    private const int AtlasSize = 2048;

    private static TMP_FontAsset? _asset;
    private static byte[]? _bytes;
    private static string? _failure;
    private static string? _file;
    private static int _preloaded;

    internal static bool Active => _asset is not null;

    /// <summary>Build once, add missing glyphs for <paramref name="text"/>, attach to the chain.</summary>
    internal static void Ensure(string fontFile, string text)
    {
        if (!string.Equals(_file, fontFile, StringComparison.OrdinalIgnoreCase))
        {
            _file = fontFile;
            _asset = null;
            _failure = null;
            _bytes = null;
            _preloaded = 0;
        }

        if (_asset is null && _failure is null)
            Build(fontFile);
        if (_asset is null)
            return;

        try
        {
            var added = AddChars(_asset, text);
            if (added > 0)
                _preloaded += added;
            Attach(_asset);
            if (added > 0 || _preloaded > 0)
            {
                Plugin.Logger.LogInfo(
                    $"[font] tmp asset ready: glyphs={_preloaded} (last batch +{added}) chain={DescribeChain()}");
            }
        }
        catch (Exception error)
        {
            Warn($"ensure failed: {error.GetType().Name}: {error.Message}");
        }
    }

    private static void Build(string fontFile)
    {
        try
        {
            if (!File.Exists(fontFile))
            {
                _failure = "file not found";
                Warn($"tmp font file not found: {fontFile}");
                return;
            }

            _bytes = File.ReadAllBytes(fontFile);
            FontEngine.InitializeFontEngine();
            var load = FontEngine.LoadFontFace(new Il2CppStructArray<byte>(_bytes), PointSize);
            if (load != FontEngineError.Success)
            {
                _failure = $"LoadFontFace={load}";
                Warn($"LoadFontFace failed: {load}");
                return;
            }

            var face = FontEngine.GetFaceInfo();
            var asset = ScriptableObject.CreateInstance<TMP_FontAsset>();
            asset.name = "MM " + Path.GetFileNameWithoutExtension(fontFile);
            asset.m_Version = "1.1.0";
            asset.m_FaceInfo = face;
            asset.m_AtlasPopulationMode = AtlasPopulationMode.Dynamic;
            asset.m_AtlasWidth = AtlasSize;
            asset.m_AtlasHeight = AtlasSize;
            asset.m_AtlasPadding = Padding;
            asset.m_AtlasRenderMode = GlyphRenderMode.SDFAA;

            var texture = new Texture2D(AtlasSize, AtlasSize, TextureFormat.Alpha8, false);
            texture.name = asset.name + " Atlas";
            texture.SetPixels32(new Il2CppStructArray<Color32>(new Color32[AtlasSize * AtlasSize]));
            texture.Apply(false, false);

            asset.m_AtlasTexture = texture;
            asset.atlasTextures = new Il2CppReferenceArray<Texture2D>(new[] { texture });
            asset.m_AtlasTextureIndex = 0;
            asset.atlasPopulationMode = AtlasPopulationMode.Dynamic;
            asset.isMultiAtlasTexturesEnabled = false;

            var free = new Il2CppSystem.Collections.Generic.List<GlyphRect>();
            free.Add(new GlyphRect(0, 0, AtlasSize - 1, AtlasSize - 1));
            asset.m_FreeGlyphRects = free;
            asset.m_UsedGlyphRects = new Il2CppSystem.Collections.Generic.List<GlyphRect>();
            asset.material = MakeMaterial(texture);
            asset.ReadFontAssetDefinition();

            _asset = asset;
            Plugin.Logger.LogInfo(
                $"[font] built dynamic TMP asset '{asset.name}' point={face.pointSize} "
                + $"atlas={AtlasSize} padding={Padding} file={Path.GetFileName(fontFile)}");
        }
        catch (Exception error)
        {
            _failure = $"{error.GetType().Name}: {error.Message}";
            Warn($"build failed: {error.GetType().Name}: {error.Message}");
        }
    }

    private static Material MakeMaterial(Texture2D atlas)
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
        material.SetFloat("_TextureWidth", AtlasSize);
        material.SetFloat("_TextureHeight", AtlasSize);
        material.SetFloat("_GradientScale", Padding + 1f);
        return material;
    }

    private static int AddChars(TMP_FontAsset asset, string text)
    {
        if (_bytes is null || string.IsNullOrEmpty(text))
            return 0;

        // FontEngine keeps ONE global face: reload ours before rasterising.
        if (FontEngine.LoadFontFace(new Il2CppStructArray<byte>(_bytes), PointSize) != FontEngineError.Success)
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

        foreach (var ch in text)
        {
            if (ch == '\n' || ch == '\r' || ch == '\t' || ch == ' ')
                continue;

            var unicode = (uint)ch;
            if (charLookup.ContainsKey(unicode))
                continue;

            var glyphIndex = FontEngine.GetGlyphIndex(unicode);
            if (glyphIndex == 0)
            {
                if (unicode == 0xA0)
                    glyphIndex = FontEngine.GetGlyphIndex(0x20);
                else if (unicode == 0xAD || unicode == 0x2011)
                    glyphIndex = FontEngine.GetGlyphIndex(0x2D);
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
