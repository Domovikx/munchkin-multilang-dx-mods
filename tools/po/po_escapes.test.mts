import assert from "node:assert/strict";
import test from "node:test";
import {
  countLineBreaks,
  escapePo,
  normalizePoField,
  normalizePoText,
  normalizeTableValue,
  unescapePo,
} from "./po_escapes.mts";

const BS = "\\";
const NL = `${BS}${BS}n`; // PO raw for table `\n` (literal backslash + n)
const TAB = `${BS}t`; // PO raw for a real tab
const QUOTE = `${BS}"`; // PO raw for a quote

test("normalizePoField: collapses double-escaped newlines", () => {
  assert.equal(normalizePoField(`${BS}${BS}${BS}${BS}n`), NL);
  assert.equal(normalizePoField(NL), NL);
  assert.equal(unescapePo(normalizePoField(`${BS}${BS}${BS}${BS}n`)), `${BS}n`);
});

test("normalizePoField: canonicalizes tabs, including old ja artifact", () => {
  assert.equal(normalizePoField(TAB), TAB);
  assert.equal(normalizePoField(`${BS}${BS}t`), TAB);
  assert.equal(normalizePoField(`${BS}${BS}${BS}${BS}t`), TAB);
  assert.equal(normalizePoField(`${BS}${BS}${BS}tt`), TAB);
  assert.equal(unescapePo(normalizePoField(`${BS}${BS}t`)), "\t");
});

test("normalizePoField: canonicalizes quotes and keeps canonical input", () => {
  assert.equal(normalizePoField(QUOTE), QUOTE);
  assert.equal(normalizePoField(`${BS}${BS}${BS}"`), QUOTE);
  assert.equal(unescapePo(normalizePoField(`${BS}${BS}${BS}"`)), '"');
  const canonical = `Line one${NL}Line two${TAB} ${QUOTE}x${QUOTE}`;
  assert.equal(normalizePoField(canonical), canonical);
});

test("normalizePoField: keeps a real newline escape for QA", () => {
  assert.equal(normalizePoField(`${BS}n`), `${BS}n`);
});

test("normalizePoText: rewrites only msgstr fields", () => {
  const input = [
    'msgctxt "k"',
    `msgid "a${NL}b${TAB}"`,
    `msgstr "x${BS}${BS}${BS}${BS}n${BS}${BS}t"`,
    "",
  ].join("\n");
  const { text, changed } = normalizePoText(input);
  assert.equal(changed, 1);
  assert.equal(
    text,
    `msgctxt "k"\nmsgid "a${NL}b${TAB}"\nmsgstr "x${NL}${TAB}"\n`,
  );
  assert.equal(normalizePoText(text).changed, 0);
});

test("normalizeTableValue: model output becomes canonical table value", () => {
  assert.equal(normalizeTableValue(`${BS}${BS}n`), `${BS}n`);
  assert.equal(normalizeTableValue(`${BS}n`), `${BS}n`);
  assert.equal(normalizeTableValue(`${BS}t`), "\t");
  assert.equal(normalizeTableValue(`${BS}"hi${BS}"`), '"hi"');
  assert.equal(normalizeTableValue(`${BS}${BS}${BS}tt`), "\t");
  assert.equal(normalizeTableValue("plain text"), "plain text");
  assert.equal(escapePo(normalizeTableValue(`${BS}${BS}n`)), NL);
  assert.equal(escapePo(normalizeTableValue("a\tb")), `a${TAB}b`);
});

test("countLineBreaks: counts canonical markers only after normalization", () => {
  assert.equal(countLineBreaks(`${BS}n ${BS}n`), 2);
  assert.equal(countLineBreaks("none"), 0);
});
