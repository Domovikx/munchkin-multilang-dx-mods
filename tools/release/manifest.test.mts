import assert from "node:assert/strict";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import test from "node:test";
import { LANGUAGE_REGISTRY } from "../../packages/core/src/languages.mts";
import {
  collectLanguages,
  createManifest,
  fileInfo,
  formatSha256Sums,
  managerAssetName,
  parseManifest,
  readLanguageTable,
  releaseAssetUrl,
  sha256File,
  validateManifest,
  type ManifestV1,
} from "./manifest.mts";
import { TEST_TAG, TEST_VERSION } from "./test_support.mts";

function tempDir(prefix: string): string {
  return fs.mkdtempSync(path.join(os.tmpdir(), prefix));
}

function sampleManifest(): ManifestV1 {
  return createManifest({
    tag: TEST_TAG,
    gameBuildMin: "22202510",
    gameBuildMax: "22202510",
    mainArchive: { size: 1234, sha256: "a".repeat(64) },
    managerAsset: managerAssetName(TEST_TAG),
    languages: [
      { code: "ru", lines: 10, translated: 8, sha256: "b".repeat(64) },
    ],
    notes: "fixture release",
  });
}

test("language registry has 23 entries including base en", () => {
  assert.equal(LANGUAGE_REGISTRY.length, 23);
  assert.ok(LANGUAGE_REGISTRY.some((entry) => entry.code === "en"));
});

test("readLanguageTable counts entries and non-empty translations", () => {
  const dir = tempDir("mlx-lang-");
  try {
    const file = path.join(dir, "ru.txt");
    fs.writeFileSync(
      file,
      "\uFEFF#_=_\n# comment\n\nkey.one=Привет\nkey.two=\nkey.three=a=b\n",
      "utf8",
    );
    assert.deepEqual(readLanguageTable(file), { lines: 3, translated: 2 });
  } finally {
    fs.rmSync(dir, { recursive: true, force: true });
  }
});

test("collectLanguages builds stats in registry order and errors without dist", () => {
  const dir = tempDir("mlx-lang-");
  try {
    fs.writeFileSync(path.join(dir, "ru.txt"), "#_=_\na=б\nb=\n", "utf8");
    fs.writeFileSync(path.join(dir, "de.txt"), "#_=_\na=ä\n", "utf8");
    const languages = collectLanguages({
      languagesDir: dir,
      registry: [{ code: "de" }, { code: "en" }, { code: "ru" }],
    });
    assert.deepEqual(
      languages.map((entry) => entry.code),
      ["de", "ru"],
    );
    assert.equal(languages[1]?.lines, 2);
    assert.equal(languages[1]?.translated, 1);
    assert.equal(languages[1]?.sha256, sha256File(path.join(dir, "ru.txt")));

    assert.throws(
      () =>
        collectLanguages({
          languagesDir: dir,
          registry: [{ code: "ru" }, { code: "pl" }],
        }),
      /missing compiled language table/,
    );
    assert.throws(
      () => collectLanguages({ languagesDir: path.join(dir, "absent") }),
      /language tables directory not found/,
    );
  } finally {
    fs.rmSync(dir, { recursive: true, force: true });
  }
});

test("collectLanguages works with the real registry on a temp dist fixture", () => {
  const dir = tempDir("mlx-lang-all-");
  try {
    for (const entry of LANGUAGE_REGISTRY) {
      if (entry.code === "en") continue;
      fs.writeFileSync(
        path.join(dir, `${entry.code}.txt`),
        `#_=_\\nhello=x-${entry.code}\\n`,
      );
    }
    const languages = collectLanguages({ languagesDir: dir });
    assert.equal(languages.length, 22);
    assert.deepEqual(
      languages.map((entry) => entry.code),
      LANGUAGE_REGISTRY.filter((entry) => entry.code !== "en").map(
        (entry) => entry.code,
      ),
    );
  } finally {
    fs.rmSync(dir, { recursive: true, force: true });
  }
});

