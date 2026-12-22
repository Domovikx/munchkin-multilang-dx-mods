//! Thin Tauri layer over the pure `mlx-manager` core: commands, progress
//! events and shell-opening helpers. No business logic lives here.

pub mod deep_link;

use mlx_manager::cache::default_cache_root;
use mlx_manager::download::HttpDownloader;
use mlx_manager::error::{ErrorCode, ManagerError};
use mlx_manager::install::{
    install_with_options, uninstall_with_options, verify_mod as core_verify_mod, InstallOptions,
    InstallReport, UninstallReport, VerifyReport,
};
use mlx_manager::manager::{
    check_update as core_check_update, fetch_manifest, install_release, read_offline_manifest,
    ManifestFetch, ReleaseSource, UpdateCheck,
};
use mlx_manager::manifest::{load_manifest_file, Manifest};
use mlx_manager::progress::ProgressEvent;
use mlx_manager::steam::find_game_dir;
use mlx_manager::{detect_and_status, status_for_game, GameInfo, StatusInfo};
use std::path::PathBuf;
use std::sync::Mutex;
use tauri::{AppHandle, Emitter};

const STEAM_RUN_URL: &str = "steam://rungameid/1722860";
// The UI blocks overlapping operations, but the backend must also serialize
// mutating commands so rapid retries/deep links cannot race on the same files.
static MUTATING_OPERATION: Mutex<()> = Mutex::new(());

fn lock_mutating_operation() -> std::sync::MutexGuard<'static, ()> {
    MUTATING_OPERATION
        .lock()
        .unwrap_or_else(|poisoned| poisoned.into_inner())
}

fn emit_progress(app: &AppHandle, event: &ProgressEvent) -> String {
    let event_name = event_name_for_phase(&event.phase);
    let _ = app.emit(event_name, event);
    event_name.to_string()
}

/// Tauri event names for progress phases (`download-progress` / `install-progress`).
pub fn event_name_for_phase(phase: &str) -> &'static str {
    if phase == "download" {
        "download-progress"
    } else {
        "install-progress"
    }
}

fn require_game_dir() -> Result<PathBuf, ManagerError> {
    find_game_dir().ok_or_else(|| {
        ManagerError::new(
            ErrorCode::GameNotFound,
            "Munchkin Digital was not found; install it in Steam or set MUNCHKIN_DIR",
        )
    })
}

fn spawn_error(error: impl std::fmt::Display) -> ManagerError {
    ManagerError::new(ErrorCode::Io, format!("background task failed: {error}"))
}

// ---------------------------------------------------------------------------
// Commands
// ---------------------------------------------------------------------------

#[tauri::command]
fn detect_game() -> GameInfo {
    mlx_manager::detect_game()
}

#[tauri::command]
fn get_status(language: Option<String>) -> StatusInfo {
    let (_, status) = detect_and_status(language.as_deref());
    status
}

#[tauri::command]
fn system_locale() -> String {
    mlx_manager::locale::system_locale()
}

#[tauri::command]
async fn check_update(language: Option<String>) -> Result<UpdateCheck, ManagerError> {
    let _ = language;
    let game = require_game_dir()?;
    tauri::async_runtime::spawn_blocking(move || {
        let downloader = HttpDownloader::new()?;
        let source = ReleaseSource::from_env();
        let cache_root = default_cache_root();
        core_check_update(&downloader, &source, &cache_root, Some(&game))
    })
    .await
    .map_err(spawn_error)?
}

#[tauri::command]
async fn get_manifest_info() -> Result<ManifestFetch, ManagerError> {
    tauri::async_runtime::spawn_blocking(move || {
        let downloader = HttpDownloader::new()?;
        let source = ReleaseSource::from_env();
        let cache_root = default_cache_root();
        fetch_manifest(&downloader, &source, &cache_root)
    })
    .await
    .map_err(spawn_error)?
}

