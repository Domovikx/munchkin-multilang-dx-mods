import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import test from "node:test";
import {
  parseSevenZipList,
  runRelease,
  validateArchiveEntries,
  validateReleaseArchive,
  type BuildReleaseOptions,
} from "./build_release.mts";
import {
  MANIFEST_NAME,
  MAIN_ARCHIVE_NAME,
  SHA256SUMS_NAME,
  parseManifest,
  sha256File,
  validateManifest,
} from "./manifest.mts";
import {
  FakeArchiver,
  FakeRunner,
  makeFixture,
  TEST_TAG,
  writeFixtureFile,
  type Fixture,
} from "./test_support.mts";

const MANAGER_ASSET = `MunchkinMultilang-Manager-${TEST_TAG}.exe`;

function stagingDir(fixture: Fixture): string {
  return path.join(fixture.root, "dist", "release", TEST_TAG);
}

type DryOverrides = Omit<Partial<BuildReleaseOptions>, "managerExe"> & {
  readonly skipManager?: boolean;
};

function runDry(fixture: Fixture, overrides: DryOverrides = {}) {
  const { skipManager, ...rest } = overrides;
  const archiver = new FakeArchiver();
  const runner = new FakeRunner();
  const logs: string[] = [];
  const result = runRelease({
    root: fixture.root,
    tag: TEST_TAG,
    ...(skipManager ? {} : { managerExe: fixture.managerExe }),
    archiver,
    runner,
    log: (line) => logs.push(line),
    ...rest,
  });
  return { result, archiver, runner, logs };
}

test("validateArchiveEntries rejects forbidden extensions and game paths", () => {
  const bad = validateArchiveEntries([
    "BepInEx/plugins/MunchkinMultilang/manage.exe",
    "BepInEx/run.cmd",
    "BepInEx/script.ps1",
    "Munchkin_Data/level0",
    "Munchkin.exe",
    "GameAssembly.dll",
    "BepInEx/plugins/MunchkinMultilang/languages/en_US.txt",
    "BepInEx/plugins/MunchkinMultilang/languages/en.txt",
    "../escape.txt",
    "/absolute/path",
  ]);
  assert.equal(bad.ok, false);
  assert.ok(bad.errors.some((e) => e.includes(".exe")));
  assert.ok(bad.errors.some((e) => e.includes(".cmd")));
  assert.ok(bad.errors.some((e) => e.includes(".ps1")));
  assert.ok(bad.errors.some((e) => e.includes("Munchkin_Data")));
  assert.ok(bad.errors.some((e) => e.includes("en_US")));
  assert.ok(bad.errors.some((e) => e.includes("traversal")));
  assert.equal(
    validateArchiveEntries([
      "BepInEx/core/BepInEx.Core.dll",
      "winhttp.dll",
      "LICENSE",
    ]).ok,
    true,
  );
});

test("validateReleaseArchive checks required licenses and payload files", () => {
  const entries = [
    "BepInEx/core/BepInEx.Core.dll",
    "BepInEx/plugins/MunchkinMultilang/MunchkinMultilang.dll",
    "BepInEx/plugins/MunchkinMultilang/languages/ru.txt",
    "dotnet/System.Runtime.dll",
    "winhttp.dll",
    "doorstop_config.ini",
    "BepInEx/config/BepInEx.cfg",
    "LICENSE",
    "LICENSE-CONTENT",
    "NOTICE-FANWORK.md",
    "THIRD-PARTY-NOTICES.md",
    "LICENSES/LGPL-2.1.txt",
    "LICENSES/LGPL-3.0.txt",
    "LICENSES/OFL-1.1.txt",
  ];
  assert.equal(validateReleaseArchive(entries).ok, true);
  const missing = validateReleaseArchive(
    entries.filter(
      (entry) => entry !== "LICENSE" && entry !== "LICENSES/OFL-1.1.txt",
    ),
  );
  assert.equal(missing.ok, false);
  assert.ok(missing.errors.some((e) => e.includes("LICENSE")));
  assert.ok(missing.errors.some((e) => e.includes("OFL-1.1.txt")));
  const noConsolePreset = validateReleaseArchive(
    entries.filter((entry) => entry !== "BepInEx/config/BepInEx.cfg"),
  );
  assert.equal(noConsolePreset.ok, false);
  assert.ok(
    noConsolePreset.errors.some((e) => e.includes("BepInEx.cfg preset")),
  );
});

