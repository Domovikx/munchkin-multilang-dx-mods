//! Pure core for the Munchkin Multilang manager: Steam/game detection, release
//! manifest v1, safe SHA-256 verified downloads, safe 7z extraction, atomic
//! install/update/verify/uninstall and `install-manifest.json` v1. No Tauri.

pub mod archive;
pub mod cache;
pub mod cli;
pub mod download;
pub mod error;
pub mod install;
pub mod locale;
pub mod manager;
pub mod manifest;
pub mod progress;
pub mod selftest;
pub mod sha256;
pub mod steam;
pub mod util;

#[cfg(test)]
mod testing;

pub use error::{ErrorCode, ManagerError, Result};

use serde::{Deserialize, Serialize};
use std::path::Path;

#[derive(Debug, Clone, Serialize, Deserialize, PartialEq, Eq)]
#[serde(rename_all = "camelCase")]
pub struct GameInfo {
    pub detected: bool,
    pub path: String,
    pub build_id: Option<String>,
    pub version: Option<String>,
}

/// Detect the game folder from `MUNCHKIN_DIR`/Steam libraries.
pub fn detect_game() -> GameInfo {
    match steam::find_game_dir() {
        Some(path) => GameInfo {
            path: path.display().to_string(),
            build_id: steam::read_build_id(&path),
            version: None,
            detected: true,
        },
        None => GameInfo {
            path: String::new(),
            build_id: None,
            version: None,
            detected: false,
        },
    }
}

#[derive(Debug, Clone, Serialize, Deserialize, Default)]
#[serde(rename_all = "camelCase")]
pub struct StatusInfo {
    pub detected: bool,
    pub game_path: String,
    pub game_build_id: Option<String>,
    pub installed: bool,
    pub mod_version: Option<String>,
    pub mod_tag: Option<String>,
    pub language: Option<String>,
    pub configured_language: Option<String>,
    pub installed_languages: Vec<String>,
    pub translated_lines: u32,
    pub total_lines: u32,
    pub runtime_loaded: bool,
    pub runtime_present: bool,
    pub install_manifest_valid: bool,
}

pub fn status_for_game(game_dir: Option<&Path>, requested_language: Option<&str>) -> StatusInfo {
    match game_dir {
        Some(dir) => {
            let snapshot = install::status_for(dir, requested_language);
            StatusInfo {
                detected: true,
                game_path: dir.display().to_string(),
                game_build_id: steam::read_build_id(dir),
                installed: snapshot.installed,
                mod_version: snapshot.mod_version,
                mod_tag: snapshot.mod_tag,
                language: snapshot.language,
                configured_language: snapshot.configured_language,
                installed_languages: snapshot.installed_languages,
                translated_lines: snapshot.translated_lines,
                total_lines: snapshot.total_lines,
                runtime_loaded: snapshot.runtime_loaded,
                runtime_present: snapshot.runtime_present,
                install_manifest_valid: snapshot.install_manifest_valid,
            }
        }
        None => StatusInfo {
            detected: false,
            total_lines: install::TOTAL_LINES,
            language: requested_language.map(str::to_string),
            ..StatusInfo::default()
        },
    }
}

/// Convenience: detect and build status in one call.
pub fn detect_and_status(requested_language: Option<&str>) -> (GameInfo, StatusInfo) {
    let game = detect_game();
    let dir = if game.detected {
        Some(std::path::PathBuf::from(&game.path))
    } else {
        None
    };
    let status = status_for_game(dir.as_deref(), requested_language);
    (game, status)
}
