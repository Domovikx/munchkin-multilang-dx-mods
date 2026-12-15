//! Safe 7z extraction (sevenz-rust): temp-dir extraction, strict path checks,
//! top-level whitelist, no `..`/absolute paths, no symlinks/reparse points.

use crate::error::{ErrorCode, ManagerError, Result};
use std::collections::HashSet;
use std::fs::{self, File};
use std::io::{self, BufWriter, Write};
use std::path::{Path, PathBuf};

/// Allowed top-level entries in a release archive. Installer only copies the
/// first four; license/notice files are allowed to extract safely but ignored.
pub const ARCHIVE_TOP_LEVEL: &[&str] = &[
    "bepinex",
    "dotnet",
    "winhttp.dll",
    "doorstop_config.ini",
    "license",
    "license-content",
    "notice-fanwork.md",
    "third-party-notices.md",
    "source-offer.md",
    "licenses",
];

/// 4 GiB unpacked guard (a real payload including CoreCLR is well below this).
const MAX_TOTAL_UNPACKED: u64 = 4 * 1024 * 1024 * 1024;
const FILE_ATTRIBUTE_REPARSE_POINT: u32 = 0x400;

#[derive(Debug, Clone, Default, PartialEq, Eq)]
pub struct ExtractSummary {
    pub files: u64,
    pub directories: u64,
    pub bytes: u64,
    pub skipped: Vec<String>,
}

/// Normalise and validate an archive entry name. Returns a relative path built
/// only from normal components, or `unsafe_path`.
pub fn sanitize_entry_name(name: &str) -> Result<PathBuf> {
    let normalized = name.replace('\\', "/");
    if normalized.is_empty() {
        return Err(ManagerError::new(
            ErrorCode::UnsafePath,
            "archive entry has an empty name",
        ));
    }
    if normalized.starts_with('/') || normalized.contains(':') {
        return Err(ManagerError::new(
            ErrorCode::UnsafePath,
            format!("archive entry has an absolute or drive path: {name}"),
        ));
    }
    let trimmed = normalized.trim_end_matches('/');
    if trimmed.is_empty() {
        return Err(ManagerError::new(
            ErrorCode::UnsafePath,
            format!("archive entry has an invalid name: {name}"),
        ));
    }
    let mut out = PathBuf::new();
    for segment in trimmed.split('/') {
        if segment.is_empty()
            || segment == "."
            || segment == ".."
            || segment.contains('\0')
            || segment.ends_with('.')
            || segment.ends_with(' ')
        {
            return Err(ManagerError::new(
                ErrorCode::UnsafePath,
                format!("archive entry has an unsafe path: {name}"),
            ));
        }
        out.push(segment);
    }
    Ok(out)
}

/// True when the first path component is in the archive whitelist.
pub fn is_allowed_archive_path(rel: &Path) -> bool {
    let Some(first) = rel.components().next() else {
        return false;
    };
    let first = first.as_os_str().to_string_lossy().to_lowercase();
    ARCHIVE_TOP_LEVEL.contains(&first.as_str())
}

fn validate_archive_entries(
    path: &Path,
    entries: &[sevenz_rust::SevenZArchiveEntry],
) -> Result<()> {
    let mut seen: HashSet<String> = HashSet::new();
    let mut total: u64 = 0;
    for entry in entries {
        let rel = sanitize_entry_name(&entry.name)?;
        if !is_allowed_archive_path(&rel) {
            return Err(ManagerError::new(
                ErrorCode::NotWhitelisted,
                format!("archive entry is outside the whitelist: {}", entry.name),
            ));
        }
        if entry.has_windows_attributes
            && entry.windows_attributes & FILE_ATTRIBUTE_REPARSE_POINT != 0
        {
            return Err(ManagerError::new(
                ErrorCode::UnsafePath,
                format!("archive entry is a symlink/reparse point: {}", entry.name),
            ));
        }
        let key = rel.to_string_lossy().replace('\\', "/").to_lowercase();
        if !seen.insert(key) {
            return Err(ManagerError::new(
                ErrorCode::UnsafePath,
                format!("archive contains a duplicate entry: {}", entry.name),
            ));
        }
        if entry.is_directory() {
            continue;
        }
        total = total.saturating_add(entry.size());
        if total > MAX_TOTAL_UNPACKED {
            return Err(ManagerError::new(
                ErrorCode::ArchiveInvalid,
                "archive exceeds the maximum unpacked size",
            ));
        }
    }
    let _ = path;
    Ok(())
}

