#!/usr/bin/env node
/**
 * Language + flag registry: list and consistency check.
 *
 * The data lives in `packages/core/src/languages.mts` (`LANGUAGE_REGISTRY`);
 * this tool only reads it. It is a dry check by default: nothing is written.
 *
 * Usage:
 *   node tools/i18n/languages.mts            # check (dry)
 *   node tools/i18n/languages.mts --list     # table for humans
 *   node tools/i18n/languages.mts --json     # machine-readable
 *   node tools/i18n/languages.mts --dry      # explicit no-op (default anyway)
 */
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { LANGUAGE_REGISTRY } from "../../packages/core/src/languages.mts";

const ROOT = path.resolve(
  path.dirname(fileURLToPath(import.meta.url)),
  "..",
  "..",
);
const args = process.argv.slice(2);
const has = (flag: string): boolean => args.includes(flag);

interface Problem {
  level: "error" | "warn";
  message: string;
}

const problems: Problem[] = [];

function check(): void {
  const codes = LANGUAGE_REGISTRY.map((entry) => entry.code);
  const unique = new Set(codes);
  if (unique.size !== codes.length) {
    problems.push({ level: "error", message: "duplicate language codes" });
  }
  if (LANGUAGE_REGISTRY.length !== 23) {
    problems.push({
      level: "warn",
      message: `registry has ${LANGUAGE_REGISTRY.length} entries, expected 23`,
    });
  }

  const priorities = LANGUAGE_REGISTRY.map((entry) => entry.priority)
    .filter((value) => value > 0)
    .sort((a, b) => a - b);
  priorities.forEach((value, index) => {
    if (value !== index + 1) {
      problems.push({
        level: "error",
        message: `priority gaps: expected ${index + 1}, got ${value}`,
      });
    }
  });

  const referenced = new Set<string>();
  for (const entry of LANGUAGE_REGISTRY) {
    const file = path.join(ROOT, entry.flag);
    referenced.add(path.resolve(file));
    if (!fs.existsSync(file)) {
      problems.push({
        level: "error",
        message: `${entry.code}: missing flag ${entry.flag}`,
      });
    }
    if (entry.stage === "candidate" && entry.priority !== 0) {
      problems.push({
        level: "error",
        message: `${entry.code}: candidate must not be in the work queue`,
      });
    }
  }

  const flagDir = path.join(ROOT, "assets", "flags");
  if (fs.existsSync(flagDir)) {
    for (const name of fs.readdirSync(flagDir)) {
      if (!name.endsWith(".svg")) continue;
      const file = path.resolve(flagDir, name);
      if (!referenced.has(file)) {
        problems.push({
          level: "warn",
          message: `orphan flag: assets/flags/${name}`,
        });
      }
    }
  }
}

function printList(): void {
  console.log(
    "code".padEnd(7) +
      "native".padEnd(22) +
      "script".padEnd(12) +
      "stage".padEnd(13) +
      "prio".padStart(4) +
      "  flag",
  );
  for (const entry of LANGUAGE_REGISTRY) {
    console.log(
      entry.code.padEnd(7) +
        entry.nativeLabel.padEnd(22) +
        entry.script.padEnd(12) +
        entry.stage.padEnd(13) +
        String(entry.priority).padStart(4) +
        `  ${entry.flag}`,
    );
  }
}

check();

if (has("--json")) {
  console.log(
    JSON.stringify(
      {
        languages: LANGUAGE_REGISTRY,
        problems,
        ok: problems.every((problem) => problem.level !== "error"),
      },
      null,
      2,
    ),
  );
} else if (has("--list")) {
  printList();
  console.log(`\n${LANGUAGE_REGISTRY.length} languages.`);
} else {
  for (const problem of problems) {
    console.log(
      `${problem.level === "error" ? "FAIL" : "warn"} ${problem.message}`,
    );
  }
  const errors = problems.filter((problem) => problem.level === "error").length;
  console.log(
    errors === 0
      ? `OK: ${LANGUAGE_REGISTRY.length} languages, flags present, priorities 1..${Math.max(...LANGUAGE_REGISTRY.map((entry) => entry.priority))}`
      : `FAIL: ${errors} error(s)`,
  );
}

if (has("--apply")) {
  console.log("no mutating actions are implemented; --apply is a no-op");
}

process.exitCode = problems.some((problem) => problem.level === "error")
  ? 1
  : 0;
