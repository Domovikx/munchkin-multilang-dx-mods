//! High-level release workflow: manifest fetch (direct + API fallback + cache),
//! update check, payload download/extract cache, remote install/update.

use crate::archive::extract_archive;
use crate::cache::{
    archive_path_for, ensure_cache_root, is_payload_ready, mark_payload_ready, payload_cache_dir,
    read_manifest_cache, write_manifest_cache,
};
use crate::download::{Downloader, download_verified};
use crate::error::{ErrorCode, ManagerError, Result};
use crate::install::{InstallOptions, InstallReport, install_with_options, read_install_manifest};
use crate::manifest::{
    BuildStatus, MANIFEST_NAME, Manifest, join_url, parse_manifest, semver_from_tag,
};
use crate::progress::ProgressEvent;
use crate::sha256::sha256_file;
use crate::steam::{looks_like_game_dir, read_build_id};
use crate::util::{path_lock, write_file_atomic};
use serde::{Deserialize, Serialize};
use std::fs;
use std::path::Path;

pub const DEFAULT_REPO: &str = "Domovikx/munchkin-multilang-dx-mods";

/// Repository coordinates and base URL for release assets.
#[derive(Debug, Clone, PartialEq, Eq)]
pub struct ReleaseSource {
    pub repo: String,
    pub base_url: String,
}

impl ReleaseSource {
    pub fn for_repo(repo: impl Into<String>) -> Self {
        let repo = repo.into();
        let base_url = format!("https://github.com/{repo}");
        Self { repo, base_url }
    }

    /// Default source; overridable with `MLX_RELEASE_REPO` / `MLX_RELEASE_BASE_URL`.
    pub fn from_env() -> Self {
        let repo = std::env::var("MLX_RELEASE_REPO")
            .ok()
            .filter(|value| !value.trim().is_empty())
            .unwrap_or_else(|| DEFAULT_REPO.to_string());
        if let Ok(base) = std::env::var("MLX_RELEASE_BASE_URL") {
            let trimmed = base.trim().trim_end_matches('/');
            if !trimmed.is_empty() {
                return Self {
                    repo,
                    base_url: trimmed.to_string(),
                };
            }
        }
        Self::for_repo(repo)
    }

    pub fn primary_manifest_url(&self) -> String {
        join_url(&self.base_url, "releases/latest/download/manifest.json")
    }

    pub fn api_release_url(&self) -> String {
        format!("https://api.github.com/repos/{}/releases/latest", self.repo)
    }

    pub fn asset_url(&self, relative: &str) -> String {
        join_url(&self.base_url, relative)
    }
}

