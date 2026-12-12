using System;
using System.Collections.Generic;

namespace MunchkinMultilang;

/// <summary>
/// Pure fallback-order logic used before touching a TMP list. Keeping it separate from Unity
/// types makes the ordering/deduplication rule testable in <c>MunchkinMultilang.SelfTest</c>.
/// </summary>
internal static class FallbackOrder
{
    /// <summary>
    /// Put <paramref name="injected"/> first, keep the remaining entries in their existing order,
    /// and drop duplicates by asset name (and by reference). First occurrence wins, so an asset
    /// that was already in the list is moved to the front instead of being added twice.
    /// </summary>
    public static List<T> PrependUnique<T>(
        IReadOnlyList<T> existing,
        T injected,
        Func<T, string?> keyOf)
        where T : class
    {
        var result = new List<T>(existing.Count + 1) { injected };
        var seen = new HashSet<string>(StringComparer.Ordinal);

        var injectedKey = keyOf(injected);
        if (!string.IsNullOrEmpty(injectedKey))
            seen.Add(injectedKey!);

        foreach (var item in existing)
        {
            if (ReferenceEquals(injected, item))
                continue;

            var key = keyOf(item);
            if (!string.IsNullOrEmpty(key) && !seen.Add(key!))
                continue;

            result.Add(item);
        }

        return result;
    }
}
