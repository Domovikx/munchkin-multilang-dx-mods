import assert from "node:assert/strict";
import { mkdir, mkdtemp, readFile, rm, writeFile } from "node:fs/promises";
import os from "node:os";
import path from "node:path";
import { describe, it } from "node:test";
import {
  applyInstallPlan,
  applyUninstall,
  buildInstallPlan,
  compareSnapshots,
  getGameStatus,
  isOurPath,
  parseBepInExLog,
  planUninstall,
  readBuildId,
  snapshotGame,
} from "./e2e.mts";

interface Fixture {
  readonly root: string;
  readonly gameDir: string;
  readonly payloadDir: string;
  readonly manifestPath: string;
}

/**
 * Fake Steam layout on a temp directory. No real game, no PowerShell, no
 * network: these tests are the safe dry-run layer that runs in CI.
 */
async function makeFixture(): Promise<Fixture> {
  const root = await mkdtemp(path.join(os.tmpdir(), "mlx-e2e-"));
  const steamapps = path.join(root, "steamapps");
  const gameDir = path.join(steamapps, "common", "Munchkin Digital");
  await mkdir(path.join(gameDir, "Munchkin_Data"), { recursive: true });
  await writeFile(path.join(gameDir, "Munchkin.exe"), "fake-exe");
  await writeFile(path.join(gameDir, "GameAssembly.dll"), "fake-gameassembly");
  await writeFile(
    path.join(gameDir, "Munchkin_Data", "level0"),
    "vanilla-data",
  );
  await writeFile(
    path.join(gameDir, "Munchkin_Data", "resources.assets"),
    "vanilla-assets",
  );

  const manifestPath = path.join(steamapps, "appmanifest_1722860.acf");
  await writeFile(
    manifestPath,
    '"AppState"\n{\n\t"appid"\t\t"1722860"\n\t"buildid"\t\t"22202510"\n}\n',
  );

  const payloadDir = path.join(root, "payload");
  await mkdir(path.join(payloadDir, "BepInEx", "core"), { recursive: true });
  await mkdir(
    path.join(
      payloadDir,
      "BepInEx",
      "plugins",
      "MunchkinMultilang",
      "languages",
    ),
    { recursive: true },
  );
  await writeFile(
    path.join(payloadDir, "BepInEx", "core", "BepInEx.Core.dll"),
    "core",
  );
  await writeFile(
    path.join(
      payloadDir,
      "BepInEx",
      "plugins",
      "MunchkinMultilang",
      "MunchkinMultilang.dll",
    ),
    "plugin",
  );
  await writeFile(
    path.join(
      payloadDir,
      "BepInEx",
      "plugins",
      "MunchkinMultilang",
      "languages",
      "ru_RU.txt",
    ),
    "#_=_\nui.play=Играть\n",
  );
  await writeFile(path.join(payloadDir, "winhttp.dll"), "doorstop");
  await writeFile(path.join(payloadDir, "doorstop_config.ini"), "[General]\n");

  // These must never be copied: not in the whitelist / game data.
  await writeFile(path.join(payloadDir, "README.txt"), "not whitelisted");
  await mkdir(path.join(payloadDir, "Munchkin_Data"), { recursive: true });
  await writeFile(
    path.join(payloadDir, "Munchkin_Data", "evil.txt"),
    "must not land in the game",
  );

  return { root, gameDir, payloadDir, manifestPath };
}

async function withFixture(
  run: (fixture: Fixture) => Promise<void>,
): Promise<void> {
  const fixture = await makeFixture();
  try {
    await run(fixture);
  } finally {
    await rm(fixture.root, { recursive: true, force: true });
  }
}

describe("isOurPath", () => {
  it("excludes only the files this mod adds", () => {
    assert.equal(isOurPath("winhttp.dll"), true);
    assert.equal(isOurPath("doorstop_config.ini"), true);
    assert.equal(isOurPath("BepInEx"), true);
    assert.equal(isOurPath("BepInEx/plugins/MunchkinMultilang/ru.txt"), true);
    assert.equal(isOurPath("Munchkin_Data/level0"), false);
    assert.equal(isOurPath("Munchkin.exe"), false);
    assert.equal(isOurPath("GameAssembly.dll"), false);
  });
});

