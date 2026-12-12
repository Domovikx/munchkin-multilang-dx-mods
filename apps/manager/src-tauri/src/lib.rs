use serde::Serialize;
use std::path::{Path, PathBuf};

#[derive(Debug, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct GameInfo {
    pub path: String,
    pub build_id: Option<String>,
    pub version: Option<String>,
    pub detected: bool,
}

#[derive(Debug, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct ModStatus {
    pub installed: bool,
    pub mod_version: Option<String>,
    pub language: Option<String>,
    pub translated_lines: u32,
    pub total_lines: u32,
    pub runtime_loaded: bool,
    pub game_build_id: Option<String>,
}

fn candidate_paths() -> Vec<PathBuf> {
    let mut paths = Vec::new();
    if let Ok(value) = std::env::var("MUNCHKIN_DIR") {
        paths.push(PathBuf::from(value));
    }
    paths.push(PathBuf::from(
        r"C:\Program Files (x86)\Steam\steamapps\common\Munchkin Digital",
    ));
    paths.push(PathBuf::from(
        r"C:\Program Files\Steam\steamapps\common\Munchkin Digital",
    ));
    paths
}

fn looks_like_game_dir(path: &Path) -> bool {
    path.join("Munchkin.exe").is_file() && path.join("Munchkin_Data").is_dir()
}

fn find_game_dir() -> Option<PathBuf> {
    candidate_paths()
        .into_iter()
        .find(|path| looks_like_game_dir(path))
}

fn read_build_id(game: &Path) -> Option<String> {
    let steamapps = game.parent()?.parent()?;
    let manifest = steamapps.join("appmanifest_1722860.acf");
    let text = std::fs::read_to_string(manifest).ok()?;
    for line in text.lines() {
        let line = line.trim();
        if let Some(rest) = line.strip_prefix("\"buildid\"") {
            return Some(rest.trim().trim_matches('"').to_string());
        }
    }
    None
}

#[tauri::command]
fn detect_game() -> GameInfo {
    match find_game_dir() {
        Some(path) => GameInfo {
            path: path.display().to_string(),
            build_id: read_build_id(&path),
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

#[tauri::command]
fn get_status() -> ModStatus {
    let game = find_game_dir();
    let installed = game
        .as_ref()
        .map(|path| {
            path.join("BepInEx")
                .join("plugins")
                .join("MunchkinMultilang")
                .join("MunchkinMultilang.dll")
                .is_file()
        })
        .unwrap_or(false);

    ModStatus {
        installed,
        mod_version: None,
        language: None,
        translated_lines: 0,
        total_lines: 3071,
        runtime_loaded: false,
        game_build_id: game.as_ref().and_then(|path| read_build_id(path)),
    }
}

#[tauri::command]
fn install_mod(language: String) -> Result<String, String> {
    // Scaffold: the real installer is implemented after the SA/prototype phase.
    // It must never modify game files; it only adds BepInEx + our plugin + translation data.
    Ok(format!(
        "install_mod пока заглушка: выбран язык {language}. Установка будет реализована после СА/прототипа."
    ))
}

pub fn run() {
    tauri::Builder::default()
        .invoke_handler(tauri::generate_handler![
            detect_game,
            get_status,
            install_mod
        ])
        .run(tauri::generate_context!())
        .expect("error while running Munchkin Multilang manager");
}
