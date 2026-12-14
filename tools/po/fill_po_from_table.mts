#!/usr/bin/env node
/**
 * Fill a PO file's `msgstr` from a game localization table (dev-only).
 *
 * Used to seed `po/<lang>.po` with the official translation that already ships
 * with the game, so the file shows the real gap instead of an empty template.
 * Only fills entries whose `msgstr` is empty; existing translations are kept.
 *
 * Usage:
 *   node tools/po/fill_po_from_table.mts --po po/de.po --table tmp/extract-ts/de_DE.txt
 *   node tools/po/fill_po_from_table.mts --po po/pl.po --table tmp/extract-ts/pl_PL.txt --dry
 */
import fs from "node:fs";

const args = process.argv.slice(2);
const get = (name: string, fallback?: string): string | undefined => {
  const index = args.indexOf(`--${name}`);
  return index >= 0 ? args[index + 1] : fallback;
};
const dry = args.includes("--dry");

const poPath = get("po");
const tablePath = get("table");
if (!poPath || !tablePath) {
  console.error(
    "usage: fill_po_from_table.mts --po <file.po> --table <file.txt> [--dry]",
  );
  process.exit(2);
}

function unquote(value: string): string {
  let result = "";
  for (let i = 0; i < value.length; i += 1) {
    if (value[i] !== "\\" || i + 1 >= value.length) {
      result += value[i];
      continue;
    }
    const next = value[i + 1] ?? "";
    const map: Record<string, string> = {
      n: "\n",
      r: "\r",
      t: "\t",
      '"': '"',
      "\\": "\\",
    };
    result += map[next] ?? `\\${next}`;
    i += 1;
  }
  return result;
}

function escape(value: string): string {
  return value
    .replace(/\\/g, "\\\\")
    .replace(/"/g, '\\"')
    .replace(/\r/g, "\\r")
    .replace(/\t/g, "\\t")
    .replace(/\n/g, "\\n");
}

// table: key=value (first '=' splits; header line starts with '#')
const table = new Map<string, string>();
for (const line of fs
  .readFileSync(tablePath, "utf8")
  .replace(/\r\n/g, "\n")
  .split("\n")) {
  if (!line || line.startsWith("#")) continue;
  const split = line.indexOf("=");
  if (split <= 0) continue;
  const value = line.slice(split + 1);
  if (value.trim()) table.set(line.slice(0, split), value);
}

const po = fs.readFileSync(poPath, "utf8").replace(/\r\n/g, "\n");
const blocks = po.split(/\n\s*\n/);
let filled = 0;
let kept = 0;
let missing = 0;

const out = blocks.map((block) => {
  const key = /^msgctxt "(.*)"$/m.exec(block)?.[1];
  if (key === undefined) return block;
  const existing = /^msgstr "(.*)"$/m.exec(block)?.[1];
  if (existing === undefined) return block;
  if (unquote(existing).trim()) {
    kept += 1;
    return block;
  }
  const value = table.get(key);
  if (!value) {
    missing += 1;
    return block;
  }
  filled += 1;
  return block.replace(/^msgstr ".*"$/m, `msgstr "${escape(value)}"`);
});

console.log(
  JSON.stringify(
    { po: poPath, table: tablePath, filled, kept, missing, dry },
    null,
    2,
  ),
);
if (dry) process.exit(0);
fs.writeFileSync(poPath, out.join("\n\n"), "utf8");
console.log(`wrote ${poPath}`);
