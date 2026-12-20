//! Installing / updating / verifying / removing our files inside a Munchkin Digital folder.
//!
//! Only a strict whitelist is ever written: `BepInEx/`, `dotnet/`, `winhttp.dll`
//! and `doorstop_config.ini`. Nothing in `Munchkin_Data/` is touched, and removal
//! only deletes our plugin folder unless the caller explicitly asks to purge
//! BepInEx and no other plugins/patchers exist.

use crate::error::{ErrorCode, ManagerError, Result};
use crate::manifest::{BuildStatus, Manifest};
use crate::progress::ProgressEvent;
use crate::sha256::{is_sha256_hex, sha256_bytes, sha256_file};
use crate::steam::{looks_like_game_dir, read_build_id};
use crate::util::{
    from_manifest_rel, is_safe_relative, is_symlink, remove_empty_dirs, to_posix, write_file_atomic,
};
use serde::{Deserialize, Serialize};
use std::collections::{BTreeSet, HashMap};
use std::fs;
use std::path::{Path, PathBuf};

pub const PLUGIN_DIR_NAME: &str = "MunchkinMultilang";
pub const PLUGIN_DLL: &str = "MunchkinMultilang.dll";
pub const TOTAL_LINES: u32 = 3071;
pub const INSTALL_MANIFEST_NAME: &str = "install-manifest.json";
pub const VERSION_FILE_NAME: &str = "version.txt";
pub const CONFIG_REL_PATH: &str = "BepInEx/config/com.domovikx.munchkinmultilang.cfg";

const ALLOWED_TOP_LEVEL: [&str; 4] = ["BepInEx", "dotnet", "winhttp.dll", "doorstop_config.ini"];

#[derive(Debug, Clone, Serialize, Deserialize, PartialEq, Eq)]
#[serde(rename_all = "camelCase")]
pub struct InstalledFile {
    pub path: String,
    pub size: u64,
    pub sha256: String,
}

#[derive(Debug, Clone, Serialize, Deserialize, PartialEq, Eq)]
#[serde(rename_all = "camelCase")]
pub struct InstallManifest {
    pub schema_version: u32,
    pub tag: String,
    pub language: String,
    pub installed_at: String,
    pub files: Vec<InstalledFile>,
}

#[derive(Debug, Clone, Serialize, Deserialize, Default)]
#[serde(rename_all = "camelCase")]
pub struct InstallReport {
    pub dry_run: bool,
    pub game_dir: String,
    pub language: String,
    pub tag: Option<String>,
    pub copied: Vec<String>,
    pub updated: Vec<String>,
    pub unchanged: Vec<String>,
    pub removed: Vec<String>,
    pub skipped: Vec<String>,
    pub warnings: Vec<String>,
    pub log: Vec<String>,
}

#[derive(Debug, Clone, Serialize, Deserialize, Default)]
#[serde(rename_all = "camelCase")]
pub struct UninstallReport {
    pub dry_run: bool,
    pub game_dir: String,
    pub removed: Vec<String>,
    pub kept: Vec<String>,
    pub log: Vec<String>,
}

#[derive(Debug, Clone, Serialize, Deserialize, Default)]
#[serde(rename_all = "camelCase")]
pub struct VerifyReport {
    pub ok: bool,
    pub installed: bool,
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub tag: Option<String>,
    pub checked: u32,
    pub missing: Vec<String>,
    pub modified: Vec<String>,
    pub unlisted: Vec<String>,
    pub log: Vec<String>,
}

#[derive(Debug, Default, Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct StatusSnapshot {
    pub installed: bool,
    pub mod_version: Option<String>,
    pub mod_tag: Option<String>,
    /// Effective language: config (in-game choice) if installed, otherwise the
    /// requested language if installed, otherwise the first installed one.
    pub language: Option<String>,
    /// `General.Language` read from the plugin config (`auto` -> None).
    pub configured_language: Option<String>,
    pub installed_languages: Vec<String>,
    pub translated_lines: u32,
    pub total_lines: u32,
    pub runtime_loaded: bool,
    pub runtime_present: bool,
    pub install_manifest_valid: bool,
}

#[derive(Debug, Clone, Default)]
pub struct InstallOptions {
    pub dry_run: bool,
    pub manifest: Option<Manifest>,
    pub force_incompatible: bool,
    pub tag: Option<String>,
}

struct PlannedFile {
    source: Option<PathBuf>,
    generated: Option<Vec<u8>>,
    rel_game: String,
    size: u64,
    sha256: String,
    is_plugin: bool,
}

struct PayloadPlan {
    /// Files copied relative to the game folder (`BepInEx/...`, `winhttp.dll`, ...).
    files: Vec<(PathBuf, PathBuf)>,
    /// Files copied relative to `BepInEx/plugins/MunchkinMultilang/`.
    plugin_files: Vec<(PathBuf, PathBuf)>,
    skipped: Vec<String>,
    warnings: Vec<String>,
}

/// `auto` installs every translation included in the payload and leaves the
/// startup language on auto (follows the game locale; switch live in game).
pub fn is_auto_language(language: &str) -> bool {
    language.trim().eq_ignore_ascii_case("auto")
}

pub fn validate_language(language: &str) -> Result<()> {
    let valid = !language.is_empty()
        && language.len() <= 16
        && language
            .chars()
            .all(|c| c.is_ascii_alphanumeric() || c == '-' || c == '_');
    if valid {
        Ok(())
    } else {
        Err(ManagerError::new(
            ErrorCode::InvalidLanguage,
            format!("invalid language code: {language}"),
        ))
    }
}

pub fn plugin_game_rel() -> PathBuf {
    PathBuf::from("BepInEx")
        .join("plugins")
        .join(PLUGIN_DIR_NAME)
}

pub fn plugin_dir(game_dir: &Path) -> PathBuf {
    game_dir.join(plugin_game_rel())
}

pub fn install_manifest_path(game_dir: &Path) -> PathBuf {
    plugin_dir(game_dir).join(INSTALL_MANIFEST_NAME)
}

pub fn read_install_manifest(game_dir: &Path) -> Result<Option<InstallManifest>> {
    let path = install_manifest_path(game_dir);
    if !path.is_file() {
        return Ok(None);
    }
    let text = fs::read_to_string(&path).map_err(|error| {
        ManagerError::new(
            ErrorCode::InstallManifestInvalid,
            format!("cannot read {}: {error}", path.display()),
        )
        .with_path(&path)
    })?;
    parse_install_manifest(&text).map(Some)
}

pub fn parse_install_manifest(text: &str) -> Result<InstallManifest> {
    let value: serde_json::Value = serde_json::from_str(text).map_err(|error| {
        ManagerError::new(
            ErrorCode::InstallManifestInvalid,
            format!("install manifest is not valid JSON: {error}"),
        )
    })?;
    let schema = value.get("schemaVersion").and_then(|v| v.as_u64());
    if schema != Some(1) {
        return Err(ManagerError::new(
            ErrorCode::InstallManifestInvalid,
            format!("unsupported install manifest schemaVersion: {schema:?}"),
        ));
    }
    let manifest: InstallManifest = serde_json::from_value(value).map_err(|error| {
        ManagerError::new(
            ErrorCode::InstallManifestInvalid,
            format!("invalid install manifest: {error}"),
        )
    })?;
    if manifest.tag.trim().is_empty() {
        return Err(ManagerError::new(
            ErrorCode::InstallManifestInvalid,
            "install manifest tag is empty",
        ));
    }
    validate_language(&manifest.language)
        .map_err(|error| ManagerError::new(ErrorCode::InstallManifestInvalid, error.message))?;
    let mut seen = BTreeSet::new();
    for file in &manifest.files {
        let rel = from_manifest_rel(&file.path).map_err(|_| {
            ManagerError::new(
                ErrorCode::InstallManifestInvalid,
                format!("unsafe path in install manifest: {}", file.path),
            )
        })?;
        if !is_allowed_game_rel(&rel) {
            return Err(ManagerError::new(
                ErrorCode::InstallManifestInvalid,
                format!("path outside whitelist in install manifest: {}", file.path),
            ));
        }
        if !is_sha256_hex(&file.sha256) {
            return Err(ManagerError::new(
                ErrorCode::InstallManifestInvalid,
                format!("invalid sha256 in install manifest: {}", file.path),
            ));
        }
        if !seen.insert(file.path.to_lowercase()) {
            return Err(ManagerError::new(
                ErrorCode::InstallManifestInvalid,
                format!("duplicate path in install manifest: {}", file.path),
            ));
        }
    }
    Ok(manifest)
}

/// Install (or update) the mod from a local payload folder (backwards-compatible
/// helper without manifest).
pub fn install_from_payload(
    game_dir: &Path,
    payload_dir: &Path,
    language: &str,
    dry_run: bool,
) -> Result<InstallReport> {
    install_with_options(
        game_dir,
        payload_dir,
        language,
        &InstallOptions {
            dry_run,
            ..InstallOptions::default()
        },
        &mut |_| {},
    )
}

