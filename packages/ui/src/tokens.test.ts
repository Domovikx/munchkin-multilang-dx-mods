import fs from "node:fs";
import { fileURLToPath } from "node:url";
import { describe, expect, it } from "vitest";
import {
  colors,
  fontFamilies,
  fontFamilyForLocale,
  fontSizes,
  fontWeights,
  lineHeights,
  motion,
  radii,
  shadows,
  sizes,
  spacing,
} from "./tokens.js";

const packageDir = fileURLToPath(new URL("..", import.meta.url));
const stylexSource = fs.readFileSync(
  `${packageDir}src/tokens.stylex.ts`,
  "utf8",
);

type Literal = string | number;

function unquote(raw: string): string {
  const quote = raw[0];
  const inner = raw.slice(1, -1);
  if (quote === '"') {
    return JSON.parse(raw) as string;
  }
  return inner.replace(/\\(['\\])/g, "$1");
}

/** Parse `export const X = stylex.defineVars({ ... });` literals from source. */
function parseDefineVars(name: string): Record<string, Literal> {
  const marker = `export const ${name} = stylex.defineVars({`;
  const start = stylexSource.indexOf(marker);
  expect(start, `defineVars block for ${name}`).toBeGreaterThanOrEqual(0);
  const bodyStart = stylexSource.indexOf("{", start);
  const end = stylexSource.indexOf("\n});", bodyStart);
  expect(end, `closing brace for ${name}`).toBeGreaterThan(bodyStart);
  const body = stylexSource.slice(bodyStart + 1, end);
  const out: Record<string, Literal> = {};
  const entryPattern =
    /(?:"([^"]+)"|([A-Za-z_$][\w$]*))\s*:\s*("(?:[^"\\]|\\.)*"|'(?:[^'\\]|\\.)*'|-?\d+(?:\.\d+)?)/gs;
  for (const match of body.matchAll(entryPattern)) {
    const key = match[1] ?? match[2] ?? "";
    const raw = match[3] ?? "";
    out[key] = /^(['"])[\s\S]*\1$/.test(raw) ? unquote(raw) : Number(raw);
  }
  return out;
}

describe("StyleX tokens mirror raw tokens", () => {
  const groups: readonly (readonly [string, Record<string, Literal>])[] = [
    ["colors", colors],
    ["fonts", fontFamilies],
    ["fontSizes", fontSizes],
    ["fontWeights", fontWeights],
    ["lineHeights", lineHeights],
    ["radii", radii],
    ["spacing", spacing],
    ["sizes", sizes],
    ["motion", motion],
    ["shadows", shadows],
  ];

  for (const [name, expected] of groups) {
    it(`${name} matches tokens.ts`, () => {
      expect(parseDefineVars(name)).toEqual({ ...expected });
    });
  }

  it("ships reusable focus-ring and reduced-motion styles", () => {
    expect(stylexSource).toContain("export const focusRing = stylex.create");
    expect(stylexSource).toContain("focus-visible");
    expect(stylexSource).toContain("prefers-reduced-motion: reduce");
  });
});

describe("design token invariants", () => {
  it("keeps clickable targets at least 40px and focus ring >= 2px", () => {
    expect(parseFloat(sizes.tapTarget)).toBeGreaterThanOrEqual(40);
    expect(parseFloat(sizes.controlHeight)).toBeGreaterThanOrEqual(40);
    expect(parseFloat(sizes.tapTargetLarge)).toBeGreaterThanOrEqual(40);
    expect(parseFloat(sizes.focusWidth)).toBeGreaterThanOrEqual(2);
    expect(parseFloat(sizes.focusOffset)).toBeGreaterThanOrEqual(1);
  });

  it("defines font stacks with local families and system serif fallbacks", () => {
    expect(fontFamilies.body).toContain('"Alegreya"');
    expect(fontFamilies.title).toContain('"Yeseva One"');
    expect(fontFamilies.ui).toContain('"PT Sans"');
    expect(fontFamilies.body).toContain('"Noto Serif SC"');
    expect(fontFamilies.body).toContain('"Noto Serif TC"');
    expect(fontFamilies.body).toContain('"Noto Serif JP"');
    expect(fontFamilies.body).toContain('"Noto Serif KR"');
    expect(fontFamilies.body).toContain('"Noto Serif Hebrew"');
    expect(fontFamilies.body).toContain("serif");

    expect(fontFamilyForLocale("ja")).toContain('"Noto Serif JP"');
    expect(fontFamilyForLocale("zh-CN")).toContain('"Noto Serif SC"');
    expect(fontFamilyForLocale("zh-TW")).toContain('"Noto Serif TC"');
    expect(fontFamilyForLocale("ko")).toContain('"Noto Serif KR"');
    expect(fontFamilyForLocale("he")).toContain('"Noto Serif Hebrew"');
    expect(fontFamilyForLocale("ru")).toContain('"Alegreya"');
    expect(fontFamilyForLocale("ru", "title")).toContain('"Yeseva One"');
    expect(fontFamilyForLocale("en", "ui")).toContain('"PT Sans"');
    expect(fontFamilyForLocale("de")).toContain('"Alegreya"');
  });

  it("has motion tokens and reduced-motion-safe durations", () => {
    expect(parseFloat(motion.durationFast)).toBeGreaterThan(0);
    expect(motion.easing).toContain("cubic-bezier");
  });
});

function channel(value: number): number {
  const srgb = value / 255;
  return srgb <= 0.03928 ? srgb / 12.92 : ((srgb + 0.055) / 1.055) ** 2.4;
}

function luminance(hex: string): number {
  const match = /^#([0-9a-f]{6})$/i.exec(hex);
  if (!match?.[1]) throw new Error(`expected #rrggbb, got ${hex}`);
  const numeric = Number.parseInt(match[1], 16);
  const r = channel((numeric >> 16) & 255);
  const g = channel((numeric >> 8) & 255);
  const b = channel(numeric & 255);
  return 0.2126 * r + 0.7152 * g + 0.0722 * b;
}

function contrast(foreground: string, background: string): number {
  const a = luminance(foreground);
  const b = luminance(background);
  const lighter = Math.max(a, b);
  const darker = Math.min(a, b);
  return (lighter + 0.05) / (darker + 0.05);
}

type ColorKey = keyof typeof colors;

const TEXT_PAIRS: readonly (readonly [ColorKey, ColorKey, number])[] = [
  // Primary parchment text on every surface and panel.
  ["text", "bg", 4.5],
  ["text", "bgElevated", 4.5],
  ["text", "bgRaised", 4.5],
  ["text", "panel", 4.5],
  ["text", "panelRaised", 4.5],
  ["text", "selection", 4.5],
  // Secondary text.
  ["textMuted", "bg", 4.5],
  ["textMuted", "bgElevated", 4.5],
  ["textMuted", "bgRaised", 4.5],
  ["textMuted", "panel", 4.5],
  ["textSubtle", "bg", 4.5],
  ["textSubtle", "bgElevated", 4.5],
  ["textSubtle", "bgRaised", 4.5],
  // Orange accent button with dark ink.
  ["textOnAccent", "accent", 4.5],
  ["textOnAccent", "accentHover", 4.5],
  // Accent/link text on dark surfaces.
  ["accentText", "bg", 4.5],
  ["accentText", "bgElevated", 4.5],
  ["accentText", "bgRaised", 4.5],
  // Status / teal / danger text.
  ["teal", "bg", 4.5],
  ["teal", "bgElevated", 4.5],
  ["teal", "bgRaised", 4.5],
  ["teal", "panel", 4.5],
  ["danger", "bg", 4.5],
  ["danger", "bgElevated", 4.5],
  ["danger", "bgRaised", 4.5],
  ["text", "dangerSurface", 4.5],
  ["success", "bg", 4.5],
  ["success", "bgElevated", 4.5],
  // Focus ring and component boundaries (WCAG 1.4.11 -> 3:1).
  ["focusRing", "bg", 3],
  ["focusRing", "bgElevated", 3],
  ["focusRing", "bgRaised", 3],
  ["focusRing", "panel", 3],
  ["borderStrong", "bg", 3],
  ["borderStrong", "bgElevated", 3],
  ["borderStrong", "bgRaised", 3],
];

describe("WCAG contrast of semantic color pairs", () => {
  for (const [foreground, background, minimum] of TEXT_PAIRS) {
    it(`${foreground} on ${background} >= ${minimum}:1`, () => {
      const ratio = contrast(colors[foreground], colors[background]);
      expect(
        ratio,
        `${foreground} on ${background} = ${ratio.toFixed(2)}:1`,
      ).toBeGreaterThanOrEqual(minimum);
    });
  }

  it("computes the known endpoints correctly", () => {
    expect(contrast("#ffffff", "#000000")).toBeCloseTo(21, 5);
    expect(contrast("#000000", "#000000")).toBeCloseTo(1, 5);
  });
});