#[derive(Debug, Clone, Copy, PartialEq, Eq, Serialize, Deserialize)]
#[serde(rename_all = "snake_case")]
pub enum ManifestOrigin {
    Direct,
    Api,
    Cache,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct ManifestFetch {
    pub manifest: Manifest,
    pub origin: ManifestOrigin,
    pub warning: Option<String>,
}

/// Extract `manifest.json` asset URL from a GitHub release JSON payload.
pub fn github_release_manifest_url(body: &str) -> Option<String> {
    let value: serde_json::Value = serde_json::from_str(body).ok()?;
    let assets = value.get("assets")?.as_array()?;
    for asset in assets {
        if asset.get("name").and_then(|v| v.as_str()) == Some(MANIFEST_NAME) {
            if let Some(url) = asset.get("browser_download_url").and_then(|v| v.as_str()) {
                return Some(url.to_string());
            }
        }
    }
    None
}

/// Fetch the latest manifest: primary `/releases/latest/download/manifest.json`,
/// fallback GitHub API release lookup, then the cached manifest (offline).
pub fn fetch_manifest(
    downloader: &dyn Downloader,
    source: &ReleaseSource,
    cache_root: &Path,
) -> Result<ManifestFetch> {
    let primary_url = source.primary_manifest_url();
    match downloader
        .fetch_text(&primary_url)
        .and_then(|text| parse_manifest(&text))
    {
        Ok(manifest) => {
            let _ = write_manifest_cache(cache_root, &manifest);
            Ok(ManifestFetch {
                manifest,
                origin: ManifestOrigin::Direct,
                warning: None,
            })
        }
        // A reachable but broken manifest is a hard error — never mask it with
        // API/cache fallbacks.
        Err(error) if error.code == ErrorCode::ManifestInvalid => Err(error),
        Err(primary_error) => {
            // API fallback: find the manifest asset URL in the latest release.
            let api_manifest = downloader
                .fetch_text(&source.api_release_url())
                .ok()
                .and_then(|body| github_release_manifest_url(&body))
                .and_then(|asset_url| downloader.fetch_text(&asset_url).ok())
                .and_then(|text| parse_manifest(&text).ok());
            if let Some(manifest) = api_manifest {
                let _ = write_manifest_cache(cache_root, &manifest);
                Ok(ManifestFetch {
                    manifest,
                    origin: ManifestOrigin::Api,
                    warning: None,
                })
            } else if let Some(manifest) = read_manifest_cache(cache_root) {
                Ok(ManifestFetch {
                    manifest,
                    origin: ManifestOrigin::Cache,
                    warning: Some(
                        "GitHub is unreachable; using the cached release manifest".to_string(),
                    ),
                })
            } else {
                Err(primary_error)
            }
        }
    }
}

#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct UpdateCheck {
    pub manifest: Manifest,
    pub origin: ManifestOrigin,
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub warning: Option<String>,
    pub installed: bool,
    pub installed_tag: Option<String>,
    pub update_available: bool,
    pub build_status: BuildStatus,
    pub game_build_id: Option<String>,
}

/// Fetch the latest manifest and compare it with the local installation.
pub fn check_update(
    downloader: &dyn Downloader,
    source: &ReleaseSource,
    cache_root: &Path,
    game_dir: Option<&Path>,
) -> Result<UpdateCheck> {
    let fetched = fetch_manifest(downloader, source, cache_root)?;
    let installed_manifest = game_dir.and_then(|dir| read_install_manifest(dir).ok().flatten());
    let installed = game_dir
        .map(|dir| {
            crate::install::plugin_dir(dir)
                .join(crate::install::PLUGIN_DLL)
                .is_file()
        })
        .unwrap_or(false);
    let installed_tag = installed_manifest.map(|manifest| manifest.tag);
    let update_available =
        installed && installed_tag.as_deref() != Some(fetched.manifest.tag.as_str());
    let game_build_id = game_dir.and_then(read_build_id);
    let build_status = fetched.manifest.build_status(game_build_id.as_deref());
    Ok(UpdateCheck {
        manifest: fetched.manifest,
        origin: fetched.origin,
        warning: fetched.warning,
        installed,
        installed_tag,
        update_available,
        build_status,
        game_build_id,
    })
}

#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct PreparedPayload {
    pub dir: String,
    pub tag: String,
    pub cached: bool,
    pub downloaded: bool,
    pub archive_url: String,
}

