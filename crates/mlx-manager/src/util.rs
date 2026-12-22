//! Small filesystem/atomic-write helpers shared by the core modules.

use crate::error::{ManagerError, Result};
use std::collections::HashMap;
use std::fs;
use std::io::Write;
use std::path::{Component, Path, PathBuf};
use std::sync::atomic::{AtomicU64, Ordering};
use std::sync::{Arc, Mutex, OnceLock};
use std::time::{SystemTime, UNIX_EPOCH};

static COUNTER: AtomicU64 = AtomicU64::new(0);
static PATH_LOCKS: OnceLock<Mutex<HashMap<PathBuf, Arc<Mutex<()>>>>> = OnceLock::new();

/// In-process lock for a filesystem path (shared cache archive, payload dir,
/// game dir). Callers wait for the current holder instead of racing on the
/// same files; the map keeps one lock per normalized path.
pub(crate) fn path_lock(path: &Path) -> Arc<Mutex<()>> {
    let key = std::path::absolute(path).unwrap_or_else(|_| path.to_path_buf());
    let mut locks = PATH_LOCKS
        .get_or_init(|| Mutex::new(HashMap::new()))
        .lock()
        .unwrap_or_else(|poisoned| poisoned.into_inner());
    Arc::clone(locks.entry(key).or_default())
}

/// Unique temporary directory path (not created).
pub fn unique_temp_path(label: &str) -> PathBuf {
    let count = COUNTER.fetch_add(1, Ordering::SeqCst);
    let nanos = SystemTime::now()
        .duration_since(UNIX_EPOCH)
        .map(|duration| duration.as_nanos())
        .unwrap_or(0);
    std::env::temp_dir().join(format!(
        "mm-manager-{label}-{}-{count}-{nanos}",
        std::process::id()
    ))
}

/// Create a unique temporary directory removed on drop (tests/selftest only).
pub struct TempDir {
    path: PathBuf,
}

impl TempDir {
    pub fn new(label: &str) -> Self {
        let path = unique_temp_path(label);
        fs::create_dir_all(&path).expect("create temp directory");
        Self { path }
    }

    pub fn path(&self) -> &Path {
        &self.path
    }

    pub fn child(&self, relative: &str) -> PathBuf {
        self.path.join(relative)
    }
}

impl Drop for TempDir {
    fn drop(&mut self) {
        let _ = fs::remove_dir_all(&self.path);
    }
}

#[cfg(test)]
pub type TestDir = TempDir;

/// Validate a relative path: only normal components, never absolute, `.`/`..` or empty.
pub fn is_safe_relative(rel: &Path) -> bool {
    let mut has_component = false;
    for component in rel.components() {
        match component {
            Component::Normal(_) => has_component = true,
            _ => return false,
        }
    }
    has_component
}

/// Normalise a relative path to forward slashes for manifests/logs.
pub fn to_posix(rel: &Path) -> String {
    rel.components()
        .map(|component| component.as_os_str().to_string_lossy().to_string())
        .collect::<Vec<_>>()
        .join("/")
}

/// Turn a relative POSIX path from a manifest into a platform path, rejecting unsafe input.
pub fn from_manifest_rel(rel: &str) -> Result<PathBuf> {
    if rel.is_empty() || rel.contains('\\') || rel.contains(':') {
        return Err(ManagerError::new(
            crate::error::ErrorCode::UnsafePath,
            format!("invalid relative path: {rel}"),
        ));
    }
    let mut path = PathBuf::new();
    for segment in rel.split('/') {
        if segment.is_empty() || segment == "." || segment == ".." {
            return Err(ManagerError::new(
                crate::error::ErrorCode::UnsafePath,
                format!("unsafe relative path: {rel}"),
            ));
        }
        path.push(segment);
    }
    Ok(path)
}

/// Write a small file atomically through a temporary neighbour + rename.
pub fn write_file_atomic(path: &Path, bytes: &[u8]) -> Result<()> {
    if let Some(parent) = path.parent() {
        fs::create_dir_all(parent).map_err(|e| ManagerError::io("create", parent, &e))?;
    }
    let file_name = path
        .file_name()
        .ok_or_else(|| ManagerError::new(crate::error::ErrorCode::Io, "missing file name"))
        .map(|name| name.to_string_lossy().to_string())?;
    let tmp = path.with_file_name(format!(
        ".{file_name}.tmp-{}-{}",
        std::process::id(),
        COUNTER.fetch_add(1, Ordering::SeqCst)
    ));
    let result = (|| -> std::io::Result<()> {
        let mut file = fs::File::create(&tmp)?;
        file.write_all(bytes)?;
        file.sync_all().ok();
        drop(file);
        let backup = path.with_file_name(format!(
            ".{file_name}.bak-{}-{}",
            std::process::id(),
            COUNTER.fetch_add(1, Ordering::SeqCst)
        ));
        let had_dest = path.exists();
        if had_dest {
            if let Err(error) = fs::rename(path, &backup) {
                let _ = fs::remove_file(&tmp);
                return Err(error);
            }
        }
        match fs::rename(&tmp, path) {
            Ok(()) => {
                if had_dest {
                    let _ = fs::remove_file(&backup);
                }
                Ok(())
            }
            Err(error) => {
                if had_dest {
                    let _ = fs::rename(&backup, path);
                }
                let _ = fs::remove_file(&tmp);
                Err(error)
            }
        }
    })();
    result.map_err(|e| ManagerError::io("write", path, &e))
}

/// Reject symlinks and other non-regular files when walking payload directories.
pub fn is_symlink(path: &Path) -> bool {
    fs::symlink_metadata(path)
        .map(|metadata| metadata.file_type().is_symlink())
        .unwrap_or(false)
}

/// Remove empty parent directories up to (not including) `stop`.
pub fn remove_empty_dirs(start: &Path, stop: &Path) {
    let mut current = start.to_path_buf();
    while current != stop && current.starts_with(stop) {
        match fs::remove_dir(&current) {
            Ok(()) => {}
            Err(_) => break,
        }
        match current.parent() {
            Some(parent) => current = parent.to_path_buf(),
            None => break,
        }
    }
}
