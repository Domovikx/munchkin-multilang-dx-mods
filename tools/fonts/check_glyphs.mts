#!/usr/bin/env node
/**
 * Unicode glyph coverage of TTF/OTF fonts (dev-only).
 *
 * Answers one question: does a font contain every character a language (or an
 * arbitrary string / codepoint range) needs? It never modifies fonts and is not
 * shipped with the mod.
 *
 * Usage:
 *   node tools/fonts/check_glyphs.mts font.ttf --lang ru
 *   node tools/fonts/check_glyphs.mts fonts_dir/ --lang ru,pl,cs,tr
 *   node tools/fonts/check_glyphs.mts font.ttf --text "«»—…№"
 *   node tools/fonts/check_glyphs.mts font.ttf --text-file sample_ru.txt
 *   node tools/fonts/check_glyphs.mts font.ttf --cps "U+0400-04FF,U+2116"
 *   node tools/fonts/check_glyphs.mts --list-langs
 *
 * Exit codes: 0 = all requested characters covered, 1 = missing glyphs,
 * 2 = bad input / unreadable font.
 */
import fs from "node:fs";
import path from "node:path";
import * as fontkit from "fontkit";

const FONT_SUFFIXES = new Set([".ttf", ".otf", ".ttc", ".otc"]);

/** Alphabets that must render for a full translation (upper and lower listed on purpose). */
export const LANG_PRESETS: Record<string, string> = {
  ru: "абвгдеёжзийклмнопрстуфхцчшщъыьэюя" + "АБВГДЕЁЖЗИЙКЛМНОПРСТУФХЦЧШЩЪЫЬЭЮЯ",
  be: "абвгдеёжзійклмнопрстуўфхцчшыьэюя" + "АБВГДЕЁЖЗІЙКЛМНОПРСТУЎФХЦЧШЫЬЭЮЯ",
  uk: "абвгґдеєжзиіїйклмнопрстуфхцчшщьюя" + "АБВГҐДЕЄЖЗИІЇЙКЛМНОПРСТУФХЦЧШЩЬЮЯ",
  pl: "ąćęłńóśźżĄĆĘŁŃÓŚŹŻ",
  cs: "áčďéěíňóřšťúůýžÁČĎÉĚÍŇÓŘŠŤÚŮÝŽ",
  sk: "áäčďéíĺľňóôŕšťúýžÁÄČĎÉÍĹĽŇÓÔŔŠŤÚÝŽ",
  tr: "çğıİöşüÇĞIÖŞÜ",
  de: "äöüßÄÖÜ",
  fr: "àâæçéèêëîïôœùûüÿÀÂÆÇÉÈÊËÎÏÔŒÙÛÜŸ",
  es: "áéíóúüñ¿¡ÁÉÍÓÚÜÑ",
  it: "àèéìíîòóùúÀÈÉÌÍÎÒÓÙÚ",
  pt: "áâãàçéêíóôõúüÁÂÃÀÇÉÊÍÓÔÕÚÜ",
  ja:
    "あいうえおかきくけこさしすせそたちつてとなにぬねのはひふへほ" +
    "まみむめもやゆよらりるれろわをん" +
    "アイウエオカキクケコサシスセソタチツテトナニヌネノハヒフヘホ" +
    "マミムメモヤユヨラリルレロワヲン" +
    "漢字日本語",
  zh:
    "的一是不了人我在有他这为之大来以个中上们到说国和地也子时道出而要于就下得可" +
    "你年生自会那后能对着事其里所去行过家十用发天如然作方成者多日都三小军二无同么" +
    "经法当起与好看学进种将还分此心前面又定见只主没公从",
  ko:
    "가나다라마바사아자차카타파하거너더러머버서어저처커터퍼허고노도로모보소오" +
    "조초코토포호구누두루무부수우주추쿠투푸후기니디리미비시이지치키티피히한국어",
};

export const LANG_ORDER = [
  "ru",
  "be",
  "pl",
  "cs",
  "tr",
  "ja",
  "zh",
  "ko",
  "de",
  "fr",
  "es",
  "it",
  "pt",
  "uk",
  "sk",
];

type Options = {
  fonts: string[];
  lang?: string;
  texts: string[];
  textFiles: string[];
  cps?: string;
  ttcIndex: number;
  limit: number | null;
  names: boolean;
  json: boolean;
  listLangs: boolean;
};

function fail(message: string): never {
  process.stderr.write(`${message}\n`);
  process.exit(2);
}

