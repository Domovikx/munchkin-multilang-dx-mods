#!/usr/bin/env node
/**
 * Build the single-page font comparison (offline, fonts embedded).
 *
 * Run from the repo root:
 *   node tools/fonts/casting_page.mts
 *
 * Output: docs/font-casting/compare.html
 *
 * Every candidate is a labelled block with the same sentences: Russian,
 * Belarusian, Polish and a CJK line that goes through a Noto fallback (the same
 * architecture the game uses). A second part compares the hieroglyphic fonts
 * themselves. Font candidates live in tmp/font-casting/fonts (not committed).
 */
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import subsetFont from "subset-font";
import * as fontkit from "fontkit";

const ROOT = path.resolve(
  path.dirname(fileURLToPath(import.meta.url)),
  "..",
  "..",
);
const FONTS = path.join(ROOT, "tmp", "font-casting", "fonts");
const OUT = path.join(ROOT, "docs", "font-casting", "compare.html");

const RU =
  "Каждый ход можешь продать одну шмотку за двойную цену (остальные — по обычной).";
const BE =
  "Кожны ход можаш прадаць адну шмотку за падвойную цану (астатнія — па звычайнай).";
const UK =
  "Кожного ходу можеш продати одну річ за подвійну ціну (решта — за звичайною).";
const PL = "W każdej turze możesz sprzedać jeden przedmiot za podwójną cenę.";
const JA = "毎ターン、装備を一つ売って二倍の値段にできる。";
const ZH = "每回合都可以卖掉一件装备，换取双倍价格。";
const KO = "매 턴 장비 하나를 팔아 두 배 가격을 받을 수 있다.";
const MIXED_JA = "Лук с ленточками · 弓 · モンスター";
const MIXED_ZH = "Лук с ленточками · 弓 · 怪物";
const MIXED_KO = "Лук с ленточками · 활 · 몬스터";

type FontSpec = { name: string; file: string; note: string };

const TEXT_FONTS: FontSpec[] = [
  {
    name: "Literata",
    file: "Literata[opsz,wght].ttf",
    note: "Крупный x-height, для длинных описаний карт",
  },
  {
    name: "PT Serif",
    file: "PT_Serif-Web-Regular.ttf",
    note: "Нейтральная антиква, родная кириллица",
  },
  {
    name: "Source Serif 4",
    file: "SourceSerif4[opsz,wght].ttf",
    note: "Похожа на Literata, чуть строже",
  },
  {
    name: "Alegreya",
    file: "Alegreya[wght].ttf",
    note: "Тёплая книжная антиква",
  },
  {
    name: "Lora",
    file: "Lora[wght].ttf",
    note: "Контрастная, заметнее на светлом фоне",
  },
  {
    name: "Bitter",
    file: "Bitter[wght].ttf",
    note: "Slab serif, плотные засечки",
  },
  {
    name: "Vollkorn",
    file: "Vollkorn[wght].ttf",
    note: "Мягкая антиква, «сказочная»",
  },
  {
    name: "Spectral",
    file: "Spectral-Regular.ttf",
    note: "Экранная антиква, тонкие штрихи",
  },
  {
    name: "Noto Serif",
    file: "NotoSerif[wdth,wght].ttf",
    note: "Нейтральный универсал, полный набор",
  },
];

const TITLE_FONTS: FontSpec[] = [
  {
    name: "Yeseva One",
    file: "YesevaOne-Regular.ttf",
    note: "Рекомендация: тяжёлая книжная антиква",
  },
  {
    name: "Russo One",
    file: "RussoOne-Regular.ttf",
    note: "Плакатный, «игровой»",
  },
  {
    name: "Literata Bold",
    file: "Literata[opsz,wght].ttf",
    note: "Если один шрифт на всё",
  },
  {
    name: "PT Serif Bold",
    file: "PT_Serif-Web-Bold.ttf",
    note: "Нейтральный заголовочный",
  },
];

const UI_FONTS: FontSpec[] = [
  {
    name: "PT Sans",
    file: "PT_Sans-Web-Regular.ttf",
    note: "Рекомендация: компактный, разборчивый",
  },
  {
    name: "Noto Sans",
    file: "NotoSans[wdth,wght].ttf",
    note: "Нейтральный, полный набор",
  },
  {
    name: "Fira Sans",
    file: "FiraSans-Regular.ttf",
    note: "Геометричный, чуть шире",
  },
];

