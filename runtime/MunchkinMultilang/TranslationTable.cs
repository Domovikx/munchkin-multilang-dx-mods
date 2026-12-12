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
    /// Replace values in an original game table with non-empty translations.
    /// Keys, key order, comments, blank lines and line endings are preserved; unknown translation
    /// keys are ignored; missing/blank translations keep the original value. Only non-empty base
    /// lines count towards <see cref="MergeResult.Total"/>, so <c>applied/total</c> is the table
    /// coverage rather than a raw line count.
    /// </summary>
    public static MergeResult Merge(string original, IReadOnlyDictionary<string, string> translation)
    {
        if (string.IsNullOrEmpty(original) || translation.Count == 0)
            return new MergeResult(original ?? string.Empty, 0, 0);

        var hasBom = original[0] == '\uFEFF';
        var body = hasBom ? original[1..] : original;
        var lines = body.Split('\n');

        var output = new StringBuilder(original.Length + 256);
        if (hasBom)
            output.Append('\uFEFF');

        var applied = 0;
        var total = 0;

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
            var baseHasText = !string.IsNullOrWhiteSpace(value);
            if (baseHasText)
                total++;

            if (lookup.Length > 0
                && translation.TryGetValue(lookup, out var translated)
                && !string.IsNullOrWhiteSpace(translated))
            {
                // An empty base line may still receive a translation (the Rust core does the same),
                // but it does not inflate the applied/total coverage counter.
                if (baseHasText)
                    applied++;

                output.Append(key).Append('=').Append(translated).Append(terminator);
            }
            else
            {
                output.Append(line).Append(terminator);
            }
        }

        return new MergeResult(output.ToString(), applied, total);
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
    public MergeResult(string text, int applied, int total)
    {
        Text = text;
        Applied = applied;
        Total = total;
    }

    /// <summary>Merged text with the original layout.</summary>
    public string Text { get; }

    /// <summary>Non-empty base lines that received a translation.</summary>
    public int Applied { get; }

    /// <summary>Non-empty base lines (the denominator for coverage).</summary>
    public int Total { get; }
}
