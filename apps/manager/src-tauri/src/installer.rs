//! Installing / removing our files inside a Munchkin Digital folder.
//!
//! Only a strict whitelist is ever written: `BepInEx/`, `winhttp.dll` and
//! `doorstop_config.ini`. Nothing in `Munchkin_Data/` is touched, and removal only deletes our
//! plugin folder unless the caller explicitly asks to purge BepInEx and no other plugins exist.

use serde::Serialize;
use std::fs;
use std::io;
use std::path::{Component, Path, PathBuf};

use crate::steam::looks_like_game_dir;

pub const PLUGIN_DIR_NAME: &str = "MunchkinMultilang";
pub const PLUGIN_DLL: &str = "MunchkinMultilang.dll";
pub const TOTAL_LINES: u32 = 3071;

const ALLOWED_TOP_LEVEL: [&str; 4] = ["BepInEx", "dotnet", "winhttp.dll", "doorstop_config.ini"];

#[derive(Debug, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct InstallReport {
    pub dry_run: bool,
    pub game_dir: String,
    pub language: String,
    pub copied: Vec<String>,
    pub skipped: Vec<String>,
    pub warnings: Vec<String>,
    pub log: Vec<String>,
}

#[derive(Debug, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct UninstallReport {
    pub game_dir: String,
    pub removed: Vec<String>,
    pub kept: Vec<String>,
    pub log: Vec<String>,
}

#[derive(Debug, Default)]
pub struct StatusSnapshot {
    pub installed: bool,
    pub mod_version: Option<String>,
    /// Language requested by the UI when its file exists, otherwise the first installed one.
    pub language: Option<String>,
    /// Every language file currently present in the plugin folder.
    pub installed_languages: Vec<String>,
    pub translated_lines: u32,
    pub total_lines: u32,
    pub runtime_loaded: bool,
}

struct PayloadPlan {
    /// Files copied relative to the game folder (`BepInEx/...`, `winhttp.dll`, ...).
    files: Vec<(PathBuf, PathBuf)>,
    /// Files copied relative to `BepInEx/plugins/MunchkinMultilang/`.
    plugin_files: Vec<(PathBuf, PathBuf)>,
    /// Language file copied relative to the plugin folder.
    language_file: Option<(PathBuf, PathBuf)>,
    skipped: Vec<String>,
    warnings: Vec<String>,
}

