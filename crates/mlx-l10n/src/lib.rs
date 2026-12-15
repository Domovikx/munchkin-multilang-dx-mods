pub mod po;

use serde::Serialize;
use std::collections::HashMap;
use std::fmt;

#[derive(Debug, Clone, PartialEq, Eq)]
pub struct Entry {
    pub key: String,
    pub value: String,
}

#[derive(Debug, Clone, Default)]
pub struct Table {
    entries: Vec<Entry>,
    index: HashMap<String, usize>,
}

#[derive(Debug, Clone, PartialEq, Eq)]
pub enum ParseError {
    InvalidLine { line: usize, text: String },
    DuplicateKey { line: usize, key: String },
}

impl fmt::Display for ParseError {
    fn fmt(&self, f: &mut fmt::Formatter<'_>) -> fmt::Result {
        match self {
            ParseError::InvalidLine { line, text } => {
                write!(f, "line {line}: expected key=value, got {text:?}")
            }
            ParseError::DuplicateKey { line, key } => {
                write!(f, "line {line}: duplicate key {key:?}")
            }
        }
    }
}

impl std::error::Error for ParseError {}

impl Table {
    pub fn parse(input: &str) -> Result<Self, ParseError> {
        let mut table = Table::default();
        for (offset, raw) in input.lines().enumerate() {
            let line_no = offset + 1;
            let line = raw.trim_end_matches('\r');
            let line = if offset == 0 {
                line.trim_start_matches('\u{feff}')
            } else {
                line
            };
            if line.trim().is_empty() || line.starts_with('#') {
                continue;
            }
            let (key, value) = line
                .split_once('=')
                .ok_or_else(|| ParseError::InvalidLine {
                    line: line_no,
                    text: line.to_string(),
                })?;
            let key = key.trim();
            if key.is_empty() {
                return Err(ParseError::InvalidLine {
                    line: line_no,
                    text: line.to_string(),
                });
            }
            if let Some(&position) = table.index.get(key) {
                // Game tables contain a few trailing-space duplicates with identical
                // values; keep the first one. A duplicate with a different value is
                // a real defect.
                if table.entries[position].value == value {
                    continue;
                }
                return Err(ParseError::DuplicateKey {
                    line: line_no,
                    key: key.to_string(),
                });
            }
            table.push(key.to_string(), value.to_string());
        }
        Ok(table)
    }

    pub fn push(&mut self, key: String, value: String) {
        let position = self.entries.len();
        self.index.insert(key.clone(), position);
        self.entries.push(Entry { key, value });
    }

    pub fn get(&self, key: &str) -> Option<&str> {
        self.index
            .get(key)
            .map(|position| self.entries[*position].value.as_str())
    }

    pub fn contains_key(&self, key: &str) -> bool {
        self.index.contains_key(key)
    }

    pub fn iter(&self) -> impl Iterator<Item = &Entry> {
        self.entries.iter()
    }

    pub fn len(&self) -> usize {
        self.entries.len()
    }

    pub fn is_empty(&self) -> bool {
        self.entries.is_empty()
    }

    pub fn render(&self, header: bool) -> String {
        let mut out = String::new();
        if header {
            out.push_str("#_=_\n");
        }
        for entry in &self.entries {
            out.push_str(&entry.key);
            out.push('=');
            out.push_str(&entry.value);
            out.push('\n');
        }
        out
    }

    pub fn stats(&self) -> TableStats {
        let mut stats = TableStats::default();
        for entry in &self.entries {
            stats.keys += 1;
            if entry.value.trim().is_empty() {
                stats.empty += 1;
            } else {
                stats.non_empty += 1;
                stats.words += entry.value.split_whitespace().count();
                stats.chars += entry.value.chars().count();
            }
        }
        stats
    }
}

#[derive(Debug, Clone, Copy, Default, PartialEq, Eq, Serialize)]
pub struct TableStats {
    pub keys: usize,
    pub non_empty: usize,
    pub empty: usize,
    pub words: usize,
    pub chars: usize,
}

#[derive(Debug, Clone, Copy, Default, PartialEq, Eq, Serialize)]
pub struct MergeReport {
    pub total: usize,
    pub translated: usize,
    pub missing: usize,
    pub extra: usize,
}

