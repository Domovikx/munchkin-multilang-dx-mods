#!/usr/bin/env node
/**
 * Normalize malformed escapes in PO `msgstr` fields (double-escaped `\n`,
 * literal `\t`, over-escaped quotes).
 *
 * Only escape runs are rewritten; translations and `msgid`/comments stay
 * byte-for-byte. Writes are atomic (`.part` -> rename).
 *
 * Usage:
 *   node tools/po/normalize_escapes.mts                 # all po/*.po
 *   node tools/po/normalize_escapes.mts --check         # exit 1 if any need it
 *   node tools/po/normalize_escapes.mts --dry po/pl.po
 */
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { normalizePoText } from "./po_escapes.mts";

const ROOT = path.resolve(
  path.dirname(fileURLToPath(import.meta.url)),
  "..",
  "..",
);

function main(argv: string[]): number {
  const check = argv.includes("--check");
  const dry = argv.includes("--dry");
  const explicit = argv.filter((arg) => !arg.startsWith("--"));
  const files =
    explicit.length > 0
      ? explicit.map((file) => path.resolve(file))
      : fs
          .readdirSync(path.join(ROOT, "po"))
          .filter((name) => name.endsWith(".po"))
          .sort()
          .map((name) => path.join(ROOT, "po", name));

  let total = 0;
  for (const file of files) {
    if (!fs.existsSync(file)) {
      console.error(`missing: ${file}`);
      return 2;
    }
    const original = fs.readFileSync(file, "utf8");
    const { text, changed } = normalizePoText(original);
    if (changed === 0) continue;
    total += changed;
    console.log(
      `${path.relative(ROOT, file)}: ${changed} msgstr field(s) normalized`,
    );
    if (!check && !dry) {
      const temp = `${file}.part`;
      fs.writeFileSync(temp, text, "utf8");
      fs.renameSync(temp, file);
    }
  }
  console.log(
    total === 0
      ? "escapes: already canonical"
      : check
        ? `escapes: ${total} field(s) need normalization`
        : `escapes: ${total} field(s) normalized${dry ? " (dry-run)" : ""}`,
  );
  return check && total > 0 ? 1 : 0;
}

process.exitCode = main(process.argv.slice(2));
