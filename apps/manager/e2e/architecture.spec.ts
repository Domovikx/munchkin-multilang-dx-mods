import fs from "node:fs";
import path from "node:path";
import { expect, test } from "@playwright/test";
import { SRC_DIR } from "./helpers";

function walk(dir: string): string[] {
  const out: string[] = [];
  for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
    const full = path.join(dir, entry.name);
    if (entry.isDirectory()) out.push(...walk(full));
    else out.push(full);
  }
  return out;
}

const LAYERS = [
  "app",
  "widgets",
  "features",
  "platform",
  "core",
  "shared",
] as const;
type Layer = (typeof LAYERS)[number];

const RANK: Record<Layer, number> = {
  app: 5,
  widgets: 4,
  features: 3,
  platform: 2,
  core: 2,
  shared: 1,
};

function toPosix(value: string): string {
  return value.replace(/\\/g, "/");
}

function layerOf(relative: string): Layer | null {
  const first = relative.split("/")[0];
  return (LAYERS as readonly string[]).includes(first ?? "")
    ? (first as Layer)
    : null;
}

function sliceOf(relative: string, layer: Layer): string {
  if (
    layer === "shared" ||
    layer === "core" ||
    layer === "platform" ||
    layer === "app"
  ) {
    return layer;
  }
  return `${layer}/${relative.split("/")[1] ?? ""}`;
}

interface ImportEdge {
  readonly from: string;
  readonly specifier: string;
  readonly to: string;
}

const sourceFiles = walk(SRC_DIR)
  .filter((file) => /\.(ts|tsx)$/.test(file) && !file.endsWith(".test.ts"))
  .map((file) => toPosix(path.relative(SRC_DIR, file)));

function resolveRelative(fromRel: string, specifier: string): string | null {
  const base = path.resolve(SRC_DIR, path.dirname(fromRel), specifier);
  const candidates = [
    base,
    `${base}.ts`,
    `${base}.tsx`,
    path.join(base, "index.ts"),
    path.join(base, "index.tsx"),
  ];
  for (const candidate of candidates) {
    if (fs.existsSync(candidate) && fs.statSync(candidate).isFile()) {
      return toPosix(path.relative(SRC_DIR, candidate));
    }
  }
  return null;
}

const edges: ImportEdge[] = [];
for (const rel of sourceFiles) {
  const text = fs.readFileSync(path.join(SRC_DIR, rel), "utf8");
  const pattern = /(?:from\s+|import\s*\(\s*)["'](\.[^"']+)["']/g;
  for (const match of text.matchAll(pattern)) {
    const specifier = match[1] ?? "";
    const target = resolveRelative(rel, specifier);
    if (target) edges.push({ from: rel, specifier, to: target });
  }
}

test.describe("manager architecture guards", () => {
  test("FSD layers only import downward and slices do not cross-import", () => {
    const violations: string[] = [];
    for (const edge of edges) {
      const fromLayer = layerOf(edge.from);
      const toLayer = layerOf(edge.to);
      if (!fromLayer || !toLayer) continue;
      if (fromLayer === "shared" && toLayer !== "shared") {
        violations.push(
          `${edge.from} -> ${edge.to} (shared must stay independent)`,
        );
        continue;
      }
      if (RANK[toLayer] > RANK[fromLayer]) {
        violations.push(
          `${edge.from} -> ${edge.to} (upward import ${fromLayer} -> ${toLayer})`,
        );
        continue;
      }
      if (
        fromLayer === toLayer &&
        fromLayer !== "shared" &&
        sliceOf(edge.from, fromLayer) !== sliceOf(edge.to, toLayer)
      ) {
        violations.push(
          `${edge.from} -> ${edge.to} (cross-slice import inside ${fromLayer})`,
        );
      }
    }
    expect(violations).toEqual([]);
  });

  test("relative import graph has no cycles", () => {
    const graph = new Map<string, string[]>();
    for (const file of sourceFiles) graph.set(file, []);
    for (const edge of edges) graph.get(edge.from)?.push(edge.to);

    const state = new Map<string, "visiting" | "done">();
    const stack: string[] = [];
    const cycles: string[] = [];
    const visit = (node: string) => {
      const current = state.get(node);
      if (current === "done") return;
      if (current === "visiting") {
        const start = stack.indexOf(node);
        cycles.push([...stack.slice(start), node].join(" -> "));
        return;
      }
      state.set(node, "visiting");
      stack.push(node);
      for (const next of graph.get(node) ?? []) visit(next);
      stack.pop();
      state.set(node, "done");
    };
    for (const file of sourceFiles) visit(file);
    expect(cycles).toEqual([]);
  });

  test("StyleX styles live in *.styles.ts and SVG only in shared icons", () => {
    const violations: string[] = [];
    for (const rel of sourceFiles) {
      const full = path.join(SRC_DIR, rel);
      const text = fs.readFileSync(full, "utf8");
      if (rel.endsWith(".tsx")) {
        if (text.includes("stylex.create")) {
          violations.push(
            `${rel}: stylex.create must live in a .styles.ts file`,
          );
        }
        if (rel !== "shared/ui/icons.tsx" && /<svg[\s>]/.test(text)) {
          violations.push(
            `${rel}: inline SVG is only allowed in shared/ui/icons.tsx`,
          );
        }
        if (/(?:stylex\.props|styles\.)/.test(text)) {
          const stem = full.replace(/\.tsx$/, "");
          if (!fs.existsSync(`${stem}.styles.ts`)) {
            violations.push(`${rel}: missing companion .styles.ts`);
          }
        }
        if (/#[0-9a-fA-F]{3,8}\b/.test(text)) {
          violations.push(
            `${rel}: raw hex color in TSX (use tokens in styles)`,
          );
        }
      }
    }
    expect(violations).toEqual([]);
  });

  test("data-testid uses ROOT constants/helpers, never string literals in markup", () => {
    const violations: string[] = [];
    for (const rel of sourceFiles) {
      if (!rel.endsWith(".tsx")) continue;
      const text = fs.readFileSync(path.join(SRC_DIR, rel), "utf8");
      if (/data-testid\s*=\s*["']/.test(text)) {
        violations.push(`${rel}: literal data-testid="..." in markup`);
      }
      if (/data-testid\s*=\s*\{\s*["'`]/.test(text)) {
        violations.push(`${rel}: literal data-testid value in braces`);
      }
    }
    expect(violations).toEqual([]);
  });

  test("every component using data-testid declares a ROOT constant", () => {
    const violations: string[] = [];
    for (const rel of sourceFiles) {
      if (!rel.endsWith(".tsx") || rel === "shared/ui/icons.tsx") continue;
      const text = fs.readFileSync(path.join(SRC_DIR, rel), "utf8");
      if (/rootTestId\(|testId\(/.test(text)) {
        if (!/export const ROOT\s*=/.test(text)) {
          violations.push(`${rel}: uses testId helpers without exporting ROOT`);
        }
      }
    }
    expect(violations).toEqual([]);
  });

  test("catalog and locales keep a single source (packages/ui registry)", () => {
    const allSource = sourceFiles
      .map((rel) => fs.readFileSync(path.join(SRC_DIR, rel), "utf8"))
      .join("\n");
    // No second list of locale codes in app code (tests may reference codes).
    expect(allSource).not.toMatch(/"zh-CN"\s*,\s*"de"\s*,\s*"fr"/);
    expect(allSource).toContain("@munchkin-multilang/ui/locales");
  });
});
