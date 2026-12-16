# CJK typography: why larger text and how much

Pattern adapted from `The-Survival-of-Sarah-Rose-Mods/docs/cjk-typography.md`
(2026-11-14 measurements) to Munchkin Multilang's landing and manager.

## Standards vs practice

- **W3C CLReq** (Chinese text layout) and **JLReq** (Japanese) define glyph
  geometry, line breaking and line height as `font-size + line gap`; they do not
  prescribe screen pixels.
- **WCAG 2.2 SC 1.4.4 (Resize text)** requires 200% zoom without loss of content
  and gives no CJK-specific size either.
- Therefore the percentages below are an engineering decision based on glyph
  stroke density, web practice (CJK body text around 16 px+) and native-speaker
  feedback, not a normative standard.

## Values

| Locale           | Zoom on `#root` | Base 16 px becomes | Body line-height | Heading line-height |
| ---------------- | --------------: | -----------------: | ---------------: | ------------------: |
| `zh-CN`, `zh-TW` |          `1.08` |            17.3 px |           `1.75` |               `1.4` |
| `ja`             |          `1.07` |            17.1 px |           `1.70` |               `1.4` |
| `ko`             |          `1.04` |            16.6 px |           `1.65` |               `1.4` |

Rationale: Hanzi/kanji pack many strokes into a square glyph (densest: zh +8%;
Japanese mixes kanji with lighter kana: +7%); Hangul is composed of simpler
strokes with open counters and reads closer to Latin at equal size (+4%).
Line-height follows density so dense scripts get more breathing room; headings
get 1.4 instead of tight Latin leading to avoid clipping glyphs.

## Where implemented

- Landing: `apps/site/src/app/styles/global.css` — `html:lang(zh|ja|ko) #root
{ zoom: ... }` and `p/li/figcaption`/`h1-h3` line-height overrides. The app
  sets `<html lang="zh-CN|zh-TW|ja|ko">`, and `:lang(zh)` matches both zh
  variants.
- Manager: `apps/manager/src/app/styles/global.css` — same selector set; the
  manager sets `document.documentElement.lang` from the selected UI locale.
- Font stacks already include Noto Serif CJK fallbacks via
  `packages/ui` tokens and bundled fonts.

## Verification rules

1. Check real localized copy (zh-CN, zh-TW, ja, ko), not lorem ipsum.
2. At 100% browser zoom text must read without squinting; at 200% (WCAG 1.4.4)
   content must not clip. The Playwright locale matrix covers 360/768/1440 px
   overflow for zh-CN and ko; keep it green when changing spacing.
3. Changes to the numbers must be made in both app stylesheets and documented
   in the table above. If native speakers report small text, raise one step
   (+0.02 zoom or +1 px in game) rather than guessing.

## Sources

- W3C CLReq — Requirements for Chinese Text Layout: <https://www.w3.org/TR/clreq/>
- W3C JLReq — Requirements for Japanese Text Layout: <https://www.w3.org/TR/jlreq/>
- WCAG 2.2 SC 1.4.4 Resize text:
  <https://www.w3.org/WAI/WCAG22/Understanding/resize-text.html>
- Project precedent with live measurements:
  `The-Survival-of-Sarah-Rose-Mods/docs/cjk-typography.md` and its
  `site/src/app/styles/global.css`.
