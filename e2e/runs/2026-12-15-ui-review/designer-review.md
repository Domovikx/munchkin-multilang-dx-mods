# Landing design and UX review — 2026-12-15

Reviewed the deployed landing at 1440 px and 390 px in English, Russian, Simplified
Chinese and Hebrew (RTL), plus the build preview after fixes. Findings were
triaged into blocking polish (fixed now) and follow-ups.

## Fixed

1. **Language order did not match the demand copy.** The lead promised Steam
   demand order, while the grid and both language switchers used the registry
   declaration order (`en, ru, be, pl, …`). The shared `LANGUAGE_REGISTRY` is now
   sorted by November 2026 Steam Hardware Survey share
   (`en, zh-CN, ru, es, pt-BR, de, fr, ja, pl, ko, tr, zh-TW, uk, it, cs, pt,
sv, nl, da, fi, ca, he, be`); landing, manager, switchers and the in-game
   dropdown (extras only) use it. Candidate `pt-BR` uses the Portuguese-Brazil
   survey row and sits beside `es`.
2. **Step numbers `01 02 03` were 12 px and nearly invisible.** They are now
   28 px Yeseva One numerals aligned opposite the step icon, in the accent text
   colour (`HowItWorks`).
3. **Advantage cards were four cramped columns.** Switched to a two-column grid
   at ≥760 px; long Russian/German/Portuguese titles and body copy now wrap in
   comfortable line lengths.
4. **Download panel left a large empty hole in the manager card.** Added the
   already localized “Game files stay untouched” and “Survives game updates”
   benefits, removed the duplicated version line (tag stays in the subtitle),
   and kept the primary CTA pinned to the card bottom. The two cards now have
   comparable height at desktop.
5. **Language cards were tall and repetitive.** Reduced padding, gaps, name
   size and progress-bar height so all 23 languages fit in noticeably less
   vertical space, while keeping coverage bars and badges readable.
6. **Screenshot gallery showed blank black frames until scrolled.** All six
   screenshots are under 1 MB combined, so they are now loaded eagerly instead
   of lazy; no blank cards on first paint or print.

## Checked and left as-is

- Sticky header and anchor offsets: `scroll-padding-top: 80px` clears the 64 px
  header; covered by the existing Playwright test.
- Hebrew RTL: sections, cards, header and footer mirror correctly without
  overflow at 360/768/1440.
- FAQ accordion, footer columns, hero badges/stats and the language menu fit
  all 23 locales; contrast tokens meet AA on the dark surfaces.
- Screenshot captions describe the exact game frame; no mockups.

## Follow-ups (not in this pass)

- The landing still has no visual demand cue beyond order; showing a compact
  “Steam xx%” value per locale would need one new translated key across 22
  locales.
- Consider grouping “Game locales” and “Candidates” into two grids once the
  candidate set grows; at 23 cards a single compact grid still scans well.
- Native proofreading of the 22 UI catalogs remains a separate task; this pass
  did not change copy except where tests needed the new order.