describe("getGameStatus", () => {
  it("reads buildid and reports a vanilla install", async () => {
    await withFixture(async ({ gameDir, manifestPath }) => {
      assert.equal(await readBuildId(manifestPath), "22202510");

      const status = await getGameStatus(gameDir);
      assert.equal(status.detected, true);
      assert.equal(status.buildId, "22202510");
      assert.equal(status.buildMatches, true);
      assert.equal(status.vanilla, true);
      assert.equal(status.bepinex.root, false);
      assert.equal(status.ourFiles.length, 5);
      assert.ok(status.ourFiles.every((entry) => !entry.present));
    });
  });

  it("warns on a buildid mismatch", async () => {
    await withFixture(async (fixture) => {
      await writeFile(
        fixture.manifestPath,
        '"AppState"\n{\n\t"buildid"\t\t"99999999"\n}\n',
      );
      const status = await getGameStatus(fixture.gameDir);
      assert.equal(status.buildId, "99999999");
      assert.equal(status.buildMatches, false);
    });
  });
});

describe("install plan", () => {
  it("plans only whitelisted entries and writes nothing in dry-run", async () => {
    await withFixture(async ({ gameDir, payloadDir }) => {
      const plan = await buildInstallPlan(gameDir, payloadDir);

      assert.deepEqual(plan.blocked, []);
      assert.deepEqual(plan.entries, [
        "BepInEx",
        "winhttp.dll",
        "doorstop_config.ini",
      ]);
      assert.equal(plan.files.length, 5);
      for (const file of plan.files) {
        assert.ok(
          file.rel === "winhttp.dll" ||
            file.rel === "doorstop_config.ini" ||
            file.rel.startsWith("BepInEx/"),
          `unexpected planned file: ${file.rel}`,
        );
        assert.ok(!file.rel.includes("README.txt"));
        assert.ok(!file.rel.includes("Munchkin_Data"));
      }
      assert.ok(plan.totalBytes > 0);
      assert.deepEqual(plan.conflicts, []);

      // Dry-run: the plan is data only, the game folder is untouched.
      const status = await getGameStatus(gameDir);
      assert.equal(status.vanilla, true);
      assert.equal(status.bepinex.root, false);
    });
  });

  it("blocks a payload with none of the whitelisted entries", async () => {
    await withFixture(async ({ gameDir, root }) => {
      const emptyPayload = path.join(root, "empty-payload");
      await mkdir(emptyPayload, { recursive: true });
      const plan = await buildInstallPlan(gameDir, emptyPayload);
      assert.equal(plan.files.length, 0);
      assert.ok(plan.blocked.some((reason) => reason.includes("none of")));
      await assert.rejects(() => applyInstallPlan(plan));
    });
  });

  it("blocks a missing game directory", async () => {
    await withFixture(async ({ root, payloadDir }) => {
      const plan = await buildInstallPlan(
        path.join(root, "missing-game"),
        payloadDir,
      );
      assert.ok(
        plan.blocked.some((reason) => reason.includes("game directory")),
      );
    });
  });
});

describe("install apply", () => {
  it("copies only whitelisted files and never touches Munchkin_Data", async () => {
    await withFixture(async ({ gameDir, payloadDir }) => {
      const dataBefore = await readFile(
        path.join(gameDir, "Munchkin_Data", "level0"),
        "utf8",
      );
      const plan = await buildInstallPlan(gameDir, payloadDir);
      const result = await applyInstallPlan(plan);
      assert.equal(result.copied, 5);

      assert.equal(
        await readFile(path.join(gameDir, "winhttp.dll"), "utf8"),
        "doorstop",
      );
      assert.equal(
        await readFile(
          path.join(
            gameDir,
            "BepInEx",
            "plugins",
            "MunchkinMultilang",
            "MunchkinMultilang.dll",
          ),
          "utf8",
        ),
        "plugin",
      );
      assert.equal(
        await readFile(path.join(gameDir, "Munchkin_Data", "level0"), "utf8"),
        dataBefore,
      );
      await assert.rejects(() =>
        readFile(path.join(gameDir, "Munchkin_Data", "evil.txt")),
      );
      await assert.rejects(() => readFile(path.join(gameDir, "README.txt")));

      const status = await getGameStatus(gameDir);
      assert.equal(status.vanilla, false);
      assert.equal(status.bepinex.root, true);
      assert.equal(status.bepinex.core, true);
      assert.equal(status.bepinex.pluginDir, true);
      assert.deepEqual(status.bepinex.locales, ["ru_RU.txt"]);
    });
  });

  it("reports conflicts when the same payload is applied twice", async () => {
    await withFixture(async ({ gameDir, payloadDir }) => {
      const first = await buildInstallPlan(gameDir, payloadDir);
      assert.deepEqual(first.conflicts, []);
      await applyInstallPlan(first);

      const second = await buildInstallPlan(gameDir, payloadDir);
      assert.equal(second.conflicts.length, 5);
      assert.deepEqual(second.blocked, []);
    });
  });
});

