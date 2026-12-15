#![cfg_attr(not(debug_assertions), windows_subsystem = "windows")]

fn main() {
    let args: Vec<String> = std::env::args().collect();
    if let Some(cli) = app_lib::cli_args(&args) {
        std::process::exit(mlx_manager::cli::run(&cli));
    }
    app_lib::run();
}
