//! Headless CLI for tests/E2E: `--status`, `--install`, `--update`, `--verify`,
//! `--uninstall`, `--manifest-info`, `--selftest`. Never touches the real game
//! unless a game folder is explicitly detected or passed with `--game`.

use crate::cache::default_cache_root;
use crate::download::HttpDownloader;
use crate::error::{ErrorCode, ManagerError, Result};
use crate::install::{InstallOptions, install_with_options, uninstall_with_options, verify_mod};
use crate::manager::{
    ReleaseSource, check_update, fetch_manifest, install_release, read_offline_manifest,
};
use crate::manifest::load_manifest_file;
use crate::status_for_game;
use serde::Serialize;
use std::path::PathBuf;

const USAGE: &str = r#"mlx-manager (core CLI)
Usage: mlx-manager <command> [options]

Commands:
  --status [--game <dir>] [--language <code>]
  --install (--payload <dir> | --manifest <file>) --language <code> [--dry-run] [--force] [--game <dir>]
  --update  (--payload <dir> | remote) --language <code> [--dry-run] [--force] [--game <dir>]
  --verify [--game <dir>]
  --uninstall [--purge] [--dry-run] [--game <dir>]
  --manifest-info [--manifest <file> | remote]
  --selftest

Options:
  --game <dir>        target game folder (default: detect via MUNCHKIN_DIR / Steam)
  --language <code>   translation language (e.g. ru, de, ja)
  --payload <dir>     offline payload folder
  --manifest <file>   manifest.json file
  --cache-dir <dir>   override cache directory
  --repo <owner/name> GitHub repository for releases
  --base-url <url>    override release base URL
  --dry-run           plan only, do not modify the game folder
  --force             allow mismatched buildid / reinstall same release
  --purge             also remove BepInEx/dotnet/loader on uninstall
"#;

#[derive(Debug, Default)]
struct ParsedArgs {
    command: Option<String>,
    game: Option<PathBuf>,
    language: Option<String>,
    payload: Option<PathBuf>,
    manifest: Option<PathBuf>,
    cache_dir: Option<PathBuf>,
    repo: Option<String>,
    base_url: Option<String>,
    tag: Option<String>,
    dry_run: bool,
    force: bool,
    purge: bool,
    help: bool,
}

fn parse_args(args: &[String]) -> std::result::Result<ParsedArgs, String> {
    let mut parsed = ParsedArgs::default();
    let mut index = 0;
    while index < args.len() {
        let arg = args[index].as_str();
        let mut take_value = |name: &str| -> std::result::Result<String, String> {
            index += 1;
            args.get(index)
                .cloned()
                .ok_or_else(|| format!("missing value for {name}"))
        };
        match arg {
            "--status" | "--install" | "--update" | "--verify" | "--uninstall"
            | "--manifest-info" | "--selftest" => {
                parsed.command = Some(arg.trim_start_matches("--").to_string());
            }
            "--game" => parsed.game = Some(PathBuf::from(take_value("--game")?)),
            "--language" => parsed.language = Some(take_value("--language")?),
            "--payload" => parsed.payload = Some(PathBuf::from(take_value("--payload")?)),
            "--manifest" => parsed.manifest = Some(PathBuf::from(take_value("--manifest")?)),
            "--cache-dir" => parsed.cache_dir = Some(PathBuf::from(take_value("--cache-dir")?)),
            "--repo" => parsed.repo = Some(take_value("--repo")?),
            "--base-url" => parsed.base_url = Some(take_value("--base-url")?),
            "--tag" => parsed.tag = Some(take_value("--tag")?),
            "--dry-run" => parsed.dry_run = true,
            "--force" => parsed.force = true,
            "--purge" => parsed.purge = true,
            "--json" => {}
            "--help" | "-h" => parsed.help = true,
            other => return Err(format!("unknown argument: {other}")),
        }
        index += 1;
    }
    Ok(parsed)
}

fn print_json<T: Serialize>(value: &T) -> Result<()> {
    let text = serde_json::to_string_pretty(value)
        .map_err(|error| ManagerError::new(ErrorCode::Io, error.to_string()))?;
    println!("{text}");
    Ok(())
}

fn resolve_source(args: &ParsedArgs) -> ReleaseSource {
    if args.repo.is_some() || args.base_url.is_some() {
        let env = ReleaseSource::from_env();
        let repo = args.repo.clone().unwrap_or(env.repo);
        let base = args
            .base_url
            .clone()
            .unwrap_or_else(|| format!("https://github.com/{repo}"));
        ReleaseSource {
            repo,
            base_url: base.trim_end_matches('/').to_string(),
        }
    } else {
        ReleaseSource::from_env()
    }
}

fn cache_root(args: &ParsedArgs) -> PathBuf {
    args.cache_dir.clone().unwrap_or_else(default_cache_root)
}

fn resolve_game(args: &ParsedArgs) -> Result<PathBuf> {
    if let Some(game) = &args.game {
        if !crate::steam::looks_like_game_dir(game) {
            return Err(ManagerError::new(
                ErrorCode::NotAGameDir,
                format!(
                    "game folder does not look like Munchkin Digital: {}",
                    game.display()
                ),
            )
            .with_path(game));
        }
        return Ok(game.clone());
    }
    crate::steam::find_game_dir().ok_or_else(|| {
        ManagerError::new(
            ErrorCode::GameNotFound,
            "Munchkin Digital was not found; set MUNCHKIN_DIR or pass --game <dir>",
        )
    })
}

