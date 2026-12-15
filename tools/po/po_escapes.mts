/**
 * Canonical escape handling for PO files and game tables.
 *
 * Game tables (`tmp/extract-ts/en_US.txt`, `po/template.pot` msgid) use:
 * - literal two-character `\n` (backslash + n) for a line break;
 * - real TAB characters where the source has tabs;
 * - raw `"` quotes (a table value is not a quoted string).
 *
 * PO serialization escapes a table value with `escapePo`, so canonical PO raw
 * fields contain only `\\n` (table `\n`), `\t` (real tab) and `\"` (quote).
 *
 * Old translations and the JSON-payload translator leaked already-escaped
 * source text back into the PO, doubling those escapes (`\\\\n`, `\\t`,
 * `\\\\t`, `\\\"`). The normalizers below collapse those artifacts back to the
 * canonical representation without touching the text itself.
 */

const BACKSLASH = "\\";

/** Escape a table value for a PO quoted field (gettext rules). */
export function escapePo(value: string): string {
  return value
    .replace(/\\/g, "\\\\")
    .replace(/"/g, '\\"')
    .replace(/\r/g, "\\r")
    .replace(/\t/g, "\\t")
    .replace(/\n/g, "\\n");
}

/** Decode a PO quoted field into its table value (gettext rules). */
export function unescapePo(value: string): string {
  let result = "";
  for (let i = 0; i < value.length; i += 1) {
    if (value[i] !== BACKSLASH || i + 1 >= value.length) {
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
    result += map[next] ?? `${BACKSLASH}${next}`;
    i += 1;
  }
  return result;
}

/**
 * Normalize the raw PO field of `msgstr` to the canonical table convention.
 * Only escape runs are rewritten; everything else is preserved byte-for-byte.
 */
export function normalizePoField(raw: string): string {
  let out = "";
  let i = 0;
  while (i < raw.length) {
    if (raw[i] !== BACKSLASH) {
      out += raw[i];
      i += 1;
      continue;
    }
    let run = 0;
    while (i + run < raw.length && raw[i + run] === BACKSLASH) run += 1;
    const next = raw[i + run] ?? "";
    if (next === "n") {
      if (run === 1) {
        // A single `\n` is gettext's real newline; leave it for QA to flag.
        out += `${BACKSLASH}n`;
      } else {
        // Table line-break markup is literal `\n`, escaped as `\\n` in PO.
        out += `${BACKSLASH}${BACKSLASH}n`;
      }
      i += run + 1;
    } else if (next === "t") {
      // Canonical tab is a real TAB character, escaped as `\t` in PO.
      out += `${BACKSLASH}t`;
      // Known old artifact: `\\\tt` decoded to backslash + TAB + "t".
      if (run === 3 && raw[i + run + 1] === "t") i += run + 2;
      else i += run + 1;
    } else if (next === '"') {
      // Canonical PO escape for a quote is a single `\"` (table value `"`).
      out += `${BACKSLASH}"`;
      i += run + 1;
    } else if (next === "r") {
      out += `${BACKSLASH}r`;
      i += run + 1;
    } else {
      // Unknown escape: keep untouched rather than guessing.
      out += raw.slice(i, i + run + (next ? 1 : 0));
      i += run + (next ? 1 : 0);
    }
  }
  return out;
}

/** Normalize every `msgstr` line of a PO/POT document. */
export function normalizePoText(text: string): {
  text: string;
  changed: number;
} {
  let changed = 0;
  const lines = text.split("\n");
  for (let i = 0; i < lines.length; i += 1) {
    const line = lines[i] ?? "";
    const match = /^msgstr "(.*)"(\r?)$/.exec(line);
    if (!match) continue;
    const raw = match[1] ?? "";
    const normalized = normalizePoField(raw);
    if (normalized === raw) continue;
    changed += 1;
    lines[i] = `msgstr "${normalized}"${match[2] ?? ""}`;
  }
  return { text: lines.join("\n"), changed };
}

/**
 * Normalize a table value produced by a translator (before `escapePo`).
 * Model output often contains double-escaped `\\n`, literal `\t` or `\"`.
 */
export function normalizeTableValue(value: string): string {
  let out = "";
  let i = 0;
  while (i < value.length) {
    if (value[i] !== BACKSLASH) {
      out += value[i];
      i += 1;
      continue;
    }
    let run = 0;
    while (i + run < value.length && value[i + run] === BACKSLASH) run += 1;
    const next = value[i + run] ?? "";
    if (next === "n") {
      // Canonical table markup is a single backslash + n.
      out += `${BACKSLASH}n`;
      i += run + 1;
    } else if (next === "t") {
      out += "\t";
      if (run === 3 && value[i + run + 1] === "t") i += run + 2;
      else i += run + 1;
    } else if (next === '"') {
      out += '"';
      i += run + 1;
    } else if (next === "r") {
      out += "\r";
      i += run + 1;
    } else {
      out += value.slice(i, i + run + (next ? 1 : 0));
      i += run + (next ? 1 : 0);
    }
  }
  return out;
}

/** Count canonical table line-break markers (literal `\n`). */
export function countLineBreaks(value: string): number {
  return value.match(/\\n/g)?.length ?? 0;
}