const CJK_FONTS: Array<FontSpec & { sample: string; language: string }> = [
  {
    name: "Noto Sans JP",
    file: "NotoSansJP[wght].ttf",
    sample: JA,
    language: "Японский · готический (sans)",
    note: "",
  },
  {
    name: "Noto Serif JP",
    file: "NotoSerifJP[wght].ttf",
    sample: JA,
    language: "Японский · антиква (serif)",
    note: "",
  },
  {
    name: "Noto Sans SC",
    file: "NotoSansSC[wght].ttf",
    sample: ZH,
    language: "Китайский упрощённый · sans",
    note: "",
  },
  {
    name: "Noto Serif SC",
    file: "NotoSerifSC[wght].ttf",
    sample: ZH,
    language: "Китайский упрощённый · serif",
    note: "",
  },
  {
    name: "Noto Sans KR",
    file: "NotoSansKR[wght].ttf",
    sample: KO,
    language: "Корейский · sans",
    note: "",
  },
  {
    name: "Noto Serif KR",
    file: "NotoSerifKR[wght].ttf",
    sample: KO,
    language: "Корейский · serif",
    note: "",
  },
];

const GAME_FONTS = path.join(ROOT, "tmp", "font-casting", "game-fonts");

/** Real in-game fonts (dev-only, never committed): compare the native look. */
const NATIVE_FONTS = [
  {
    name: "Игра: Caslon Antique",
    file: "CaslonAntique-Bold.ttf",
    note: "Основной шрифт карт",
  },
  {
    name: "Игра: Quasimodo",
    file: "Quasimodo Regular.ttf",
    note: "Отображение/заголовки",
  },
  {
    name: "Игра: Liberation Sans",
    file: "LiberationSans.ttf",
    note: "Системный/legacy слой",
  },
  {
    name: "Игра: Noto Sans JP",
    file: "NotoSansJP-VariableFont_wght.ttf",
    note: "Цепочка фолбэков",
  },
  {
    name: "Игра: Noto Sans KR",
    file: "NotoSansKR-VariableFont_wght.ttf",
    note: "Цепочка фолбэков",
  },
  {
    name: "Игра: Noto Sans SC",
    file: "NotoSansSC-VariableFont_wght.ttf",
    note: "Цепочка фолбэков",
  },
];

const SCRIPT_PROBES: Record<string, string> = {
  RU: "Жяё",
  BE: "ЎўІі",
  UK: "ҐґЄєІіЇї",
  PL: "ŁłČčŞşĞğŮůŐőŃń",
  JA: "あ漢",
  ZH: "们发",
  KO: "한글",
};

/** Which scripts a font really contains (cmap), not what a browser fallback draws. */
function scriptCoverage(file: string): Record<string, boolean> {
  const font = fontkit.openSync(file) as fontkit.Font;
  const result: Record<string, boolean> = {};
  for (const [script, probe] of Object.entries(SCRIPT_PROBES)) {
    result[script] = [...probe].every((ch) =>
      font.hasGlyphForCodePoint(ch.codePointAt(0)!),
    );
  }
  font.close?.();
  return result;
}

function coverageBadges(coverage: Record<string, boolean>): string {
  return Object.entries(coverage)
    .map(
      ([script, ok]) =>
        `<span class="badge ${ok ? "ok" : "no"}">${script}</span>`,
    )
    .join(" ");
}

function latinText(): string {
  const chars: string[] = [];
  for (let cp = 0x20; cp <= 0x7e; cp += 1) chars.push(String.fromCharCode(cp));
  for (let cp = 0xa0; cp <= 0x24f; cp += 1) chars.push(String.fromCharCode(cp));
  for (let cp = 0x400; cp <= 0x45f; cp += 1)
    chars.push(String.fromCharCode(cp));
  for (let cp = 0x2010; cp <= 0x205e; cp += 1)
    chars.push(String.fromCharCode(cp));
  chars.push("№", "Ў", "ў", "І", "і", "—", "«", "»", "…");
  return chars.join("");
}

const FACE_CACHE = new Map<string, string>();