fn install_blocking(
    app: &AppHandle,
    language: &str,
    dry_run: bool,
    payload_dir: Option<PathBuf>,
    manifest_file: Option<PathBuf>,
    force: bool,
    require_installed: bool,
) -> Result<InstallReport, ManagerError> {
    let _operation_guard = lock_mutating_operation();
    let game = require_game_dir()?;
    if require_installed
        && !mlx_manager::install::plugin_dir(&game)
            .join(mlx_manager::install::PLUGIN_DLL)
            .is_file()
    {
        return Err(ManagerError::new(
            ErrorCode::NotInstalled,
            "the mod is not installed; use install first",
        ));
    }
    let mut progress = |event: ProgressEvent| {
        emit_progress(app, &event);
    };

    if let Some(payload) = payload_dir.filter(|path| !path.as_os_str().is_empty()) {
        let manifest = match manifest_file {
            Some(path) => Some(load_manifest_file(&path)?),
            None => read_offline_manifest(&payload),
        };
        if require_installed {
            if let (Ok(Some(installed)), Some(new_manifest)) = (
                mlx_manager::install::read_install_manifest(&game),
                manifest.as_ref(),
            ) {
                if installed.tag == new_manifest.tag && !force {
                    return Err(ManagerError::new(
                        ErrorCode::NoUpdate,
                        format!("already installed release {}", installed.tag),
                    ));
                }
            }
        }
        let options = InstallOptions {
            dry_run,
            manifest: manifest.clone(),
            force_incompatible: force,
            tag: manifest.as_ref().map(|m| m.tag.clone()),
        };
        return install_with_options(&game, &payload, language, &options, &mut progress);
    }

    let downloader = HttpDownloader::new()?;
    let source = ReleaseSource::from_env();
    let cache_root = default_cache_root();
    let fetched = fetch_manifest(&downloader, &source, &cache_root)?;
    if require_installed && !force {
        if let Ok(Some(installed)) = mlx_manager::install::read_install_manifest(&game) {
            if installed.tag == fetched.manifest.tag {
                return Err(ManagerError::new(
                    ErrorCode::NoUpdate,
                    format!("already installed release {}", installed.tag),
                ));
            }
        }
    }
    let options = InstallOptions {
        dry_run,
        manifest: None,
        force_incompatible: force,
        tag: None,
    };
    install_release(
        &downloader,
        &source,
        &cache_root,
        &game,
        &fetched.manifest,
        language,
        &options,
        &mut progress,
    )
}

#[tauri::command]
async fn install_mod(
    app: AppHandle,
    language: String,
    dry_run: Option<bool>,
    payload_dir: Option<String>,
    manifest_file: Option<String>,
    force: Option<bool>,
) -> Result<InstallReport, ManagerError> {
    let dry_run = dry_run.unwrap_or(false);
    let force = force.unwrap_or(false);
    tauri::async_runtime::spawn_blocking(move || {
        install_blocking(
            &app,
            &language,
            dry_run,
            payload_dir
                .filter(|v| !v.trim().is_empty())
                .map(PathBuf::from),
            manifest_file
                .filter(|v| !v.trim().is_empty())
                .map(PathBuf::from),
            force,
            false,
        )
    })
    .await
    .map_err(spawn_error)?
}

#[tauri::command]
async fn update_mod(
    app: AppHandle,
    language: String,
    dry_run: Option<bool>,
    payload_dir: Option<String>,
    manifest_file: Option<String>,
    force: Option<bool>,
) -> Result<InstallReport, ManagerError> {
    let dry_run = dry_run.unwrap_or(false);
    let force = force.unwrap_or(false);
    tauri::async_runtime::spawn_blocking(move || {
        install_blocking(
            &app,
            &language,
            dry_run,
            payload_dir
                .filter(|v| !v.trim().is_empty())
                .map(PathBuf::from),
            manifest_file
                .filter(|v| !v.trim().is_empty())
                .map(PathBuf::from),
            force,
            true,
        )
    })
    .await
    .map_err(spawn_error)?
}

#[tauri::command]
async fn verify_mod(
    app: AppHandle,
    language: Option<String>,
) -> Result<VerifyReport, ManagerError> {
    let _ = language;
    tauri::async_runtime::spawn_blocking(move || {
        let _operation_guard = lock_mutating_operation();
        let game = require_game_dir()?;
        let handle = app;
        let total = 1_u64;
        let _ = handle.emit(
            "install-progress",
            ProgressEvent::new("verify", 0, total).with_message("verifying files"),
        );
        let report = core_verify_mod(&game)?;
        let _ = handle.emit("install-progress", ProgressEvent::new("verify", 1, total));
        Ok(report)
    })
    .await
    .map_err(spawn_error)?
}

#[tauri::command]
async fn uninstall_mod(
    app: AppHandle,
    purge_bepinex: bool,
    dry_run: Option<bool>,
) -> Result<UninstallReport, ManagerError> {
    let dry_run = dry_run.unwrap_or(false);
    tauri::async_runtime::spawn_blocking(move || {
        let _operation_guard = lock_mutating_operation();
        let game = require_game_dir()?;
        let _ = app.emit(
            "install-progress",
            ProgressEvent::new("uninstall", 0, 1).with_message("removing mod files"),
        );
        let report = uninstall_with_options(&game, purge_bepinex, dry_run)?;
        let _ = app.emit("install-progress", ProgressEvent::new("uninstall", 1, 1));
        Ok(report)
    })
    .await
    .map_err(spawn_error)?
}

