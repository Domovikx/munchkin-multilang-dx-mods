//! Release manifest v1: schema, parsing and validation.
//!
//! Mirrors `tools/release/manifest.mts` so the manager rejects the same broken
//! manifests the release builder rejects.

use crate::error::{ErrorCode, ManagerError, Result};
use crate::sha256::is_sha256_hex;
use serde::{Deserialize, Serialize};
use serde_json::Value;
use std::collections::HashSet;
use std::fs;
use std::path::Path;

pub const MANIFEST_SCHEMA_VERSION: u32 = 1;
pub const MAIN_ARCHIVE_NAME: &str = "main.7z";
pub const MANIFEST_NAME: &str = "manifest.json";

#[derive(Debug, Clone, PartialEq, Eq, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct MainArchive {
    pub url: String,
    pub size: u64,
    pub sha256: String,
}

#[derive(Debug, Clone, PartialEq, Eq, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct ManagerInfo {
    pub asset: String,
    pub version: String,
}

#[derive(Debug, Clone, PartialEq, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct ManifestLanguage {
    pub code: String,
    pub lines: u32,
    pub translated: u32,
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub sha256: Option<String>,
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub font_coverage: Option<f64>,
}

#[derive(Debug, Clone, PartialEq, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct Manifest {
    pub schema_version: u32,
    pub tag: String,
    pub game_build_min: String,
    pub game_build_max: String,
    pub main_archive: MainArchive,
    pub manager: ManagerInfo,
    pub languages: Vec<ManifestLanguage>,
    pub notes: String,
}

impl Manifest {
    pub fn language(&self, code: &str) -> Option<&ManifestLanguage> {
        self.languages.iter().find(|entry| entry.code == code)
    }

    pub fn has_language(&self, code: &str) -> bool {
        self.language(code).is_some()
    }

    pub fn build_status(&self, build_id: Option<&str>) -> BuildStatus {
        build_status(&self.game_build_min, &self.game_build_max, build_id)
    }

    pub fn to_json_pretty(&self) -> String {
        serde_json::to_string_pretty(self).unwrap_or_else(|_| "{}".to_string())
    }

    /// Resolve the relative `mainArchive.url` against a release base (e.g.
    /// `https://github.com/owner/repo/`).
    pub fn archive_url(&self, release_base: &str) -> String {
        join_url(release_base, &self.main_archive.url)
    }
}

#[derive(Debug, Clone, Copy, PartialEq, Eq, Serialize, Deserialize)]
#[serde(rename_all = "snake_case")]
pub enum BuildStatus {
    Compatible,
    Incompatible,
    Unknown,
}

impl BuildStatus {
    pub fn as_str(self) -> &'static str {
        match self {
            Self::Compatible => "compatible",
            Self::Incompatible => "incompatible",
            Self::Unknown => "unknown",
        }
    }
}

/// Compare a game buildid against the manifest's supported range.
pub fn build_status(min: &str, max: &str, build_id: Option<&str>) -> BuildStatus {
    let Some(build) = build_id.map(str::trim).filter(|value| !value.is_empty()) else {
        return BuildStatus::Unknown;
    };
    let Ok(build_number) = build.parse::<u64>() else {
        return BuildStatus::Unknown;
    };
    let (Ok(min_number), Ok(max_number)) = (min.parse::<u64>(), max.parse::<u64>()) else {
        return BuildStatus::Unknown;
    };
    if build_number >= min_number && build_number <= max_number {
        BuildStatus::Compatible
    } else {
        BuildStatus::Incompatible
    }
}

/// Join a base URL and a relative path without double slashes (or `Url` parsing).
pub fn join_url(base: &str, relative: &str) -> String {
    let base = base.trim_end_matches('/');
    let relative = relative.trim_start_matches('/');
    format!("{base}/{relative}")
}