/// Install/update from a payload folder with full manifest/diff/progress support.
pub fn install_with_options(
    game_dir: &Path,
    payload_dir: &Path,
    language: &str,
    options: &InstallOptions,
    progress: &mut dyn FnMut(ProgressEvent),
) -> Result<InstallReport> {
    if !looks_like_game_dir(game_dir) {
        return Err(ManagerError::new(
            ErrorCode::NotAGameDir,
            format!(
                "game folder does not look like Munchkin Digital (needs Munchkin.exe and Munchkin_Data): {}",
                game_dir.display()
            ),
        )
        .with_path(game_dir));
    }
    if !payload_dir.is_dir() {
        return Err(ManagerError::new(
            ErrorCode::PayloadInvalid,
            format!("payload folder not found: {}", payload_dir.display()),
        )
        .with_path(payload_dir));
    }
    validate_language(language)?;

    let mut warnings = Vec::new();
    if let Some(manifest) = options.manifest.as_ref() {
        if !is_auto_language(language) && !manifest.has_language(language) {
            return Err(ManagerError::new(
                ErrorCode::MissingLanguage,
                format!(
                    "language {language} is not listed in release {}",
                    manifest.tag
                ),
            )
            .detail(format!("languages/{language}.txt")));
        }
        let build_id = read_build_id(game_dir);
        match manifest.build_status(build_id.as_deref()) {
            BuildStatus::Incompatible if !options.force_incompatible => {
                return Err(ManagerError::new(
                    ErrorCode::IncompatibleBuild,
                    format!(
                        "game build {} is outside the supported range {}..={}",
                        build_id.as_deref().unwrap_or("?"),
                        manifest.game_build_min,
                        manifest.game_build_max
                    ),
                )
                .with_details([
                    format!("build={}", build_id.as_deref().unwrap_or("?")),
                    format!("min={}", manifest.game_build_min),
                    format!("max={}", manifest.game_build_max),
                ]));
            }
            BuildStatus::Incompatible => {
                warnings.push(format!(
                    "game build {} is outside the tested range {}..={} (forced)",
                    build_id.as_deref().unwrap_or("?"),
                    manifest.game_build_min,
                    manifest.game_build_max
                ));
            }
            BuildStatus::Unknown => {
                warnings.push("game build id is unknown; skipping compatibility check".to_string());
            }
            BuildStatus::Compatible => {}
        }
    }

    let plan = plan_payload(payload_dir, language, options.manifest.as_ref())?;
    warnings.extend(plan.warnings.iter().cloned());

    if !options.dry_run {
        cleanup_plugin_workdirs(game_dir);
    }
    let old_manifest = match read_install_manifest(game_dir) {
        Ok(manifest) => manifest,
        Err(error) => {
            warnings.push(format!(
                "existing install manifest is invalid and will be replaced: {}",
                error.message
            ));
            None
        }
    };
    let old_hashes: HashMap<String, InstalledFile> = old_manifest
        .as_ref()
        .map(|manifest| {
            manifest
                .files
                .iter()
                .map(|file| (file.path.clone(), file.clone()))
                .collect()
        })
        .unwrap_or_default();

    let tag = options
        .tag
        .clone()
        .or_else(|| options.manifest.as_ref().map(|m| m.tag.clone()))
        .unwrap_or_else(|| "local".to_string());
    let version_bytes = format!("{tag}\n").into_bytes();

    let plugin_prefix = "BepInEx/plugins/MunchkinMultilang/";
    let mut planned: Vec<PlannedFile> = Vec::new();
    let mut plugin_rel_set: BTreeSet<String> = BTreeSet::new();

    // Plugin files (path relative to plugin dir) — always staged atomically.
    let mut plugin_entries: Vec<(Option<PathBuf>, Option<Vec<u8>>, PathBuf)> = Vec::new();
    for (source, rel) in &plan.plugin_files {
        if to_posix(rel).eq_ignore_ascii_case(VERSION_FILE_NAME) {
            continue; // generated from the release tag below
        }
        plugin_entries.push((Some(source.clone()), None, rel.clone()));
    }
    // `version.txt` is generated from install-manifest tag / manifest tag.
    plugin_entries.push((None, Some(version_bytes), PathBuf::from(VERSION_FILE_NAME)));

    for (source, generated, rel_plugin) in plugin_entries {
        if !is_safe_relative(&rel_plugin) {
            return Err(ManagerError::new(
                ErrorCode::UnsafePath,
                format!("unsafe path in payload: {}", rel_plugin.display()),
            ));
        }
        let rel_posix = to_posix(&rel_plugin);
        let rel_game = format!("{plugin_prefix}{rel_posix}");
        let (size, sha256) = match (&source, &generated) {
            (Some(path), _) => {
                let size = fs::metadata(path)
                    .map_err(|error| ManagerError::io("stat", path, &error))?
                    .len();
                (size, sha256_file(path)?)
            }
            (_, Some(bytes)) => (bytes.len() as u64, sha256_bytes(bytes)),
            _ => unreachable!("planned file has either source or generated bytes"),
        };
        plugin_rel_set.insert(rel_game.to_lowercase());
        planned.push(PlannedFile {
            source,
            generated,
            rel_game,
            size,
            sha256,
            is_plugin: true,
        });
    }

    // Non-plugin files (BepInEx core, dotnet, loader files).
    for (source, rel_game_path) in &plan.files {
        if !is_safe_relative(rel_game_path) {
            return Err(ManagerError::new(
                ErrorCode::UnsafePath,
                format!("unsafe path in payload: {}", rel_game_path.display()),
            ));
        }
        if !is_allowed_game_rel(rel_game_path) {
            return Err(ManagerError::new(
                ErrorCode::NotWhitelisted,
                format!(
                    "refusing path outside whitelist (BepInEx, dotnet, winhttp.dll, doorstop_config.ini): {}",
                    rel_game_path.display()
                ),
            ));
        }
        let rel_posix = to_posix(rel_game_path);
        if rel_posix.eq_ignore_ascii_case("BepInEx/plugins/MunchkinMultilang/")
            || rel_posix
                .to_lowercase()
                .starts_with(plugin_prefix.to_lowercase().as_str())
        {
            continue;
        }
        let size = fs::metadata(source)
            .map_err(|error| ManagerError::io("stat", source, &error))?
            .len();
        let sha256 = sha256_file(source)?;
        planned.push(PlannedFile {
            source: Some(source.clone()),
            generated: None,
            rel_game: rel_posix,
            size,
            sha256,
            is_plugin: false,
        });
    }
    planned.sort_by(|a, b| a.rel_game.cmp(&b.rel_game));

    // Classify each planned file against what is already on disk / in old manifest.
    let mut report = InstallReport {
        dry_run: options.dry_run,
        game_dir: game_dir.display().to_string(),
        language: language.to_string(),
        tag: Some(tag.clone()),
        copied: Vec::new(),
        updated: Vec::new(),
        unchanged: Vec::new(),
        removed: Vec::new(),
        skipped: plan.skipped.clone(),
        warnings: warnings.clone(),
        log: Vec::new(),
    };

    let dest_path = |rel_game: &str| -> Result<PathBuf> {
        let rel = from_manifest_rel(rel_game)?;
        if !is_allowed_game_rel(&rel) {
            return Err(ManagerError::new(
                ErrorCode::NotWhitelisted,
                format!("path outside whitelist: {rel_game}"),
            ));
        }
        Ok(game_dir.join(rel))
    };

    let mut unchanged_indexes = Vec::new();
    let mut write_indexes = Vec::new();
    for (index, file) in planned.iter().enumerate() {
        let dest = dest_path(&file.rel_game)?;
        let matches_dest = fs::metadata(&dest)
            .ok()
            .filter(|meta| meta.is_file() && meta.len() == file.size)
            .is_some()
            && sha256_file(&dest).ok().as_deref() == Some(file.sha256.as_str());
        let in_old = old_hashes.contains_key(&file.rel_game);
        if matches_dest {
            unchanged_indexes.push((index, in_old));
        } else {
            write_indexes.push((index, in_old));
        }
    }

    // Compute stale files (old manifest paths not present in the new plan).
    let planned_set: BTreeSet<String> = planned
        .iter()
        .map(|file| file.rel_game.to_lowercase())
        .collect();
    let mut stale: Vec<String> = old_manifest
        .as_ref()
        .map(|manifest| {
            manifest
                .files
                .iter()
                .filter(|file| !planned_set.contains(&file.path.to_lowercase()))
                .map(|file| file.path.clone())
                .collect()
        })
        .unwrap_or_default();
    stale.sort();

    if options.dry_run {
        for (index, in_old) in &write_indexes {
            let file = &planned[*index];
            let verb = if *in_old { "update" } else { "copy" };
            report.log.push(format!(
                "[dry-run] {verb} {} ({} bytes)",
                file.rel_game, file.size
            ));
        }
        for (index, _) in &unchanged_indexes {
            report
                .log
                .push(format!("[dry-run] unchanged {}", planned[*index].rel_game));
        }
        for rel in &stale {
            report.log.push(format!("[dry-run] remove {rel}"));
        }
        report
            .log
            .push("[dry-run] filesystem not modified".to_string());
        return Ok(report);
    }

    // Count write operations for progress: non-plugin writes happen directly,
    // plugin file writes happen in staging, then manifest swap.
    let total_writes = write_indexes.len() as u64;
    let mut done_writes: u64 = 0;
    progress(ProgressEvent::new("install", 0, total_writes));

    // 1. Non-plugin files: copy changed/new atomically; report unchanged ones.
    for (index, _) in &unchanged_indexes {
        let file = &planned[*index];
        if !file.is_plugin {
            report.unchanged.push(file.rel_game.clone());
            report.log.push(format!("unchanged {}", file.rel_game));
        }
    }
    for (index, in_old) in &write_indexes {
        let file = &planned[*index];
        if file.is_plugin {
            continue;
        }
        let dest = dest_path(&file.rel_game)?;
        let source = file
            .source
            .as_ref()
            .ok_or_else(|| ManagerError::new(ErrorCode::Io, "non-plugin file without source"))?;
        copy_file_atomic(source, &dest)?;
        report.log.push(format!("copied {}", file.rel_game));
        if *in_old {
            report.updated.push(file.rel_game.clone());
        } else {
            report.copied.push(file.rel_game.clone());
        }
        done_writes += 1;
        progress(
            ProgressEvent::new("install", done_writes, total_writes)
                .with_path(file.rel_game.clone()),
        );
    }

    // 2. Plugin folder: staging -> atomic swap. Staging and rollback backups
    // live in BepInEx/, NEVER in BepInEx/plugins/: BepInEx scans plugin folders
    // recursively and would load a leftover backup DLL (without languages,
    // flags and fonts) when the old DLL was locked by a running game.
    let bepinex_dir = game_dir.join("BepInEx");
    let plugins_dir = bepinex_dir.join("plugins");
    fs::create_dir_all(&plugins_dir)
        .map_err(|error| ManagerError::io("create", &plugins_dir, &error))?;
    let staging = bepinex_dir.join(format!(".{PLUGIN_DIR_NAME}.staging-{}", std::process::id()));
    if staging.exists() {
        fs::remove_dir_all(&staging)
            .map_err(|error| ManagerError::io("clean", &staging, &error))?;
    }
    fs::create_dir_all(&staging).map_err(|error| ManagerError::io("create", &staging, &error))?;
    let old_plugin_dir = plugins_dir.join(PLUGIN_DIR_NAME);

    let staging_result = (|| -> Result<()> {
        // Unchanged plugin files (link/copy from existing install).
        for (index, in_old) in &unchanged_indexes {
            let file = &planned[*index];
            if !file.is_plugin {
                continue;
            }
            let rel_plugin = file
                .rel_game
                .strip_prefix(plugin_prefix)
                .unwrap_or(&file.rel_game);
            let rel_plugin_path = from_manifest_rel(rel_plugin)?;
            let staging_dest = staging.join(&rel_plugin_path);
            let existing = old_plugin_dir.join(&rel_plugin_path);
            if let Some(parent) = staging_dest.parent() {
                fs::create_dir_all(parent)
                    .map_err(|error| ManagerError::io("create", parent, &error))?;
            }
            if existing.is_file() && fs::hard_link(&existing, &staging_dest).is_err() {
                fs::copy(&existing, &staging_dest)
                    .map_err(|error| ManagerError::io("copy", &existing, &error))?;
            } else if !existing.is_file() {
                // Destination matched but the existing installed file vanished;
                // restore it from the payload/generated bytes.
                write_planned_to(file, &staging_dest)?;
            }
            let _ = in_old;
            report.unchanged.push(file.rel_game.clone());
            report.log.push(format!("unchanged {}", file.rel_game));
        }
        // Changed/new plugin files (copied into staging).
        for (index, in_old) in &write_indexes {
            let file = &planned[*index];
            if !file.is_plugin {
                continue;
            }
            let rel_plugin = file
                .rel_game
                .strip_prefix(plugin_prefix)
                .unwrap_or(&file.rel_game);
            let rel_plugin_path = from_manifest_rel(rel_plugin)?;
            let staging_dest = staging.join(&rel_plugin_path);
            write_planned_to(file, &staging_dest)?;
            report.log.push(format!("copied {}", file.rel_game));
            if *in_old {
                report.updated.push(file.rel_game.clone());
            } else {
                report.copied.push(file.rel_game.clone());
            }
            done_writes += 1;
            progress(
                ProgressEvent::new("install", done_writes, total_writes)
                    .with_path(file.rel_game.clone()),
            );
        }
        Ok(())
    })();
    if let Err(error) = staging_result {
        let _ = fs::remove_dir_all(&staging);
        return Err(error);
    }

    // 3. Build install-manifest v1 and write it inside staging before the swap.
    let installed_at = chrono::Utc::now().to_rfc3339();
    let new_manifest = InstallManifest {
        schema_version: 1,
        tag: tag.clone(),
        language: language.to_string(),
        installed_at,
        files: planned
            .iter()
            .map(|file| InstalledFile {
                path: file.rel_game.clone(),
                size: file.size,
                sha256: file.sha256.clone(),
            })
            .collect(),
    };
    let manifest_json = serde_json::to_string_pretty(&new_manifest)
        .map_err(|error| ManagerError::new(ErrorCode::Io, error.to_string()))?;
    let manifest_bytes = format!("{manifest_json}\n");
    write_file_atomic(
        &staging.join(INSTALL_MANIFEST_NAME),
        manifest_bytes.as_bytes(),
    )?;

    if let Err(error) = replace_dir_atomic(&staging, &old_plugin_dir) {
        let _ = fs::remove_dir_all(&staging);
        return Err(error);
    }
    report.log.push(format!(
        "plugin installed: {} files",
        planned.iter().filter(|file| file.is_plugin).count()
    ));

    // 4. Remove stale files from the previous install manifest.
    for rel in &stale {
        let Ok(rel_path) = from_manifest_rel(rel) else {
            continue;
        };
        if !is_allowed_game_rel(&rel_path) {
            continue;
        }
        if rel
            .to_lowercase()
            .starts_with(plugin_prefix.to_lowercase().as_str())
        {
            // Plugin folder was replaced atomically above.
            report.removed.push(rel.clone());
            report.log.push(format!("removed {rel}"));
            continue;
        }
        let dest = game_dir.join(&rel_path);
        if dest.is_file() {
            fs::remove_file(&dest).map_err(|error| ManagerError::io("remove", &dest, &error))?;
            if let Some(parent) = dest.parent() {
                remove_empty_dirs(parent, game_dir);
            }
            report.log.push(format!("removed {rel}"));
        }
        report.removed.push(rel.clone());
    }

    // 5. Write the chosen startup language into the plugin config.
    write_configured_language(game_dir, language)?;
    report
        .log
        .push(format!("config language set to {language}"));
    report.log.push("installation complete".to_string());
    progress(ProgressEvent::new("install", total_writes, total_writes));
    Ok(report)
}

