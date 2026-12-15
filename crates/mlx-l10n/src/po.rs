//! Gettext PO support for the translation hub.
//!
//! Mapping (see `docs/05-sa.md` §3.2):
//!
//! | PO field  | meaning                    |
//! |-----------|----------------------------|
//! | `msgctxt` | stable key from the table  |
//! | `msgid`   | English source text        |
//! | `msgstr`  | translation (release text) |
//! | `#.`      | metadata: key/category/dlc |
//!
//! # Supported syntax
//!
//! - header entry (`msgid ""` / `msgstr ""`) with `Key: value` metadata lines;
//! - `#` comment lines of every kind (`#.`, `#:`, `#,`, `# `) are preserved
//!   verbatim on the entry they precede;
//! - `msgctxt`, `msgid`, `msgstr` with standard escapes
//!   (`\"`, `\\`, `\n`, `\r`, `\t`);
//! - multi-line **continuation** strings (`"..."` after a keyword) are parsed
//!   and concatenated. Output is always written as a single physical line per
//!   field, so values that already contain a literal `\n` (table convention)
//!   round-trip without turning into real line breaks;
//! - `msgid_plural` / `msgstr[n]`: **not supported**. Plural lines are consumed
//!   so parsing does not fail, but their content is ignored. The Munchkin
//!   tables are key/value UI strings and do not use plurals.
//!
//! Real newlines inside `msgstr` are stored as `\n` escapes by gettext; the
//! table convention keeps the literal two-character sequence `\n` in values.
//! Escaping therefore preserves table values exactly: `Line\nTwo` (literal
//! backslash-n) becomes `"Line\\nTwo"` in PO and back.

use crate::{QaIssue, Table, qa_table};
use serde::{Deserialize, Serialize};
use std::collections::{HashMap, HashSet};
use std::fmt;

#[derive(Debug, Clone, Default, PartialEq, Eq)]
pub struct PoEntry {
    /// Raw comment lines (`#...`), preserved verbatim.
    pub comments: Vec<String>,
    pub msgctxt: Option<String>,
    pub msgid: String,
    pub msgstr: String,
}

impl PoEntry {
    pub fn new(
        msgctxt: impl Into<String>,
        msgid: impl Into<String>,
        msgstr: impl Into<String>,
    ) -> Self {
        PoEntry {
            comments: Vec::new(),
            msgctxt: Some(msgctxt.into()),
            msgid: msgid.into(),
            msgstr: msgstr.into(),
        }
    }

    /// Key used for merging: `msgctxt` when present, `msgid` otherwise.
    pub fn key(&self) -> &str {
        self.msgctxt.as_deref().unwrap_or(&self.msgid)
    }
}

#[derive(Debug, Clone, Default, PartialEq, Eq)]
pub struct PoFile {
    /// Comment lines that precede the header entry.
    pub header_comments: Vec<String>,
    /// Raw header payload (`msgstr` of the `msgid ""` entry), with real
    /// newlines after every `Key: value` line.
    pub header: String,
    pub entries: Vec<PoEntry>,
}

#[derive(Debug, Clone, PartialEq, Eq)]
pub struct PoError {
    pub line: usize,
    pub message: String,
}

impl fmt::Display for PoError {
    fn fmt(&self, f: &mut fmt::Formatter<'_>) -> fmt::Result {
        write!(f, "line {}: {}", self.line, self.message)
    }
}

impl std::error::Error for PoError {}

impl PoError {
    fn new(line: usize, message: impl Into<String>) -> Self {
        PoError {
            line,
            message: message.into(),
        }
    }
}

#[derive(Debug, Clone, Copy, PartialEq, Eq)]
enum Field {
    Ctxt,
    Id,
    Str,
    Ignored,
}

/// Escape a value for a PO quoted string.
pub fn escape(value: &str) -> String {
    let mut out = String::with_capacity(value.len());
    for ch in value.chars() {
        match ch {
            '\\' => out.push_str("\\\\"),
            '"' => out.push_str("\\\""),
            '\n' => out.push_str("\\n"),
            '\r' => out.push_str("\\r"),
            '\t' => out.push_str("\\t"),
            other => out.push(other),
        }
    }
    out
}