/// Parse canonical release tag `vYYYY.MM.DD-HHMM` into numeric parts.
fn parse_tag_parts(tag: &str) -> Option<(u32, u32, u32, u32, u32)> {
    let bytes = tag.as_bytes();
    if bytes.len() != 16
        || bytes[0] != b'v'
        || bytes[5] != b'.'
        || bytes[8] != b'.'
        || bytes[11] != b'-'
    {
        return None;
    }
    let digits = |range: std::ops::Range<usize>| -> Option<u32> {
        let part = tag.get(range)?;
        if !part.bytes().all(|b| b.is_ascii_digit()) {
            return None;
        }
        part.parse::<u32>().ok()
    };
    let year = digits(1..5)?;
    let month = digits(6..8)?;
    let day = digits(9..11)?;
    let hour = digits(12..14)?;
    let minute = digits(14..16)?;
    if !(1..=12).contains(&month)
        || !(1..=31).contains(&day)
        || hour > 23
        || minute > 59
        || !(2000..=9999).contains(&year)
    {
        return None;
    }
    // Accept only real calendar dates (UTC).
    use chrono::Datelike;
    let date = chrono::NaiveDate::from_ymd_opt(year as i32, month, day)?;
    if date.year() != year as i32 {
        return None;
    }
    Some((year, month, day, hour, minute))
}

/// Parse canonical release tag `vYYYY.MM.DD-HHMM`.
pub fn is_valid_tag(tag: &str) -> bool {
    parse_tag_parts(tag).is_some()
}

/// Returns the semver-compatible `YYYY.MM.DD-tHHMM` form of a tag.
pub fn semver_from_tag(tag: &str) -> Option<String> {
    let (year, month, day, hour, minute) = parse_tag_parts(tag)?;
    Some(format!(
        "{year:04}.{month:02}.{day:02}-t{hour:02}{minute:02}"
    ))
}

/// Map a tag or semver-compatible form back to canonical tag.
pub fn tag_from_version(value: &str) -> Option<String> {
    let trimmed = value.trim();
    if parse_tag_parts(trimmed).is_some() {
        return Some(trimmed.to_string());
    }
    let bytes = trimmed.as_bytes();
    // `YYYY.MM.DD-tHHMM` is 16 chars.
    if bytes.len() != 16
        || bytes[4] != b'.'
        || bytes[7] != b'.'
        || bytes[10] != b'-'
        || bytes[11] != b't'
    {
        return None;
    }
    let candidate = format!("v{}-{}", &trimmed[0..10], &trimmed[12..16]);
    parse_tag_parts(&candidate)?;
    Some(candidate)
}

/// Parse and validate manifest text. Broken manifests return `manifest_invalid`
/// with all validation errors in `details` (never a panic).
pub fn parse_manifest(text: &str) -> Result<Manifest> {
    let value: Value = serde_json::from_str(text).map_err(|error| {
        ManagerError::new(
            ErrorCode::ManifestInvalid,
            format!("manifest is not valid JSON: {error}"),
        )
        .detail(error.to_string())
    })?;
    validate_manifest(&value)?;
    serde_json::from_value(value).map_err(|error| {
        ManagerError::new(
            ErrorCode::ManifestInvalid,
            format!("manifest does not match schema: {error}"),
        )
        .detail(error.to_string())
    })
}

pub fn load_manifest_file(path: &Path) -> Result<Manifest> {
    let text = fs::read_to_string(path).map_err(|error| {
        ManagerError::new(
            ErrorCode::ManifestFetchFailed,
            format!("cannot read manifest {}: {error}", path.display()),
        )
        .with_path(path)
    })?;
    parse_manifest(&text)
}

/// Validate a parsed JSON value; returns all schema errors.
pub fn validate_manifest(value: &Value) -> Result<()> {
    let errors = validate_manifest_errors(value);
    if errors.is_empty() {
        Ok(())
    } else {
        Err(ManagerError::new(
            ErrorCode::ManifestInvalid,
            "release manifest failed validation",
        )
        .with_details(errors))
    }
}

fn is_record(value: &Value) -> bool {
    value.is_object()
}

fn check_keys(
    value: &serde_json::Map<String, Value>,
    allowed: &[&str],
    label: &str,
    errors: &mut Vec<String>,
) {
    for key in value.keys() {
        if !allowed.contains(&key.as_str()) {
            errors.push(format!("{label}: unknown field \"{key}\""));
        }
    }
    for key in allowed {
        if !value.contains_key(*key) {
            errors.push(format!("{label}: missing field \"{key}\""));
        }
    }
}

