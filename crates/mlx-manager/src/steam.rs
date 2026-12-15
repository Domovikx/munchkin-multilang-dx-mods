//! Steam installation discovery.
//!
//! The manager works without admin rights: the Steam root is located from the
//! Windows registry (best effort), `ProgramFiles`/`ProgramFiles(x86)`/`LOCALAPPDATA`
//! and conventional paths, then every `steamapps/libraryfolders.vdf` is parsed for
//! additional libraries. `MUNCHKIN_DIR` always wins when it points at a real game.

use std::collections::HashSet;
use std::fs;
use std::path::{Path, PathBuf};

/// Steam application id of Munchkin Digital.
pub const GAME_APP_ID: &str = "1722860";
/// Default folder name used by Steam for the game.
pub const GAME_DIR_NAME: &str = "Munchkin Digital";
/// Build id the current runtime was tested against.
pub const KNOWN_BUILD_ID: &str = "22202510";

/// A folder is treated as the game when it has both the executable and the Unity data folder.
pub fn looks_like_game_dir(path: &Path) -> bool {
    path.join("Munchkin.exe").is_file() && path.join("Munchkin_Data").is_dir()
}

/// Find the game folder: `MUNCHKIN_DIR` override, then every known Steam library.
pub fn find_game_dir() -> Option<PathBuf> {
    if let Ok(value) = std::env::var("MUNCHKIN_DIR") {
        let path = PathBuf::from(value);
        if looks_like_game_dir(&path) {
            return Some(path);
        }
    }
    find_game_in_libraries(steam_libraries())
}

/// Candidate Steam installation roots. Existing directories only, de-duplicated.
pub fn steam_root_candidates() -> Vec<PathBuf> {
    let mut roots = Vec::new();
    for var in ["ProgramFiles(x86)", "ProgramFiles", "LOCALAPPDATA"] {
        if let Ok(value) = std::env::var(var) {
            roots.push(PathBuf::from(value).join("Steam"));
        }
    }
    roots.push(PathBuf::from(r"C:\Program Files (x86)\Steam"));
    roots.push(PathBuf::from(r"C:\Program Files\Steam"));
    roots.push(PathBuf::from(r"C:\Steam"));
    roots.extend(registry_steam_roots());
    dedup_paths(roots)
        .into_iter()
        .filter(|path| path.is_dir())
        .collect()
}

#[cfg(windows)]
fn registry_steam_roots() -> Vec<PathBuf> {
    use winreg::RegKey;
    use winreg::enums::{HKEY_CURRENT_USER, HKEY_LOCAL_MACHINE, KEY_READ};

    let mut roots = Vec::new();
    let hkcu = RegKey::predef(HKEY_CURRENT_USER);
    if let Ok(key) = hkcu.open_subkey_with_flags(r"Software\Valve\Steam", KEY_READ) {
        if let Ok(value) = key.get_value::<String, _>("SteamPath") {
            roots.push(PathBuf::from(value));
        }
    }
    let hklm = RegKey::predef(HKEY_LOCAL_MACHINE);
    for subkey in [r"SOFTWARE\WOW6432Node\Valve\Steam", r"SOFTWARE\Valve\Steam"] {
        if let Ok(key) = hklm.open_subkey_with_flags(subkey, KEY_READ) {
            if let Ok(value) = key.get_value::<String, _>("InstallPath") {
                roots.push(PathBuf::from(value));
            }
        }
    }
    roots
}

#[cfg(not(windows))]
fn registry_steam_roots() -> Vec<PathBuf> {
    Vec::new()
}

/// All library folders reachable from the known Steam roots (the root itself included).
pub fn steam_libraries() -> Vec<PathBuf> {
    let mut libraries = Vec::new();
    for root in steam_root_candidates() {
        if !root.is_dir() {
            continue;
        }
        libraries.push(root.clone());
        libraries.extend(library_paths_from_root(&root));
    }
    dedup_paths(libraries)
}

/// Read `steamapps/libraryfolders.vdf` next to the given Steam root.
pub fn library_paths_from_root(root: &Path) -> Vec<PathBuf> {
    let candidates = [
        root.join("steamapps").join("libraryfolders.vdf"),
        root.join("config").join("libraryfolders.vdf"),
    ];
    for path in candidates {
        if let Ok(text) = fs::read_to_string(path) {
            return library_paths_from_vdf(&text);
        }
    }
    Vec::new()
}

/// Parse library paths from `libraryfolders.vdf` (modern `"path" ...` and legacy `"1" ...`).
pub fn library_paths_from_vdf(text: &str) -> Vec<PathBuf> {
    let mut paths = Vec::new();
    for line in text.lines() {
        let tokens = quoted_tokens(line);
        if tokens.len() < 2 {
            continue;
        }
        let key = &tokens[0];
        let value = &tokens[1];
        let modern = key.eq_ignore_ascii_case("path");
        let legacy = !key.is_empty() && key.chars().all(|c| c.is_ascii_digit());
        if (modern || legacy) && looks_like_path(value) {
            paths.push(PathBuf::from(value));
        }
    }
    dedup_paths(paths)
}

/// Search each library for the game folder.
pub fn find_game_in_libraries(libraries: Vec<PathBuf>) -> Option<PathBuf> {
    for library in libraries {
        if let Some(game) = find_game_in_library(&library) {
            return Some(game);
        }
    }
    None
}