#[tauri::command]
fn launch_game() -> Result<(), ManagerError> {
    open::that(STEAM_RUN_URL).map_err(|error| {
        ManagerError::new(
            ErrorCode::Io,
            format!("cannot open {STEAM_RUN_URL}: {error}"),
        )
    })
}

fn validate_open_url(url: &str) -> Result<(), ManagerError> {
    let trimmed = url.trim();
    let lower = trimmed.to_ascii_lowercase();
    if (lower.starts_with("https://") || lower.starts_with("http://"))
        && !trimmed.contains(char::is_whitespace)
    {
        Ok(())
    } else {
        Err(ManagerError::new(
            ErrorCode::InvalidArgument,
            format!("only http(s) URLs may be opened: {trimmed}"),
        ))
    }
}

#[tauri::command]
fn open_url(url: String) -> Result<(), ManagerError> {
    validate_open_url(&url)?;
    open::that(url.trim())
        .map_err(|error| ManagerError::new(ErrorCode::Io, format!("cannot open URL: {error}")))
}

#[tauri::command]
fn open_folder(path: String) -> Result<(), ManagerError> {
    let candidate = PathBuf::from(path.trim());
    if candidate.as_os_str().is_empty() || !candidate.exists() {
        return Err(ManagerError::new(
            ErrorCode::InvalidArgument,
            format!("path does not exist: {}", candidate.display()),
        ));
    }
    let target = if candidate.is_file() {
        candidate
            .parent()
            .map(PathBuf::from)
            .unwrap_or(candidate.clone())
    } else {
        candidate
    };
    open::that(&target).map_err(|error| {
        ManagerError::new(
            ErrorCode::Io,
            format!("cannot open folder {}: {error}", target.display()),
        )
    })
}

#[tauri::command]
async fn select_folder() -> Option<String> {
    tauri::async_runtime::spawn_blocking(|| {
        rfd::FileDialog::new()
            .pick_folder()
            .map(|path| path.display().to_string())
    })
    .await
    .ok()
    .flatten()
}

#[tauri::command]
async fn read_manifest_file(path: String) -> Result<Manifest, ManagerError> {
    tauri::async_runtime::spawn_blocking(move || load_manifest_file(&PathBuf::from(path)))
        .await
        .map_err(spawn_error)?
}

#[tauri::command]
fn cached_status(language: Option<String>) -> StatusInfo {
    let game = find_game_dir();
    status_for_game(game.as_deref(), language.as_deref())
}

#[tauri::command]
fn take_deep_link(state: tauri::State<'_, deep_link::DeepLinkState>) -> Option<String> {
    state.take()
}

// ---------------------------------------------------------------------------
// CLI dispatch helper (used by main.rs)
// ---------------------------------------------------------------------------

/// If the process was started with CLI flags (e.g. `--selftest`), return the
/// flags to pass to `mlx_manager::cli::run`; otherwise `None` (launch the UI).
pub fn cli_args(args: &[String]) -> Option<Vec<String>> {
    let first = args.get(1)?;
    if first.starts_with("--") {
        Some(args[1..].to_vec())
    } else {
        None
    }
}