test("createManifest produces relative releases/download URLs and valid schema", () => {
  const manifest = sampleManifest();
  assert.equal(manifest.schemaVersion, 1);
  assert.equal(
    manifest.mainArchive.url,
    `releases/download/${TEST_TAG}/main.7z`,
  );
  assert.equal(
    manifest.manager.asset,
    `MunchkinMultilang-Manager-${TEST_TAG}.exe`,
  );
  assert.equal(manifest.manager.version, TEST_VERSION);
  assert.equal(validateManifest(manifest).ok, true);
  assert.equal(parseManifest(JSON.stringify(manifest)).tag, TEST_TAG);
  assert.equal(
    releaseAssetUrl(TEST_TAG, "manifest.json"),
    `releases/download/${TEST_TAG}/manifest.json`,
  );
  assert.throws(
    () => releaseAssetUrl(TEST_TAG, "../evil"),
    /invalid release asset/,
  );
});

test("validateManifest rejects corrupt manifests", () => {
  const base = sampleManifest();
  const corrupt = (
    mutate: (copy: Record<string, unknown>) => void,
  ): string[] => {
    const copy = JSON.parse(JSON.stringify(base)) as Record<string, unknown>;
    mutate(copy);
    const result = validateManifest(copy);
    assert.equal(result.ok, false);
    return [...result.errors];
  };

  assert.ok(
    corrupt((copy) => {
      copy.schemaVersion = 2;
    }).some((e) => e.includes("schemaVersion")),
  );
  assert.ok(
    corrupt((copy) => {
      copy.tag = "bad-tag";
    }).some((e) => e.includes("manifest.tag")),
  );
  assert.ok(
    corrupt((copy) => {
      (copy.mainArchive as Record<string, unknown>).sha256 = "xyz";
    }).some((e) => e.includes("sha256")),
  );
  assert.ok(
    corrupt((copy) => {
      (copy.mainArchive as Record<string, unknown>).size = 0;
    }).some((e) => e.includes("size")),
  );
  assert.ok(
    corrupt((copy) => {
      (copy.mainArchive as Record<string, unknown>).url = "https://evil/x.7z";
    }).some((e) => e.includes("url")),
  );
  assert.ok(
    corrupt((copy) => {
      (copy.mainArchive as Record<string, unknown>).url =
        `releases/download/v2026.12.16-0000/main.7z`;
    }).some((e) => e.includes("url")),
  );
  assert.ok(
    corrupt((copy) => {
      (copy.manager as Record<string, unknown>).asset = "folder/x.exe";
    }).some((e) => e.includes("asset")),
  );
  assert.ok(
    corrupt((copy) => {
      (copy.manager as Record<string, unknown>).version = "0.1.0";
    }).some((e) => e.includes("version")),
  );
  assert.ok(
    corrupt((copy) => {
      copy.languages = [];
    }).some((e) => e.includes("languages")),
  );
  assert.ok(
    corrupt((copy) => {
      copy.languages = [{ code: "ru", lines: 1, translated: 2 }];
    }).some((e) => e.includes("translated")),
  );
  assert.ok(
    corrupt((copy) => {
      copy.languages = [
        { code: "ru", lines: 1, translated: 1 },
        { code: "ru", lines: 1, translated: 1 },
      ];
    }).some((e) => e.includes("duplicate")),
  );
  assert.ok(
    corrupt((copy) => {
      copy.gameBuildMin = "999999999";
    }).some((e) => e.includes("greater")),
  );
  assert.ok(
    corrupt((copy) => {
      copy.extra = true;
    }).some((e) => e.includes("unknown")),
  );
  assert.ok(
    corrupt((copy) => {
      delete copy.notes;
    }).some((e) => e.includes("notes")),
  );
  assert.throws(() => parseManifest("{not json"), /not valid JSON/);
  assert.throws(
    () => parseManifest(JSON.stringify({ schemaVersion: 1 })),
    /invalid manifest/,
  );
});

test("fileInfo hashes and canonical SHA256SUMS format", () => {
  const dir = tempDir("mlx-hash-");
  try {
    const file = path.join(dir, "main.7z");
    fs.writeFileSync(file, "abc", "utf8");
    const info = fileInfo(file);
    assert.equal(info.size, 3);
    assert.equal(info.sha256, sha256File(file));
    assert.equal(
      formatSha256Sums([
        { name: "manifest.json", sha256: "2".repeat(64) },
        { name: "main.7z", sha256: "1".repeat(64) },
      ]),
      `${"1".repeat(64)}  main.7z\n${"2".repeat(64)}  manifest.json\n`,
    );
  } finally {
    fs.rmSync(dir, { recursive: true, force: true });
  }
});
