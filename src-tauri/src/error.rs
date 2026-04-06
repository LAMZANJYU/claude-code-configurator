use serde::Serialize;

#[derive(Debug, thiserror::Error)]
pub enum AppError {
    #[error("Settings file not found: {0}")]
    SettingsNotFound(String),

    #[error("Failed to parse settings: {0}")]
    SettingsParseError(String),

    #[error("Failed to write settings: {0}")]
    SettingsWriteError(String),

    #[error("Sidecar not running")]
    SidecarNotRunning,

    #[error("Sidecar already running on port {0}")]
    SidecarAlreadyRunning(u16),

    #[error("Failed to start sidecar: {0}")]
    SidecarStartError(String),

    #[error("Port not available: {0}")]
    PortUnavailable(u16),

    #[error("Provider not found: {0}")]
    ProviderNotFound(String),

    #[error("Invalid configuration: {0}")]
    InvalidConfig(String),

    #[error("IO error: {0}")]
    Io(#[from] std::io::Error),
}

impl Serialize for AppError {
    fn serialize<S>(&self, serializer: S) -> Result<S::Ok, S::Error>
    where
        S: serde::Serializer,
    {
        serializer.serialize_str(self.to_string().as_str())
    }
}
