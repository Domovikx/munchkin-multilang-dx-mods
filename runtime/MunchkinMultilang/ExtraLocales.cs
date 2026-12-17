using System;
using System.Collections.Generic;
using System.Reflection;
using Il2CppInterop.Runtime.InteropTypes.Arrays;
using boardgames.localization;
using boardgames.menus.behaviours;
using boardgames.menus.commands;
using boardgames.utils;
using dwd.core.commands;
using HarmonyLib;
using localization;
using TMPro;
using UnityEngine;
using UnityEngine.UI;
using zen.src.ui.misc;

namespace MunchkinMultilang;

/// <summary>
/// Adds our project languages to the game's own language dropdown. The stock
/// dropdown only offers en/fr/de/es/tr; the rest of the tables are ours.
/// Every option shows its round flag in the checkbox slot; the selected option
/// gets a gold ring + check badge, and the caption repeats the current flag.
/// The extra options are appended after the stock ones; selecting one calls
/// <see cref="RunChangeLocale"/> for the game's locale refresh and tells the
/// plugin which table to inject.
/// </summary>
internal static class ExtraLocales
{
    private sealed record ExtraLanguage(string Code, string Label, TextLocalization.Locale? Locale);

    // Order follows LANGUAGE_REGISTRY (Steam demand, November 2026): the
    // stock dropdown already has en/fr/de/es/tr, so only extras are listed.
    private static readonly ExtraLanguage[] Languages =
    {
        new("zh-CN", "简体中文", TextLocalization.Locale.zh_CN),
        new("ru", "Русский", TextLocalization.Locale.ru_RU),
        new("pt-BR", "Português (Brasil)", TextLocalization.Locale.pt_BR),
        new("ja", "日本語", TextLocalization.Locale.ja_JP),
        new("pl", "Polski", TextLocalization.Locale.pl_PL),
        new("ko", "한국어", TextLocalization.Locale.ko_KR),
        new("zh-TW", "繁體中文", TextLocalization.Locale.zh_TW),
        new("uk", "Українська", TextLocalization.Locale.uk_UA),
        new("it", "Italiano", TextLocalization.Locale.it_IT),
        new("cs", "Čeština", TextLocalization.Locale.cs_CZ),
        new("pt", "Português", TextLocalization.Locale.pt_PT),
        new("sv", "Svenska", TextLocalization.Locale.sv_SE),
        new("nl", "Nederlands", TextLocalization.Locale.nl_NL),
        new("da", "Dansk", TextLocalization.Locale.da_DK),
        new("fi", "Suomi", TextLocalization.Locale.fi_FI),
        // Catalan has no TextLocalization.Locale enum value; like Belarusian
        // it uses the English base locale and our table overrides every key.
        new("ca", "Català", null),
        new("he", "עברית", TextLocalization.Locale.he_IL),
        new("be", "Беларуская", null),
    };

    // Stock options in the game's order; flags match assets/flags/*.svg.
    private static readonly string[] StockFlagOrder = { "en", "fr", "de", "es", "tr" };

    // Small OFL Noto Serif subsets under <plugin>/fonts cover the CJK labels
    // that Alegreya cannot draw. Each subset holds only its own label glyphs.
    private static readonly Dictionary<string, string> CjkFontFiles = new(StringComparer.OrdinalIgnoreCase)
    {
        ["ja"] = "NotoSerifJP.ui.ttf",
        ["zh-CN"] = "NotoSerifSC.ui.ttf",
        ["zh-TW"] = "NotoSerifTC.ui.ttf",
        ["ko"] = "NotoSerifKR.ui.ttf",
        ["he"] = "NotoSerifHebrew.ttf",
    };

    // List row geometry (canvas units) measured from the game's item template.
    private const float FlagCenterX = 32f;
    private const float ItemFlagSize = 34f;
    private const float ItemFrameSize = 38f;
    private const float ItemSelectedSize = 56f;

    // Caption geometry: caption field spans root y -87.5..-25.9, label starts at
    // root left + 35; the flag keeps clear of the hand-drawn frame border and
    // the label shifts right to leave a readable gap after the flag.
    private const float CaptionFlagSize = 24f;
    private const float CaptionFrameSize = 26.8f;
    private const float CaptionFlagX = 28f;
    private const float CaptionFlagY = 29.5f;
    private const float CaptionLabelShift = 16f;

    private static int _baseCount = -1;
    private static TMP_FontAsset? _fallbackOwner;