/// Inverse of [`escape`]. Unknown escapes keep their backslash.
fn unescape(value: &str) -> String {
    let mut out = String::with_capacity(value.len());
    let mut chars = value.chars();
    while let Some(ch) = chars.next() {
        if ch != '\\' {
            out.push(ch);
            continue;
        }
        match chars.next() {
            Some('n') => out.push('\n'),
            Some('r') => out.push('\r'),
            Some('t') => out.push('\t'),
            Some('"') => out.push('"'),
            Some('\\') => out.push('\\'),
            Some(other) => {
                out.push('\\');
                out.push(other);
            }
            None => out.push('\\'),
        }
    }
    out
}

fn parse_quoted(line_no: usize, rest: &str) -> Result<String, PoError> {
    let rest = rest.trim_start();
    let Some(body) = rest.strip_prefix('"') else {
        return Err(PoError::new(
            line_no,
            format!("expected a quoted string, got {rest:?}"),
        ));
    };
    let Some(end) = find_unescaped_quote(body) else {
        return Err(PoError::new(line_no, "unterminated quoted string"));
    };
    Ok(unescape(&body[..end]))
}

fn find_unescaped_quote(body: &str) -> Option<usize> {
    let bytes = body.as_bytes();
    let mut i = 0;
    while i < bytes.len() {
        match bytes[i] {
            b'\\' => i += 2,
            b'"' => return Some(i),
            _ => i += 1,
        }
    }
    None
}

fn split_keyword(line: &str) -> (&str, &str) {
    match line.find(char::is_whitespace) {
        Some(index) => (&line[..index], line[index..].trim_start()),
        None => (line, ""),
    }
}

/// Parse a PO/POT document.
pub fn parse(input: &str) -> Result<PoFile, PoError> {
    let mut file = PoFile::default();
    let mut cur: Option<PoEntry> = None;
    let mut has_msgid = false;
    let mut has_msgstr = false;
    let mut field: Option<Field> = None;
    let mut pending_comments: Vec<String> = Vec::new();

    for (offset, raw) in input.lines().enumerate() {
        let line_no = offset + 1;
        let line = raw.trim_end_matches('\r');
        let line = if offset == 0 {
            line.trim_start_matches('\u{feff}')
        } else {
            line
        };
        let trimmed = line.trim_start();
        if trimmed.trim().is_empty() {
            // A blank line terminates the current entry, so comments that
            // follow it belong to the next entry.
            flush(&mut cur, &mut has_msgid, &mut has_msgstr, &mut file);
            field = None;
            continue;
        }
        if trimmed.starts_with('#') {
            // Comments belong to the entry that follows them.
            pending_comments.push(trimmed.to_string());
            field = None;
            continue;
        }

        if trimmed.starts_with('"') {
            let value = parse_quoted(line_no, trimmed)?;
            let Some(target) = field else {
                return Err(PoError::new(
                    line_no,
                    "continuation string without a keyword",
                ));
            };
            match target {
                Field::Ctxt => {
                    let entry = ensure_entry(&mut cur, &mut pending_comments);
                    entry
                        .msgctxt
                        .get_or_insert_with(String::new)
                        .push_str(&value);
                }
                Field::Id => append(
                    &mut cur,
                    &mut pending_comments,
                    |entry| &mut entry.msgid,
                    value,
                ),
                Field::Str => append(
                    &mut cur,
                    &mut pending_comments,
                    |entry| &mut entry.msgstr,
                    value,
                ),
                Field::Ignored => {}
            }
            continue;
        }

        let (keyword, rest) = split_keyword(trimmed);
        match keyword {
            "msgctxt" => {
                if has_msgid || has_msgstr {
                    flush(&mut cur, &mut has_msgid, &mut has_msgstr, &mut file);
                }
                let value = parse_quoted(line_no, rest)?;
                ensure_entry(&mut cur, &mut pending_comments).msgctxt = Some(value);
                field = Some(Field::Ctxt);
            }
            "msgid" => {
                if has_msgid {
                    flush(&mut cur, &mut has_msgid, &mut has_msgstr, &mut file);
                }
                let value = parse_quoted(line_no, rest)?;
                ensure_entry(&mut cur, &mut pending_comments).msgid = value;
                has_msgid = true;
                field = Some(Field::Id);
            }
            "msgstr" => {
                let value = parse_quoted(line_no, rest)?;
                ensure_entry(&mut cur, &mut pending_comments).msgstr = value;
                has_msgstr = true;
                field = Some(Field::Str);
            }
            "msgid_plural" | "msgstr_plural" => {
                field = Some(Field::Ignored);
            }
            other if other.starts_with("msgstr[") => {
                field = Some(Field::Ignored);
            }
            other => {
                return Err(PoError::new(
                    line_no,
                    format!("unknown keyword {other:?}; expected msgctxt/msgid/msgstr"),
                ));
            }
        }
    }

    flush(&mut cur, &mut has_msgid, &mut has_msgstr, &mut file);
    if !pending_comments.is_empty() {
        match file.entries.last_mut() {
            Some(entry) => entry.comments.append(&mut pending_comments),
            None => file.header_comments.append(&mut pending_comments),
        }
    }
    Ok(file)
}