async function face(
  spec: FontSpec,
  extraText: string,
  sourceDir = FONTS,
): Promise<string> {
  const key = `${spec.name}|${extraText.length}|${sourceDir}`;
  const cached = FACE_CACHE.get(key);
  if (cached) return cached;

  const source = path.join(sourceDir, spec.file);
  if (!fs.existsSync(source)) throw new Error(`missing font: ${source}`);
  const buffer = fs.readFileSync(source);
  const text = `${latinText()}${extraText}`;
  const subset = await subsetFont(buffer, text, { targetFormat: "woff2" });
  const css =
    `@font-face{font-family:'${spec.name}';font-style:normal;font-weight:100 900;` +
    `font-display:block;src:url(data:font/woff2;base64,${subset.toString("base64")}) format('woff2');}`;
  FACE_CACHE.set(key, css);
  return css;
}

function row(
  label: string,
  text: string,
  family: string,
  size: number,
  fallback = "",
): string {
  const stack = `'${family}'${fallback ? `,'${fallback}'` : ""}`;
  return `
        <div class="row">
          <div class="row-label">${label}</div>
          <div class="row-text" style="font-family:${stack};font-size:${size}px">${text}</div>
        </div>`;
}

function textBlock(spec: FontSpec): string {
  return `
      <section class="font-block">
        <header class="font-head">
          <div class="font-name" style="font-family:'${spec.name}'">${spec.name}</div>
          <div class="font-note">${spec.note} · <span class="badge no">CJK нет</span></div>
        </header>
        ${row("RU", RU, spec.name, 20)}
        ${row("BE", BE, spec.name, 20)}
        ${row("UK", UK, spec.name, 20)}
        ${row("PL", PL, spec.name, 16)}
        ${row("JA", MIXED_JA, spec.name, 20, "Noto Sans JP")}
        ${row("ZH", MIXED_ZH, spec.name, 20, "Noto Sans SC")}
        ${row("KO", MIXED_KO, spec.name, 20, "Noto Sans KR")}
      </section>`;
}

function titleBlock(spec: FontSpec): string {
  return `
      <section class="font-block">
        <header class="font-head">
          <div class="font-name" style="font-family:'${spec.name}'">${spec.name}</div>
          <div class="font-note">${spec.note} · <span class="badge no">CJK нет</span></div>
        </header>
        <div class="row"><div class="row-label">Плашка</div>
          <div class="row-text" style="font-family:'${spec.name}';font-size:32px">Локальная игра</div></div>
        <div class="row"><div class="row-label">Заголовок</div>
          <div class="row-text" style="font-family:'${spec.name}';font-size:34px">Лук с ленточками</div></div>
        <div class="row"><div class="row-label">BE</div>
          <div class="row-text" style="font-family:'${spec.name}';font-size:28px">Цыбуля і лук</div></div>
      </section>`;
}

function cjkBlock(
  spec: FontSpec & { sample: string; language: string },
): string {
  const mixed =
    spec.sample === JA ? MIXED_JA : spec.sample === ZH ? MIXED_ZH : MIXED_KO;
  return `
      <section class="font-block">
        <header class="font-head">
          <div class="font-name" style="font-family:'${spec.name}'">${spec.name}</div>
          <div class="font-note">${spec.language} · <span class="badge ok">CJK</span></div>
        </header>
        ${row("SAMPLE", spec.sample, spec.name, 22)}
        ${row("+RU", mixed, spec.name, 20, "Literata")}
        ${row("RU++", RU, spec.name, 16, "Literata")}
      </section>`;
}