/// Extract a 7z archive into `dest` after validating every entry. Files are
/// written only inside `dest`; the caller should extract into a temp directory
/// and rename it into place.
pub fn extract_archive(
    archive_path: &Path,
    dest: &Path,
    progress: &mut dyn FnMut(u64, u64),
) -> Result<ExtractSummary> {
    let reader = sevenz_rust::SevenZReader::open(archive_path, sevenz_rust::Password::empty())
        .map_err(|error| {
            ManagerError::new(
                ErrorCode::ArchiveInvalid,
                format!("cannot open archive {}: {error}", archive_path.display()),
            )
            .with_path(archive_path)
        })?;
    validate_archive_entries(archive_path, &reader.archive().files)?;
    drop(reader);

    let total_files = {
        let reader = sevenz_rust::SevenZReader::open(archive_path, sevenz_rust::Password::empty())
            .map_err(|error| {
                ManagerError::new(
                    ErrorCode::ArchiveInvalid,
                    format!("cannot open archive {}: {error}", archive_path.display()),
                )
            })?;
        reader
            .archive()
            .files
            .iter()
            .filter(|entry| !entry.is_directory())
            .count() as u64
    };

    if dest.exists() {
        fs::remove_dir_all(dest).map_err(|error| ManagerError::io("clean", dest, &error))?;
    }
    fs::create_dir_all(dest).map_err(|error| ManagerError::io("create", dest, &error))?;

    let mut summary = ExtractSummary::default();
    let mut done: u64 = 0;
    progress(0, total_files);

    let result = sevenz_rust::decompress_file_with_extract_fn(
        archive_path,
        dest,
        |entry, reader, _default_dest| {
            let rel = sanitize_entry_name(&entry.name)
                .map_err(|error| sevenz_rust::Error::other(error.message))?;
            if !is_allowed_archive_path(&rel) {
                return Err(sevenz_rust::Error::other("entry outside whitelist"));
            }
            let target = dest.join(&rel);
            if entry.is_directory() {
                fs::create_dir_all(&target)?;
                return Ok(true);
            }
            if let Some(parent) = target.parent() {
                fs::create_dir_all(parent)?;
            }
            let file = File::create(&target)?;
            let mut writer = BufWriter::new(file);
            let mut buffer = [0_u8; 64 * 1024];
            let mut copied: u64 = 0;
            loop {
                let read = reader.read(&mut buffer)?;
                if read == 0 {
                    break;
                }
                writer.write_all(&buffer[..read])?;
                copied += read as u64;
            }
            writer.flush()?;
            summary.files += 1;
            summary.bytes += copied;
            done += 1;
            progress(done, total_files);
            Ok(true)
        },
    );

    if let Err(error) = result {
        let _ = fs::remove_dir_all(dest);
        let message = error.to_string();
        let code = if message.contains("unsafe") || message.contains("whitelist") {
            ErrorCode::UnsafePath
        } else {
            ErrorCode::ArchiveInvalid
        };
        return Err(ManagerError::new(
            code,
            format!(
                "cannot extract archive {}: {message}",
                archive_path.display()
            ),
        ));
    }
    summary.directories = count_dirs(dest);
    Ok(summary)
}

fn count_dirs(root: &Path) -> u64 {
    let mut count = 0;
    let mut stack = vec![root.to_path_buf()];
    while let Some(dir) = stack.pop() {
        let Ok(entries) = fs::read_dir(&dir) else {
            continue;
        };
        for entry in entries.flatten() {
            if entry.path().is_dir() {
                count += 1;
                stack.push(entry.path());
            }
        }
    }
    count
}