fn ensure_entry<'a>(
    cur: &'a mut Option<PoEntry>,
    pending_comments: &mut Vec<String>,
) -> &'a mut PoEntry {
    cur.get_or_insert_with(|| PoEntry {
        comments: std::mem::take(pending_comments),
        ..PoEntry::default()
    })
}

fn append<F>(cur: &mut Option<PoEntry>, pending_comments: &mut Vec<String>, pick: F, value: String)
where
    F: FnOnce(&mut PoEntry) -> &mut String,
{
    let entry = ensure_entry(cur, pending_comments);
    pick(entry).push_str(&value);
}

fn flush(
    cur: &mut Option<PoEntry>,
    has_msgid: &mut bool,
    has_msgstr: &mut bool,
    file: &mut PoFile,
) {
    if !*has_msgid && !*has_msgstr {
        return;
    }
    if let Some(entry) = cur.take() {
        if entry.msgctxt.is_none() && entry.msgid.is_empty() {
            file.header = entry.msgstr;
            file.header_comments = entry.comments;
        } else {
            file.entries.push(entry);
        }
    }
    *has_msgid = false;
    *has_msgstr = false;
}

/// Serialize a PO/POT document. Fields are written one physical line each;
/// header metadata is written as continuation lines.
pub fn serialize(file: &PoFile) -> String {
    let mut out = String::new();
    for comment in &file.header_comments {
        out.push_str(comment);
        out.push('\n');
    }
    out.push_str("msgid \"\"\n");
    out.push_str("msgstr \"\"\n");
    for chunk in file.header.split_inclusive('\n') {
        out.push('"');
        out.push_str(&escape(chunk));
        out.push_str("\"\n");
    }

    for entry in &file.entries {
        out.push('\n');
        for comment in &entry.comments {
            out.push_str(comment);
            out.push('\n');
        }
        if let Some(context) = &entry.msgctxt {
            out.push_str("msgctxt \"");
            out.push_str(&escape(context));
            out.push_str("\"\n");
        }
        out.push_str("msgid \"");
        out.push_str(&escape(&entry.msgid));
        out.push_str("\"\n");
        out.push_str("msgstr \"");
        out.push_str(&escape(&entry.msgstr));
        out.push_str("\"\n");
    }
    out
}

/// Metadata rules for `pot_from_table`.
///
/// JSON shape (either a bare array or `{ "rules": [...] }`):
///
/// ```json
/// { "rules": [
///     { "key": "ui.play", "category": "ui" },
///     { "prefix": "pathfinder.", "category": "card", "dlc": "pathfinder" }
/// ] }
/// ```
///
/// `key` matches exactly, `prefix` matches the start of the key. Exact keys
/// win; otherwise the longest matching prefix wins.
#[derive(Debug, Clone, Default, Deserialize)]
pub struct CategoryRule {
    #[serde(default)]
    pub key: Option<String>,
    #[serde(default)]
    pub prefix: Option<String>,
    #[serde(default)]
    pub category: Option<String>,
    #[serde(default)]
    pub dlc: Option<String>,
}

#[derive(Debug, Clone, Default)]
pub struct Categories {
    rules: Vec<CategoryRule>,
}

#[derive(Deserialize)]
#[serde(untagged)]
enum CategoriesInput {
    Wrapped { rules: Vec<CategoryRule> },
    List(Vec<CategoryRule>),
}

impl Categories {
    pub fn empty() -> Self {
        Categories::default()
    }

    pub fn from_json(input: &str) -> Result<Self, String> {
        let parsed: CategoriesInput =
            serde_json::from_str(input).map_err(|error| format!("categories: {error}"))?;
        let rules = match parsed {
            CategoriesInput::Wrapped { rules } | CategoriesInput::List(rules) => rules,
        };
        Ok(Categories { rules })
    }

