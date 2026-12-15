//! Progress events shared by core, CLI and the Tauri layer.

use serde::{Deserialize, Serialize};

#[derive(Debug, Clone, PartialEq, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct ProgressEvent {
    /// `download`, `extract`, `install`, `verify`, `uninstall`.
    pub phase: String,
    pub current: u64,
    pub total: u64,
    pub percent: f64,
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub path: Option<String>,
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub message: Option<String>,
}

impl ProgressEvent {
    pub fn new(phase: &str, current: u64, total: u64) -> Self {
        let percent = if total > 0 {
            ((current as f64 / total as f64) * 100.0).clamp(0.0, 100.0)
        } else {
            0.0
        };
        Self {
            phase: phase.to_string(),
            current,
            total,
            percent,
            path: None,
            message: None,
        }
    }

    pub fn with_path(mut self, path: impl Into<String>) -> Self {
        self.path = Some(path.into());
        self
    }

    pub fn with_message(mut self, message: impl Into<String>) -> Self {
        self.message = Some(message.into());
        self
    }
}