pub fn validate_manifest_errors(value: &Value) -> Vec<String> {
    let mut errors = Vec::new();
    let Some(object) = value.as_object() else {
        return vec!["manifest: expected a JSON object".to_string()];
    };
    let required = [
        "schemaVersion",
        "tag",
        "gameBuildMin",
        "gameBuildMax",
        "mainArchive",
        "manager",
        "languages",
        "notes",
    ];
    for key in required {
        if !object.contains_key(key) {
            errors.push(format!("manifest: missing field \"{key}\""));
        }
    }
    for key in object.keys() {
        if !required.contains(&key.as_str()) {
            errors.push(format!("manifest: unknown field \"{key}\""));
        }
    }

    if object.get("schemaVersion").and_then(Value::as_u64)
        != Some(u64::from(MANIFEST_SCHEMA_VERSION))
    {
        errors.push(format!(
            "manifest.schemaVersion: expected {MANIFEST_SCHEMA_VERSION}, got {}",
            object
                .get("schemaVersion")
                .map(Value::to_string)
                .unwrap_or_else(|| "undefined".to_string())
        ));
    }

    let tag = object.get("tag").and_then(Value::as_str).unwrap_or("");
    if parse_tag_parts(tag).is_none() {
        errors.push(format!(
            "manifest.tag: expected vYYYY.MM.DD-HHMM, got {}",
            object
                .get("tag")
                .map(Value::to_string)
                .unwrap_or_else(|| "undefined".to_string())
        ));
    }

    for field in ["gameBuildMin", "gameBuildMax"] {
        let Some(text) = object.get(field).and_then(Value::as_str) else {
            errors.push(format!(
                "manifest.{field}: expected a numeric buildid string"
            ));
            continue;
        };
        if text.is_empty() || !text.bytes().all(|b| b.is_ascii_digit()) {
            errors.push(format!(
                "manifest.{field}: expected a numeric buildid string"
            ));
        }
    }
    if let (Some(min), Some(max)) = (
        object.get("gameBuildMin").and_then(Value::as_str),
        object.get("gameBuildMax").and_then(Value::as_str),
    ) {
        if let (Ok(min_number), Ok(max_number)) = (min.parse::<u128>(), max.parse::<u128>()) {
            if min_number > max_number {
                errors.push("manifest: gameBuildMin is greater than gameBuildMax".to_string());
            }
        } else {
            errors.push("manifest: gameBuildMin/gameBuildMax are not valid numbers".to_string());
        }
    }

    match object.get("mainArchive") {
        Some(archive) if is_record(archive) => {
            let map = archive.as_object().expect("record");
            check_keys(
                map,
                &["url", "size", "sha256"],
                "manifest.mainArchive",
                &mut errors,
            );
            match map.get("url").and_then(Value::as_str) {
                None => errors.push("manifest.mainArchive.url: expected a string".to_string()),
                Some(url) => {
                    let lower = url.to_ascii_lowercase();
                    let absolute = url.starts_with('/')
                        || url.contains("..")
                        || lower.starts_with("http://")
                        || lower.starts_with("https://")
                        || url.contains("://");
                    if absolute {
                        errors.push(
                            "manifest.mainArchive.url: must be a relative releases/download URL"
                                .to_string(),
                        );
                    } else {
                        let expected = semver_from_tag(tag)
                            .map(|_| format!("releases/download/{tag}/{MAIN_ARCHIVE_NAME}"));
                        if !is_release_download_url(url) {
                            errors.push(
                                "manifest.mainArchive.url: expected releases/download/<tag>/<asset>"
                                    .to_string(),
                            );
                        } else if let Some(expected) = expected {
                            if url != expected {
                                errors.push(format!(
                                    "manifest.mainArchive.url: expected {expected}, got {url}"
                                ));
                            }
                        }
                    }
                }
            }
            match map.get("size") {
                Some(Value::Number(number)) if number.as_u64().is_some_and(|size| size > 0) => {}
                _ => errors
                    .push("manifest.mainArchive.size: expected a positive integer".to_string()),
            }
            match map.get("sha256").and_then(Value::as_str) {
                Some(sha) if is_sha256_hex(sha) => {}
                _ => errors.push(
                    "manifest.mainArchive.sha256: expected 64 lowercase hex chars".to_string(),
                ),
            }
        }
        _ => errors.push("manifest.mainArchive: expected an object".to_string()),
    }

    match object.get("manager") {
        Some(manager) if is_record(manager) => {
            let map = manager.as_object().expect("record");
            check_keys(map, &["asset", "version"], "manifest.manager", &mut errors);
            match map.get("asset").and_then(Value::as_str) {
                None => errors.push(
                    "manifest.manager.asset: expected a plain file name (no directories)"
                        .to_string(),
                ),
                Some(asset) => {
                    if asset.is_empty()
                        || asset.contains('/')
                        || asset.contains('\\')
                        || asset.contains("..")
                    {
                        errors.push(
                            "manifest.manager.asset: expected a plain file name (no directories)"
                                .to_string(),
                        );
                    } else if !asset.to_ascii_lowercase().ends_with(".exe") {
                        errors.push(
                            "manifest.manager.asset: expected a Windows .exe asset".to_string(),
                        );
                    }
                }
            }
            match map.get("version").and_then(Value::as_str) {
                None => errors.push(format!(
                    "manifest.manager.version: expected version for tag {}, got undefined",
                    if tag.is_empty() { "?" } else { tag }
                )),
                Some(version) => {
                    let expected = semver_from_tag(tag);
                    if version.is_empty()
                        || (expected.is_some()
                            && tag_from_version(version) != Some(tag.to_string()))
                    {
                        errors.push(format!(
                            "manifest.manager.version: expected version for tag {}, got \"{version}\"",
                            if tag.is_empty() { "?" } else { tag }
                        ));
                    }
                }
            }
        }
        _ => errors.push("manifest.manager: expected an object".to_string()),
    }

    match object.get("languages") {
        None => errors.push("manifest.languages: expected a non-empty array".to_string()),
        Some(Value::Array(entries)) if entries.is_empty() => {
            errors.push("manifest.languages: expected a non-empty array".to_string());
        }
        Some(Value::Array(entries)) => {
            let mut seen = HashSet::new();
            for (index, entry) in entries.iter().enumerate() {
                let label = format!("manifest.languages[{index}]");
                let Some(map) = entry.as_object() else {
                    errors.push(format!("{label}: expected an object"));
                    continue;
                };
                for key in map.keys() {
                    if !["code", "lines", "translated", "sha256", "fontCoverage"]
                        .contains(&key.as_str())
                    {
                        errors.push(format!("{label}: unknown field \"{key}\""));
                    }
                }
                for key in ["code", "lines", "translated"] {
                    if !map.contains_key(key) {
                        errors.push(format!("{label}: missing field \"{key}\""));
                    }
                }
                match map.get("code").and_then(Value::as_str) {
                    None => errors.push(format!("{label}.code: expected a language code")),
                    Some(code) => {
                        if code.is_empty()
                            || code.len() > 16
                            || !code.bytes().all(|b| b.is_ascii_alphanumeric() || b == b'-')
                        {
                            errors.push(format!("{label}.code: expected a language code"));
                        } else if !seen.insert(code.to_string()) {
                            errors.push(format!("{label}.code: duplicate language \"{code}\""));
                        }
                    }
                }
                let lines = map.get("lines").and_then(Value::as_u64);
                let translated = map.get("translated").and_then(Value::as_u64);
                let lines_ok = lines.is_some();
                let translated_ok = translated.is_some();
                if !lines_ok {
                    errors.push(format!("{label}.lines: expected a non-negative integer"));
                }
                if !translated_ok {
                    errors.push(format!(
                        "{label}.translated: expected a non-negative integer"
                    ));
                }
                if let (Some(lines), Some(translated)) = (lines, translated) {
                    if translated > lines {
                        errors.push(format!("{label}: translated > lines"));
                    }
                }
                if let Some(sha) = map.get("sha256") {
                    if !sha.is_null() && !sha.as_str().is_some_and(is_sha256_hex) {
                        errors.push(format!("{label}.sha256: expected 64 lowercase hex chars"));
                    }
                }
                if let Some(coverage) = map.get("fontCoverage") {
                    if !coverage.is_null() {
                        match coverage.as_f64() {
                            Some(value) if (0.0..=1.0).contains(&value) => {}
                            _ => errors
                                .push(format!("{label}.fontCoverage: expected a number in [0, 1]")),
                        }
                    }
                }
            }
        }
        _ => errors.push("manifest.languages: expected a non-empty array".to_string()),
    }

    if object.get("notes").and_then(Value::as_str).is_none() {
        errors.push("manifest.notes: expected a string".to_string());
    }
    errors
}

