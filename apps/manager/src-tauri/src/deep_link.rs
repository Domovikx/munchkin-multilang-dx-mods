//! Deep-link (`munchkin-multilang://...`) support for the manager: protocol
//! registration (Windows HKCU), single-instance loopback forwarding, and the
//! pending URL queue exposed to the frontend.

use std::collections::VecDeque;
use std::io::{BufRead, BufReader, Read, Write};
use std::net::{SocketAddr, TcpListener, TcpStream};
use std::path::Path;
use std::sync::{Arc, Mutex};
use std::time::Duration;
use tauri::{AppHandle, Emitter, Manager};

pub const DEEP_LINK_SCHEME: &str = "munchkin-multilang:";
pub const DEEP_LINK_EVENT: &str = "deep-link";
pub const MAX_DEEP_LINK_LEN: usize = 512;
pub const IPC_PORT: u16 = 47823;
const IPC_GREETING: &[u8] = b"munchkin-multilang-ipc/1\n";

const PROTOCOL_DESCRIPTION: &str = "URL:Munchkin Multilang Manager";
#[cfg_attr(not(windows), allow(dead_code))]
const PROTOCOL_REG_PATH: &str = r"Software\Classes\munchkin-multilang";

/// Shared queue of received deep-link URLs. The initial startup URL is pushed
/// before the frontend asks for it; `take_deep_link` pops the oldest one.
#[derive(Clone, Default)]
pub struct DeepLinkState {
    pending: Arc<Mutex<VecDeque<String>>>,
}

impl DeepLinkState {
    pub fn new() -> Self {
        Self::default()
    }

    pub fn push(&self, url: String) {
        let mut queue = self
            .pending
            .lock()
            .unwrap_or_else(|poisoned| poisoned.into_inner());
        queue.push_back(url);
    }

    pub fn take(&self) -> Option<String> {
        let mut queue = self
            .pending
            .lock()
            .unwrap_or_else(|poisoned| poisoned.into_inner());
        queue.pop_front()
    }
}

fn normalize_deep_link(raw: &str) -> Option<String> {
    if raw.chars().any(char::is_control) {
        return None;
    }
    let trimmed = raw.trim();
    if trimmed.is_empty() || trimmed.len() > MAX_DEEP_LINK_LEN {
        return None;
    }
    let has_scheme = trimmed
        .get(..DEEP_LINK_SCHEME.len())
        .is_some_and(|prefix| prefix.eq_ignore_ascii_case(DEEP_LINK_SCHEME));
    if !has_scheme {
        return None;
    }
    Some(trimmed.to_string())
}

/// Extract the first positional argument (excluding argv0) carrying the
/// `munchkin-multilang:` scheme. Flags (`--...`) and ordinary arguments are
/// ignored; URLs longer than 512 chars or with control characters are rejected.
pub fn extract_deep_link_arg(args: &[String]) -> Option<String> {
    args.iter().skip(1).find_map(|arg| {
        if arg.trim_start().starts_with("--") {
            return None;
        }
        normalize_deep_link(arg)
    })
}

/// Validate a single IPC line (trailing CR/LF delimiter allowed) carrying a
/// deep-link URL.
pub fn validate_url_line(line: &str) -> Option<String> {
    let without_ending = line.trim_end_matches(['\r', '\n']);
    normalize_deep_link(without_ending)
}

/// Command registered under `shell\open\command`: quoted exe path plus `"%1"`.
pub fn protocol_command(exe: &Path) -> String {
    format!("\"{}\" \"%1\"", exe.display())
}

/// Register the `munchkin-multilang` URL protocol in HKCU. Errors are logged
/// and never prevent the manager from launching.
pub fn register_protocol() {
    match std::env::current_exe() {
        Ok(exe) => {
            if let Err(error) = register_protocol_for(&exe) {
                eprintln!("deep-link: failed to register protocol handler: {error}");
            }
        }
        Err(error) => eprintln!("deep-link: cannot resolve current exe: {error}"),
    }
}

#[cfg(windows)]
fn register_protocol_for(exe: &Path) -> std::io::Result<()> {
    register_protocol_in(PROTOCOL_REG_PATH, exe)
}