describe("hashes", () => {
  it("keeps the snapshot stable across install and detects game data changes", async () => {
    await withFixture(async ({ gameDir, payloadDir }) => {
      const before = await snapshotGame(gameDir);
      assert.equal(Object.keys(before.files).length, 4);
      assert.ok(Object.keys(before.files).every((file) => !isOurPath(file)));

      await applyInstallPlan(await buildInstallPlan(gameDir, payloadDir));
      const afterInstall = await snapshotGame(gameDir);
      const installDiff = compareSnapshots(before, afterInstall);
      assert.deepEqual(installDiff.added, []);
      assert.deepEqual(installDiff.removed, []);
      assert.deepEqual(installDiff.changed, []);
      assert.equal(installDiff.unchanged, 4);

      await writeFile(path.join(gameDir, "Munchkin_Data", "level0"), "mutated");
      const mutated = await snapshotGame(gameDir);
      const mutatedDiff = compareSnapshots(before, mutated);
      assert.deepEqual(mutatedDiff.changed, ["Munchkin_Data/level0"]);
    });
  });
});

describe("uninstall", () => {
  it("removes only the plugin folder", async () => {
    await withFixture(async ({ gameDir, payloadDir }) => {
      await applyInstallPlan(await buildInstallPlan(gameDir, payloadDir));

      const plan = await planUninstall(gameDir);
      assert.equal(plan.present, true);
      assert.equal(plan.files, 2);

      const result = await applyUninstall(plan);
      assert.equal(result.removed, true);

      await assert.rejects(() =>
        readFile(
          path.join(
            gameDir,
            "BepInEx",
            "plugins",
            "MunchkinMultilang",
            "MunchkinMultilang.dll",
          ),
        ),
      );
      // The rest of BepInEx and Doorstop stay in place by contract.
      assert.equal(
        await readFile(
          path.join(gameDir, "BepInEx", "core", "BepInEx.Core.dll"),
          "utf8",
        ),
        "core",
      );
      assert.equal(
        await readFile(path.join(gameDir, "winhttp.dll"), "utf8"),
        "doorstop",
      );
      assert.equal(await planUninstall(gameDir).then((p) => p.present), false);
    });
  });

  it("is a no-op when the plugin folder is absent", async () => {
    await withFixture(async ({ gameDir }) => {
      const plan = await planUninstall(gameDir);
      assert.equal(plan.present, false);
      assert.deepEqual(await applyUninstall(plan), {
        removed: false,
        files: 0,
      });
    });
  });
});

describe("parseBepInExLog", () => {
  const log = [
    "[Info   :   BepInEx] BepInEx 6.0.0.0",
    "[Info   :     MunchkinMultilang] Munchkin Multilang 0.1.0",
    "[Info   :     MunchkinMultilang] plugin directory: C:\\game\\BepInEx\\plugins\\MunchkinMultilang",
    "[Info   :     MunchkinMultilang] loaded locale=ru_RU keys=3100 empty_values=0 file=ru_RU.txt",
    "[Info   :     MunchkinMultilang] locale=ru_RU applied=3000/3071 translation_keys=3100",
    "[Info   :     MunchkinMultilang] Harmony TextAsset.text hook installed; locales loaded=1",
  ].join("\r\n");

  it("finds locale/applied lines and the expected locale", () => {
    const findings = parseBepInExLog(log, "LogOutput.log", "ru-RU");
    assert.equal(findings.found, true);
    assert.equal(findings.ok, true);
    assert.equal(findings.expectedSeen, true);
    assert.deepEqual(findings.locales, [
      { locale: "ru_RU", applied: 3000, total: 3071 },
    ]);
    assert.equal(findings.errors.length, 0);
    assert.ok(
      findings.headers.some((line) =>
        line.includes("Munchkin Multilang 0.1.0"),
      ),
    );
  });

  it("fails when the expected locale is missing", () => {
    const findings = parseBepInExLog(log, "LogOutput.log", "pl_PL");
    assert.equal(findings.expectedSeen, false);
    assert.equal(findings.ok, false);
  });

  it("fails on plugin errors and on applied=0", () => {
    const withError = `${log}\r\n[Error  :     MunchkinMultilang] TextAsset.text hook failed: boom`;
    const errorFindings = parseBepInExLog(withError, "LogOutput.log", "ru_RU");
    assert.equal(errorFindings.ok, false);
    assert.equal(errorFindings.errors.length, 1);
    assert.ok(errorFindings.errors[0]?.includes("boom"));

    const zero =
      "[Info   :     MunchkinMultilang] locale=ru_RU applied=0/3071 translation_keys=0";
    assert.equal(parseBepInExLog(zero, "LogOutput.log", "ru_RU").ok, false);
  });

  it("reports a missing log without throwing", () => {
    const findings = parseBepInExLog("", "missing.log", "ru_RU");
    assert.equal(findings.found, false);
    assert.equal(findings.ok, false);
    assert.deepEqual(findings.locales, []);
  });
});