/// Search one library: known folder names first, then any folder in `common` that looks right.
pub fn find_game_in_library(library: &Path) -> Option<PathBuf> {
    let common = library.join("steamapps").join("common");
    for name in [GAME_DIR_NAME, "MunchkinDigital", "Munchkin"] {
        let candidate = common.join(name);
        if looks_like_game_dir(&candidate) {
            return Some(candidate);
        }
    }
    let entries = fs::read_dir(&common).ok()?;
    for entry in entries.flatten() {
        let candidate = entry.path();
        if looks_like_game_dir(&candidate) {
            return Some(candidate);
        }
    }
    None
}

/// Read `buildid` from `steamapps/appmanifest_<id>.acf` next to the game folder.
pub fn read_build_id(game: &Path) -> Option<String> {
    let steamapps = game.parent()?.parent()?;
    let manifest = steamapps.join(format!("appmanifest_{GAME_APP_ID}.acf"));
    let text = fs::read_to_string(manifest).ok()?;
    parse_appmanifest_build_id(&text)
}

/// Parse `buildid` from an app manifest.
pub fn parse_appmanifest_build_id(text: &str) -> Option<String> {
    for line in text.lines() {
        let tokens = quoted_tokens(line);
        for index in 0..tokens.len().saturating_sub(1) {
            if tokens[index].eq_ignore_ascii_case("buildid") {
                let value = tokens[index + 1].trim();
                if !value.is_empty() {
                    return Some(value.to_string());
                }
            }
        }
    }
    None
}

/// Extract quoted strings from a VDF line, honouring `\"` and `\\` escapes.
fn quoted_tokens(line: &str) -> Vec<String> {
    let mut tokens = Vec::new();
    let mut chars = line.chars();
    while let Some(c) = chars.next() {
        if c != '"' {
            continue;
        }
        let mut value = String::new();
        while let Some(c) = chars.next() {
            match c {
                '\\' => match chars.next() {
                    Some('\\') => value.push('\\'),
                    Some('"') => value.push('"'),
                    Some(other) => {
                        value.push('\\');
                        value.push(other);
                    }
                    None => value.push('\\'),
                },
                '"' => break,
                other => value.push(other),
            }
        }
        tokens.push(value);
    }
    tokens
}

fn looks_like_path(value: &str) -> bool {
    !value.is_empty() && (value.contains(':') || value.contains('\\') || value.starts_with('/'))
}

fn dedup_paths(paths: Vec<PathBuf>) -> Vec<PathBuf> {
    let mut seen = HashSet::new();
    paths
        .into_iter()
        .filter(|path| {
            let key = path.to_string_lossy().to_lowercase();
            seen.insert(key)
        })
        .collect()
}

#[cfg(test)]
mod tests {
    use super::*;
    use crate::util::TestDir;

    #[test]
    fn parses_modern_libraryfolders_vdf() {
        let text = r#"
"libraryfolders"
{
	"0"
	{
		"path"		"C:\\Program Files (x86)\\Steam"
		"label"		""
		"contentid"		"123"
	}
	"1"
	{
		"path"		"D:\\Games\\SteamLibrary"
	}
}
"#;
        let paths = library_paths_from_vdf(text);
        assert_eq!(
            paths,
            vec![
                PathBuf::from(r"C:\Program Files (x86)\Steam"),
                PathBuf::from(r"D:\Games\SteamLibrary"),
            ]
        );
    }

    #[test]
    fn parses_legacy_libraryfolders_vdf() {
        let text = r#"
"LibraryFolders"
{
	"TimeNextStatsReport"		"0"
	"ContentStatsID"		"-1234567890"
	"1"		"E:\\SteamLibrary"
}
"#;
        let paths = library_paths_from_vdf(text);
        assert_eq!(paths, vec![PathBuf::from(r"E:\SteamLibrary")]);
    }

    #[test]
    fn parses_unescaped_single_backslashes() {
        let text = "\"libraryfolders\"\n{\n\t\"path\"\t\"D:\\SteamLibrary\"\n}\n";
        assert_eq!(
            library_paths_from_vdf(text),
            vec![PathBuf::from(r"D:\SteamLibrary")]
        );
    }

    #[test]
    fn reads_buildid_from_appmanifest() {
        let text = r#"
"AppState"
{
	"appid"		"1722860"
	"name"		"Munchkin Digital"
	"buildid"		"22202510"
	"InstalledDepots"
	{
		"1722861" { "manifest" "123" }
	}
}
"#;
        assert_eq!(
            parse_appmanifest_build_id(text).as_deref(),
            Some("22202510")
        );
    }

    #[test]
    fn returns_none_for_manifest_without_buildid() {
        assert_eq!(parse_appmanifest_build_id("\"AppState\" { }"), None);
    }

    #[test]
    fn finds_game_in_library_and_reads_buildid() {
        let dir = TestDir::new("steam");
        let library = dir.child("library");
        let game = library.join("steamapps").join("common").join(GAME_DIR_NAME);
        fs::create_dir_all(game.join("Munchkin_Data")).unwrap();
        fs::write(game.join("Munchkin.exe"), b"exe").unwrap();
        fs::write(
            library
                .join("steamapps")
                .join(format!("appmanifest_{GAME_APP_ID}.acf")),
            r#""AppState" { "buildid" "22202510" }"#,
        )
        .unwrap();

        let found = find_game_in_libraries(vec![library]).expect("game found");
        assert_eq!(found, game);
        assert_eq!(read_build_id(&found).as_deref(), Some("22202510"));
    }

    #[test]
    fn ignores_folders_that_are_not_the_game() {
        let dir = TestDir::new("steam-empty");
        let library = dir.child("library");
        fs::create_dir_all(library.join("steamapps").join("common").join("Other Game")).unwrap();
        assert!(find_game_in_libraries(vec![library]).is_none());
    }
}