#[cfg(not(windows))]
fn register_protocol_for(_exe: &Path) -> std::io::Result<()> {
    Ok(())
}

#[cfg(windows)]
fn register_protocol_in(root: &str, exe: &Path) -> std::io::Result<()> {
    use winreg::enums::HKEY_CURRENT_USER;
    use winreg::RegKey;

    let hkcu = RegKey::predef(HKEY_CURRENT_USER);
    let (key, _) = hkcu.create_subkey(root)?;
    key.set_value("", &PROTOCOL_DESCRIPTION)?;
    key.set_value("URL Protocol", &"")?;
    let (command_key, _) = key.create_subkey(r"shell\open\command")?;
    command_key.set_value("", &protocol_command(exe))?;
    Ok(())
}

fn ipc_addr() -> SocketAddr {
    SocketAddr::from(([127, 0, 0, 1], IPC_PORT))
}

/// Bind the loopback single-instance listener. Returns `None` (after logging)
/// when the port cannot be bound; the app then continues normally.
pub fn bind_listener() -> Option<TcpListener> {
    let addr = ipc_addr();
    match TcpListener::bind(addr) {
        Ok(listener) => Some(listener),
        Err(error) => {
            eprintln!("deep-link: cannot bind IPC listener on {addr}: {error}");
            None
        }
    }
}

fn forward_stream(stream: &mut TcpStream, url: &str) -> bool {
    // The first instance binds before its Tauri setup spawns the listener
    // thread, so allow a little time for a cold start to answer the greeting.
    let timeout = Duration::from_millis(1500);
    let _ = stream.set_read_timeout(Some(timeout));
    let _ = stream.set_write_timeout(Some(timeout));
    let mut greeting = vec![0_u8; IPC_GREETING.len()];
    if stream.read_exact(&mut greeting).is_err() || greeting != IPC_GREETING {
        return false;
    }
    stream
        .write_all(format!("{url}\n").as_bytes())
        .and_then(|_| stream.flush())
        .is_ok()
}

/// Forward a startup deep link to an already running instance. Returns `true`
/// only when the listener identifies itself with the manager IPC greeting and
/// accepts the URL; a foreign process on the same port yields `false` so the
/// app still opens its own window.
pub fn forward_to_running_instance(url: &str) -> bool {
    let timeout = Duration::from_millis(500);
    let Ok(mut stream) = TcpStream::connect_timeout(&ipc_addr(), timeout) else {
        return false;
    };
    forward_stream(&mut stream, url)
}

fn focus_main_window(app: &AppHandle) {
    if let Some(window) = app.get_webview_window("main") {
        let _ = window.unminimize();
        let _ = window.show();
        let _ = window.set_focus();
    }
}

fn handle_connection(mut stream: TcpStream, app: &AppHandle, state: &DeepLinkState) {
    if stream
        .write_all(IPC_GREETING)
        .and_then(|_| stream.flush())
        .is_err()
    {
        return;
    }
    let _ = stream.set_read_timeout(Some(Duration::from_millis(1000)));
    let mut reader = BufReader::new(stream).take(2048);
    let mut line = String::new();
    if reader.read_line(&mut line).is_err() {
        return;
    }
    let Some(url) = validate_url_line(&line) else {
        return;
    };
    // Queue first, then notify so a frontend reacting to the event can take it.
    state.push(url.clone());
    let _ = app.emit(DEEP_LINK_EVENT, url);
    focus_main_window(app);
}

/// Start the background IPC listener thread.
pub fn spawn_listener(listener: TcpListener, app: AppHandle, state: DeepLinkState) {
    let _ = std::thread::Builder::new()
        .name("deep-link-ipc".to_string())
        .spawn(move || {
            for stream in listener.incoming() {
                match stream {
                    Ok(stream) => handle_connection(stream, &app, &state),
                    Err(error) => eprintln!("deep-link: IPC accept failed: {error}"),
                }
            }
        });
}

#[cfg(test)]
mod tests {
    use super::*;

    fn args(items: &[&str]) -> Vec<String> {
        items.iter().map(|item| item.to_string()).collect()
    }