/// Install (or update) the mod from a local payload folder.
pub fn install_from_payload(
    game_dir: &Path,
    payload_dir: &Path,
    language: &str,
    dry_run: bool,
) -> Result<InstallReport, String> {
    if !looks_like_game_dir(game_dir) {
        return Err(format!(
            "Папка игры не похожа на Munchkin Digital (нужны Munchkin.exe и Munchkin_Data): {}",
            game_dir.display()
        ));
    }
    if !payload_dir.is_dir() {
        return Err(format!(
            "Папка payload не найдена: {}",
            payload_dir.display()
        ));
    }
    validate_language(language)?;

    let plan = plan_payload(payload_dir, language)?;
    let mut report = InstallReport {
        dry_run,
        game_dir: game_dir.display().to_string(),
        language: language.to_string(),
        copied: Vec::new(),
        skipped: plan.skipped.clone(),
        warnings: plan.warnings.clone(),
        log: Vec::new(),
    };

    if dry_run {
        for (_, rel) in &plan.files {
            report
                .log
                .push(format!("[dry-run] скопировать {}", rel.display()));
        }
        for (_, rel) in &plan.plugin_files {
            report.log.push(format!(
                "[dry-run] плагин {}/{}",
                plugin_rel().display(),
                rel.display()
            ));
        }
        if let Some((_, rel)) = &plan.language_file {
            report.log.push(format!(
                "[dry-run] язык {}/{}",
                plugin_rel().display(),
                rel.display()
            ));
        }
        report
            .log
            .push("[dry-run] файловая система не изменена".to_string());
        return Ok(report);
    }

    // 1. BepInEx core plus the root loader files.
    for (src, rel) in &plan.files {
        assert_safe_relative(rel)?;
        if !is_allowed_game_rel(rel) {
            return Err(format!(
                "Отказ: путь вне whitelist (BepInEx, dotnet, winhttp.dll, doorstop_config.ini): {}",
                rel.display()
            ));
        }
        let dest = game_dir.join(rel);
        copy_file_atomic(src, &dest)
            .map_err(|error| format!("Не удалось скопировать {}: {error}", rel.display()))?;
        report.log.push(format!("скопировано {}", rel.display()));
        report.copied.push(rel.display().to_string());
    }

    // 2. Replace our plugin folder atomically (staging dir -> rename).
    let plugins_dir = game_dir.join("BepInEx").join("plugins");
    fs::create_dir_all(&plugins_dir)
        .map_err(|error| format!("Не удалось создать {}: {error}", plugins_dir.display()))?;
    let staging = plugins_dir.join(format!(".{PLUGIN_DIR_NAME}.staging-{}", std::process::id()));
    if staging.exists() {
        fs::remove_dir_all(&staging)
            .map_err(|error| format!("Не удалось очистить staging: {error}"))?;
    }

    let plugin_result = copy_into_dir(&staging, &plan.plugin_files)
        .and_then(|()| replace_dir_atomic(&staging, &plugins_dir.join(PLUGIN_DIR_NAME)));
    if let Err(error) = plugin_result {
        let _ = fs::remove_dir_all(&staging);
        return Err(format!("Не удалось установить плагин: {error}"));
    }
    report.log.push(format!(
        "плагин установлен: {} файлов",
        plan.plugin_files.len()
    ));
    for (_, rel) in &plan.plugin_files {
        report
            .copied
            .push(plugin_rel().join(rel).display().to_string());
    }

    // 3. Selected language file, copied after the plugin swap so it survives updates.
    if let Some((src, rel)) = &plan.language_file {
        let dest = game_dir.join(plugin_rel()).join(rel);
        copy_file_atomic(src, &dest)
            .map_err(|error| format!("Не удалось скопировать {}: {error}", rel.display()))?;
        report.log.push(format!(
            "язык {language} записан в {}",
            plugin_rel().join(rel).display()
        ));
        report
            .copied
            .push(plugin_rel().join(rel).display().to_string());
    }

    report.log.push("установка завершена".to_string());
    Ok(report)
}

/// Remove our plugin folder; optionally purge BepInEx when no other plugins are present.
pub fn uninstall_from(game_dir: &Path, purge_bepinex: bool) -> Result<UninstallReport, String> {
    if !looks_like_game_dir(game_dir) {
        return Err(format!(
            "Папка игры не похожа на Munchkin Digital: {}",
            game_dir.display()
        ));
    }

    let bepinex = game_dir.join("BepInEx");
    let plugins = bepinex.join("plugins");
    let plugin = plugins.join(PLUGIN_DIR_NAME);
    let mut report = UninstallReport {
        game_dir: game_dir.display().to_string(),
        removed: Vec::new(),
        kept: Vec::new(),
        log: Vec::new(),
    };

    if purge_bepinex {
        let others = foreign_entries(&bepinex)?;
        if !others.is_empty() {
            return Err(format!(
                "В BepInEx есть чужие плагины/патчеры ({}). Удаление BepInEx отменено, чтобы их не сломать. Удалите только мод.",
                others.join(", ")
            ));
        }
    }

    if remove_dir_if_exists(&plugin)? {
        report.removed.push(plugin_rel().display().to_string());
        report.log.push("удалена папка мода".to_string());
    } else {
        report.log.push("папка мода не найдена".to_string());
    }

    if purge_bepinex {
        if remove_dir_if_exists(&bepinex)? {
            report.removed.push("BepInEx".to_string());
            report.log.push("удалена папка BepInEx".to_string());
        }
        if remove_dir_if_exists(&game_dir.join("dotnet"))? {
            report.removed.push("dotnet".to_string());
            report.log.push("удалена папка dotnet (рантайм BepInEx)".to_string());
        }
        for name in ["winhttp.dll", "doorstop_config.ini"] {
            if remove_file_if_exists(&game_dir.join(name))? {
                report.removed.push(name.to_string());
                report.log.push(format!("удалён {name}"));
            }
        }
    } else {
        for name in ["BepInEx", "dotnet", "winhttp.dll", "doorstop_config.ini"] {
            if game_dir.join(name).exists() {
                report.kept.push(name.to_string());
            }
        }
        report.log.push(
            "BepInEx и загрузчик оставлены (могут использоваться другими модами)".to_string(),
        );
    }

    report.log.push("удаление завершено".to_string());
    Ok(report)
}

