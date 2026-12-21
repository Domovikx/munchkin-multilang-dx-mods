using System;
using System.Collections.Generic;

namespace MunchkinMultilang;

/// <summary>
/// Per-TextAsset merge cache. Entries are keyed by the asset name AND the CSV
/// original text AND the active translation-table identity. Keying only by
/// asset name returned a stale merge after a live language switch (for example
/// force-language <c>ru</c> on base <c>en_US</c> cached en_US+ru; choosing
/// <c>be</c>/<c>ca</c>, which also use the en_US base, got the old Russian
/// merge instead of the new table) — BUG-0020.
/// </summary>
internal sealed class MergeCache
{
    internal sealed class Entry
    {
        public Entry(string original, string merged, object? table)
        {
            Original = original;
            Merged = merged;
            Table = table;
        }

        public string Original { get; }
        public string Merged { get; }
        public object? Table { get; }
    }

    private readonly Dictionary<string, Entry> entries = new(StringComparer.Ordinal);

    public int Count => entries.Count;

    public bool TryGet(
        string name,
        string original,
        object? table,
        out Entry entry)
    {
        if (entries.TryGetValue(name, out var cached)
            && ReferenceEquals(cached.Table, table)
            && string.Equals(cached.Original, original, StringComparison.Ordinal))
        {
            entry = cached;
            return true;
        }
        entry = null!;
        return false;
    }

    public void Store(string name, string original, string merged, object? table)
    {
        entries[name] = new Entry(original, merged, table);
    }

    public void Clear() => entries.Clear();
}
