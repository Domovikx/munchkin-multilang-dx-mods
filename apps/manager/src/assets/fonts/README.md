# Manager font subsets

Generated from `packages/ui/assets/fonts` by
`tools/fonts/build_manager_fonts.mts` (`npm run fonts:manager`).

The shared UI package keeps the full game-UI font subsets for the landing and
in-game usage. The portable manager only renders its own UI strings in 23
locales, so it ships smaller WOFF2 subsets cut from the same OFL fonts. Re-run
the generator whenever manager UI strings add new characters.
