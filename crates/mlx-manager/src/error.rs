//! Typed errors with stable machine codes for the UI/CLI.

use serde::{Deserialize, Serialize};
use std::fmt;
use std::path::Path;

/// Stable error codes consumed by the UI (mapped to localized messages there).
#[derive(Debug, Clone, Copy, PartialEq, Eq, Hash, Serialize, Deserialize)]
#[serde(rename_all = "snake_case")]
pub enum ErrorCode {
    GameNotFound,
    NotAGameDir,
    InvalidLanguage,
    MissingLanguage,
    FileLocked,
    Io,
    PayloadInvalid,
    MissingPluginDll,
    UnsafePath,
    NotWhitelisted,
    ArchiveInvalid,
    NetworkError,
    DownloadFailed,
    SizeMismatch,
    HashMismatch,
    ManifestInvalid,
    ManifestFetchFailed,
    IncompatibleBuild,
    PurgeRefused,
    NotInstalled,
    NoUpdate,
    InstallManifestInvalid,
    InvalidArgument,
    Unsupported,
}

impl ErrorCode {
    pub fn as_str(self) -> &'static str {
        match self {
            Self::GameNotFound => "game_not_found",
            Self::NotAGameDir => "not_a_game_dir",
            Self::InvalidLanguage => "invalid_language",
            Self::MissingLanguage => "missing_language",
            Self::FileLocked => "file_locked",
            Self::Io => "io_error",
            Self::PayloadInvalid => "payload_invalid",
            Self::MissingPluginDll => "missing_plugin_dll",
            Self::UnsafePath => "unsafe_path",
            Self::NotWhitelisted => "not_whitelisted",
            Self::ArchiveInvalid => "archive_invalid",
            Self::NetworkError => "network_error",
            Self::DownloadFailed => "download_failed",
            Self::SizeMismatch => "size_mismatch",
            Self::HashMismatch => "hash_mismatch",
            Self::ManifestInvalid => "manifest_invalid",
            Self::ManifestFetchFailed => "manifest_fetch_failed",
            Self::IncompatibleBuild => "incompatible_build",
            Self::PurgeRefused => "purge_refused",
            Self::NotInstalled => "not_installed",
            Self::NoUpdate => "no_update",
            Self::InstallManifestInvalid => "install_manifest_invalid",
            Self::InvalidArgument => "invalid_argument",
            Self::Unsupported => "unsupported",
        }
    }
}

impl fmt::Display for ErrorCode {
    fn fmt(&self, f: &mut fmt::Formatter<'_>) -> fmt::Result {
        f.write_str(self.as_str())
    }
}

/// Structured manager error. `code` is stable for UI translation; `message` is
/// an English developer/CLI detail and should never be shown raw to end users.
#[derive(Debug, Clone, PartialEq, Eq, Serialize, Deserialize)]
pub struct ManagerError {
    pub code: ErrorCode,
    pub message: String,
    #[serde(default, skip_serializing_if = "Vec::is_empty")]
    pub details: Vec<String>,
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub path: Option<String>,
}

impl ManagerError {
    pub fn new(code: ErrorCode, message: impl Into<String>) -> Self {
        Self {
            code,
            message: message.into(),
            details: Vec::new(),
            path: None,
        }
    }

    pub fn with_details(mut self, details: impl IntoIterator<Item = impl Into<String>>) -> Self {
        self.details = details.into_iter().map(Into::into).collect();
        self
    }

    pub fn detail(mut self, detail: impl Into<String>) -> Self {
        self.details.push(detail.into());
        self
    }

    pub fn with_path(mut self, path: impl AsRef<Path>) -> Self {
        self.path = Some(path.as_ref().display().to_string());
        self
    }

    /// Classify an I/O failure: Windows lock violations (32/33) become `file_locked`.
    pub fn io(action: &str, path: &Path, error: &std::io::Error) -> Self {
        let locked = matches!(error.raw_os_error(), Some(32 | 33));
        let code = if locked {
            ErrorCode::FileLocked
        } else {
            ErrorCode::Io
        };
        Self::new(code, format!("{action} {}: {error}", path.display())).with_path(path)
    }
}

impl fmt::Display for ManagerError {
    fn fmt(&self, f: &mut fmt::Formatter<'_>) -> fmt::Result {
        write!(f, "[{}] {}", self.code, self.message)?;
        if !self.details.is_empty() {
            write!(f, " ({})", self.details.join("; "))?;
        }
        Ok(())
    }
}

impl std::error::Error for ManagerError {}

impl From<std::io::Error> for ManagerError {
    fn from(value: std::io::Error) -> Self {
        let code = if matches!(value.raw_os_error(), Some(32 | 33)) {
            ErrorCode::FileLocked
        } else {
            ErrorCode::Io
        };
        Self::new(code, value.to_string())
    }
}

pub type Result<T> = std::result::Result<T, ManagerError>;
