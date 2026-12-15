//! `--selftest`: full detect -> install -> verify -> update -> verify ->
//! uninstall cycle on a temporary fake game folder (never touches the real
//! installation or the network).

use crate::archive::create_archive_from_dir;
use crate::download::Downloader;
use crate::error::{ErrorCode, ManagerError, Result};
use crate::install::{
    InstallOptions, PLUGIN_DLL, install_from_payload, read_configured_language,
    read_install_manifest, status_for, uninstall_from, uninstall_with_options, verify_mod,
};
use crate::manager::{ReleaseSource, fetch_manifest, install_release, prepare_payload};
use crate::manifest::{
    MANIFEST_SCHEMA_VERSION, MainArchive, ManagerInfo, Manifest, ManifestLanguage,
};
use crate::sha256::sha256_file;
use crate::steam::{GAME_APP_ID, GAME_DIR_NAME, find_game_in_libraries, read_build_id};
use crate::util::TempDir;
use serde::{Deserialize, Serialize};
use std::collections::HashMap;
use std::fs;
use std::path::Path;
use std::sync::Mutex;

#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct SelftestReport {
    pub ok: bool,
    pub steps: Vec<String>,
    pub game_dir: String,
    pub install_tag: String,
    pub verify_ok: bool,
    pub update_tag: String,
    pub data_untouched: bool,
}

struct LocalDownloader {
    texts: Mutex<HashMap<String, String>>,
    files: Mutex<HashMap<String, Vec<u8>>>,
}

impl Downloader for LocalDownloader {
    fn fetch_attempt(
        &self,
        url: &str,
        part: &Path,
        resume_from: u64,
        _expected_size: u64,
        progress: &mut dyn FnMut(u64, u64),
    ) -> Result<()> {
        let bytes = self
            .files
            .lock()
            .unwrap()
            .get(url)
            .cloned()
            .ok_or_else(|| ManagerError::new(ErrorCode::DownloadFailed, "missing selftest file"))?;
        let mut existing = if resume_from > 0 {
            fs::read(part).unwrap_or_default()
        } else {
            Vec::new()
        };
        let start = resume_from as usize;
        existing.extend_from_slice(bytes.get(start..).unwrap_or(&[]));
        if let Some(parent) = part.parent() {
            fs::create_dir_all(parent)
                .map_err(|error| ManagerError::io("create", parent, &error))?;
        }
        fs::write(part, &existing).map_err(|error| ManagerError::io("write", part, &error))?;
        progress(bytes.len() as u64, bytes.len() as u64);
        Ok(())
    }

    fn fetch_text(&self, url: &str) -> Result<String> {
        self.texts
            .lock()
            .unwrap()
            .get(url)
            .cloned()
            .ok_or_else(|| ManagerError::new(ErrorCode::NetworkError, "missing selftest text"))
    }
}

fn write(root: &Path, rel: &str, content: &[u8]) {
    let path = root.join(rel);
    if let Some(parent) = path.parent() {
        fs::create_dir_all(parent).unwrap();
    }
    fs::write(path, content).unwrap();
}

fn make_payload(root: &Path, version: &str) {
    let plugin = "BepInEx/plugins/MunchkinMultilang";
    write(root, "BepInEx/core/BepInEx.Core.dll", b"CORE");
    if version == "1" {
        write(root, "BepInEx/core/old-only.dll", b"OLD");
    }
    write(root, "dotnet/System.Runtime.dll", b"DOTNET");
    write(root, "winhttp.dll", b"DOORSTOP");
    write(root, "doorstop_config.ini", b"[General]\nenabled=true\n");
    write(
        root,
        &format!("{plugin}/{PLUGIN_DLL}"),
        format!("DLL-{version}").as_bytes(),
    );
    write(root, &format!("{plugin}/fonts/Alegreya.ttf"), b"FONT");
    write(
        root,
        &format!("{plugin}/languages/ru.txt"),
        format!("#_=_\nhello=privet-{version}\nbye=poka\n").as_bytes(),
    );
    write(
        root,
        &format!("{plugin}/languages/de.txt"),
        b"hello=hallo\n",
    );
    if version == "2" {
        write(
            root,
            &format!("{plugin}/languages/pl.txt"),
            b"hello=czesc\n",
        );
    }
    write(root, "LICENSE", b"MIT");
}

