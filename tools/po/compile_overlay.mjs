#!/usr/bin/env node
/**
 * Build a release table for a language that the game does not ship itself
 * (currently `be`): take a complete base table (Russian) and overlay the
 * target language's PO on top of it.
 *
 * Why: `po-compile` needs the English table and fills untranslated keys with
 * English. For a project-only locale a Russian base is far more usable, and the
 * game still shows one coherent table. When the target PO is complete the
 * overlay equals a full translation, so the same command keeps working.
 *
 * Usage:
 *   node tools/po/compile_overlay.mjs --po po/be.po --base languages/ru.txt --out languages/be.txt
 *   node tools/po/compile_overlay.mjs --po po/be.po --base languages/ru.txt --dry
 */
import fs from "node:fs";
import path from "node:path";

const args = process.argv.slice(2);
const get = (name, fallback) => {
  const index = args.indexOf(`--${name}`);
  return index >= 0 ? args[index + 1] : fallback;
};

const poPath = get("po");
const basePath = get("base", "languages/ru.txt");
const outPath = get("out");
const dry = args.includes("--dry");

if (!poPath || !outPath) {
  console.error(
    "usage: compile_overlay.mjs --po <lang.po> --base <base.txt> --out <lang.txt>",
  );
  process.exit(2);
}

function unescape(value) {
  let result = "";
  for (let i = 0; i < value.length; i += 1) {
    if (value[i] !== "\\" || i + 1 >= value.length) {
      result += value[i];
      continue;
    }
    const next = value[i + 1];
    if (next === "n") result += "\n";
    else if (next === "r") result += "\r";
    else if (next === "t") result += "\t";
    else if (next === '"') result += '"';
    else if (next === "\\") result += "\\";
    else result += `\\${next}`;
    i += 1;
  }
  return result;
}

function field(block, name) {
  const match = block.match(new RegExp(`^${name} "(.*)"$`, "m"));
  return match ? unescape(match[1]) : null;
}

const poText = fs.readFileSync(poPath, "utf8").replace(/\r\n/g, "\n");
const translations = new Map();
for (const block of poText.split(/\n\s*\n/)) {
  const trimmed = block.trim();
  if (!trimmed.startsWith("#")) continue;
  const key = field(trimmed, "msgctxt");
  if (key === null) continue;
  const value = field(trimmed, "msgstr");
  if (value && value.trim()) translations.set(key, value);
}

const baseText = fs.readFileSync(basePath, "utf8").replace(/\r\n/g, "\n");
const lines = baseText.split("\n");
const out = [];
const seen = new Set();
let applied = 0;
let baseKeys = 0;

for (const line of lines) {
  if (!line || line.startsWith("#")) {
    out.push(line);
    continue;
  }
  const split = line.indexOf("=");
  if (split <= 0) {
    out.push(line);
    continue;
  }
  const key = line.slice(0, split);
  const value = line.slice(split + 1);
  baseKeys += 1;
  seen.add(key);
  const translated = translations.get(key);
  if (translated) {
    out.push(`${key}=${translated}`);
    applied += 1;
  } else {
    out.push(line);
  }
}

// Keys that exist only in the PO still belong in the table.
const extra = [...translations.keys()]
  .filter((key) => !seen.has(key))
  .sort((a, b) => a.localeCompare(b, "en"));
if (extra.length) {
  if (out.length && out[out.length - 1] !== "") out.push("");
  for (const key of extra) {
    out.push(`${key}=${translations.get(key)}`);
  }
}

const text = out.join("\n").replace(/\n{3,}/g, "\n\n");
const summary = {
  po: poPath,
  base: basePath,
  out: outPath,
  baseKeys,
  translatedInPo: translations.size,
  applied,
  extraKeys: extra.length,
  untranslated: baseKeys - applied,
};
console.log(JSON.stringify(summary, null, 2));

if (dry) process.exit(0);
fs.mkdirSync(path.dirname(path.resolve(outPath)), { recursive: true });
fs.writeFileSync(outPath, text.endsWith("\n") ? text : `${text}\n`, "utf8");
console.log(`wrote ${outPath}`);