    private sealed record CachedSprite(Sprite? Sprite, Texture2D? Texture);
    private static readonly Dictionary<string, CachedSprite> SpriteCache = new();

    internal static void Install(Harmony harmony)
    {
        Patch(harmony, typeof(LocaleDropdown), "Start", nameof(DropdownStartPostfix), isPrefix: false);
        Patch(harmony, typeof(LocaleDropdown), "Event_SetLocale", nameof(EventSetLocalePrefix), isPrefix: true);

        // The game refreshes the scene/menu on locale change, but already-open
        // panels (Settings) keep their cached localizer text until restart.
        // Hook the end of RunChangeLocale's coroutine and re-run localizers.
        try
        {
            var nested = typeof(RunChangeLocale).GetNestedType(
                "_execute_d__2",
                BindingFlags.Public | BindingFlags.NonPublic);
            var moveNext = nested?.GetMethod(
                "MoveNext",
                BindingFlags.Public | BindingFlags.NonPublic | BindingFlags.Instance | BindingFlags.DeclaredOnly);
            if (moveNext is null)
            {
                Plugin.Logger.LogWarning("localizers: RunChangeLocale.MoveNext not found");
            }
            else
            {
                harmony.Patch(
                    moveNext,
                    postfix: new HarmonyMethod(typeof(ExtraLocales).GetMethod(
                        nameof(RunChangeLocaleMoveNextPostfix),
                        BindingFlags.NonPublic | BindingFlags.Static)));
                Plugin.Logger.LogInfo($"localizers: patched {nested?.Name}.MoveNext");
            }
        }
        catch (Exception error)
        {
            Plugin.Logger.LogWarning(
                $"localizers patch failed: {error.GetType().Name}: {error.Message}");
        }
    }

    private static void RunChangeLocaleMoveNextPostfix(bool __result)
    {
        if (__result)
            return;
        LocalizerRefresh.RefreshAll("run-change-locale");
    }

    private static void Patch(Harmony harmony, Type type, string methodName, string handlerName, bool isPrefix)
    {
        var target = type.GetMethod(
            methodName,
            BindingFlags.Public | BindingFlags.NonPublic | BindingFlags.Instance | BindingFlags.DeclaredOnly);
        if (target is null)
        {
            Plugin.Logger.LogError($"extra locales: {type.Name}.{methodName} not found");
            return;
        }

        var handler = typeof(ExtraLocales).GetMethod(handlerName, BindingFlags.NonPublic | BindingFlags.Static);
        try
        {
            if (isPrefix)
                harmony.Patch(target, prefix: new HarmonyMethod(handler));
            else
                harmony.Patch(target, postfix: new HarmonyMethod(handler));
            Plugin.Logger.LogInfo($"extra locales: patched {type.Name}.{methodName}");
        }
        catch (Exception error)
        {
            Plugin.Logger.LogError(
                $"extra locales {type.Name}.{methodName} patch failed: {error.GetType().Name}: {error.Message}");
        }
    }

