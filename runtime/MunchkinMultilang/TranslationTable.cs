using System;
using System.Collections.Generic;
using System.Text;

namespace MunchkinMultilang;

/// <summary>
/// Pure parser and merge for Unity Localization <c>key=value</c> tables.
/// No Unity or BepInEx dependency: <c>runtime/MunchkinMultilang.SelfTest</c> compiles this file
/// directly and checks the behaviour without the game.
/// </summary>
internal static class TranslationTable
{
    /// <summary>
    /// Parse a translation table. Values keep everything after the first <c>=</c>; blank values,
    /// comments, malformed lines and duplicate keys are counted and skipped. Duplicate handling is
    /// first-wins so a broken line cannot blank an earlier one.
    /// </summary>
    public static ParseResult Parse(string text)
    {
        var result = new ParseResult();
        if (string.IsNullOrEmpty(text))
            return result;

        if (text[0] == '\uFEFF')
            text = text[1..];

        foreach (var raw in text.Split('\n'))
        {
            var line = raw.EndsWith('\r') ? raw[..^1] : raw;
            if (line.Length == 0 || line[0] == '#' || string.IsNullOrWhiteSpace(line))
                continue;

            var split = line.IndexOf('=');
            if (split <= 0)
            {
                result.InvalidLines++;
                continue;
            }

            var key = line[..split].Trim();
            if (key.Length == 0)
            {
                result.InvalidLines++;
                continue;
            }

            var value = line[(split + 1)..];
            if (string.IsNullOrWhiteSpace(value))
            {
                // An empty translation must never blank the English fallback.
                result.EmptyValues++;
                continue;
            }

            if (result.Contains(key))
            {
                result.DuplicateKeys++;
                continue;
            }

            result.Add(key, value);
        }

        return result;
    }

    /// <summary>
    /// Merge translations into an original game table.
    /// Keys and comments keep their order; a translated base line is replaced in place, and every
    /// translation key the base table does not contain is appended. This matters in practice: the
    /// shipped <c>ru_RU</c> table holds only the officially translated lines (~330), so the rest of
    /// the text exists only in our table. Blank translations and blank base values never blank a
    /// line: the original is kept. <see cref="MergeResult.Total"/> counts non-blank translation
    /// entries, so <c>applied/total</c> reads as "how much of our table reached the game".
    /// </summary>
    public static MergeResult Merge(string original, IReadOnlyDictionary<string, string> translation)
    {
        if (string.IsNullOrEmpty(original) || translation.Count == 0)
            return new MergeResult(original ?? string.Empty, 0, 0, 0);

        var hasBom = original[0] == '\uFEFF';
        var body = hasBom ? original[1..] : original;
        var lines = body.Split('\n');

        var output = new StringBuilder(original.Length + 256);
        if (hasBom)
            output.Append('\uFEFF');

        var appliedKeys = new HashSet<string>(StringComparer.Ordinal);
        var applied = 0;
        var seen = new HashSet<string>(StringComparer.Ordinal);

        for (var i = 0; i < lines.Length; i++)
        {
            var raw = lines[i];
            var isLast = i == lines.Length - 1;

            // Keep each line's own terminator, so LF, CRLF and even mixed files are byte-stable.
            string line;
            string terminator;
            if (raw.EndsWith('\r'))
            {
                line = raw[..^1];
                terminator = "\r\n";
            }
            else
            {
                line = raw;
                terminator = isLast ? string.Empty : "\n";
            }

            if (line.Length == 0 || line[0] == '#' || string.IsNullOrWhiteSpace(line))
            {
                output.Append(line).Append(terminator);
                continue;
            }

            var split = line.IndexOf('=');
            if (split <= 0)
            {
                output.Append(line).Append(terminator);
                continue;
            }

            var key = line[..split];
            var value = line[(split + 1)..];
            var lookup = key.Trim();
            if (lookup.Length > 0)
                seen.Add(lookup);

            if (lookup.Length > 0
                && translation.TryGetValue(lookup, out var translated)
                && !string.IsNullOrWhiteSpace(translated))
            {
                // A blank base value is filled as well: the shipped tables omit whole lines, so an
                // empty value means "not translated yet", never "must stay empty".
                if (appliedKeys.Add(lookup))
                    applied++;
                output.Append(key).Append('=').Append(translated).Append(terminator);
            }
            else
            {
                output.Append(line).Append(terminator);
            }
        }

        // Append the keys the shipped table does not contain at all (the common case for
        // partially translated locales). Sorted, so the output does not depend on dictionary order.
        var missing = new List<string>();
        foreach (var pair in translation)
        {
            if (string.IsNullOrWhiteSpace(pair.Value) || seen.Contains(pair.Key))
                continue;
            missing.Add(pair.Key);
        }

        var total = 0;
        foreach (var pair in translation)
        {
            if (!string.IsNullOrWhiteSpace(pair.Value))
                total++;
        }

        if (missing.Count > 0)
        {
            missing.Sort(StringComparer.Ordinal);
            var text = output.ToString();
            if (text.Length > 0 && text[^1] != '\n')
                output.Append('\n');

            foreach (var key in missing)
            {
                output.Append(key).Append('=').Append(translation[key]).Append('\n');
                applied++;
            }
        }

        return new MergeResult(output.ToString(), applied, total, seen.Count);
    }
}

internal sealed class ParseResult
{
    private readonly Dictionary<string, string> _values = new(StringComparer.Ordinal);

    public IReadOnlyDictionary<string, string> Values => _values;

    public int KeyCount => _values.Count;

    /// <summary>Lines without a usable <c>key=value</c> shape.</summary>
    public int InvalidLines { get; internal set; }

    /// <summary>Repeated keys; the first value wins.</summary>
    public int DuplicateKeys { get; internal set; }

    /// <summary>Keys whose value is blank and therefore never applied.</summary>
    public int EmptyValues { get; internal set; }

    internal bool Contains(string key) => _values.ContainsKey(key);

    internal void Add(string key, string value) => _values[key] = value;
}

internal readonly struct MergeResult
{
    public MergeResult(string text, int applied, int total, int baseKeys)
    {
        Text = text;
        Applied = applied;
        Total = total;
        BaseKeys = baseKeys;
    }

    /// <summary>Merged text with the original layout.</summary>
    public string Text { get; }

    /// <summary>Translation entries written into the table (replaced in place or appended).</summary>
    public int Applied { get; }

    /// <summary>Non-blank translation entries in our table (the denominator for coverage).</summary>
    public int Total { get; }

    /// <summary>Key lines the shipped table contained before the merge.</summary>
    public int BaseKeys { get; }
}
