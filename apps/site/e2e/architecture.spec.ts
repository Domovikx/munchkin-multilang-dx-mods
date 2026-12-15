import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { expect, test } from "@playwright/test";

const siteDir = path.resolve(
  path.dirname(fileURLToPath(import.meta.url)),
  "..",
);
const srcDir = path.join(siteDir, "src");

const LAYERS = ["shared", "features", "widgets", "app"] as const;
type Layer = (typeof LAYERS)[number];

function layerRank(layer: Layer): number {
  return LAYERS.indexOf(layer);
}

function walk(dir: string, out: string[] = []): string[] {
  for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
    const full = path.join(dir, entry.name);
    if (entry.isDirectory()) walk(full, out);
    else if (/\.(ts|tsx)$/.test(entry.name) && !entry.name.endsWith(".test.ts"))
      out.push(full);
  }
  return out;
}

function layerOf(file: string): Layer | null {
  const rel = path.relative(srcDir, file).split(path.sep);
  const first = rel[0];
  return (LAYERS as readonly string[]).includes(first ?? "")
    ? (first as Layer)
    : null;
}

function importSpecifiers(source: string): string[] {
  const specs: string[] = [];
  const pattern =
    /(?:import|export)\s+(?:type\s+)?(?:[\s\S]*?)\s+from\s+["']([^"']+)["']|import\s*\(\s*["']([^"']+)["']\s*\)/g;
  for (const match of source.matchAll(pattern)) {
    const spec = match[1] ?? match[2];
    if (spec) specs.push(spec);
  }
  return specs;
}

function resolveRelative(file: string, spec: string): string | null {
  if (!spec.startsWith(".")) return null;
  const base = path.resolve(path.dirname(file), spec);
  const candidates = [
    base,
    `${base}.ts`,
    `${base}.tsx`,
    path.join(base, "index.ts"),
    path.join(base, "index.tsx"),
  ];
  return candidates.find((candidate) => fs.existsSync(candidate)) ?? base;
}

test.describe("FSD architecture", () => {
  const files = walk(srcDir);

  test("layers only import downwards and cross-slice imports use public index", () => {
    const violations: string[] = [];
    for (const file of files) {
      const source = fs.readFileSync(file, "utf8");
      const fromLayer = layerOf(file);
      for (const spec of importSpecifiers(source)) {
        if (!spec.startsWith(".")) continue;
        const target = resolveRelative(file, spec);
        if (!target) continue;
        const relTarget = path.relative(srcDir, target);
        if (relTarget.startsWith("..")) {
          violations.push(
            `${path.relative(srcDir, file)} imports outside src: ${spec}`,
          );
          continue;
        }
        const toLayer = layerOf(target);
        if (!fromLayer || !toLayer) continue;
        if (layerRank(toLayer) > layerRank(fromLayer)) {
          violations.push(
            `${path.relative(srcDir, file)} (${fromLayer}) imports up into ${relTarget} (${toLayer})`,
          );
          continue;
        }
        // Cross-slice imports in widgets/features: only via the slice barrel.
        const fromParts = path.relative(srcDir, file).split(path.sep);
        const toParts = relTarget.split(path.sep);
        if (
          fromLayer === toLayer &&
          (fromLayer === "widgets" || fromLayer === "features") &&
          fromParts[1] !== toParts[1]
        ) {
          if (fromLayer === "widgets") {
            violations.push(
              `${path.relative(srcDir, file)} imports a sibling widget: ${spec}`,
            );
          } else if (toParts.length > 3) {
            violations.push(
              `${path.relative(srcDir, file)} reaches into slice internals: ${spec}`,
            );
          }
        }
      }
    }
    expect(violations).toEqual([]);
  });

  test("relative import graph is acyclic", () => {
    const graph = new Map<string, string[]>();
    for (const file of files) {
      const source = fs.readFileSync(file, "utf8");
      const edges: string[] = [];
      for (const spec of importSpecifiers(source)) {
        const target = resolveRelative(file, spec);
        if (target && target.startsWith(srcDir) && fs.existsSync(target)) {
          edges.push(target);
        }
      }
      graph.set(file, edges);
    }

    const visiting = new Set<string>();
    const visited = new Set<string>();
    const cycles: string[] = [];
    const visit = (node: string, trail: string[]) => {
      if (visited.has(node)) return;
      if (visiting.has(node)) {
        cycles.push(
          [...trail.slice(trail.indexOf(node)), node]
            .map((item) => path.relative(srcDir, item))
            .join(" -> "),
        );
        return;
      }
      visiting.add(node);
      for (const next of graph.get(node) ?? []) {
        visit(next, [...trail, node]);
      }
      visiting.delete(node);
      visited.add(node);
    };
    for (const file of files) visit(file, []);
    expect(cycles).toEqual([]);
  });

  test("every source file lives in a known FSD layer", () => {
    for (const file of files) {
      expect(
        layerOf(file),
        `unexpected top-level folder in ${path.relative(srcDir, file)}`,
      ).not.toBeNull();
    }
  });
});
