mod commands;
mod error;
mod models;

use models::sidecar_state::SidecarState;

#[cfg_attr(mobile, tauri::mobile_entry_point)]
pub fn run() {
    tauri::Builder::default()
        .plugin(tauri_plugin_opener::init())
        .plugin(tauri_plugin_shell::init())
        .plugin(tauri_plugin_dialog::init())
        .plugin(tauri_plugin_fs::init())
        .manage(SidecarState::new())
        .invoke_handler(tauri::generate_handler![
            commands::config::read_claude_settings,
            commands::config::write_claude_settings,
            commands::config::update_claude_env,
            commands::config::get_settings_path,
            commands::sidecar::start_sidecar,
            commands::sidecar::stop_sidecar,
            commands::sidecar::get_sidecar_status,
            commands::providers::get_providers,
            commands::providers::apply_provider_config,
            commands::system::find_available_port,
            commands::system::check_proxy_health,
            commands::profiles::list_profiles,
            commands::profiles::save_profile,
            commands::profiles::delete_profile,
            commands::profiles::apply_profile,
        ])
        .run(tauri::generate_context!())
        .expect("error while running tauri application");
}
