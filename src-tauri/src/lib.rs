mod detectable_games;
mod discord_ipc;
mod process_manager;

use detectable_games::{DetectableGame, GameConflict};
use discord_ipc::{ActivityPayload, DiscordIpcStatus, DISCORD_SESSION};
use process_manager::{ActiveGameRecord, GameLaunchConfig};
use serde::{Deserialize, Serialize};
use tauri::{AppHandle, Emitter, Manager, Runtime};
#[cfg(target_os = "macos")]
use tauri::menu::{Menu, MenuItem, SubmenuBuilder};

#[derive(Debug, Serialize, Deserialize)]
pub struct SystemDiagnosticInfo {
    pub os: String,
    pub arch: String,
    pub app_version: String,
    pub active_processes_count: usize,
    pub discord_running: bool,
}

#[derive(Debug, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct PlatformEnvironment {
    pub os: String,
    pub arch: String,
    pub desktop_environment: Option<String>,
    pub session_type: Option<String>,
    pub is_tiling_wm: bool,
    pub tiling_wm: Option<String>,
}

#[tauri::command]
fn get_platform_environment() -> PlatformEnvironment {
    #[allow(unused_mut)]
    let mut desktop_environment = None;
    #[allow(unused_mut)]
    let mut session_type = None;
    #[allow(unused_mut)]
    let mut is_tiling_wm = false;
    #[allow(unused_mut)]
    let mut tiling_wm = None;

    #[cfg(target_os = "linux")]
    {
        let raw_desktop = std::env::var("XDG_CURRENT_DESKTOP")
            .or_else(|_| std::env::var("DESKTOP_SESSION"))
            .unwrap_or_default()
            .to_lowercase();

        desktop_environment = if raw_desktop.contains("gnome") {
            Some("gnome".to_string())
        } else if raw_desktop.contains("kde") || raw_desktop.contains("plasma") {
            Some("kde".to_string())
        } else if raw_desktop.contains("hyprland") {
            Some("hyprland".to_string())
        } else if raw_desktop.contains("sway") {
            Some("sway".to_string())
        } else if raw_desktop.contains("i3") {
            Some("i3".to_string())
        } else if raw_desktop.trim().is_empty() {
            None
        } else {
            Some(raw_desktop.clone())
        };

        let session = std::env::var("XDG_SESSION_TYPE")
            .unwrap_or_default()
            .to_lowercase();
        session_type = if session.contains("wayland") || std::env::var("WAYLAND_DISPLAY").is_ok() {
            Some("wayland".to_string())
        } else if session.contains("x11") || std::env::var("DISPLAY").is_ok() {
            Some("x11".to_string())
        } else {
            None
        };

        let detected_tiling = if std::env::var("HYPRLAND_INSTANCE_SIGNATURE").is_ok() {
            Some("hyprland".to_string())
        } else if std::env::var("SWAYSOCK").is_ok() {
            Some("sway".to_string())
        } else if std::env::var("I3SOCK").is_ok() {
            Some("i3".to_string())
        } else if raw_desktop.contains("river") {
            Some("river".to_string())
        } else {
            None
        };

        if detected_tiling.is_some() {
            is_tiling_wm = true;
            tiling_wm = detected_tiling;
        }
    }

    PlatformEnvironment {
        os: std::env::consts::OS.to_string(),
        arch: std::env::consts::ARCH.to_string(),
        desktop_environment,
        session_type,
        is_tiling_wm,
        tiling_wm,
    }
}

