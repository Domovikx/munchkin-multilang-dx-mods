use mlx_l10n::po::{
    Categories, filter_untranslated_allowlist, po_compile, po_init, po_stats, pot_from_table,
    qa_po, qa_po_present,
};
use mlx_l10n::{Table, merge, qa_table};
use std::collections::HashSet;
use std::path::{Path, PathBuf};
use std::process::ExitCode;

fn main() -> ExitCode {
    match run() {
        Ok(code) => code,
        Err(message) => {
            eprintln!("error: {message}");
            ExitCode::from(1)
        }
    }
}

fn run() -> Result<ExitCode, String> {
    let args: Vec<String> = std::env::args().skip(1).collect();
    let Some(command) = args.first().map(String::as_str) else {
        print_help();
        return Ok(ExitCode::SUCCESS);
    };

    match command {
        "-h" | "--help" | "help" => {
            print_help();
            Ok(ExitCode::SUCCESS)
        }
        "stats" => {
            let path = args.get(1).ok_or("stats: missing <file>")?;
            let table = read_table(path)?;
            print_json(&table.stats())
        }
        "merge" => {
            let base_path = args.get(1).ok_or("merge: missing <base>")?;
            let translation_path = args.get(2).ok_or("merge: missing <translation>")?;
            let base = read_table(base_path)?;
            let translation = read_table(translation_path)?;
            let (merged, report) = merge(&base, &translation);

            if let Some(path) = flag(&args, "--out") {
                write_atomic(Path::new(path), &merged.render(true))?;
                eprintln!("wrote {path}");
            }
            print_json(&report)
        }
        "qa" => {
            let base_path = args.get(1).ok_or("qa: missing <base>")?;
            let translation_path = args.get(2).ok_or("qa: missing <translation>")?;
            let base = read_table(base_path)?;
            let translation = read_table(translation_path)?;
            let mut issues = qa_table(&base, &translation);
            if let Some(allowlist_path) = flag(&args, "--allowlist") {
                let text = std::fs::read_to_string(allowlist_path)
                    .map_err(|error| format!("cannot read {allowlist_path}: {error}"))?;
                let allowed: HashSet<String> = text
                    .lines()
                    .map(str::trim)
                    .filter(|line| !line.is_empty() && !line.starts_with('#'))
                    .map(ToOwned::to_owned)
                    .collect();
                issues = filter_untranslated_allowlist(issues, &allowed);
            }
            let _ = print_json(&issues)?;
            exit_for_issues(&issues)
        }
        "pot" => {
            let table_path = args.get(1).ok_or("pot: missing <en_table>")?;
            let out_path = flag(&args, "--out").ok_or("pot: missing --out <pot>")?;
            let table = read_table(table_path)?;
            let categories = match flag(&args, "--categories") {
                Some(path) => {
                    let json = std::fs::read_to_string(path)
                        .map_err(|error| format!("cannot read {path}: {error}"))?;
                    Categories::from_json(&json)?
                }
                None => Categories::empty(),
            };
            let (text, report) = pot_from_table(&table, &categories);
            write_atomic(Path::new(out_path), &text)?;
            eprintln!("wrote {out_path}");
            print_json(&report)
        }
        "po-init" => {
            let pot_path = args.get(1).ok_or("po-init: missing <pot>")?;
            let lang = flag(&args, "--lang").ok_or("po-init: missing --lang <lang>")?;
            let out_path = flag(&args, "--out").ok_or("po-init: missing --out <po>")?;
            let pot = std::fs::read_to_string(pot_path)
                .map_err(|error| format!("cannot read {pot_path}: {error}"))?;
            let po = po_init(&pot, lang).map_err(|error| format!("{pot_path}: {error}"))?;
            write_atomic(Path::new(out_path), &po)?;
            let stats = po_stats(&po).map_err(|error| format!("{out_path}: {error}"))?;
            eprintln!("wrote {out_path}");
            print_json(&stats)
        }
        "po-compile" => {
            let po_path = args.get(1).ok_or("po-compile: missing <po>")?;
            let base_path = flag(&args, "--base").ok_or("po-compile: missing --base <en_table>")?;
            let out_path = flag(&args, "--out").ok_or("po-compile: missing --out <txt>")?;
            let po = std::fs::read_to_string(po_path)
                .map_err(|error| format!("cannot read {po_path}: {error}"))?;
            let base = read_table(base_path)?;
            let (compiled, report) =
                po_compile(&po, &base).map_err(|error| format!("{po_path}: {error}"))?;
            write_atomic(Path::new(out_path), &compiled.render(true))?;
            eprintln!("wrote {out_path}");
            print_json(&report)
        }
        "po-qa" => {
            let pot_path = args.get(1).ok_or("po-qa: missing <pot>")?;
            let po_path = args.get(2).ok_or("po-qa: missing <po>")?;
            let pot = std::fs::read_to_string(pot_path)
                .map_err(|error| format!("cannot read {pot_path}: {error}"))?;
            let po = std::fs::read_to_string(po_path)
                .map_err(|error| format!("cannot read {po_path}: {error}"))?;
            let present_only = args.iter().any(|arg| arg == "--present-only");
            let mut issues = if present_only {
                qa_po_present(&pot, &po)
            } else {
                qa_po(&pot, &po)
            }
            .map_err(|error| format!("{po_path}: {error}"))?;
            if let Some(allowlist_path) = flag(&args, "--allowlist") {
                let text = std::fs::read_to_string(allowlist_path)
                    .map_err(|error| format!("cannot read {allowlist_path}: {error}"))?;
                let allowed: HashSet<String> = text
                    .lines()
                    .map(str::trim)
                    .filter(|line| !line.is_empty() && !line.starts_with('#'))
                    .map(ToOwned::to_owned)
                    .collect();
                issues = filter_untranslated_allowlist(issues, &allowed);
            }
            let _ = print_json(&issues)?;
            exit_for_issues(&issues)
        }
        "po-stats" => {
            let po_path = args.get(1).ok_or("po-stats: missing <po>")?;
            let po = std::fs::read_to_string(po_path)
                .map_err(|error| format!("cannot read {po_path}: {error}"))?;
            let stats = po_stats(&po).map_err(|error| format!("{po_path}: {error}"))?;
            print_json(&stats)
        }
        other => Err(format!("unknown command {other:?}; try --help")),
    }
}