/// Current state of our plugin inside an already detected game folder.
///
/// `requested_language` is the language selected in the UI: when its file is installed, the
/// snapshot is computed for that language. Any of the 15 locales is allowed; nothing is
/// hard-coded to a single language.
pub fn status_for(game_dir: &Path, requested_language: Option<&str>) -> StatusSnapshot {
    let plugin = game_dir.join(plugin_rel());
    let installed = plugin.join(PLUGIN_DLL).is_file();
    let mut snapshot = StatusSnapshot {
        installed,
        total_lines: TOTAL_LINES,
        ..StatusSnapshot::default()
    };

    if installed {
        snapshot.mod_version = read_version(&plugin);
        let languages_dir = plugin.join("languages");
        snapshot.installed_languages = read_language_codes(&languages_dir);
        snapshot.language = requested_language
            .filter(|code| snapshot.installed_languages.iter().any(|item| item == code))
            .map(str::to_string)
            .or_else(|| snapshot.installed_languages.first().cloned());
        if let Some(code) = snapshot.language.as_deref() {
            snapshot.translated_lines = read_language_lines(&languages_dir, code);
        }
        snapshot.runtime_loaded = runtime_mentions_plugin(game_dir);
    }
    snapshot
}

fn plugin_rel() -> PathBuf {
    PathBuf::from("BepInEx")
        .join("plugins")
        .join(PLUGIN_DIR_NAME)
}

fn validate_language(language: &str) -> Result<(), String> {
    let valid = !language.is_empty()
        && language.len() <= 16
        && language
            .chars()
            .all(|c| c.is_ascii_alphanumeric() || c == '-' || c == '_');
    if valid {
        Ok(())
    } else {
        Err(format!("Недопустимый код языка: {language}"))
    }
}

