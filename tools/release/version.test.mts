import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import path from "node:path";
import test from "node:test";
import { fileURLToPath } from "node:url";
import {
  makeFixture,
  TEST_TAG,
  TEST_VERSION,
  writeFixtureFile,
} from "./test_support.mts";
import {
  checkVersion,
  parseTag,
  semverFromTag,
  tagFromDate,
  tagFromVersion,
  VERSION_SOURCES,
} from "./version.mts";

const HERE = path.dirname(fileURLToPath(import.meta.url));
const SCRIPT = path.join(HERE, "version.mts");

test("tag normalization is canonical, reversible and strict", () => {
  assert.equal(parseTag(TEST_TAG)?.version, TEST_VERSION);
  assert.equal(semverFromTag(TEST_TAG), TEST_VERSION);
  assert.equal(tagFromVersion(TEST_VERSION), TEST_TAG);
  assert.equal(tagFromVersion(TEST_TAG), TEST_TAG);
  assert.equal(tagFromVersion("0.1.0"), null);
  assert.equal(parseTag("v2026.12.15-0930")?.version, "2026.12.15-t0930");
  assert.equal(tagFromVersion("2026.12.15-t0930"), "v2026.12.15-0930");
  assert.equal(parseTag("v2026.13.01-1000"), null);
  assert.equal(parseTag("v2026.02.30-1000"), null);
  assert.equal(parseTag("v2026.12.15-2460"), null);
  assert.equal(parseTag("2026.12.15-1430"), null);
  assert.equal(
    tagFromDate(new Date("2026-12-15T14:30:59Z")),
    "v2026.12.15-1430",
  );
  assert.ok(
    VERSION_SOURCES.some(
      (source) => source.file === "apps/site/package.json" && source.optional,
    ),
  );
});

test("checkVersion passes on coherent fixture and reports missing optional site", () => {
  const fixture = makeFixture();
  try {
    const result = checkVersion({ root: fixture.root, expectedTag: TEST_TAG });
    assert.equal(result.ok, true, result.errors.join("\n"));
    assert.equal(result.expectedVersion, TEST_VERSION);
    assert.ok(result.skipped.includes("apps/site/package.json"));
    assert.ok(
      result.checks.every(
        (check) => check.status === "ok" || check.status === "skipped",
      ),
    );
  } finally {
    fixture.cleanup();
  }
});

test("checkVersion accepts the site package when present", () => {
  const fixture = makeFixture({ withSite: true });
  try {
    const result = checkVersion({ root: fixture.root, expectedTag: TEST_TAG });
    assert.equal(result.ok, true, result.errors.join("\n"));
    assert.equal(result.skipped.length, 0);
  } finally {
    fixture.cleanup();
  }
});

test("checkVersion fails on a single corrupted source (tauri.conf.json)", () => {
  const fixture = makeFixture();
  try {
    writeFixtureFile(
      fixture.root,
      "apps/manager/src-tauri/tauri.conf.json",
      JSON.stringify({ productName: "Manager", version: "0.1.0" }),
    );
    const result = checkVersion({ root: fixture.root, expectedTag: TEST_TAG });
    assert.equal(result.ok, false);
    assert.ok(result.errors.some((line) => line.includes("tauri.conf.json")));
  } finally {
    fixture.cleanup();
  }
});

test("checkVersion fails on Cargo.lock mismatch and missing required file", () => {
  const fixture = makeFixture();
  try {
    writeFixtureFile(
      fixture.root,
      "Cargo.lock",
      'version = 4\n\n[[package]]\nname = "mlx-l10n"\nversion = "0.1.0"\n\n[[package]]\nname = "mlx-cli"\nversion = "0.1.0"\n',
    );
    const lockResult = checkVersion({
      root: fixture.root,
      expectedTag: TEST_TAG,
    });
    assert.equal(lockResult.ok, false);
    assert.ok(lockResult.errors.some((line) => line.includes("Cargo.lock")));

    writeFixtureFile(
      fixture.root,
      "apps/manager/package.json",
      JSON.stringify({ name: "manager", version: TEST_VERSION }),
    );
    const removed = spawnSync(
      process.execPath,
      [
        "-e",
        `require('fs').unlinkSync(${JSON.stringify(path.join(fixture.root, "apps/manager/src-tauri/tauri.conf.json"))})`,
      ],
      { encoding: "utf8" },
    );
    assert.equal(removed.status, 0);
    const missingResult = checkVersion({
      root: fixture.root,
      expectedTag: TEST_TAG,
    });
    assert.equal(missingResult.ok, false);
    assert.ok(
      missingResult.errors.some((line) => line.includes("tauri.conf.json")),
    );
  } finally {
    fixture.cleanup();
  }
});

test("checkVersion rejects invalid expected tag and checks manifest tag", () => {
  const fixture = makeFixture();
  try {
    const bad = checkVersion({ root: fixture.root, expectedTag: "v1.2.3" });
    assert.equal(bad.ok, false);
    assert.ok(bad.errors[0]?.includes("invalid tag"));

    const manifest = path.join(fixture.root, "manifest.json");
    writeFixtureFile(
      fixture.root,
      "manifest.json",
      JSON.stringify({ tag: TEST_TAG }),
    );
    const good = checkVersion({
      root: fixture.root,
      expectedTag: TEST_TAG,
      manifestPath: manifest,
    });
    assert.equal(good.ok, true, good.errors.join("\n"));

    writeFixtureFile(
      fixture.root,
      "manifest.json",
      JSON.stringify({ tag: "v2026.12.16-0000" }),
    );
    const wrong = checkVersion({
      root: fixture.root,
      expectedTag: TEST_TAG,
      manifestPath: manifest,
    });
    assert.equal(wrong.ok, false);
  } finally {
    fixture.cleanup();
  }
});

test("version.mts CLI exits 0 on matching fixture and 1 on mismatch", () => {
  const fixture = makeFixture();
  try {
    const good = spawnSync(
      process.execPath,
      [SCRIPT, "--expect", TEST_TAG, "--root", fixture.root],
      { encoding: "utf8" },
    );
    assert.equal(good.status, 0, good.stderr + good.stdout);
    assert.match(good.stdout, /OK/);

    writeFixtureFile(
      fixture.root,
      "package.json",
      JSON.stringify({ name: "fixture", version: "0.1.0" }),
    );
    const bad = spawnSync(
      process.execPath,
      [SCRIPT, "--expect", TEST_TAG, "--root", fixture.root, "--json"],
      { encoding: "utf8" },
    );
    assert.equal(bad.status, 1);
    const parsed = JSON.parse(bad.stdout) as { ok: boolean; errors: string[] };
    assert.equal(parsed.ok, false);
    assert.ok(parsed.errors.length > 0);
  } finally {
    fixture.cleanup();
  }
});
