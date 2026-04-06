use serde::{Deserialize, Serialize};
use std::collections::HashMap;

#[derive(Serialize, Deserialize, Debug, Clone, PartialEq)]
#[serde(rename_all = "snake_case")]
pub enum ProviderProtocol {
    Anthropic,
    Openai,
    Gemini,
    Ollama,
    CustomOpenai,
}

#[derive(Serialize, Deserialize, Debug, Clone)]
pub struct ModelInfo {
    pub id: String,
    pub name: String,
    pub litellm_name: String,
}

#[derive(Serialize, Deserialize, Debug, Clone)]
pub struct ProviderConfig {
    pub id: String,
    pub name: String,
    pub protocol: ProviderProtocol,
    #[serde(default)]
    pub litellm_model_prefix: String,
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub api_base: Option<String>,
    #[serde(default)]
    pub requires_api_key: bool,
    #[serde(default)]
    pub requires_proxy: bool,
    #[serde(default)]
    pub available_models: Vec<ModelInfo>,
    #[serde(default)]
    pub icon: String,
    #[serde(default)]
    pub description: String,
    #[serde(default)]
    pub color: String,
}

#[derive(Serialize, Deserialize, Debug, Clone)]
pub struct ApplyConfigRequest {
    pub provider_id: String,
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub api_key: Option<String>,
    pub model: String,
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub custom_api_base: Option<String>,
    #[serde(default)]
    pub extra_params: HashMap<String, String>,
}

