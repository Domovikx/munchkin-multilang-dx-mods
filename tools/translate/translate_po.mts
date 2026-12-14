#!/usr/bin/env node
/**
 * Translate untranslated PO entries with the local translator
 * (index-translate-9b via an OpenAI-compatible endpoint).
 *
 * - fills only empty `msgstr` (resume-safe; existing translations are kept);
 * - sends small batches with one line of context before/after;
 * - validates placeholders, tags and newlines, retries a batch once;
 * - writes the PO atomically after every batch (`.part` -> rename).
 *
 * Usage:
 *   node tools/translate/translate_po.mts --lang be
 *   node tools/translate/translate_po.mts --lang de --limit 20 --dry
 *   node tools/translate/translate_po.mts --all          # work order, skips en
 *   node tools/translate/translate_po.mts --lang be --batch 8 --model index-translate-9b
 *
 * Log: tmp/translate/<lang>.log
 */
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { setTimeout as sleep } from "node:timers/promises";

const ROOT = path.resolve(
  path.dirname(fileURLToPath(import.meta.url)),
  "..",
  "..",
);
const PO_DIR = path.join(ROOT, "po");
const LOG_DIR = path.join(ROOT, "tmp", "translate");

const LANGUAGE_NAMES: Record<string, string> = {
  ru: "Russian",
  be: "Belarusian",
  uk: "Ukrainian",
  de: "German",
  fr: "French",
  es: "Spanish",
  it: "Italian",
  pl: "Polish",
  cs: "Czech",
  pt: "Portuguese (Portugal)",
  "pt-BR": "Portuguese (Brazil)",
  tr: "Turkish",
  ja: "Japanese",
  "zh-CN": "Simplified Chinese",
  "zh-TW": "Traditional Chinese",
  ko: "Korean",
  nl: "Dutch",
  sv: "Swedish",
  da: "Danish",
  fi: "Finnish",
  he: "Hebrew",
  ca: "Catalan",
};

/** Work order for --all: quick official top-ups first, then the queue. */
const ALL_ORDER = [
  "de",
  "fr",
  "es",
  "tr",
  "be",
  "pl",
  "it",
  "cs",
  "ja",
  "zh-CN",
  "uk",
  "ko",
  "pt",
  "zh-TW",
  "pt-BR",
  "nl",
  "sv",
  "da",
  "fi",
  "he",
  "ca",
  "ru",
];

interface Options {
  langs: string[];
  all: boolean;
  limit: number;
  batch: number;
  baseUrl: string;
  model: string;
  dry: boolean;
  temperature: number;
}

function parseArgs(argv: string[]): Options {
  const options: Options = {
    langs: [],
    all: false,
    limit: 0,
    batch: 10,
    baseUrl: process.env.MUNCHKIN_LLM_URL ?? "http://127.0.0.1:1234",
    model: process.env.MUNCHKIN_LLM_MODEL ?? "index-translate-9b",
    dry: false,
    temperature: 0.2,
  };
  const value = (index: number, flag: string): string => {
    const next = argv[index];
    if (next === undefined) throw new Error(`${flag} needs a value`);
    return next;
  };
  for (let i = 0; i < argv.length; i += 1) {
    const arg = argv[i];
    if (arg === "--all") options.all = true;
    else if (arg === "--dry") options.dry = true;
    else if (arg === "--lang") {
      options.langs.push(value(i + 1, "--lang"));
      i += 1;
    } else if (arg === "--limit") {
      options.limit = Number(value(i + 1, "--limit"));
      i += 1;
    } else if (arg === "--batch") {
      options.batch = Number(value(i + 1, "--batch"));
      i += 1;
    } else if (arg === "--base-url") {
      options.baseUrl = value(i + 1, "--base-url");
      i += 1;
    } else if (arg === "--model") {
      options.model = value(i + 1, "--model");
      i += 1;
    } else if (arg === "--temperature") {
      options.temperature = Number(value(i + 1, "--temperature"));
      i += 1;
    } else if (arg === "--help" || arg === "-h") {
      console.log(
        "usage: translate_po.mts (--lang <code>... | --all) [--limit N] [--batch N] [--dry]",
      );
      process.exit(0);
    } else {
      throw new Error(`unknown argument: ${arg}`);
    }
  }
  if (!options.all && options.langs.length === 0) {
    throw new Error("pass --lang <code> or --all");
  }
  return options;
}

function unquote(value: string): string {
  let result = "";
  for (let i = 0; i < value.length; i += 1) {
    if (value[i] !== "\\" || i + 1 >= value.length) {
      result += value[i];
      continue;
    }
    const next = value[i + 1] ?? "";
    const map: Record<string, string> = {
      n: "\n",
      r: "\r",
      t: "\t",
      '"': '"',
      "\\": "\\",
    };
    result += map[next] ?? `\\${next}`;
    i += 1;
  }
  return result;
}