function parseArgs(argv: string[]): Options {
  const options: Options = {
    fonts: [],
    texts: [],
    textFiles: [],
    ttcIndex: 0,
    limit: 40,
    names: false,
    json: false,
    listLangs: false,
  };

  const value = (index: number, flag: string): string => {
    const next = argv[index];
    if (next === undefined) fail(`${flag} needs a value`);
    return next;
  };

  for (let i = 0; i < argv.length; i += 1) {
    const arg = argv[i];
    if (arg === undefined) continue;
    switch (arg) {
      case "--lang":
        options.lang = value(i + 1, "--lang");
        i += 1;
        break;
      case "--text":
        options.texts.push(value(i + 1, "--text"));
        i += 1;
        break;
      case "--text-file":
        options.textFiles.push(value(i + 1, "--text-file"));
        i += 1;
        break;
      case "--cps":
        options.cps = value(i + 1, "--cps");
        i += 1;
        break;
      case "--ttc-index":
        options.ttcIndex = Number(value(i + 1, "--ttc-index"));
        i += 1;
        break;
      case "--limit":
        options.limit = Number(value(i + 1, "--limit"));
        i += 1;
        break;
      case "--full":
        options.limit = 0;
        break;
      case "--names":
        options.names = true;
        break;
      case "--json":
        options.json = true;
        break;
      case "--list-langs":
        options.listLangs = true;
        break;
      case "--help":
      case "-h":
        console.log("see tools/fonts/check_glyphs.mts header for usage");
        process.exit(0);
        break;
      default:
        if (arg.startsWith("--")) fail(`unknown option: ${arg}`);
        options.fonts.push(arg);
    }
  }

  return options;
}

function collectFonts(inputs: string[]): string[] {
  const result: string[] = [];
  for (const input of inputs) {
    const stat = fs.statSync(input, { throwIfNoEntry: false });
    if (!stat) fail(`not a file or directory: ${input}`);
    if (stat.isDirectory()) {
      for (const child of fs.readdirSync(input).sort()) {
        const full = path.join(input, child);
        if (
          fs.statSync(full).isFile() &&
          FONT_SUFFIXES.has(path.extname(child).toLowerCase())
        ) {
          result.push(full);
        }
      }
    } else {
      result.push(input);
    }
  }

  const seen = new Set<string>();
  return result.filter((file) => {
    const key = path.resolve(file).toLowerCase();
    if (seen.has(key)) return false;
    seen.add(key);
    return true;
  });
}

function parseCps(spec: string): number[] {
  const result = new Set<number>();
  for (const part of spec.trim().split(/[\s,;]+/)) {
    if (!part) continue;
    const match =
      /^[Uu]\+([0-9A-Fa-f]{2,6})(?:-[Uu]?\+?([0-9A-Fa-f]{2,6}))?$/.exec(part);
    if (!match) {
      fail(
        `bad codepoint token: ${JSON.stringify(part)} (expected U+XXXX or U+XXXX-YYYY)`,
      );
    }
    const startHex = match[1] ?? "";
    const endHex = match[2];
    let start = Number.parseInt(startHex, 16);
    let end = endHex ? Number.parseInt(endHex, 16) : start;
    if (start > end) [start, end] = [end, start];
    if (end > 0x10ffff)
      fail(`codepoint out of range: U+${end.toString(16).toUpperCase()}`);
    for (let cp = start; cp <= end; cp += 1) result.add(cp);
  }
  return [...result].sort((a, b) => a - b);
}

function buildRequested(options: Options): Record<string, string> {
  const requested: Record<string, string> = {};
  let langs: string[] = [];

  if (options.lang) {
    langs = options.lang
      .split(",")
      .map((item) => item.trim())
      .filter(Boolean);
  } else if (
    options.texts.length === 0 &&
    options.textFiles.length === 0 &&
    !options.cps
  ) {
    langs = [...LANG_ORDER];
  }

  const unknown = langs.filter((lang) => !(lang in LANG_PRESETS));
  if (unknown.length > 0) {
    fail(
      `unknown language(s): ${unknown.join(", ")}\nknown: ${LANG_ORDER.join(", ")}`,
    );
  }
  for (const lang of langs) requested[lang] = LANG_PRESETS[lang] ?? "";

  options.texts.forEach((text, index) => {
    requested[`text${index + 1}`] = text;
  });

  options.textFiles.forEach((file, index) => {
    let content: string;
    try {
      content = fs.readFileSync(file, "utf8");
    } catch (error) {
      fail(`cannot read ${file}: ${(error as Error).message}`);
    }
    requested[path.basename(file) || `file${index + 1}`] = content ?? "";
  });

  if (options.cps) {
    requested.cps = parseCps(options.cps)
      .filter((cp) => !(cp >= 0xd800 && cp <= 0xdfff))
      .map((cp) => String.fromCodePoint(cp))
      .join("");
  }

  if (Object.keys(requested).length === 0) {
    fail("nothing to check: pass --lang, --text, --text-file or --cps");
  }
  return requested;
}