test("parseSevenZipList extracts file paths and skips folders/header", () => {
  const output = [
    "Listing archive: main.7z",
    "",
    "--",
    "Path = main.7z",
    "Type = 7z",
    "----------",
    "Path = BepInEx",
    "Folder = +",
    "",
    "Path = BepInEx\\core\\BepInEx.Core.dll",
    "Folder = -",
    "",
    "Path = LICENSE",
    "",
  ].join("\n");
  assert.deepEqual(parseSevenZipList(output), [
    "BepInEx/core/BepInEx.Core.dll",
    "LICENSE",
  ]);
});

test("dry-run builds atomic staging with archive, manager, manifest and checksums; no commands/ledger", () => {
  const fixture = makeFixture();
  try {
    const { result, archiver, runner } = runDry(fixture);
    assert.equal(result.exitCode, 0, result.errors.join("\n"));
    assert.deepEqual(result.errors, []);
    assert.equal(result.planOnly, false);
    assert.equal(runner.calls.length, 0, "dry-run must not invoke git/gh");
    assert.equal(archiver.created.length, 1);

    const dir = stagingDir(fixture);
    for (const name of [
      MAIN_ARCHIVE_NAME,
      MANAGER_ASSET,
      MANIFEST_NAME,
      SHA256SUMS_NAME,
    ]) {
      assert.ok(fs.existsSync(path.join(dir, name)), `missing ${name}`);
    }
    // Temp work dir is cleaned and no .tmp staging leftovers remain.
    assert.equal(fs.existsSync(path.join(dir, ".payload-work")), false);
    const siblings = fs.readdirSync(path.dirname(dir));
    assert.deepEqual(siblings, [TEST_TAG]);

    const manifest = parseManifest(
      fs.readFileSync(path.join(dir, MANIFEST_NAME), "utf8"),
    );
    assert.equal(validateManifest(manifest).ok, true);
    assert.equal(manifest.tag, TEST_TAG);
    assert.equal(
      manifest.mainArchive.url,
      `releases/download/${TEST_TAG}/main.7z`,
    );
    assert.equal(manifest.manager.asset, MANAGER_ASSET);
    assert.equal(manifest.languages.length, 22);
    assert.equal(
      manifest.mainArchive.size,
      fs.statSync(path.join(dir, MAIN_ARCHIVE_NAME)).size,
    );
    assert.equal(
      manifest.mainArchive.sha256,
      sha256File(path.join(dir, MAIN_ARCHIVE_NAME)),
    );
    assert.equal(
      manifest.languages.find((entry) => entry.code === "ru")?.sha256,
      sha256File(path.join(fixture.root, "dist", "languages", "ru.txt")),
    );

    const sums = fs.readFileSync(path.join(dir, SHA256SUMS_NAME), "utf8");
    assert.ok(
      sums.includes(
        `${sha256File(path.join(dir, MAIN_ARCHIVE_NAME))}  main.7z`,
      ),
    );
    assert.ok(
      sums.includes(
        `${sha256File(path.join(dir, MANAGER_ASSET))}  ${MANAGER_ASSET}`,
      ),
    );
    assert.ok(
      sums.includes(
        `${sha256File(path.join(dir, MANIFEST_NAME))}  manifest.json`,
      ),
    );

    // Dry-run prints a publish plan but does not create a ledger entry/tag.
    assert.equal(result.publishSteps.length, 3);
    assert.equal(result.publishSteps[0]?.command, "git");
    assert.deepEqual(result.publishSteps[0]?.args.slice(0, 2), ["tag", "-a"]);
    assert.equal(result.publishSteps[1]?.args[0], "push");
    assert.equal(result.publishSteps[2]?.command, "gh");
    assert.equal(
      fs.existsSync(path.join(fixture.root, "docs", "distribution-ledger.md")),
      false,
    );
    assert.equal(result.executedCommands.length, 0);
  } finally {
    fixture.cleanup();
  }
});

test("plan mode writes nothing and requires no 7z", () => {
  const fixture = makeFixture();
  try {
    const { result, archiver, runner } = runDry(fixture, {
      planOnly: true,
      log: () => {},
    });
    assert.equal(result.exitCode, 0, result.errors.join("\n"));
    assert.equal(result.planOnly, true);
    assert.equal(result.staging, null);
    assert.equal(archiver.created.length, 0);
    assert.equal(runner.calls.length, 0);
    assert.equal(fs.existsSync(stagingDir(fixture)), false);
  } finally {
    fixture.cleanup();
  }
});