fn is_release_download_url(url: &str) -> bool {
    let mut parts = url.split('/');
    matches!(
        (parts.next(), parts.next(), parts.next(), parts.next(), parts.next()),
        (Some("releases"), Some("download"), Some(tag), Some(asset), None)
            if !tag.is_empty() && !asset.is_empty()
    )
}

#[cfg(test)]
mod tests {
    use super::*;

    fn sample() -> Value {
        serde_json::json!({
            "schemaVersion": 1,
            "tag": "v2026.12.15-1430",
            "gameBuildMin": "22202510",
            "gameBuildMax": "22202510",
            "mainArchive": {
                "url": "releases/download/v2026.12.15-1430/main.7z",
                "size": 1234,
                "sha256": "a".repeat(64),
            },
            "manager": {
                "asset": "MunchkinMultilang-Manager-v2026.12.15-1430.exe",
                "version": "2026.12.15-t1430",
            },
            "languages": [
                { "code": "ru", "lines": 10, "translated": 8, "sha256": "b".repeat(64) },
                { "code": "de", "lines": 10, "translated": 10, "fontCoverage": 1.0 }
            ],
            "notes": "fixture release",
        })
    }

    #[test]
    fn parses_valid_manifest_and_helpers() {
        let manifest = parse_manifest(&sample().to_string()).expect("valid");
        assert_eq!(manifest.schema_version, 1);
        assert_eq!(manifest.tag, "v2026.12.15-1430");
        assert!(manifest.has_language("ru"));
        assert!(!manifest.has_language("fr"));
        assert_eq!(
            manifest.archive_url("https://github.com/a/b/"),
            "https://github.com/a/b/releases/download/v2026.12.15-1430/main.7z"
        );
        assert_eq!(
            manifest.build_status(Some("22202510")),
            BuildStatus::Compatible
        );
        assert_eq!(manifest.build_status(Some("1")), BuildStatus::Incompatible);
        assert_eq!(manifest.build_status(None), BuildStatus::Unknown);
        assert_eq!(
            semver_from_tag("v2026.12.15-1430").as_deref(),
            Some("2026.12.15-t1430")
        );
        assert_eq!(
            tag_from_version("2026.12.15-t1430").as_deref(),
            Some("v2026.12.15-1430")
        );
        assert!(tag_from_version("not-a-version").is_none());
    }

