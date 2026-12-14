#!/usr/bin/env node
/**
 * Extract the localization tables from Munchkin Digital (dev-only).
 *
 * Reads the game's UnityFS bundle `StreamingAssets/Localization/win/localization`
 * with a pure TypeScript reader (no UnityPy, no Python) and writes:
 *
 *   <out>/<locale>.txt        all 15 TextAsset tables, header `#_=_` preserved
 *   <out>/keys.txt            every key, one per language-independent line
 *   <out>/stats.json          counts, prefix/category/DLC breakdown, coverage
 *   <out>/self-check.json     checks against the documented numbers
 *   <out>/categories.json     key -> category / dlc maps
 *   <out>/categories.rules.json  prefix rules for `mlx-cli pot --categories`
 *
 * Usage:
 *   node tools/extract/extract_localization.mts
 *   node tools/extract/extract_localization.mts --game "D:\Games\Munchkin Digital" --out tmp/extract
 *   node tools/extract/extract_localization.mts --self-check
 *
 * Exit codes: 0 = ok, 1 = self-check found a real problem, 2 = bad input.
 */
import { createHash } from "node:crypto";
import fs from "node:fs";
import path from "node:path";
import { load } from "unity-asset-reader";

const STEAM_APP_ID = "1722860";
const BUNDLE_RELATIVE = path.join(
  "Munchkin_Data",
  "StreamingAssets",
  "Localization",
  "win",
  "localization",
);
const HEADER = "#_=_";
const DEFAULT_GAME_DIR =
  "C:\\Program Files (x86)\\Steam\\steamapps\\common\\Munchkin Digital";

const EXPECTED_LOCALES = [
  "cs_CZ",
  "de_DE",
  "en_US",
  "es_ES",
  "fr_FR",
  "it_IT",
  "ja_JP",
  "ko_KR",
  "pl_PL",
  "pt_PT",
  "ru_RU",
  "tr_TR",
  "uk_UA",
  "zh_CN",
  "zh_TW",
] as const;

const EXPECTED_EN_KEYS_CANONICAL = 3131;
const EXPECTED_EN_NON_EMPTY_CANONICAL = 3070;
const EXPECTED_EN_EMPTY = 61;
const EXPECTED_EN_KEYS_DOCUMENTED = 3132;
const EXPECTED_EN_NON_EMPTY_DOCUMENTED = 3071;
const EXPECTED_TEXT_ASSETS = 15;

const CARD_SET_PREFIXES = [
  "base",
  "unnaturalaxe",
  "clericalerrors",
  "pixelsandpaperpromos",
  "pathfinder",
];
const CARD_TYPES = ["door", "treasure"];
const CARD_STANDARD_FIELDS = new Set(["name", "text", "badstuff"]);
const CARD_KEY_RE =
  /^(?<set>base|unnaturalaxe|clericalerrors|pixelsandpaperpromos|pathfinder)\.(?<type>door|treasure)\.(?<uuid>[0-9a-fA-F]{8}-[0-9a-fA-F]{4}-[0-9a-fA-F]{4}-[0-9a-fA-F]{4}-[0-9a-fA-F]{12})\.(?<field>.+)$/;
const UUID_RE =
  /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/;

const MESSAGE_PREFIXES = [
  "kin",
  "log",
  "prompt",
  "prompts",
  "ai",
  "dialogmessages",
];
const TUTORIAL_PREFIXES = ["t1", "t2", "tutorial", "Tutorial"];
const TERM_PREFIXES = [
  "card",
  "character",
  "deck",
  "dragtarget",
  "equip",
  "monster",
  "name",
  "placement",
  "sell",
  "set",
  "sex",
  "tooltip",
  "trade",
];
const OTHER_PREFIXES = ["direbytes", "dwd", "gen", "nsa", "nso"];

const CATEGORY_PREFIX_GROUPS: Array<[string, string[]]> = [
  ["cards", CARD_SET_PREFIXES],
  ["messages", MESSAGE_PREFIXES],
  ["tutorial", TUTORIAL_PREFIXES],
  ["rules", ["rules"]],
  ["eula", ["eula"]],
  ["terms", TERM_PREFIXES],
  ["other", OTHER_PREFIXES],
];

