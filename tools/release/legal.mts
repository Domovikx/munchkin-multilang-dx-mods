#!/usr/bin/env node
/**
 * Legal gate for release / Pages publication.
 *
 * The owner's decision lives in `EULA-RISK.md` as an explicit line:
 *
 *   2026-12-16 — GO — DomovikX
 *   2026-12-16 — NO-GO — DomovikX
 *   2026-12-16 — PENDING — DomovikX
 *
 * Only a `GO` line with a date and a decision maker allows publication.
 * Any missing/legacy status (for example `- **Decision:** PENDING OWNER`)
 * blocks publication. If several decision lines exist, the LAST one wins
 * (append a new line when the decision changes).
 *
 * CLI:
 *   node tools/release/legal.mts [--file EULA-RISK.md] [--require-go] [--json]
 */
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

export type LegalStatus = "GO" | "PENDING" | "NO-GO" | "MISSING";

export interface LegalDecision {
  readonly status: LegalStatus;
  readonly date: string | null;
  readonly who: string | null;
  /** 1-based line number of the decision line in the file, if any. */
  readonly line: number | null;
  /** Raw decision line, if any. */
  readonly raw: string | null;
}

export interface LegalGateResult {
  readonly ok: boolean;
  readonly decision: LegalDecision;
  readonly message: string;
}

const DECISION_RE =
  /^(\d{4}-\d{2}-\d{2})\s*[—–-]\s*(NO-GO|NO GO|PENDING|GO)\b(?:\s*[—–-]\s*(.*?))?\s*$/i;

function normalizeStatus(value: string): "GO" | "PENDING" | "NO-GO" {
  const upper = value.toUpperCase().replace(/\s+/g, "-");
  if (upper === "NO-GO") return "NO-GO";
  if (upper === "PENDING") return "PENDING";
  return "GO";
}

function isValidDate(value: string): boolean {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(value)) return false;
  const date = new Date(`${value}T00:00:00Z`);
  return (
    !Number.isNaN(date.getTime()) && date.toISOString().slice(0, 10) === value
  );
}

/**
 * Parse the last explicit decision line from a markdown document.
 * Legacy free-form status text (`Decision: PENDING OWNER`) is intentionally
 * NOT accepted as a GO; it results in `MISSING`.
 */
export function parseLegalDecision(markdown: string): LegalDecision {
  let found: LegalDecision | null = null;
  const lines = markdown.replace(/\r\n/g, "\n").split("\n");
  for (let index = 0; index < lines.length; index += 1) {
    const raw = lines[index]?.trim() ?? "";
    const match = DECISION_RE.exec(raw);
    if (!match) continue;
    const date = match[1] ?? "";
    const status = normalizeStatus(match[2] ?? "");
    const who = (match[3] ?? "").trim();
    if (!isValidDate(date)) continue;
    found = {
      status,
      date,
      who: who.length > 0 ? who : null,
      line: index + 1,
      raw,
    };
  }
  return (
    found ?? {
      status: "MISSING",
      date: null,
      who: null,
      line: null,
      raw: null,
    }
  );
}

export function evaluateLegalGate(markdown: string): LegalGateResult {
  const decision = parseLegalDecision(markdown);
  if (decision.status === "GO") {
    if (!decision.who) {
      return {
        ok: false,
        decision,
        message:
          "Legal gate blocked: GO line has no decision maker (expected `YYYY-MM-DD — GO — <who>`).",
      };
    }
    return {
      ok: true,
      decision,
      message: `Legal gate GO: ${decision.date} — ${decision.who}`,
    };
  }
  if (decision.status === "NO-GO" || decision.status === "PENDING") {
    return {
      ok: false,
      decision,
      message: `Legal gate blocked: EULA-RISK.md decision is ${decision.status}${
        decision.date ? ` (${decision.date})` : ""
      }. Publication is forbidden until the owner records \`YYYY-MM-DD — GO — <who>\`.`,
    };
  }
  return {
    ok: false,
    decision,
    message:
      "Legal gate blocked: no decision line found in EULA-RISK.md (expected `YYYY-MM-DD — GO — <who>`).",
  };
}

export function checkLegalFile(file: string): LegalGateResult {
  if (!fs.existsSync(file)) {
    return {
      ok: false,
      decision: {
        status: "MISSING",
        date: null,
        who: null,
        line: null,
        raw: null,
      },
      message: `Legal gate blocked: EULA-RISK.md not found at ${file}.`,
    };
  }
  return evaluateLegalGate(fs.readFileSync(file, "utf8"));
}

interface CliOptions {
  readonly file: string;
  readonly requireGo: boolean;
  readonly json: boolean;
}

function parseCli(argv: string[]): CliOptions | string {
  const root = path.resolve(
    path.dirname(fileURLToPath(import.meta.url)),
    "..",
    "..",
  );
  let file = path.join(root, "EULA-RISK.md");
  let requireGo = false;
  let json = false;
  for (let i = 0; i < argv.length; i += 1) {
    const arg = argv[i];
    if (arg === "--file") {
      const value = argv[++i];
      if (!value) return "--file requires a path";
      file = path.resolve(value);
    } else if (arg === "--require-go" || arg === "--check") {
      requireGo = true;
    } else if (arg === "--json") {
      json = true;
    } else if (arg === "--help" || arg === "-h") {
      return "help";
    } else {
      return `unknown argument: ${arg}`;
    }
  }
  return { file, requireGo, json };
}

function main(argv: string[]): number {
  const parsed = parseCli(argv);
  if (typeof parsed === "string") {
    if (parsed === "help") {
      console.log(
        "usage: legal.mts [--file EULA-RISK.md] [--require-go] [--json]",
      );
      return 0;
    }
    console.error(parsed);
    return 2;
  }
  const result = checkLegalFile(parsed.file);
  if (parsed.json) {
    console.log(JSON.stringify(result, null, 2));
  } else {
    const label = result.ok ? "GO" : "BLOCKED";
    console.log(`${result.message} [${label}]`);
  }
  if (result.ok) return 0;
  // Without --require-go the command reports status but still succeeds only
  // for GO; publication gates always require GO.
  return 1;
}

if (
  process.argv[1] &&
  path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)
) {
  process.exitCode = main(process.argv.slice(2));
}