    #[test]
    fn rejects_broken_manifest_with_details() {
        let mut value = sample();
        value["schemaVersion"] = serde_json::json!(2);
        value["tag"] = serde_json::json!("v2026.13.99-9999");
        value["mainArchive"]["sha256"] = serde_json::json!("XYZ");
        value["mainArchive"]["url"] = serde_json::json!("https://evil.example/main.7z");
        value["languages"][0]["translated"] = serde_json::json!(11);
        value["unknown"] = serde_json::json!(true);
        let manifest = parse_manifest(&value.to_string()).unwrap_err();
        assert_eq!(manifest.code, ErrorCode::ManifestInvalid);
        let joined = manifest.details.join("\n");
        assert!(joined.contains("schemaVersion"), "{joined}");
        assert!(joined.contains("tag"), "{joined}");
        assert!(joined.contains("sha256"), "{joined}");
        assert!(joined.contains("relative releases/download"), "{joined}");
        assert!(joined.contains("translated > lines"), "{joined}");
        assert!(joined.contains("unknown field"), "{joined}");
    }

    #[test]
    fn rejects_invalid_json_and_empty_languages() {
        let error = parse_manifest("{not json").unwrap_err();
        assert_eq!(error.code, ErrorCode::ManifestInvalid);
        let mut value = sample();
        value["languages"] = serde_json::json!([]);
        let error = parse_manifest(&value.to_string()).unwrap_err();
        assert_eq!(error.code, ErrorCode::ManifestInvalid);
        assert!(error.details.iter().any(|line| line.contains("non-empty")));
    }
}