    private static void DropdownStartPostfix(LocaleDropdown __instance)
    {
        if (!Plugin.AddExtraLocales)
            return;
        try
        {
            var dropdown = __instance.localeDropdown;
            if (dropdown is null)
                return;

            var options = dropdown.options;
            var alreadyExtended = _baseCount >= 0
                && options.Count == _baseCount + Languages.Length
                && options[options.Count - 1].text == Languages[^1].Label;
            if (!alreadyExtended)
            {
                _baseCount = options.Count;
                foreach (var language in Languages)
                    options.Add(new TMP_Dropdown.OptionData(language.Label, LoadSprite(language.Code)));
                Plugin.Logger.LogInfo(
                    $"extra locales: +{Languages.Length} options (base={_baseCount}, total={options.Count})");
            }
            var baseCount = _baseCount;

            // Stock languages share the same flag treatment as ours. The
            // stock Turkish option is labelled with the demonym "Türk"; show
            // the language name ("Türkçe") like every other option. Text-only
            // rewrite: selection index and option order stay untouched, and an
            // already-correct label is left alone on repeated Start postfixes.
            for (var i = 0; i < baseCount && i < options.Count; i++)
            {
                var code = StockFlagCode(options[i].text, i);
                if (code == "tr")
                {
                    var display = StockDisplayLabel(options[i].text, i);
                    if (!string.Equals(options[i].text, display, StringComparison.Ordinal))
                        options[i].text = display;
                }
                if (options[i].image is not null)
                    continue;
                if (code is not null)
                    options[i].image = LoadSprite(code);
            }

            var font = TmpFonts.UiFont;
            if (font is null)
            {
                Plugin.TryCustomFont("dropdown");
                font = TmpFonts.UiFont;
            }
            if (font is not null && !string.IsNullOrWhiteSpace(Plugin.CustomFont))
            {
                // Our UI atlas is built from the translation tables; include
                // the dropdown labels too so every script's label glyphs
                // (e.g. Ukrainian "ї", Turkish "ı/ş/ğ") are in the lookup.
                var labels = new System.Text.StringBuilder();
                foreach (var option in options)
                    labels.Append(option.text);
                foreach (var language in Languages)
                    labels.Append(language.Label);
                var fontFile = Path.Combine(
                    Plugin.PluginDirectory,
                    "fonts",
                    Plugin.CustomFont.Trim());
                TmpFonts.Ensure(fontFile, labels.ToString());
                font = TmpFonts.UiFont;
            }
            if (font is not null)
            {
                if (dropdown.itemText is not null)
                    dropdown.itemText.font = font;
                if (dropdown.captionText is not null)
                    dropdown.captionText.font = font;
                EnsureCjkFallbacks(font);
            }

            StyleDropdown(dropdown);

            var active = Plugin.ActiveLanguage ?? Plugin.ConfiguredLanguage;
            if (active is null && LocaleProbe.CurrentLocaleCode() is { } current)
                active = CodeForLocale(current);

            if (active is not null)
            {
                for (var i = 0; i < Languages.Length; i++)
                {
                    var language = Languages[i];
                    var matches = string.Equals(language.Code, active, StringComparison.OrdinalIgnoreCase)
                        || (language.Locale is { } locale
                            && string.Equals(locale.ToString(), active, StringComparison.OrdinalIgnoreCase));
                    if (!matches)
                        continue;
                    dropdown.SetValueWithoutNotify(baseCount + i);
                    break;
                }
            }
            dropdown.RefreshShownValue();
        }
        catch (Exception error)
        {
            Plugin.Logger.LogWarning(
                $"extra locales dropdown: {error.GetType().Name}: {error.Message}");
        }
    }

    private static bool EventSetLocalePrefix(LocaleDropdown __instance, int __0)
    {
        if (!Plugin.AddExtraLocales)
            return true;

        try
        {
            var dropdown = __instance.localeDropdown;
            if (dropdown is null)
                return true;

            // The game calls Event_SetLocale from its own Start before our
            // postfix has appended the extra options; leave that call alone.
            if (_baseCount < 0
                || dropdown.options.Count < _baseCount + Languages.Length
                || dropdown.options[dropdown.options.Count - 1].text != Languages[^1].Label)
            {
                return true;
            }
            var baseCount = _baseCount;

            if (__0 < baseCount || __0 >= baseCount + Languages.Length)
            {
                // Stock language: drop our overlay so it does not keep
                // overriding the newly chosen locale. ConfiguredLanguage
                // matters after a restart (e.g. Language=be), when
                // ActiveLanguage is still null but ForcedLocale is set.
                if (Plugin.ActiveLanguage is not null || Plugin.ConfiguredLanguage is not null)
                {
                    Plugin.ClearActiveLanguage();
                    Plugin.Logger.LogInfo("extra locales: stock locale selected; overlay cleared");
                    // Project-only overlay (be) runs on top of en_US, so the
                    // game's SavedLocale already equals en_US. Choosing stock
                    // English then looks like a no-op to the stock handler and
                    // the Belarusian overlay stays in the live dictionary.
                    // Force a real locale reload ourselves in that case.
                    var supported = DBGConstants.SupportedLocales;
                    if (supported is not null && __0 >= 0 && __0 < supported.Count)
                    {
                        var stockLocale = supported[__0];
                        var executor = CommandExecutor.Get();
                        if (executor is not null)
                        {
                            Plugin.Logger.LogInfo(
                                $"extra locales: forcing stock locale reload {stockLocale}");
                            executor.Execute(new RunChangeLocale(stockLocale));
                            return false;
                        }
                    }
                }
                return true;
            }

            var language = Languages[__0 - baseCount];
            Apply(language);
            return false;
        }
        catch (Exception error)
        {
            Plugin.Logger.LogWarning(
                $"extra locales select: {error.GetType().Name}: {error.Message}");
            return true;
        }
    }

