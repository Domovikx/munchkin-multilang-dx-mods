//! Test-only helpers shared by core unit tests (no network, no real game).

use crate::download::Downloader;
use crate::error::{ErrorCode, ManagerError, Result};
use crate::manifest::Manifest;
use std::collections::HashMap;
use std::fs;
use std::io::Write;
use std::path::Path;
use std::sync::Mutex;
use std::sync::atomic::{AtomicUsize, Ordering};

/// Scriptable downloader: serves text by URL and files by URL, with optional
/// failures and call counters. No real network calls.
#[derive(Default)]
pub struct MockHttp {
    pub texts: Mutex<HashMap<String, String>>,
    pub files: Mutex<HashMap<String, Vec<u8>>>,
    pub failing_urls: Mutex<HashMap<String, u32>>,
    pub calls: AtomicUsize,
    pub urls: Mutex<Vec<String>>,
    pub order: Mutex<Vec<String>>,
}

impl MockHttp {
    pub fn new() -> Self {
        Self::default()
    }

    pub fn with_text(self, url: &str, text: &str) -> Self {
        self.texts
            .lock()
            .unwrap()
            .insert(url.to_string(), text.to_string());
        self
    }

    pub fn with_file(self, url: &str, bytes: &[u8]) -> Self {
        self.files
            .lock()
            .unwrap()
            .insert(url.to_string(), bytes.to_vec());
        self
    }

    pub fn with_failing_url(self, url: &str, times: u32) -> Self {
        self.failing_urls
            .lock()
            .unwrap()
            .insert(url.to_string(), times);
        self
    }

    pub fn calls(&self) -> usize {
        self.calls.load(Ordering::SeqCst)
    }

    fn take_failure(&self, url: &str) -> bool {
        let mut map = self.failing_urls.lock().unwrap();
        if let Some(remaining) = map.get_mut(url) {
            if *remaining > 0 {
                *remaining -= 1;
                return true;
            }
        }
        false
    }
}

impl Downloader for MockHttp {
    fn fetch_attempt(
        &self,
        url: &str,
        part: &Path,
        resume_from: u64,
        _expected_size: u64,
        progress: &mut dyn FnMut(u64, u64),
    ) -> Result<()> {
        self.calls.fetch_add(1, Ordering::SeqCst);
        self.urls.lock().unwrap().push(url.to_string());
        self.order.lock().unwrap().push(format!("file:{url}"));
        if self.take_failure(url) {
            return Err(ManagerError::new(ErrorCode::DownloadFailed, "mock failure"));
        }
        let bytes = self
            .files
            .lock()
            .unwrap()
            .get(url)
            .cloned()
            .ok_or_else(|| ManagerError::new(ErrorCode::DownloadFailed, "missing mock file"))?;
        let mut file = fs::OpenOptions::new()
            .create(true)
            .append(resume_from > 0)
            .write(true)
            .open(part)
            .map_err(|error| ManagerError::io("open", part, &error))?;
        let start = resume_from as usize;
        let slice = bytes.get(start..).unwrap_or(&[]);
        file.write_all(slice)
            .map_err(|error| ManagerError::io("write", part, &error))?;
        progress(bytes.len() as u64, bytes.len() as u64);
        Ok(())
    }

    fn fetch_text(&self, url: &str) -> Result<String> {
        self.calls.fetch_add(1, Ordering::SeqCst);
        self.urls.lock().unwrap().push(url.to_string());
        self.order.lock().unwrap().push(format!("text:{url}"));
        if self.take_failure(url) {
            return Err(ManagerError::new(ErrorCode::NetworkError, "mock offline"));
        }
        self.texts
            .lock()
            .unwrap()
            .get(url)
            .cloned()
            .ok_or_else(|| ManagerError::new(ErrorCode::NetworkError, "missing mock text"))
    }
}

/// Build a release manifest pointing at a mock archive URL.
pub fn manifest_for(tag: &str, archive_bytes: &[u8], languages: &[&str]) -> Manifest {
    use crate::manifest::{MANIFEST_SCHEMA_VERSION, MainArchive, ManagerInfo, ManifestLanguage};
    let entries = languages
        .iter()
        .map(|code| ManifestLanguage {
            code: (*code).to_string(),
            lines: 3,
            translated: 2,
            sha256: None,
            font_coverage: None,
        })
        .collect();
    Manifest {
        schema_version: MANIFEST_SCHEMA_VERSION,
        tag: tag.to_string(),
        game_build_min: "22202510".to_string(),
        game_build_max: "22202510".to_string(),
        main_archive: MainArchive {
            url: format!("releases/download/{tag}/main.7z"),
            size: archive_bytes.len() as u64,
            sha256: crate::sha256::sha256_bytes(archive_bytes),
        },
        manager: ManagerInfo {
            asset: format!("MunchkinMultilang-Manager-{tag}.exe"),
            version: crate::manifest::semver_from_tag(tag).unwrap_or_else(|| "0.1.0".to_string()),
        },
        languages: entries,
        notes: "mock release".to_string(),
    }
}
