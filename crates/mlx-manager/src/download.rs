//! Downloading with retry/resume and size+SHA-256 verification.

use crate::error::{ErrorCode, ManagerError, Result};
use crate::sha256::sha256_file;
use std::fs::{self, OpenOptions};
use std::io::{Read, Write};
use std::path::Path;
use std::time::Duration;

pub const MAX_ATTEMPTS: u32 = 3;
const RETRY_DELAY: Duration = Duration::from_millis(200);

/// Minimal download abstraction: the HTTP implementation is used in production,
/// tests inject a scripted mock (no network).
pub trait Downloader: Send + Sync {
    /// One download attempt into `part` (append when `resume_from > 0`).
    fn fetch_attempt(
        &self,
        url: &str,
        part: &Path,
        resume_from: u64,
        expected_size: u64,
        progress: &mut dyn FnMut(u64, u64),
    ) -> Result<()>;

    /// Fetch a small text document (manifest/API response).
    fn fetch_text(&self, url: &str) -> Result<String>;
}

#[derive(Debug, Clone, PartialEq, Eq)]
pub struct DownloadStats {
    pub bytes: u64,
    pub attempts: u32,
    pub resumed: bool,
}

/// Download `url` into `dest` via `<dest>.part`, retrying failed attempts (with
/// resume) and verifying size + SHA-256 before moving it into place.
pub fn download_verified(
    downloader: &dyn Downloader,
    url: &str,
    dest: &Path,
    expected_size: u64,
    expected_sha256: &str,
    progress: &mut dyn FnMut(u64, u64),
) -> Result<DownloadStats> {
    if let Some(parent) = dest.parent() {
        fs::create_dir_all(parent).map_err(|error| ManagerError::io("create", parent, &error))?;
    }
    // Reuse a complete, verified cached download.
    if dest.is_file() {
        let size = fs::metadata(dest)
            .map_err(|error| ManagerError::io("stat", dest, &error))?
            .len();
        if size == expected_size && sha256_file(dest).is_ok_and(|sha| sha == expected_sha256) {
            progress(expected_size, expected_size);
            return Ok(DownloadStats {
                bytes: expected_size,
                attempts: 0,
                resumed: false,
            });
        }
        let _ = fs::remove_file(dest);
    }

    let file_name = dest
        .file_name()
        .map(|name| name.to_string_lossy().to_string())
        .unwrap_or_else(|| "download".to_string());
    let part = dest.with_file_name(format!("{file_name}.part"));
    if let Some(parent) = part.parent() {
        fs::create_dir_all(parent).map_err(|error| ManagerError::io("create", parent, &error))?;
    }

    let mut last_error: Option<ManagerError> = None;
    let mut resumed = false;
    let mut attempts = 0;
    while attempts < MAX_ATTEMPTS {
        attempts += 1;
        let resume_from = fs::metadata(&part).map(|meta| meta.len()).unwrap_or(0);
        if resume_from > 0 {
            resumed = true;
        }
        progress(resume_from.min(expected_size), expected_size);
        let mut last_reported = resume_from;
        let mut attempt_progress = |done: u64, total: u64| {
            last_reported = done;
            let total = if total == 0 { expected_size } else { total };
            progress(done, total);
        };
        let attempt = downloader.fetch_attempt(
            url,
            &part,
            resume_from,
            expected_size,
            &mut attempt_progress,
        );
        if let Err(error) = attempt {
            let retryable = matches!(
                error.code,
                ErrorCode::DownloadFailed | ErrorCode::NetworkError
            );
            last_error = Some(error);
            if retryable && attempts < MAX_ATTEMPTS {
                std::thread::sleep(RETRY_DELAY);
                continue;
            }
            break;
        }

        let part_size = fs::metadata(&part).map(|meta| meta.len()).unwrap_or(0);
        if part_size != expected_size {
            let _ = fs::remove_file(&part);
            last_error = Some(
                ManagerError::new(
                    ErrorCode::SizeMismatch,
                    format!("downloaded size {part_size} does not match expected {expected_size}"),
                )
                .detail(format!("partial bytes: {last_reported}")),
            );
            if attempts < MAX_ATTEMPTS {
                std::thread::sleep(RETRY_DELAY);
                continue;
            }
            break;
        }
        let actual_sha = sha256_file(&part)?;
        if actual_sha != expected_sha256 {
            let _ = fs::remove_file(&part);
            return Err(ManagerError::new(
                ErrorCode::HashMismatch,
                format!("downloaded sha256 {actual_sha} does not match expected {expected_sha256}"),
            ));
        }
        fs::rename(&part, dest).map_err(|error| ManagerError::io("move", dest, &error))?;
        progress(expected_size, expected_size);
        return Ok(DownloadStats {
            bytes: expected_size,
            attempts,
            resumed,
        });
    }

    Err(last_error.unwrap_or_else(|| {
        ManagerError::new(
            ErrorCode::DownloadFailed,
            "download failed without an error",
        )
    }))
}