fn plan_payload(payload_dir: &Path, language: &str) -> Result<PayloadPlan, String> {
    let bepinex = payload_dir.join("BepInEx");
    if !bepinex.is_dir() {
        return Err(format!(
            "В payload нет папки BepInEx: {}",
            payload_dir.display()
        ));
    }

    let mut plan = PayloadPlan {
        files: Vec::new(),
        plugin_files: Vec::new(),
        language_file: None,
        skipped: Vec::new(),
        warnings: Vec::new(),
    };

    collect_bepinex(&bepinex, &mut plan)?;

    // `dotnet/` is the self-contained CoreCLR that BepInEx 6 IL2CPP loads; without it the
    // doorstop target cannot start at all.
    for name in ["winhttp.dll", "doorstop_config.ini", "dotnet"] {
        let source = payload_dir.join(name);
        if !source.exists() {
            plan.warnings.push(format!(
                "в payload нет {name} — BepInEx может не загрузиться"
            ));
            continue;
        }
        collect_path(&source, Path::new(name), &mut plan.files, &mut plan.skipped)?;
    }

    let languages_dir = payload_dir.join("languages");
    if languages_dir.is_dir() {
        let language_name = format!("{language}.txt");
        for entry in read_entries(&languages_dir)? {
            let name = entry.file_name().to_string_lossy().to_string();
            if name == language_name {
                plan.language_file = Some((
                    entry.path(),
                    PathBuf::from("languages").join(language_name.clone()),
                ));
            } else {
                plan.skipped
                    .push(format!("languages/{name} — другой язык, пропущен"));
            }
        }
    }

    if plan.plugin_files.is_empty()
        || !plan
            .plugin_files
            .iter()
            .any(|(_, rel)| rel.as_path() == Path::new(PLUGIN_DLL))
    {
        return Err(format!(
            "payload должен содержать BepInEx/plugins/{PLUGIN_DIR_NAME}/{PLUGIN_DLL}"
        ));
    }

    let plugin_language = plan
        .plugin_files
        .iter()
        .any(|(_, rel)| rel.as_path() == Path::new("languages").join(format!("{language}.txt")));
    if plan.language_file.is_none() && !plugin_language {
        return Err(format!(
            "В payload нет файла языка languages/{language}.txt"
        ));
    }

    if !bepinex.join("core").is_dir() {
        plan.warnings.push(
            "в payload нет BepInEx/core — будет установлен только плагин (BepInEx должен быть уже установлен)"
                .to_string(),
        );
    }

    // Report payload entries outside the whitelist instead of silently copying them.
    for entry in read_entries(payload_dir)? {
        let name = entry.file_name().to_string_lossy().to_string();
        if matches!(
            name.as_str(),
            "BepInEx" | "dotnet" | "winhttp.dll" | "doorstop_config.ini" | "languages"
        ) {
            continue;
        }
        plan.skipped
            .push(format!("{name} — вне whitelist, пропущено"));
    }

    Ok(plan)
}

fn collect_bepinex(bepinex: &Path, plan: &mut PayloadPlan) -> Result<(), String> {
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
                        "{} — чужой плагин из payload, пропущен",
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
) -> Result<(), String> {
    let metadata = fs::symlink_metadata(source)
        .map_err(|error| format!("Не удалось прочитать {}: {error}", source.display()))?;
    if metadata.file_type().is_symlink() {
        skipped.push(format!("{} — симлинк, пропущен", rel.display()));
        return Ok(());
    }
    if metadata.is_dir() {
        for entry in read_entries(source)? {
            let child_rel = rel.join(entry.file_name());
            collect_path(&entry.path(), &child_rel, files, skipped)?;
        }
    } else if metadata.is_file() {
        files.push((source.to_path_buf(), rel.to_path_buf()));
    } else {
        skipped.push(format!("{} — не файл и не папка", rel.display()));
    }
    Ok(())
}

fn read_dir(path: &Path) -> Result<fs::ReadDir, String> {
    fs::read_dir(path).map_err(|error| format!("Не удалось прочитать {}: {error}", path.display()))
}

fn read_entries(path: &Path) -> Result<Vec<fs::DirEntry>, String> {
    let mut entries = Vec::new();
    for entry in read_dir(path)? {
        entries.push(
            entry.map_err(|error| format!("Не удалось прочитать {}: {error}", path.display()))?,
        );
    }
    Ok(entries)
}

fn assert_safe_relative(rel: &Path) -> Result<(), String> {
    if rel.as_os_str().is_empty() || rel.is_absolute() {
        return Err(format!("Недопустимый путь в payload: {}", rel.display()));
    }
    for component in rel.components() {
        if !matches!(component, Component::Normal(_)) {
            return Err(format!(
                "Недопустимый путь в payload (выход из папки): {}",
                rel.display()
            ));
        }
    }
    Ok(())
}

fn is_allowed_game_rel(rel: &Path) -> bool {
    match rel.components().next() {
        Some(Component::Normal(name)) => ALLOWED_TOP_LEVEL.iter().any(|allowed| name == *allowed),
        _ => false,
    }
}