fn run_install_like(args: &ParsedArgs, is_update: bool) -> Result<()> {
    let game = resolve_game(args)?;
    let language = args
        .language
        .clone()
        .ok_or_else(|| ManagerError::new(ErrorCode::InvalidArgument, "--language is required"))?;
    let root = cache_root(args);
    let options = InstallOptions {
        dry_run: args.dry_run,
        manifest: None,
        force_incompatible: args.force,
        tag: args.tag.clone(),
    };

    if let Some(payload) = &args.payload {
        if !payload.is_dir() {
            return Err(ManagerError::new(
                ErrorCode::PayloadInvalid,
                format!("payload folder not found: {}", payload.display()),
            )
            .with_path(payload));
        }
        let manifest = match &args.manifest {
            Some(path) => Some(load_manifest_file(path)?),
            None => read_offline_manifest(payload),
        };
        let install_options = InstallOptions {
            dry_run: args.dry_run,
            manifest: manifest.clone(),
            force_incompatible: args.force,
            tag: args
                .tag
                .clone()
                .or_else(|| manifest.as_ref().map(|m| m.tag.clone())),
        };
        let report =
            install_with_options(&game, payload, &language, &install_options, &mut |_| {})?;
        return print_json(&report);
    }

    let manifest = if let Some(path) = &args.manifest {
        load_manifest_file(path)?
    } else {
        let source = resolve_source(args);
        let downloader = HttpDownloader::new()?;
        let check = check_update(&downloader, &source, &root, Some(&game))?;
        if is_update && !args.force && check.installed && !check.update_available {
            return Err(ManagerError::new(
                ErrorCode::NoUpdate,
                format!("already installed release {}", check.manifest.tag),
            ));
        }
        check.manifest
    };
    let source = resolve_source(args);
    let downloader = HttpDownloader::new()?;
    let report = install_release(
        &downloader,
        &source,
        &root,
        &game,
        &manifest,
        &language,
        &options,
        &mut |_| {},
    )?;
    print_json(&report)
}

fn execute(args: &ParsedArgs) -> std::result::Result<i32, ManagerError> {
    let Some(command) = args.command.as_deref() else {
        eprintln!("{USAGE}");
        return Ok(2);
    };
    match command {
        "status" => {
            let game = resolve_game(args)?;
            let status = status_for_game(Some(&game), args.language.as_deref());
            print_json(&status)?;
            Ok(0)
        }
        "install" => {
            run_install_like(args, false)?;
            Ok(0)
        }
        "update" => {
            run_install_like(args, true)?;
            Ok(0)
        }
        "verify" => {
            let game = resolve_game(args)?;
            let report = verify_mod(&game)?;
            print_json(&report)?;
            Ok(if report.ok { 0 } else { 1 })
        }
        "uninstall" => {
            let game = resolve_game(args)?;
            let report = uninstall_with_options(&game, args.purge, args.dry_run)?;
            print_json(&report)?;
            Ok(0)
        }
        "manifest-info" => {
            if let Some(path) = &args.manifest {
                let manifest = load_manifest_file(path)?;
                print_json(&manifest)?;
            } else {
                let source = resolve_source(args);
                let downloader = HttpDownloader::new()?;
                let fetched = fetch_manifest(&downloader, &source, &cache_root(args))?;
                print_json(&fetched)?;
            }
            Ok(0)
        }
        "selftest" => {
            let report = crate::selftest::run_selftest()?;
            print_json(&report)?;
            Ok(0)
        }
        other => Err(ManagerError::new(
            ErrorCode::InvalidArgument,
            format!("unknown command: {other}"),
        )),
    }
}

/// CLI entry point; returns process exit code.
pub fn run(args: &[String]) -> i32 {
    let parsed = match parse_args(args) {
        Ok(parsed) => parsed,
        Err(message) => {
            let error = ManagerError::new(ErrorCode::InvalidArgument, message);
            let _ = print_json(&serde_json::json!({ "error": error }));
            return 2;
        }
    };
    if parsed.help {
        println!("{USAGE}");
        return 0;
    }
    match execute(&parsed) {
        Ok(code) => code,
        Err(error) => {
            let _ = print_json(&serde_json::json!({ "error": error }));
            1
        }
    }
}

#[cfg(test)]
mod tests {
    use super::*;
    use std::path::Path;

    #[test]
    fn parses_flags_and_selftest_runs() {
        let args: Vec<String> = ["--status", "--game", "C:\\Game", "--language", "ru"]
            .iter()
            .map(|s| s.to_string())
            .collect();
        let parsed = parse_args(&args).unwrap();
        assert_eq!(parsed.command.as_deref(), Some("status"));
        assert_eq!(parsed.language.as_deref(), Some("ru"));
        assert!(parse_args(&["--bogus".to_string()]).is_err());

        let out: Vec<String> = vec!["--selftest".to_string()];
        assert_eq!(run(&out), 0);
    }

    #[test]
    fn status_on_temp_game_returns_json_fields() {
        let dir = crate::util::TempDir::new("cli-status");
        let game = dir.path().join("game");
        std::fs::create_dir_all(game.join("Munchkin_Data")).unwrap();
        std::fs::write(game.join("Munchkin.exe"), b"exe").unwrap();
        let args = vec![
            "--status".to_string(),
            "--game".to_string(),
            game.display().to_string(),
        ];
        let parsed = parse_args(&args).unwrap();
        assert_eq!(execute(&parsed).unwrap(), 0);
        let info = status_for_game(Some(Path::new(&game)), None);
        assert!(info.detected);
        assert!(!info.installed);
    }
}