/// Build a 7z archive from a directory tree (used by tests and `--selftest`).
/// Entry names are POSIX paths relative to `source_dir`.
pub fn create_archive_from_dir(
    source_dir: &Path,
    archive_path: &Path,
    top_prefix: &str,
) -> Result<()> {
    if let Some(parent) = archive_path.parent() {
        fs::create_dir_all(parent).map_err(|error| ManagerError::io("create", parent, &error))?;
    }
    let mut writer = sevenz_rust::SevenZWriter::create(archive_path).map_err(|error| {
        ManagerError::new(
            ErrorCode::ArchiveInvalid,
            format!("cannot create archive {}: {error}", archive_path.display()),
        )
    })?;
    let mut files = Vec::new();
    collect_files(source_dir, source_dir, &mut files)?;
    files.sort();
    for (abs, rel) in files {
        let posix = rel
            .components()
            .map(|component| component.as_os_str().to_string_lossy().to_string())
            .collect::<Vec<_>>()
            .join("/");
        let name = if top_prefix.is_empty() {
            posix
        } else {
            format!("{}/{}", top_prefix.trim_matches('/'), posix)
        };
        let mut entry = sevenz_rust::SevenZArchiveEntry::new();
        entry.name = name;
        entry.has_stream = true;
        entry.is_directory = false;
        let file = File::open(&abs).map_err(|error| ManagerError::io("open", &abs, &error))?;
        writer
            .push_archive_entry(entry, Some(file))
            .map_err(|error| {
                ManagerError::new(
                    ErrorCode::ArchiveInvalid,
                    format!("cannot write archive entry: {error}"),
                )
            })?;
    }
    writer.finish().map_err(|error| {
        ManagerError::new(
            ErrorCode::ArchiveInvalid,
            format!("cannot finish archive: {error}"),
        )
    })?;
    Ok(())
}

/// Create a 7z archive from explicit `(entry_name, bytes)` pairs (tests).
pub fn create_archive_from_entries(archive_path: &Path, entries: &[(&str, &[u8])]) -> Result<()> {
    if let Some(parent) = archive_path.parent() {
        fs::create_dir_all(parent).map_err(|error| ManagerError::io("create", parent, &error))?;
    }
    let mut writer = sevenz_rust::SevenZWriter::create(archive_path).map_err(|error| {
        ManagerError::new(
            ErrorCode::ArchiveInvalid,
            format!("cannot create archive: {error}"),
        )
    })?;
    for (name, data) in entries {
        let mut entry = sevenz_rust::SevenZArchiveEntry::new();
        entry.name = (*name).to_string();
        entry.has_stream = true;
        entry.is_directory = (*name).ends_with('/');
        let reader = io::Cursor::new(data.to_vec());
        writer
            .push_archive_entry(entry, Some(reader))
            .map_err(|error| {
                ManagerError::new(
                    ErrorCode::ArchiveInvalid,
                    format!("cannot write archive entry {name}: {error}"),
                )
            })?;
    }
    writer.finish().map_err(|error| {
        ManagerError::new(
            ErrorCode::ArchiveInvalid,
            format!("cannot finish archive: {error}"),
        )
    })?;
    Ok(())
}

fn collect_files(root: &Path, dir: &Path, out: &mut Vec<(PathBuf, PathBuf)>) -> Result<()> {
    let entries = fs::read_dir(dir).map_err(|error| ManagerError::io("read", dir, &error))?;
    for entry in entries {
        let entry = entry.map_err(|error| ManagerError::io("read", dir, &error))?;
        let path = entry.path();
        let metadata =
            fs::symlink_metadata(&path).map_err(|error| ManagerError::io("stat", &path, &error))?;
        if metadata.file_type().is_symlink() {
            continue;
        }
        if metadata.is_dir() {
            collect_files(root, &path, out)?;
        } else if metadata.is_file() {
            let rel = path
                .strip_prefix(root)
                .map_err(|_| ManagerError::new(ErrorCode::Io, "path outside root"))?
                .to_path_buf();
            out.push((path, rel));
        }
    }
    Ok(())
}

