import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import test from "node:test";
import { fileURLToPath } from "node:url";
import {
  checkLegalFile,
  evaluateLegalGate,
  parseLegalDecision,
} from "./legal.mts";

const HERE = path.dirname(fileURLToPath(import.meta.url));
const SCRIPT = path.join(HERE, "legal.mts");

test("parseLegalDecision accepts the canonical GO line", () => {
  const decision = parseLegalDecision(
    "# EULA\n\n- **Decision:** PENDING OWNER (go / no-go).\n\n## History\n\n2026-12-16 — GO — DomovikX\n",
  );
  assert.equal(decision.status, "GO");
  assert.equal(decision.date, "2026-12-16");
  assert.equal(decision.who, "DomovikX");
});

test("parseLegalDecision handles PENDING and NO-GO and last line wins", () => {
  const pending = parseLegalDecision("2026-12-15 — PENDING — owner\n");
  assert.equal(pending.status, "PENDING");
  const noGo = parseLegalDecision("2026-12-15 — NO-GO — owner\n");
  assert.equal(noGo.status, "NO-GO");
  const changed = parseLegalDecision(
    "2026-12-15 — PENDING — owner\n2026-12-16 — GO — owner\n",
  );
  assert.equal(changed.status, "GO");
  const revoked = parseLegalDecision(
    "2026-12-16 — GO — owner\n2026-12-17 — NO-GO — owner\n",
  );
  assert.equal(revoked.status, "NO-GO");
});

test("evaluateLegalGate blocks missing, legacy, PENDING, NO-GO and GO without who", () => {
  assert.equal(evaluateLegalGate("- **Decision:** GO\n").ok, false);
  assert.equal(evaluateLegalGate("").ok, false);
  assert.equal(evaluateLegalGate("2026-12-16 — PENDING — o").ok, false);
  assert.equal(evaluateLegalGate("2026-12-16 — NO-GO — o").ok, false);
  assert.equal(evaluateLegalGate("2026-12-16 — GO —").ok, false);
  const go = evaluateLegalGate("2026-12-16 — GO — DomovikX");
  assert.equal(go.ok, true);
  assert.match(go.message, /GO/);
});

test("evaluateLegalGate ignores invalid dates", () => {
  const decision = parseLegalDecision("2026-02-30 — GO — owner\n");
  assert.equal(decision.status, "MISSING");
});

test("checkLegalFile reads a temp EULA-RISK fixture", () => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), "mlx-legal-"));
  try {
    const file = path.join(dir, "EULA-RISK.md");
    fs.writeFileSync(file, "2026-12-16 — GO — Fixture Owner\n", "utf8");
    assert.equal(checkLegalFile(file).ok, true);
    fs.writeFileSync(file, "2026-12-16 — NO-GO — Fixture Owner\n", "utf8");
    assert.equal(checkLegalFile(file).ok, false);
    assert.equal(checkLegalFile(path.join(dir, "absent.md")).ok, false);
  } finally {
    fs.rmSync(dir, { recursive: true, force: true });
  }
});

test("legal.mts CLI exits 0 only for GO", () => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), "mlx-legal-cli-"));
  try {
    const file = path.join(dir, "EULA-RISK.md");
    fs.writeFileSync(file, "2026-12-16 — PENDING — Fixture Owner\n", "utf8");
    const pending = spawnSync(
      process.execPath,
      [SCRIPT, "--file", file, "--require-go"],
      { encoding: "utf8" },
    );
    assert.notEqual(pending.status, 0);
    fs.writeFileSync(file, "2026-12-16 — GO — Fixture Owner\n", "utf8");
    const go = spawnSync(process.execPath, [SCRIPT, "--file", file, "--json"], {
      encoding: "utf8",
    });
    assert.equal(go.status, 0);
    assert.match(go.stdout, /"status": "GO"/);
  } finally {
    fs.rmSync(dir, { recursive: true, force: true });
  }
});
