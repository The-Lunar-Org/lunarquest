mod discord_ipc;
mod process_manager;

use discord_ipc::{ActivityPayload, DiscordIpcStatus, DISCORD_SESSION};
use process_manager::{ActiveGameRecord, GameLaunchConfig};
use serde::{Deserialize, Serialize};
use tauri::{AppHandle, Manager};

#[derive(Debug, Serialize, Deserialize)]
pub struct SystemDiagnosticInfo {
    pub os: String,
    pub arch: String,
    pub app_version: String,
    pub active_processes_count: usize,
    pub discord_running: bool,
}

#[tauri::command]
async fn launch_emulated_game(
    handle: AppHandle,
    app_id: u64,
    game_name: String,
    exec_name: String,
) -> Result<ActiveGameRecord, String> {
    let config = GameLaunchConfig {
        app_id,
        game_name,
        exec_name,
    };
    process_manager::spawn_game_emulation(&handle, config)
}

#[tauri::command]
async fn terminate_emulated_game(exec_name: String) -> Result<String, String> {
    process_manager::stop_game_emulation(&exec_name)?;
    Ok(format!("Terminated emulated process for: {}", exec_name))
}

#[tauri::command]
fn get_active_emulated_games() -> Result<Vec<ActiveGameRecord>, String> {
    Ok(process_manager::get_active_games_list())
}

#[tauri::command]
async fn connect_discord_ipc(
    client_id: String,
    details: Option<String>,
    state: Option<String>,
    large_image_key: Option<String>,
    large_image_text: Option<String>,
    start_timestamp: Option<i64>,
    // Optional: pass the runner_pid from an active emulated game record so Discord
    // validates against the actual game-named process rather than the Tauri host.
    runner_pid: Option<u32>,
) -> Result<String, String> {
    let payload = ActivityPayload {
        client_id,
        details,
        state,
        large_image_key,
        large_image_text,
        start_timestamp,
        runner_pid,
    };

    let mut session = DISCORD_SESSION.lock().await;
    session.connect_and_set_activity(payload).await?;
    Ok("Discord Rich Presence established via local IPC.".to_string())
}

#[tauri::command]
async fn disconnect_discord_ipc() -> Result<String, String> {
    let mut session = DISCORD_SESSION.lock().await;
    session.disconnect().await?;
    Ok("Discord IPC session cleanly terminated.".to_string())
}

#[tauri::command]
async fn get_discord_ipc_status() -> Result<DiscordIpcStatus, String> {
    let session = DISCORD_SESSION.lock().await;
    Ok(session.get_status())
}

#[tauri::command]
async fn fetch_gamelist_gh_mirror(handle: AppHandle) -> Result<String, String> {
    fetch_discord_detectable_games(handle, Some(true)).await
}

#[tauri::command]
async fn fetch_discord_detectable_games(handle: AppHandle, force_refresh: Option<bool>) -> Result<String, String> {
    let app_data_dir = handle
        .path()
        .app_data_dir()
        .map_err(|e| format!("Failed to resolve app data dir: {}", e))?;
    let _ = std::fs::create_dir_all(&app_data_dir);
    let cache_file = app_data_dir.join("detectable_games_cache.json");

    let force = force_refresh.unwrap_or(false);

    // If cache exists and force is false, return cached file if valid
    if !force && cache_file.exists() {
        if let Ok(text) = std::fs::read_to_string(&cache_file) {
            if text.len() > 1000 {
                return Ok(text);
            }
        }
    }

    let client = reqwest::Client::builder()
        .user_agent("Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Safari/537.36")
        .timeout(std::time::Duration::from_secs(25))
        .build()
        .map_err(|e| format!("Failed to create HTTP client: {}", e))?;

    // Primary: Fast GitHub Pages CDN from markterence/discord-quest-completer
    let mirror_url = "https://markterence.github.io/discord-quest-completer/detectable.json";
    if let Ok(res) = client.get(mirror_url).send().await {
        if res.status().is_success() {
            if let Ok(text) = res.text().await {
                if text.len() > 1000 {
                    let _ = std::fs::write(&cache_file, &text);
                    return Ok(text);
                }
            }
        }
    }

    // Fallback: Official Discord API
    let discord_url = "https://discord.com/api/applications/detectable";
    let res = client
        .get(discord_url)
        .send()
        .await
        .map_err(|e| format!("Failed to fetch detectable applications: {}", e))?;

    let text = res
        .text()
        .await
        .map_err(|e| format!("Failed to read response text: {}", e))?;

    if text.len() > 1000 {
        let _ = std::fs::write(&cache_file, &text);
    }

    Ok(text)
}

#[tauri::command]
fn get_system_diagnostic_info() -> Result<SystemDiagnosticInfo, String> {
    let active = process_manager::get_active_games_list();
    
    // Check if Discord is running
    let s = sysinfo::System::new_all();
    let discord_running = s.processes().values().any(|p| {
        let name = p.name().to_string_lossy().to_lowercase();
        name.contains("discord")
    });

    Ok(SystemDiagnosticInfo {
        os: std::env::consts::OS.to_string(),
        arch: std::env::consts::ARCH.to_string(),
        app_version: env!("CARGO_PKG_VERSION").to_string(),
        active_processes_count: active.len(),
        discord_running,
    })
}

#[cfg_attr(mobile, tauri::mobile_entry_point)]
pub fn run() {
    tauri::Builder::default()
        .plugin(tauri_plugin_opener::init())
        .invoke_handler(tauri::generate_handler![
            launch_emulated_game,
            terminate_emulated_game,
            get_active_emulated_games,
            connect_discord_ipc,
            disconnect_discord_ipc,
            get_discord_ipc_status,
            fetch_discord_detectable_games,
            fetch_gamelist_gh_mirror,
            get_system_diagnostic_info
        ])
        .run(tauri::generate_context!())
        .expect("LunarQuest: runtime failure during Tauri application initialization");
}