    #[test]
    fn extract_deep_link_ignores_flags_and_plain_args() {
        assert_eq!(
            extract_deep_link_arg(&args(&[
                "manager.exe",
                "--selftest",
                "some-arg",
                "https://example.test",
                "munchkin-multilang://install?lang=de",
            ])),
            Some("munchkin-multilang://install?lang=de".to_string())
        );
        assert_eq!(extract_deep_link_arg(&args(&["manager.exe"])), None);
        assert_eq!(
            extract_deep_link_arg(&args(&["manager.exe", "--selftest", "plain"])),
            None
        );
        assert_eq!(
            extract_deep_link_arg(&args(&["manager.exe", "https://example.test"])),
            None
        );
        assert_eq!(
            extract_deep_link_arg(&args(&["manager.exe", "javascript:alert(1)"])),
            None
        );
    }

    #[test]
    fn extract_deep_link_matches_scheme_case_insensitively_and_trims() {
        assert_eq!(
            extract_deep_link_arg(&args(&["manager.exe", "MUNCHKIN-MULTILANG://uninstall",])),
            Some("MUNCHKIN-MULTILANG://uninstall".to_string())
        );
        assert_eq!(
            extract_deep_link_arg(&args(&[
                "manager.exe",
                "  munchkin-multilang://install?lang=zh-CN  ",
            ])),
            Some("munchkin-multilang://install?lang=zh-CN".to_string())
        );
    }

    #[test]
    fn extract_deep_link_rejects_long_and_control_char_urls() {
        let long = format!("munchkin-multilang://install?lang={}", "a".repeat(600));
        assert_eq!(extract_deep_link_arg(&args(&["manager.exe", &long])), None);
        let at_limit = format!(
            "munchkin-multilang://install?x={}",
            "a".repeat(MAX_DEEP_LINK_LEN - "munchkin-multilang://install?x=".len())
        );
        assert_eq!(at_limit.len(), MAX_DEEP_LINK_LEN);
        assert!(extract_deep_link_arg(&args(&["manager.exe", &at_limit])).is_some());
        assert_eq!(
            extract_deep_link_arg(&args(&["manager.exe", "munchkin-multilang://install\n",])),
            None
        );
        assert_eq!(
            extract_deep_link_arg(&args(
                &["manager.exe", "munchkin-multilang://install\u{0}",]
            )),
            None
        );
    }

