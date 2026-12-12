# License texts

Full texts for the licenses referenced by `LICENSE`, `LICENSE-CONTENT`, `THIRD-PARTY-NOTICES.md`.

- `MIT.txt` — MIT (our code).
- `CC-BY-NC-4.0.txt` — CC BY-NC 4.0 (our translation/data).
- `CC-BY-NC-SA-4.0.txt` — optional stricter option.
- `LGPL-2.1.txt` — BepInEx 6, UnityDoorstop.
- `LGPL-3.0.txt` — Il2CppInterop.
- `Apache-2.0.txt` — dobby and other Apache components.
- `BSD-3-Clause.txt` — components under BSD-3-Clause.
- `OFL-1.1.txt` — fonts.

`THIRD-PARTY-NOTICES.md` maps components to these files. Do not remove these texts from the release
archive; the LGPL requires a copy of the license with the binaries.

## Microsoft .NET third-party notices

The .NET runtime is redistributed as part of the BepInEx 6 IL2CPP package. Microsoft's
`THIRD-PARTY-NOTICES.TXT` is not copied here because it is large and versioned with the runtime;
the release script must fetch the exact file for the pinned .NET version from
<https://github.com/dotnet/runtime> and ship it in the archive. Until then, this is a known release
TODO, not a claim that the file is present.

## Fonts

Only OFL 1.1 fonts are shipped. Per-font license files are added when the font subset is built.