    /// Return `(category, dlc)` for a key, if any rule matches.
    pub fn lookup(&self, key: &str) -> (Option<&str>, Option<&str>) {
        if let Some(rule) = self
            .rules
            .iter()
            .find(|rule| rule.key.as_deref() == Some(key))
        {
            return (rule.category.as_deref(), rule.dlc.as_deref());
        }
        let best = self
            .rules
            .iter()
            .filter(|rule| {
                rule.prefix
                    .as_deref()
                    .is_some_and(|prefix| key.starts_with(prefix) && !prefix.is_empty())
            })
            .max_by_key(|rule| rule.prefix.as_deref().map_or(0, str::len));
        match best {
            Some(rule) => (rule.category.as_deref(), rule.dlc.as_deref()),
            None => (None, None),
        }
    }
}

/// Best-effort category from the key prefix (`ui.play` -> `ui`, `card_123` -> `card`).
pub fn guess_category(key: &str) -> Option<&str> {
    key.split(['.', '_', '-']).find(|part| !part.is_empty())
}

#[derive(Debug, Clone, Default, PartialEq, Eq, Serialize)]
pub struct PotReport {
    pub total: usize,
    pub emitted: usize,
    pub skipped_empty: Vec<String>,
}

/// Build a POT template from an English `key=value` table.
///
/// Empty values (badstuff placeholders) are skipped and listed in the report.
pub fn pot_from_table(table: &Table, categories: &Categories) -> (String, PotReport) {
    let mut file = PoFile {
        header_comments: vec![
            "# Munchkin Multilang translation template.".to_string(),
            "# msgctxt = stable key, msgid = English source, msgstr = translation.".to_string(),
            "# Generated by mlx-cli; do not edit by hand.".to_string(),
        ],
        header: pot_header(),
        entries: Vec::new(),
    };
    let mut report = PotReport::default();

    for entry in table.iter() {
        report.total += 1;
        if entry.value.trim().is_empty() {
            report.skipped_empty.push(entry.key.clone());
            continue;
        }
        let (category, dlc) = categories.lookup(&entry.key);
        let category = category.or_else(|| guess_category(&entry.key));
        // `msgctxt` already carries the key: no `#. key:` comment (DRY).
        let mut comments = Vec::new();
        if let Some(category) = category {
            comments.push(format!("#. category: {category}"));
        }
        if let Some(dlc) = dlc {
            comments.push(format!("#. dlc: {dlc}"));
        }
        file.entries.push(PoEntry {
            comments,
            msgctxt: Some(entry.key.clone()),
            msgid: entry.value.clone(),
            msgstr: String::new(),
        });
        report.emitted += 1;
    }

    (serialize(&file), report)
}

fn pot_header() -> String {
    "Project-Id-Version: Munchkin Multilang\n\
     MIME-Version: 1.0\n\
     Content-Type: text/plain; charset=UTF-8\n\
     Content-Transfer-Encoding: 8bit\n\
     X-Generator: mlx-cli\n"
        .to_string()
}

/// Create a language PO from a POT template: same entries, empty `msgstr`,
/// fresh header with `Language:` and plural forms.
pub fn po_init(pot: &str, lang: &str) -> Result<String, PoError> {
    let mut file = parse(pot)?;
    for entry in &mut file.entries {
        entry.msgstr.clear();
    }
    file.header_comments.clear();
    file.header = header_for(lang);
    Ok(serialize(&file))
}

fn header_for(lang: &str) -> String {
    let plural = plural_forms(lang);
    format!(
        "Project-Id-Version: Munchkin Multilang 0.1.0\n\
         Language: {lang}\n\
         MIME-Version: 1.0\n\
         Content-Type: text/plain; charset=UTF-8\n\
         Content-Transfer-Encoding: 8bit\n\
         X-Generator: mlx-cli\n\
         Plural-Forms: {plural}\n"
    )
}

