//! Local cache layout: `%LOCALAPPDATA%\MunchkinMultilang\` (overridable for
//! tests through `MLX_CACHE_DIR`):
//! - `manifest-cache.json` — last good manifest (offline fallback);
//! - `payload-<tag>/` — extracted payload ready for installation;
//! - `downloads/<tag>/main.7z` — verified archive cache.

use crate::error::{ErrorCode, ManagerError, Result};
use crate::manifest::Manifest;
use crate::util::write_file_atomic;
use serde::{Deserialize, Serialize};
use std::fs;
use std::path::{Path, PathBuf};

/// Default cache root. `MLX_CACHE_DIR` wins (tests/CLI overrides).
pub fn default_cache_root() -> PathBuf {
    if let Ok(value) = std::env::var("MLX_CACHE_DIR") {
        let trimmed = value.trim();
        if !trimmed.is_empty() {
            return PathBuf::from(trimmed);
        }
    }
    #[cfg(windows)]
    {
        if let Ok(local) = std::env::var("LOCALAPPDATA") {
            if !local.trim().is_empty() {
                return PathBuf::from(local).join("MunchkinMultilang");
            }
        }
    }
    #[cfg(not(windows))]
    {
        if let Ok(xdg) = std::env::var("XDG_CACHE_HOME") {
            if !xdg.trim().is_empty() {
                return PathBuf::from(xdg).join("munchkin-multilang");
            }
        }
        if let Ok(home) = std::env::var("HOME") {
            if !home.trim().is_empty() {
                return PathBuf::from(home)
                    .join(".cache")
                    .join("munchkin-multilang");
            }
        }
    }
    std::env::temp_dir().join("MunchkinMultilang")
}

fn validate_cache_tag(tag: &str) -> Result<()> {
    let safe = !tag.is_empty()
        && tag.len() <= 64
        && tag
            .bytes()
            .all(|b| b.is_ascii_alphanumeric() || matches!(b, b'.' | b'-' | b'_'));
    if safe && !tag.contains("..") {
        Ok(())
    } else {
        Err(ManagerError::new(
            ErrorCode::InvalidArgument,
            format!("unsafe release tag for cache path: {tag}"),
        ))
    }
}

pub fn payload_cache_dir(cache_root: &Path, tag: &str) -> Result<PathBuf> {
    validate_cache_tag(tag)?;
    Ok(cache_root.join(format!("payload-{tag}")))
}

pub fn payload_marker_path(cache_root: &Path, tag: &str) -> Result<PathBuf> {
    validate_cache_tag(tag)?;
    Ok(cache_root.join(format!("payload-{tag}.ready.json")))
}

fn archive_cache_path(cache_root: &Path, tag: &str) -> Result<PathBuf> {
    validate_cache_tag(tag)?;
    Ok(cache_root
        .join("downloads")
        .join(tag)
        .join(crate::manifest::MAIN_ARCHIVE_NAME))
}

pub fn archive_path_for(cache_root: &Path, tag: &str) -> Result<PathBuf> {
    archive_cache_path(cache_root, tag)
}

#[derive(Debug, Clone, Serialize, Deserialize, PartialEq, Eq)]
#[serde(rename_all = "camelCase")]
struct PayloadMarker {
    tag: String,
    sha256: String,
}

pub fn is_payload_ready(cache_root: &Path, tag: &str, sha256: &str) -> bool {
    let Ok(dir) = payload_cache_dir(cache_root, tag) else {
        return false;
    };
    let Ok(marker_path) = payload_marker_path(cache_root, tag) else {
        return false;
    };
    if !dir.is_dir() {
        return false;
    }
    let Ok(text) = fs::read_to_string(marker_path) else {
        return false;
    };
    serde_json::from_str::<PayloadMarker>(&text)
        .map(|marker| marker.tag == tag && marker.sha256 == sha256)
        .unwrap_or(false)
}

pub fn mark_payload_ready(cache_root: &Path, tag: &str, sha256: &str) -> Result<()> {
    let marker_path = payload_marker_path(cache_root, tag)?;
    let marker = PayloadMarker {
        tag: tag.to_string(),
        sha256: sha256.to_string(),
    };
    let text = serde_json::to_string_pretty(&marker)
        .map_err(|error| ManagerError::new(ErrorCode::Io, error.to_string()))?;
    write_file_atomic(&marker_path, format!("{text}\n").as_bytes())
}

pub fn manifest_cache_path(cache_root: &Path) -> PathBuf {
    cache_root.join("manifest-cache.json")
}

pub fn write_manifest_cache(cache_root: &Path, manifest: &Manifest) -> Result<()> {
    let path = manifest_cache_path(cache_root);
    let text = format!("{}\n", manifest.to_json_pretty());
    write_file_atomic(&path, text.as_bytes())
}

pub fn read_manifest_cache(cache_root: &Path) -> Option<Manifest> {
    let path = manifest_cache_path(cache_root);
    let text = fs::read_to_string(path).ok()?;
    crate::manifest::parse_manifest(&text).ok()
}

/// Ensure cache root exists (creating it lazily where needed).
pub fn ensure_cache_root(cache_root: &Path) -> Result<()> {
    fs::create_dir_all(cache_root).map_err(|error| ManagerError::io("create", cache_root, &error))
}

#[cfg(test)]
mod tests {
    use super::*;
    use crate::util::TempDir;

    #[test]
    fn cache_paths_and_marker_roundtrip() {
        let dir = TempDir::new("cache");
        let root = dir.path();
        let payload = payload_cache_dir(root, "v2026.12.15-1430").unwrap();
        assert_eq!(payload, root.join("payload-v2026.12.15-1430"));
        assert!(payload_cache_dir(root, "../evil").is_err());
        assert!(!is_payload_ready(root, "v2026.12.15-1430", "abc"));
        fs::create_dir_all(&payload).unwrap();
        mark_payload_ready(root, "v2026.12.15-1430", "abc").unwrap();
        assert!(is_payload_ready(root, "v2026.12.15-1430", "abc"));
        assert!(!is_payload_ready(root, "v2026.12.15-1430", "other"));

        let manifest = crate::testing::manifest_for("v2026.12.15-1430", b"archive", &["ru"]);
        write_manifest_cache(root, &manifest).unwrap();
        assert_eq!(read_manifest_cache(root), Some(manifest));
    }
}