#[cfg_attr(mobile, tauri::mobile_entry_point)]
pub fn run() {
    let args: Vec<String> = std::env::args().collect();
    let startup_deep_link = deep_link::extract_deep_link_arg(&args);
    if let Some(url) = startup_deep_link.as_deref() {
        if deep_link::forward_to_running_instance(url) {
            std::process::exit(0);
        }
    }

    let pending = deep_link::DeepLinkState::new();
    if let Some(url) = startup_deep_link {
        pending.push(url);
    }
    // Bind before the Tauri setup runs so a second launch during startup
    // still gets forwarded instead of opening another window; the listener
    // thread starts in setup once the app handle is available.
    let listener = deep_link::bind_listener();
    let listener_state = pending.clone();

    tauri::Builder::default()
        .manage(pending)
        .setup(move |app| {
            deep_link::register_protocol();
            if let Some(listener) = listener {
                deep_link::spawn_listener(listener, app.handle().clone(), listener_state);
            }
            Ok(())
        })
        .invoke_handler(tauri::generate_handler![
            detect_game,
            get_status,
            system_locale,
            cached_status,
            check_update,
            get_manifest_info,
            install_mod,
            update_mod,
            verify_mod,
            uninstall_mod,
            launch_game,
            open_url,
            open_folder,
            select_folder,
            read_manifest_file,
            take_deep_link,
        ])
        .run(tauri::generate_context!())
        .expect("error while running Munchkin Multilang manager");
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn progress_event_names_split_download_and_install() {
        assert_eq!(event_name_for_phase("download"), "download-progress");
        assert_eq!(event_name_for_phase("extract"), "install-progress");
        assert_eq!(event_name_for_phase("install"), "install-progress");
        assert_eq!(event_name_for_phase("verify"), "install-progress");
        assert_eq!(event_name_for_phase("uninstall"), "install-progress");
    }

    #[test]
    fn cli_flags_are_detected_without_breaking_gui_launch() {
        let args = vec!["manager.exe".to_string(), "--selftest".to_string()];
        assert_eq!(cli_args(&args), Some(vec!["--selftest".to_string()]));
        let gui = vec!["manager.exe".to_string()];
        assert_eq!(cli_args(&gui), None);
        let plain = vec!["manager.exe".to_string(), "some-arg".to_string()];
        assert_eq!(cli_args(&plain), None);
    }

    #[test]
    fn open_url_accepts_only_http_and_https() {
        assert!(
            validate_open_url("https://github.com/Domovikx/munchkin-multilang-dx-mods").is_ok()
        );
        assert!(validate_open_url("http://127.0.0.1:1420").is_ok());
        assert_eq!(
            validate_open_url("file:///C:/Windows/System32/cmd.exe")
                .unwrap_err()
                .code,
            ErrorCode::InvalidArgument
        );
        assert_eq!(
            validate_open_url("javascript:alert(1)").unwrap_err().code,
            ErrorCode::InvalidArgument
        );
        assert!(validate_open_url("https://example.test/a b").is_err());
    }

    #[test]
    fn serialized_shapes_use_camel_case_for_the_ui() {
        let game = GameInfo {
            detected: true,
            path: "C:/Game".to_string(),
            build_id: Some("22202510".to_string()),
            version: None,
        };
        let value = serde_json::to_value(&game).unwrap();
        assert_eq!(value["detected"], true);
        assert_eq!(value["buildId"], "22202510");
        assert!(value.get("build_id").is_none());

        let status = StatusInfo {
            detected: true,
            game_path: "C:/Game".to_string(),
            game_build_id: Some("22202510".to_string()),
            installed: true,
            mod_version: Some("v2026.12.15-1430".to_string()),
            mod_tag: Some("v2026.12.15-1430".to_string()),
            language: Some("ru".to_string()),
            configured_language: Some("ru".to_string()),
            installed_languages: vec!["de".to_string(), "ru".to_string()],
            translated_lines: 2,
            total_lines: 3071,
            runtime_loaded: false,
            runtime_present: true,
            install_manifest_valid: true,
        };
        let value = serde_json::to_value(&status).unwrap();
        assert_eq!(value["installed"], true);
        assert_eq!(value["installedLanguages"][1], "ru");
        assert_eq!(value["runtimePresent"], true);
        assert_eq!(value["totalLines"], 3071);

        let event = ProgressEvent::new("download", 50, 100);
        let value = serde_json::to_value(&event).unwrap();
        assert_eq!(value["phase"], "download");
        assert_eq!(value["percent"], 50.0);

        let error = ManagerError::new(ErrorCode::FileLocked, "locked")
            .with_path("C:/Game/winhttp.dll")
            .detail("winhttp.dll");
        let value = serde_json::to_value(&error).unwrap();
        assert_eq!(value["code"], "file_locked");
        assert_eq!(value["path"], "C:/Game/winhttp.dll");
        assert_eq!(value["details"][0], "winhttp.dll");
    }

    #[test]
    fn manifest_serde_roundtrip_matches_schema_fields() {
        let json = serde_json::json!({
            "schemaVersion": 1,
            "tag": "v2026.12.15-1430",
            "gameBuildMin": "22202510",
            "gameBuildMax": "22202510",
            "mainArchive": {
                "url": "releases/download/v2026.12.15-1430/main.7z",
                "size": 10,
                "sha256": "a".repeat(64)
            },
            "manager": {
                "asset": "MunchkinMultilang-Manager-v2026.12.15-1430.exe",
                "version": "2026.12.15-t1430"
            },
            "languages": [{ "code": "ru", "lines": 3, "translated": 2 }],
            "notes": "demo"
        });
        let manifest: Manifest = serde_json::from_value(json).unwrap();
        assert_eq!(manifest.languages[0].code, "ru");
        assert_eq!(manifest.main_archive.size, 10);
        let back = serde_json::to_value(&manifest).unwrap();
        assert_eq!(back["gameBuildMin"], "22202510");
        assert_eq!(back["mainArchive"]["sha256"], "a".repeat(64));
    }
}