/// Merge a base (English) table with a translation table.
/// Only non-empty base lines are counted; empty base values stay empty.
pub fn merge(base: &Table, translation: &Table) -> (Table, MergeReport) {
    let mut out = Table::default();
    let mut report = MergeReport::default();

    for entry in base.iter() {
        let base_has_text = !entry.value.trim().is_empty();
        let translated = translation
            .get(&entry.key)
            .filter(|value| !value.trim().is_empty());

        if base_has_text {
            report.total += 1;
            if translated.is_some() {
                report.translated += 1;
            } else {
                report.missing += 1;
            }
        }

        let value = translated.unwrap_or(&entry.value);
        out.push(entry.key.clone(), value.to_string());
    }

    report.extra = translation
        .iter()
        .filter(|entry| !base.contains_key(&entry.key))
        .count();

    (out, report)
}

#[derive(Debug, Clone, Copy, PartialEq, Eq, Serialize)]
#[serde(rename_all = "snake_case")]
pub enum QaClass {
    Missing,
    Untranslated,
    Placeholder,
    Tag,
    Newline,
    Escape,
}

#[derive(Debug, Clone, PartialEq, Eq, Serialize)]
pub struct QaIssue {
    pub key: String,
    pub class: QaClass,
    pub message: String,
}

pub fn qa_table(base: &Table, translation: &Table) -> Vec<QaIssue> {
    let mut issues = Vec::new();
    for entry in base.iter() {
        if entry.value.trim().is_empty() {
            continue;
        }
        // Legal text is out of scope until a legal review; do not flag it.
        if entry.key.starts_with("eula.") {
            continue;
        }
        let Some(target) = translation.get(&entry.key) else {
            issues.push(QaIssue {
                key: entry.key.clone(),
                class: QaClass::Missing,
                message: "translation is missing".to_string(),
            });
            continue;
        };
        if target.trim().is_empty() {
            issues.push(QaIssue {
                key: entry.key.clone(),
                class: QaClass::Missing,
                message: "translation is empty".to_string(),
            });
            continue;
        }
        if target == entry.value {
            issues.push(QaIssue {
                key: entry.key.clone(),
                class: QaClass::Untranslated,
                message: "translation equals source".to_string(),
            });
        }
        if target.contains('\n') || target.contains('\r') {
            issues.push(QaIssue {
                key: entry.key.clone(),
                class: QaClass::Newline,
                message: "translation contains a real newline".to_string(),
            });
        }
        if let Some(bad) = malformed_escape(target) {
            issues.push(QaIssue {
                key: entry.key.clone(),
                class: QaClass::Escape,
                message: format!("translation contains malformed escape {bad:?}"),
            });
        }

        let source_tokens = extract_tokens(&entry.value);
        let target_tokens = extract_tokens(target);
        let mut missing = source_tokens.clone();
        for token in &target_tokens {
            if let Some(position) = missing.iter().position(|item| item == token) {
                missing.remove(position);
            } else {
                issues.push(QaIssue {
                    key: entry.key.clone(),
                    class: token_class(token),
                    message: format!("extra token {token:?}"),
                });
            }
        }
        for token in missing {
            issues.push(QaIssue {
                key: entry.key.clone(),
                class: token_class(&token),
                message: format!("missing token {token:?}"),
            });
        }
    }
    issues
}

/// Return the first backslash sequence that is not the table's literal `\n`
/// line-break marker (`\\n`, `\t`, `\"` are malformed in a table value).
fn malformed_escape(value: &str) -> Option<String> {
    let chars: Vec<char> = value.chars().collect();
    let mut i = 0;
    while i < chars.len() {
        if chars[i] == '\\' {
            match chars.get(i + 1) {
                Some('n') => {
                    i += 2;
                    continue;
                }
                Some(next) => return Some(format!("\\{next}")),
                None => return Some("\\".to_string()),
            }
        }
        i += 1;
    }
    None
}

fn token_class(token: &str) -> QaClass {
    if token.starts_with('<') {
        QaClass::Tag
    } else if token.starts_with('\\') {
        QaClass::Newline
    } else {
        QaClass::Placeholder
    }
}

/// Extract placeholders `{...}`, bracket tokens `[...]`, rich-text tags `<...>`
/// and the literal `\n` sequence. Returns a multiset (order ignored).
pub fn extract_tokens(value: &str) -> Vec<String> {
    let chars: Vec<char> = value.chars().collect();
    let mut tokens = Vec::new();
    let mut i = 0;
    while i < chars.len() {
        match chars[i] {
            '{' | '[' | '<' => {
                let close = match chars[i] {
                    '{' => '}',
                    '[' => ']',
                    _ => '>',
                };
                if let Some(end) = chars[i + 1..].iter().position(|c| *c == close) {
                    let end = i + 1 + end;
                    let token: String = chars[i..=end].iter().collect();
                    tokens.push(token);
                    i = end + 1;
                    continue;
                }
            }
            '\\' if i + 1 < chars.len() && chars[i + 1] == 'n' => {
                tokens.push("\\n".to_string());
                i += 2;
                continue;
            }
            _ => {}
        }
        i += 1;
    }
    tokens.sort();
    tokens
}

