use crate::error::AppError;
use tauri::command;

#[command]
pub fn find_available_port() -> Result<u16, AppError> {
    portpicker::pick_unused_port()
        .ok_or_else(|| AppError::PortUnavailable(0))
}

#[command]
pub async fn check_proxy_health(port: u16) -> Result<bool, AppError> {
    let client = reqwest::Client::new();
    let url = format!("http://127.0.0.1:{}/health", port);
    match client
        .get(&url)
        .timeout(std::time::Duration::from_secs(3))
        .send()
        .await
    {
        Ok(resp) => Ok(resp.status().is_success()),
        Err(_) => Ok(false),
    }
}