function printable(char: string): string {
  if (char === "\n") return "\\n";
  if (char === "\t") return "\\t";
  if (char === "\r") return "\\r";
  if (char === " ") return "␠";
  return char;
}

function openFont(file: string, ttcIndex: number): fontkit.Font {
  const opened = fontkit.openSync(file) as fontkit.Font & {
    fonts?: fontkit.Font[];
  };
  // A TTC collection exposes `fonts`; a single Font also has getFont(variation),
  // so checking for that method would misfire.
  if (Array.isArray(opened.fonts) && opened.fonts.length > 0) {
    const index = Math.min(ttcIndex, opened.fonts.length - 1);
    return opened.fonts[index] ?? opened;
  }
  return opened;
}

function report(
  file: string,
  font: fontkit.Font,
  requested: Record<string, string>,
  options: Options,
): { ok: boolean; data: unknown } {
  const family = font.familyName || "?";
  const subfamily = font.subfamilyName || "";
  const numGlyphs = font.numGlyphs;
  const results: Record<string, unknown> = {};
  let ok = true;

  for (const [name, text] of Object.entries(requested)) {
    const needed = [
      ...new Set(
        [...text]
          .filter((ch) => !/\s/.test(ch))
          .map((ch) => ch.codePointAt(0)!),
      ),
    ].sort((a, b) => a - b);
    const missing = needed.filter((cp) => !font.hasGlyphForCodePoint(cp));
    const covered = needed.length - missing.length;
    const checkOk = missing.length === 0;
    ok = ok && checkOk;

    results[name] = {
      required: needed.length,
      covered,
      missing: missing.map((cp) => ({
        codepoint: `U+${cp.toString(16).toUpperCase().padStart(4, "0")}`,
        char: String.fromCodePoint(cp),
      })),
    };

    if (options.json) continue;

    const label = name.padEnd(14);
    if (checkOk) {
      console.log(`  ${label} OK        ${covered}/${needed.length}`);
      continue;
    }

    const limit = options.limit === null ? missing.length : options.limit;
    const shown = limit === 0 ? missing : missing.slice(0, limit);
    const chars = shown
      .map((cp) => printable(String.fromCodePoint(cp)))
      .join(" ");
    const cps = shown
      .map((cp) => `U+${cp.toString(16).toUpperCase().padStart(4, "0")}`)
      .join(" ");
    const more =
      shown.length === missing.length
        ? ""
        : `  (+${missing.length - shown.length} more, use --full)`;
    console.log(
      `  ${label} MISSING ${missing.length}/${needed.length}: ${chars}   [${cps}]${more}`,
    );
    if (options.names) {
      for (const cp of shown) {
        const char = String.fromCodePoint(cp);
        console.log(
          `      U+${cp.toString(16).toUpperCase().padStart(4, "0")}  ${printable(char)}`,
        );
      }
    }
  }

  if (!options.json) {
    console.log(
      `\n${path.basename(file)}  [${family}${subfamily ? ` ${subfamily}` : ""}]`,
    );
    console.log(`  glyphs=${numGlyphs}`);
  }

  return {
    ok,
    data: { path: file, family, subfamily, glyphs: numGlyphs, ok, results },
  };
}

function main(): number {
  const options = parseArgs(process.argv.slice(2));

  if (options.listLangs) {
    for (const lang of LANG_ORDER)
      console.log(`${lang}: ${LANG_PRESETS[lang]}`);
    return 0;
  }
  if (options.fonts.length === 0) fail("no fonts given");
  if (options.limit !== null && options.limit < 0) fail("--limit must be >= 0");

  const fonts = collectFonts(options.fonts);
  if (fonts.length === 0) fail("no font files found");

  const requested = buildRequested(options);
  const reports: unknown[] = [];
  let allOk = true;

  for (const file of fonts) {
    let font: fontkit.Font;
    try {
      font = openFont(file, options.ttcIndex);
    } catch (error) {
      fail(`cannot read font ${file}: ${(error as Error).message}`);
    }
    const { ok, data } = report(file, font, requested, options);
    allOk = allOk && ok;
    reports.push(data);
    (font as { close?: () => void }).close?.();
  }

  if (options.json) {
    console.log(JSON.stringify({ fonts: reports, ok: allOk }, null, 2));
  }

  return allOk ? 0 : 1;
}

process.exitCode = main();