#[cfg(target_os = "macos")]
fn build_macos_menu<R: Runtime>(handle: &AppHandle<R>) -> tauri::Result<Menu<R>> {
    let app_menu = SubmenuBuilder::new(handle, "LunarQuest")
        .about(None)
        .separator()
        .item(&MenuItem::with_id(
            handle,
            "settings",
            "Settings...",
            true,
            Some("CmdOrCtrl+,"),
        )?)
        .item(&MenuItem::with_id(
            handle,
            "command-palette",
            "Command Palette",
            true,
            Some("CmdOrCtrl+K"),
        )?)
        .separator()
        .item(&MenuItem::with_id(
            handle,
            "update",
            "Check for Updates...",
            true,
            None::<&str>,
        )?)
        .item(&MenuItem::with_id(
            handle,
            "changelog",
            "Changelog",
            true,
            None::<&str>,
        )?)
        .separator()
        .services()
        .separator()
        .hide()
        .hide_others()
        .show_all()
        .separator()
        .quit()
        .build()?;

    let edit_menu = SubmenuBuilder::new(handle, "Edit")
        .undo()
        .redo()
        .separator()
        .cut()
        .copy()
        .paste()
        .select_all()
        .build()?;

    let view_menu = SubmenuBuilder::new(handle, "View")
        .item(&MenuItem::with_id(
            handle,
            "view-catalog",
            "Quests",
            true,
            Some("CmdOrCtrl+1"),
        )?)
        .item(&MenuItem::with_id(
            handle,
            "view-video",
            "Video Quests",
            true,
            Some("CmdOrCtrl+2"),
        )?)
        .item(&MenuItem::with_id(
            handle,
            "view-leaderboard",
            "Leaderboard",
            true,
            Some("CmdOrCtrl+3"),
        )?)
        .item(&MenuItem::with_id(
            handle,
            "view-ipc",
            "Direct IPC",
            true,
            Some("CmdOrCtrl+4"),
        )?)
        .item(&MenuItem::with_id(
            handle,
            "view-runners",
            "Runners",
            true,
            Some("CmdOrCtrl+5"),
        )?)
        .item(&MenuItem::with_id(
            handle,
            "view-diagnostics",
            "Diagnostics",
            true,
            Some("CmdOrCtrl+6"),
        )?)
        .separator()
        .fullscreen()
        .build()?;

    let help_menu = SubmenuBuilder::new(handle, "Help")
        .item(&MenuItem::with_id(
            handle,
            "onboarding",
            "Setup Guide",
            true,
            None::<&str>,
        )?)
        .item(&MenuItem::with_id(
            handle,
            "support",
            "Report or Request",
            true,
            None::<&str>,
        )?)
        .item(&MenuItem::with_id(
            handle,
            "legal",
            "Legal Documentation",
            true,
            None::<&str>,
        )?)
        .build()?;

    Menu::with_items(handle, &[&app_menu, &edit_menu, &view_menu, &help_menu])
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

/// Structured, cache-first registry of Discord's detectable games. Every executable's exact
/// relative path is preserved so the frontend and process manager can materialize matching
/// nested sandbox folders and binary names.
#[tauri::command]
async fn get_detectable_games(
    handle: AppHandle,
    force_refresh: Option<bool>,
) -> Result<Vec<DetectableGame>, String> {
    let app_data_dir = handle
        .path()
        .app_data_dir()
        .map_err(|e| format!("Failed to resolve app data dir: {}", e))?;
    let _ = std::fs::create_dir_all(&app_data_dir);
    detectable_games::fetch_detectable_games(&app_data_dir, force_refresh.unwrap_or(false)).await
}

/// Scan the process table for *other* registered games currently running (e.g. VALORANT), so the
/// UI can warn that Discord prioritizes a foreground/active game over background Quest runners.
#[tauri::command]
fn get_active_game_conflicts(handle: AppHandle) -> Result<Vec<GameConflict>, String> {
    let app_data_dir = handle
        .path()
        .app_data_dir()
        .map_err(|e| format!("Failed to resolve app data dir: {}", e))?;
    Ok(detectable_games::detect_active_game_conflicts(&app_data_dir))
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
async fn fetch_latest_github_release() -> Result<String, String> {
    let client = reqwest::Client::builder()
        .user_agent("LunarQuest-Desktop-App/1.1.0 (macOS/Darwin)")
        .build()
        .map_err(|e| format!("Failed to create HTTP client: {}", e))?;

    let url = "https://api.github.com/repos/The-Lunar-Org/lunarquest/releases/latest";
    let res = client
        .get(url)
        .header("Accept", "application/vnd.github.v3+json")
        .send()
        .await
        .map_err(|e| format!("Failed to connect to GitHub releases: {}", e))?;

    if !res.status().is_success() {
        return Err(format!("GitHub API responded with status {}", res.status()));
    }

    let text = res
        .text()
        .await
        .map_err(|e| format!("Failed to read release data: {}", e))?;

    Ok(text)
}

fn validate_quest_feed_json(text: &str) -> bool {
    if let Ok(val) = serde_json::from_str::<serde_json::Value>(text) {
        if let Some(arr) = val.as_array() {
            return !arr.is_empty()
                && arr.iter().all(|item| {
                    item.get("id").is_some() && item.get("name").is_some()
                })
                && arr.iter().all(|item| {
                    if let Some(execs) = item.get("executables").and_then(|e| e.as_array()) {
                        execs.iter().all(|ex| {
                            ex.get("name")
                                .and_then(|n| n.as_str())
                                .map(|n| !n.contains("..") && !n.starts_with('/') && !n.starts_with('\\'))
                                .unwrap_or(true)
                        })
                    } else {
                        true
                    }
                });
        }
    }
    false
}

#[tauri::command]
async fn fetch_active_quests_feed(handle: AppHandle) -> Result<String, String> {
    let app_data_dir = handle
        .path()
        .app_data_dir()
        .map_err(|e| format!("Failed to resolve app data dir: {}", e))?;
    let _ = std::fs::create_dir_all(&app_data_dir);
    let cache_file = app_data_dir.join("active_quests_cache.json");

    let client = reqwest::Client::builder()
        .user_agent("LunarQuest-Desktop-App/1.1.0")
        .timeout(std::time::Duration::from_secs(10))
        .build()
        .map_err(|e| format!("Failed to create HTTP client: {}", e))?;

    let urls = [
        "https://lunarquest.pages.dev/api/active-quests",
        "https://raw.githubusercontent.com/The-Lunar-Org/lunarquest/main/data/active-quests.json",
        "https://raw.githubusercontent.com/Its-Lunar/lunarquest/main/data/active-quests.json",
    ];

    for url in &urls {
        if let Ok(res) = client.get(*url).send().await {
            if res.status().is_success() {
                if let Ok(text) = res.text().await {
                    if validate_quest_feed_json(&text) {
                        let _ = std::fs::write(&cache_file, &text);
                        return Ok(text);
                    }
                }
            }
        }
    }

    // Fallback: cached file
    if cache_file.exists() {
        if let Ok(text) = std::fs::read_to_string(&cache_file) {
            if validate_quest_feed_json(&text) {
                return Ok(text);
            }
        }
    }

    Err("Could not fetch active quests feed and no valid offline cache available.".to_string())
}

#[tauri::command]
async fn fetch_game_icon_from_discord(app_id: String) -> Result<String, String> {
    let clean_id = app_id.trim();
    if clean_id.is_empty() {
        return Err("Application ID cannot be empty".to_string());
    }

    let client = reqwest::Client::builder()
        .user_agent("Discord/26.0 (Macintosh; OS X 14.5; en-US)")
        .timeout(std::time::Duration::from_secs(6))
        .build()
        .map_err(|e| format!("Client error: {}", e))?;

    // 1. Query Discord's public RPC endpoint
    let rpc_url = format!("https://discord.com/api/v10/applications/{}/rpc", clean_id);
    if let Ok(res) = client.get(&rpc_url).send().await {
        if res.status().is_success() {
            if let Ok(val) = res.json::<serde_json::Value>().await {
                if let Some(icon) = val.get("icon").and_then(|v| v.as_str()) {
                    if !icon.is_empty() {
                        return Ok(format!("https://cdn.discordapp.com/app-icons/{}/{}.png", clean_id, icon));
                    }
                }
                if let Some(bot_avatar) = val.get("bot").and_then(|b| b.get("avatar")).and_then(|a| a.as_str()) {
                    if !bot_avatar.is_empty() {
                        return Ok(format!("https://cdn.discordapp.com/app-icons/{}/{}.png", clean_id, bot_avatar));
                    }
                }
            }
        }
    }

    // 2. Query Discord's detectable application endpoint fallback
    let detectable_url = "https://discord.com/api/applications/detectable";
    if let Ok(res) = client.get(detectable_url).send().await {
        if res.status().is_success() {
            if let Ok(arr) = res.json::<serde_json::Value>().await {
                if let Some(list) = arr.as_array() {
                    for item in list {
                        let id_str = item.get("id").and_then(|v| v.as_str()).map(|s| s.to_string()).or_else(|| {
                            item.get("id").and_then(|v| v.as_i64()).map(|n| n.to_string())
                        });
                        if id_str.as_deref() == Some(clean_id) {
                            if let Some(hash) = item.get("icon_hash").and_then(|v| v.as_str()) {
                                if !hash.is_empty() {
                                    return Ok(format!("https://cdn.discordapp.com/app-icons/{}/{}.png", clean_id, hash));
                                }
                            }
                        }
                    }
                }
            }
        }
    }

    Err(format!("No icon found for application {}", clean_id))
}

#[tauri::command]
async fn submit_in_app_report(
    handle: AppHandle,
    report_type: String,
    title: String,
    description: String,
    contact: Option<String>,
) -> Result<String, String> {
    let app_data_dir = handle
        .path()
        .app_data_dir()
        .map_err(|e| format!("Failed to resolve app data dir: {}", e))?;
    let _ = std::fs::create_dir_all(&app_data_dir);
    let log_file = app_data_dir.join("dispatched_reports.json");

    let timestamp = std::time::SystemTime::now()
        .duration_since(std::time::UNIX_EPOCH)
        .unwrap_or_default()
        .as_secs();

    // LOW-02: Cryptographically unguessable ticket ID
    let random_suffix = uuid::Uuid::new_v4().to_string();
    let ticket_id = format!("LUNAR-{}-{}", timestamp, &random_suffix[..8].to_uppercase());

    // MED-04: Sanitize user input to prevent Discord webhook injection / @everyone abuse
    let sanitize_input = |text: &str, max_len: usize| -> String {
        text.chars()
            .take(max_len)
            .collect::<String>()
            .replace('@', "(at)")
            .replace('`', "'")
    };

    let safe_title = sanitize_input(&title, 128);
    let safe_desc = sanitize_input(&description, 2048);
    let safe_contact = contact
        .as_deref()
        .map(|c| sanitize_input(c, 128))
        .unwrap_or_else(|| "Anonymous User".to_string());

    let report_payload = serde_json::json!({
        "ticket_id": ticket_id,
        "type": report_type,
        "title": safe_title,
        "description": safe_desc,
        "contact": safe_contact,
        "os": std::env::consts::OS,
        "arch": std::env::consts::ARCH,
        "version": env!("CARGO_PKG_VERSION"),
        "timestamp": timestamp,
    });

    let mut reports: Vec<serde_json::Value> = if log_file.exists() {
        let text = std::fs::read_to_string(&log_file).unwrap_or_default();
        serde_json::from_str(&text).unwrap_or_default()
    } else {
        Vec::new()
    };
    reports.push(report_payload.clone());
    let _ = std::fs::write(&log_file, serde_json::to_string_pretty(&reports).unwrap_or_default());

    if let Ok(client) = reqwest::Client::builder()
        .user_agent("LunarQuest-Desktop-App/1.3.1")
        .timeout(std::time::Duration::from_secs(6))
        .build()
    {
        let _ = client
            .post("https://lunarquest.pages.dev/api/reports")
            .json(&report_payload)
            .send()
            .await;
    }

    Ok(ticket_id)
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

fn get_discord_settings_paths() -> Vec<std::path::PathBuf> {
    let mut paths = Vec::new();
    #[cfg(target_os = "macos")]
    {
        if let Ok(home) = std::env::var("HOME") {
            let app_support = std::path::PathBuf::from(home).join("Library/Application Support");
            for dir in &["discord", "discordptb", "discordcanary"] {
                paths.push(app_support.join(dir).join("settings.json"));
            }
        }
    }
    #[cfg(target_os = "windows")]
    {
        if let Ok(appdata) = std::env::var("APPDATA") {
            let base = std::path::PathBuf::from(appdata);
            for dir in &["discord", "discordptb", "discordcanary"] {
                paths.push(base.join(dir).join("settings.json"));
            }
        }
    }
    #[cfg(target_os = "linux")]
    {
        if let Ok(home) = std::env::var("HOME") {
            let config = std::path::PathBuf::from(home).join(".config");
            for dir in &["discord", "discordptb", "discordcanary"] {
                paths.push(config.join(dir).join("settings.json"));
            }
        }
    }
    paths
}

#[tauri::command]
fn check_discord_devtools() -> Result<bool, String> {
    for path in get_discord_settings_paths() {
        if path.exists() {
            if let Ok(content) = std::fs::read_to_string(&path) {
                if let Ok(val) = serde_json::from_str::<serde_json::Value>(&content) {
                    if val.get("DANGEROUS_ENABLE_DEVTOOLS_ONLY_ENABLE_IF_YOU_KNOW_WHAT_YOU_ARE_DOING")
                        .and_then(|v| v.as_bool())
                        == Some(true)
                    {
                        return Ok(true);
                    }
                }
            }
        }
    }
    Ok(false)
}

#[tauri::command]
fn enable_discord_devtools(confirmation_token: String) -> Result<String, String> {
    const REQUIRED_TOKEN: &str = "I_UNDERSTAND_THIS_ENABLES_DISCORD_DEVTOOLS";
    if confirmation_token != REQUIRED_TOKEN {
        return Err("Security Confirmation Failed: Invalid confirmation token provided.".to_string());
    }

    let mut updated_any = false;
    let mut errors = Vec::new();

    for path in get_discord_settings_paths() {
        if let Some(parent) = path.parent() {
            if parent.exists() {
                let mut json_val: serde_json::Value = if path.exists() {
                    let text = std::fs::read_to_string(&path).unwrap_or_else(|_| "{}".to_string());
                    serde_json::from_str(&text).unwrap_or_else(|_| serde_json::json!({}))
                } else {
                    serde_json::json!({})
                };

                if let Some(map) = json_val.as_object_mut() {
                    map.insert(
                        "DANGEROUS_ENABLE_DEVTOOLS_ONLY_ENABLE_IF_YOU_KNOW_WHAT_YOU_ARE_DOING".to_string(),
                        serde_json::Value::Bool(true),
                    );
                    if let Ok(formatted) = serde_json::to_string_pretty(&json_val) {
                        if let Err(e) = std::fs::write(&path, formatted) {
                            errors.push(format!("Failed to write to {:?}: {}", path, e));
                        } else {
                            updated_any = true;
                        }
                    }
                }
            }
        }
    }

    if updated_any {
        Ok("Discord DevTools enabled! Please restart Discord for it to take effect.".to_string())
    } else if !errors.is_empty() {
        Err(errors.join("; "))
    } else {
        Err("No Discord installation directories found.".to_string())
    }
}

fn get_user_onboarding_path() -> Option<std::path::PathBuf> {
    let home = std::env::var("HOME")
        .or_else(|_| std::env::var("USERPROFILE"))
        .ok()?;
    let dir = std::path::PathBuf::from(home).join(".lunarquest");
    let _ = std::fs::create_dir_all(&dir);
    Some(dir.join("onboarding_completed.json"))
}

#[tauri::command]
fn check_onboarding_accepted(handle: AppHandle) -> Result<bool, String> {
    // 1. Check persistent disk file in user's home ~/.lunarquest/
    if let Some(path) = get_user_onboarding_path() {
        if path.exists() {
            if let Ok(content) = std::fs::read_to_string(&path) {
                if let Ok(json) = serde_json::from_str::<serde_json::Value>(&content) {
                    if json.get("accepted").and_then(|v| v.as_bool()).unwrap_or(false) {
                        return Ok(true);
                    }
                }
            }
        }
    }
    // 2. Fallback check in app data directory
    if let Ok(app_dir) = handle.path().app_data_dir() {
        let alt = app_dir.join("onboarding_completed.json");
        if alt.exists() {
            return Ok(true);
        }
    }
    Ok(false)
}

#[tauri::command]
fn save_onboarding_accepted(handle: AppHandle, accepted: bool) -> Result<(), String> {
    let payload = serde_json::json!({
        "accepted": accepted,
        "timestamp": std::time::SystemTime::now()
            .duration_since(std::time::UNIX_EPOCH)
            .unwrap_or_default()
            .as_secs(),
        "version": "v1.3.1"
    });
    if let Some(path) = get_user_onboarding_path() {
        let _ = std::fs::write(&path, payload.to_string());
    }
    if let Ok(app_dir) = handle.path().app_data_dir() {
        let _ = std::fs::create_dir_all(&app_dir);
        let alt = app_dir.join("onboarding_completed.json");
        let _ = std::fs::write(&alt, payload.to_string());
    }
    Ok(())
}

#[cfg_attr(mobile, tauri::mobile_entry_point)]
pub fn run() {
    tauri::Builder::default()
        .plugin(tauri_plugin_opener::init())
        .setup(|app| {
            #[cfg(target_os = "macos")]
            {
                let menu = build_macos_menu(app.handle())?;
                app.set_menu(menu)?;
            }
            let _ = app;
            Ok(())
        })
        .on_menu_event(|app, event| {
            let _ = app.emit("lunarquest://menu", event.id().as_ref().to_string());
        })
        .invoke_handler(tauri::generate_handler![
            get_platform_environment,
            launch_emulated_game,
            terminate_emulated_game,
            get_active_emulated_games,
            connect_discord_ipc,
            disconnect_discord_ipc,
            get_discord_ipc_status,
            fetch_discord_detectable_games,
            fetch_gamelist_gh_mirror,
            get_detectable_games,
            get_active_game_conflicts,
            get_system_diagnostic_info,
            check_discord_devtools,
            enable_discord_devtools,
            fetch_latest_github_release,
            fetch_active_quests_feed,
            fetch_game_icon_from_discord,
            submit_in_app_report,
            check_onboarding_accepted,
            save_onboarding_accepted
        ])
        .build(tauri::generate_context!())
        .expect("LunarQuest: runtime failure during Tauri application initialization")
        .run(|app_handle, event| {
            if let tauri::RunEvent::Exit = event {
                // Guarantee zero orphan emulated processes and empty sandbox folders on quit.
                process_manager::cleanup_all_sessions();
            }
            let _ = app_handle;
        });
}
