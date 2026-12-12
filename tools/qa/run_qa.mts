#!/usr/bin/env node
/**
 * QA runner for the translation / language / format contract.
 *
 * Calls the real `mlx-cli` (`cargo run -q -p mlx-cli -- ...`) on synthetic
 * fixtures from `tests/fixtures/` and checks exit codes and JSON reports.
 *
 * Rules:
 * - no re-implementation of `mlx-l10n` logic: every check is an assertion on
 *   CLI output, not a second parser;
 * - commands that are absent from `--help` are SKIPped with a reason, never
 *   treated as failures (the PO commands are landed by the Rust sub);
 * - expected-but-not-yet-implemented gates (alphabet contamination,
 *   `msgstr == msgid` allowlist, CAPS) are explicit SKIPs, not hidden passes.
 *
 * Evidence: `tmp/qa/report.txt` (human) and `tmp/qa/report.json` (machine).
 * Plan and expected outcomes: `docs/07-test-plan.md`.
 */
import { spawnSync } from "node:child_process";
import { mkdirSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { dirname, join, resolve } from "node:path";
import { fileURLToPath } from "node:url";

const HERE = dirname(fileURLToPath(import.meta.url));
const ROOT = resolve(HERE, "../..");
const FIXTURES = join(ROOT, "tests", "fixtures");
const WORK = join(ROOT, "tmp", "qa");

type Status = "PASS" | "FAIL" | "SKIP";

interface Result {
  id: string;
  status: Status;
  detail: string;
}

interface RunResult {
  code: number;
  stdout: string;
  stderr: string;
}

interface Stats {
  keys: number;
  non_empty: number;
  empty: number;
  words: number;
  chars: number;
}

interface MergeReport {
  total: number;
  translated: number;
  missing: number;
  extra: number;
}

interface QaIssue {
  key: string;
  class: string;
  message: string;
}

interface CompileReport {
  total: number;
  translated: number;
  missing: number;
  unknown: string[];
}

interface PotReport {
  total: number;
  emitted: number;
  skipped_empty: string[];
}

interface PoStats {
  total: number;
  translated: number;
  empty: number;
}

const results: Result[] = [];
let failures = 0;

const fixture = (...parts: string[]): string => join(FIXTURES, ...parts);
const work = (name: string): string => join(WORK, name);

function errorMessage(error: unknown): string {
  return error instanceof Error ? error.message : String(error);
}

function record(id: string, status: Status, detail = ""): void {
  results.push({ id, status, detail });
  if (status === "FAIL") failures += 1;
  console.log(`${status.padEnd(4)} ${id}${detail ? ` — ${detail}` : ""}`);
}

function assert(condition: unknown, message: string): asserts condition {
  if (!condition) throw new Error(message);
}

function assertEqual(actual: unknown, expected: unknown, label: string): void {
  if (actual !== expected) {
    throw new Error(
      `${label}: expected ${JSON.stringify(expected)}, got ${JSON.stringify(actual)}`,
    );
  }
}

function test(id: string, body: () => string | void): void {
  try {
    const detail = body();
    record(id, "PASS", detail ?? "");
  } catch (error) {
    record(id, "FAIL", errorMessage(error));
  }
}

function skip(id: string, reason: string): void {
  record(id, "SKIP", reason);
}

function cli(args: string[]): RunResult {
  const result = spawnSync(
    "cargo",
    ["run", "-q", "-p", "mlx-cli", "--", ...args],
    { cwd: ROOT, encoding: "utf8" },
  );
  if (result.error) {
    throw new Error(`cannot run cargo: ${result.error.message}`);
  }
  return {
    code: result.status ?? -1,
    stdout: result.stdout ?? "",
    stderr: result.stderr ?? "",
  };
}

function parseJson<T>(text: string): T {
  try {
    return JSON.parse(text) as T;
  } catch {
    throw new Error(`expected JSON, got ${JSON.stringify(text.slice(0, 200))}`);
  }
}

function readText(path: string): string {
  return readFileSync(path, "utf8");
}

function lines(text: string): string[] {
  return text.split("\n").filter((line) => line.length > 0);
}

function keyValue(line: string): [string, string] | null {
  const index = line.indexOf("=");
  if (index < 0) return null;
  return [line.slice(0, index), line.slice(index + 1)];
}

rmSync(WORK, { recursive: true, force: true });
mkdirSync(WORK, { recursive: true });

// ---------------------------------------------------------------------------
// CLI discovery. The help text is the contract: a command either exists or it
// is skipped. This keeps the runner green while the Rust PO commands land.
// ---------------------------------------------------------------------------
const help = cli(["--help"]);
if (help.code !== 0) {
  console.error("cannot run `cargo run -p mlx-cli -- --help`");
  console.error(help.stderr || help.stdout);
  process.exit(1);
}

const commands = new Set<string>();
for (const line of help.stdout.split("\n")) {
  const match = /^\s*mlx-cli\s+([a-z][a-z-]*)/.exec(line);
  if (match?.[1]) commands.add(match[1]);
}
const has = (command: string): boolean => commands.has(command);

// ---------------------------------------------------------------------------
// 1. CLI surface and error paths
// ---------------------------------------------------------------------------
test("cli/help", () => {
  assertEqual(help.code, 0, "exit code");
  assert(help.stdout.includes("Usage:"), "help has Usage:");
  for (const command of ["stats", "merge", "qa"]) {
    assert(has(command), `${command} is listed in --help`);
  }
  return `${commands.size} commands: ${[...commands].sort().join(", ")}`;
});

test("cli/usage-error", () => {
  const result = cli(["stats"]);
  assertEqual(result.code, 1, "exit code");
  assert(
    result.stderr.includes("stats: missing <file>"),
    `stderr explains the missing argument: ${JSON.stringify(result.stderr.trim())}`,
  );
  return "exit 1 + actionable stderr";
});

test("cli/unknown-command", () => {
  const result = cli(["does-not-exist"]);
  assertEqual(result.code, 1, "exit code");
  assert(
    result.stderr.includes("unknown command"),
    `stderr names unknown command: ${JSON.stringify(result.stderr.trim())}`,
  );
  return "exit 1 + unknown command";
});

// ---------------------------------------------------------------------------
// 2. stats
// ---------------------------------------------------------------------------
test("stats/valid", () => {
  const result = cli(["stats", fixture("tables/en_valid.txt")]);
  assertEqual(result.code, 0, "exit code");
  const stats = parseJson<Stats>(result.stdout);
  assertEqual(stats.keys, 6, "keys");
  assertEqual(stats.non_empty, 5, "non_empty");
  assertEqual(stats.empty, 1, "empty");
  return "6 keys / 5 non-empty / 1 empty";
});

test("stats/bom-crlf", () => {
  const path = fixture("tables/en_bom_crlf.txt");
  const raw = readFileSync(path);
  assert(
    raw[0] === 0xef && raw[1] === 0xbb && raw[2] === 0xbf,
    "fixture starts with a UTF-8 BOM",
  );
  assert(raw.includes(Buffer.from("\r\n")), "fixture really uses CRLF");

  const result = cli(["stats", path]);
  assertEqual(result.code, 0, "exit code");
  const stats = parseJson<Stats>(result.stdout);
  assertEqual(stats.keys, 2, "keys");
  assertEqual(stats.non_empty, 2, "non_empty");
  return "BOM stripped, CRLF tolerated";
});

test("stats/duplicate-key", () => {
  const result = cli(["stats", fixture("tables/duplicate_key.txt")]);
  assertEqual(result.code, 1, "exit code");
  assert(
    result.stderr.includes("duplicate key"),
    `stderr mentions duplicate key: ${JSON.stringify(result.stderr.trim())}`,
  );
  return "exit 1 + duplicate key";
});

test("stats/equals-and-quotes", () => {
  const result = cli(["stats", fixture("tables/en_equals_quotes.txt")]);
  assertEqual(result.code, 0, "exit code");
  const stats = parseJson<Stats>(result.stdout);
  assertEqual(stats.keys, 2, "keys");
  return 'values with = and " parse';
});

test("stats/cjk-and-cyrillic-parse", () => {
  const result = cli(["stats", fixture("tables/ru_cjk_contamination.txt")]);
  assertEqual(result.code, 0, "exit code");
  const stats = parseJson<Stats>(result.stdout);
  assertEqual(stats.keys, 2, "keys");
  return "mixed-script text is valid UTF-8 input";
});

// ---------------------------------------------------------------------------
// 3. merge
// ---------------------------------------------------------------------------
test("merge/valid", () => {
  const out = work("merge-valid.txt");
  const result = cli([
    "merge",
    fixture("tables/en_valid.txt"),
    fixture("tables/ru_valid.txt"),
    "--out",
    out,
  ]);
  assertEqual(result.code, 0, "exit code");
  const report = parseJson<MergeReport>(result.stdout);
  assertEqual(report.total, 5, "total");
  assertEqual(report.translated, 5, "translated");
  assertEqual(report.missing, 0, "missing");
  assertEqual(report.extra, 0, "extra");

  const text = readText(out);
  assertEqual(text.split("\n")[0], "#_=_", "header line");
  assert(text.includes("ui.play=Играть"), "translated ui.play");
  assert(!text.includes("ui.play=Play"), "source ui.play is replaced");
  assert(
    text.includes("empty.bad=\n") || text.endsWith("empty.bad="),
    "empty base kept",
  );
  return "5/5 translated, header + order preserved";
});

test("merge/extra-key", () => {
  const result = cli([
    "merge",
    fixture("tables/en_valid.txt"),
    fixture("tables/ru_valid_extra.txt"),
  ]);
  assertEqual(result.code, 0, "exit code");
  const report = parseJson<MergeReport>(result.stdout);
  assertEqual(report.extra, 1, "extra");
  assertEqual(report.missing, 0, "missing");
  return "unknown key counted as extra";
});

test("merge/equals-and-quotes-roundtrip", () => {
  const out = work("merge-equals-quotes.txt");
  const source = fixture("tables/en_equals_quotes.txt");
  const result = cli(["merge", source, source, "--out", out]);
  assertEqual(result.code, 0, "exit code");
  const report = parseJson<MergeReport>(result.stdout);
  assertEqual(report.total, 2, "total");
  assertEqual(report.translated, 2, "translated");

  const text = readText(out);
  assert(text.includes('quote=He said = "hi"'), "value with = round-trips");
  assert(
    text.includes('plain=value with "quotes"'),
    "value with quotes round-trips",
  );
  return "byte-stable values";
});

// ---------------------------------------------------------------------------
// 4. qa (table level)
// ---------------------------------------------------------------------------
function qa(
  base: string,
  translation: string,
): { code: number; issues: QaIssue[] } {
  const result = cli(["qa", base, translation]);
  assert(
    result.code === 0 || result.code === 2,
    `unexpected exit ${result.code}: ${result.stderr}`,
  );
  return { code: result.code, issues: parseJson<QaIssue[]>(result.stdout) };
}

test("qa/valid", () => {
  const { code, issues } = qa(
    fixture("tables/en_valid.txt"),
    fixture("tables/ru_valid.txt"),
  );
  assertEqual(code, 0, "exit code");
  assertEqual(issues.length, 0, "issues");
  return "clean → exit 0";
});

test("qa/missing-placeholder", () => {
  const { code, issues } = qa(
    fixture("tables/en_valid.txt"),
    fixture("tables/ru_missing_placeholder.txt"),
  );
  assertEqual(code, 2, "exit code");
  assert(
    issues.some(
      (issue) => issue.key === "ui.turn" && issue.class === "placeholder",
    ),
    `placeholder issue on ui.turn: ${JSON.stringify(issues)}`,
  );
  return "dropped {0} → placeholder, exit 2";
});

test("qa/extra-tag", () => {
  const { code, issues } = qa(
    fixture("tables/en_valid.txt"),
    fixture("tables/ru_extra_tag.txt"),
  );
  assertEqual(code, 2, "exit code");
  assert(
    issues.some((issue) => issue.key === "ui.turn" && issue.class === "tag"),
    `tag issue on ui.turn: ${JSON.stringify(issues)}`,
  );
  return "extra <i> → tag, exit 2";
});

test("qa/empty-msgstr", () => {
  const { code, issues } = qa(
    fixture("tables/en_valid.txt"),
    fixture("tables/ru_empty_msgstr.txt"),
  );
  assertEqual(code, 2, "exit code");
  const issue = issues.find((item) => item.key === "ui.play");
  assert(issue, "ui.play is reported");
  assertEqual(issue.class, "missing", "class");
  assert(
    issue.message.includes("empty"),
    `message says empty: ${issue.message}`,
  );
  return "empty line → missing/empty, exit 2";
});

test("qa/same-as-en", () => {
  const { code, issues } = qa(
    fixture("tables/en_valid.txt"),
    fixture("tables/ru_same_as_en.txt"),
  );
  assertEqual(code, 2, "exit code");
  assert(
    issues.some(
      (issue) => issue.key === "brand" && issue.class === "untranslated",
    ),
    `untranslated issue on brand: ${JSON.stringify(issues)}`,
  );
  return "msgstr == msgid → untranslated, exit 2";
});

test("qa/eula-exempt", () => {
  const { code, issues } = qa(
    fixture("tables/en_eula.txt"),
    fixture("tables/ru_eula.txt"),
  );
  assertEqual(code, 0, "exit code");
  assertEqual(issues.length, 0, "issues");
  return "eula.* is not required to be translated";
});

skip(
  "qa/alphabet-contamination",
  "mlx-l10n has no contamination class yet; fixture tests/fixtures/tables/ru_cjk_contamination.txt is ready (ждёт Rust-суб)",
);

skip(
  "qa/same-as-en-allowlist",
  "no `msgstr == msgid` allowlist yet (brands/names); fixture ru_same_as_en.txt is ready (ждёт Rust-суб)",
);

skip(
  "qa/caps-map",
  "no CAPS-name check yet; needs a glossary/CAPS allowlist in mlx-l10n (ждёт Rust-суб)",
);

// ---------------------------------------------------------------------------
// 5. Locale format check: the table format must survive every target script.
//    Font glyph coverage is a separate E2E gate (docs/08-e2e.md).
// ---------------------------------------------------------------------------
const LOCALES = ["ru", "pl", "de", "ja", "zh", "cs", "tr", "ko"];
for (const lang of LOCALES) {
  test(`locales/format-${lang}`, () => {
    const out = work(`merge-${lang}.txt`);
    const result = cli([
      "merge",
      fixture("tables/locales/en.txt"),
      fixture(`tables/locales/${lang}.txt`),
      "--out",
      out,
    ]);
    assertEqual(result.code, 0, "exit code");
    const report = parseJson<MergeReport>(result.stdout);
    assertEqual(report.total, 3, "total");
    assertEqual(report.translated, 3, "translated");
    assertEqual(report.missing, 0, "missing");

    const text = readText(out);
    const expected = readText(fixture(`tables/locales/${lang}.txt`))
      .split("\n")
      .filter((line) => line.length > 0 && !line.startsWith("#"));
    for (const line of expected) {
      assert(text.includes(line), `round-trip lost ${JSON.stringify(line)}`);
    }
    return `3/3 + exact ${lang} round-trip`;
  });
}

// ---------------------------------------------------------------------------
// 6. PO pipeline (pot / po-init / po-compile / po-qa / po-stats).
//    Detected via --help so a branch without the PO commands stays green.
// ---------------------------------------------------------------------------
const POT = work("template.pot");
const EMPTY_RU = work("ru_empty.po");
let potReady = false;
let emptyPoReady = false;

if (!has("pot")) {
  skip("po/pot", "command `pot` not in --help (ожидает Rust-суб)");
} else {
  test("po/pot", () => {
    const result = cli([
      "pot",
      fixture("tables/en_valid.txt"),
      "--categories",
      fixture("po/pot_categories.json"),
      "--out",
      POT,
    ]);
    assertEqual(result.code, 0, "exit code");
    const report = parseJson<PotReport>(result.stdout);
    assertEqual(report.total, 6, "total");
    assertEqual(report.emitted, 5, "emitted");
    assertEqual(report.skipped_empty.length, 1, "skipped_empty");
    assertEqual(report.skipped_empty[0], "empty.bad", "skipped key");

    const text = readText(POT);
    assert(text.includes('msgctxt "card.axe"'), "entry emitted");
    assert(text.includes("#. category: ui"), "exact-key category");
    assert(text.includes("#. dlc: base"), "prefix dlc");
    potReady = true;
    return "6 in / 5 emitted / 1 skipped, categories applied";
  });
}

if (!potReady) {
  skip("po/po-init", "needs `po/pot` to produce a template (ожидает Rust-суб)");
} else if (!has("po-init")) {
  skip("po/po-init", "command `po-init` not in --help (ожидает Rust-суб)");
} else {
  test("po/po-init", () => {
    const result = cli(["po-init", POT, "--lang", "ru", "--out", EMPTY_RU]);
    assertEqual(result.code, 0, "exit code");
    const stats = parseJson<PoStats>(result.stdout);
    assertEqual(stats.total, 5, "total");
    assertEqual(stats.translated, 0, "translated");
    assertEqual(stats.empty, 5, "empty");

    const text = readText(EMPTY_RU);
    assert(text.includes("Language: ru"), "Language header");
    assert(text.includes("Plural-Forms: nplurals=3"), "RU plural forms");
    emptyPoReady = true;
    return "Language: ru + nplurals=3, all msgstr empty";
  });
}

if (!potReady || !emptyPoReady || !has("po-compile")) {
  skip(
    "po/po-compile-empty",
    "needs pot + po-init + `po-compile` (ожидает Rust-суб)",
  );
} else {
  test("po/po-compile-empty", () => {
    const out = work("compiled-empty.txt");
    const result = cli([
      "po-compile",
      EMPTY_RU,
      "--base",
      fixture("tables/en_valid.txt"),
      "--out",
      out,
    ]);
    assertEqual(result.code, 0, "exit code");
    const report = parseJson<CompileReport>(result.stdout);
    assertEqual(report.total, 5, "total");
    assertEqual(report.translated, 0, "translated");
    assertEqual(report.missing, 5, "missing");
    assertEqual(report.unknown.length, 0, "unknown");
    assertEqual(readText(out), "#_=_\n", "only the header is emitted");
    return "empty PO → header only, 5 missing";
  });
}

if (!has("po-compile")) {
  skip(
    "po/po-compile-filled",
    "command `po-compile` not in --help (ожидает Rust-суб)",
  );
} else {
  test("po/po-compile-filled", () => {
    const out = work("compiled-ru.txt");
    const result = cli([
      "po-compile",
      fixture("po/ru_filled.po"),
      "--base",
      fixture("tables/en_valid.txt"),
      "--out",
      out,
    ]);
    assertEqual(result.code, 0, "exit code");
    const report = parseJson<CompileReport>(result.stdout);
    assertEqual(report.total, 5, "total");
    assertEqual(report.translated, 5, "translated");
    assertEqual(report.missing, 0, "missing");
    assertEqual(report.unknown.length, 0, "unknown");

    const text = readText(out);
    assert(text.includes("ui.play=Играть"), "translated value");
    assert(text.includes("brand=Манчкин"), "brand translation");
    assert(!text.includes("ui.play=Play"), "English source not emitted");
    return "5/5 translated, release file has only key=translation";
  });
}

if (!has("po-qa")) {
  skip("po/po-qa-clean", "command `po-qa` not in --help (ожидает Rust-суб)");
} else if (!potReady) {
  skip(
    "po/po-qa-clean",
    "needs `po/pot` to produce a template (ожидает Rust-суб)",
  );
} else {
  test("po/po-qa-clean", () => {
    const result = cli(["po-qa", POT, fixture("po/ru_filled.po")]);
    assertEqual(result.code, 0, "exit code");
    const issues = parseJson<QaIssue[]>(result.stdout);
    assertEqual(issues.length, 0, "issues");
    return "complete PO → exit 0, no issues";
  });
}

if (!has("po-qa") || !potReady || !emptyPoReady) {
  skip("po/po-qa-empty", "needs pot + po-init + `po-qa` (ожидает Rust-суб)");
} else {
  test("po/po-qa-empty", () => {
    const result = cli(["po-qa", POT, EMPTY_RU]);
    assertEqual(result.code, 2, "exit code");
    const issues = parseJson<QaIssue[]>(result.stdout);
    assertEqual(issues.length, 5, "issues");
    assert(
      issues.every((issue) => issue.class === "missing"),
      `all issues are missing: ${JSON.stringify(issues)}`,
    );
    return "empty PO → 5 missing, exit 2";
  });
}

if (!has("po-qa") || !potReady) {
  skip("po/po-qa-real-newline", "needs pot + `po-qa` (ожидает Rust-суб)");
} else {
  test("po/po-qa-real-newline", () => {
    const result = cli(["po-qa", POT, fixture("po/ru_real_newline.po")]);
    assertEqual(result.code, 2, "exit code");
    const issues = parseJson<QaIssue[]>(result.stdout);
    assert(
      issues.some(
        (issue) => issue.key === "log.line" && issue.class === "newline",
      ),
      `newline issue on log.line: ${JSON.stringify(issues)}`,
    );
    return "real newline in msgstr → newline class, exit 2";
  });
}

if (!has("po-stats")) {
  skip(
    "po/po-stats-tricky-keys",
    "command `po-stats` not in --help (ожидает Rust-суб)",
  );
} else {
  test("po/po-stats-tricky-keys", () => {
    const result = cli(["po-stats", fixture("po/keys_tricky.po")]);
    assertEqual(result.code, 0, "exit code");
    const stats = parseJson<PoStats>(result.stdout);
    assertEqual(stats.total, 1, "total");
    assertEqual(stats.translated, 1, "translated");
    return "msgctxt with =, msgstr with quotes parse";
  });
}

if (!potReady) {
  skip("po/po-init-locales", "needs `po/pot` (ожидает Rust-суб)");
} else if (!has("po-init")) {
  skip(
    "po/po-init-locales",
    "command `po-init` not in --help (ожидает Rust-суб)",
  );
} else {
  const plural: Record<string, string> = {
    de: "nplurals=2",
    pl: "nplurals=3",
    ja: "nplurals=1",
    zh: "nplurals=1",
  };
  for (const [lang, expected] of Object.entries(plural)) {
    test(`po/po-init-${lang}`, () => {
      const out = work(`lang-${lang}.po`);
      const result = cli(["po-init", POT, "--lang", lang, "--out", out]);
      assertEqual(result.code, 0, "exit code");
      const text = readText(out);
      assert(text.includes(`Language: ${lang}`), "Language header");
      assert(
        text.includes(`Plural-Forms: ${expected}`),
        `${expected} plural forms`,
      );
      return `Language: ${lang} + ${expected}`;
    });
  }
}

// ---------------------------------------------------------------------------
// 7. Release data: a compiled table must not be an English mirror.
//    Archive contents / license files are a manual release gate
//    (docs/04-license.md §12, docs/07-test-plan.md).
// ---------------------------------------------------------------------------
if (!has("po-compile")) {
  skip("release/compiled-no-en-leak", "needs `po-compile` (ожидает Rust-суб)");
} else {
  test("release/compiled-no-en-leak", () => {
    const out = work("compiled-release.txt");
    const result = cli([
      "po-compile",
      fixture("po/ru_filled.po"),
      "--base",
      fixture("tables/en_valid.txt"),
      "--out",
      out,
    ]);
    assertEqual(result.code, 0, "exit code");

    const base = new Map<string, string>();
    for (const line of lines(readText(fixture("tables/en_valid.txt")))) {
      if (line.startsWith("#")) continue;
      const pair = keyValue(line);
      if (pair) base.set(pair[0], pair[1]);
    }

    // Intentionally allowed to equal the source (brands/names). Keep empty
    // until the glossary decides; `qa/same-as-en-allowlist` tracks the gate.
    const allowedSameAsSource = new Set<string>();

    const compiled = lines(readText(out)).filter(
      (line) => !line.startsWith("#"),
    );
    assert(compiled.length === 5, `5 release lines, got ${compiled.length}`);
    for (const line of compiled) {
      const pair = keyValue(line);
      assert(pair, `line is key=value: ${JSON.stringify(line)}`);
      const [key, value] = pair;
      assert(!key.startsWith("en_US"), `no en_US key: ${key}`);
      if (!allowedSameAsSource.has(key)) {
        assert(
          value !== base.get(key),
          `English source leaked for ${key}: ${JSON.stringify(value)}`,
        );
      }
    }
    return "5 lines, no English mirror, no en_US keys";
  });
}

// ---------------------------------------------------------------------------
// Summary + evidence
// ---------------------------------------------------------------------------
const passed = results.filter((item) => item.status === "PASS").length;
const skipped = results.filter((item) => item.status === "SKIP").length;
const summary = { passed, skipped, failed: failures, total: results.length };

const report = {
  generatedAt: new Date().toISOString(),
  root: ROOT,
  commands: [...commands].sort(),
  summary,
  results,
};
writeFileSync(
  join(WORK, "report.json"),
  `${JSON.stringify(report, null, 2)}\n`,
);

const text = [
  "mlx QA report",
  `generated: ${report.generatedAt}`,
  `commands: ${report.commands.join(", ")}`,
  "",
  ...results.map(
    (item) =>
      `${item.status.padEnd(4)} ${item.id}${item.detail ? ` — ${item.detail}` : ""}`,
  ),
  "",
  `summary: ${passed} passed, ${skipped} skipped, ${failures} failed (${results.length} checks)`,
  "",
].join("\n");
writeFileSync(join(WORK, "report.txt"), text);

console.log("");
console.log(
  `summary: ${passed} passed, ${skipped} skipped, ${failures} failed (${results.length} checks)`,
);
console.log(`evidence: ${join(WORK, "report.txt")}`);

if (failures > 0) {
  process.exitCode = 1;
}