#[allow(clippy::type_complexity)]
fn manifest_for(tag: &str, archive: &Path, langs: &[&str]) -> Manifest {
    let size = fs::metadata(archive).unwrap().len();
    let sha256 = sha256_file(archive).unwrap();
    Manifest {
        schema_version: MANIFEST_SCHEMA_VERSION,
        tag: tag.to_string(),
        game_build_min: "22202510".to_string(),
        game_build_max: "22202510".to_string(),
        main_archive: MainArchive {
            url: format!("releases/download/{tag}/main.7z"),
            size,
            sha256,
        },
        manager: ManagerInfo {
            asset: format!("MunchkinMultilang-Manager-{tag}.exe"),
            version: crate::manifest::semver_from_tag(tag).unwrap(),
        },
        languages: langs
            .iter()
            .map(|code| ManifestLanguage {
                code: (*code).to_string(),
                lines: 3,
                translated: 2,
                sha256: None,
                font_coverage: None,
            })
            .collect(),
        notes: "selftest release".to_string(),
    }
}

fn snapshot(root: &Path) -> Vec<(String, Vec<u8>)> {
    fn walk(base: &Path, dir: &Path, out: &mut Vec<(String, Vec<u8>)>) {
        if let Ok(entries) = fs::read_dir(dir) {
            for entry in entries.flatten() {
                let path = entry.path();
                if path.is_dir() {
                    walk(base, &path, out);
                } else if let Ok(rel) = path.strip_prefix(base) {
                    out.push((
                        rel.to_string_lossy().to_string(),
                        fs::read(&path).unwrap_or_default(),
                    ));
                }
            }
        }
    }
    let mut out = Vec::new();
    walk(root, root, &mut out);
    out.sort();
    out
}

