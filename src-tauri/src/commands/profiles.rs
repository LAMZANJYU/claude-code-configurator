use serde::{Deserialize, Serialize};
use std::collections::HashMap;
use std::fs;
use std::path::PathBuf;

use crate::commands::providers::apply_provider_config;
use crate::models::provider::ApplyConfigRequest;
use crate::models::sidecar_state::SidecarState;
use tauri::{AppHandle, State};

#[derive(Serialize, Deserialize, Debug, Clone)]
pub struct Profile {
    pub name: String,
    pub provider_id: String,
    pub api_key: Option<String>,
    pub model: String,
    pub custom_api_base: Option<String>,
}

#[derive(Serialize, Deserialize, Debug, Default)]
struct ProfileStore {
    profiles: Vec<Profile>,
}

fn profiles_path() -> Result<PathBuf, String> {
    let home = dirs::home_dir().ok_or("Cannot find home directory")?;
    let dir = home.join(".claude-code-configurator");
    fs::create_dir_all(&dir).map_err(|e| format!("Failed to create config dir: {e}"))?;
    Ok(dir.join("profiles.json"))
}

fn load_store() -> Result<ProfileStore, String> {
    let path = profiles_path()?;
    if !path.exists() {
        return Ok(ProfileStore::default());
    }
    let data = fs::read_to_string(&path).map_err(|e| format!("Failed to read profiles: {e}"))?;
    serde_json::from_str(&data).map_err(|e| format!("Failed to parse profiles: {e}"))
}

fn save_store(store: &ProfileStore) -> Result<(), String> {
    let path = profiles_path()?;
    let data = serde_json::to_string_pretty(store).map_err(|e| format!("Failed to serialize: {e}"))?;
    let tmp = path.with_extension("json.tmp");
    fs::write(&tmp, &data).map_err(|e| format!("Failed to write profiles: {e}"))?;
    fs::rename(&tmp, &path).map_err(|e| format!("Failed to save profiles: {e}"))?;
    Ok(())
}

#[tauri::command]
pub fn list_profiles() -> Result<Vec<Profile>, String> {
    let store = load_store()?;
    Ok(store.profiles)
}

#[tauri::command]
pub fn save_profile(profile: Profile) -> Result<(), String> {
    let mut store = load_store()?;
    if let Some(idx) = store.profiles.iter().position(|p| p.name == profile.name) {
        store.profiles[idx] = profile;
    } else {
        store.profiles.push(profile);
    }
    save_store(&store)
}

#[tauri::command]
pub fn delete_profile(name: String) -> Result<(), String> {
    let mut store = load_store()?;
    store.profiles.retain(|p| p.name != name);
    save_store(&store)
}

#[tauri::command]
pub async fn apply_profile(
    app: AppHandle,
    state: State<'_, SidecarState>,
    name: String,
) -> Result<String, String> {
    let store = load_store()?;
    let profile = store
        .profiles
        .into_iter()
        .find(|p| p.name == name)
        .ok_or(format!("Profile '{name}' not found"))?;

    let request = ApplyConfigRequest {
        provider_id: profile.provider_id,
        api_key: profile.api_key,
        model: profile.model,
        custom_api_base: profile.custom_api_base,
        extra_params: HashMap::new(),
    };

    apply_provider_config(app, state, request)
        .await
        .map_err(|e| e.to_string())
}
