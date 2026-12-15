fn main() {
    let args: Vec<String> = std::env::args().skip(1).collect();
    std::process::exit(mlx_manager::cli::run(&args));
}