fn write_planned_to(file: &PlannedFile, dest: &Path) -> Result<()> {
    if let Some(parent) = dest.parent() {
        fs::create_dir_all(parent).map_err(|error| ManagerError::io("create", parent, &error))?;
    }
    if let Some(bytes) = &file.generated {
        write_file_atomic(dest, bytes)
    } else if let Some(source) = &file.source {
        copy_file_atomic(source, dest)
    } else {
        Err(ManagerError::new(
            ErrorCode::Io,
            format!("planned file {} has no content", file.rel_game),
        ))
    }
}

/// Verify installed files against `install-manifest.json`, reporting missing,
/// modified and unlisted files inside our plugin folder.
pub fn verify_mod(game_dir: &Path) -> Result<VerifyReport> {
    if !looks_like_game_dir(game_dir) {
        return Err(ManagerError::new(
            ErrorCode::NotAGameDir,
            format!(
                "game folder does not look like Munchkin Digital: {}",
                game_dir.display()
            ),
        )
        .with_path(game_dir));
    }
    let Some(manifest) = read_install_manifest(game_dir)? else {
        return Err(ManagerError::new(
            ErrorCode::NotInstalled,
            "mod is not installed (install-manifest.json not found)",
        ));
    };
    let mut report = VerifyReport {
        ok: true,
        installed: true,
        tag: Some(manifest.tag.clone()),
        checked: manifest.files.len() as u32,
        ..VerifyReport::default()
    };
    let mut listed: BTreeSet<String> = BTreeSet::new();
    for file in &manifest.files {
        listed.insert(file.path.to_lowercase());
        let rel = from_manifest_rel(&file.path).map_err(|_| {
            ManagerError::new(
                ErrorCode::InstallManifestInvalid,
                format!("unsafe path in install manifest: {}", file.path),
            )
        })?;
        if !is_allowed_game_rel(&rel) {
            return Err(ManagerError::new(
                ErrorCode::InstallManifestInvalid,
                format!("path outside whitelist in install manifest: {}", file.path),
            ));
        }
        let dest = game_dir.join(&rel);
        let metadata = fs::metadata(&dest);
        match metadata {
            Err(_) => report.missing.push(file.path.clone()),
            Ok(meta) => {
                let differs = !meta.is_file()
                    || meta.len() != file.size
                    || sha256_file(&dest).ok().as_deref() != Some(file.sha256.as_str());
                if differs {
                    report.modified.push(file.path.clone());
                }
            }
        }
    }

    // Unlisted files in our plugin folder (ignoring install-manifest.json).
    let plugin = plugin_dir(game_dir);
    if plugin.is_dir() {
        let mut stack = vec![plugin.clone()];
        while let Some(dir) = stack.pop() {
            let entries =
                fs::read_dir(&dir).map_err(|error| ManagerError::io("read", &dir, &error))?;
            for entry in entries.flatten() {
                let path = entry.path();
                let meta = fs::symlink_metadata(&path)
                    .map_err(|error| ManagerError::io("stat", &path, &error))?;
                if meta.is_dir() {
                    stack.push(path);
                    continue;
                }
                let rel = path
                    .strip_prefix(game_dir)
                    .map_err(|_| ManagerError::new(ErrorCode::Io, "path outside game dir"))?;
                if rel.file_name().and_then(|name| name.to_str()) == Some(INSTALL_MANIFEST_NAME)
                    && rel.parent() == Some(plugin_game_rel().as_path())
                {
                    continue;
                }
                let posix = to_posix(rel);
                if !listed.contains(&posix.to_lowercase()) {
                    report.unlisted.push(posix);
                }
            }
        }
    }
    report.unlisted.sort();
    report.missing.sort();
    report.modified.sort();
    report.ok = report.missing.is_empty() && report.modified.is_empty();
    report
        .log
        .push(format!("verified {} files", report.checked));
    if !report.missing.is_empty() {
        report
            .log
            .push(format!("missing: {}", report.missing.join(", ")));
    }
    if !report.modified.is_empty() {
        report
            .log
            .push(format!("modified: {}", report.modified.join(", ")));
    }
    if !report.unlisted.is_empty() {
        report
            .log
            .push(format!("unlisted: {}", report.unlisted.join(", ")));
    }
    Ok(report)
}

/// Remove our plugin folder; optionally purge BepInEx/loader when no other
/// plugins or patchers are present.
pub fn uninstall_from(game_dir: &Path, purge_bepinex: bool) -> Result<UninstallReport> {
    uninstall_with_options(game_dir, purge_bepinex, false)
}

