export type ProviderProtocol =
  | 'anthropic'
  | 'openai'
  | 'gemini'
  | 'ollama'
  | 'custom_openai';

export interface ModelInfo {
  id: string;
  name: string;
  litellm_name: string;
}

export interface ProviderConfig {
  id: string;
  name: string;
  protocol: ProviderProtocol;
  litellm_model_prefix: string;
  api_base?: string;
  requires_api_key: boolean;
  requires_proxy: boolean;
  available_models: ModelInfo[];
  icon: string;
  description: string;
  color: string;
}

export interface ApplyConfigRequest {
  provider_id: string;
  api_key?: string;
  model: string;
  custom_api_base?: string;
  extra_params: Record<string, string>;
}
