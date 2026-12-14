#!/usr/bin/env node
/**
 * Compile PO translations into release tables (`key=translation`).
 *
 * PO is the source of truth; tables are build artifacts and are NOT committed
 * (see AGENTS.md). Output goes to `dist/languages/`, which is the `languages/`
 * folder of the installed mod.
 *
 * Rules:
 * - every `po/<lang>.po` is compiled against an English base built from
 *   `po/template.pot` (no game files needed);
 * - languages in OVERLAY are project-only locales without a game table: they
 *   are laid over the Russian table, so untranslated lines stay Russian
 *   instead of showing raw keys (`be` today).
 *
 * Usage:
 *   node tools/build/compile_languages.mts
 *   node tools/build/compile_languages.mts --out dist/languages
 *   node tools/build/compile_languages.mts --lang ru
 */
import { execFileSync } from "node:child_process";
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

const ROOT = path.resolve(
  path.dirname(fileURLToPath(import.meta.url)),
  "..",
  "..",
);
const PO_DIR = path.join(ROOT, "po");
const TEMPLATE = path.join(PO_DIR, "template.pot");
const WORK = path.join(ROOT, "tmp", "build");
const BASE = path.join(WORK, "base-en.txt");

/** Locales the game does not ship at all: overlay on top of the Russian table. */
const OVERLAY = new Map<string, string>([["be", "ru"]]);

function main(argv: string[]): number {
  let outDir = path.join(ROOT, "dist", "languages");
  let only: string | undefined;

  for (let i = 0; i < argv.length; i += 1) {
    const arg = argv[i];
    if (arg === "--out") outDir = path.resolve(argv[++i] ?? outDir);
    else if (arg === "--lang") only = argv[++i];
    else if (arg === "--help" || arg === "-h") {
      console.log("usage: compile_languages.mts [--out <dir>] [--lang <code>]");
      return 0;
    } else {
      console.error(`unknown argument: ${arg}`);
      return 2;
    }
  }

  if (!fs.existsSync(TEMPLATE)) {
    console.error(`template not found: ${TEMPLATE}`);
    return 2;
  }

  // English base: same key order and text as the POT, without game files.
  const baseLines = ["#_=_"];
  const pot = fs.readFileSync(TEMPLATE, "utf8").replace(/\r\n/g, "\n");
  for (const block of pot.split(/\n\s*\n/)) {
    const key = /^msgctxt "(.*)"$/m.exec(block)?.[1];
    const msgid = /^msgid "(.*)"$/m.exec(block)?.[1];
    if (!key || msgid === undefined || msgid === "") continue;
    baseLines.push(`${key}=${msgid.replace(/\\"/g, '"')}`);
  }
  fs.mkdirSync(WORK, { recursive: true });
  fs.writeFileSync(BASE, `${baseLines.join("\n")}\n`, "utf8");

  const poFiles = fs
    .readdirSync(PO_DIR)
    .filter((name) => name.endsWith(".po"))
    .map((name) => ({ code: name.slice(0, -3), file: path.join(PO_DIR, name) }))
    .filter(({ code }) => !only || code === only)
    .sort((a, b) => a.code.localeCompare(b.code));

  if (poFiles.length === 0) {
    console.error(only ? `no po/${only}.po` : "no .po files in po/");
    return 2;
  }

  fs.mkdirSync(outDir, { recursive: true });
  const compiled = new Map<string, string>();

  // Languages the game ships: plain compile (English fallback is never emitted
  // because empty msgstr entries are skipped by po-compile).
  for (const { code, file } of poFiles) {
    if (OVERLAY.has(code)) continue;
    const target = path.join(outDir, `${code}.txt`);
    execFileSync(
      "cargo",
      [
        "run",
        "-q",
        "-p",
        "mlx-cli",
        "--",
        "po-compile",
        file,
        "--base",
        BASE,
        "--out",
        target,
      ],
      { cwd: ROOT, stdio: "pipe" },
    );
    compiled.set(code, target);
    report(code, target);
  }

  // Project-only locales: overlay on a compiled base (Russian today). The base
  // must be compiled too, even with --lang <project-only>.
  for (const [code, baseCode] of OVERLAY) {
    const po = path.join(PO_DIR, `${code}.po`);
    if (!fs.existsSync(po)) continue;
    if (only && only !== code) continue;

    let baseTable =
      compiled.get(baseCode) ?? path.join(outDir, `${baseCode}.txt`);
    if (!fs.existsSync(baseTable)) {
      baseTable = path.join(outDir, `${baseCode}.txt`);
      execFileSync(
        "cargo",
        [
          "run",
          "-q",
          "-p",
          "mlx-cli",
          "--",
          "po-compile",
          path.join(PO_DIR, `${baseCode}.po`),
          "--base",
          BASE,
          "--out",
          baseTable,
        ],
        { cwd: ROOT, stdio: "pipe" },
      );
      compiled.set(baseCode, baseTable);
      report(baseCode, baseTable);
    }

    const target = path.join(outDir, `${code}.txt`);
    execFileSync(
      "node",
      [
        path.join(ROOT, "tools", "po", "compile_overlay.mjs"),
        "--po",
        po,
        "--base",
        baseTable,
        "--out",
        target,
      ],
      { cwd: ROOT, stdio: "pipe" },
    );
    report(`${code} (overlay ${baseCode})`, target);
  }

  return 0;
}

function report(label: string, file: string): void {
  const lines = fs
    .readFileSync(file, "utf8")
    .split("\n")
    .filter(Boolean).length;
  console.log(`${label}: ${path.relative(ROOT, file)} (${lines} lines)`);
}

process.exitCode = main(process.argv.slice(2));