test("forbidden .exe/.cmd/.ps1 or game files in payload fail before staging", () => {
  for (const [rel, content] of [
    ["tmp/bepinex/ext/BepInEx/core/evil.exe", "MZ"],
    ["runtime/MunchkinMultilang/fonts/script.ps1", "echo"],
    ["runtime/MunchkinMultilang/flags/tool.cmd", "@echo"],
    ["runtime/MunchkinMultilang/fonts/Munchkin_Data/level0", "game"],
    ["dist/languages/en.txt", "hello=english"],
  ] as const) {
    const fixture = makeFixture();
    try {
      writeFixtureFile(fixture.root, rel, content);
      const { result, archiver } = runDry(fixture);
      assert.equal(result.exitCode, 1, `expected failure for ${rel}`);
      assert.ok(result.errors.length > 0);
      assert.equal(archiver.created.length, 0);
      assert.equal(fs.existsSync(stagingDir(fixture)), false);
    } finally {
      fixture.cleanup();
    }
  }
});

test("archive listing is validated after packing (forbidden entry fails)", () => {
  const fixture = makeFixture();
  try {
    const archiver = new FakeArchiver();
    archiver.extraListedEntries = ["Munchkin_Data/level0"];
    const result = runRelease({
      root: fixture.root,
      tag: TEST_TAG,
      managerExe: fixture.managerExe,
      archiver,
      runner: new FakeRunner(),
      log: () => {},
    });
    assert.equal(result.exitCode, 1);
    assert.ok(
      result.errors.some((e) => e.includes("archive validation failed")),
    );
    assert.equal(fs.existsSync(stagingDir(fixture)), false);
  } finally {
    fixture.cleanup();
  }
});

test("missing required license fails", () => {
  const fixture = makeFixture();
  try {
    fs.rmSync(path.join(fixture.root, "LICENSE"));
    const { result } = runDry(fixture);
    assert.equal(result.exitCode, 1);
    assert.ok(result.errors.some((e) => e.includes("LICENSE")));
  } finally {
    fixture.cleanup();
  }
});

test("missing manager exe warns in non-strict dry run, fails in strict/publish", () => {
  const fixture = makeFixture();
  try {
    const dry = runDry(fixture, { skipManager: true });
    assert.equal(dry.result.exitCode, 0);
    assert.ok(dry.result.warnings.some((line) => line.includes("manager exe")));
    const manifest = parseManifest(
      fs.readFileSync(path.join(stagingDir(fixture), MANIFEST_NAME), "utf8"),
    );
    assert.equal(manifest.manager.asset, MANAGER_ASSET);
    const sums = fs.readFileSync(
      path.join(stagingDir(fixture), SHA256SUMS_NAME),
      "utf8",
    );
    assert.equal(sums.includes(MANAGER_ASSET), false);

    const strict = runDry(fixture, { skipManager: true, strict: true });
    assert.equal(strict.result.exitCode, 1);
    assert.ok(
      strict.result.errors.some((line) => line.includes("manager exe")),
    );
  } finally {
    fixture.cleanup();
  }
});

test("version mismatch warns in dry-run, fails in strict mode", () => {
  const fixture = makeFixture();
  try {
    writeFixtureFile(
      fixture.root,
      "package.json",
      JSON.stringify({ name: "fixture", version: "0.1.0" }),
    );
    const dry = runDry(fixture);
    assert.equal(dry.result.exitCode, 0);
    assert.ok(
      dry.result.warnings.some((line) => line.includes("version check failed")),
    );
    const strict = runDry(fixture, { strict: true });
    assert.equal(strict.result.exitCode, 1);
  } finally {
    fixture.cleanup();
  }
});

test("--publish is blocked by PENDING/NO-GO/MISSING legal status without running commands", () => {
  for (const eula of [
    "- **Decision:** PENDING OWNER (go / no-go).\n",
    "2026-12-16 — PENDING — Fixture Owner\n",
    "2026-12-16 — NO-GO — Fixture Owner\n",
  ]) {
    const fixture = makeFixture({ eula });
    try {
      const { result, runner } = runDry(fixture, { publish: true, dry: false });
      assert.equal(result.exitCode, 1);
      assert.ok(
        result.errors.some((line) => line.includes("Legal gate blocked")),
      );
      assert.equal(runner.calls.length, 0);
      assert.equal(fs.existsSync(stagingDir(fixture)), false);
      assert.equal(
        fs.existsSync(
          path.join(fixture.root, "docs", "distribution-ledger.md"),
        ),
        false,
      );
    } finally {
      fixture.cleanup();
    }
  }
});

