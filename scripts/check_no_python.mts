#!/usr/bin/env node
/**
 * Guard: Python is technical debt (see AGENTS.md).
 *
 * The project language is Rust or TypeScript. A `.py` file may exist only when
 * there is no mature Rust/TS equivalent and the owner agreed to it. Every such
 * file must be listed in ALLOW below with the reason; anything else fails.
 *
 * Usage: npm run check:no-python
 */
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");

/** Relative paths (posix) of the only allowed Python files and why. */
const ALLOW = new Map<string, string>();

const SKIP_DIRS = new Set([
  ".git",
  "node_modules",
  "target",
  "tmp",
  "dist",
  "build",
  ".venv",
  "venv",
  "__pycache__",
]);

function walk(dir: string, out: string[]): void {
  for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
    if (entry.isDirectory()) {
      if (SKIP_DIRS.has(entry.name)) continue;
      walk(path.join(dir, entry.name), out);
      continue;
    }
    if (entry.isFile() && entry.name.toLowerCase().endsWith(".py")) {
      out.push(path.join(dir, entry.name));
    }
  }
}

const found: string[] = [];
walk(ROOT, found);

const relative = found
  .map((file) => path.relative(ROOT, file).split(path.sep).join("/"))
  .sort();

const violations = relative.filter((file) => !ALLOW.has(file));
const stale = [...ALLOW.keys()].filter((file) => !relative.includes(file));

for (const file of relative) {
  const reason = ALLOW.get(file);
  console.log(
    reason ? `  allowed  ${file}\n           ${reason}` : `  violates ${file}`,
  );
}

if (stale.length > 0) {
  console.log("");
  for (const file of stale) {
    console.log(`  stale allowlist entry (file is gone): ${file}`);
  }
  console.log("Remove the entry from scripts/check_no_python.mts.");
  process.exit(1);
}

if (violations.length > 0) {
  console.error(
    `\nFAIL: ${violations.length} Python file(s) outside the allowlist.`,
  );
  console.error(
    "Fix: write it in TypeScript or Rust. If Python is physically unavoidable,",
  );
  console.error(
    "ask the owner, then add the file and a reason to scripts/check_no_python.mts.",
  );
  process.exit(1);
}

console.log(`\nOK: no Python outside the allowlist (${ALLOW.size} allowed).`);