/// Run the full self-test cycle on a temporary directory.
pub fn run_selftest() -> Result<SelftestReport> {
    let temp = TempDir::new("selftest");
    let root = temp.path();
    let mut steps = Vec::new();

    // Fake Steam library + game folder.
    let library = root.join("library");
    let game = library.join("steamapps").join("common").join(GAME_DIR_NAME);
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
    fs::write(
        library
            .join("steamapps")
            .join(format!("appmanifest_{GAME_APP_ID}.acf")),
        b"\"AppState\" { \"buildid\" \"22202510\" }",
    )
    .unwrap();
    let data_before = snapshot(&game.join("Munchkin_Data"));

    let detected = find_game_in_libraries(vec![library.clone()]);
    if detected.as_deref() != Some(game.as_path()) {
        return Err(ManagerError::new(
            ErrorCode::GameNotFound,
            "selftest: game detection failed",
        ));
    }
    let build = read_build_id(&game);
    if build.as_deref() != Some("22202510") {
        return Err(ManagerError::new(
            ErrorCode::InvalidArgument,
            "selftest: buildid was not read",
        ));
    }
    steps.push("detect: found game, buildid 22202510".to_string());

    // Two payloads -> two real 7z archives.
    let payload1 = root.join("payload-src-1");
    make_payload(&payload1, "1");
    let archive1 = root.join("releases").join("main1.7z");
    create_archive_from_dir(&payload1, &archive1, "")?;
    let tag1 = "v2026.12.15-1400";
    let manifest1 = manifest_for(tag1, &archive1, &["ru", "de"]);

    let payload2 = root.join("payload-src-2");
    make_payload(&payload2, "2");
    let archive2 = root.join("releases").join("main2.7z");
    create_archive_from_dir(&payload2, &archive2, "")?;
    let tag2 = "v2026.12.15-1500";
    let manifest2 = manifest_for(tag2, &archive2, &["ru", "de", "pl"]);

    let source = ReleaseSource {
        repo: "selftest/local".to_string(),
        base_url: "https://selftest.local".to_string(),
    };
    let cache_root = root.join("cache");
    let downloader = LocalDownloader {
        texts: Mutex::new(HashMap::from([(
            source.primary_manifest_url(),
            manifest1.to_json_pretty(),
        )])),
        files: Mutex::new(HashMap::from([
            (
                source.asset_url(&manifest1.main_archive.url),
                fs::read(&archive1).unwrap(),
            ),
            (
                source.asset_url(&manifest2.main_archive.url),
                fs::read(&archive2).unwrap(),
            ),
        ])),
    };

    // Fetch manifest + install v1 from the mock release.
    let fetched = fetch_manifest(&downloader, &source, &cache_root)?;
    if fetched.manifest.tag != tag1 {
        return Err(ManagerError::new(
            ErrorCode::ManifestInvalid,
            "selftest: fetched manifest tag mismatch",
        ));
    }
    let prepared = prepare_payload(
        &downloader,
        &fetched.manifest,
        &source,
        &cache_root,
        &mut |_| {},
    )?;
    steps.push(format!(
        "extract: payload cached at {} (cached={})",
        prepared.dir, prepared.cached
    ));
    let installed = install_release(
        &downloader,
        &source,
        &cache_root,
        &game,
        &fetched.manifest,
        "ru",
        &InstallOptions::default(),
        &mut |_| {},
    )?;
    if installed.tag.as_deref() != Some(tag1) {
        return Err(ManagerError::new(
            ErrorCode::Io,
            "selftest: install report tag mismatch",
        ));
    }
    steps.push(format!("install: {} files copied", installed.copied.len()));

    let install_manifest_json =
        fs::read_to_string(game.join("BepInEx/plugins/MunchkinMultilang/install-manifest.json"))
            .map_err(|error| ManagerError::io("read install manifest", &game, &error))?;
    let parsed: serde_json::Value = serde_json::from_str(&install_manifest_json)
        .map_err(|error| ManagerError::new(ErrorCode::InstallManifestInvalid, error.to_string()))?;
    if parsed.get("schemaVersion").and_then(|v| v.as_u64()) != Some(1)
        || parsed
            .get("files")
            .and_then(|v| v.as_array())
            .is_none_or(|files| files.is_empty())
    {
        return Err(ManagerError::new(
            ErrorCode::InstallManifestInvalid,
            "selftest: install-manifest.json v1 validation failed",
        ));
    }
    if read_configured_language(&game).as_deref() != Some("ru") {
        return Err(ManagerError::new(
            ErrorCode::Io,
            "selftest: General.Language was not written",
        ));
    }
    let verify1 = verify_mod(&game)?;
    if !verify1.ok {
        return Err(ManagerError::new(
            ErrorCode::HashMismatch,
            "selftest: verify after install failed",
        ));
    }
    steps.push(format!("verify: ok ({} files)", verify1.checked));

    // Update to v2: dry-run first, then the real update.
    let dry = install_release(
        &downloader,
        &source,
        &cache_root,
        &game,
        &manifest2,
        "ru",
        &InstallOptions {
            dry_run: true,
            ..InstallOptions::default()
        },
        &mut |_| {},
    )?;
    if !dry.dry_run || status_for(&game, None).mod_tag.as_deref() != Some(tag1) {
        return Err(ManagerError::new(
            ErrorCode::Io,
            "selftest: dry-run modified the installation",
        ));
    }
    steps.push("dry-run: update plan computed without changes".to_string());

    let updated = install_release(
        &downloader,
        &source,
        &cache_root,
        &game,
        &manifest2,
        "ru",
        &InstallOptions::default(),
        &mut |_| {},
    )?;
    if updated.tag.as_deref() != Some(tag2) {
        return Err(ManagerError::new(
            ErrorCode::Io,
            "selftest: update tag mismatch",
        ));
    }
    if game.join("BepInEx/core/old-only.dll").exists() {
        return Err(ManagerError::new(
            ErrorCode::Io,
            "selftest: stale file was not removed on update",
        ));
    }
    if !updated
        .updated
        .iter()
        .any(|path| path.ends_with(PLUGIN_DLL))
    {
        return Err(ManagerError::new(
            ErrorCode::Io,
            "selftest: plugin DLL was not reported as updated",
        ));
    }
    let verify2 = verify_mod(&game)?;
    if !verify2.ok || verify2.tag.as_deref() != Some(tag2) {
        return Err(ManagerError::new(
            ErrorCode::HashMismatch,
            "selftest: verify after update failed",
        ));
    }
    let status2 = status_for(&game, Some("ru"));
    if status2.installed_languages != vec!["de", "pl", "ru"]
        || status2.mod_tag.as_deref() != Some(tag2)
    {
        return Err(ManagerError::new(
            ErrorCode::Io,
            "selftest: status after update is wrong",
        ));
    }
    steps.push(format!(
        "update: {} updated, {} added, {} removed; verify ok",
        updated.updated.len(),
        updated.copied.len(),
        updated.removed.len()
    ));

    // Verify detects tampering and uninstall dry-run leaves files intact.
    fs::write(
        game.join("BepInEx/plugins/MunchkinMultilang/languages/ru.txt"),
        b"tampered",
    )
    .unwrap();
    let broken = verify_mod(&game)?;
    if broken.ok || broken.modified.is_empty() {
        return Err(ManagerError::new(
            ErrorCode::HashMismatch,
            "selftest: verify did not report tampering",
        ));
    }
    steps.push("verify: tampering detected".to_string());

    // Uninstall (keep BepInEx) then purge.
    let uninstall_dry = uninstall_with_options(&game, false, true)?;
    if !uninstall_dry.dry_run || !game.join("BepInEx/plugins/MunchkinMultilang").exists() {
        return Err(ManagerError::new(
            ErrorCode::Io,
            "selftest: uninstall dry-run modified the installation",
        ));
    }
    let removed = uninstall_from(&game, false)?;
    if game.join("BepInEx/plugins/MunchkinMultilang").exists()
        || !removed.kept.iter().any(|x| x == "BepInEx")
    {
        return Err(ManagerError::new(
            ErrorCode::Io,
            "selftest: uninstall did not remove only our folder",
        ));
    }
    if verify_mod(&game).map(|r| r.ok).unwrap_or(false) {
        return Err(ManagerError::new(
            ErrorCode::Io,
            "selftest: verify still succeeds after uninstall",
        ));
    }
    let purged = uninstall_from(&game, true)?;
    if game.join("BepInEx").exists()
        || game.join("dotnet").exists()
        || game.join("winhttp.dll").exists()
        || game.join("doorstop_config.ini").exists()
    {
        return Err(ManagerError::new(
            ErrorCode::Io,
            "selftest: purge left BepInEx/loader files",
        ));
    }
    let _ = purged;
    steps.push("uninstall: mod folder removed, then BepInEx purged".to_string());

    if fs::read(game.join("Munchkin.exe")).unwrap() != b"GAME-EXE"
        || snapshot(&game.join("Munchkin_Data")) != data_before
    {
        return Err(ManagerError::new(
            ErrorCode::Io,
            "selftest: game files or Munchkin_Data changed",
        ));
    }
    let install_manifest_after = read_install_manifest(&game)?;
    if install_manifest_after.is_some() {
        return Err(ManagerError::new(
            ErrorCode::Io,
            "selftest: install manifest survived uninstall",
        ));
    }
    steps.push("safety: Munchkin.exe and Munchkin_Data unchanged".to_string());

    // Simple direct local payload path (no manifest) as well.
    let local_payload = root.join("local-payload");
    make_payload(&local_payload, "1");
    install_from_payload(&game, &local_payload, "ru", false)?;
    if !verify_mod(&game)?.ok {
        return Err(ManagerError::new(
            ErrorCode::Io,
            "selftest: local payload install failed verification",
        ));
    }
    uninstall_from(&game, true)?;
    steps.push("offline payload: install + verify + purge ok".to_string());

    Ok(SelftestReport {
        ok: true,
        steps,
        game_dir: game.display().to_string(),
        install_tag: tag1.to_string(),
        verify_ok: verify2.ok,
        update_tag: tag2.to_string(),
        data_untouched: true,
    })
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn selftest_full_cycle_passes_on_temp_dir() {
        let report = run_selftest().expect("selftest");
        assert!(report.ok);
        assert!(report.verify_ok);
        assert!(report.steps.len() >= 8);
    }
}