fn copy_into_dir(staging: &Path, files: &[(PathBuf, PathBuf)]) -> Result<(), String> {
    fs::create_dir_all(staging)
        .map_err(|error| format!("Не удалось создать {}: {error}", staging.display()))?;
    for (source, rel) in files {
        assert_safe_relative(rel)?;
        let dest = staging.join(rel);
        if let Some(parent) = dest.parent() {
            fs::create_dir_all(parent)
                .map_err(|error| format!("Не удалось создать {}: {error}", parent.display()))?;
        }
        fs::copy(source, &dest).map_err(|error| {
            format!(
                "Не удалось скопировать {} -> {}: {error}",
                source.display(),
                dest.display()
            )
        })?;
    }
    Ok(())
}

/// Copy one file through a temporary neighbour and a rename, so a failure never leaves a
/// half-written destination file.
fn copy_file_atomic(source: &Path, dest: &Path) -> io::Result<()> {
    let metadata = fs::symlink_metadata(source)?;
    if metadata.file_type().is_symlink() {
        return Err(io::Error::new(
            io::ErrorKind::InvalidInput,
            "источник — симлинк",
        ));
    }
    if !metadata.is_file() {
        return Err(io::Error::new(
            io::ErrorKind::InvalidInput,
            "источник не является файлом",
        ));
    }
    if let Some(parent) = dest.parent() {
        fs::create_dir_all(parent)?;
    }

    let file_name = dest
        .file_name()
        .ok_or_else(|| io::Error::new(io::ErrorKind::InvalidInput, "нет имени файла"))?
        .to_string_lossy()
        .to_string();
    let tmp = dest.with_file_name(format!(".{file_name}.mmtmp"));
    let backup = dest.with_file_name(format!(".{file_name}.mmbak"));
    let _ = fs::remove_file(&tmp);
    let _ = fs::remove_file(&backup);

    fs::copy(source, &tmp)?;
    let had_dest = dest.exists();
    if had_dest {
        fs::rename(dest, &backup)?;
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
            Err(error)
        }
    }
}

fn replace_dir_atomic(staging: &Path, dest: &Path) -> Result<(), String> {
    let parent = dest
        .parent()
        .ok_or_else(|| format!("Нет родительской папки у {}", dest.display()))?;
    let name = dest
        .file_name()
        .ok_or_else(|| format!("Нет имени папки у {}", dest.display()))?
        .to_string_lossy()
        .to_string();
    let backup = parent.join(format!(".{name}.backup-{}", std::process::id()));
    if backup.exists() {
        fs::remove_dir_all(&backup)
            .map_err(|error| format!("Не удалось очистить {}: {error}", backup.display()))?;
    }

    let had_dest = dest.exists();
    if had_dest {
        fs::rename(dest, &backup).map_err(|error| {
            format!(
                "Не удалось отодвинуть старую папку {}: {error}",
                dest.display()
            )
        })?;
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
            Err(format!(
                "Не удалось переместить {} на место: {error}",
                staging.display()
            ))
        }
    }
}