fn plural_forms(lang: &str) -> &'static str {
    match lang.split(['-', '_']).next().unwrap_or(lang) {
        "ru" | "uk" => {
            "nplurals=3; plural=(n%10==1 && n%100!=11 ? 0 : n%10>=2 && n%10<=4 && \
             (n%100<10 || n%100>=20) ? 1 : 2);"
        }
        "pl" => {
            "nplurals=3; plural=(n==1 ? 0 : n%10>=2 && n%10<=4 && \
             (n%100<10 || n%100>=20) ? 1 : 2);"
        }
        "cs" => "nplurals=3; plural=(n==1 ? 0 : n>=2 && n<=4 ? 1 : 2);",
        "ja" | "zh" | "ko" | "tr" => "nplurals=1; plural=0;",
        _ => "nplurals=2; plural=(n != 1);",
    }
}

#[derive(Debug, Clone, Default, PartialEq, Eq, Serialize)]
pub struct CompileReport {
    /// Non-empty base entries considered.
    pub total: usize,
    pub translated: usize,
    pub missing: usize,
    /// PO keys that are absent from the base table (stale or typo).
    pub unknown: Vec<String>,
}

/// Compile a PO file into a release table (`key=translation`).
///
/// - only non-empty `msgstr` values are emitted;
/// - the key is `msgctxt` (fallback `msgid` when absent);
/// - every key must exist in the base table, otherwise it is reported as
///   `unknown` and dropped;
/// - output follows the base table order, empty base values (badstuff) are
///   not emitted.
pub fn po_compile(po: &str, base: &Table) -> Result<(Table, CompileReport), PoError> {
    let file = parse(po)?;
    let mut translations: HashMap<&str, &str> = HashMap::new();
    for entry in &file.entries {
        if !entry.msgstr.trim().is_empty() {
            translations.insert(entry.key(), entry.msgstr.as_str());
        }
    }

    let mut out = Table::default();
    let mut report = CompileReport::default();
    for entry in base.iter() {
        if entry.value.trim().is_empty() {
            continue;
        }
        report.total += 1;
        match translations.get(entry.key.as_str()) {
            Some(value) if !value.trim().is_empty() => {
                out.push(entry.key.clone(), (*value).to_string());
                report.translated += 1;
            }
            _ => report.missing += 1,
        }
    }

    let mut unknown: Vec<String> = translations
        .keys()
        .filter(|key| !base.contains_key(key))
        .map(|key| (*key).to_string())
        .collect();
    unknown.sort();
    unknown.dedup();
    report.unknown = unknown;

    Ok((out, report))
}

/// QA for a PO pair. Reuses [`qa_table`], so keys in issues are PO keys
/// (`msgctxt`, or `msgid` when absent). Classes: missing, untranslated
/// (equals source), placeholder, tag, newline.
pub fn qa_po(pot: &str, po: &str) -> Result<Vec<QaIssue>, PoError> {
    let pot_file = parse(pot)?;
    let po_file = parse(po)?;

    let mut base = Table::default();
    for entry in &pot_file.entries {
        base.push(entry.key().to_string(), entry.msgid.clone());
    }
    let mut translation = Table::default();
    for entry in &po_file.entries {
        translation.push(entry.key().to_string(), entry.msgstr.clone());
    }
    Ok(qa_table(&base, &translation))
}

/// Batch QA: only check POT entries that are present in the batch PO.
/// Missing entries from other batches are not reported.
pub fn qa_po_present(pot: &str, po: &str) -> Result<Vec<QaIssue>, PoError> {
    let pot_file = parse(pot)?;
    let po_file = parse(po)?;

    let mut translation = Table::default();
    for entry in &po_file.entries {
        translation.push(entry.key().to_string(), entry.msgstr.clone());
    }
    let mut base = Table::default();
    for entry in &pot_file.entries {
        if translation.contains_key(entry.key()) {
            base.push(entry.key().to_string(), entry.msgid.clone());
        }
    }
    Ok(qa_table(&base, &translation))
}

/// Drop `untranslated` issues for exact keys that are allowed to stay identical
/// (brands, proper names, markup-only strings). Load the list from
/// `tests/fixtures/qa-allowlist.txt`.
pub fn filter_untranslated_allowlist(
    issues: Vec<QaIssue>,
    allowed_keys: &HashSet<String>,
) -> Vec<QaIssue> {
    issues
        .into_iter()
        .filter(|issue| {
            !(issue.class == crate::QaClass::Untranslated && allowed_keys.contains(&issue.key))
        })
        .collect()
}

#[derive(Debug, Clone, Copy, Default, PartialEq, Eq, Serialize)]
pub struct PoStats {
    pub total: usize,
    pub translated: usize,
    pub empty: usize,
}

