# Runtime fonts

All fonts here are SIL Open Font License 1.1 (see `OFL.txt` for Alegreya and
`OFL-Noto.txt` for Noto Serif). No game fonts are shipped.

- `Alegreya.ttf` — UI font for the language dropdown and the base fallback for
  Latin/Cyrillic/extended Latin. Built into a dynamic TMP asset at runtime.
- `NotoSerifJP.ui.ttf`, `NotoSerifSC.ui.ttf`, `NotoSerifTC.ui.ttf`,
  `NotoSerifKR.ui.ttf` — tiny UI subsets of Noto Serif CJK (wght 600) containing
  only the glyphs needed by the four CJK dropdown labels: 日本語, 简体中文,
  繁體中文, 한국어. They are attached as local fallbacks of our Alegreya asset so
  those labels and the caption never render tofu.
- `NotoSerifJP.cjk.ttf`, `NotoSerifSC.cjk.ttf`, `NotoSerifTC.cjk.ttf`,
  `NotoSerifKR.cjk.ttf` — full per-script runtime subsets (wght 600) covering
  every non-ASCII character of the corresponding compiled table, the game base
  table and the dropdown label. Loaded on demand when that locale's table is
  merged and attached to the global TMP fallback chain, so game text stops
  rendering tofu (e.g. Chinese main menu). `zh-TW` also attaches `SC` as its
  simplified fallback because the game's base `zh_TW` table contains some
  simplified forms.

Regenerate from `tmp/font-casting/fonts/NotoSerif*[wght].ttf`:

```bash
npm run build:lang      # dist/languages/*.txt
npm run fonts:cjk       # rewrite NotoSerif*.cjk.ttf (also refreshes *.ui.ttf sources)
npm run fonts:audit     # verify the runtime chain covers every table character
```

The tiny `.ui.ttf` subsets are regenerated with `subset-font` at
`variationAxes: { wght: 600 }` (see `tmp/subset_ui_fonts.mjs`); `*.cjk.ttf` by
`tools/fonts/build_cjk_subsets.mts`.