test("legal gate CLI-style check reports GO/PENDING via checkLegalOnly", () => {
  const fixture = makeFixture();
  try {
    const go = runRelease({
      root: fixture.root,
      checkLegalOnly: true,
      log: () => {},
    });
    assert.equal(go.exitCode, 0);
    writeFixtureFile(
      fixture.root,
      "EULA-RISK.md",
      "2026-12-16 — NO-GO — owner\n",
    );
    const blocked = runRelease({
      root: fixture.root,
      checkLegalOnly: true,
      log: () => {},
    });
    assert.equal(blocked.exitCode, 1);
  } finally {
    fixture.cleanup();
  }
});

test("--publish with a temp GO fixture builds staging, runs mocked git/gh plan, writes ledger", () => {
  const fixture = makeFixture({
    eula: "# EULA\n\n2026-12-16 — GO — Fixture Owner\n",
  });
  try {
    const { result, runner } = runDry(fixture, { publish: true, dry: false });
    assert.equal(result.exitCode, 0, result.errors.join("\n"));
    assert.equal(runner.calls.length, 5);
    assert.deepEqual(runner.calls[0]?.args, ["status", "--porcelain"]);
    assert.deepEqual(runner.calls[1]?.args, [
      "rev-parse",
      "-q",
      "--verify",
      `refs/tags/${TEST_TAG}`,
    ]);
    assert.deepEqual(
      result.executedCommands.map((step) => [
        step.command,
        ...step.args.slice(0, 2),
      ]),
      [
        ["git", "tag", "-a"],
        ["git", "push", "origin"],
        ["gh", "release", "create"],
      ],
    );
    const gh = result.executedCommands[2];
    assert.ok(
      gh?.args.includes(path.join(stagingDir(fixture), MAIN_ARCHIVE_NAME)),
    );
    assert.ok(gh?.args.includes(path.join(stagingDir(fixture), MANAGER_ASSET)));
    assert.ok(gh?.args.includes(path.join(stagingDir(fixture), MANIFEST_NAME)));
    assert.ok(
      gh?.args.includes(path.join(stagingDir(fixture), SHA256SUMS_NAME)),
    );
    assert.ok(gh?.args.includes("--verify-tag"));

    const ledger = fs.readFileSync(
      path.join(fixture.root, "docs", "distribution-ledger.md"),
      "utf8",
    );
    assert.match(ledger, new RegExp(TEST_TAG.replace(/\./g, "\\.")));
    assert.match(ledger, /Fixture Owner/);
    assert.match(ledger, /main\.7z sha256=/);
    assert.match(ledger, /GitHub Releases/);
  } finally {
    fixture.cleanup();
  }
});

test("publish refuses dirty git tree and existing tag (mock runner)", () => {
  for (const handler of [
    (command: string, args: readonly string[]) =>
      command === "git" && args[0] === "status"
        ? { status: 0, stdout: " M dirty.txt\n", stderr: "" }
        : undefined,
    (command: string, args: readonly string[]) =>
      command === "git" && args[0] === "rev-parse"
        ? { status: 0, stdout: "abc123\n", stderr: "" }
        : undefined,
  ]) {
    const fixture = makeFixture({
      eula: "2026-12-16 — GO — Fixture Owner\n",
    });
    try {
      const runner = new FakeRunner(handler);
      const result = runRelease({
        root: fixture.root,
        tag: TEST_TAG,
        managerExe: fixture.managerExe,
        archiver: new FakeArchiver(),
        runner,
        publish: true,
        dry: false,
        log: () => {},
      });
      assert.equal(result.exitCode, 1);
      assert.equal(result.executedCommands.length, 0);
      assert.equal(fs.existsSync(stagingDir(fixture)), false);
    } finally {
      fixture.cleanup();
    }
  }
});

test("publish fails when publishing command fails, without writing ledger", () => {
  const fixture = makeFixture({
    eula: "2026-12-16 — GO — Fixture Owner\n",
  });
  try {
    const runner = new FakeRunner((command, args) =>
      command === "gh"
        ? { status: 1, stdout: "", stderr: "network error" }
        : args[0] === "status"
          ? { status: 0, stdout: "", stderr: "" }
          : undefined,
    );
    const result = runRelease({
      root: fixture.root,
      tag: TEST_TAG,
      managerExe: fixture.managerExe,
      archiver: new FakeArchiver(),
      runner,
      publish: true,
      dry: false,
      log: () => {},
    });
    assert.equal(result.exitCode, 1);
    assert.ok(result.errors.some((e) => e.includes("publish command failed")));
    assert.equal(
      fs.existsSync(path.join(fixture.root, "docs", "distribution-ledger.md")),
      false,
    );
  } finally {
    fixture.cleanup();
  }
});
