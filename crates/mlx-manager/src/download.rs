//! Downloading with retry/resume and size+SHA-256 verification.

use crate::error::{ErrorCode, ManagerError, Result};
use crate::sha256::sha256_file;
use crate::util::path_lock;
use std::fs::{self, OpenOptions};
#[cfg(not(windows))]
use std::io::Read;
use std::io::Write;
use std::path::{Path, PathBuf};
use std::sync::atomic::{AtomicU64, Ordering};
use std::time::{Duration, SystemTime, UNIX_EPOCH};

pub const MAX_ATTEMPTS: u32 = 3;
const RETRY_DELAY: Duration = Duration::from_millis(200);
static PART_COUNTER: AtomicU64 = AtomicU64::new(0);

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

fn unique_part_path(dest: &Path) -> PathBuf {
    let file_name = dest
        .file_name()
        .map(|name| name.to_string_lossy().to_string())
        .unwrap_or_else(|| "download".to_string());
    let count = PART_COUNTER.fetch_add(1, Ordering::SeqCst);
    let nanos = SystemTime::now()
        .duration_since(UNIX_EPOCH)
        .map(|duration| duration.as_nanos())
        .unwrap_or(0);
    dest.with_file_name(format!(
        "{file_name}.part-{}-{count}-{nanos}",
        std::process::id()
    ))
}

/// Download `url` into `dest` via a unique `<dest>.part-*` file, serializing
/// callers per destination, retrying failed attempts (with resume within the
/// call) and verifying size + SHA-256 before moving it into place.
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
    // Single-flight per destination: a second caller waits, then reuses the
    // verified file instead of racing on the same temp file.
    let dest_lock = path_lock(dest);
    let _guard = dest_lock
        .lock()
        .unwrap_or_else(|poisoned| poisoned.into_inner());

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

    // Each invocation writes its own part file: leftover `.part*` files from an
    // interrupted run (possibly still owned by another process) are ignored
    // and never truncated or deleted by this attempt.
    let part = unique_part_path(dest);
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
        let mut attempt_progress = |done: u64, total: u64| {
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
                .detail(format!(
                    "partial bytes: {part_size}; expected bytes: {expected_size}"
                )),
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

    let _ = fs::remove_file(&part);
    Err(last_error.unwrap_or_else(|| {
        ManagerError::new(
            ErrorCode::DownloadFailed,
            "download failed without an error",
        )
    }))
}

#[cfg(windows)]
mod http_impl {
    use super::*;
    use std::ffi::c_void;
    use windows_sys::Win32::Foundation::GetLastError;
    use windows_sys::Win32::Networking::WinHttp::{
        WINHTTP_ACCESS_TYPE_DEFAULT_PROXY, WINHTTP_FLAG_SECURE, WINHTTP_QUERY_CONTENT_LENGTH,
        WINHTTP_QUERY_FLAG_NUMBER, WINHTTP_QUERY_FLAG_NUMBER64, WINHTTP_QUERY_STATUS_CODE,
        WinHttpCloseHandle, WinHttpConnect, WinHttpOpen, WinHttpOpenRequest,
        WinHttpQueryDataAvailable, WinHttpQueryHeaders, WinHttpReadData, WinHttpReceiveResponse,
        WinHttpSendRequest, WinHttpSetTimeouts,
    };

    fn wide(value: &str) -> Vec<u16> {
        value.encode_utf16().chain(std::iter::once(0)).collect()
    }

    fn win_error(code: ErrorCode, context: impl std::fmt::Display) -> ManagerError {
        let last = unsafe { GetLastError() };
        ManagerError::new(code, format!("{context} (WinHTTP error {last})"))
    }

    struct Handle(*mut c_void);

    impl Handle {
        fn new(ptr: *mut c_void, code: ErrorCode, context: &str) -> Result<Self> {
            if ptr.is_null() {
                Err(win_error(code, context))
            } else {
                Ok(Self(ptr))
            }
        }
    }

    impl Drop for Handle {
        fn drop(&mut self) {
            unsafe {
                WinHttpCloseHandle(self.0);
            }
        }
    }

    #[derive(Debug, Clone, PartialEq, Eq)]
    struct ParsedUrl {
        secure: bool,
        host: String,
        port: u16,
        path: String,
    }