pub fn uninstall_with_options(
    game_dir: &Path,
    purge_bepinex: bool,
    dry_run: bool,
) -> Result<UninstallReport> {
    if !looks_like_game_dir(game_dir) {
        return Err(ManagerError::new(
            ErrorCode::NotAGameDir,
            format!(
                "game folder does not look like Munchkin Digital: {}",
                game_dir.display()
            ),
        )
        .with_path(game_dir));
    }

    let bepinex = game_dir.join("BepInEx");
    let plugins = bepinex.join("plugins");
    let plugin = plugins.join(PLUGIN_DIR_NAME);
    if !dry_run {
        cleanup_plugin_workdirs(game_dir);
    }
    let mut report = UninstallReport {
        dry_run,
        game_dir: game_dir.display().to_string(),
        removed: Vec::new(),
        kept: Vec::new(),
        log: Vec::new(),
    };

    let old_manifest = read_install_manifest(game_dir).ok().flatten();

    if purge_bepinex {
        let others = foreign_entries(&bepinex)?;
        if !others.is_empty() {
            return Err(ManagerError::new(
                ErrorCode::PurgeRefused,
                format!(
                    "BepInEx contains foreign plugins/patchers ({}); purge cancelled",
                    others.join(", ")
                ),
            )
            .with_details(others));
        }
    }

    if dry_run {
        if plugin.exists() {
            report.removed.push(plugin_game_rel().to_posix_string());
            report
                .log
                .push("[dry-run] remove plugin folder".to_string());
        }
        if purge_bepinex {
            for name in ["BepInEx", "dotnet", "winhttp.dll", "doorstop_config.ini"] {
                if game_dir.join(name).exists() {
                    report.removed.push(name.to_string());
                    report.log.push(format!("[dry-run] remove {name}"));
                }
            }
        } else {
            for name in ["BepInEx", "dotnet", "winhttp.dll", "doorstop_config.ini"] {
                if game_dir.join(name).exists() {
                    report.kept.push(name.to_string());
                }
            }
        }
        report
            .log
            .push("[dry-run] filesystem not modified".to_string());
        return Ok(report);
    }

    // List managed files (for logs) before deleting the folder.
    if let Some(manifest) = &old_manifest {
        for file in &manifest.files {
            if file
                .path
                .to_lowercase()
                .starts_with("bepinex/plugins/munchkinmultilang/")
            {
                report.log.push(format!("removed {}", file.path));
            }
        }
    }
    if remove_dir_if_exists(&plugin)? {
        report
            .removed
            .push("BepInEx/plugins/MunchkinMultilang".to_string());
        report.log.push("removed mod folder".to_string());
    } else {
        report.log.push("mod folder not found".to_string());
    }
    // Prune now-empty parents inside BepInEx/plugins (our own empty dirs only).
    if plugins.is_dir() {
        let _ = fs::remove_dir(&plugins);
    }

    if purge_bepinex {
        if remove_dir_if_exists(&bepinex)? {
            report.removed.push("BepInEx".to_string());
            report.log.push("removed BepInEx folder".to_string());
        }
        if remove_dir_if_exists(&game_dir.join("dotnet"))? {
            report.removed.push("dotnet".to_string());
            report
                .log
                .push("removed dotnet folder (BepInEx runtime)".to_string());
        }
        for name in ["winhttp.dll", "doorstop_config.ini"] {
            if remove_file_if_exists(&game_dir.join(name))? {
                report.removed.push(name.to_string());
                report.log.push(format!("removed {name}"));
            }
        }
    } else {
        for name in ["BepInEx", "dotnet", "winhttp.dll", "doorstop_config.ini"] {
            if game_dir.join(name).exists() {
                report.kept.push(name.to_string());
            }
        }
        report
            .log
            .push("BepInEx and loader files kept (may be used by other mods)".to_string());
    }
    report.log.push("uninstall complete".to_string());
    Ok(report)
}

trait PathDisplayExt {
    fn to_posix_string(&self) -> String;
}

impl PathDisplayExt for Path {
    fn to_posix_string(&self) -> String {
        to_posix(self)
    }
}

/// Current state of our plugin inside an already detected game folder.
pub fn status_for(game_dir: &Path, requested_language: Option<&str>) -> StatusSnapshot {
    let plugin = plugin_dir(game_dir);
    let installed = plugin.join(PLUGIN_DLL).is_file();
    let configured_language = read_configured_language(game_dir);
    let mut snapshot = StatusSnapshot {
        installed,
        total_lines: TOTAL_LINES,
        configured_language: configured_language.clone(),
        runtime_present: runtime_present(game_dir),
        ..StatusSnapshot::default()
    };

    if installed {
        snapshot.mod_version = read_version(&plugin);
        match read_install_manifest(game_dir) {
            Ok(Some(manifest)) => {
                snapshot.mod_tag = Some(manifest.tag.clone());
                if snapshot.mod_version.is_none() {
                    snapshot.mod_version = Some(manifest.tag);
                }
                snapshot.install_manifest_valid = true;
            }
            _ => snapshot.install_manifest_valid = false,
        }
        let languages_dir = plugin.join("languages");
        snapshot.installed_languages = read_language_codes(&languages_dir);
        let is_installed =
            |code: &str| snapshot.installed_languages.iter().any(|item| item == code);
        let auto_requested = configured_language.is_none()
            && requested_language.is_some_and(|code| code.eq_ignore_ascii_case("auto"));
        snapshot.language = if auto_requested {
            Some("auto".to_string())
        } else {
            configured_language
                .as_deref()
                .filter(|code| is_installed(code))
                .map(str::to_string)
                .or_else(|| {
                    requested_language
                        .filter(|code| is_installed(code))
                        .map(str::to_string)
                })
                .or_else(|| snapshot.installed_languages.first().cloned())
        };
        if let Some(code) = snapshot.language.clone() {
            snapshot.translated_lines = read_language_lines(&languages_dir, &code);
        }
        snapshot.runtime_loaded = runtime_mentions_plugin(game_dir);
    }
    snapshot
}

fn runtime_present(game_dir: &Path) -> bool {
    game_dir.join("BepInEx").join("core").is_dir()
        && game_dir.join("dotnet").is_dir()
        && game_dir.join("winhttp.dll").is_file()
        && game_dir.join("doorstop_config.ini").is_file()
}

fn plan_payload(
    payload_dir: &Path,
    language: &str,
    manifest: Option<&Manifest>,
) -> Result<PayloadPlan> {
    let bepinex = payload_dir.join("BepInEx");
    if !bepinex.is_dir() {
        return Err(ManagerError::new(
            ErrorCode::PayloadInvalid,
            format!("payload has no BepInEx folder: {}", payload_dir.display()),
        )
        .with_path(payload_dir));
    }

    let mut plan = PayloadPlan {
        files: Vec::new(),
        plugin_files: Vec::new(),
        skipped: Vec::new(),
        warnings: Vec::new(),
    };

    collect_bepinex(&bepinex, &mut plan)?;

    for name in ["winhttp.dll", "doorstop_config.ini", "dotnet"] {
        let source = payload_dir.join(name);
        if !source.exists() {
            plan.warnings
                .push(format!("payload has no {name} — BepInEx may not load"));
            continue;
        }
        collect_path(&source, Path::new(name), &mut plan.files, &mut plan.skipped)?;
    }

    // Legacy payload layout: languages/<code>.txt at payload root.
    let languages_dir = payload_dir.join("languages");
    if languages_dir.is_dir() {
        let language_name = format!("{language}.txt");
        let include_all = is_auto_language(language);
        for entry in read_entries(&languages_dir)? {
            let name = entry.file_name().to_string_lossy().to_string();
            if include_all || name == language_name {
                let rel = PathBuf::from("languages").join(&name);
                let already = plan
                    .plugin_files
                    .iter()
                    .any(|(_, entry_rel)| entry_rel.eq(&rel));
                if !already {
                    plan.plugin_files.push((entry.path(), rel));
                }
            } else {
                plan.skipped
                    .push(format!("languages/{name} — another language, skipped"));
            }
        }
    }

    // Filter plugin language tables to those listed in the manifest.
    if let Some(manifest) = manifest {
        let mut kept = Vec::new();
        for (source, rel) in plan.plugin_files {
            let posix = to_posix(&rel);
            let lower = posix.to_lowercase();
            if let Some(rest) = lower.strip_prefix("languages/") {
                if let Some(code) = rest.strip_suffix(".txt") {
                    // Compare against manifest codes exactly (case-insensitive on Windows files).
                    if !manifest
                        .languages
                        .iter()
                        .any(|entry| entry.code.eq_ignore_ascii_case(code))
                    {
                        plan.skipped.push(format!(
                            "{posix} — language not included in release {}, skipped",
                            manifest.tag
                        ));
                        continue;
                    }
                }
            }
            kept.push((source, rel));
        }
        plan.plugin_files = kept;
    }

    let has_dll = plan.plugin_files.iter().any(|(_, rel)| {
        rel.as_path()
            .to_string_lossy()
            .eq_ignore_ascii_case(PLUGIN_DLL)
    });
    if !has_dll {
        return Err(ManagerError::new(
            ErrorCode::MissingPluginDll,
            format!("payload must contain BepInEx/plugins/{PLUGIN_DIR_NAME}/{PLUGIN_DLL}"),
        )
        .detail(format!("BepInEx/plugins/{PLUGIN_DIR_NAME}/{PLUGIN_DLL}")));
    }

    if is_auto_language(language) {
        let has_any_language = plan.plugin_files.iter().any(|(_, rel)| {
            let posix = to_posix(rel).to_lowercase();
            posix.starts_with("languages/") && posix.ends_with(".txt")
        });
        if !has_any_language {
            return Err(ManagerError::new(
                ErrorCode::MissingLanguage,
                "payload has no language files under languages/",
            )
            .detail("languages/*.txt"));
        }
    } else {
        let language_rel = PathBuf::from("languages").join(format!("{language}.txt"));
        let has_language = plan
            .plugin_files
            .iter()
            .any(|(_, rel)| rel.eq(&language_rel));
        if !has_language {
            return Err(ManagerError::new(
                ErrorCode::MissingLanguage,
                format!("payload has no language file languages/{language}.txt"),
            )
            .detail(format!("languages/{language}.txt")));
        }
    }

    if !bepinex.join("core").is_dir() {
        plan.warnings.push(
            "payload has no BepInEx/core — only the plugin will be installed (BepInEx must already be present)"
                .to_string(),
        );
    }

    for entry in read_entries(payload_dir)? {
        let name = entry.file_name().to_string_lossy().to_string();
        if matches!(
            name.as_str(),
            "BepInEx" | "dotnet" | "winhttp.dll" | "doorstop_config.ini" | "languages"
        ) {
            continue;
        }
        plan.skipped
            .push(format!("{name} — outside whitelist, skipped"));
    }

    plan.files.sort_by(|a, b| a.1.cmp(&b.1));
    plan.plugin_files.sort_by(|a, b| a.1.cmp(&b.1));
    Ok(plan)
}

fn collect_bepinex(bepinex: &Path, plan: &mut PayloadPlan) -> Result<()> {
    let plugins_dir = bepinex.join("plugins");
    for entry in read_entries(bepinex)? {
        let name = entry.file_name();
        if name == "plugins" && entry.path().is_dir() {
            for plugin_entry in read_entries(&plugins_dir)? {
                if plugin_entry.file_name() == PLUGIN_DIR_NAME {
                    collect_path(
                        &plugin_entry.path(),
                        Path::new(""),
                        &mut plan.plugin_files,
                        &mut plan.skipped,
                    )?;
                } else {
                    let rel = PathBuf::from("BepInEx")
                        .join("plugins")
                        .join(plugin_entry.file_name());
                    plan.skipped.push(format!(
                        "{} — foreign plugin from payload, skipped",
                        rel.display()
                    ));
                }
            }
        } else {
            let rel = PathBuf::from("BepInEx").join(name);
            collect_path(&entry.path(), &rel, &mut plan.files, &mut plan.skipped)?;
        }
    }
    Ok(())
}

