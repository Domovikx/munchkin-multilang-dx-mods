using System;
using System.Reflection;

namespace MunchkinMultilang;

/// <summary>
/// Small reflection helpers shared by the read-only font probe and the optional fallback injector.
/// Everything is best-effort: IL2CPP proxy assemblies may omit types or members, and a missing
/// member must degrade to a warning instead of a crash.
/// </summary>
internal static class ReflectionUtil
{
    public static Type? FindType(string fullName, string? assemblyName = null)
    {
        if (!string.IsNullOrEmpty(assemblyName))
        {
            try
            {
                var direct = Type.GetType(fullName + ", " + assemblyName, throwOnError: false);
                if (direct is not null)
                    return direct;
            }
            catch
            {
                // Fall through to the assembly scan.
            }
        }

        foreach (var assembly in AppDomain.CurrentDomain.GetAssemblies())
        {
            try
            {
                var type = assembly.GetType(fullName, throwOnError: false);
                if (type is not null)
                    return type;
            }
            catch
            {
                // Some IL2CPP proxy assemblies throw on type resolution; ignore and continue.
            }
        }

        return null;
    }

    public static object? GetStaticProperty(Type? type, string name)
    {
        try
        {
            return type?.GetProperty(name, BindingFlags.Public | BindingFlags.Static)?.GetValue(null);
        }
        catch
        {
            return null;
        }
    }

    public static string? GetObjectName(object? value)
    {
        if (value is null)
            return null;

        try
        {
            var name = value.GetType()
                .GetProperty("name", BindingFlags.Public | BindingFlags.Instance)
                ?.GetValue(value) as string;
            return string.IsNullOrEmpty(name) ? value.ToString() : name;
        }
        catch
        {
            return null;
        }
    }
}
