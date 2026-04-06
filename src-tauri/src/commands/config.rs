use crate::error::AppError;
use serde_json::Value;
use std::fs;
use std::path::PathBuf;
use std::time::{SystemTime, UNIX_EPOCH};
use tauri::command;

fn settings_path() -> Result<PathBuf, AppError> {
    let home = dirs::home_dir().ok_or_else(|| {
        AppError::SettingsNotFound("Cannot find home directory".into())
    })?;
    Ok(home.join(".claude").join("settings.json"))
}

fn backup_dir() -> Result<PathBuf, AppError> {
    let home = dirs::home_dir().ok_or_else(|| {
        AppError::SettingsNotFound("Cannot find home directory".into())
    })?;
    let backup = home.join(".claude").join("backups");
    fs::create_dir_all(&backup)?;
    Ok(backup)
}

#[command]
pub fn read_claude_settings() -> Result<Value, AppError> {
    let path = settings_path()?;
    if !path.exists() {
        return Err(AppError::SettingsNotFound(path.display().to_string()));
    }
    let content = fs::read_to_string(&path)?;
    let settings: Value = serde_json::from_str(&content)
        .map_err(|e| AppError::SettingsParseError(e.to_string()))?;
    Ok(settings)
}

#[command]
pub fn write_claude_settings(settings: Value) -> Result<(), AppError> {
    let path = settings_path()?;

    // Backup first
    if path.exists() {
        let backup_dir = backup_dir()?;
        let timestamp = SystemTime::now()
            .duration_since(UNIX_EPOCH)
            .unwrap_or_default()
            .as_secs();
        let backup_path = backup_dir.join(format!("settings.json.{}", timestamp));
        fs::copy(&path, &backup_path)?;
    }

    // Atomic write: write to tmp then rename
    let tmp_path = path.with_extension("json.tmp");
    let content = serde_json::to_string_pretty(&settings)
        .map_err(|e| AppError::SettingsWriteError(e.to_string()))?;
    fs::write(&tmp_path, &content)?;
    fs::rename(&tmp_path, &path)?;
    Ok(())
}

#[command]
pub fn get_settings_path() -> Result<String, AppError> {
    let path = settings_path()?;
    Ok(path.display().to_string())
}

/// Update only the env fields in settings.json, preserving everything else
#[command]
pub fn update_claude_env(
    base_url: String,
    auth_token: String,
    model: String,
) -> Result<(), AppError> {
    let mut settings = read_claude_settings()?;

    let env = settings
        .as_object_mut()
        .ok_or_else(|| AppError::SettingsParseError("Settings is not an object".into()))?
        .entry("env")
        .or_insert_with(|| Value::Object(serde_json::Map::new()));

    let env_map = env
        .as_object_mut()
        .ok_or_else(|| AppError::SettingsParseError("env is not an object".into()))?;

    env_map.insert("ANTHROPIC_BASE_URL".into(), Value::String(base_url));
    env_map.insert("ANTHROPIC_AUTH_TOKEN".into(), Value::String(auth_token));
    env_map.insert("ANTHROPIC_MODEL".into(), Value::String(model.clone()));
    env_map.insert(
        "ANTHROPIC_DEFAULT_SONNET_MODEL".into(),
        Value::String(model.clone()),
    );
    env_map.insert(
        "ANTHROPIC_DEFAULT_HAIKU_MODEL".into(),
        Value::String(model.clone()),
    );
    env_map.insert(
        "ANTHROPIC_DEFAULT_OPUS_MODEL".into(),
        Value::String(model.clone()),
    );
    env_map.insert(
        "ANTHROPIC_REASONING_MODEL".into(),
        Value::String(model),
    );

    write_claude_settings(settings)?;
    Ok(())
}