fn collect_path(
    source: &Path,
    rel: &Path,
    files: &mut Vec<(PathBuf, PathBuf)>,
    skipped: &mut Vec<String>,
) -> Result<()> {
    if is_symlink(source) {
        skipped.push(format!("{} — symlink, skipped", rel.display()));
        return Ok(());
    }
    let metadata =
        fs::symlink_metadata(source).map_err(|error| ManagerError::io("stat", source, &error))?;
    if metadata.is_dir() {
        for entry in read_entries(source)? {
            let child_rel = rel.join(entry.file_name());
            collect_path(&entry.path(), &child_rel, files, skipped)?;
        }
    } else if metadata.is_file() {
        files.push((source.to_path_buf(), rel.to_path_buf()));
    } else {
        skipped.push(format!("{} — not a file or folder", rel.display()));
    }
    Ok(())
}

fn read_entries(path: &Path) -> Result<Vec<fs::DirEntry>> {
    let mut entries = Vec::new();
    for entry in fs::read_dir(path).map_err(|error| ManagerError::io("read", path, &error))? {
        entries.push(entry.map_err(|error| ManagerError::io("read", path, &error))?);
    }
    Ok(entries)
}

fn is_allowed_game_rel(rel: &Path) -> bool {
    match rel.components().next() {
        Some(std::path::Component::Normal(name)) => {
            ALLOWED_TOP_LEVEL.iter().any(|allowed| name == *allowed)
        }
        _ => false,
    }
}

/// Copy one file through a temporary neighbour and a rename, so a failure never
/// leaves a half-written destination file.
fn copy_file_atomic(source: &Path, dest: &Path) -> Result<()> {
    let metadata =
        fs::symlink_metadata(source).map_err(|error| ManagerError::io("stat", source, &error))?;
    if metadata.file_type().is_symlink() {
        return Err(ManagerError::new(
            ErrorCode::UnsafePath,
            format!("source is a symlink: {}", source.display()),
        ));
    }
    if !metadata.is_file() {
        return Err(ManagerError::new(
            ErrorCode::Io,
            format!("source is not a file: {}", source.display()),
        ));
    }
    if let Some(parent) = dest.parent() {
        fs::create_dir_all(parent).map_err(|error| ManagerError::io("create", parent, &error))?;
    }
    let file_name = dest
        .file_name()
        .ok_or_else(|| ManagerError::new(ErrorCode::Io, "missing destination file name"))?
        .to_string_lossy()
        .to_string();
    let tmp = dest.with_file_name(format!(".{file_name}.mmtmp"));
    let backup = dest.with_file_name(format!(".{file_name}.mmbak"));
    let _ = fs::remove_file(&tmp);
    let _ = fs::remove_file(&backup);

    fs::copy(source, &tmp).map_err(|error| ManagerError::io("copy", dest, &error))?;
    let had_dest = dest.exists();
    if had_dest {
        fs::rename(dest, &backup).map_err(|error| ManagerError::io("replace", dest, &error))?;
    }
    match fs::rename(&tmp, dest) {
        Ok(()) => {
            if had_dest {
                let _ = fs::remove_file(&backup);
            }
            Ok(())
        }
        Err(error) => {
            if had_dest {
                let _ = fs::rename(&backup, dest);
            }
            let _ = fs::remove_file(&tmp);
            Err(ManagerError::io("replace", dest, &error))
        }
    }
}

fn replace_dir_atomic(staging: &Path, dest: &Path) -> Result<()> {
    let parent = dest
        .parent()
        .ok_or_else(|| ManagerError::new(ErrorCode::Io, "destination has no parent"))?;
    let name = dest
        .file_name()
        .ok_or_else(|| ManagerError::new(ErrorCode::Io, "destination has no name"))?
        .to_string_lossy()
        .to_string();
    // Keep the rollback copy outside plugins/ (next to staging in BepInEx/)
    // so a locked old DLL that cannot be deleted is never discovered by
    // BepInEx as a second plugin.
    let backup_root = staging.parent().unwrap_or(parent);
    let backup = backup_root.join(format!(".{name}.backup-{}", std::process::id()));
    if backup.exists() {
        fs::remove_dir_all(&backup).map_err(|error| ManagerError::io("clean", &backup, &error))?;
    }
    let had_dest = dest.exists();
    if had_dest {
        fs::rename(dest, &backup)
            .map_err(|error| ManagerError::io("move old plugin folder", dest, &error))?;
    }
    match fs::rename(staging, dest) {
        Ok(()) => {
            if had_dest {
                let _ = fs::remove_dir_all(&backup);
            }
            Ok(())
        }
        Err(error) => {
            if had_dest {
                let _ = fs::rename(&backup, dest);
            }
            Err(ManagerError::io(
                "move staging plugin folder",
                staging,
                &error,
            ))
        }
    }
}

fn read_version(plugin: &Path) -> Option<String> {
    let text = fs::read_to_string(plugin.join(VERSION_FILE_NAME)).ok()?;
    let value = text.trim();
    if value.is_empty() {
        None
    } else {
        Some(value.to_string())
    }
}

fn read_language_codes(languages_dir: &Path) -> Vec<String> {
    let mut codes = Vec::new();
    if let Ok(entries) = fs::read_dir(languages_dir) {
        for entry in entries.flatten() {
            let path = entry.path();
            if path.extension().and_then(|ext| ext.to_str()) != Some("txt") {
                continue;
            }
            if let Some(stem) = path.file_stem() {
                codes.push(stem.to_string_lossy().to_string());
            }
        }
    }
    codes.sort();
    codes
}

fn read_language_lines(languages_dir: &Path, code: &str) -> u32 {
    let path = languages_dir.join(format!("{code}.txt"));
    fs::read_to_string(path)
        .map(|text| count_translated_lines(&text))
        .unwrap_or(0)
}

pub fn count_translated_lines(text: &str) -> u32 {
    text.lines()
        .filter(|line| {
            let trimmed = line.trim();
            !trimmed.is_empty() && !trimmed.starts_with('#') && trimmed.contains('=')
        })
        .count() as u32
}

fn runtime_mentions_plugin(game_dir: &Path) -> bool {
    let log = game_dir.join("BepInEx").join("LogOutput.log");
    match fs::metadata(&log) {
        Ok(metadata) if metadata.len() <= 4 * 1024 * 1024 => fs::read_to_string(log)
            .map(|text| text.contains(PLUGIN_DIR_NAME))
            .unwrap_or(false),
        _ => false,
    }
}

/// Best-effort cleanup of stale staging/backup folders from earlier versions
/// or from an update performed while the game was still running. Old versions
/// kept backups inside `BepInEx/plugins/`, where BepInEx could load them; those
/// legacy folders must be removed so only `plugins/MunchkinMultilang` remains.
fn cleanup_plugin_workdirs(game_dir: &Path) {
    let bepinex = game_dir.join("BepInEx");
    let plugins = bepinex.join("plugins");
    let prefix = format!(".{PLUGIN_DIR_NAME}.");
    for dir in [&plugins, &bepinex] {
        let Ok(entries) = fs::read_dir(dir) else {
            continue;
        };
        for entry in entries.flatten() {
            let name = entry.file_name().to_string_lossy().to_string();
            if !name.starts_with(&prefix) {
                continue;
            }
            let path = entry.path();
            if path.is_dir() {
                let _ = fs::remove_dir_all(&path);
            } else {
                let _ = fs::remove_file(&path);
            }
        }
    }
}

fn foreign_entries(bepinex: &Path) -> Result<Vec<String>> {
    let mut others = Vec::new();
    for sub in ["plugins", "patchers"] {
        let dir = bepinex.join(sub);
        if !dir.is_dir() {
            continue;
        }
        for entry in read_entries(&dir)? {
            let name = entry.file_name().to_string_lossy().to_string();
            if sub == "plugins"
                && (name == PLUGIN_DIR_NAME || name.starts_with(&format!(".{PLUGIN_DIR_NAME}.")))
            {
                continue;
            }
            others.push(format!("{sub}/{name}"));
        }
    }
    others.sort();
    Ok(others)
}

fn remove_dir_if_exists(path: &Path) -> Result<bool> {
    if !path.exists() {
        return Ok(false);
    }
    fs::remove_dir_all(path).map_err(|error| ManagerError::io("remove", path, &error))?;
    Ok(true)
}

fn remove_file_if_exists(path: &Path) -> Result<bool> {
    if !path.is_file() {
        return Ok(false);
    }
    fs::remove_file(path).map_err(|error| ManagerError::io("remove", path, &error))?;
    Ok(true)
}

/// Read `General.Language` from our plugin config (`auto` -> None).
pub fn read_configured_language(game_dir: &Path) -> Option<String> {
    let path = game_dir.join(CONFIG_REL_PATH);
    let text = fs::read_to_string(path).ok()?;
    let mut in_general = false;
    for line in text.lines() {
        let trimmed = line.trim();
        if trimmed.starts_with('[') && trimmed.ends_with(']') {
            in_general = trimmed[1..trimmed.len() - 1].eq_ignore_ascii_case("General");
            continue;
        }
        if !in_general {
            continue;
        }
        if let Some((key, value)) = trimmed.split_once('=') {
            if key.trim().eq_ignore_ascii_case("Language") {
                let value = value.trim();
                if !value.is_empty() && !value.eq_ignore_ascii_case("auto") {
                    return Some(value.to_string());
                }
                return None;
            }
        }
    }
    None
}

/// Write `General.Language = <code>` into the plugin config, preserving other keys.
pub fn write_configured_language(game_dir: &Path, language: &str) -> Result<()> {
    validate_language(language)?;
    let path = game_dir.join(CONFIG_REL_PATH);
    let existing = fs::read_to_string(&path).unwrap_or_default();
    let mut lines: Vec<String> = existing.lines().map(str::to_string).collect();
    let mut section_start: Option<usize> = None;
    let mut section_end = lines.len();
    let mut in_general = false;
    let mut found_key: Option<usize> = None;
    for (index, line) in lines.iter().enumerate() {
        let trimmed = line.trim();
        if trimmed.starts_with('[') && trimmed.ends_with(']') {
            if in_general {
                section_end = index;
                in_general = false;
            }
            let name = &trimmed[1..trimmed.len() - 1];
            if name.eq_ignore_ascii_case("General") && section_start.is_none() {
                in_general = true;
                section_start = Some(index);
            }
            continue;
        }
        if in_general {
            if let Some((key, _)) = trimmed.split_once('=') {
                if key.trim().eq_ignore_ascii_case("Language") {
                    found_key = Some(index);
                }
            }
        }
    }
    let new_line = format!("Language = {language}");
    match (section_start, found_key) {
        (Some(_), Some(index)) => {
            lines[index] = new_line;
        }
        (Some(start), None) => {
            let insert_at = (start + 1).min(section_end.min(lines.len()));
            lines.insert(insert_at, new_line);
        }
        (None, _) => {
            if !lines.is_empty() && lines.last().is_some_and(|line| !line.trim().is_empty()) {
                lines.push(String::new());
            }
            lines.push("[General]".to_string());
            lines.push(new_line);
        }
    }
    let mut content = lines.join("\n");
    if !content.ends_with('\n') {
        content.push('\n');
    }
    write_file_atomic(&path, content.as_bytes())
}