const DLC_NAMES = [
  "unnaturalaxe",
  "clericalerrors",
  "pixelsandpaperpromos",
  "pathfinder",
];
const DLC_PREFIX_RULES: Array<[string, string]> = [
  ["marketing.pixelspaper.", "pixelsandpaperpromos"],
  ["marketing.clericalerrors.", "clericalerrors"],
  ["marketing.pathfinder.", "pathfinder"],
  ["store.product.unnaturalaxe.", "unnaturalaxe"],
  ["store.product.clericalerrors.", "clericalerrors"],
  ["store.product.pathfinder.", "pathfinder"],
  ["set.name.unnaturalaxe", "unnaturalaxe"],
  ["set.name.clericalerrors", "clericalerrors"],
  ["set.name.pathfinder", "pathfinder"],
  ["kin.set2.", "unnaturalaxe"],
  ["kin.set3.", "clericalerrors"],
  ["kin.path.", "pathfinder"],
  ["kin.pathfinder.", "pathfinder"],
  ["kin.ce.", "clericalerrors"],
  ["kin.pixels.", "pixelsandpaperpromos"],
  ["kin.unnaturalaxe.", "unnaturalaxe"],
  ["kin.tooltip.expansion.set2", "unnaturalaxe"],
  ["kin.tooltip.expansion.set3", "clericalerrors"],
  ["kin.tooltip.expansion.pixelsandpaper", "pixelsandpaperpromos"],
  ["kin.tooltip.expansion.pathfinder", "pathfinder"],
  ["prompt.pathfinder.", "pathfinder"],
  ["rules.monsters.pathfinder.", "pathfinder"],
  ["waitingforplayers.dlcrequired.pathfinder", "pathfinder"],
  ["log.pathfinder.", "pathfinder"],
  ["log.curse.effect.losepathfinder", "pathfinder"],
  ["log.curse.clerical.", "clericalerrors"],
];

type Row = { key: string; value: string; line: number };
type Table = {
  locale: string;
  rows: Row[];
  duplicates: string[];
  invalidLines: number;
};

function classifyCategory(key: string): string {
  const first = key.split(".")[0] ?? "";
  if (CARD_SET_PREFIXES.includes(first)) {
    const second = key.split(".")[1];
    // Store UI (pixelsandpaperpromos.purchase.*) is not a card.
    if (second !== undefined && CARD_TYPES.includes(second)) return "cards";
    return "ui";
  }
  if (MESSAGE_PREFIXES.includes(first)) return "messages";
  if (TUTORIAL_PREFIXES.includes(first)) return "tutorial";
  if (first === "rules") return "rules";
  if (first === "eula") return "eula";
  if (TERM_PREFIXES.includes(first)) return "terms";
  if (OTHER_PREFIXES.includes(first)) return "other";
  return "ui";
}

const DLC_PREFIX_SORTED = [...DLC_PREFIX_RULES].sort(
  (a, b) => b[0].length - a[0].length,
);

function classifyDlc(key: string): string {
  for (const [prefix, dlc] of DLC_PREFIX_SORTED) {
    if (key.startsWith(prefix)) return dlc;
  }
  const first = key.split(".")[0] ?? "";
  if (DLC_NAMES.includes(first)) return first;
  return "base";
}

function parseTable(locale: string, text: string): Table {
  const rows: Row[] = [];
  const seen = new Set<string>();
  const duplicates: string[] = [];
  let invalidLines = 0;
  const normalized = text.replace(/\r\n/g, "\n").replace(/\r/g, "\n");
  const lines = normalized.split("\n");
  if (lines.at(-1) === "") lines.pop();

  lines.forEach((raw, index) => {
    const line = index === 0 ? raw.replace(/^\uFEFF/, "") : raw;
    if (line.trim() === "") return;
    // Comments include the `#_=_` header; keys never start with `#`.
    if (line.startsWith("#")) return;

    const split = line.indexOf("=");
    if (split > 0) {
      const key = line.slice(0, split);
      const value = line.slice(split + 1);
      if (seen.has(key)) duplicates.push(key);
      seen.add(key);
      rows.push({ key, value, line: index + 1 });
      return;
    }

    // A line without "=" right after a row is a real newline inside the value
    // (found in fr_FR): keep it with the previous row instead of dropping it.
    const previous = rows.at(-1);
    if (previous && previous.line === index) {
      previous.value += `\n${line}`;
      return;
    }
    invalidLines += 1;
  });

  return { locale, rows, duplicates, invalidLines };
}

