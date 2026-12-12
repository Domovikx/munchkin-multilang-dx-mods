mod installer;
mod steam;

#[cfg(test)]
mod test_support;

use serde::Serialize;

use installer::{
    install_from_payload, status_for, uninstall_from, InstallReport, UninstallReport, TOTAL_LINES,
};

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
    /// The requested language when its file is installed, otherwise the first installed one.
    pub language: Option<String>,
    pub installed_languages: Vec<String>,
    pub translated_lines: u32,
    pub total_lines: u32,
    pub runtime_loaded: bool,
    pub game_build_id: Option<String>,
}

#[tauri::command]
fn detect_game() -> GameInfo {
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

#[tauri::command]
fn get_status(language: Option<String>) -> ModStatus {
    match steam::find_game_dir() {
        Some(path) => {
            let snapshot = status_for(&path, language.as_deref());
            ModStatus {
                installed: snapshot.installed,
                mod_version: snapshot.mod_version,
                language: snapshot.language,
                installed_languages: snapshot.installed_languages,
                translated_lines: snapshot.translated_lines,
                total_lines: snapshot.total_lines,
                runtime_loaded: snapshot.runtime_loaded,
                game_build_id: steam::read_build_id(&path),
            }
        }
        None => ModStatus {
            installed: false,
            mod_version: None,
            language,
            installed_languages: Vec::new(),
            translated_lines: 0,
            total_lines: TOTAL_LINES,
            runtime_loaded: false,
            game_build_id: None,
        },
    }
}

#[tauri::command]
fn install_mod(
    payload_dir: String,
    language: String,
    dry_run: Option<bool>,
) -> Result<InstallReport, String> {
    let game = steam::find_game_dir().ok_or_else(|| {
        "Игра не найдена. Задайте MUNCHKIN_DIR или установите Munchkin Digital в Steam.".to_string()
    })?;
    install_from_payload(
        &game,
        std::path::Path::new(&payload_dir),
        &language,
        dry_run.unwrap_or(false),
    )
}

#[tauri::command]
fn uninstall_mod(purge_bepinex: bool) -> Result<UninstallReport, String> {
    let game = steam::find_game_dir().ok_or_else(|| {
        "Игра не найдена. Задайте MUNCHKIN_DIR или установите Munchkin Digital в Steam.".to_string()
    })?;
    uninstall_from(&game, purge_bepinex)
}

pub fn run() {
    tauri::Builder::default()
        .invoke_handler(tauri::generate_handler![
            detect_game,
            get_status,
            install_mod,
            uninstall_mod
        ])
        .run(tauri::generate_context!())
        .expect("error while running Munchkin Multilang manager");
}
