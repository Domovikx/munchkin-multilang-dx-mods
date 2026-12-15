# Flags and dropdown icons

Round language flags for the in-game language dropdown. PNG 64×64, cut from
`assets/flags/*.svg` (HatScripts/circle-flags, MIT — see `LICENSE.md`).
Names are project language codes (`ru.png`, `zh-CN.png`, …), including the five
stock game languages (`en.png`, `fr.png`, `de.png`, `es.png`, `tr.png`).
The runtime reads them from `<plugin>/flags/`; in an install that is
`mods/.../BepInEx/plugins/MunchkinMultilang/flags/`.

Two extra UI sprites live next to the flags:

- `frame.png` — dark ink ring drawn over each circular flag so it reads as the
  game's hand-drawn checkbox and stays legible on light rows.
- `selected.png` — gold ring + dark check badge shown by the Toggle only on the
  selected row (112×112, rendered at 56×56).