    #[test]
    fn protocol_command_quotes_exe_path_and_forwards_percent_one() {
        let exe = Path::new(r"C:\Program Files\Munchkin Multilang\manager.exe");
        assert_eq!(
            protocol_command(exe),
            r#""C:\Program Files\Munchkin Multilang\manager.exe" "%1""#
        );
        let portable = Path::new(r"D:\Tools\manager.exe");
        assert_eq!(protocol_command(portable), r#""D:\Tools\manager.exe" "%1""#);
    }

    #[test]
    fn validate_url_line_accepts_only_scheme_lines() {
        assert_eq!(
            validate_url_line("munchkin-multilang://install?lang=ru\n"),
            Some("munchkin-multilang://install?lang=ru".to_string())
        );
        assert_eq!(
            validate_url_line("Munchkin-Multilang://uninstall\r\n"),
            Some("Munchkin-Multilang://uninstall".to_string())
        );
        assert_eq!(validate_url_line("https://example.test\n"), None);
        assert_eq!(validate_url_line("file:///C:/Windows/cmd.exe\n"), None);
        assert_eq!(validate_url_line("\n"), None);
        let long = format!("munchkin-multilang://install?x={}\n", "a".repeat(600));
        assert_eq!(validate_url_line(&long), None);
        assert_eq!(
            validate_url_line("munchkin-multilang://install?lang=ru\u{1}\n"),
            None
        );
    }

    #[test]
    fn queue_takes_oldest_url_once() {
        let state = DeepLinkState::new();
        let clone = state.clone();
        state.push("munchkin-multilang://install?lang=de".to_string());
        clone.push("munchkin-multilang://uninstall".to_string());
        assert_eq!(
            state.take(),
            Some("munchkin-multilang://install?lang=de".to_string())
        );
        assert_eq!(
            clone.take(),
            Some("munchkin-multilang://uninstall".to_string())
        );
        assert_eq!(state.take(), None);
        assert_eq!(clone.take(), None);
    }

    #[test]
    fn ipc_forward_requires_manager_greeting() {
        let listener = TcpListener::bind("127.0.0.1:0").unwrap();
        let addr = listener.local_addr().unwrap();
        let handle = std::thread::spawn(move || {
            let (mut stream, _) = listener.accept().unwrap();
            stream.write_all(IPC_GREETING).unwrap();
            stream.flush().unwrap();
            let mut reader = BufReader::new(stream);
            let mut line = String::new();
            reader.read_line(&mut line).unwrap();
            line
        });
        let mut client = TcpStream::connect(addr).unwrap();
        assert!(forward_stream(
            &mut client,
            "munchkin-multilang://install?lang=de"
        ));
        assert_eq!(
            handle.join().unwrap(),
            "munchkin-multilang://install?lang=de\n"
        );
    }

    #[test]
    fn ipc_forward_rejects_foreign_listener() {
        let listener = TcpListener::bind("127.0.0.1:0").unwrap();
        let addr = listener.local_addr().unwrap();
        let handle = std::thread::spawn(move || {
            let (mut stream, _) = listener.accept().unwrap();
            let _ = stream.write_all(b"HTTP/1.1 200 OK\r\n\r\n");
            let _ = stream.flush();
        });
        let mut client = TcpStream::connect(addr).unwrap();
        assert!(!forward_stream(&mut client, "munchkin-multilang://install"));
        handle.join().unwrap();
    }

    #[cfg(windows)]
    struct RegCleanup {
        root: String,
    }

    #[cfg(windows)]
    impl Drop for RegCleanup {
        fn drop(&mut self) {
            use winreg::enums::HKEY_CURRENT_USER;
            use winreg::RegKey;
            let hkcu = RegKey::predef(HKEY_CURRENT_USER);
            let _ = hkcu.delete_subkey_all(&self.root);
        }
    }

    #[cfg(windows)]
    #[test]
    fn windows_registration_writes_values_and_updates_moved_exe() {
        use winreg::enums::{HKEY_CURRENT_USER, KEY_READ};
        use winreg::RegKey;

        let root = format!(
            r"Software\Classes\_mlx_test_deeplink_{}",
            std::process::id()
        );
        let hkcu = RegKey::predef(HKEY_CURRENT_USER);
        let _ = hkcu.delete_subkey_all(&root);
        let _cleanup = RegCleanup { root: root.clone() };

        let exe = Path::new(r"C:\Program Files\Munchkin Multilang\manager.exe");
        register_protocol_in(&root, exe).unwrap();

        {
            let key = hkcu.open_subkey_with_flags(&root, KEY_READ).unwrap();
            let description: String = key.get_value("").unwrap();
            assert_eq!(description, PROTOCOL_DESCRIPTION);
            let protocol: String = key.get_value("URL Protocol").unwrap();
            assert_eq!(protocol, "");
            let command_key = key
                .open_subkey_with_flags(r"shell\open\command", KEY_READ)
                .unwrap();
            let command: String = command_key.get_value("").unwrap();
            assert_eq!(
                command,
                r#""C:\Program Files\Munchkin Multilang\manager.exe" "%1""#
            );
        }

        // Re-registering from a moved portable exe updates the command in place.
        let moved = Path::new(r"D:\Portable\Munchkin\manager.exe");
        register_protocol_in(&root, moved).unwrap();
        {
            let key = hkcu.open_subkey_with_flags(&root, KEY_READ).unwrap();
            let command_key = key
                .open_subkey_with_flags(r"shell\open\command", KEY_READ)
                .unwrap();
            let command: String = command_key.get_value("").unwrap();
            assert_eq!(command, r#""D:\Portable\Munchkin\manager.exe" "%1""#);
            let protocol: String = key.get_value("URL Protocol").unwrap();
            assert_eq!(protocol, "");
        }
    }
}