/// Ensure the payload for `manifest.tag` is available in the cache. Reuses a
/// previously verified/extracted payload without touching the network.
pub fn prepare_payload(
    downloader: &dyn Downloader,
    manifest: &Manifest,
    source: &ReleaseSource,
    cache_root: &Path,
    progress: &mut dyn FnMut(ProgressEvent),
) -> Result<PreparedPayload> {
    ensure_cache_root(cache_root)?;
    let tag = manifest.tag.as_str();
    let final_dir = payload_cache_dir(cache_root, tag)?;
    // Serialize payload preparation per tag: concurrent prepare/update calls
    // wait and then reuse the extracted payload instead of racing on the same
    // archive, staging directory and final payload directory.
    let payload_lock = path_lock(&final_dir);
    let _guard = payload_lock
        .lock()
        .unwrap_or_else(|poisoned| poisoned.into_inner());
    let archive_url = source.asset_url(&manifest.main_archive.url);
    if is_payload_ready(cache_root, tag, &manifest.main_archive.sha256) {
        return Ok(PreparedPayload {
            dir: final_dir.display().to_string(),
            tag: tag.to_string(),
            cached: true,
            downloaded: false,
            archive_url,
        });
    }

    let archive_path = archive_path_for(cache_root, tag)?;
    let archive_existed = archive_path.is_file();
    progress(ProgressEvent::new(
        "download",
        0,
        manifest.main_archive.size,
    ));
    download_verified(
        downloader,
        &archive_url,
        &archive_path,
        manifest.main_archive.size,
        &manifest.main_archive.sha256,
        &mut |done, total| {
            progress(
                ProgressEvent::new("download", done, total)
                    .with_message(format!("downloading {tag}")),
            );
        },
    )?;

    // Verify again even when the archive was cached (protects against a
    // truncated file left over from an earlier run).
    let archive_size = fs::metadata(&archive_path)
        .map_err(|error| ManagerError::io("stat", &archive_path, &error))?
        .len();
    if archive_size != manifest.main_archive.size {
        return Err(ManagerError::new(
            ErrorCode::SizeMismatch,
            format!(
                "archive size {archive_size} does not match manifest {}",
                manifest.main_archive.size
            ),
        ));
    }
    let archive_sha = sha256_file(&archive_path)?;
    if archive_sha != manifest.main_archive.sha256 {
        return Err(ManagerError::new(
            ErrorCode::HashMismatch,
            "archive sha256 does not match manifest",
        ));
    }

    let staging = cache_root.join(format!(
        "payload-{tag}.extract-{}-{}",
        std::process::id(),
        std::time::SystemTime::now()
            .duration_since(std::time::UNIX_EPOCH)
            .map(|duration| duration.subsec_nanos())
            .unwrap_or(0)
    ));
    progress(ProgressEvent::new("extract", 0, 1));
    let extract_result = extract_archive(&archive_path, &staging, &mut |done, total| {
        progress(
            ProgressEvent::new("extract", done, total).with_message(format!("extracting {tag}")),
        );
    });
    if let Err(error) = extract_result {
        let _ = fs::remove_dir_all(&staging);
        return Err(error);
    }
    if final_dir.exists() {
        if let Err(error) = fs::remove_dir_all(&final_dir) {
            let _ = fs::remove_dir_all(&staging);
            return Err(ManagerError::io("clean", &final_dir, &error));
        }
    }
    if let Err(error) = fs::rename(&staging, &final_dir) {
        let _ = fs::remove_dir_all(&staging);
        return Err(ManagerError::io("move", &final_dir, &error));
    }
    mark_payload_ready(cache_root, tag, &manifest.main_archive.sha256)?;
    progress(ProgressEvent::new("extract", 1, 1));
    Ok(PreparedPayload {
        dir: final_dir.display().to_string(),
        tag: tag.to_string(),
        cached: false,
        downloaded: !archive_existed,
        archive_url,
    })
}