/// Translation counters for a language PO (header is not counted).
pub fn po_stats(po: &str) -> Result<PoStats, PoError> {
    let file = parse(po)?;
    let mut stats = PoStats::default();
    for entry in &file.entries {
        stats.total += 1;
        if entry.msgstr.trim().is_empty() {
            stats.empty += 1;
        } else {
            stats.translated += 1;
        }
    }
    Ok(stats)
}

#[cfg(test)]
mod tests {
    use super::*;

    fn table(input: &str) -> Table {
        Table::parse(input).expect("valid table")
    }

    fn pot_for(table: &Table) -> PoFile {
        let (text, _) = pot_from_table(table, &Categories::empty());
        parse(&text).expect("valid pot")
    }

    #[test]
    fn escape_round_trip() {
        let value = "He said \"hi\" \\ and\nline\ttab";
        assert_eq!(unescape(&escape(value)), value);
        assert_eq!(escape(value), "He said \\\"hi\\\" \\\\ and\\nline\\ttab");
    }

    #[test]
    fn parses_multiline_continuation_strings() {
        let input = "msgid \"\"\nmsgstr \"\"\n\nmsgctxt \"k\"\nmsgid \"\"\n\"one \"\n\"two\"\nmsgstr \"\"\n\"three \"\n\"four\"\n";
        let file = parse(input).unwrap();
        assert_eq!(file.entries.len(), 1);
        assert_eq!(file.entries[0].msgid, "one two");
        assert_eq!(file.entries[0].msgstr, "three four");
    }

    #[test]
    fn serializer_round_trips_entries_and_header() {
        let file = PoFile {
            header_comments: vec!["# template".to_string()],
            header: "Language: ru\nContent-Type: text/plain; charset=UTF-8\n".to_string(),
            entries: vec![
                PoEntry::new("ui.play", "Play", "Играть"),
                PoEntry::new("quote=\"x\"", "He said \"no\"", "Он сказал \"нет\""),
            ],
        };
        let text = serialize(&file);
        let parsed = parse(&text).unwrap();
        assert_eq!(parsed, file);
        assert!(text.contains("msgctxt \"ui.play\""));
        assert!(text.contains("msgid \"He said \\\"no\\\"\""));
    }

    #[test]
    fn pot_from_table_skips_empty_values_and_writes_metadata() {
        let base = table("ui.play=Play\npathfinder.1=Axe\nempty=\n");
        let categories = Categories::from_json(
            r#"{ "rules": [{ "prefix": "pathfinder.", "category": "card", "dlc": "pathfinder" }] }"#,
        )
        .unwrap();
        let (text, report) = pot_from_table(&base, &categories);
        assert_eq!(report.total, 3);
        assert_eq!(report.emitted, 2);
        assert_eq!(report.skipped_empty, vec!["empty"]);

        let file = parse(&text).unwrap();
        assert_eq!(file.entries.len(), 2);
        assert_eq!(file.entries[0].msgctxt.as_deref(), Some("ui.play"));
        assert_eq!(file.entries[0].msgid, "Play");
        assert_eq!(file.entries[0].msgstr, "");
        assert!(
            file.entries[0]
                .comments
                .iter()
                .any(|line| line == "#. category: ui")
        );
        assert!(
            file.entries[1]
                .comments
                .iter()
                .any(|line| line == "#. dlc: pathfinder")
        );
    }

    #[test]
    fn pot_preserves_literal_backslash_n() {
        let base = table("k=Line one\\nLine two\n");
        let file = pot_for(&base);
        assert_eq!(file.entries[0].msgid, "Line one\\nLine two");
    }

    #[test]
    fn po_init_sets_language_header_and_empty_msgstr() {
        let base = table("a=Hello\nb=World\n");
        let pot = pot_for(&base);
        let po = po_init(&serialize(&pot), "ru").unwrap();
        let file = parse(&po).unwrap();
        assert_eq!(file.entries.len(), 2);
        assert!(file.entries.iter().all(|entry| entry.msgstr.is_empty()));
        assert!(file.header.contains("Language: ru"));
        assert!(file.header.contains("charset=UTF-8"));
        assert!(file.header.contains("Plural-Forms: nplurals=3"));
        assert!(file.header.contains("n%10<=4 && (n%100<10"));
        assert!(file.header.ends_with('\n'));
    }