/// Blocking HTTP downloader (reqwest + rustls). No cookies, no auth.
pub struct HttpDownloader {
    client: reqwest::blocking::Client,
    user_agent: String,
}

impl HttpDownloader {
    pub const USER_AGENT: &'static str = "MunchkinMultilang-Manager/0.1";

    pub fn new() -> Result<Self> {
        let client = reqwest::blocking::Client::builder()
            .connect_timeout(Duration::from_secs(20))
            .timeout(Duration::from_secs(60 * 30))
            .redirect(reqwest::redirect::Policy::limited(8))
            .build()
            .map_err(|error| {
                ManagerError::new(
                    ErrorCode::NetworkError,
                    format!("cannot create HTTP client: {error}"),
                )
            })?;
        Ok(Self {
            client,
            user_agent: Self::USER_AGENT.to_string(),
        })
    }
}

impl Downloader for HttpDownloader {
    fn fetch_attempt(
        &self,
        url: &str,
        part: &Path,
        resume_from: u64,
        expected_size: u64,
        progress: &mut dyn FnMut(u64, u64),
    ) -> Result<()> {
        let mut request = self
            .client
            .get(url)
            .header(reqwest::header::USER_AGENT, &self.user_agent);
        if resume_from > 0 {
            request = request.header(reqwest::header::RANGE, format!("bytes={resume_from}-"));
        }
        let mut response = request.send().map_err(|error| {
            ManagerError::new(
                ErrorCode::DownloadFailed,
                format!("request failed for {url}: {error}"),
            )
        })?;
        let status = response.status();
        if !status.is_success() {
            return Err(ManagerError::new(
                ErrorCode::DownloadFailed,
                format!("HTTP {status} for {url}"),
            ));
        }
        let append = resume_from > 0 && status.as_u16() == 206;
        let start = if append { resume_from } else { 0 };
        let mut file = if append {
            OpenOptions::new()
                .create(true)
                .append(true)
                .open(part)
                .map_err(|error| ManagerError::io("open", part, &error))?
        } else {
            OpenOptions::new()
                .create(true)
                .write(true)
                .truncate(true)
                .open(part)
                .map_err(|error| ManagerError::io("open", part, &error))?
        };
        let total = if expected_size > 0 {
            expected_size
        } else {
            start + response.content_length().unwrap_or(0)
        };
        let mut done = start;
        progress(done, total);
        let mut buffer = [0_u8; 64 * 1024];
        loop {
            let read = response.read(&mut buffer).map_err(|error| {
                ManagerError::new(
                    ErrorCode::DownloadFailed,
                    format!("connection interrupted while downloading {url}: {error}"),
                )
            })?;
            if read == 0 {
                break;
            }
            file.write_all(&buffer[..read])
                .map_err(|error| ManagerError::io("write", part, &error))?;
            done += read as u64;
            progress(done, total);
        }
        file.flush()
            .map_err(|error| ManagerError::io("flush", part, &error))?;
        Ok(())
    }