    private static void Apply(ExtraLanguage language)
    {
        Plugin.SetActiveLanguage(language.Code);
        var locale = language.Locale ?? TextLocalization.Locale.en_US;
        Plugin.Logger.LogInfo(
            $"extra locales: selected {language.Code} ({language.Label}) -> {locale}");
        var executor = CommandExecutor.Get();
        if (executor is null)
        {
            Plugin.Logger.LogWarning("extra locales: CommandExecutor unavailable");
            return;
        }

        executor.Execute(new RunChangeLocale(locale));
    }

    // Pure label rewrite for the stock dropdown options: only the Turkish
    // option ("Türk" / any other "Türk…" spelling) becomes "Türkçe". Already
    // normalized labels and non-Turkish options are returned unchanged, so
    // repeated postfix runs are idempotent.
    private static string StockDisplayLabel(string? label, int index)
    {
        var text = (label ?? string.Empty).Trim();
        if (string.Equals(text, "Türk", StringComparison.OrdinalIgnoreCase)
            || (StockFlagCode(text, index) == "tr"
                && text.StartsWith("Türk", StringComparison.OrdinalIgnoreCase)
                && !text.StartsWith("Türkçe", StringComparison.Ordinal)))
            return "Türkçe";
        return label ?? string.Empty;
    }

    private static string? StockFlagCode(string? label, int index)
    {
        var text = (label ?? string.Empty).Trim();
        if (text.StartsWith("English", StringComparison.OrdinalIgnoreCase))
            return "en";
        if (text.StartsWith("Fran", StringComparison.OrdinalIgnoreCase))
            return "fr";
        if (text.StartsWith("Deutsch", StringComparison.OrdinalIgnoreCase))
            return "de";
        if (text.StartsWith("Espa", StringComparison.OrdinalIgnoreCase))
            return "es";
        if (text.StartsWith("T", StringComparison.OrdinalIgnoreCase) && text.Length <= 10)
            return "tr";
        return index >= 0 && index < StockFlagOrder.Length ? StockFlagOrder[index] : null;
    }

    private static void EnsureCjkFallbacks(TMP_FontAsset font)
    {
        if (_fallbackOwner is not null && (_fallbackOwner.Equals(font) || ReferenceEquals(_fallbackOwner, font)))
            return;

        foreach (var language in Languages)
        {
            if (!CjkFontFiles.TryGetValue(language.Code, out var fileName))
                continue;
            var path = Path.Combine(Plugin.PluginDirectory, "fonts", fileName);
            TmpFonts.EnsureFallback(font, path, language.Label);
        }
        _fallbackOwner = font;
    }