function countWords(values: string[]): number {
  return values.reduce(
    (sum, value) => sum + value.split(/\s+/).filter(Boolean).length,
    0,
  );
}

function readBuildId(gameDir: string): string | null {
  const manifest = path.join(
    gameDir,
    "..",
    "..",
    `appmanifest_${STEAM_APP_ID}.acf`,
  );
  try {
    const text = fs.readFileSync(manifest, "utf8");
    const match = /"buildid"\s+"(\d+)"/.exec(text);
    return match?.[1] ?? null;
  } catch {
    return null;
  }
}

function extractBundle(bundlePath: string): Map<string, string> {
  const bytes = new Uint8Array(fs.readFileSync(bundlePath));
  const env = load(bytes);
  const tables = new Map<string, string>();
  for (const asset of env.assets()) {
    if (asset.type !== "TextAsset") continue;
    const data = asset.data as { text?: string } | undefined;
    if (!data || typeof data.text !== "string") continue;
    tables.set(asset.name, data.text);
  }
  return tables;
}

function writeAtomic(file: string, text: string): void {
  const temp = `${file}.part`;
  fs.mkdirSync(path.dirname(file), { recursive: true });
  fs.writeFileSync(temp, text, "utf8");
  fs.renameSync(temp, file);
}

function buildStats(
  tables: Map<string, Table>,
  source: Record<string, unknown>,
) {
  const en = tables.get("en_US");
  if (!en) throw new Error("en_US table is missing");

  const languages: Record<string, unknown> = {};
  for (const locale of EXPECTED_LOCALES) {
    const table = tables.get(locale);
    if (!table) continue;
    const values = table.rows.filter((row) => row.value.trim() !== "");
    languages[locale] = {
      keys: table.rows.length,
      nonEmpty: values.length,
      empty: table.rows.length - values.length,
      coverage: Number((values.length / en.rows.length).toFixed(4)),
    };
  }

  const byPrefix: Record<string, number> = {};
  const byCategory: Record<string, number> = {};
  const byDlc: Record<string, number> = {};
  for (const row of en.rows) {
    const prefix = row.key.split(".")[0] ?? "";
    byPrefix[prefix] = (byPrefix[prefix] ?? 0) + 1;
    const category = classifyCategory(row.key);
    byCategory[category] = (byCategory[category] ?? 0) + 1;
    const dlc = classifyDlc(row.key);
    byDlc[dlc] = (byDlc[dlc] ?? 0) + 1;
  }

  const enValues = en.rows
    .filter((row) => row.value.trim() !== "")
    .map((row) => row.value);
  return {
    schemaVersion: 1,
    tool: "tools/extract/extract_localization.mts",
    source,
    en_US: {
      keys: en.rows.length,
      nonEmpty: enValues.length,
      empty: en.rows.length - enValues.length,
      words: countWords(enValues),
      chars: enValues.join(" ").length,
      duplicates: {
        count: en.duplicates.length,
        keys: en.duplicates.slice(0, 20),
      },
    },
    languages,
    byPrefix: Object.fromEntries(
      Object.entries(byPrefix).sort((a, b) => b[1] - a[1]),
    ),
    byCategory: Object.fromEntries(Object.entries(byCategory).sort()),
    byDlc: Object.fromEntries(Object.entries(byDlc).sort()),
    anomalies: {
      invalidLines: Object.fromEntries(
        [...tables].map(([locale, table]) => [locale, table.invalidLines]),
      ),
      duplicateKeys: Object.fromEntries(
        [...tables]
          .filter(([, table]) => table.duplicates.length > 0)
          .map(([locale, table]) => [locale, table.duplicates.length]),
      ),
    },
  };
}