    fn fetch_text(&self, url: &str) -> Result<String> {
        let mut last_error: Option<ManagerError> = None;
        for attempt in 0..MAX_ATTEMPTS {
            let result = self
                .client
                .get(url)
                .header(reqwest::header::USER_AGENT, &self.user_agent)
                .header(reqwest::header::ACCEPT, "application/json, text/plain, */*")
                .send();
            match result {
                Ok(response) => {
                    let status = response.status();
                    if status.is_success() {
                        return response.text().map_err(|error| {
                            ManagerError::new(
                                ErrorCode::NetworkError,
                                format!("cannot read response from {url}: {error}"),
                            )
                        });
                    }
                    let code = if status.as_u16() == 404 {
                        ErrorCode::ManifestFetchFailed
                    } else {
                        ErrorCode::NetworkError
                    };
                    let error =
                        ManagerError::new(code, format!("HTTP {status} for {url}")).detail(url);
                    if status.is_server_error() && attempt + 1 < MAX_ATTEMPTS {
                        last_error = Some(error);
                        std::thread::sleep(RETRY_DELAY);
                        continue;
                    }
                    return Err(error);
                }
                Err(error) => {
                    last_error = Some(
                        ManagerError::new(
                            ErrorCode::NetworkError,
                            format!("request failed for {url}: {error}"),
                        )
                        .detail(url),
                    );
                    if attempt + 1 < MAX_ATTEMPTS {
                        std::thread::sleep(RETRY_DELAY);
                    }
                }
            }
        }
        Err(last_error.unwrap_or_else(|| {
            ManagerError::new(ErrorCode::NetworkError, format!("request failed for {url}"))
        }))
    }
}

#[cfg(test)]
mod tests {
    use super::*;
    use crate::sha256::sha256_bytes;
    use crate::util::TempDir;
    use std::sync::Mutex;
    use std::sync::atomic::{AtomicUsize, Ordering};

    enum Step {
        FailAfter(Vec<u8>),
        Body(Vec<u8>),
    }

    struct MockDownloader {
        steps: Mutex<Vec<Step>>,
        calls: AtomicUsize,
        resume_seen: Mutex<Vec<u64>>,
        text_error: bool,
    }

    impl MockDownloader {
        fn new(steps: Vec<Step>) -> Self {
            Self {
                steps: Mutex::new(steps),
                calls: AtomicUsize::new(0),
                resume_seen: Mutex::new(Vec::new()),
                text_error: false,
            }
        }
    }

    impl Downloader for MockDownloader {
        fn fetch_attempt(
            &self,
            _url: &str,
            part: &Path,
            resume_from: u64,
            _expected_size: u64,
            progress: &mut dyn FnMut(u64, u64),
        ) -> Result<()> {
            self.calls.fetch_add(1, Ordering::SeqCst);
            self.resume_seen.lock().unwrap().push(resume_from);
            let step =
                self.steps.lock().unwrap().pop().ok_or_else(|| {
                    ManagerError::new(ErrorCode::DownloadFailed, "no scripted step")
                })?;
            match step {
                Step::FailAfter(bytes) => {
                    let mut file = OpenOptions::new()
                        .create(true)
                        .append(true)
                        .open(part)
                        .map_err(|error| ManagerError::io("open", part, &error))?;
                    file.write_all(&bytes).unwrap();
                    progress(resume_from + bytes.len() as u64, resume_from);
                    Err(ManagerError::new(
                        ErrorCode::DownloadFailed,
                        "simulated disconnect",
                    ))
                }
                Step::Body(bytes) => {
                    let mut file = OpenOptions::new()
                        .create(true)
                        .append(true)
                        .open(part)
                        .map_err(|error| ManagerError::io("open", part, &error))?;
                    file.write_all(&bytes).unwrap();
                    progress(resume_from + bytes.len() as u64, resume_from);
                    Ok(())
                }
            }
        }