/// Install/update from a release manifest: checks language/build, acquires the
/// cached/downloaded payload and installs it.
#[allow(clippy::too_many_arguments)]
pub fn install_release(
    downloader: &dyn Downloader,
    source: &ReleaseSource,
    cache_root: &Path,
    game_dir: &Path,
    manifest: &Manifest,
    language: &str,
    options: &InstallOptions,
    progress: &mut dyn FnMut(ProgressEvent),
) -> Result<InstallReport> {
    // Serialize installs/updates per game folder so two operations cannot
    // interleave file replacement on the same game directory.
    let game_lock = path_lock(game_dir);
    let _guard = game_lock
        .lock()
        .unwrap_or_else(|poisoned| poisoned.into_inner());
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
    crate::install::validate_language(language)?;
    if !crate::install::is_auto_language(language) && !manifest.has_language(language) {
        return Err(ManagerError::new(
            ErrorCode::MissingLanguage,
            format!(
                "language {language} is not available in release {}",
                manifest.tag
            ),
        )
        .detail(format!("languages/{language}.txt")));
    }
    let build_id = read_build_id(game_dir);
    if manifest.build_status(build_id.as_deref()) == BuildStatus::Incompatible
        && !options.force_incompatible
    {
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
    let prepared = prepare_payload(downloader, manifest, source, cache_root, progress)?;
    let install_options = InstallOptions {
        dry_run: options.dry_run,
        manifest: Some(manifest.clone()),
        force_incompatible: options.force_incompatible,
        tag: Some(options.tag.clone().unwrap_or_else(|| manifest.tag.clone())),
    };
    install_with_options(
        game_dir,
        Path::new(&prepared.dir),
        language,
        &install_options,
        progress,
    )
}

/// Load an offline payload directory: if `manifest` is not explicitly provided,
/// look for `manifest.json` inside the payload folder or its parent.
pub fn read_offline_manifest(payload_dir: &Path) -> Option<Manifest> {
    let candidates = [
        payload_dir.join(MANIFEST_NAME),
        payload_dir
            .parent()
            .map(|parent| parent.join(MANIFEST_NAME))
            .unwrap_or_default(),
    ];
    for candidate in candidates {
        if candidate.is_file() {
            if let Ok(text) = fs::read_to_string(&candidate) {
                if let Ok(manifest) = parse_manifest(&text) {
                    return Some(manifest);
                }
            }
        }
    }
    None
}

/// Convenience helper used by CLI/Tauri: read tag/version of a manifest.
pub fn manifest_version(manifest: &Manifest) -> String {
    semver_from_tag(&manifest.tag).unwrap_or_else(|| manifest.manager.version.clone())
}

/// Write a manifest file (used by selftest/CLI tooling).
pub fn write_manifest_file(path: &Path, manifest: &Manifest) -> Result<()> {
    write_file_atomic(path, format!("{}\n", manifest.to_json_pretty()).as_bytes())
}

#[cfg(test)]
mod tests {
    use super::*;
    use crate::archive::create_archive_from_dir;
    use crate::cache::read_manifest_cache;
    use crate::testing::{MockHttp, manifest_for};
    use crate::util::TempDir;

    fn sample_source() -> ReleaseSource {
        ReleaseSource {
            repo: "owner/repo".to_string(),
            base_url: "https://example.test/owner/repo".to_string(),
        }
    }

    fn build_payload_fixture(dir: &TempDir, tag: &str) -> (Manifest, Vec<u8>) {
        let payload = dir.child("payload-src");
        fs::create_dir_all(payload.join("BepInEx/core")).unwrap();
        fs::create_dir_all(payload.join("BepInEx/plugins/MunchkinMultilang/languages")).unwrap();
        fs::create_dir_all(payload.join("dotnet")).unwrap();
        fs::write(payload.join("BepInEx/core/BepInEx.Core.dll"), b"CORE").unwrap();
        fs::write(
            payload.join("BepInEx/plugins/MunchkinMultilang/MunchkinMultilang.dll"),
            b"DLL",
        )
        .unwrap();
        fs::write(
            payload.join("BepInEx/plugins/MunchkinMultilang/languages/ru.txt"),
            b"a=b\n",
        )
        .unwrap();
        fs::write(payload.join("dotnet/System.Runtime.dll"), b"DOTNET").unwrap();
        fs::write(payload.join("winhttp.dll"), b"DOORSTOP").unwrap();
        fs::write(payload.join("doorstop_config.ini"), b"[General]\n").unwrap();
        let archive = dir.child(&format!("{tag}.7z"));
        create_archive_from_dir(&payload, &archive, "").unwrap();
        let bytes = fs::read(&archive).unwrap();
        let manifest = manifest_for(tag, &bytes, &["ru"]);
        (manifest, bytes)
    }

    #[test]
    fn fetch_manifest_direct_caches_and_reads_cache_offline() {
        let dir = TempDir::new("mgr-fetch");
        let source = sample_source();
        let (manifest, _) = build_payload_fixture(&dir, "v2026.12.15-1430");
        let mock =
            MockHttp::new().with_text(&source.primary_manifest_url(), &manifest.to_json_pretty());
        let cache_root = dir.child("cache");
        let fetched = fetch_manifest(&mock, &source, &cache_root).unwrap();
        assert_eq!(fetched.origin, ManifestOrigin::Direct);
        assert_eq!(fetched.manifest.tag, "v2026.12.15-1430");
        assert_eq!(
            read_manifest_cache(&cache_root).map(|m| m.tag),
            Some(manifest.tag.clone())
        );

        // Now the network is completely down -> cached fallback with warning.
        let offline = MockHttp::new().with_failing_url(&source.primary_manifest_url(), 5);
        // Make both primary and API fail deterministically.
        let offline = offline.with_failing_url(&source.api_release_url(), 5);
        let cached = fetch_manifest(&offline, &source, &cache_root).unwrap();
        assert_eq!(cached.origin, ManifestOrigin::Cache);
        assert!(cached.warning.is_some());
        assert_eq!(cached.manifest.tag, manifest.tag);
    }

    #[test]
    fn fetch_manifest_uses_api_fallback_and_reports_offline_without_cache() {
        let dir = TempDir::new("mgr-api");
        let source = sample_source();
        let (manifest, _) = build_payload_fixture(&dir, "v2026.12.15-1430");
        let asset_url = "https://example.test/api-asset/manifest.json";
        let api_body = serde_json::json!({
            "tag_name": "v2026.12.15-1430",
            "assets": [
                { "name": "manifest.json", "browser_download_url": asset_url }
            ]
        })
        .to_string();
        let mock = MockHttp::new()
            .with_text(asset_url, &manifest.to_json_pretty())
            .with_text(&source.api_release_url(), &api_body);
        let cache_root = dir.child("cache");
        let fetched = fetch_manifest(&mock, &source, &cache_root).unwrap();
        assert_eq!(fetched.origin, ManifestOrigin::Api);
        assert_eq!(fetched.manifest.tag, manifest.tag);
        assert_eq!(
            github_release_manifest_url(&api_body).as_deref(),
            Some(asset_url)
        );

        // No network and no cache -> network error.
        let empty_cache = dir.child("empty");
        let offline = MockHttp::new();
        let error = fetch_manifest(&offline, &source, &empty_cache).unwrap_err();
        assert_eq!(error.code, ErrorCode::NetworkError);
    }

    #[test]
    fn broken_primary_manifest_is_a_hard_error_even_with_cache() {
        let dir = TempDir::new("mgr-broken");
        let source = sample_source();
        let (manifest, _) = build_payload_fixture(&dir, "v2026.12.15-1430");
        let cache_root = dir.child("cache");
        write_manifest_cache(&cache_root, &manifest).unwrap();
        let broken = MockHttp::new().with_text(&source.primary_manifest_url(), "{not json");
        let error = fetch_manifest(&broken, &source, &cache_root).unwrap_err();
        assert_eq!(error.code, ErrorCode::ManifestInvalid);
    }

    #[test]
    fn prepare_payload_downloads_extracts_and_reuses_cache() {
        let dir = TempDir::new("mgr-payload");
        let source = sample_source();
        let (manifest, bytes) = build_payload_fixture(&dir, "v2026.12.15-1430");
        let archive_url = source.asset_url(&manifest.main_archive.url);
        let mock = MockHttp::new().with_file(&archive_url, &bytes);
        let cache_root = dir.child("cache");
        let mut events = Vec::new();
        let prepared = prepare_payload(&mock, &manifest, &source, &cache_root, &mut |event| {
            events.push(event.phase.clone())
        })
        .unwrap();
        assert!(!prepared.cached);
        assert!(
            Path::new(&prepared.dir)
                .join("BepInEx/core/BepInEx.Core.dll")
                .is_file()
        );
        assert!(events.iter().any(|phase| phase == "download"));
        assert!(events.iter().any(|phase| phase == "extract"));
        let calls_after_first = mock.calls();

        let cached = prepare_payload(&mock, &manifest, &source, &cache_root, &mut |_| {}).unwrap();
        assert!(cached.cached);
        assert_eq!(
            mock.calls(),
            calls_after_first,
            "cached payload must not hit the network"
        );
    }

    #[test]
    fn concurrent_prepare_payload_serializes_and_reuses_extracted_cache() {
        use std::sync::{Arc, Barrier};
        use std::time::Duration;

        struct SlowMock {
            inner: MockHttp,
        }

        impl Downloader for SlowMock {
            fn fetch_attempt(
                &self,
                url: &str,
                part: &Path,
                resume_from: u64,
                expected_size: u64,
                progress: &mut dyn FnMut(u64, u64),
            ) -> Result<()> {
                std::thread::sleep(Duration::from_millis(20));
                self.inner
                    .fetch_attempt(url, part, resume_from, expected_size, progress)
            }

            fn fetch_text(&self, url: &str) -> Result<String> {
                self.inner.fetch_text(url)
            }
        }

        let dir = TempDir::new("mgr-payload-race");
        let source = sample_source();
        let (manifest, bytes) = build_payload_fixture(&dir, "v2026.12.15-1430");
        let archive_url = source.asset_url(&manifest.main_archive.url);
        let mock = Arc::new(SlowMock {
            inner: MockHttp::new().with_file(&archive_url, &bytes),
        });
        let cache_root = dir.child("cache");
        let barrier = Arc::new(Barrier::new(2));
        let handles: Vec<_> = (0..2)
            .map(|_| {
                let mock = Arc::clone(&mock);
                let barrier = Arc::clone(&barrier);
                let source = source.clone();
                let manifest = manifest.clone();
                let cache_root = cache_root.clone();
                std::thread::spawn(move || {
                    barrier.wait();
                    prepare_payload(mock.as_ref(), &manifest, &source, &cache_root, &mut |_| {})
                })
            })
            .collect();
        let results: Vec<PreparedPayload> = handles
            .into_iter()
            .map(|handle| handle.join().expect("thread join").expect("prepare ok"))
            .collect();
        assert_eq!(mock.inner.calls(), 1, "archive must be downloaded once");
        assert_eq!(results.iter().filter(|item| item.cached).count(), 1);
        assert_eq!(results.iter().filter(|item| !item.cached).count(), 1);
        assert!(results.iter().all(|item| Path::new(&item.dir).is_dir()));
    }

    #[test]
    fn prepare_payload_hash_mismatch_aborts_before_extraction() {
        let dir = TempDir::new("mgr-hashfail");
        let source = sample_source();
        let (mut manifest, bytes) = build_payload_fixture(&dir, "v2026.12.15-1430");
        manifest.main_archive.sha256 = crate::sha256::sha256_bytes(b"different");
        let archive_url = source.asset_url(&manifest.main_archive.url);
        let mock = MockHttp::new().with_file(&archive_url, &bytes);
        let cache_root = dir.child("cache");
        let error =
            prepare_payload(&mock, &manifest, &source, &cache_root, &mut |_| {}).unwrap_err();
        assert_eq!(error.code, ErrorCode::HashMismatch);
        assert!(!cache_root.join("payload-v2026.12.15-1430").exists());
    }

    #[test]
    fn check_update_reports_update_available_and_build_status() {
        let dir = TempDir::new("mgr-check");
        let source = sample_source();
        let (manifest, _) = build_payload_fixture(&dir, "v2026.12.15-1430");
        let mock =
            MockHttp::new().with_text(&source.primary_manifest_url(), &manifest.to_json_pretty());
        let cache_root = dir.child("cache");

        // Fake library/game with a matching buildid and an older install tag.
        let library = dir.child("library");
        let game = library
            .join("steamapps")
            .join("common")
            .join(crate::steam::GAME_DIR_NAME);
        fs::create_dir_all(game.join("Munchkin_Data")).unwrap();
        fs::write(game.join("Munchkin.exe"), b"exe").unwrap();
        fs::write(
            library
                .join("steamapps")
                .join(format!("appmanifest_{}.acf", crate::steam::GAME_APP_ID)),
            r#""AppState" { "buildid" "22202510" }"#,
        )
        .unwrap();
        let check = check_update(&mock, &source, &cache_root, Some(&game)).unwrap();
        assert!(!check.installed);
        assert!(!check.update_available);
        assert_eq!(check.build_status, BuildStatus::Compatible);

        // Install (with an older tag) then check update -> available.
        let old_manifest = manifest_for("v2026.12.14-1200", b"abc", &["ru"]);
        // Build a matching archive just to install v1 files.
        let payload = dir.child("payload-old");
        fs::create_dir_all(payload.join("BepInEx/core")).unwrap();
        fs::create_dir_all(payload.join("BepInEx/plugins/MunchkinMultilang/languages")).unwrap();
        fs::create_dir_all(payload.join("dotnet")).unwrap();
        fs::write(payload.join("BepInEx/core/BepInEx.Core.dll"), b"CORE").unwrap();
        fs::write(
            payload.join("BepInEx/plugins/MunchkinMultilang/MunchkinMultilang.dll"),
            b"DLL",
        )
        .unwrap();
        fs::write(
            payload.join("BepInEx/plugins/MunchkinMultilang/languages/ru.txt"),
            b"a=b\n",
        )
        .unwrap();
        fs::write(payload.join("dotnet/System.Runtime.dll"), b"DOTNET").unwrap();
        fs::write(payload.join("winhttp.dll"), b"DOORSTOP").unwrap();
        fs::write(payload.join("doorstop_config.ini"), b"[General]\n").unwrap();
        install_with_options(
            &game,
            &payload,
            "ru",
            &InstallOptions {
                manifest: Some(old_manifest.clone()),
                tag: Some(old_manifest.tag.clone()),
                ..InstallOptions::default()
            },
            &mut |_| {},
        )
        .unwrap();
        let check = check_update(&mock, &source, &cache_root, Some(&game)).unwrap();
        assert!(check.installed);
        assert!(check.update_available);
        assert_eq!(check.installed_tag.as_deref(), Some("v2026.12.14-1200"));
        assert_eq!(check.manifest.tag, "v2026.12.15-1430");

        // Incompatible build id is reported.
        fs::write(
            library
                .join("steamapps")
                .join(format!("appmanifest_{}.acf", crate::steam::GAME_APP_ID)),
            r#""AppState" { "buildid" "99999999" }"#,
        )
        .unwrap();
        let check = check_update(&mock, &source, &cache_root, Some(&game)).unwrap();
        assert_eq!(check.build_status, BuildStatus::Incompatible);
    }

    #[test]
    fn read_offline_manifest_finds_file_next_to_payload() {
        let dir = TempDir::new("mgr-offline");
        let payload = dir.child("payload");
        fs::create_dir_all(&payload).unwrap();
        let (manifest, _) = build_payload_fixture(&dir, "v2026.12.15-1430");
        assert!(read_offline_manifest(&payload).is_none());
        write_manifest_file(&payload.join("manifest.json"), &manifest).unwrap();
        assert_eq!(read_offline_manifest(&payload).unwrap().tag, manifest.tag);
    }
}