    #[test]
    fn pot_to_po_to_compile_chain() {
        let base = table("a=Hello {0}\nb=[name] wins\nc=\nd=Same\n");
        let (pot, _) = pot_from_table(&base, &Categories::empty());
        let po = po_init(&pot, "ru").unwrap();
        // Fill two translations by hand, mimic a translator.
        let mut file = parse(&po).unwrap();
        for entry in &mut file.entries {
            match entry.msgctxt.as_deref() {
                Some("a") => entry.msgstr = "Привет {0}".to_string(),
                Some("b") => entry.msgstr = "[name] побеждает".to_string(),
                _ => {}
            }
        }
        let po = serialize(&file);

        let (compiled, report) = po_compile(&po, &base).unwrap();
        assert_eq!(report.total, 3);
        assert_eq!(report.translated, 2);
        assert_eq!(report.missing, 1);
        assert!(report.unknown.is_empty());
        assert_eq!(compiled.len(), 2);
        assert_eq!(compiled.get("a"), Some("Привет {0}"));
        assert_eq!(compiled.get("b"), Some("[name] побеждает"));
        assert!(!compiled.render(false).contains("Hello"));
    }

    #[test]
    fn compile_reports_unknown_and_uses_msgid_fallback() {
        let base = table("a=Hello\n");
        let po = "msgid \"\"\nmsgstr \"\"\n\nmsgctxt \"a\"\nmsgid \"Hello\"\nmsgstr \"Привет\"\n\nmsgid \"World\"\nmsgstr \"Мир\"\n";
        let (compiled, report) = po_compile(po, &base).unwrap();
        assert_eq!(compiled.len(), 1);
        assert_eq!(compiled.get("a"), Some("Привет"));
        assert_eq!(report.unknown, vec!["World"]);
    }

    #[test]
    fn qa_po_present_only_skips_other_batches() {
        let pot = "msgid \"\"\nmsgstr \"\"\n\nmsgctxt \"a\"\nmsgid \"A\"\nmsgstr \"\"\n\nmsgctxt \"b\"\nmsgid \"B\"\nmsgstr \"\"\n";
        let po = "msgid \"\"\nmsgstr \"\"\n\nmsgctxt \"a\"\nmsgid \"A\"\nmsgstr \"А\"\n";
        assert!(qa_po(pot, po).unwrap().iter().any(|issue| issue.key == "b"));
        assert!(qa_po_present(pot, po).unwrap().is_empty());
    }

    #[test]
    fn qa_po_flags_all_classes() {
        let base = table("a=Hello {0}\nb=[name] wins <b>now</b>\nc=Same\nd=Missing\n");
        let mut pot_file = pot_for(&base);
        for entry in &mut pot_file.entries {
            entry.msgstr = match entry.msgctxt.as_deref() {
                Some("a") => "Привет".to_string(),
                Some("b") => "[name] побеждает <i>сейчас</i>".to_string(),
                Some("c") => "Same".to_string(),
                _ => String::new(),
            };
        }
        let issues = qa_po(&serialize(&pot_file), &serialize(&pot_file)).unwrap();
        assert!(
            issues
                .iter()
                .any(|issue| issue.key == "a" && issue.class == crate::QaClass::Placeholder)
        );
        assert!(
            issues
                .iter()
                .any(|issue| issue.key == "b" && issue.class == crate::QaClass::Tag)
        );
        assert!(
            issues
                .iter()
                .any(|issue| issue.key == "c" && issue.class == crate::QaClass::Untranslated)
        );
        assert!(
            issues
                .iter()
                .any(|issue| issue.key == "d" && issue.class == crate::QaClass::Missing)
        );
    }

    #[test]
    fn qa_po_flags_double_escaped_and_literal_tab() {
        let pot = "msgid \"\"\nmsgstr \"\"\n\nmsgctxt \"a\"\nmsgid \"Line one\\\\nLine two\"\nmsgstr \"\"\n";
        let po = "msgid \"\"\nmsgstr \"\"\n\nmsgctxt \"a\"\nmsgid \"Line one\\\\nLine two\"\nmsgstr \"Line one\\\\\\\\nLine two\\\\t\"\n";
        let issues = qa_po(pot, po).unwrap();
        assert!(
            issues
                .iter()
                .any(|issue| issue.key == "a" && issue.class == crate::QaClass::Escape)
        );
    }