#[cfg(test)]
mod tests {
    use super::*;
    use crate::manifest::{BuildStatus, build_status};
    use crate::util::TempDir;

    fn make_game(dir: &TempDir) -> PathBuf {
        let game = dir.child("game");
        fs::create_dir_all(game.join("Munchkin_Data")).unwrap();
        fs::create_dir_all(game.join("Munchkin_Data").join("StreamingAssets")).unwrap();
        fs::write(game.join("Munchkin.exe"), b"GAME-EXE").unwrap();
        fs::write(
            game.join("Munchkin_Data").join("sharedassets0.assets"),
            b"GAME-DATA",
        )
        .unwrap();
        fs::write(
            game.join("Munchkin_Data")
                .join("StreamingAssets")
                .join("localization.txt"),
            b"en=English",
        )
        .unwrap();
        game
    }

    fn make_payload(dir: &TempDir, language: &str) -> PathBuf {
        let payload = dir.child("payload");
        let plugin = payload
            .join("BepInEx")
            .join("plugins")
            .join(PLUGIN_DIR_NAME);
        fs::create_dir_all(&plugin).unwrap();
        fs::create_dir_all(payload.join("BepInEx").join("core")).unwrap();
        fs::write(plugin.join(PLUGIN_DLL), b"PLUGIN-DLL").unwrap();
        fs::write(
            payload
                .join("BepInEx")
                .join("core")
                .join("BepInEx.Core.dll"),
            b"CORE",
        )
        .unwrap();
        fs::write(payload.join("winhttp.dll"), b"DOORSTOP").unwrap();
        fs::write(
            payload.join("doorstop_config.ini"),
            b"[General]\nenabled=true",
        )
        .unwrap();
        fs::create_dir_all(payload.join("dotnet")).unwrap();
        fs::write(payload.join("dotnet").join("System.Runtime.dll"), b"DOTNET").unwrap();
        fs::create_dir_all(payload.join("languages")).unwrap();
        fs::write(
            payload.join("languages").join(format!("{language}.txt")),
            "# comment\r\nhello=привет\r\nbye=пока\r\n".as_bytes(),
        )
        .unwrap();
        payload
    }

    fn snapshot_dir(root: &Path) -> Vec<(String, Vec<u8>)> {
        fn walk(base: &Path, dir: &Path, out: &mut Vec<(String, Vec<u8>)>) {
            for entry in fs::read_dir(dir).unwrap() {
                let entry = entry.unwrap();
                let path = entry.path();
                if path.is_dir() {
                    walk(base, &path, out);
                } else {
                    let rel = path
                        .strip_prefix(base)
                        .unwrap()
                        .to_string_lossy()
                        .to_string();
                    out.push((rel, fs::read(&path).unwrap()));
                }
            }
        }
        let mut out = Vec::new();
        walk(root, root, &mut out);
        out.sort();
        out
    }

    // ---- Ported legacy tests (old manager installer suite) ----

    #[test]
    fn installs_whitelisted_files_and_keeps_game_data_intact() {
        let dir = TempDir::new("install");
        let game = make_game(&dir);
        let payload = make_payload(&dir, "ru");
        let data_before = snapshot_dir(&game.join("Munchkin_Data"));
        fs::create_dir_all(payload.join("Munchkin_Data")).unwrap();
        fs::write(payload.join("Munchkin_Data").join("evil.txt"), b"EVIL").unwrap();
        fs::write(payload.join("Munchkin.exe"), b"FAKE-EXE").unwrap();

        let report = install_from_payload(&game, &payload, "ru", false).expect("install ok");

        assert!(!report.dry_run);
        assert!(
            game.join("BepInEx")
                .join("core")
                .join("BepInEx.Core.dll")
                .is_file()
        );
        assert!(game.join(plugin_game_rel()).join(PLUGIN_DLL).is_file());
        assert_eq!(
            fs::read_to_string(
                game.join(plugin_game_rel())
                    .join("languages")
                    .join("ru.txt")
            )
            .unwrap(),
            "# comment\r\nhello=привет\r\nbye=пока\r\n"
        );
        assert_eq!(fs::read(game.join("winhttp.dll")).unwrap(), b"DOORSTOP");
        assert!(game.join("doorstop_config.ini").is_file());
        assert!(!game.join("Munchkin_Data").join("evil.txt").exists());
        assert_eq!(fs::read(game.join("Munchkin.exe")).unwrap(), b"GAME-EXE");
        assert_eq!(
            snapshot_dir(&game.join("Munchkin_Data")),
            data_before,
            "Munchkin_Data must not change"
        );
        assert_eq!(read_configured_language(&game).as_deref(), Some("ru"));
        let manifest = read_install_manifest(&game).unwrap().expect("manifest v1");
        assert_eq!(manifest.schema_version, 1);
        assert_eq!(manifest.language, "ru");
        assert!(manifest.files.iter().any(|f| f.path.ends_with(PLUGIN_DLL)));
        assert!(
            manifest
                .files
                .iter()
                .any(|f| f.path.ends_with("version.txt"))
        );

        let status = status_for(&game, Some("ru"));
        assert!(status.installed);
        assert_eq!(status.language.as_deref(), Some("ru"));
        assert_eq!(status.installed_languages, vec!["ru".to_string()]);
        assert_eq!(status.translated_lines, 2);
        assert_eq!(status.total_lines, TOTAL_LINES);
        assert!(status.install_manifest_valid);
        assert!(status.runtime_present);
    }

    #[test]
    fn install_does_not_copy_foreign_plugins_from_payload() {
        let dir = TempDir::new("foreign-payload");
        let game = make_game(&dir);
        let payload = make_payload(&dir, "ru");
        let foreign = payload.join("BepInEx").join("plugins").join("OtherMod");
        fs::create_dir_all(&foreign).unwrap();
        fs::write(foreign.join("Other.dll"), b"OTHER").unwrap();

        let report = install_from_payload(&game, &payload, "ru", false).unwrap();

        assert!(
            !game
                .join("BepInEx")
                .join("plugins")
                .join("OtherMod")
                .exists()
        );
        assert!(report.skipped.iter().any(|item| item.contains("OtherMod")));
    }

    #[test]
    fn dry_run_reports_plan_without_writing() {
        let dir = TempDir::new("dry");
        let game = make_game(&dir);
        let payload = make_payload(&dir, "ru");

        let report = install_from_payload(&game, &payload, "ru", true).expect("plan ok");

        assert!(report.dry_run);
        assert!(!game.join("BepInEx").exists());
        assert!(report.log.iter().any(|line| line.contains("dry-run")));
    }

    #[test]
    fn auto_language_installs_all_translations_and_sets_auto_config() {
        let dir = TempDir::new("auto-all-langs");
        let game = make_game(&dir);
        let payload = make_payload(&dir, "ru");
        fs::write(
            payload.join("languages").join("de.txt"),
            "# comment\r\nhello=hallo\r\n".as_bytes(),
        )
        .unwrap();
        let report = install_from_payload(&game, &payload, "auto", false).unwrap();
        assert!(
            report
                .log
                .iter()
                .any(|line| line.contains("config language set to auto"))
        );
        let plugin = plugin_dir(&game);
        assert!(plugin.join("languages").join("ru.txt").is_file());
        assert!(plugin.join("languages").join("de.txt").is_file());
        let config = fs::read_to_string(
            game.join("BepInEx")
                .join("config")
                .join("com.domovikx.munchkinmultilang.cfg"),
        )
        .unwrap();
        assert!(config.contains("Language = auto"));
        assert!(read_configured_language(&game).is_none());
    }

    #[test]
    fn install_rejects_missing_language_file() {
        let dir = TempDir::new("lang");
        let game = make_game(&dir);
        let payload = make_payload(&dir, "ru");

        let error = install_from_payload(&game, &payload, "de", false).unwrap_err();
        assert_eq!(error.code, ErrorCode::MissingLanguage);
        assert!(error.details.iter().any(|d| d.contains("languages/de.txt")));
    }

    #[test]
    fn install_rejects_payload_without_plugin_dll() {
        let dir = TempDir::new("nodll");
        let game = make_game(&dir);
        let payload = make_payload(&dir, "ru");
        fs::remove_file(
            payload
                .join("BepInEx")
                .join("plugins")
                .join(PLUGIN_DIR_NAME)
                .join(PLUGIN_DLL),
        )
        .unwrap();

        let error = install_from_payload(&game, &payload, "ru", false).unwrap_err();
        assert_eq!(error.code, ErrorCode::MissingPluginDll);
        assert!(error.message.contains(PLUGIN_DLL));
        assert!(!game.join("BepInEx").exists());
    }

    #[test]
    fn install_rejects_non_game_folder() {
        let dir = TempDir::new("notgame");
        let game = dir.child("random");
        fs::create_dir_all(&game).unwrap();
        let payload = make_payload(&dir, "ru");

        let error = install_from_payload(&game, &payload, "ru", false).unwrap_err();
        assert_eq!(error.code, ErrorCode::NotAGameDir);
        assert!(error.message.contains("Munchkin.exe"));
    }

    #[test]
    fn reinstall_replaces_plugin_folder() {
        let dir = TempDir::new("reinstall");
        let game = make_game(&dir);
        let payload = make_payload(&dir, "ru");
        install_from_payload(&game, &payload, "ru", false).unwrap();
        fs::write(game.join(plugin_game_rel()).join("stale.txt"), b"STALE").unwrap();

        let report = install_from_payload(&game, &payload, "ru", false).unwrap();
        assert!(!game.join(plugin_game_rel()).join("stale.txt").exists());
        assert!(game.join(plugin_game_rel()).join(PLUGIN_DLL).is_file());
        assert!(!report.unchanged.is_empty());
    }

