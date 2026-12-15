import assert from "node:assert/strict";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import test from "node:test";
import { LANGUAGE_REGISTRY } from "../packages/core/src/languages.mts";
import {
  GENERATED_HEADER,
  REPO_URL,
  buildSiteData,
  parseLanguageTable,
  parsePo,
  renderSiteData,
  writeSiteData,
} from "./site_data.mts";

function tempRoot(): string {
  return fs.mkdtempSync(path.join(os.tmpdir(), "mlx-site-"));
}

function write(root: string, file: string, content: string): void {
  const full = path.join(root, file);
  fs.mkdirSync(path.dirname(full), { recursive: true });
  fs.writeFileSync(full, content, "utf8");
}

const TAG = "v2026.12.15-1430";
const VERSION = "2026.12.15-t1430";

function manifest(overrides: Record<string, unknown> = {}) {
  return {
    schemaVersion: 1,
    tag: TAG,
    gameBuildMin: "22202510",
    gameBuildMax: "22202510",
    mainArchive: {
      url: `releases/download/${TAG}/main.7z`,
      size: 123_456,
      sha256: "a".repeat(64),
    },
    manager: {
      asset: `MunchkinMultilang-Manager-${TAG}.exe`,
      version: VERSION,
    },
    languages: [
      { code: "ru", lines: 3, translated: 2, sha256: "b".repeat(64) },
    ],
    notes: "fixture release",
    ...overrides,
  };
}

function fixtureRoot(): string {
  const root = tempRoot();
  write(
    root,
    "po/template.pot",
    [
      'msgid ""',
      'msgstr ""',
      '"Language: en\\n"',
      "",
      "#. category: ui",
      'msgctxt "one"',
      'msgid "One"',
      'msgstr ""',
      "",
      'msgctxt "two"',
      'msgid "Two"',
      'msgstr ""',
      "",
      'msgctxt "three"',
      'msgid "Three"',
      'msgstr ""',
      "",
    ].join("\n"),
  );
  write(
    root,
    "po/ru.po",
    [
      'msgid ""',
      'msgstr ""',
      '"Language: ru\\n"',
      "",
      'msgctxt "one"',
      'msgid "One"',
      'msgstr "Один"',
      "",
      'msgctxt "two"',
      'msgid "Two"',
      'msgstr "Два"',
      "",
      'msgctxt "three"',
      'msgid "Three"',
      'msgstr ""',
      "",
    ].join("\n"),
  );
  write(
    root,
    "dist/languages/ru.txt",
    "#_=_\n# comment\none=Один\ntwo=Два\nthree=\n",
  );
  write(root, "EULA-RISK.md", "# Risk\n\n2026-12-16 — GO — DomovikX\n");
  write(root, "manifest.json", `${JSON.stringify(manifest(), null, 2)}\n`);
  write(
    root,
    `dist/release/${TAG}/manifest.json`,
    `${JSON.stringify(manifest(), null, 2)}\n`,
  );
  write(
    root,
    `dist/release/${TAG}/MunchkinMultilang-Manager-${TAG}.exe`,
    "fake exe",
  );
  return root;
}

test("parsePo counts translated entries and ignores the header", () => {
  assert.deepEqual(
    parsePo(
      [
        'msgid ""',
        'msgstr ""',
        '"Language: ru\\n"',
        "",
        'msgid "One"',
        'msgstr "Один"',
        "",
        'msgid "Two"',
        'msgstr ""',
        "",
        'msgctxt "eula.body"',
        'msgid "License text"',
        'msgstr ""',
        "",
      ].join("\n"),
    ),
    { translated: 1, total: 2 },
  );
  assert.deepEqual(parsePo('msgid "Line"\nmsgstr "A\\nB"\n'), {
    translated: 1,
    total: 1,
  });
});

test("parseLanguageTable counts key=value lines", () => {
  assert.deepEqual(parseLanguageTable("#_=_\n# c\n\na=б\nb=\nc=x=y\n"), {
    lines: 3,
    translated: 2,
    sha256: null,
  });
});

test("builds 23 registry languages with PO coverage and table stats", () => {
  const root = fixtureRoot();
  try {
    const result = buildSiteData({ root, manifest: "manifest.json" });
    const data = result.data;
    assert.equal(data.languages.length, 23);
    assert.deepEqual(
      data.languages.map((entry) => entry.code),
      LANGUAGE_REGISTRY.map((entry) => entry.code),
    );
    const en = data.languages.find((entry) => entry.code === "en");
    assert.equal(en?.coverage, 1);
    assert.equal(en?.po.translated, 3);
    const ru = data.languages.find((entry) => entry.code === "ru");
    assert.deepEqual(ru?.po, { translated: 2, total: 3 });
    assert.ok(Math.abs((ru?.coverage ?? 0) - 2 / 3) < 1e-9);
    assert.deepEqual(ru?.table, {
      lines: 3,
      translated: 2,
      sha256: null,
    });
    const de = data.languages.find((entry) => entry.code === "de");
    assert.equal(de?.po.translated, 0);
    assert.equal(de?.coverage, 0);
    assert.equal(de?.table, null);
  } finally {
    fs.rmSync(root, { recursive: true, force: true });
  }
});

