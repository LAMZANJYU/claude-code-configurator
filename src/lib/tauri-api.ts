import { invoke } from "@tauri-apps/api/core";
import type { ApplyConfigRequest } from "@/types/provider";

export async function readClaudeSettings(): Promise<Record<string, unknown>> {
  return invoke("read_claude_settings");
}

export async function writeClaudeSettings(settings: Record<string, unknown>): Promise<void> {
  return invoke("write_claude_settings", { settings });
}

export async function updateClaudeEnv(
  baseUrl: string,
  authToken: string,
  model: string,
): Promise<void> {
  return invoke("update_claude_env", { baseUrl, authToken, model });
}

export async function getSettingsPath(): Promise<string> {
  return invoke("get_settings_path");
}

export async function getProviders() {
  return invoke<{
    id: string;
    name: string;
    protocol: string;
    litellm_model_prefix: string;
    api_base?: string;
    requires_api_key: boolean;
    requires_proxy: boolean;
    available_models: { id: string; name: string; litellm_name: string }[];
    icon: string;
    description: string;
    color: string;
  }[]>("get_providers");
}

export async function applyProviderConfig(request: ApplyConfigRequest): Promise<string> {
  return invoke("apply_provider_config", { request });
}

export async function stopSidecar(): Promise<void> {
  return invoke("stop_sidecar");
}

export async function getSidecarStatus(): Promise<{
  state: string;
  data?: { port?: number; message?: string };
}> {
  return invoke("get_sidecar_status");
}

export async function findAvailablePort(): Promise<number> {
  return invoke("find_available_port");
}

export async function checkProxyHealth(port: number): Promise<boolean> {
  return invoke("check_proxy_health", { port });
}

export interface Profile {
  name: string;
  provider_id: string;
  api_key?: string;
  model: string;
  custom_api_base?: string;
}

export async function listProfiles(): Promise<Profile[]> {
  return invoke("list_profiles");
}

export async function saveProfile(profile: Profile): Promise<void> {
  return invoke("save_profile", { profile });
}

export async function deleteProfile(name: string): Promise<void> {
  return invoke("delete_profile", { name });
}

export async function applyProfile(name: string): Promise<string> {
  return invoke("apply_profile", { name });
}