        fn fetch_text(&self, _url: &str) -> Result<String> {
            if self.text_error {
                Err(ManagerError::new(ErrorCode::NetworkError, "offline"))
            } else {
                Ok("{}".to_string())
            }
        }
    }

    #[test]
    fn retries_after_disconnect_and_resumes_partial_file() {
        let dir = TempDir::new("download-retry");
        let dest = dir.child("cache/main.7z");
        let full = b"abcdef".to_vec();
        let sha = sha256_bytes(&full);
        // Steps pop from the back: first attempt fails after "abc", second finishes.
        let mock = MockDownloader::new(vec![
            Step::Body(b"def".to_vec()),
            Step::FailAfter(b"abc".to_vec()),
        ]);
        let mut progress = Vec::new();
        let stats = download_verified(
            &mock,
            "https://example.test/main.7z",
            &dest,
            full.len() as u64,
            &sha,
            &mut |done, total| progress.push((done, total)),
        )
        .expect("download ok");
        assert_eq!(stats.attempts, 2);
        assert!(stats.resumed);
        assert_eq!(fs::read(&dest).unwrap(), full);
        assert_eq!(*mock.resume_seen.lock().unwrap(), vec![0, 3]);
        assert_eq!(progress.last().copied(), Some((6, 6)));
        assert!(!dir.child("cache/main.7z.part").exists());
    }

    #[test]
    fn hash_mismatch_removes_partial_and_does_not_write_dest() {
        let dir = TempDir::new("download-hash");
        let dest = dir.child("main.7z");
        let mock = MockDownloader::new(vec![Step::Body(b"evil".to_vec())]);
        let error = download_verified(
            &mock,
            "https://example.test/main.7z",
            &dest,
            4,
            &sha256_bytes(b"good"),
            &mut |_, _| {},
        )
        .unwrap_err();
        assert_eq!(error.code, ErrorCode::HashMismatch);
        assert!(!dest.exists());
        assert!(!dir.child("main.7z.part").exists());
    }

    #[test]
    fn size_mismatch_is_reported_and_retried() {
        let dir = TempDir::new("download-size");
        let dest = dir.child("main.7z");
        let full = b"abcdef";
        let mock = MockDownloader::new(vec![
            Step::Body(b"abc".to_vec()),
            Step::Body(b"abc".to_vec()),
            Step::Body(b"abc".to_vec()),
        ]);
        let error = download_verified(
            &mock,
            "https://example.test/main.7z",
            &dest,
            full.len() as u64,
            &sha256_bytes(full),
            &mut |_, _| {},
        )
        .unwrap_err();
        assert_eq!(error.code, ErrorCode::SizeMismatch);
        assert!(!dest.exists());
        assert_eq!(mock.calls.load(Ordering::SeqCst), 3);
    }

    #[test]
    fn reuses_verified_existing_dest_without_network() {
        let dir = TempDir::new("download-cache");
        let dest = dir.child("main.7z");
        fs::write(&dest, b"cached").unwrap();
        let mock = MockDownloader::new(Vec::new());
        let stats = download_verified(
            &mock,
            "https://example.test/main.7z",
            &dest,
            6,
            &sha256_bytes(b"cached"),
            &mut |_, _| {},
        )
        .unwrap();
        assert_eq!(stats.attempts, 0);
        assert_eq!(mock.calls.load(Ordering::SeqCst), 0);
    }

    #[test]
    fn retries_exhausted_returns_download_failed() {
        let dir = TempDir::new("download-fail");
        let dest = dir.child("main.7z");
        let mock = MockDownloader::new(vec![
            Step::FailAfter(b"".to_vec()),
            Step::FailAfter(b"".to_vec()),
            Step::FailAfter(b"".to_vec()),
        ]);
        let error = download_verified(
            &mock,
            "https://example.test/main.7z",
            &dest,
            4,
            &sha256_bytes(b"good"),
            &mut |_, _| {},
        )
        .unwrap_err();
        assert_eq!(error.code, ErrorCode::DownloadFailed);
    }
}
