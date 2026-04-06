use crate::commands::config::update_claude_env;
use crate::commands::sidecar::{start_sidecar, stop_sidecar};
use crate::error::AppError;
use crate::models::provider::{get_all_providers, ApplyConfigRequest, ProviderConfig};
use crate::models::sidecar_state::SidecarState;
use tauri::{command, AppHandle, State};

#[command]
pub fn get_providers() -> Vec<ProviderConfig> {
    get_all_providers()
}

#[command]
pub async fn apply_provider_config(
    app: AppHandle,
    state: State<'_, SidecarState>,
    request: ApplyConfigRequest,
) -> Result<String, AppError> {
    let providers = get_all_providers();
    let provider = providers
        .iter()
        .find(|p| p.id == request.provider_id)
        .ok_or_else(|| AppError::ProviderNotFound(request.provider_id.clone()))?;

    if !provider.requires_proxy {
        // Direct connection: stop sidecar, write config directly
        let _ = stop_sidecar(state.clone()).await;

        let base_url = request
            .custom_api_base
            .clone()
            .or_else(|| provider.api_base.clone())
            .unwrap_or_else(|| "https://api.anthropic.com".into());

        let auth_token = request
            .api_key
            .clone()
            .unwrap_or_else(|| "none".into());

        update_claude_env(base_url, auth_token, request.model.clone())?;

        Ok(format!(
            "Applied {} → {}",
            provider.name, request.model
        ))
    } else {
        // Proxy mode: find litellm model name, start or hot-update sidecar
        let litellm_model = provider
            .available_models
            .iter()
            .find(|m| m.id == request.model)
            .map(|m| m.litellm_name.clone())
            .unwrap_or_else(|| {
                format!("{}{}", provider.litellm_model_prefix, request.model)
            });

        let mut req = request.clone();
        if req.custom_api_base.is_none() && provider.api_base.is_some() {
            req.custom_api_base = provider.api_base.clone();
        }

        // start_sidecar handles hot-update: if running, POST /config, otherwise start fresh
        let port = start_sidecar(app, state, req, litellm_model).await?;

        update_claude_env(
            format!("http://127.0.0.1:{}", port),
            "none".into(),
            request.model.clone(),
        )?;

        Ok(format!(
            "Proxy ready on port {} → {} ({})",
            port, provider.name, request.model
        ))
    }
}