fn read_version(plugin: &Path) -> Option<String> {
    let text = fs::read_to_string(plugin.join("version.txt")).ok()?;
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

fn count_translated_lines(text: &str) -> u32 {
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

fn foreign_entries(bepinex: &Path) -> Result<Vec<String>, String> {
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

fn remove_dir_if_exists(path: &Path) -> Result<bool, String> {
    if !path.exists() {
        return Ok(false);
    }
    fs::remove_dir_all(path)
        .map_err(|error| format!("Не удалось удалить {}: {error}", path.display()))?;
    Ok(true)
}

fn remove_file_if_exists(path: &Path) -> Result<bool, String> {
    if !path.is_file() {
        return Ok(false);
    }
    fs::remove_file(path)
        .map_err(|error| format!("Не удалось удалить {}: {error}", path.display()))?;
    Ok(true)
}

#[cfg(test)]
mod tests {
    use super::*;
    use crate::test_support::TestDir;

    fn make_game(dir: &TestDir) -> PathBuf {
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

    fn make_payload(dir: &TestDir, language: &str) -> PathBuf {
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

    #[test]
    fn installs_whitelisted_files_and_keeps_game_data_intact() {
        let dir = TestDir::new("install");
        let game = make_game(&dir);
        let payload = make_payload(&dir, "ru");
        let data_before = snapshot_dir(&game.join("Munchkin_Data"));
        // These payload entries must be ignored: only whitelisted paths are copied.
        fs::create_dir_all(payload.join("Munchkin_Data")).unwrap();
        fs::write(payload.join("Munchkin_Data").join("evil.txt"), b"EVIL").unwrap();
        fs::write(payload.join("Munchkin.exe"), b"FAKE-EXE").unwrap();

        let report = install_from_payload(&game, &payload, "ru", false).expect("install ok");

        assert!(!report.dry_run);
        assert!(game
            .join("BepInEx")
            .join("core")
            .join("BepInEx.Core.dll")
            .is_file());
        assert!(game.join(plugin_rel()).join(PLUGIN_DLL).is_file());
        assert_eq!(
            fs::read_to_string(game.join(plugin_rel()).join("languages").join("ru.txt")).unwrap(),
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

        let status = status_for(&game, Some("ru"));
        assert!(status.installed);
        assert_eq!(status.language.as_deref(), Some("ru"));
        assert_eq!(status.installed_languages, vec!["ru".to_string()]);
        assert_eq!(status.translated_lines, 2);
        assert_eq!(status.total_lines, TOTAL_LINES);
    }

    #[test]
    fn install_does_not_copy_foreign_plugins_from_payload() {
        let dir = TestDir::new("foreign-payload");
        let game = make_game(&dir);
        let payload = make_payload(&dir, "ru");
        let foreign = payload.join("BepInEx").join("plugins").join("OtherMod");
        fs::create_dir_all(&foreign).unwrap();
        fs::write(foreign.join("Other.dll"), b"OTHER").unwrap();

        let report = install_from_payload(&game, &payload, "ru", false).unwrap();

        assert!(!game
            .join("BepInEx")
            .join("plugins")
            .join("OtherMod")
            .exists());
        assert!(report.skipped.iter().any(|item| item.contains("OtherMod")));
    }

    #[test]
    fn dry_run_reports_plan_without_writing() {
        let dir = TestDir::new("dry");
        let game = make_game(&dir);
        let payload = make_payload(&dir, "ru");

        let report = install_from_payload(&game, &payload, "ru", true).expect("plan ok");

        assert!(report.dry_run);
        assert!(!game.join("BepInEx").exists());
        assert!(report.log.iter().any(|line| line.contains("dry-run")));
    }

    #[test]
    fn install_rejects_missing_language_file() {
        let dir = TestDir::new("lang");
        let game = make_game(&dir);
        let payload = make_payload(&dir, "ru");

        let error = install_from_payload(&game, &payload, "de", false).unwrap_err();
        assert!(error.contains("languages/de.txt"));
    }

    #[test]
    fn install_rejects_payload_without_plugin_dll() {
        let dir = TestDir::new("nodll");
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
        assert!(error.contains(PLUGIN_DLL));
        assert!(!game.join("BepInEx").exists());
    }

    #[test]
    fn install_rejects_non_game_folder() {
        let dir = TestDir::new("notgame");
        let game = dir.child("random");
        fs::create_dir_all(&game).unwrap();
        let payload = make_payload(&dir, "ru");

        let error = install_from_payload(&game, &payload, "ru", false).unwrap_err();
        assert!(error.contains("Munchkin.exe"));
    }

    #[test]
    fn reinstall_replaces_plugin_folder() {
        let dir = TestDir::new("reinstall");
        let game = make_game(&dir);
        let payload = make_payload(&dir, "ru");
        install_from_payload(&game, &payload, "ru", false).unwrap();
        fs::write(game.join(plugin_rel()).join("stale.txt"), b"STALE").unwrap();

        install_from_payload(&game, &payload, "ru", false).unwrap();
        assert!(!game.join(plugin_rel()).join("stale.txt").exists());
        assert!(game.join(plugin_rel()).join(PLUGIN_DLL).is_file());
    }

    #[test]
    fn uninstall_removes_only_our_folder() {
        let dir = TestDir::new("uninstall");
        let game = make_game(&dir);
        let payload = make_payload(&dir, "ru");
        install_from_payload(&game, &payload, "ru", false).unwrap();
        let other = game.join("BepInEx").join("plugins").join("OtherMod");
        fs::create_dir_all(&other).unwrap();
        fs::write(other.join("Other.dll"), b"OTHER").unwrap();

        let report = uninstall_from(&game, false).expect("uninstall ok");

        assert!(!game.join(plugin_rel()).exists());
        assert!(other.join("Other.dll").is_file());
        assert!(game.join("BepInEx").is_dir());
        assert!(game.join("winhttp.dll").is_file());
        assert!(report.kept.iter().any(|item| item == "BepInEx"));
        assert_eq!(fs::read(game.join("Munchkin.exe")).unwrap(), b"GAME-EXE");
        assert!(!status_for(&game, None).installed);
    }

    #[test]
    fn purge_refuses_when_other_plugins_exist() {
        let dir = TestDir::new("purge-other");
        let game = make_game(&dir);
        let payload = make_payload(&dir, "ru");
        install_from_payload(&game, &payload, "ru", false).unwrap();
        let other = game.join("BepInEx").join("plugins").join("OtherMod");
        fs::create_dir_all(&other).unwrap();
        let patcher = game.join("BepInEx").join("patchers").join("OtherPatcher");
        fs::create_dir_all(&patcher).unwrap();

        let error = uninstall_from(&game, true).unwrap_err();
        assert!(error.contains("OtherMod"));
        assert!(error.contains("patchers/OtherPatcher"));
        assert!(game.join(plugin_rel()).join(PLUGIN_DLL).is_file());
        assert!(game.join("BepInEx").is_dir());
    }

    #[test]
    fn purge_removes_bepinex_when_it_is_ours_alone() {
        let dir = TestDir::new("purge");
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
        let dir = TestDir::new("clean");
        let game = make_game(&dir);
        let status = status_for(&game, Some("ru"));
        assert!(!status.installed);
        assert!(status.language.is_none());
        assert!(status.installed_languages.is_empty());
        assert_eq!(status.translated_lines, 0);
    }

    #[test]
    fn status_reads_version_file() {
        let dir = TestDir::new("version");
        let game = make_game(&dir);
        let plugin = game.join(plugin_rel());
        fs::create_dir_all(&plugin).unwrap();
        fs::write(plugin.join(PLUGIN_DLL), b"dll").unwrap();
        fs::write(plugin.join("version.txt"), b"0.1.0\n").unwrap();

        let status = status_for(&game, None);
        assert_eq!(status.mod_version.as_deref(), Some("0.1.0"));
    }

    #[test]
    fn status_marks_runtime_loaded_from_log() {
        let dir = TestDir::new("log");
        let game = make_game(&dir);
        let plugin = game.join(plugin_rel());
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
        let dir = TestDir::new("per-language");
        let game = make_game(&dir);
        let payload = make_payload(&dir, "ru");
        install_from_payload(&game, &payload, "ru", false).unwrap();
        fs::write(
            game.join(plugin_rel()).join("languages").join("de.txt"),
            "a=eins\r\nb=zwei\r\nc=drei\r\n".as_bytes(),
        )
        .unwrap();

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

        // Without a request the first installed language wins; no locale is preferred.
        let auto = status_for(&game, None);
        assert_eq!(auto.language.as_deref(), Some("de"));

        // A requested language with no file falls back to what is installed.
        let missing = status_for(&game, Some("ja"));
        assert_eq!(missing.language.as_deref(), Some("de"));
    }
}