    #[test]
    fn keys_and_values_with_equals_quotes_and_unicode_round_trip() {
        // A table cannot carry `=` in a key (the first `=` splits), but a PO
        // key can: verify both the table path and a direct PO round-trip.
        let base = table("quote=He said \"hi\"\nключ=значение\n");
        let (pot, report) = pot_from_table(&base, &Categories::empty());
        assert_eq!(report.emitted, 2);
        let file = parse(&pot).unwrap();
        assert_eq!(file.entries[0].msgctxt.as_deref(), Some("quote"));
        assert_eq!(file.entries[0].msgid, "He said \"hi\"");
        assert_eq!(file.entries[1].msgctxt.as_deref(), Some("ключ"));
        assert_eq!(file.entries[1].msgid, "значение");

        let tricky = PoFile {
            entries: vec![PoEntry::new("a=b=c=Привет", "x=y", "z=\"w\"")],
            ..PoFile::default()
        };
        let parsed = parse(&serialize(&tricky)).unwrap();
        assert_eq!(parsed.entries[0].msgctxt.as_deref(), Some("a=b=c=Привет"));
        assert_eq!(parsed.entries[0].msgid, "x=y");
        assert_eq!(parsed.entries[0].msgstr, "z=\"w\"");
    }

    #[test]
    fn categories_exact_key_beats_prefix() {
        let categories = Categories::from_json(
            r#"[
                { "prefix": "ui", "category": "ui" },
                { "key": "ui.play", "category": "button", "dlc": "base" }
            ]"#,
        )
        .unwrap();
        assert_eq!(categories.lookup("ui.play"), (Some("button"), Some("base")));
        assert_eq!(categories.lookup("ui.quit"), (Some("ui"), None));
        assert_eq!(categories.lookup("card.1"), (None, None));
    }

    #[test]
    fn po_init_is_language_neutral() {
        let pot = serialize(&pot_for(&table("a=Hello\n")));
        let cases = [
            ("ru", "Language: ru", "nplurals=3"),
            ("pl", "Language: pl", "nplurals=3"),
            ("de", "Language: de", "nplurals=2"),
            ("ja", "Language: ja", "nplurals=1"),
        ];
        for (lang, language_line, plural) in cases {
            let file = parse(&po_init(&pot, lang).unwrap()).unwrap();
            assert!(file.header.contains(language_line));
            assert!(file.header.contains(plural));
            assert!(file.entries[0].msgstr.is_empty());
        }
        let pl = parse(&po_init(&pot, "pl").unwrap()).unwrap();
        assert!(pl.header.contains("plural=(n==1 ? 0"));
    }

    #[test]
    fn polish_diacritics_round_trip_and_compile() {
        let base = table("ui.play=Play\ncard.axe=Axe\n");
        let (pot, _) = pot_from_table(&base, &Categories::empty());
        let po = po_init(&pot, "pl").unwrap();
        let mut file = parse(&po).unwrap();
        for entry in &mut file.entries {
            entry.msgstr = match entry.msgctxt.as_deref() {
                Some("ui.play") => "Zagraj".to_string(),
                Some("card.axe") => "Topór — żółć, „cudzysłów”".to_string(),
                _ => String::new(),
            };
        }
        let po = serialize(&file);
        assert!(po.contains("Language: pl"));
        let (compiled, report) = po_compile(&po, &base).unwrap();
        assert_eq!(report.translated, 2);
        assert_eq!(compiled.get("card.axe"), Some("Topór — żółć, „cudzysłów”"));
    }

    #[test]
    fn po_stats_counts_translated_and_empty() {
        let po = "msgid \"\"\nmsgstr \"Language: ru\\n\"\n\nmsgctxt \"a\"\nmsgid \"A\"\nmsgstr \"А\"\n\nmsgctxt \"b\"\nmsgid \"B\"\nmsgstr \"\"\n";
        let stats = po_stats(po).unwrap();
        assert_eq!(stats.total, 2);
        assert_eq!(stats.translated, 1);
        assert_eq!(stats.empty, 1);
    }

    #[test]
    fn bad_syntax_reports_line() {
        let error = parse("msgctxt \"k\"\nmsgid nope\n").unwrap_err();
        assert_eq!(error.line, 2);
        assert!(error.message.contains("quoted string"));
    }
}
