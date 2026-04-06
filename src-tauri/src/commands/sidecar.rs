use crate::error::AppError;
use crate::models::sidecar_state::{SidecarState, SidecarStatus};
use crate::models::provider::ApplyConfigRequest;
use std::path::PathBuf;
use std::time::Instant;
use tauri::{command, AppHandle, State};
use tokio::process::Command;

/// Find the translator.py script
fn translator_script_path() -> Result<PathBuf, AppError> {
    let exe_dir = std::env::current_exe()
        .map_err(|e| AppError::SidecarStartError(format!("Cannot find exe dir: {e}")))?;
    let exe_parent = exe_dir.parent().unwrap_or(std::path::Path::new("."));

    let candidates = vec![
        exe_parent.join("..").join("src-sidecar").join("translator.py"),
        exe_parent.join("src-sidecar").join("translator.py"),
        PathBuf::from("../src-sidecar/translator.py"),
    ];

    for path in &candidates {
        if path.exists() {
            return Ok(path.canonicalize().unwrap_or_else(|_| path.clone()));
        }
    }

    Err(AppError::SidecarStartError(
        "translator.py not found at src-sidecar/translator.py".into(),
    ))
}

#[command]
pub async fn start_sidecar(
    app: AppHandle,
    state: State<'_, SidecarState>,
    request: ApplyConfigRequest,
    litellm_model: String,
) -> Result<u16, AppError> {
    // Check if already running → hot update instead of restart
    let maybe_port = {
        let status = state.status.lock().unwrap();
        match &*status {
            SidecarStatus::Running { port } => Some(*port),
            _ => None,
        }
    };

    if let Some(port) = maybe_port {
        // Sidecar already running — send config update via HTTP
        let client = reqwest::Client::new();
        let mut body = serde_json::json!({
            "model": litellm_model,
        });
        if let Some(ref key) = request.api_key {
            body["api_key"] = serde_json::Value::String(key.clone());
        }
        if let Some(ref base) = request.custom_api_base {
            body["api_base"] = serde_json::Value::String(base.clone());
        }

        let url = format!("http://127.0.0.1:{}/config", port);
        let resp: reqwest::Response = client.post(&url)
            .json(&body)
            .send()
            .await
            .map_err(|e| AppError::SidecarStartError(
                format!("Failed to update sidecar config: {}", e)
            ))?;

        let _ = app;
        return Ok(port);
    }

    // Not running — start fresh
    {
        let mut status = state.status.lock().unwrap();
        *status = SidecarStatus::Starting;
    }

    let port = portpicker::pick_unused_port()
        .ok_or_else(|| AppError::PortUnavailable(0))?;

    let script = translator_script_path()?;

    let mut args: Vec<String> = vec![
        script.display().to_string(),
        "--port".into(),
        port.to_string(),
        "--model".into(),
        litellm_model,
    ];

    if let Some(ref api_key) = request.api_key {
        args.push("--api-key".into());
        args.push(api_key.clone());
    }

    if let Some(ref api_base) = request.custom_api_base {
        args.push("--api-base".into());
        args.push(api_base.clone());
    }

    let child = Command::new("python3")
        .args(&args)
        .stdout(std::process::Stdio::piped())
        .stderr(std::process::Stdio::piped())
        .spawn()
        .map_err(|e| {
            let mut status = state.status.lock().unwrap();
            *status = SidecarStatus::Error {
                message: e.to_string(),
            };
            AppError::SidecarStartError(format!(
                "Failed to start translator: {}. Is Python 3 installed?", e
            ))
        })?;

    {
        let mut c = state.child.lock().unwrap();
        *c = Some(child);
    }
    {
        let mut p = state.port.lock().unwrap();
        *p = Some(port);
    }
    {
        let mut t = state.started_at.lock().unwrap();
        *t = Some(Instant::now());
    }
    {
        let mut cp = state.config_path.lock().unwrap();
        *cp = None;
    }

    // Wait for startup (litellm import is slow on cold start)
    tokio::time::sleep(tokio::time::Duration::from_secs(5)).await;

    // Mark as running
    {
        let mut status = state.status.lock().unwrap();
        *status = SidecarStatus::Running { port };
    }

    let _ = app;
    Ok(port)
}

#[command]
pub async fn stop_sidecar(
    state: State<'_, SidecarState>,
) -> Result<(), AppError> {
    let mut child_opt = {
        let mut guard = state.child.lock().unwrap();
        guard.take()
    };

    if let Some(ref mut child) = child_opt {
        child.kill().await.map_err(|e| {
            AppError::SidecarStartError(format!("Failed to kill sidecar: {}", e))
        })?;
    }

    {
        let mut port = state.port.lock().unwrap();
        *port = None;
    }
    {
        let mut status = state.status.lock().unwrap();
        *status = SidecarStatus::Stopped;
    }
    {
        let mut started_at = state.started_at.lock().unwrap();
        *started_at = None;
    }

    Ok(())
}

#[command]
pub fn get_sidecar_status(state: State<'_, SidecarState>) -> SidecarStatus {
    let status = state.status.lock().unwrap();
    status.clone()
}
