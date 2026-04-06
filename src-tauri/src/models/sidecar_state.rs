use serde::Serialize;
use std::sync::Mutex;
use std::time::Instant;
use tokio::process::Child;

#[derive(Debug, Clone, Serialize, PartialEq)]
#[serde(rename_all = "snake_case", tag = "state", content = "data")]
pub enum SidecarStatus {
    Stopped,
    Starting,
    Running { port: u16 },
    Error { message: String },
}

pub struct SidecarState {
    // Use std::sync::Mutex for simple data, tokio::sync::Mutex not needed
    pub child: Mutex<Option<Child>>,
    pub port: Mutex<Option<u16>>,
    pub status: Mutex<SidecarStatus>,
    pub config_path: Mutex<Option<String>>,
    pub started_at: Mutex<Option<Instant>>,
}

impl SidecarState {
    pub fn new() -> Self {
        Self {
            child: Mutex::new(None),
            port: Mutex::new(None),
            status: Mutex::new(SidecarStatus::Stopped),
            config_path: Mutex::new(None),
            started_at: Mutex::new(None),
        }
    }
}