#[cfg(test)]
mod tests {
    use super::*;

    fn table(input: &str) -> Table {
        Table::parse(input).expect("valid table")
    }

    #[test]
    fn parses_values_with_equals_and_skips_header() {
        let value = table("#_=_\nkey=Hello=world\nempty=\n# comment\n");
        assert_eq!(value.len(), 2);
        assert_eq!(value.get("key"), Some("Hello=world"));
        assert_eq!(value.get("empty"), Some(""));
    }

    #[test]
    fn rejects_duplicates() {
        let error = Table::parse("a=1\na=2\n").unwrap_err();
        assert!(matches!(error, ParseError::DuplicateKey { .. }));
    }

    #[test]
    fn allows_identical_duplicates_after_trim() {
        let value = table("a=1\na=1\na =1\n");
        assert_eq!(value.len(), 1);
        assert_eq!(value.get("a"), Some("1"));
    }

    #[test]
    fn stats_counts_words_and_chars() {
        let stats = table("a=Hello world\nb=\n").stats();
        assert_eq!(stats.keys, 2);
        assert_eq!(stats.non_empty, 1);
        assert_eq!(stats.empty, 1);
        assert_eq!(stats.words, 2);
        assert_eq!(stats.chars, 11);
    }

    #[test]
    fn merge_keeps_base_order_and_reports() {
        let base = table("a=One\nb=Two\nc=\n");
        let translation = table("a=Один\nb=Два\nx=Лишний\n");
        let (merged, report) = merge(&base, &translation);
        assert_eq!(merged.get("a"), Some("Один"));
        assert_eq!(merged.get("b"), Some("Два"));
        assert_eq!(merged.get("c"), Some(""));
        assert_eq!(report.total, 2);
        assert_eq!(report.translated, 2);
        assert_eq!(report.missing, 0);
        assert_eq!(report.extra, 1);
    }

    #[test]
    fn qa_finds_missing_placeholders_and_tags() {
        let base = table("a=Hello {0}, [name]! <b>Bold</b>\\n");
        let translation = table("a=Привет, [name]! <b>Жирный</b>\\n");
        let issues = qa_table(&base, &translation);
        assert!(
            issues
                .iter()
                .any(|issue| issue.class == QaClass::Placeholder)
        );
    }

    #[test]
    fn qa_flags_malformed_escapes() {
        let base = table("a=Line one\\nLine two\nb=Name\t\n");
        let translation = table("a=Строка один\\\\nСтрока два\nb=Имя\\t\n");
        let issues = qa_table(&base, &translation);
        assert!(
            issues
                .iter()
                .any(|issue| issue.key == "a" && issue.class == QaClass::Escape)
        );
        assert!(
            issues
                .iter()
                .any(|issue| issue.key == "b" && issue.class == QaClass::Escape)
        );

        let canonical = table("a=Строка один\\nСтрока два\nb=Имя\t\n");
        assert!(qa_table(&base, &canonical).is_empty());
    }

    #[test]
    fn qa_flags_untranslated_and_missing() {
        let base = table("a=Same\nb=Missing\n");
        let translation = table("a=Same\n");
        let issues = qa_table(&base, &translation);
        assert!(
            issues
                .iter()
                .any(|issue| issue.class == QaClass::Untranslated)
        );
        assert!(issues.iter().any(|issue| issue.class == QaClass::Missing));
    }

    #[test]
    fn golden_fixtures_are_synthetic_and_qa_clean() {
        let base = Table::parse(include_str!("../tests/fixtures/en_sample.txt")).unwrap();
        let translation = Table::parse(include_str!("../tests/fixtures/ru_sample.txt")).unwrap();
        assert_eq!(base.stats().keys, 5);
        assert_eq!(base.stats().non_empty, 4);
        assert!(qa_table(&base, &translation).is_empty());

        let (merged, report) = merge(&base, &translation);
        assert_eq!(report.total, 4);
        assert_eq!(report.translated, 4);
        assert_eq!(merged.get("brand"), Some("ГАЗЕБО"));
        assert_eq!(merged.get("empty"), Some(""));
    }
}