#[cfg(test)]
mod tests {
    use super::*;
    use crate::util::TempDir;

    #[test]
    fn extracts_safe_archive_and_reports_progress() {
        let dir = TempDir::new("archive-ok");
        let archive = dir.child("main.7z");
        create_archive_from_entries(
            &archive,
            &[
                (
                    "BepInEx/plugins/MunchkinMultilang/MunchkinMultilang.dll",
                    b"DLL",
                ),
                ("winhttp.dll", b"DOORSTOP"),
                ("LICENSE", b"MIT"),
            ],
        )
        .unwrap();
        let dest = dir.child("out");
        let mut progress = Vec::new();
        let mut callback = |done: u64, total: u64| progress.push((done, total));
        let summary = extract_archive(&archive, &dest, &mut callback).unwrap();
        assert_eq!(summary.files, 3);
        assert_eq!(
            fs::read(dest.join("BepInEx/plugins/MunchkinMultilang/MunchkinMultilang.dll")).unwrap(),
            b"DLL"
        );
        assert_eq!(fs::read(dest.join("LICENSE")).unwrap(), b"MIT");
        assert_eq!(progress.last().copied(), Some((3, 3)));
    }

    #[test]
    fn rejects_path_traversal_and_absolute_names() {
        let dir = TempDir::new("archive-evil");
        let archive = dir.child("evil.7z");
        create_archive_from_entries(&archive, &[("../evil.txt", b"EVIL")]).unwrap();
        let dest = dir.child("out");
        let error = extract_archive(&archive, &dest, &mut |_, _| {}).unwrap_err();
        assert_eq!(error.code, ErrorCode::UnsafePath);
        assert!(!dest.exists());
        assert!(!dir.child("evil.txt").exists());

        let archive2 = dir.child("evil2.7z");
        create_archive_from_entries(&archive2, &[("C:/Windows/evil.txt", b"EVIL")]).unwrap();
        let error = extract_archive(&archive2, &dir.child("out2"), &mut |_, _| {}).unwrap_err();
        assert_eq!(error.code, ErrorCode::UnsafePath);
    }

    #[test]
    fn rejects_non_whitelisted_top_level() {
        let dir = TempDir::new("archive-whitelist");
        let archive = dir.child("bad.7z");
        create_archive_from_entries(
            &archive,
            &[
                ("BepInEx/core/BepInEx.Core.dll", b"OK"),
                ("Munchkin_Data/evil.txt", b"EVIL"),
            ],
        )
        .unwrap();
        let error = extract_archive(&archive, &dir.child("out"), &mut |_, _| {}).unwrap_err();
        assert_eq!(error.code, ErrorCode::NotWhitelisted);
        assert!(!dir.child("out").exists());
    }

    #[test]
    fn rejects_broken_archive() {
        let dir = TempDir::new("archive-broken");
        let archive = dir.child("broken.7z");
        fs::write(&archive, b"not a 7z archive").unwrap();
        let error = extract_archive(&archive, &dir.child("out"), &mut |_, _| {}).unwrap_err();
        assert_eq!(error.code, ErrorCode::ArchiveInvalid);
    }

    #[test]
    fn sanitize_entry_name_rules() {
        assert!(sanitize_entry_name("BepInEx/core/a.dll").is_ok());
        assert_eq!(
            sanitize_entry_name("../x").unwrap_err().code,
            ErrorCode::UnsafePath
        );
        assert_eq!(
            sanitize_entry_name("/abs/x").unwrap_err().code,
            ErrorCode::UnsafePath
        );
        assert_eq!(
            sanitize_entry_name("a/./b").unwrap_err().code,
            ErrorCode::UnsafePath
        );
        assert!(is_allowed_archive_path(Path::new("dotnet/x")));
        assert!(!is_allowed_archive_path(Path::new("Munchkin_Data/x")));
    }
}
