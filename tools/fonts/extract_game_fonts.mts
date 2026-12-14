#!/usr/bin/env node
/**
 * Dump the game's own fonts for comparison (dev-only, never committed).
 *
 * Writes TTF files from `Munchkin_Data/resources.assets` into
 * `tmp/font-casting/game-fonts/`. The casting page picks them up automatically
 * and builds a local reference page (`tmp/font-casting/compare-native.html`).
 *
 * These files are the game's assets: do not commit them, do not ship them, do
 * not use them as mod fallbacks. They exist here only to compare the native
 * look with OFL candidates.
 *
 * Usage:
 *   node tools/fonts/extract_game_fonts.mts
 *   node tools/fonts/extract_game_fonts.mts --game "D:\Games\Munchkin Digital" --out tmp/font-casting/game-fonts
 *   node tools/fonts/extract_game_fonts.mts --list
 */
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { load } from "unity-asset-reader";

const ROOT = path.resolve(
  path.dirname(fileURLToPath(import.meta.url)),
  "..",
  "..",
);
const DEFAULT_GAME_DIR =
  "C:\\Program Files (x86)\\Steam\\steamapps\\common\\Munchkin Digital";
const ASSETS_RELATIVE = path.join("Munchkin_Data", "resources.assets");
const DEFAULT_OUT = path.join(ROOT, "tmp", "font-casting", "game-fonts");

function main(argv: string[]): number {
  let gameDir = DEFAULT_GAME_DIR;
  let outDir = DEFAULT_OUT;
  let listOnly = false;
  let filter: string | undefined;

  for (let i = 0; i < argv.length; i += 1) {
    const arg = argv[i];
    if (arg === "--game") gameDir = argv[++i] ?? gameDir;
    else if (arg === "--out") outDir = argv[++i] ?? outDir;
    else if (arg === "--only") filter = argv[++i];
    else if (arg === "--list") listOnly = true;
    else if (arg === "--help" || arg === "-h") {
      console.log(
        "usage: extract_game_fonts.mts [--game <dir>] [--out <dir>] [--only <name>] [--list]",
      );
      return 0;
    } else {
      console.error(`unknown argument: ${arg}`);
      return 2;
    }
  }

  const assetsPath = path.join(gameDir, ASSETS_RELATIVE);
  if (!fs.existsSync(assetsPath)) {
    console.error(`resources.assets not found: ${assetsPath}`);
    return 2;
  }

  const env = load(new Uint8Array(fs.readFileSync(assetsPath)));
  const fonts = [...env.assets()].filter((asset) => asset.type === "Font");

  const seen = new Set<string>();
  let written = 0;
  for (const asset of fonts) {
    const name = asset.name;
    if (!name || seen.has(name)) continue;
    seen.add(name);
    if (filter && !name.toLowerCase().includes(filter.toLowerCase())) continue;

    const data = asset.data as { fontData?: Uint8Array } | undefined;
    const bytes = data?.fontData;
    if (!(bytes instanceof Uint8Array) || bytes.length === 0) {
      console.log(`skip ${name}: no fontData`);
      continue;
    }

    console.log(
      `${listOnly ? "font" : "write"} ${name} (${(bytes.length / 1024).toFixed(0)} KB)`,
    );
    if (listOnly) continue;

    fs.mkdirSync(outDir, { recursive: true });
    const target = path.join(
      outDir,
      `${name.replace(/[\\/:*?"<>|]/g, "_")}.ttf`,
    );
    fs.writeFileSync(target, bytes);
    written += 1;
  }

  if (!listOnly) console.log(`wrote ${written} font(s) to ${outDir}`);
  return 0;
}

process.exitCode = main(process.argv.slice(2));