    /// <summary>
    /// Turn the stock radio circles into round flags and add a caption flag.
    /// The stock checkmark objects are hidden; the Toggle's "on" graphic becomes
    /// our gold ring + check badge so selection stays driven by the game.
    /// </summary>
    private static void StyleDropdown(TMP_Dropdown dropdown)
    {
        var template = dropdown.template;
        if (template is null)
            return;
        var toggle = template.GetComponentInChildren<Toggle>(true);
        if (toggle is null)
        {
            Plugin.Logger.LogWarning("flags: dropdown template has no Toggle");
            return;
        }

        if (dropdown.itemImage is null)
        {
            for (var i = 0; i < toggle.transform.childCount; i++)
            {
                var child = toggle.transform.GetChild(i);
                if (child.name == "Item Checkmark_Backer" || child.name == "Item Checkmark")
                    child.gameObject.SetActive(false);
            }

            var flagGo = new GameObject("Item Flag");
            var flagRect = flagGo.AddComponent<RectTransform>();
            flagRect.SetParent(toggle.transform, false);
            flagRect.anchorMin = new Vector2(0f, 0.5f);
            flagRect.anchorMax = new Vector2(0f, 0.5f);
            flagRect.pivot = new Vector2(0.5f, 0.5f);
            flagRect.anchoredPosition = new Vector2(FlagCenterX, 0f);
            flagRect.sizeDelta = new Vector2(ItemFlagSize, ItemFlagSize);

            var flag = flagGo.AddComponent<Image>();
            flag.preserveAspect = true;
            flag.raycastTarget = false;
            dropdown.itemImage = flag;

            var frameSprite = LoadSprite("frame");
            if (frameSprite is not null)
            {
                CreateImage(
                    toggle.transform,
                    "Item Flag Frame",
                    frameSprite,
                    new Vector2(FlagCenterX, 0f),
                    new Vector2(ItemFrameSize, ItemFrameSize),
                    new Vector2(0f, 0.5f));
            }

            var selectedSprite = LoadSprite("selected");
            if (selectedSprite is not null)
            {
                var selected = CreateImage(
                    toggle.transform,
                    "Item Selected",
                    selectedSprite,
                    new Vector2(FlagCenterX, 0f),
                    new Vector2(ItemSelectedSize, ItemSelectedSize),
                    new Vector2(0f, 0.5f));
                // Toggle fades its graphic to 1 only while isOn is true, so the
                // gold ring + check badge follows the real dropdown selection.
                toggle.graphic = selected;
            }

            Plugin.Logger.LogInfo(
                "[flags] list item styled: flag in checkbox slot; gold badge = selected");
        }

        if (dropdown.captionImage is null)
        {
            var captionGo = new GameObject("Caption Flag");
            var captionRect = captionGo.AddComponent<RectTransform>();
            captionRect.SetParent(dropdown.transform, false);
            captionRect.anchorMin = new Vector2(0f, 0f);
            captionRect.anchorMax = new Vector2(0f, 0f);
            captionRect.pivot = new Vector2(0.5f, 0.5f);
            captionRect.anchoredPosition = new Vector2(CaptionFlagX, CaptionFlagY);
            captionRect.sizeDelta = new Vector2(CaptionFlagSize, CaptionFlagSize);

            var captionFlag = captionGo.AddComponent<Image>();
            captionFlag.preserveAspect = true;
            captionFlag.raycastTarget = false;
            dropdown.captionImage = captionFlag;

            var frameSprite = LoadSprite("frame");
            if (frameSprite is not null)
                CreateImage(
                    captionGo.transform,
                    "Caption Flag Frame",
                    frameSprite,
                    Vector2.zero,
                    new Vector2(CaptionFrameSize, CaptionFrameSize),
                    new Vector2(0.5f, 0.5f));

            var label = dropdown.captionText?.rectTransform;
            if (label is not null)
            {
                var pos = label.anchoredPosition;
                label.anchoredPosition = new Vector2(pos.x + CaptionLabelShift, pos.y);
            }

            Plugin.Logger.LogInfo(
                $"[flags] caption flag added; caption label x={(label is null ? "n/a" : label.anchoredPosition.x.ToString())}");
        }
    }

    private static Image CreateImage(
        Transform parent,
        string name,
        Sprite sprite,
        Vector2 anchoredPosition,
        Vector2 size,
        Vector2? anchor = null)
    {
        var go = new GameObject(name);
        var rect = go.AddComponent<RectTransform>();
        rect.SetParent(parent, false);
        var a = anchor ?? new Vector2(0f, 0.5f);
        rect.anchorMin = a;
        rect.anchorMax = a;
        rect.pivot = new Vector2(0.5f, 0.5f);
        rect.anchoredPosition = anchoredPosition;
        rect.sizeDelta = size;

        var image = go.AddComponent<Image>();
        image.sprite = sprite;
        image.preserveAspect = true;
        image.raycastTarget = false;
        return image;
    }

    /// <summary>Load a 64×64 PNG under &lt;plugin&gt;/flags as a Sprite (cached).</summary>
    private static Sprite? LoadSprite(string name)
    {
        if (SpriteCache.TryGetValue(name, out var cached))
            return cached.Sprite;

        Sprite? sprite = null;
        Texture2D? texture = null;
        try
        {
            var path = Path.Combine(Plugin.PluginDirectory, "flags", name + ".png");
            if (File.Exists(path))
            {
                var bytes = File.ReadAllBytes(path);
                texture = new Texture2D(2, 2, TextureFormat.RGBA32, false);
                texture.hideFlags = HideFlags.HideAndDontSave;
                if (ImageConversion.LoadImage(texture, new Il2CppStructArray<byte>(bytes)))
                {
                    sprite = Sprite.Create(
                        texture,
                        new Rect(0, 0, texture.width, texture.height),
                        new Vector2(0.5f, 0.5f),
                        100f);
                    sprite.name = name.StartsWith("flag_", StringComparison.Ordinal) ? name : "flag_" + name;
                    sprite.hideFlags = HideFlags.HideAndDontSave;
                }
                else
                {
                    Plugin.Logger.LogWarning($"flags: {name}.png could not be decoded");
                }
            }
            else
            {
                Plugin.Logger.LogWarning($"flags: {name}.png not found");
            }
        }
        catch (Exception error)
        {
            Plugin.Logger.LogWarning($"flags: {name}.png failed: {error.GetType().Name}: {error.Message}");
        }

        // Keep the Texture2D rooted next to its Sprite: dropping the managed
        // wrapper lets GC/Resources.UnloadUnusedAssets free it and the Image
        // then renders a white square (verified in the live build).
        SpriteCache[name] = new CachedSprite(sprite, texture);
        return sprite;
    }

