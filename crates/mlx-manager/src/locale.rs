//! Windows system locale detection (for the UI's initial language).

/// Return the user's Windows locale name (e.g. `ru-RU`, `de-DE`), falling back
/// to `LANG`/`LC_ALL` on other platforms and finally `en-US`.
pub fn system_locale() -> String {
    #[cfg(windows)]
    {
        use winreg::RegKey;
        use winreg::enums::{HKEY_CURRENT_USER, KEY_READ};
        let hkcu = RegKey::predef(HKEY_CURRENT_USER);
        if let Ok(key) = hkcu.open_subkey_with_flags(r"Control Panel\International", KEY_READ) {
            if let Ok(value) = key.get_value::<String, _>("LocaleName") {
                let trimmed = value.trim();
                if !trimmed.is_empty() {
                    return trimmed.to_string();
                }
            }
        }
    }
    for var in ["LC_ALL", "LC_MESSAGES", "LANG"] {
        if let Ok(value) = std::env::var(var) {
            let trimmed = value.trim();
            if !trimmed.is_empty() {
                let without_encoding = trimmed.split('.').next().unwrap_or(trimmed);
                return without_encoding.replace('_', "-");
            }
        }
    }
    "en-US".to_string()
}