    #[test]
    fn uninstall_removes_only_our_folder() {
        let dir = TempDir::new("uninstall");
        let game = make_game(&dir);
        let payload = make_payload(&dir, "ru");
        install_from_payload(&game, &payload, "ru", false).unwrap();
        let other = game.join("BepInEx").join("plugins").join("OtherMod");
        fs::create_dir_all(&other).unwrap();
        fs::write(other.join("Other.dll"), b"OTHER").unwrap();

        let report = uninstall_from(&game, false).expect("uninstall ok");

        assert!(!game.join(plugin_game_rel()).exists());
        assert!(other.join("Other.dll").is_file());
        assert!(game.join("BepInEx").is_dir());
        assert!(game.join("winhttp.dll").is_file());
        assert!(report.kept.iter().any(|item| item == "BepInEx"));
        assert_eq!(fs::read(game.join("Munchkin.exe")).unwrap(), b"GAME-EXE");
        assert!(!status_for(&game, None).installed);
    }

    #[test]
    fn purge_refuses_when_other_plugins_exist() {
        let dir = TempDir::new("purge-other");
        let game = make_game(&dir);
        let payload = make_payload(&dir, "ru");
        install_from_payload(&game, &payload, "ru", false).unwrap();
        let other = game.join("BepInEx").join("plugins").join("OtherMod");
        fs::create_dir_all(&other).unwrap();
        let patcher = game.join("BepInEx").join("patchers").join("OtherPatcher");
        fs::create_dir_all(&patcher).unwrap();

        let error = uninstall_from(&game, true).unwrap_err();
        assert_eq!(error.code, ErrorCode::PurgeRefused);
        let joined = error.details.join(", ");
        assert!(joined.contains("OtherMod"));
        assert!(joined.contains("patchers/OtherPatcher"));
        assert!(game.join(plugin_game_rel()).join(PLUGIN_DLL).is_file());
        assert!(game.join("BepInEx").is_dir());
    }

    #[test]
    fn purge_removes_bepinex_when_it_is_ours_alone() {
        let dir = TempDir::new("purge");
        let game = make_game(&dir);
        let payload = make_payload(&dir, "ru");
        install_from_payload(&game, &payload, "ru", false).unwrap();
        let data_before = snapshot_dir(&game.join("Munchkin_Data"));

        let report = uninstall_from(&game, true).expect("purge ok");

        assert!(!game.join("BepInEx").exists());
        assert!(!game.join("winhttp.dll").exists());
        assert!(!game.join("doorstop_config.ini").exists());
        assert!(report.removed.iter().any(|item| item == "BepInEx"));
        assert_eq!(fs::read(game.join("Munchkin.exe")).unwrap(), b"GAME-EXE");
        assert_eq!(
            snapshot_dir(&game.join("Munchkin_Data")),
            data_before,
            "Munchkin_Data must not change"
        );
    }

    #[test]
    fn status_reports_not_installed_for_clean_game() {
        let dir = TempDir::new("clean");
        let game = make_game(&dir);
        let status = status_for(&game, Some("ru"));
        assert!(!status.installed);
        assert!(status.language.is_none());
        assert!(status.installed_languages.is_empty());
        assert_eq!(status.translated_lines, 0);
    }

    #[test]
    fn status_reads_version_file() {
        let dir = TempDir::new("version");
        let game = make_game(&dir);
        let plugin = game.join(plugin_game_rel());
        fs::create_dir_all(&plugin).unwrap();
        fs::write(plugin.join(PLUGIN_DLL), b"dll").unwrap();
        fs::write(plugin.join("version.txt"), b"0.1.0\n").unwrap();

        let status = status_for(&game, None);
        assert_eq!(status.mod_version.as_deref(), Some("0.1.0"));
    }

    #[test]
    fn status_marks_runtime_loaded_from_log() {
        let dir = TempDir::new("log");
        let game = make_game(&dir);
        let plugin = game.join(plugin_game_rel());
        fs::create_dir_all(&plugin).unwrap();
        fs::write(plugin.join(PLUGIN_DLL), b"dll").unwrap();
        fs::create_dir_all(game.join("BepInEx")).unwrap();
        fs::write(
            game.join("BepInEx").join("LogOutput.log"),
            b"[Info: MunchkinMultilang] loaded",
        )
        .unwrap();

        assert!(status_for(&game, None).runtime_loaded);
    }

    #[test]
    fn status_is_per_language_not_hard_coded() {
        let dir = TempDir::new("per-language");
        let game = make_game(&dir);
        let payload = make_payload(&dir, "ru");
        install_from_payload(&game, &payload, "ru", false).unwrap();
        fs::write(
            game.join(plugin_game_rel())
                .join("languages")
                .join("de.txt"),
            "a=eins\r\nb=zwei\r\nc=drei\r\n".as_bytes(),
        )
        .unwrap();
        // Clear the config language (auto) so the request decides.
        write_configured_language(&game, "auto").unwrap();

        let ru = status_for(&game, Some("ru"));
        assert_eq!(ru.language.as_deref(), Some("ru"));
        assert_eq!(ru.translated_lines, 2);

        let de = status_for(&game, Some("de"));
        assert_eq!(de.language.as_deref(), Some("de"));
        assert_eq!(de.translated_lines, 3);
        assert_eq!(
            de.installed_languages,
            vec!["de".to_string(), "ru".to_string()]
        );

        let auto = status_for(&game, None);
        assert_eq!(auto.language.as_deref(), Some("de"));

        let missing = status_for(&game, Some("ja"));
        assert_eq!(missing.language.as_deref(), Some("de"));
    }

    // ---- New tests ----

    #[test]
    fn status_reflects_in_game_config_language_switch() {
        let dir = TempDir::new("config-switch");
        let game = make_game(&dir);
        let payload = make_payload(&dir, "ru");
        fs::create_dir_all(payload.join("BepInEx/plugins/MunchkinMultilang/languages")).unwrap();
        fs::write(
            payload.join("BepInEx/plugins/MunchkinMultilang/languages/de.txt"),
            "a=eins\nb=zwei\n",
        )
        .unwrap();
        install_from_payload(&game, &payload, "ru", false).unwrap();

        // Plugin updates General.Language when the player switches in-game.
        write_configured_language(&game, "de").unwrap();
        let status = status_for(&game, Some("ru"));
        assert_eq!(status.configured_language.as_deref(), Some("de"));
        assert_eq!(status.language.as_deref(), Some("de"));
        assert_eq!(status.translated_lines, 2);
    }

    #[test]
    fn config_writer_preserves_other_keys_and_sections() {
        let dir = TempDir::new("config-preserve");
        let game = make_game(&dir);
        let config = game.join(CONFIG_REL_PATH);
        fs::create_dir_all(config.parent().unwrap()).unwrap();
        fs::write(
            &config,
            "[General]\nEnabled = true\nLanguage = auto\nVerbose = false\n\n[Fonts]\nCustomFont = Alegreya.ttf\n",
        )
        .unwrap();
        write_configured_language(&game, "ja").unwrap();
        let text = fs::read_to_string(&config).unwrap();
        assert!(text.contains("Language = ja"));
        assert!(text.contains("Enabled = true"));
        assert!(text.contains("Verbose = false"));
        assert!(text.contains("CustomFont = Alegreya.ttf"));
        assert!(!text.contains("auto"));
        assert_eq!(read_configured_language(&game).as_deref(), Some("ja"));
    }

    #[test]
    fn manifest_filters_languages_and_checks_build() {
        let dir = TempDir::new("manifest-install");
        let library = dir.child("library");
        let game = library
            .join("steamapps")
            .join("common")
            .join(crate::steam::GAME_DIR_NAME);
        fs::create_dir_all(game.join("Munchkin_Data")).unwrap();
        fs::write(game.join("Munchkin.exe"), b"GAME-EXE").unwrap();
        fs::write(
            library
                .join("steamapps")
                .join(format!("appmanifest_{}.acf", crate::steam::GAME_APP_ID)),
            r#""AppState" { "buildid" "22202510" }"#,
        )
        .unwrap();
        let payload = make_payload(&dir, "ru");
        fs::create_dir_all(payload.join("BepInEx/plugins/MunchkinMultilang/languages")).unwrap();
        fs::write(
            payload.join("BepInEx/plugins/MunchkinMultilang/languages/de.txt"),
            "a=eins\n",
        )
        .unwrap();
        fs::write(
            payload.join("BepInEx/plugins/MunchkinMultilang/languages/ja.txt"),
            "a=x\n",
        )
        .unwrap();
        let manifest = crate::testing::manifest_for("v2026.12.15-1430", b"archive", &["ru", "de"]);
        let options = InstallOptions {
            manifest: Some(manifest.clone()),
            tag: Some(manifest.tag.clone()),
            ..InstallOptions::default()
        };
        let report = install_with_options(&game, &payload, "ru", &options, &mut |_| {}).unwrap();
        assert!(
            game.join("BepInEx/plugins/MunchkinMultilang/languages/ru.txt")
                .is_file()
        );
        assert!(
            game.join("BepInEx/plugins/MunchkinMultilang/languages/de.txt")
                .is_file()
        );
        assert!(
            !game
                .join("BepInEx/plugins/MunchkinMultilang/languages/ja.txt")
                .exists()
        );
        assert!(
            report
                .skipped
                .iter()
                .any(|item| item.contains("languages/ja.txt"))
        );
        let installed = read_install_manifest(&game).unwrap().unwrap();
        assert_eq!(installed.tag, "v2026.12.15-1430");
        assert_eq!(
            fs::read_to_string(game.join("BepInEx/plugins/MunchkinMultilang/version.txt")).unwrap(),
            "v2026.12.15-1430\n"
        );

        // Language not in manifest -> MissingLanguage.
        let error = install_with_options(&game, &payload, "ja", &options, &mut |_| {}).unwrap_err();
        assert_eq!(error.code, ErrorCode::MissingLanguage);

        // Incompatible build is refused unless forced.
        fs::write(
            library
                .join("steamapps")
                .join(format!("appmanifest_{}.acf", crate::steam::GAME_APP_ID)),
            r#""AppState" { "buildid" "99999999" }"#,
        )
        .unwrap();
        let error = install_with_options(&game, &payload, "ru", &options, &mut |_| {}).unwrap_err();
        assert_eq!(error.code, ErrorCode::IncompatibleBuild);
        let forced = InstallOptions {
            force_incompatible: true,
            ..options
        };
        let report = install_with_options(&game, &payload, "ru", &forced, &mut |_| {}).unwrap();
        assert!(report.warnings.iter().any(|w| w.contains("forced")));
    }

