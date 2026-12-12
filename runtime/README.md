# Runtime plugin

C# BepInEx 6 IL2CPP plugin. This is the only C# part of the project: BepInEx and Harmony require a
.NET assembly, and reimplementing an IL2CPP host in Rust/TS is out of scope.

## What it does

- Harmony postfix on `UnityEngine.TextAsset.text` (getter).
- For locale tables (`ru_RU`, etc.) it replaces values with `languages/<locale>.txt`.
- `en_US` is left untouched and used as fallback.
- Keys and line order are preserved; unknown keys are ignored.
- Logs `locale=… applied=N/M`, game build and mod version.

## Build (after BepInEx first run)

BepInEx generates interop assemblies on the first game launch. The target framework is `net6.0`
because BepInEx 6 IL2CPP pins .NET 6 (EOL upstream); this is not our choice. After the first run,
point the project at the generated `BepInEx/interop` and `BepInEx/core` folders:

```bash
dotnet build runtime/MunchkinMultilang/MunchkinMultilang.csproj \
  -p:BepInExCoreDir="<game>/BepInEx/core" \
  -p:BepInExInteropDir="<game>/BepInEx/interop"
```

The exact csproj references are finalized during the prototype; the source here is a contract
skeleton, not a release binary.

## Install layout

```text
<game>/
  winhttp.dll
  doorstop_config.ini
  BepInEx/
    core/...
    plugins/MunchkinMultilang/
      MunchkinMultilang.dll
      languages/ru.txt
      manifest.json
```

No files under `Munchkin_Data/` are modified.
