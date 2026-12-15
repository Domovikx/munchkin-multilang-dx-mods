#!/usr/bin/env node
/**
 * Build the full CJK runtime subsets for the plugin (dev-only, local sources).
 *
 * For each CJK target language it collects every non-ASCII character from the
 * compiled table (dist/languages/<code>.txt), the game base table when present
 * (tmp/extract-ts/<locale>.txt) and the dropdown label, then subsets the Noto
 * Serif variable TTF at wght=600 into runtime/MunchkinMultilang/fonts/*.cjk.ttf.
 *
 * Usage:
 *   node tools/fonts/build_cjk_subsets.mts [--dry]
 */
import fs from "node:fs";
import path from "node:path";
import subsetFont from "subset-font";

const ROOT = process.cwd();
const FONT_DIR = path.join(ROOT, "tmp", "font-casting", "fonts");
const OUT_DIR = path.join(ROOT, "runtime", "MunchkinMultilang", "fonts");
const DIST_DIR = path.join(ROOT, "dist", "languages");
const BASE_DIR = path.join(ROOT, "tmp", "extract-ts");

type Job = {
  lang: string;
  base: string;
  src: string;
  dst: string;
  label: string;
};

const JOBS: Job[] = [
  {
    lang: "ja",
    base: "ja_JP.txt",
    src: "NotoSerifJP[wght].ttf",
    dst: "NotoSerifJP.cjk.ttf",
    label: "日本語",
  },
  {
    lang: "zh-CN",
    base: "zh_CN.txt",
    src: "NotoSerifSC[wght].ttf",
    dst: "NotoSerifSC.cjk.ttf",
    label: "简体中文",
  },
  {
    lang: "zh-TW",
    base: "zh_TW.txt",
    src: "NotoSerifTC[wght].ttf",
    dst: "NotoSerifTC.cjk.ttf",
    label: "繁體中文",
  },
  {
    lang: "ko",
    base: "ko_KR.txt",
    src: "NotoSerifKR[wght].ttf",
    dst: "NotoSerifKR.cjk.ttf",
    label: "한국어",
  },
];

function collectChars(text: string, into: Set<string>): void {
  for (const ch of text) {
    const cp = ch.codePointAt(0) ?? 0;
    if (cp <= 0x7f) continue;
    if (cp >= 0xd800 && cp <= 0xdfff) continue;
    if (cp >= 0x10000) continue;
    into.add(ch);
  }
}

const dry = process.argv.includes("--dry");

for (const job of JOBS) {
  const chars = new Set<string>();
  collectChars(job.label, chars);

  const distPath = path.join(DIST_DIR, `${job.lang}.txt`);
  if (!fs.existsSync(distPath)) {
    console.error(
      `missing ${path.relative(ROOT, distPath)}; run npm run build:lang first`,
    );
    process.exit(2);
  }
  collectChars(fs.readFileSync(distPath, "utf8"), chars);

  const basePath = path.join(BASE_DIR, job.base);
  if (fs.existsSync(basePath)) {
    collectChars(fs.readFileSync(basePath, "utf8"), chars);
  }

  const srcPath = path.join(FONT_DIR, job.src);
  if (!fs.existsSync(srcPath)) {
    console.error(`missing source font ${path.relative(ROOT, srcPath)}`);
    process.exit(2);
  }

  const text = [...chars].sort().join("");
  const outPath = path.join(OUT_DIR, job.dst);
  if (dry) {
    console.log(
      `${job.lang}: ${chars.size} chars -> ${path.relative(ROOT, outPath)} (dry)`,
    );
    continue;
  }

  const input = fs.readFileSync(srcPath);
  const out = await subsetFont(input, text, {
    targetFormat: "sfnt",
    variationAxes: { wght: 600 },
  });
  fs.writeFileSync(outPath, out);
  console.log(
    `${job.lang}: ${chars.size} chars, ${path.relative(ROOT, srcPath)} ${input.length} -> ${path.relative(ROOT, outPath)} ${out.length}`,
  );
}