    private static string? CodeForLocale(string localeCode)
    {
        foreach (var language in Languages)
        {
            if (language.Locale is { } locale
                && string.Equals(locale.ToString(), localeCode, StringComparison.OrdinalIgnoreCase))
                return language.Code;
        }

        return null;
    }
}

/// <summary>
/// Re-runs the game's text localizers after a live locale switch. TMPLocalizer
/// and PreLocalizationTMPLocalizer cache their text in OnEnable and never hear
/// about RunChangeLocale, so an open Settings panel stayed in the old language
/// until restart.
/// </summary>
internal static class LocalizerRefresh
{
    internal static void RefreshAll(string trigger)
    {
        var texts = 0;
        var pre = 0;
        var dropdowns = 0;
        var platforms = 0;
        var versions = 0;
        try
        {
            var localizers = Resources.FindObjectsOfTypeAll<TMPLocalizer>();
            for (var i = 0; i < localizers.Length; i++)
            {
                var loc = localizers[i];
                if (loc is null)
                    continue;
                try
                {
                    loc.localizeText();
                    texts++;
                }
                catch
                {
                    // a destroyed/prefab object must not stop the rest
                }
            }

            var preLocalizers = Resources.FindObjectsOfTypeAll<PreLocalizationTMPLocalizer>();
            for (var i = 0; i < preLocalizers.Length; i++)
            {
                var loc = preLocalizers[i];
                if (loc is null)
                    continue;
                try
                {
                    loc.OnEnable();
                    pre++;
                }
                catch
                {
                }
            }

            var dropdownLocalizers = Resources.FindObjectsOfTypeAll<TMPDropdownLocalizer>();
            for (var i = 0; i < dropdownLocalizers.Length; i++)
            {
                var loc = dropdownLocalizers[i];
                if (loc is null)
                    continue;
                try
                {
                    // Never let the generic dropdown localizer rebuild our
                    // language dropdown (it owns its options and flags).
                    if (loc.GetComponent<LocaleDropdown>() is not null)
                        continue;
                    loc.OnEnable();
                    dropdowns++;
                }
                catch
                {
                }
            }

            var platformLocalizers = Resources.FindObjectsOfTypeAll<localization.TMPPlatformLocalizer>();
            for (var i = 0; i < platformLocalizers.Length; i++)
            {
                var loc = platformLocalizers[i];
                if (loc is null)
                    continue;
                try
                {
                    loc.OnEnable();
                    platforms++;
                }
                catch
                {
                }
            }

            // VersionNumberText formats "prefix + version" once in Start(), so
            // the menu footer stayed in the startup language after a live switch.
            var versionTexts = Resources.FindObjectsOfTypeAll<VersionNumberText>();
            for (var i = 0; i < versionTexts.Length; i++)
            {
                var loc = versionTexts[i];
                if (loc is null)
                    continue;
                try
                {
                    loc.Start();
                    versions++;
                }
                catch
                {
                }
            }

            var serverVersions = Resources.FindObjectsOfTypeAll<ServerVersionNumberText>();
            for (var i = 0; i < serverVersions.Length; i++)
            {
                var loc = serverVersions[i];
                if (loc is null)
                    continue;
                try
                {
                    var current = loc.textField?.text ?? string.Empty;
                    var match = System.Text.RegularExpressions.Regex.Match(
                        current,
                        @"(\d+(?:\.\d+)+)\s*$");
                    if (!match.Success)
                        continue;
                    loc._Start_b__4_0(match.Groups[1].Value);
                    versions++;
                }
                catch
                {
                }
            }
        }
        catch (Exception error)
        {
            Plugin.Logger.LogWarning(
                $"localizers refresh failed: {error.GetType().Name}: {error.Message}");
        }

        Plugin.Logger.LogInfo(
            $"localizers refreshed: text={texts} pre={pre} dropdowns={dropdowns} "
            + $"platform={platforms} versions={versions} ({trigger})");
    }
}