fn exit_for_issues(issues: &[mlx_l10n::QaIssue]) -> Result<ExitCode, String> {
    Ok(if issues.is_empty() {
        ExitCode::SUCCESS
    } else {
        ExitCode::from(2)
    })
}

fn flag<'a>(args: &'a [String], name: &str) -> Option<&'a str> {
    args.iter()
        .position(|arg| arg == name)
        .and_then(|index| args.get(index + 1))
        .map(String::as_str)
}

fn read_table(path: &str) -> Result<Table, String> {
    let input =
        std::fs::read_to_string(path).map_err(|error| format!("cannot read {path}: {error}"))?;
    Table::parse(&input).map_err(|error| format!("{path}: {error}"))
}

/// Write via `<path>.part` -> rename so an interrupted run cannot leave a
/// truncated artifact (same rule as the PO hub, `docs/translation/po.md`).
fn write_atomic(path: &Path, text: &str) -> Result<(), String> {
    let mut temporary = path.as_os_str().to_os_string();
    temporary.push(".part");
    let temporary = PathBuf::from(temporary);
    std::fs::write(&temporary, text)
        .map_err(|error| format!("cannot write {}: {error}", temporary.display()))?;
    std::fs::rename(&temporary, path).map_err(|error| {
        let _ = std::fs::remove_file(&temporary);
        format!("cannot write {}: {error}", path.display())
    })
}

fn print_json<T: serde::Serialize>(value: &T) -> Result<ExitCode, String> {
    let text = serde_json::to_string_pretty(value).map_err(|error| error.to_string())?;
    println!("{text}");
    Ok(ExitCode::SUCCESS)
}

fn print_help() {
    println!(
        "mlx-cli — Munchkin Multilang text table tools\n\
         \n\
         Usage:\n\
           mlx-cli stats <file>\n\
           mlx-cli merge <base> <translation> [--out <file>]\n\
           mlx-cli qa <base> <translation>\n\
           mlx-cli pot <en_table> [--categories <json>] --out <pot>\n\
           mlx-cli po-init <pot> --lang <lang> --out <po>\n\
           mlx-cli po-compile <po> --base <en_table> --out <txt>\n\
           mlx-cli po-qa <pot> <po> [--present-only] [--allowlist <file>]\n\
           mlx-cli po-stats <po>\n\
           mlx-cli --help\n\
         \n\
         Table format: key=value per line, UTF-8, first # line is a comment.\n\
         PO: msgctxt = stable key, msgid = English source, msgstr = translation.\n\
         Categories JSON: rules matching exact key or prefix, with category/dlc.\n\
         Exit codes: 0 ok, 1 input error, 2 QA issues."
    );
}