function buildChecks(
  stats: ReturnType<typeof buildStats>,
  tables: Map<string, Table>,
  textAssets: number,
) {
  const en = stats.en_US as { keys: number; nonEmpty: number };
  const checks: Array<Record<string, unknown>> = [];

  const add = (id: string, ok: boolean, detail: Record<string, unknown>) => {
    checks.push({ id, ok, ...detail });
  };

  add("text_assets", textAssets === EXPECTED_TEXT_ASSETS, {
    expected: EXPECTED_TEXT_ASSETS,
    actual: textAssets,
  });
  add(
    "locale_names",
    EXPECTED_LOCALES.every((locale) => tables.has(locale)),
    {
      expected: [...EXPECTED_LOCALES],
      actual: [...tables.keys()].sort(),
    },
  );
  add(
    "en_keys_documented_header_inclusive",
    en.keys === EXPECTED_EN_KEYS_DOCUMENTED - 1,
    {
      expected: EXPECTED_EN_KEYS_DOCUMENTED - 1,
      actual: en.keys,
      note: "documented counts include the #_=_ header",
    },
  );
  add("en_keys_canonical", en.keys === EXPECTED_EN_KEYS_CANONICAL, {
    expected: EXPECTED_EN_KEYS_CANONICAL,
    actual: en.keys,
  });
  add(
    "en_non_empty_canonical",
    en.nonEmpty === EXPECTED_EN_NON_EMPTY_CANONICAL,
    {
      expected: EXPECTED_EN_NON_EMPTY_CANONICAL,
      actual: en.nonEmpty,
    },
  );
  add("en_empty", en.keys - en.nonEmpty === EXPECTED_EN_EMPTY, {
    expected: EXPECTED_EN_EMPTY,
    actual: en.keys - en.nonEmpty,
  });
  add(
    "non_empty_documented",
    en.nonEmpty === EXPECTED_EN_NON_EMPTY_DOCUMENTED - 1,
    {
      expected: EXPECTED_EN_NON_EMPTY_DOCUMENTED - 1,
      actual: en.nonEmpty,
    },
  );

  const ok = checks.every((check) => check.ok === true);
  return {
    schemaVersion: 1,
    tool: "tools/extract/extract_localization.mts",
    ok,
    checks,
  };
}

function buildCategories(tables: Map<string, Table>) {
  const en = tables.get("en_US");
  if (!en) throw new Error("en_US table is missing");
  const categories: Record<string, string> = {};
  const dlcs: Record<string, string> = {};
  const byCategory: Record<string, number> = {};
  const byDlc: Record<string, number> = {};

  for (const row of en.rows) {
    const category = classifyCategory(row.key);
    const dlc = classifyDlc(row.key);
    categories[row.key] = category;
    dlcs[row.key] = dlc;
    byCategory[category] = (byCategory[category] ?? 0) + 1;
    byDlc[dlc] = (byDlc[dlc] ?? 0) + 1;
  }

  return {
    categories: { byCategory, keys: categories },
    dlc: { byDlc, keys: dlcs },
    cards: extractCards(en.rows.map((row) => row.key)),
  };
}

function extractCards(keys: string[]) {
  const uuids = new Set<string>();
  const bySet: Record<string, Set<string>> = {};
  const byType: Record<string, Set<string>> = {};
  const fieldCounts: Record<string, number> = {};
  const variantKeys: string[] = [];
  const uuidSets = new Map<string, string>();
  const conflicting = new Set<string>();

  for (const key of keys) {
    const match = CARD_KEY_RE.exec(key);
    if (!match?.groups) continue;
    const { set, type, uuid, field } = match.groups as {
      set: string;
      type: string;
      uuid: string;
      field: string;
    };
    uuids.add(uuid);
    (bySet[set] ??= new Set()).add(uuid);
    (byType[type] ??= new Set()).add(uuid);
    fieldCounts[field] = (fieldCounts[field] ?? 0) + 1;
    if (!CARD_STANDARD_FIELDS.has(field)) variantKeys.push(key);
    const known = uuidSets.get(uuid);
    if (known !== undefined && known !== set) conflicting.add(uuid);
    else uuidSets.set(uuid, set);
  }

  return {
    uuidCards: uuids.size,
    uuidFormatOk: [...uuids].every((uuid) => UUID_RE.test(uuid)),
    conflictingUuids: [...conflicting].sort(),
    bySet: Object.fromEntries(
      CARD_SET_PREFIXES.map((name) => [
        name,
        { uuidCards: bySet[name]?.size ?? 0 },
      ]),
    ),
    byType: Object.fromEntries(
      CARD_TYPES.map((name) => [name, { uuidCards: byType[name]?.size ?? 0 }]),
    ),
    fieldCounts: Object.fromEntries(Object.entries(fieldCounts).sort()),
    variantKeys,
  };
}