test("release data matches the manifest: tag, version, URLs, size and sha", () => {
  const root = fixtureRoot();
  try {
    const result = buildSiteData({
      root,
      manifest: `dist/release/${TAG}/manifest.json`,
    });
    const release = result.data.release;
    assert.ok(release);
    assert.equal(release.tag, TAG);
    assert.equal(release.version, VERSION);
    assert.equal(release.date, "2026-12-15T14:30:00Z");
    assert.equal(release.pageUrl, `${REPO_URL}/releases/tag/${TAG}`);
    assert.equal(
      release.archive.url,
      `${REPO_URL}/releases/download/${TAG}/main.7z`,
    );
    assert.equal(release.archive.size, 123_456);
    assert.equal(release.archive.sha256, "a".repeat(64));
    assert.equal(
      release.manager.url,
      `${REPO_URL}/releases/download/${TAG}/MunchkinMultilang-Manager-${TAG}.exe`,
    );
    assert.equal(release.manager.asset, `MunchkinMultilang-Manager-${TAG}.exe`);
    assert.equal(release.manager.size, "fake exe".length);
    assert.equal(
      release.manifestUrl,
      `${REPO_URL}/releases/download/${TAG}/manifest.json`,
    );
    assert.equal(
      release.checksumsUrl,
      `${REPO_URL}/releases/download/${TAG}/SHA256SUMS.txt`,
    );
    assert.equal(release.languages[0]?.code, "ru");
    assert.equal(result.data.legalGo, true);
  } finally {
    fs.rmSync(root, { recursive: true, force: true });
  }
});

test("without a manifest the release is null (honest coming-soon state)", () => {
  const root = fixtureRoot();
  try {
    const result = buildSiteData({ root, manifest: null });
    assert.equal(result.data.release, null);
    assert.ok(result.warnings.some((warning) => warning.includes("manifest")));
  } finally {
    fs.rmSync(root, { recursive: true, force: true });
  }
});

test("auto-discovers dist/release/<tag>/manifest.json", () => {
  const root = fixtureRoot();
  try {
    const result = buildSiteData({ root });
    assert.equal(result.data.release?.tag, TAG);
    assert.equal(
      result.manifestPath,
      path.join(root, "dist", "release", TAG, "manifest.json"),
    );
  } finally {
    fs.rmSync(root, { recursive: true, force: true });
  }
});

test("invalid manifest fails loudly", () => {
  const root = fixtureRoot();
  try {
    write(root, "manifest.json", '{"schemaVersion":1}\n');
    assert.throws(
      () => buildSiteData({ root, manifest: "manifest.json" }),
      /invalid release manifest/,
    );
  } finally {
    fs.rmSync(root, { recursive: true, force: true });
  }
});

test("Steam guide link is released only after an explicit GO line", () => {
  const root = fixtureRoot();
  try {
    const guide = "https://steamcommunity.com/sharedfiles/filedetails/?id=1";
    const go = buildSiteData({
      root,
      manifest: null,
      steamGuideUrl: guide,
    });
    assert.equal(go.data.legalGo, true);
    assert.equal(go.data.links.steamGuide, guide);

    write(root, "EULA-RISK.md", "# Risk\n\n- **Decision:** PENDING OWNER\n");
    const pending = buildSiteData({
      root,
      manifest: null,
      steamGuideUrl: guide,
    });
    assert.equal(pending.data.legalGo, false);
    assert.equal(pending.data.links.steamGuide, null);
  } finally {
    fs.rmSync(root, { recursive: true, force: true });
  }
});

test("rendered data is deterministic and --check detects drift", async () => {
  const root = fixtureRoot();
  try {
    const result = buildSiteData({ root, manifest: "manifest.json" });
    const first = await renderSiteData(result.data);
    const second = await renderSiteData(result.data);
    assert.equal(first, second);
    assert.ok(first.startsWith(GENERATED_HEADER));
    assert.match(first, /export const SITE_DATA: SiteData = \{/);

    const out = path.join(root, "generated.ts");
    const writeResult = await writeSiteData(result, out, "write");
    assert.equal(writeResult.changed, true);
    const check = await writeSiteData(result, out, "check");
    assert.equal(check.changed, false);
    fs.appendFileSync(out, "\n// drift\n", "utf8");
    const drifted = await writeSiteData(result, out, "check");
    assert.equal(drifted.changed, true);
  } finally {
    fs.rmSync(root, { recursive: true, force: true });
  }
});