function escapePo(value: string): string {
  return value
    .replace(/\\/g, "\\\\")
    .replace(/"/g, '\\"')
    .replace(/\r/g, "\\r")
    .replace(/\t/g, "\\t")
    .replace(/\n/g, "\\n");
}

interface Entry {
  key: string;
  msgid: string;
  raw: string;
  index: number;
}

function parsePo(file: string): { header: string; entries: Entry[] } {
  const text = fs.readFileSync(file, "utf8").replace(/\r\n/g, "\n");
  const blocks = text.split(/\n\s*\n/);
  const header = blocks[0] ?? "";
  const entries: Entry[] = [];
  blocks.slice(1).forEach((block, index) => {
    const key = /^msgctxt "(.*)"$/m.exec(block)?.[1];
    const id = /^msgid "(.*)"$/m.exec(block)?.[1];
    if (key === undefined || id === undefined) return;
    entries.push({ key, msgid: unquote(id), raw: block, index });
  });
  return { header, entries };
}

function msgstrOf(raw: string): string {
  const match = /^msgstr "(.*)"$/m.exec(raw)?.[1];
  return match === undefined ? "" : unquote(match);
}

function isEmpty(raw: string): boolean {
  return msgstrOf(raw).trim() === "";
}

function withTranslation(raw: string, value: string): string {
  return raw.replace(/^msgstr ".*"$/m, `msgstr "${escapePo(value)}"`);
}

function writeAtomic(file: string, text: string): void {
  const temp = `${file}.part`;
  fs.writeFileSync(temp, text, "utf8");
  fs.renameSync(temp, file);
}

function placeholders(text: string): string[] {
  const found = [
    ...text.matchAll(/\{[^}]+\}/g),
    ...text.matchAll(/\[[^\]]+\]/g),
    ...text.matchAll(/<[^>]+>/g),
  ].map((match) => match[0]);
  return [...new Set(found)].sort();
}

function samePlaceholders(source: string, target: string): boolean {
  const a = placeholders(source);
  const b = placeholders(target);
  return a.length === b.length && a.every((item, index) => item === b[index]);
}

function logPath(lang: string): string {
  fs.mkdirSync(LOG_DIR, { recursive: true });
  return path.join(LOG_DIR, `${lang}.log`);
}

function log(lang: string, line: string): void {
  const stamp = new Date().toISOString().slice(11, 19);
  const text = `[${stamp}] ${line}`;
  console.log(text);
  fs.appendFileSync(logPath(lang), `${text}\n`, "utf8");
}

async function chat(
  options: Options,
  system: string,
  user: string,
  maxTokens: number,
): Promise<string> {
  const response = await fetch(`${options.baseUrl}/v1/chat/completions`, {
    method: "POST",
    headers: { "content-type": "application/json" },
    body: JSON.stringify({
      model: options.model,
      temperature: options.temperature,
      max_tokens: maxTokens,
      reasoning_effort: "none",
      messages: [
        { role: "system", content: system },
        { role: "user", content: user },
      ],
    }),
  });
  if (!response.ok) {
    throw new Error(
      `HTTP ${response.status}: ${(await response.text()).slice(0, 200)}`,
    );
  }
  const data = (await response.json()) as {
    choices?: Array<{ message?: { content?: string } }>;
  };
  return data.choices?.[0]?.message?.content ?? "";
}

/**
 * The model breaks JSON on quotes/newlines inside translations, so the wire
 * format is one `<id>\t<translation>` line per entry. Tabs are rare in game
 * text and survive unescaped quotes.
 */
function parseTsv(text: string, ids: Set<number>): Map<number, string> {
  const result = new Map<number, string>();
  for (const line of text.split(/\r?\n/)) {
    const wrapped = /^<\s*(\d+)\s*><TAB><(.*)>$/.exec(line.trim());
    const match = wrapped ?? /^\s*(\d+)\s*[.)\-: \t]\s*(.+)$/.exec(line);
    if (!match) continue;
    const id = Number(match[1]);
    const value = (match[2] ?? "").trim();
    if (!ids.has(id) || !value) continue;
    result.set(id, value);
  }
  return result;
}

async function translateBatch(
  options: Options,
  lang: string,
  langName: string,
  batch: Array<{ n: number; key: string; source: string }>,
  contextBefore: Array<{ source: string; target: string }>,
  contextAfter: string,
): Promise<Map<number, string>> {
  const system =
    `You are a professional localizer of the board game Munchkin. Translate from English into ${langName}. ` +
    `Keep the humor, tone and meaning. Keep placeholders like {0}, [name], tags like <b>, ` +
    `the same number of line breaks, and ALL-CAPS style. ` +
    `Reply with one line per id. Each line: the id, then a real TAB character, then the translation. ` +
    `Example:
1	Bonjour
2	Au revoir
` +
    `No JSON, no angle brackets, no quotes around the line, no markdown, no explanations.`;

  const before = contextBefore
    .map((item) => `EN: ${item.source}\n${langName}: ${item.target}`)
    .join("\n");
  const after = contextAfter ? `Next line (source only): ${contextAfter}` : "";
  const payload = batch.map((item) => ({ i: item.n, src: item.source }));
  const user =
    `${before ? `Context, already translated:\n${before}\n\n` : ""}` +
    `Translate these ${batch.length} line(s):\n${JSON.stringify(payload)}\n` +
    `${after ? `\n${after}` : ""}`;

  const ids = new Set(batch.map((item) => item.n));
  const maxTokens = Math.max(512, batch.length * 160);
  let reply = await chat(options, system, user, maxTokens);
  let parsed = parseTsv(reply, ids);
  if (parsed.size === 0) {
    reply = await chat(
      options,
      `${system}\nYour previous answer had no usable lines. Reply again, one "<id><TAB><translation>" line per id, nothing else.`,
      user,
      maxTokens,
    );
    parsed = parseTsv(reply, ids);
  }
  if (parsed.size === 0) {
    throw new Error(
      `model returned no usable lines; raw=${JSON.stringify(reply.slice(0, 300))}`,
    );
  }

  const result = new Map<number, string>();
  for (const [id, target] of parsed) {
    const source = batch.find((line) => line.n === id)?.source;
    if (source === undefined) continue;
    if (!samePlaceholders(source, target)) continue;
    if (
      (source.match(/\n/g) ?? []).length !== (target.match(/\n/g) ?? []).length
    )
      continue;
    result.set(id, target);
  }
  return result;
}