    #[test]
    fn update_copies_only_changed_files_and_removes_stale() {
        let dir = TempDir::new("update-diff");
        let game = make_game(&dir);
        let payload_v1 = make_payload(&dir, "ru");
        let payload_v2 = payload_v1.clone();
        fs::create_dir_all(payload_v2.join("BepInEx/plugins/MunchkinMultilang/languages")).unwrap();
        fs::write(
            payload_v2.join("BepInEx/plugins/MunchkinMultilang/languages/de.txt"),
            "a=eins\n",
        )
        .unwrap();

        let manifest_v1 = crate::testing::manifest_for("v2026.12.15-1400", b"a1", &["ru"]);
        let report1 = install_with_options(
            &game,
            &payload_v1,
            "ru",
            &InstallOptions {
                manifest: Some(manifest_v1.clone()),
                tag: Some(manifest_v1.tag.clone()),
                ..InstallOptions::default()
            },
            &mut |_| {},
        )
        .unwrap();
        assert!(report1.copied.len() >= 4);

        // v2: change plugin DLL + language table, add de table, drop BepInEx core file.
        fs::write(
            payload_v2.join("BepInEx/plugins/MunchkinMultilang/MunchkinMultilang.dll"),
            b"PLUGIN-DLL-v2",
        )
        .unwrap();
        fs::write(
            payload_v2.join("BepInEx/plugins/MunchkinMultilang/languages/ru.txt"),
            "hello=привет v2\nbye=пока\n",
        )
        .unwrap();
        fs::remove_file(payload_v2.join("BepInEx/core/BepInEx.Core.dll")).unwrap();

        let manifest_v2 = crate::testing::manifest_for("v2026.12.15-1500", b"a2", &["ru", "de"]);
        let mut events = Vec::new();
        let report2 = install_with_options(
            &game,
            &payload_v2,
            "ru",
            &InstallOptions {
                manifest: Some(manifest_v2.clone()),
                tag: Some(manifest_v2.tag.clone()),
                ..InstallOptions::default()
            },
            &mut |event| events.push(event),
        )
        .unwrap();
        assert!(report2.updated.iter().any(|p| p.ends_with(PLUGIN_DLL)));
        assert!(
            report2
                .updated
                .iter()
                .any(|p| p.ends_with("languages/ru.txt"))
        );
        assert!(
            report2
                .copied
                .iter()
                .any(|p| p.ends_with("languages/de.txt"))
        );
        assert!(
            report2
                .removed
                .iter()
                .any(|p| p == "BepInEx/core/BepInEx.Core.dll")
        );
        assert!(report2.unchanged.iter().any(|p| p == "winhttp.dll"));
        assert!(!game.join("BepInEx/core/BepInEx.Core.dll").exists());
        assert_eq!(
            fs::read(game.join("BepInEx/plugins/MunchkinMultilang/MunchkinMultilang.dll")).unwrap(),
            b"PLUGIN-DLL-v2"
        );
        assert!(
            events
                .iter()
                .any(|event| event.phase == "install" && event.total > 0)
        );
        assert!(verify_mod(&game).unwrap().ok);
    }

    #[test]
    fn update_cleans_stale_workdirs_and_keeps_backups_out_of_plugins() {
        let dir = TempDir::new("stale-workdirs");
        let game = make_game(&dir);
        let payload = make_payload(&dir, "ru");
        let bepinex = game.join("BepInEx");
        let plugins = bepinex.join("plugins");
        // Legacy backup folder left inside plugins by an older manager when
        // the game was running (BepInEx would load this old DLL first).
        let legacy_plugin_backup = plugins.join(".MunchkinMultilang.backup-12345");
        fs::create_dir_all(&legacy_plugin_backup).unwrap();
        fs::write(legacy_plugin_backup.join(PLUGIN_DLL), b"OLD-PLUGIN-DLL").unwrap();
        let stale_staging = bepinex.join(".MunchkinMultilang.staging-12345");
        fs::create_dir_all(&stale_staging).unwrap();
        fs::write(stale_staging.join("leftover"), b"x").unwrap();

        install_from_payload(&game, &payload, "ru", false).unwrap();

        assert!(!legacy_plugin_backup.exists());
        assert!(!stale_staging.exists());
        let hidden_in_plugins: Vec<String> = fs::read_dir(&plugins)
            .unwrap()
            .flatten()
            .map(|entry| entry.file_name().to_string_lossy().to_string())
            .filter(|name| name.starts_with(".MunchkinMultilang."))
            .collect();
        assert!(
            hidden_in_plugins.is_empty(),
            "no workdirs inside plugins: {hidden_in_plugins:?}"
        );
        assert_eq!(
            fs::read(plugins.join(PLUGIN_DIR_NAME).join(PLUGIN_DLL)).unwrap(),
            b"PLUGIN-DLL"
        );
    }

    #[test]
    fn replace_dir_atomic_keeps_backup_next_to_staging_outside_plugins() {
        let dir = TempDir::new("replace-dir");
        let bepinex = dir.child("BepInEx");
        let plugins = bepinex.join("plugins");
        let dest = plugins.join(PLUGIN_DIR_NAME);
        let staging = bepinex.join(".MunchkinMultilang.staging-test");
        fs::create_dir_all(&dest).unwrap();
        fs::write(dest.join("old.txt"), b"old").unwrap();
        fs::create_dir_all(&staging).unwrap();
        fs::write(staging.join("new.txt"), b"new").unwrap();

        replace_dir_atomic(&staging, &dest).unwrap();

        assert!(!staging.exists());
        assert_eq!(fs::read(dest.join("new.txt")).unwrap(), b"new");
        assert!(!dest.join("old.txt").exists());
        let hidden_in_plugins: Vec<String> = fs::read_dir(&plugins)
            .unwrap()
            .flatten()
            .map(|entry| entry.file_name().to_string_lossy().to_string())
            .filter(|name| name.starts_with('.'))
            .collect();
        assert!(hidden_in_plugins.is_empty(), "{hidden_in_plugins:?}");
    }

    #[test]
    fn verify_reports_missing_modified_and_unlisted() {
        let dir = TempDir::new("verify");
        let game = make_game(&dir);
        let payload = make_payload(&dir, "ru");
        install_from_payload(&game, &payload, "ru", false).unwrap();
        assert!(verify_mod(&game).unwrap().ok);

        fs::write(
            game.join("BepInEx/plugins/MunchkinMultilang/languages/ru.txt"),
            b"tampered",
        )
        .unwrap();
        fs::remove_file(game.join("winhttp.dll")).unwrap();
        fs::write(
            game.join("BepInEx/plugins/MunchkinMultilang/extra.bin"),
            b"EXTRA",
        )
        .unwrap();
        let report = verify_mod(&game).unwrap();
        assert!(!report.ok);
        assert!(
            report
                .modified
                .iter()
                .any(|p| p.ends_with("languages/ru.txt"))
        );
        assert!(report.missing.iter().any(|p| p == "winhttp.dll"));
        assert!(report.unlisted.iter().any(|p| p.ends_with("extra.bin")));
    }

    #[test]
    fn verify_errors_when_not_installed_or_manifest_broken() {
        let dir = TempDir::new("verify-none");
        let game = make_game(&dir);
        let error = verify_mod(&game).unwrap_err();
        assert_eq!(error.code, ErrorCode::NotInstalled);

        let payload = make_payload(&dir, "ru");
        install_from_payload(&game, &payload, "ru", false).unwrap();
        fs::write(
            game.join("BepInEx/plugins/MunchkinMultilang/install-manifest.json"),
            b"{broken",
        )
        .unwrap();
        let error = verify_mod(&game).unwrap_err();
        assert_eq!(error.code, ErrorCode::InstallManifestInvalid);
    }

    #[test]
    fn uninstall_dry_run_and_broken_manifest_are_safe() {
        let dir = TempDir::new("uninstall-dry");
        let game = make_game(&dir);
        let payload = make_payload(&dir, "ru");
        install_from_payload(&game, &payload, "ru", false).unwrap();

        let report = uninstall_with_options(&game, true, true).unwrap();
        assert!(report.dry_run);
        assert!(report.removed.iter().any(|item| item == "BepInEx"));
        assert!(game.join("BepInEx").exists());

        // A corrupted install manifest must not allow path traversal deletions.
        let manifest_path = game.join("BepInEx/plugins/MunchkinMultilang/install-manifest.json");
        let mut manifest = read_install_manifest(&game).unwrap().unwrap();
        manifest.files.push(InstalledFile {
            path: "../Munchkin.exe".to_string(),
            size: 1,
            sha256: "a".repeat(64),
        });
        fs::write(&manifest_path, serde_json::to_string(&manifest).unwrap()).unwrap();
        let error = verify_mod(&game).unwrap_err();
        assert_eq!(error.code, ErrorCode::InstallManifestInvalid);
        // Plain uninstall still only removes our plugin folder, never Munchkin.exe.
        uninstall_from(&game, false).unwrap();
        assert!(game.join("Munchkin.exe").is_file());
    }

    #[test]
    fn manifest_build_status_ranges() {
        assert_eq!(
            build_status("22202510", "22202510", Some("22202510")),
            BuildStatus::Compatible
        );
        assert_eq!(
            build_status("22202510", "22202520", Some("22202515")),
            BuildStatus::Compatible
        );
        assert_eq!(
            build_status("22202510", "22202520", Some("22202521")),
            BuildStatus::Incompatible
        );
        assert_eq!(
            build_status("22202510", "22202520", None),
            BuildStatus::Unknown
        );
        assert_eq!(build_status("a", "b", Some("1")), BuildStatus::Unknown);
    }

    #[cfg(windows)]
    #[test]
    fn locked_file_returns_file_locked_error() {
        use std::os::windows::fs::OpenOptionsExt;
        let dir = TempDir::new("locked");
        let game = make_game(&dir);
        let payload = make_payload(&dir, "ru");
        install_from_payload(&game, &payload, "ru", false).unwrap();
        // Hold winhttp.dll open with no sharing (like a running game/app).
        let locked = fs::OpenOptions::new()
            .read(true)
            .share_mode(0)
            .open(game.join("winhttp.dll"));
        if let Ok(_guard) = locked {
            fs::write(payload.join("winhttp.dll"), b"DOORSTOP-v2").unwrap();
            let error = install_from_payload(&game, &payload, "ru", false).unwrap_err();
            assert_eq!(error.code, ErrorCode::FileLocked);
        }
    }
}
