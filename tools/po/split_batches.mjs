#!/usr/bin/env node
/**
 * Split a POT into per-batch PO files for translators.
 * Dev-only helper. It does not translate anything; it only copies entries and
 * replaces msgstr with "".
 *
 * Usage:
 *   node tools/po/split_batches.mjs --pot po/template.pot --lang ru
 *   # -> po/batches/ru/ru_*.po (one folder per language)
 *   node tools/po/split_batches.mjs --pot po/template.pot --dry
 */
import fs from "node:fs";
import path from "node:path";

const args = process.argv.slice(2);
const get = (name, fallback) => {
  const index = args.indexOf(`--${name}`);
  return index >= 0 ? args[index + 1] : fallback;
};
const potPath = get("pot", "po/template.pot");
const lang = get("lang", "ru");
const outDir = get("out", path.join("po", "batches", lang));
const maxEntries = Number(get("max-entries", "0"));
const dry = args.includes("--dry");

if (!fs.existsSync(potPath)) {
  console.error(`POT not found: ${potPath}`);
  process.exit(1);
}

const source = fs.readFileSync(potPath, "utf8").replace(/\r\n/g, "\n");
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

function field(block, name) {
  const escaped = name.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
  const match = block.match(new RegExp(`^#\\. ${escaped}: (.*)$`, "m"));
  return match ? match[1].trim() : "";
}

function msgctxt(block) {
  const match = block.match(/^msgctxt "(.*)"$/m);
  if (!match) return "";
  return match[1].replace(/\\"/g, '"').replace(/\\\\/g, "\\");
}

function withoutMsgstr(block) {
  const lines = block.split("\n");
  const output = [];
  let skipping = false;
  for (const line of lines) {
    if (line.startsWith("msgstr ")) {
      output.push('msgstr ""');
      skipping = true;
      continue;
    }
    if (skipping && line.startsWith('"')) continue;
    skipping = false;
    output.push(line);
  }
  return output.join("\n");
}

function pick(entry) {
  const key = field(entry, "key") || msgctxt(entry);
  const prefix = (name) => `${lang}_${name}`;
  const category = field(entry, "category").toLowerCase();
  const dlc = field(entry, "dlc").toLowerCase();

  if (key.startsWith("eula.") || category === "eula") return null;

  if (
    category === "cards" ||
    /^(base|unnaturalaxe|clericalerrors|pixelsandpaperpromos|pathfinder)\./.test(
      key,
    )
  ) {
    if (key.startsWith("base.") || key.startsWith("unnaturalaxe."))
      return prefix("cards_a");
    return prefix("cards_b");
  }
  if (category === "messages" || /^(kin|log|ai|dialogmessages)\./.test(key)) {
    return prefix(key.startsWith("kin.") ? "messages_a" : "messages_b");
  }
  if (
    category === "tutorial" ||
    category === "rules" ||
    /^(t1|t2|rules)\./.test(key)
  ) {
    return prefix("tutorial_rules");
  }
  if (
    category === "ui" ||
    category === "terms" ||
    /^(button|settings|multiplayer|marketing|prompt|card)\./.test(key)
  ) {
    return prefix("ui");
  }
  return prefix("misc");
}

const buckets = new Map();
for (const entry of entries) {
  const bucket = pick(entry);
  if (!bucket) continue;
  if (!buckets.has(bucket)) buckets.set(bucket, []);
  buckets.get(bucket).push(withoutMsgstr(entry));
}

const headerText =
  header ?? 'msgid ""\nmsgstr ""\n"Content-Type: text/plain; charset=UTF-8\\n"';
const summary = [];
for (const [name, bucketEntries] of [...buckets.entries()].sort()) {
  const chunks =
    maxEntries > 0 && bucketEntries.length > maxEntries
      ? Array.from(
          { length: Math.ceil(bucketEntries.length / maxEntries) },
          (_, index) =>
            bucketEntries.slice(index * maxEntries, (index + 1) * maxEntries),
        )
      : [bucketEntries];

  chunks.forEach((chunk, index) => {
    const chunkName = chunks.length > 1 ? `${name}_${index + 1}` : name;
    summary.push(`${chunkName}: ${chunk.length}`);
    if (dry) return;
    const target = path.join(outDir, `${chunkName}.po`);
    fs.mkdirSync(path.dirname(target), { recursive: true });
    const body = `${headerText}\n\n${chunk.join("\n\n")}\n`;
    fs.writeFileSync(target, body, "utf8");
    console.log(`wrote ${target} (${chunk.length} entries, lang=${lang})`);
  });
}

console.log(
  `POT entries: ${entries.length}; batches: ${buckets.size}; lang: ${lang}`,
);
console.log(summary.join("\n"));