async function runLanguage(lang: string, options: Options): Promise<number> {
  const file = path.join(PO_DIR, `${lang}.po`);
  if (!fs.existsSync(file)) {
    log(lang, `missing ${path.relative(ROOT, file)}`);
    return 0;
  }
  if (lang === "en") return 0;

  const langName = LANGUAGE_NAMES[lang] ?? lang;
  const { header, entries } = parsePo(file);
  const pending = entries.filter(
    (entry) => isEmpty(entry.raw) && !entry.key.startsWith("eula."),
  );
  const selected =
    options.limit > 0 ? pending.slice(0, options.limit) : pending;

  log(
    lang,
    `pending=${pending.length} selected=${selected.length} model=${options.model}`,
  );
  if (selected.length === 0) return 0;

  const allowlistFile = path.join(
    ROOT,
    "tests",
    "fixtures",
    "qa-allowlist.txt",
  );
  const allowlist = new Set<string>();
  if (fs.existsSync(allowlistFile)) {
    for (const line of fs.readFileSync(allowlistFile, "utf8").split("\n")) {
      const key = line.trim();
      if (key && !key.startsWith("#")) allowlist.add(key);
    }
  }

  let done = 0;
  let failed = 0;
  const byIndex = new Map(entries.map((entry) => [entry.key, entry]));

  for (let offset = 0; offset < selected.length; offset += options.batch) {
    const chunk = selected.slice(offset, offset + options.batch);
    const batch = chunk.map((entry, index) => ({
      n: index + 1,
      key: entry.key,
      source: entry.msgid,
    }));

    // Context: up to two translated predecessors and one following source.
    const firstIndex = entries.findIndex(
      (entry) => entry.key === chunk[0]?.key,
    );
    const contextBefore: Array<{ source: string; target: string }> = [];
    for (
      let back = firstIndex - 1;
      back >= 0 && contextBefore.length < 2;
      back -= 1
    ) {
      const previous = entries[back];
      if (!previous) continue;
      const target = msgstrOf(previous.raw);
      if (target.trim())
        contextBefore.unshift({ source: previous.msgid, target });
    }
    const lastIndex = entries.findIndex(
      (entry) => entry.key === chunk.at(-1)?.key,
    );
    const nextEntry = entries[lastIndex + 1];

    let translations: Map<number, string>;
    try {
      translations = await translateBatch(
        options,
        lang,
        langName,
        batch,
        contextBefore,
        nextEntry?.msgid ?? "",
      );
    } catch (error) {
      failed += chunk.length;
      log(
        lang,
        `batch ${Math.floor(offset / options.batch) + 1} failed: ${(error as Error).message}`,
      );
      await sleep(800);
      continue;
    }

    for (const [n, target] of translations) {
      const item = batch.find((line) => line.n === n);
      if (!item) continue;
      const entry = byIndex.get(item.key);
      if (!entry) continue;
      if (target === item.source && !allowlist.has(item.key)) {
        failed += 1;
        continue;
      }
      entry.raw = withTranslation(entry.raw, target);
      done += 1;
    }

    if (options.dry) {
      for (const item of batch) {
        const target = translations.get(item.n);
        console.log(
          `${item.key}\n  EN: ${item.source}\n  ${lang}: ${target ?? "<none>"}`,
        );
      }
    } else {
      const ordered = entries.map((entry) => entry.raw);
      writeAtomic(file, `${header}\n\n${ordered.join("\n\n")}\n`);
    }
    log(lang, `progress ${done}/${selected.length} (failed ${failed})`);
    if (options.limit === 0 || done + failed < selected.length) {
      await sleep(150);
    }
  }

  log(lang, `done=${done} failed=${failed}`);
  return done;
}

async function main(): Promise<number> {
  const options = parseArgs(process.argv.slice(2));
  const langs = options.all ? ALL_ORDER : options.langs;
  for (const lang of langs) {
    try {
      await runLanguage(lang, options);
    } catch (error) {
      log(lang, `run failed: ${(error as Error).message}`);
    }
  }
  return 0;
}

process.exitCode = await main();