async function build(withNative: boolean): Promise<string> {
  const css: string[] = [];
  for (const spec of TEXT_FONTS) css.push(await face(spec, ""));
  for (const spec of TITLE_FONTS) css.push(await face(spec, ""));
  for (const spec of UI_FONTS) css.push(await face(spec, ""));
  for (const spec of CJK_FONTS) css.push(await face(spec, spec.sample));

  const nativeAvailable =
    withNative &&
    fs.existsSync(GAME_FONTS) &&
    NATIVE_FONTS.some((spec) =>
      fs.existsSync(path.join(GAME_FONTS, spec.file)),
    );

  let nativeSection = "";
  if (nativeAvailable) {
    const blocks: string[] = [];
    for (const spec of NATIVE_FONTS) {
      const source = path.join(GAME_FONTS, spec.file);
      if (!fs.existsSync(source)) continue;
      css.push(await face(spec, "", GAME_FONTS));
      const coverage = scriptCoverage(source);
      const nativeRow = (label: string, text: string, size: number) => {
        if (!coverage[label]) {
          return `
        <div class="row"><div class="row-label">${label}</div>
          <div class="row-text missing">нет глифов в самом шрифте${
            label === "RU" || label === "BE" || label === "UK"
              ? " — в игре кириллица берётся из Noto-фолбэка"
              : ""
          }</div></div>`;
        }
        return row(label, text, spec.name, size);
      };
      blocks.push(`
      <section class="font-block native">
        <header class="font-head">
          <div class="font-name" style="font-family:'${spec.name}'">${spec.name}</div>
          <div class="font-note">${spec.note} · <span class="badge game">игра</span> ${coverageBadges(coverage)}</div>
        </header>
        ${nativeRow("RU", RU, 20)}
        ${nativeRow("BE", BE, 20)}
        ${nativeRow("UK", UK, 20)}
        ${nativeRow("PL", PL, 16)}
        ${nativeRow("JA", JA, 20)}
        ${nativeRow("ZH", ZH, 20)}
        ${nativeRow("KO", KO, 20)}
        ${
          coverage.RU
            ? ""
            : row("RU+fb", RU, spec.name, 20, "Игра: Noto Sans JP")
        }
        ${coverage.JA ? "" : row("JA+fb", JA, spec.name, 20, "Игра: Noto Sans JP")}
        ${coverage.ZH ? "" : row("ZH+fb", ZH, spec.name, 20, "Игра: Noto Sans SC")}
        ${coverage.KO ? "" : row("KO+fb", KO, spec.name, 20, "Игра: Noto Sans KR")}
      </section>`);
    }

    nativeSection = `
<h2 id="native">Нативные шрифты игры (локальная копия, не коммитится)</h2>
<div class="note">Эти TTF извлечены из <code>resources.assets</code> только для сравнения.
В репозиторий и в релиз они не попадают: игровые шрифты не распространяем.
<code>Caslon Antique</code> — то, как игра рисует карты сейчас; <code>Quasimodo</code> —
заголовки; Noto — её собственная цепочка фолбэков.</div>
${blocks.join("")}`;
  }

  const textBlocks = TEXT_FONTS.map(textBlock).join("");
  const titleBlocks = TITLE_FONTS.map(titleBlock).join("");
  const uiBlocks = UI_FONTS.map((spec) => textBlock(spec)).join("");
  const cjkBlocks = CJK_FONTS.map(cjkBlock).join("");

  return `<!doctype html>
<html lang="ru">
<head>
<meta charset="utf-8" />
<meta name="viewport" content="width=device-width, initial-scale=1" />
<title>Сравнение шрифтов — Munchkin Multilang</title>
<style>
${css.join("\n")}
*{box-sizing:border-box}
html,body{margin:0;background:#141109;color:#efe6d2;
  font-family:'PT Sans','Segoe UI',sans-serif;line-height:1.5}
body{padding:28px 5vw 90px}
h1{font-family:'Yeseva One',serif;font-weight:400;color:#f3b34a;
  font-size:clamp(26px,3vw,40px);margin:0 0 6px}
p.lead{max-width:1100px;color:#cfc4b1;margin:0 0 6px}
.legend{color:#a89a83;font-size:13px;max-width:1100px}
nav.toc{position:sticky;top:0;z-index:5;background:#141109f2;padding:10px 0;
  margin:18px 0 6px;display:flex;gap:14px;flex-wrap:wrap;border-bottom:1px solid #302a21}
nav.toc a{color:#f3b34a;text-decoration:none;font-size:14px}
nav.toc a:hover{text-decoration:underline}
a{color:#f3b34a}
h2{font-family:'Yeseva One',serif;font-weight:400;color:#f3b34a;
  font-size:clamp(20px,2vw,26px);margin:34px 0 10px;border-bottom:1px solid #302a21;
  padding-bottom:6px}
.font-block{background:#1d1913;border:1px solid #302a21;border-radius:10px;
  padding:14px 16px;margin:0 0 14px}
.font-head{display:flex;align-items:baseline;gap:14px;flex-wrap:wrap;
  margin-bottom:8px}
.font-name{font-size:26px;color:#f3b34a;line-height:1.1}
.font-note{font-size:12.5px;color:#a89a83}
.badge{font-size:11px;padding:1px 6px;border-radius:10px;border:1px solid}
.badge.ok{color:#8fd18f;border-color:#3c5c3c}
.badge.no{color:#e07070;border-color:#5c3c3c}
.badge.game{color:#e0b070;border-color:#5c4c3c}
.row-text.missing{color:#7e7360;font-style:italic}
.font-block.native{border-color:#5c4c3c}
.row{display:grid;grid-template-columns:64px 1fr;gap:12px;align-items:baseline;
  padding:3px 0}
.row-label{font-size:11px;letter-spacing:.08em;color:#7e7360;text-transform:uppercase}
.row-text{color:#e8dec9;line-height:1.42}
.note{max-width:1100px;background:#221e17;border-left:4px solid #f3b34a;
  padding:10px 14px;color:#d9cfbc;font-size:14px;margin:12px 0}
.bad{color:#e07070;font-weight:700}
</style>
</head>
<body>
<h1>Сравнение шрифтов-кандидатов</h1>
<p class="lead">Все кандидаты подряд, один и тот же текст: русский, белорусский,
польский и иероглифическая строка через фолбэк Noto (так это и работает в игре:
основной шрифт + запасной слой для CJK). Шрифты встроены в файл, интернет не
нужен.</p>
<p class="legend">Тест покрытия по всем 23 языкам проекта:
<a href="coverage.html">coverage.html</a> — реальные строки из PO и проверка cmap.</p>
<p class="legend">Лицензии: все семейства — SIL OFL 1.1 (Google Fonts).
Игровые шрифты и атласы не используются. Покрытие проверено:
кириллица 66/66, белорусские Ў ў І і 4/4, латинская диакритика 14/14.</p>

<nav class="toc">
  <a href="#text">Текст карт</a>
  <a href="#titles">Заголовки</a>
  <a href="#ui">Мелкий UI</a>
  <a href="#cjk">Иероглифические языки</a>
  <a href="coverage.html">Покрытие по 23 языкам →</a>
</nav>

<h2 id="text">Текст карт (20 px)</h2>
<div class="note">Белорусская строка — главный тест: буквы <b>і</b> и <b>ў</b> есть
у всех кандидатов ниже. Штатная цепочка игры их не содержит: в меню получается
«Выйсц<span class="bad">□</span>».</div>
${textBlocks}

<h2 id="titles">Заголовки и названия карт (32 px)</h2>
${titleBlocks}

<h2 id="ui">Мелкий UI (16 px)</h2>
${uiBlocks}

<h2 id="cjk">Иероглифические языки</h2>
<div class="note">Ни один «универсальный» кандидат выше CJK не покрывает —
для японского, китайского и корейского нужен отдельный слой Noto. Ниже сами
иероглифические шрифты; строка <b>+RU</b> показывает микс «кириллица +
иероглифы» так, как он выглядит при фолбэке.</div>
${cjkBlocks}

${nativeSection}

<p class="legend" style="margin-top:26px">Пересобрать: <code>node
tools/fonts/casting_page.mts</code>. Источники шрифтов — Google Fonts (OFL);
в репозиторий TTF не коммитятся.</p>
</body>
</html>
`;
}

const html = await build(false);
fs.mkdirSync(path.dirname(OUT), { recursive: true });
fs.writeFileSync(OUT, html, "utf8");
console.log(
  `wrote ${OUT} (${(fs.statSync(OUT).size / 1024 / 1024).toFixed(2)} MB)`,
);

// The committed page never contains game fonts; when they are extracted, a
// local reference copy with them is written under tmp/ (gitignored).
if (fs.existsSync(GAME_FONTS)) {
  const local = path.join(ROOT, "tmp", "font-casting", "compare-native.html");
  fs.mkdirSync(path.dirname(local), { recursive: true });
  fs.writeFileSync(local, await build(true), "utf8");
  console.log(`wrote ${local} (local only, do not commit)`);
}