    impl ParsedUrl {
        fn parse(url: &str) -> Result<Self> {
            let invalid = || {
                ManagerError::new(
                    ErrorCode::NetworkError,
                    format!("invalid URL for HTTP request: {url}"),
                )
            };
            let (scheme, rest) = url.split_once("://").ok_or_else(invalid)?;
            let secure = match scheme.to_ascii_lowercase().as_str() {
                "https" => true,
                "http" => false,
                _ => return Err(invalid()),
            };
            let (authority, path) = match rest.find('/') {
                Some(index) => (&rest[..index], &rest[index..]),
                None => (rest, "/"),
            };
            if authority.is_empty() {
                return Err(invalid());
            }
            let (host, port) = if let Some(bracketed) = authority.strip_prefix('[') {
                let end = bracketed.find(']').ok_or_else(invalid)?;
                let host = &bracketed[..end];
                let tail = &bracketed[end + 1..];
                let port = match tail.strip_prefix(':') {
                    Some(raw) => raw.parse::<u16>().map_err(|_| invalid())?,
                    None if tail.is_empty() => {
                        if secure {
                            443
                        } else {
                            80
                        }
                    }
                    None => return Err(invalid()),
                };
                (host.to_string(), port)
            } else if let Some((host, raw_port)) = authority.rsplit_once(':') {
                if !raw_port.is_empty() && raw_port.chars().all(|c| c.is_ascii_digit()) {
                    let port = raw_port.parse::<u16>().map_err(|_| invalid())?;
                    (host.to_string(), port)
                } else {
                    (authority.to_string(), if secure { 443 } else { 80 })
                }
            } else {
                (authority.to_string(), if secure { 443 } else { 80 })
            };
            if host.is_empty() {
                return Err(invalid());
            }
            Ok(Self {
                secure,
                host,
                port,
                path: path.to_string(),
            })
        }
    }

    /// WinHTTP keeps the request, connection and session handles alive together.
    struct Request {
        request: Handle,
        _connect: Handle,
        _session: Handle,
    }

    impl Request {
        fn open(
            agent: &str,
            parsed: &ParsedUrl,
            header: Option<&str>,
            code: ErrorCode,
            url: &str,
        ) -> Result<Self> {
            let agent_wide = wide(agent);
            let session = Handle::new(
                unsafe {
                    WinHttpOpen(
                        agent_wide.as_ptr(),
                        WINHTTP_ACCESS_TYPE_DEFAULT_PROXY,
                        std::ptr::null(),
                        std::ptr::null(),
                        0,
                    )
                },
                code,
                "cannot create HTTP client",
            )?;
            if unsafe { WinHttpSetTimeouts(session.0, 20_000, 20_000, 60_000, 1_800_000) } == 0 {
                return Err(win_error(code, "cannot configure HTTP timeouts"));
            }
            let host_wide = wide(&parsed.host);
            let connect = Handle::new(
                unsafe { WinHttpConnect(session.0, host_wide.as_ptr(), parsed.port, 0) },
                code,
                "cannot connect to HTTP host",
            )?;
            let verb_wide = wide("GET");
            let path_wide = wide(&parsed.path);
            let flags = if parsed.secure {
                WINHTTP_FLAG_SECURE
            } else {
                0
            };
            let request = Handle::new(
                unsafe {
                    WinHttpOpenRequest(
                        connect.0,
                        verb_wide.as_ptr(),
                        path_wide.as_ptr(),
                        std::ptr::null(),
                        std::ptr::null(),
                        std::ptr::null(),
                        flags,
                    )
                },
                code,
                "cannot create HTTP request",
            )?;
            let header_wide = header.map(wide);
            let (header_ptr, header_len) = match header_wide.as_ref() {
                Some(value) => (value.as_ptr(), (value.len() - 1) as u32),
                None => (std::ptr::null(), 0),
            };
            if unsafe {
                WinHttpSendRequest(request.0, header_ptr, header_len, std::ptr::null(), 0, 0, 0)
            } == 0
            {
                return Err(win_error(code, format!("request failed for {url}")));
            }
            if unsafe { WinHttpReceiveResponse(request.0, std::ptr::null_mut()) } == 0 {
                return Err(win_error(code, format!("cannot read response from {url}")));
            }
            Ok(Self {
                request,
                _connect: connect,
                _session: session,
            })
        }