pub fn get_all_providers() -> Vec<ProviderConfig> {
    vec![
        ProviderConfig {
            id: "anthropic".into(),
            name: "Anthropic".into(),
            protocol: ProviderProtocol::Anthropic,
            litellm_model_prefix: String::new(),
            api_base: Some("https://api.anthropic.com".into()),
            requires_api_key: true,
            requires_proxy: false,
            available_models: vec![
                ModelInfo { id: "claude-sonnet-4-20250514".into(), name: "Claude Sonnet 4".into(), litellm_name: "claude-sonnet-4-20250514".into() },
                ModelInfo { id: "claude-opus-4-20250514".into(), name: "Claude Opus 4".into(), litellm_name: "claude-opus-4-20250514".into() },
                ModelInfo { id: "claude-3-5-sonnet-20241022".into(), name: "Claude 3.5 Sonnet".into(), litellm_name: "claude-3-5-sonnet-20241022".into() },
            ],
            icon: "anthropic".into(),
            description: "Anthropic direct or compatible endpoint (e.g. Zhipu AI)".into(),
            color: "#D4A574".into(),
        },
        ProviderConfig {
            id: "openai".into(),
            name: "OpenAI".into(),
            protocol: ProviderProtocol::Openai,
            litellm_model_prefix: "openai/".into(),
            api_base: Some("https://api.openai.com/v1".into()),
            requires_api_key: true,
            requires_proxy: true,
            available_models: vec![
                ModelInfo { id: "gpt-4o".into(), name: "GPT-4o".into(), litellm_name: "openai/gpt-4o".into() },
                ModelInfo { id: "gpt-4o-mini".into(), name: "GPT-4o Mini".into(), litellm_name: "openai/gpt-4o-mini".into() },
                ModelInfo { id: "o3".into(), name: "o3".into(), litellm_name: "openai/o3".into() },
                ModelInfo { id: "o4-mini".into(), name: "o4-mini".into(), litellm_name: "openai/o4-mini".into() },
            ],
            icon: "openai".into(),
            description: "OpenAI GPT models".into(),
            color: "#10A37F".into(),
        },
        ProviderConfig {
            id: "deepseek".into(),
            name: "DeepSeek".into(),
            protocol: ProviderProtocol::Openai,
            litellm_model_prefix: "deepseek/".into(),
            api_base: Some("https://api.deepseek.com".into()),
            requires_api_key: true,
            requires_proxy: true,
            available_models: vec![
                ModelInfo { id: "deepseek-chat".into(), name: "DeepSeek Chat".into(), litellm_name: "deepseek/deepseek-chat".into() },
                ModelInfo { id: "deepseek-reasoner".into(), name: "DeepSeek Reasoner".into(), litellm_name: "deepseek/deepseek-reasoner".into() },
            ],
            icon: "deepseek".into(),
            description: "DeepSeek AI models".into(),
            color: "#4D6BFE".into(),
        },
        ProviderConfig {
            id: "gemini".into(),
            name: "Google Gemini".into(),
            protocol: ProviderProtocol::Gemini,
            litellm_model_prefix: "gemini/".into(),
            api_base: Some("https://generativelanguage.googleapis.com".into()),
            requires_api_key: true,
            requires_proxy: true,
            available_models: vec![
                ModelInfo { id: "gemini-2.5-pro".into(), name: "Gemini 2.5 Pro".into(), litellm_name: "gemini/gemini-2.5-pro".into() },
                ModelInfo { id: "gemini-2.5-flash".into(), name: "Gemini 2.5 Flash".into(), litellm_name: "gemini/gemini-2.5-flash".into() },
            ],
            icon: "google".into(),
            description: "Google Gemini models".into(),
            color: "#4285F4".into(),
        },
        ProviderConfig {
            id: "openrouter".into(),
            name: "OpenRouter".into(),
            protocol: ProviderProtocol::Openai,
            litellm_model_prefix: "openrouter/".into(),
            api_base: Some("https://openrouter.ai/api/v1".into()),
            requires_api_key: true,
            requires_proxy: true,
            available_models: vec![
                ModelInfo { id: "anthropic/claude-sonnet-4-20250514".into(), name: "Claude Sonnet 4 (via OR)".into(), litellm_name: "openrouter/anthropic/claude-sonnet-4-20250514".into() },
                ModelInfo { id: "openai/gpt-4o".into(), name: "GPT-4o (via OR)".into(), litellm_name: "openrouter/openai/gpt-4o".into() },
            ],
            icon: "openrouter".into(),
            description: "OpenRouter multi-model gateway".into(),
            color: "#6D28D9".into(),
        },
        ProviderConfig {
            id: "ollama".into(),
            name: "Ollama".into(),
            protocol: ProviderProtocol::Ollama,
            litellm_model_prefix: "ollama/".into(),
            api_base: Some("http://localhost:11434".into()),
            requires_api_key: false,
            requires_proxy: true,
            available_models: vec![
                ModelInfo { id: "llama3.1".into(), name: "Llama 3.1".into(), litellm_name: "ollama/llama3.1".into() },
                ModelInfo { id: "qwen2.5-coder".into(), name: "Qwen 2.5 Coder".into(), litellm_name: "ollama/qwen2.5-coder".into() },
                ModelInfo { id: "deepseek-r1".into(), name: "DeepSeek R1".into(), litellm_name: "ollama/deepseek-r1".into() },
            ],
            icon: "ollama".into(),
            description: "Local models via Ollama".into(),
            color: "#000000".into(),
        },
        ProviderConfig {
            id: "volcengine".into(),
            name: "Volcengine (Doubao)".into(),
            protocol: ProviderProtocol::Openai,
            litellm_model_prefix: "openai/".into(),
            api_base: Some("https://ark.cn-beijing.volces.com/api/v3".into()),
            requires_api_key: true,
            requires_proxy: true,
            available_models: vec![
                ModelInfo { id: "doubao-1.5-pro-32k".into(), name: "Doubao 1.5 Pro 32K".into(), litellm_name: "openai/doubao-1.5-pro-32k".into() },
            ],
            icon: "volcengine".into(),
            description: "ByteDance Volcengine (Doubao)".into(),
            color: "#3370FF".into(),
        },
        ProviderConfig {
            id: "siliconflow".into(),
            name: "SiliconFlow".into(),
            protocol: ProviderProtocol::Openai,
            litellm_model_prefix: "openai/".into(),
            api_base: Some("https://api.siliconflow.cn/v1".into()),
            requires_api_key: true,
            requires_proxy: true,
            available_models: vec![
                ModelInfo { id: "deepseek-ai/DeepSeek-V3".into(), name: "DeepSeek V3".into(), litellm_name: "openai/deepseek-ai/DeepSeek-V3".into() },
                ModelInfo { id: "Qwen/Qwen2.5-72B-Instruct".into(), name: "Qwen 2.5 72B".into(), litellm_name: "openai/Qwen/Qwen2.5-72B-Instruct".into() },
            ],
            icon: "siliconflow".into(),
            description: "SiliconFlow cloud inference".into(),
            color: "#7C3AED".into(),
        },
        ProviderConfig {
            id: "custom".into(),
            name: "Custom Endpoint".into(),
            protocol: ProviderProtocol::CustomOpenai,
            litellm_model_prefix: "openai/".into(),
            api_base: None,
            requires_api_key: false,
            requires_proxy: true,
            available_models: vec![],
            icon: "settings".into(),
            description: "Any OpenAI-compatible endpoint".into(),
            color: "#6B7280".into(),
        },
    ]
}
