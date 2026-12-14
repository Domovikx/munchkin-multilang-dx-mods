#!/usr/bin/env node
/**
 * Merge translated batch POs into po/<lang>.po by msgctxt.
 * Dev-only helper. Translators never edit po/<lang>.po directly.
 *
 * Batches are per language: `tmp/batches/<lang>/*.po` (generated, gitignored).
 * layout is still accepted but only files named `<lang>_*.po` are merged, so
 * one language can never leak into another.
 *
 * Usage:
 *   node tools/po/merge_batches.mjs --base po/ru.po            # lang from file name
 *   node tools/po/merge_batches.mjs --base po/be.po --lang be
 *   node tools/po/merge_batches.mjs --dry
 */
import fs from "node:fs";
import path from "node:path";

const args = process.argv.slice(2);
const get = (name, fallback) => {
  const index = args.indexOf(`--${name}`);
  return index >= 0 ? args[index + 1] : fallback;
};
const basePath = get("base", "po/ru.po");
const outPath = get("out", basePath);
const lang = get("lang", path.basename(basePath).replace(/\.po$/i, ""));
const batchesRoot = get("batches", path.join("tmp", "batches"));
const batchesDir = fs.existsSync(path.join(batchesRoot, lang))
  ? path.join(batchesRoot, lang)
  : batchesRoot;
const dry = args.includes("--dry");

const source = fs.readFileSync(basePath, "utf8").replace(/\r\n/g, "\n");
const blocks = source
  .split(/\n\s*\n/)
  .map((block) => block.trim())
  .filter(Boolean);
const header = blocks.find(
  (block) => /^msgid ""$/m.test(block) && /^msgstr ""$/m.test(block),
);
const entries = blocks.filter(
  (block) => block !== header && /^msgctxt /m.test(block),
);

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

function escape(value) {
  return value
    .replace(/\\/g, "\\\\")
    .replace(/"/g, '\\"')
    .replace(/\r/g, "\\r")
    .replace(/\t/g, "\\t")
    .replace(/\n/g, "\\n");
}

function field(block, name) {
  const lines = block.split("\n");
  let collecting = false;
  let value = "";
  for (const line of lines) {
    if (!collecting && line.startsWith(`${name} "`)) {
      collecting = true;
      value += line.slice(name.length + 2, -1);
      continue;
    }
    if (collecting && line.startsWith('"')) {
      value += line.slice(1, -1);
      continue;
    }
    if (collecting) break;
  }
  return unescape(value);
}

function replaceMsgstr(block, value) {
  const lines = block.split("\n");
  const output = [];
  let skipping = false;
  for (const line of lines) {
    if (line.startsWith("msgstr ")) {
      output.push(`msgstr "${escape(value)}"`);
      skipping = true;
      continue;
    }
    if (skipping && line.startsWith('"')) continue;
    skipping = false;
    output.push(line);
  }
  return output.join("\n");
}

const translations = new Map();
const conflicts = [];
const batchFiles = fs
  .readdirSync(batchesDir)
  .filter((name) => name.endsWith(".po"))
  .filter((name) => {
    // Nested layout: the folder already selects the language. Flat layout: the
    // file name must carry it, otherwise `ru` would swallow `be` batches.
    if (batchesDir !== batchesRoot) return true;
    return name.startsWith(`${lang}_`);
  })
  .sort();
const skippedBatches = fs
  .readdirSync(batchesDir)
  .filter((name) => name.endsWith(".po") && !batchFiles.includes(name));
if (skippedBatches.length) {
  console.log(
    `skipped ${skippedBatches.length} batch file(s) of another language in ${batchesDir}`,
  );
}
for (const file of batchFiles) {
  const text = fs
    .readFileSync(path.join(batchesDir, file), "utf8")
    .replace(/\r\n/g, "\n");
  for (const block of text
    .split(/\n\s*\n/)
    .map((item) => item.trim())
    .filter(Boolean)) {
    if (!/^msgctxt /m.test(block)) continue;
    const key = field(block, "msgctxt");
    const value = field(block, "msgstr");
    if (!value.trim()) continue;
    if (translations.has(key) && translations.get(key) !== value) {
      conflicts.push({ key, files: [translations.get(key), value] });
    }
    translations.set(key, value);
  }
}

let filled = 0;
const merged = entries.map((block) => {
  const key = field(block, "msgctxt");
  const value = translations.get(key);
  if (value) {
    filled += 1;
    return replaceMsgstr(block, value);
  }
  return block;
});

console.log(`base entries: ${entries.length}`);
console.log(`translated: ${filled}`);
console.log(`missing: ${entries.length - filled}`);
console.log(`batch values: ${translations.size}`);
if (conflicts.length) {
  console.log(`conflicts: ${conflicts.length}`);
  for (const conflict of conflicts.slice(0, 10))
    console.log(JSON.stringify(conflict));
}
if (dry) process.exit(0);

const body = `${header ?? 'msgid ""\nmsgstr ""'}\n\n${merged.join("\n\n")}\n`;
const part = `${outPath}.part`;
fs.mkdirSync(path.dirname(outPath), { recursive: true });
fs.writeFileSync(part, body, "utf8");
fs.renameSync(part, outPath);
console.log(`wrote ${outPath}`);