        fn status(&self, url: &str) -> Result<u32> {
            let mut status = 0u32;
            let mut size = std::mem::size_of::<u32>() as u32;
            let ok = unsafe {
                WinHttpQueryHeaders(
                    self.request.0,
                    WINHTTP_QUERY_STATUS_CODE | WINHTTP_QUERY_FLAG_NUMBER,
                    std::ptr::null(),
                    (&mut status as *mut u32).cast::<c_void>(),
                    &mut size,
                    std::ptr::null_mut(),
                )
            };
            if ok == 0 {
                return Err(win_error(
                    ErrorCode::NetworkError,
                    format!("cannot read HTTP status for {url}"),
                ));
            }
            Ok(status)
        }

        fn content_length(&self) -> Option<u64> {
            let mut length64 = 0u64;
            let mut size = std::mem::size_of::<u64>() as u32;
            let ok = unsafe {
                WinHttpQueryHeaders(
                    self.request.0,
                    WINHTTP_QUERY_CONTENT_LENGTH | WINHTTP_QUERY_FLAG_NUMBER64,
                    std::ptr::null(),
                    (&mut length64 as *mut u64).cast::<c_void>(),
                    &mut size,
                    std::ptr::null_mut(),
                )
            };
            if ok != 0 {
                return Some(length64);
            }
            let mut length32 = 0u32;
            let mut size = std::mem::size_of::<u32>() as u32;
            let ok = unsafe {
                WinHttpQueryHeaders(
                    self.request.0,
                    WINHTTP_QUERY_CONTENT_LENGTH | WINHTTP_QUERY_FLAG_NUMBER,
                    std::ptr::null(),
                    (&mut length32 as *mut u32).cast::<c_void>(),
                    &mut size,
                    std::ptr::null_mut(),
                )
            };
            (ok != 0).then_some(u64::from(length32))
        }

        fn read_chunk(&self, url: &str, buffer: &mut [u8]) -> Result<usize> {
            let mut available = 0u32;
            if unsafe { WinHttpQueryDataAvailable(self.request.0, &mut available) } == 0 {
                return Err(win_error(
                    ErrorCode::DownloadFailed,
                    format!("connection interrupted while downloading {url}"),
                ));
            }
            if available == 0 {
                return Ok(0);
            }
            let to_read = available.min(buffer.len() as u32);
            let mut read = 0u32;
            if unsafe {
                WinHttpReadData(
                    self.request.0,
                    buffer.as_mut_ptr().cast::<c_void>(),
                    to_read,
                    &mut read,
                )
            } == 0
            {
                return Err(win_error(
                    ErrorCode::DownloadFailed,
                    format!("connection interrupted while downloading {url}"),
                ));
            }
            Ok(read as usize)
        }

        fn read_to_string(&self, url: &str) -> Result<String> {
            let mut bytes = Vec::new();
            let mut buffer = [0_u8; 64 * 1024];
            loop {
                let read = self.read_chunk(url, &mut buffer)?;
                if read == 0 {
                    break;
                }
                bytes.extend_from_slice(&buffer[..read]);
            }
            String::from_utf8(bytes).map_err(|error| {
                ManagerError::new(
                    ErrorCode::NetworkError,
                    format!("response from {url} is not valid UTF-8: {error}"),
                )
            })
        }
    }

    /// Blocking HTTP downloader backed by Windows WinHTTP/Schannel.
    pub struct HttpDownloader {
        user_agent: String,
    }

    impl HttpDownloader {
        pub const USER_AGENT: &'static str = "MunchkinMultilang-Manager/0.1";

        pub fn new() -> Result<Self> {
            Ok(Self {
                user_agent: Self::USER_AGENT.to_string(),
            })
        }

