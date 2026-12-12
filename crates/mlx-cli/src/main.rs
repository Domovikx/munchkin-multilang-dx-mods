use mlx_l10n::{Table, merge, qa_table};
use std::path::PathBuf;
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
            let out_path = args
                .iter()
                .position(|arg| arg == "--out")
                .and_then(|index| args.get(index + 1))
                .map(PathBuf::from);

            let base = read_table(base_path)?;
            let translation = read_table(translation_path)?;
            let (merged, report) = merge(&base, &translation);

            if let Some(path) = out_path {
                std::fs::write(&path, merged.render(true))
                    .map_err(|error| format!("cannot write {}: {error}", path.display()))?;
                eprintln!("wrote {}", path.display());
            }
            print_json(&report)
        }
        "qa" => {
            let base_path = args.get(1).ok_or("qa: missing <base>")?;
            let translation_path = args.get(2).ok_or("qa: missing <translation>")?;
            let base = read_table(base_path)?;
            let translation = read_table(translation_path)?;
            let issues = qa_table(&base, &translation);
            let _ = print_json(&issues)?;
            Ok(if issues.is_empty() {
                ExitCode::SUCCESS
            } else {
                ExitCode::from(2)
            })
        }
        other => Err(format!("unknown command {other:?}; try --help")),
    }
}

fn read_table(path: &str) -> Result<Table, String> {
    let input =
        std::fs::read_to_string(path).map_err(|error| format!("cannot read {path}: {error}"))?;
    Table::parse(&input).map_err(|error| format!("{path}: {error}"))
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
           mlx-cli --help\n\
         \n\
         Table format: key=value per line, UTF-8, first # line is a comment.\n\
         Exit codes: 0 ok, 1 input error, 2 QA issues."
    );
}