function buildRules(tables: Map<string, Table>) {
  const en = tables.get("en_US");
  if (!en) throw new Error("en_US table is missing");

  const rules: Array<{ prefix?: string; key?: string; category: string }> = [];
  for (const [category, prefixes] of CATEGORY_PREFIX_GROUPS) {
    for (const prefix of prefixes)
      rules.push({ prefix: `${prefix}.`, category });
  }
  // Store UI inside a card-set namespace is the single documented override.
  rules.push({ key: "pixelsandpaperpromos.purchase.", category: "ui" });

  // Any key the prefix rules would misclassify gets an exact rule.
  const matches = (key: string, prefix: string) => key.startsWith(prefix);
  for (const row of en.rows) {
    const expected = classifyCategory(row.key);
    const prefixRule = rules.find(
      (rule) => rule.prefix && matches(row.key, rule.prefix),
    );
    if (prefixRule?.category !== expected) {
      rules.push({ key: row.key, category: expected });
    }
  }

  rules.sort((a, b) => {
    const aKey = a.key ?? a.prefix ?? "";
    const bKey = b.key ?? b.prefix ?? "";
    return aKey.length - bKey.length || aKey.localeCompare(bKey);
  });

  return { rules };
}

function main(argv: string[]): number {
  let gameDir = DEFAULT_GAME_DIR;
  let outDir = path.join("tmp", "extract");
  let selfCheck = false;

  for (let i = 0; i < argv.length; i += 1) {
    const arg = argv[i];
    if (arg === "--game") gameDir = argv[++i] ?? gameDir;
    else if (arg === "--out") outDir = argv[++i] ?? outDir;
    else if (arg === "--self-check") selfCheck = true;
    else if (arg === "--help" || arg === "-h") {
      console.log(
        "usage: extract_localization.mts [--game <dir>] [--out <dir>] [--self-check]",
      );
      return 0;
    } else {
      console.error(`unknown argument: ${arg}`);
      return 2;
    }
  }

  const bundlePath = path.join(gameDir, BUNDLE_RELATIVE);
  if (!fs.existsSync(bundlePath)) {
    console.error(`bundle not found: ${bundlePath}`);
    return 2;
  }

  const bytes = fs.readFileSync(bundlePath);
  const sha256 = createHash("sha256").update(bytes).digest("hex");
  const raw = extractBundle(bundlePath);
  const tables = new Map<string, Table>();
  for (const [locale, text] of raw) {
    tables.set(locale, parseTable(locale, text));
  }

  const source = {
    gameDir,
    bundle: bundlePath,
    bundleSize: bytes.length,
    bundleSha256: sha256,
    buildid: readBuildId(gameDir),
  };
  const stats = buildStats(tables, source);
  const checks = buildChecks(stats, tables, raw.size);
  const categories = buildCategories(tables);
  const rules = buildRules(tables);

  if (selfCheck) {
    console.log(JSON.stringify(checks, null, 2));
    return checks.ok ? 0 : 1;
  }

  fs.mkdirSync(outDir, { recursive: true });
  for (const [locale, table] of tables) {
    const body = [
      HEADER,
      ...table.rows.map((row) => `${row.key}=${row.value}`),
    ].join("\n");
    writeAtomic(path.join(outDir, `${locale}.txt`), `${body}\n`);
  }
  const enRows = tables.get("en_US")?.rows ?? [];
  writeAtomic(
    path.join(outDir, "en_US.txt"),
    [HEADER, ...enRows.map((row) => `${row.key}=${row.value}`)].join("\n") +
      "\n",
  );
  const uniqueKeys = [...new Set(enRows.map((row) => row.key))];
  writeAtomic(path.join(outDir, "keys.txt"), `${uniqueKeys.join("\n")}\n`);
  writeAtomic(
    path.join(outDir, "stats.json"),
    `${JSON.stringify(stats, null, 2)}\n`,
  );
  writeAtomic(
    path.join(outDir, "self-check.json"),
    `${JSON.stringify(checks, null, 2)}\n`,
  );
  writeAtomic(
    path.join(outDir, "categories.json"),
    `${JSON.stringify(categories, null, 2)}\n`,
  );
  writeAtomic(
    path.join(outDir, "categories.rules.json"),
    `${JSON.stringify(rules, null, 2)}\n`,
  );

  console.log(
    `extracted ${raw.size} TextAssets -> ${outDir} ` +
      `(en keys=${(stats.en_US as { keys: number }).keys}, nonEmpty=${(stats.en_US as { nonEmpty: number }).nonEmpty}, ` +
      `checks=${checks.ok ? "ok" : "FAIL"})`,
  );
  return checks.ok ? 0 : 1;
}

process.exitCode = main(process.argv.slice(2));