        fn fetch_text_attempt(
            &self,
            url: &str,
            parsed: &ParsedUrl,
        ) -> std::result::Result<String, (ManagerError, bool)> {
            let request = Request::open(
                &self.user_agent,
                parsed,
                Some("Accept: application/json, text/plain, */*"),
                ErrorCode::NetworkError,
                url,
            )
            .map_err(|error| (error, true))?;
            let status = request.status(url).map_err(|error| (error, true))?;
            if (200..=299).contains(&status) {
                return request.read_to_string(url).map_err(|error| (error, true));
            }
            let code = if status == 404 {
                ErrorCode::ManifestFetchFailed
            } else {
                ErrorCode::NetworkError
            };
            let error = ManagerError::new(code, format!("HTTP {status} for {url}")).detail(url);
            let retry = status >= 500;
            Err((error, retry))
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
            let parsed = ParsedUrl::parse(url)?;
            let range_header = (resume_from > 0).then_some(format!("Range: bytes={resume_from}-"));
            let request = Request::open(
                &self.user_agent,
                &parsed,
                range_header.as_deref(),
                ErrorCode::DownloadFailed,
                url,
            )?;
            let status = request.status(url)?;
            if !(200..=299).contains(&status) {
                return Err(ManagerError::new(
                    ErrorCode::DownloadFailed,
                    format!("HTTP {status} for {url}"),
                ));
            }
            let append = resume_from > 0 && status == 206;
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
                start + request.content_length().unwrap_or(0)
            };
            let mut done = start;
            progress(done, total);
            let mut buffer = [0_u8; 64 * 1024];
            loop {
                let read = request.read_chunk(url, &mut buffer)?;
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
            let parsed = ParsedUrl::parse(url)?;
            let mut last_error: Option<ManagerError> = None;
            for attempt in 0..MAX_ATTEMPTS {
                match self.fetch_text_attempt(url, &parsed) {
                    Ok(text) => return Ok(text),
                    Err((error, retry)) => {
                        last_error = Some(error);
                        if retry && attempt + 1 < MAX_ATTEMPTS {
                            std::thread::sleep(RETRY_DELAY);
                            continue;
                        }
                        break;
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

        #[test]
        fn parses_https_and_http_urls_with_default_and_custom_ports() {
            let github = ParsedUrl::parse("https://github.com/owner/repo/releases").unwrap();
            assert!(github.secure);
            assert_eq!(github.host, "github.com");
            assert_eq!(github.port, 443);
            assert_eq!(github.path, "/owner/repo/releases");

            let local = ParsedUrl::parse("http://127.0.0.1:8765/manifest.json?x=1").unwrap();
            assert!(!local.secure);
            assert_eq!(local.host, "127.0.0.1");
            assert_eq!(local.port, 8765);
            assert_eq!(local.path, "/manifest.json?x=1");

            let bare = ParsedUrl::parse("https://example.test").unwrap();
            assert_eq!(bare.path, "/");
            assert!(ParsedUrl::parse("ftp://example.test/file").is_err());
            assert!(ParsedUrl::parse("not a url").is_err());
        }
    }
}

#[cfg(windows)]
pub use http_impl::HttpDownloader;

/// Blocking HTTP downloader (reqwest + rustls) for non-Windows builds/tests.
#[cfg(not(windows))]
pub struct HttpDownloader {
    client: reqwest::blocking::Client,
    user_agent: String,
}

#[cfg(not(windows))]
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

#[cfg(not(windows))]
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
        LyingBody { bytes: Vec<u8>, reported: u64 },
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
                Step::LyingBody { bytes, reported } => {
                    let mut file = OpenOptions::new()
                        .create(true)
                        .append(true)
                        .open(part)
                        .map_err(|error| ManagerError::io("open", part, &error))?;
                    file.write_all(&bytes).unwrap();
                    progress(reported, resume_from);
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
    fn size_mismatch_detail_reports_actual_partial_size_not_progress() {
        let dir = TempDir::new("download-size-detail");
        let dest = dir.child("main.7z");
        let step = || Step::LyingBody {
            bytes: b"abc".to_vec(),
            reported: 6,
        };
        let mock = MockDownloader::new(vec![step(), step(), step()]);
        let error = download_verified(
            &mock,
            "https://example.test/main.7z",
            &dest,
            6,
            &sha256_bytes(b"abcdef"),
            &mut |_, _| {},
        )
        .unwrap_err();
        assert_eq!(error.code, ErrorCode::SizeMismatch);
        assert!(error.message.contains("downloaded size 3"));
        assert!(error.message.contains("expected 6"));
        assert!(
            error
                .details
                .iter()
                .any(|detail| detail == "partial bytes: 3; expected bytes: 6"),
            "details were {:?}",
            error.details
        );
        assert!(
            error
                .details
                .iter()
                .all(|detail| !detail.contains("partial bytes: 6")),
            "progress-reported size must not be shown as partial bytes: {:?}",
            error.details
        );
    }

    #[test]
    fn leftover_part_from_interrupted_run_is_ignored_and_never_deleted() {
        let dir = TempDir::new("download-leftover");
        let dest = dir.child("main.7z");
        let old_part = dir.child("main.7z.part");
        let foreign_part = dir.child("main.7z.part-99999-0-0");
        fs::write(&old_part, b"stale legacy partial").unwrap();
        fs::write(&foreign_part, b"possibly active writer").unwrap();
        let full = b"abcdef".to_vec();
        let mock = MockDownloader::new(vec![Step::Body(full.clone())]);
        let stats = download_verified(
            &mock,
            "https://example.test/main.7z",
            &dest,
            full.len() as u64,
            &sha256_bytes(&full),
            &mut |_, _| {},
        )
        .expect("fresh download succeeds despite leftover parts");
        assert_eq!(stats.attempts, 1);
        assert_eq!(fs::read(&dest).unwrap(), full);
        assert_eq!(fs::read(&old_part).unwrap(), b"stale legacy partial");
        assert_eq!(fs::read(&foreign_part).unwrap(), b"possibly active writer");
    }

    #[test]
    fn concurrent_downloads_for_same_dest_are_serialized() {
        use std::sync::Arc;

        struct SlowDownloader {
            bytes: Vec<u8>,
            calls: AtomicUsize,
            active: AtomicUsize,
            max_active: AtomicUsize,
        }

        impl Downloader for SlowDownloader {
            fn fetch_attempt(
                &self,
                _url: &str,
                part: &Path,
                resume_from: u64,
                expected_size: u64,
                progress: &mut dyn FnMut(u64, u64),
            ) -> Result<()> {
                self.calls.fetch_add(1, Ordering::SeqCst);
                let active = self.active.fetch_add(1, Ordering::SeqCst) + 1;
                self.max_active.fetch_max(active, Ordering::SeqCst);
                let append = resume_from > 0;
                let mut file = OpenOptions::new()
                    .create(true)
                    .append(append)
                    .write(!append)
                    .truncate(!append)
                    .open(part)
                    .map_err(|error| ManagerError::io("open", part, &error))?;
                let start = resume_from as usize;
                let mut done = resume_from;
                for chunk in self.bytes[start..].chunks(3) {
                    std::thread::sleep(Duration::from_millis(15));
                    file.write_all(chunk)
                        .map_err(|error| ManagerError::io("write", part, &error))?;
                    done += chunk.len() as u64;
                    progress(done, expected_size);
                }
                file.flush()
                    .map_err(|error| ManagerError::io("flush", part, &error))?;
                self.active.fetch_sub(1, Ordering::SeqCst);
                Ok(())
            }

            fn fetch_text(&self, _url: &str) -> Result<String> {
                Ok("{}".to_string())
            }
        }

        let dir = TempDir::new("download-race");
        let dest = dir.child("cache/main.7z");
        let full = b"abcdef".to_vec();
        let expected_len = full.len() as u64;
        let sha = sha256_bytes(&full);
        let mock = Arc::new(SlowDownloader {
            bytes: full.clone(),
            calls: AtomicUsize::new(0),
            active: AtomicUsize::new(0),
            max_active: AtomicUsize::new(0),
        });
        let handles: Vec<_> = (0..2)
            .map(|_| {
                let mock = Arc::clone(&mock);
                let dest = dest.clone();
                let sha = sha.clone();
                std::thread::spawn(move || {
                    download_verified(
                        mock.as_ref(),
                        "https://example.test/main.7z",
                        &dest,
                        expected_len,
                        &sha,
                        &mut |_, _| {},
                    )
                })
            })
            .collect();
        for handle in handles {
            let stats = handle.join().expect("thread join").expect("download ok");
            assert_eq!(stats.bytes, expected_len);
        }
        assert_eq!(mock.calls.load(Ordering::SeqCst), 1);
        assert_eq!(mock.max_active.load(Ordering::SeqCst), 1);
        assert_eq!(fs::read(&dest).unwrap(), full);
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
