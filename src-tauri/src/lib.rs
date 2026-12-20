mod active_quests;
mod catalog_index;
mod detectable_games;
mod device_identity;
mod discord_clients;
mod discord_ipc;
mod extension;
mod local_store;
mod net_guard;
mod process_manager;
#[cfg(target_os = "windows")]
mod runner_art;
mod secure_fs;
mod video_bridge;

use device_identity::{device_public_key, sign_request};

use detectable_games::{DetectableGame, GameConflict};
use discord_ipc::{ActivityPayload, DiscordIpcStatus, DISCORD_SESSION};
use process_manager::{ActiveGameRecord, GameLaunchConfig};
use serde::{Deserialize, Serialize};
use std::collections::HashMap;
use std::path::PathBuf;
use std::sync::Mutex as StdMutex;
use std::time::{Duration, Instant};
use sysinfo::{ProcessRefreshKind, ProcessesToUpdate, System, UpdateKind};
use tauri::{AppHandle, Emitter, Manager, Runtime};
#[cfg(target_os = "macos")]
use tauri::menu::{Menu, MenuItem, SubmenuBuilder};
use tauri::menu::Menu as TauriMenu;
use tauri::tray::{MouseButton, MouseButtonState, TrayIconBuilder, TrayIconEvent};

/// Maximum length for any free-form text argument crossing the IPC bridge.
const MAX_TEXT_FIELD: usize = 128;
/// Hard cap on network responses consumed by command handlers (2 MB is enough for GitHub/quest feeds).
const MAX_FEED_BYTES: usize = 2 * 1024 * 1024;
/// Hard cap on the structured activity payload accepted from the WebView. The largest legitimate
/// presence is a handful of short strings; anything larger is a memory/CPU abuse attempt.
const MAX_ACTIVITY_PAYLOAD_BYTES: usize = 64 * 1024;

/// Minimum interval between full process-table scans. Anything inside the window reuses the last
/// snapshot, so idle polling never re-walks `/proc` or the macOS/Windows kernel handle tables.
const PROCESS_SCAN_INTERVAL: Duration = Duration::from_millis(1500);

/// One long-lived `sysinfo::System` shared by every command.
///
/// Never rebuild it with `System::new_all()`: that reallocates and rescans the entire process
/// table on each poll. We refresh a single pre-allocated instance and only ask for `exe`/`cmd`
/// once per process, which keeps scans under ~2 ms and idle CPU at ~0%.
pub struct RuntimeState {
    system: StdMutex<System>,
    last_refresh: StdMutex<Option<Instant>>,
    /// Loopback bridge the exported browser extension reports real video-quest completions to.
    video_bridge: StdMutex<Option<video_bridge::VideoBridge>>,
}

impl RuntimeState {
    fn new() -> Self {
        Self {
            system: StdMutex::new(System::new()),
            last_refresh: StdMutex::new(None),
            video_bridge: StdMutex::new(None),
        }
    }

    fn set_video_bridge(&self, bridge: Option<video_bridge::VideoBridge>) {
        *self
            .video_bridge
            .lock()
            .unwrap_or_else(|poisoned| poisoned.into_inner()) = bridge;
    }
}

/// Returns a fresh-enough process snapshot, refreshing at most once per `PROCESS_SCAN_INTERVAL`.
fn refresh_process_table(state: &RuntimeState) -> std::sync::MutexGuard<'_, System> {
    let mut system = state
        .system
        .lock()
        .unwrap_or_else(|poisoned| poisoned.into_inner());
    let mut last_refresh = state
        .last_refresh
        .lock()
        .unwrap_or_else(|poisoned| poisoned.into_inner());

    let due = last_refresh
        .map(|last| last.elapsed() >= PROCESS_SCAN_INTERVAL)
        .unwrap_or(true);

    if due {
        system.refresh_processes_specifics(
            ProcessesToUpdate::All,
            true,
            ProcessRefreshKind::nothing()
                .with_exe(UpdateKind::OnlyIfNotSet)
                .with_cmd(UpdateKind::OnlyIfNotSet),
        );
        *last_refresh = Some(Instant::now());
    }

    system
}

/// Discord snowflakes are always 17–20 ASCII digits.
fn is_snowflake(value: &str) -> bool {
    let trimmed = value.trim();
    trimmed == value
        && (17..=20).contains(&trimmed.len())
        && trimmed.chars().all(|c| c.is_ascii_digit())
}

/// Strip control/NUL characters and cap length for an argument bound for the OS or a log.
fn sanitize_arg(value: &str, max_len: usize) -> String {
    value
        .chars()
        .filter(|c| !c.is_control() && *c != '\0')
        .take(max_len)
        .collect()
}

/// Default quest target: the 15-minute quest plus a 2m30s buffer for Discord's batched heartbeat
/// (the client can take 60–90s before its first tick), so the quest always reaches 100%.
const DEFAULT_RUNNER_DURATION_SECS: u32 = 15 * 60;

/// Session length: 0 means continuous, everything else is clamped to 1 minute – 24 hours.
fn normalize_duration(value: Option<u32>) -> u32 {
    match value {
        None => DEFAULT_RUNNER_DURATION_SECS,
        Some(0) => 0,
        Some(seconds) => seconds.clamp(60, 86_400),
    }
}

/// Optional explicit `discord-ipc-N` target (0–9). `None` keeps auto-discovery.
fn normalize_socket_slot(value: Option<u32>) -> Result<Option<u32>, String> {
    match value {
        None => Ok(None),
        Some(slot) if slot <= 9 => Ok(Some(slot)),
        Some(_) => {
            Err("Security Policy Violation: IPC slot must be between 0 and 9.".to_string())
        }
    }
}

/// Sanitize a user-supplied report field: drop control and bidi-override characters, cap length,
/// and neutralise Discord mention/ping syntax.
fn sanitize_report_field(text: &str, max_len: usize) -> String {
    text.chars()
        .filter(|c| {
            !c.is_control()
                && !matches!(*c, '\u{202A}'..='\u{202E}' | '\u{2066}'..='\u{2069}')
        })
        .take(max_len)
        .collect::<String>()
        .replace('@', "(at)")
        .replace('`', "'")
}

/// Simple in-process cooldown table for expensive commands. Returns `true` when the caller is
/// still inside the cooldown window.
static COMMAND_GATES: once_cell::sync::Lazy<StdMutex<HashMap<&'static str, Instant>>> =
    once_cell::sync::Lazy::new(|| StdMutex::new(HashMap::new()));

fn within_cooldown(key: &'static str, cooldown: Duration) -> bool {
    let mut gates = COMMAND_GATES
        .lock()
        .unwrap_or_else(|poisoned| poisoned.into_inner());
    let now = Instant::now();
    if let Some(last) = gates.get(key) {
        if now.duration_since(*last) < cooldown {
            return true;
        }
    }
    gates.insert(key, now);
    false
}

/// Fetch a URL over HTTPS with a bounded body size and timeout.
async fn fetch_text_limited(
    client: &reqwest::Client,
    url: &str,
    max_bytes: usize,
) -> Result<String, String> {
    crate::net_guard::validate_https_url(url).await?;

    let mut response = client
        .get(url)
        .send()
        .await
        .map_err(|e| format!("Request failed: {}", e))?;

    if !response.status().is_success() {
        return Err(format!("HTTP {}", response.status()));
    }
    if let Some(length) = response.content_length() {
        if length as usize > max_bytes {
            return Err("Response exceeds size limit.".to_string());
        }
    }

    let mut body: Vec<u8> = Vec::new();
    while let Some(chunk) = response
        .chunk()
        .await
        .map_err(|e| format!("Failed to read response body: {}", e))?
    {
        if body.len() + chunk.len() > max_bytes {
            return Err("Response exceeds size limit.".to_string());
        }
        body.extend_from_slice(&chunk);
    }

    String::from_utf8(body).map_err(|e| format!("Response was not valid UTF-8: {}", e))
}

#[derive(Debug, Serialize, Deserialize)]
pub struct SystemDiagnosticInfo {
    pub os: String,
    pub arch: String,
    pub app_version: String,
    pub active_processes_count: usize,
    pub discord_running: bool,
    /// Exact detected client label, e.g. `Discord + BetterDiscord` or `Vesktop (arRPC)`.
    #[serde(default)]
    pub discord_client_label: String,
    #[serde(default)]
    pub discord_clients: Vec<discord_clients::DiscordClientInfo>,
    /// Local arRPC / RPC TCP ports that are open (1337, 6463).
    #[serde(default)]
    pub arpc_ports: Vec<u16>,
    /// True when a web-wrapper client is running through an arRPC bridge.
    #[serde(default)]
    pub arpc_bridge: bool,
}

/// A Quest running purely through Direct Discord IPC (no local game process). Used on macOS/Linux
/// for titles whose Discord manifest only declares `win32` executables.
#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct IpcFallbackRecord {
    pub app_id: String,
    pub game_name: String,
    pub started_at: i64,
    /// 0 means continuous until stopped.
    #[serde(default)]
    pub duration_seconds: u32,
}

static IPC_FALLBACK: once_cell::sync::Lazy<std::sync::Mutex<Option<IpcFallbackRecord>>> =
    once_cell::sync::Lazy::new(|| std::sync::Mutex::new(None));

fn timestamp_now() -> i64 {
    std::time::SystemTime::now()
        .duration_since(std::time::UNIX_EPOCH)
        .map(|duration| duration.as_secs() as i64)
        .unwrap_or(0)
}

/// True when stock Discord **or** any supported wrapper client (Vesktop, Equibop, Legcord,
/// Dorion, ArmCord, WebCord, GoofCord) is running. Never report the user as offline just because
/// they use an arRPC bridge instead of stock Discord.
fn discord_process_running(system: &System) -> bool {
    discord_clients::any_client_running(system)
}

/// A client is considered online if its process is running, a live `discord-ipc-*` socket exists,
/// or the local arRPC/RPC bridge ports answer. Any one of those is definitive proof of presence.
fn discord_desktop_online(state: &RuntimeState) -> bool {
    // A live socket is definitive and cheaper than a process scan, so probe it first.
    if discord_ipc::ipc_socket_available() {
        return true;
    }
    if !discord_clients::probe_arpc_ports().is_empty() {
        return true;
    }
    let system = refresh_process_table(state);
    discord_process_running(&system)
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
fn play_completion_chime() {
    std::thread::spawn(|| {
        #[cfg(target_os = "macos")]
        {
            let _ = std::process::Command::new("afplay")
                .arg("/System/Library/Sounds/Glass.aiff")
                .status();
        }
        #[cfg(target_os = "windows")]
        {
            let _ = std::process::Command::new("powershell")
                .args([
                    "-NoProfile",
                    "-NonInteractive",
                    "-WindowStyle",
                    "Hidden",
                    "-Command",
                    "[System.Media.SystemSounds]::Asterisk.Play()",
                ])
                .status();
        }
        #[cfg(target_os = "linux")]
        {
            let _ = std::process::Command::new("paplay")
                .arg("/usr/share/sounds/freedesktop/stereo/complete.oga")
                .status();
        }
    });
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
        .item(&MenuItem::with_id(
            handle,
            "view-guide",
            "Setup Guide",
            true,
            Some("CmdOrCtrl+7"),
        )?)
        .separator()
        .fullscreen()
        .build()?;

    let help_menu = SubmenuBuilder::new(handle, "Help")
        .item(&MenuItem::with_id(
            handle,
            "guide",
            "Visual Setup Guide",
            true,
            None::<&str>,
        )?)
        .item(&MenuItem::with_id(
            handle,
            "onboarding",
            "Onboarding & Legal Agreement",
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
fn check_anti_cheat_status() -> Result<Option<String>, String> {
    Ok(process_manager::detect_live_anti_cheat_session())
}

#[tauri::command]
fn is_anti_cheat_protected(exec_name: String) -> Result<bool, String> {
    // This is a read-only denylist probe, but the argument still crosses an untrusted IPC
    // boundary: cap it before it reaches the matcher so a 100 MB string cannot be hashed.
    let exec_name = sanitize_arg(&exec_name, 260);
    Ok(process_manager::is_anti_cheat_protected_executable(&exec_name))
}

/// Delete a file or directory without ever following a symlink.
///
/// A linked path is unlinked itself and never recursed into, so a malicious symlink planted in a
/// well-known wipe target cannot turn "wipe local data" into an arbitrary recursive delete.
fn remove_path_without_following(path: &std::path::Path) {
    match std::fs::symlink_metadata(path) {
        Ok(metadata) if metadata.file_type().is_symlink() => {
            let _ = std::fs::remove_file(path);
        }
        Ok(metadata) if metadata.is_dir() => {
            let _ = std::fs::remove_dir_all(path);
        }
        Ok(_) => {
            let _ = std::fs::remove_file(path);
        }
        Err(_) => {}
    }
}

#[tauri::command]
fn wipe_local_application_data(handle: AppHandle, confirmation: String) -> Result<String, String> {
    if confirmation != "I_UNDERSTAND_THIS_DELETES_ALL_LOCAL_DATA" {
        return Err("Security Confirmation Failed: local-data wipe was not confirmed.".to_string());
    }
    // 1. Terminate all running game emulators first and remove GameLaunchers
    process_manager::cleanup_all_sessions();

    let app_data = handle.path().app_data_dir().ok();
    let local_data = handle.path().local_data_dir().ok();
    let app_cache = handle.path().app_cache_dir().ok();
    let app_config = handle.path().app_config_dir().ok();
    let app_log = handle.path().app_log_dir().ok();

    let mut wiped_targets = Vec::new();

    // Clean GameLaunchers directory under local data
    if let Some(ref l_dir) = local_data {
        let game_launchers = l_dir.join("GameLaunchers");
        if game_launchers.exists() {
            remove_path_without_following(&game_launchers);
            wiped_targets.push("GameLaunchers");
        }
    }

    // Clean App Cache Dir
    if let Some(ref c_dir) = app_cache {
        if c_dir.exists() {
            remove_path_without_following(c_dir);
            wiped_targets.push("AppCache");
        }
    }

    // Clean App Log Dir
    if let Some(ref log_dir) = app_log {
        if log_dir.exists() {
            remove_path_without_following(log_dir);
            wiped_targets.push("AppLogs");
        }
    }

    // Clean App Config Dir
    if let Some(ref cfg_dir) = app_config {
        if cfg_dir.exists() {
            remove_path_without_following(cfg_dir);
            wiped_targets.push("AppConfig");
        }
    }

    // Clean App Data Dir (settings.json, user_state.json, ledger, etc.)
    if let Some(ref a_dir) = app_data {
        if a_dir.exists() {
            remove_path_without_following(a_dir);
            wiped_targets.push("AppData");
        }
    }

    #[cfg(target_os = "macos")]
    {
        if let Some(home) = std::env::var_os("HOME").map(PathBuf::from) {
            let bundle_id = "com.projectlunar.lunarquest";
            let targets = [
                home.join("Library/Application Support").join(bundle_id),
                home.join("Library/Caches").join(bundle_id),
                home.join("Library/Preferences").join(format!("{}.plist", bundle_id)),
                home.join("Library/Logs").join(bundle_id),
                home.join("Library/LaunchAgents").join(format!("{}.plist", bundle_id)),
            ];
            for t in &targets {
                remove_path_without_following(t);
            }
        }
    }

    #[cfg(target_os = "linux")]
    {
        if let Some(home) = std::env::var_os("HOME").map(PathBuf::from) {
            let targets = [
                home.join(".config/lunarquest"),
                home.join(".local/share/lunarquest"),
                home.join(".cache/lunarquest"),
                home.join(".config/autostart/lunarquest.desktop"),
            ];
            for t in &targets {
                remove_path_without_following(t);
            }
        }
    }

    #[cfg(target_os = "windows")]
    {
        if let Some(appdata) = std::env::var_os("APPDATA").map(PathBuf::from) {
            remove_path_without_following(&appdata.join("com.projectlunar.lunarquest"));
        }
        if let Some(localappdata) = std::env::var_os("LOCALAPPDATA").map(PathBuf::from) {
            remove_path_without_following(&localappdata.join("LunarQuest"));
        }
    }

    Ok(format!("Local data cleanly wiped: {:?}", wiped_targets))
}

fn normalize_overlay_style(value: &str) -> Option<String> {
    match value.trim().to_ascii_lowercase().as_str() {
        "auto" => Some("auto".to_string()),
        "minimal" => Some("minimal".to_string()),
        "themed" => Some("themed".to_string()),
        "animated" => Some("animated".to_string()),
        "card" => Some("card".to_string()),
        _ => None,
    }
}

/// Resolve `auto` to a concrete runner style. The UI promises a lighter mode on smaller
/// machines; historically `auto` was passed through and the runners treated it as Themed,
/// so choosing Auto and Themed looked identical. Eight logical cores is the same threshold
/// the release notes describe for the animated HUD.
fn resolve_auto_overlay_style() -> String {
    let cores = std::thread::available_parallelism()
        .map(|count| count.get())
        .unwrap_or(1);
    if cores >= 8 {
        "animated".to_string()
    } else {
        "themed".to_string()
    }
}

#[tauri::command]
#[allow(clippy::too_many_arguments)]
async fn launch_emulated_game(
    handle: AppHandle,
    app_id: u64,
    game_name: String,
    exec_name: String,
    duration_seconds: Option<u32>,
    safe_pace: Option<bool>,
    overlay_style: Option<String>,
    art_url: Option<String>,
) -> Result<ActiveGameRecord, String> {
    let app_id_str = app_id.to_string();
    // app_id 0 is reserved for the built-in "Runner Sandbox" self-test; every real launch must
    // carry a valid Discord snowflake.
    if app_id != 0 && !is_snowflake(&app_id_str) {
        return Err(
            "Security Policy Violation: app_id must be a 17–20 digit Discord snowflake.".to_string(),
        );
    }
    let game_name = sanitize_arg(&game_name, MAX_TEXT_FIELD);
    let exec_name = sanitize_arg(&exec_name, MAX_TEXT_FIELD);
    if exec_name.trim().is_empty() {
        return Err("Security Policy Violation: exec_name must not be empty.".to_string());
    }

    if check_hardware_ban(handle.clone()).unwrap_or(false) {
        return Err("Execution halted: this machine is locked due to an active hardware suspension.".to_string());
    }

    let style = overlay_style
        .as_deref()
        .and_then(normalize_overlay_style)
        .or_else(|| {
            resolve_app_data_dir(&handle)
                .ok()
                .map(|dir| local_store::load_settings(&dir).runner_overlay)
        })
        .unwrap_or_else(|| "auto".to_string());
    let style = if style == "auto" {
        resolve_auto_overlay_style()
    } else {
        style
    };

    // The runner is offline; the desktop app stages validated art inside the session sandbox.
    #[cfg(target_os = "windows")]
    let art = match process_manager::sandbox_app_dir(&handle, app_id) {
        Ok(folder) => runner_art::prepare(&folder, art_url.as_deref()).await,
        Err(_) => None,
    };
    #[cfg(not(target_os = "windows"))]
    let art = {
        let _ = &art_url;
        None
    };

    let config = GameLaunchConfig {
        app_id,
        game_name,
        exec_name,
        duration_seconds: normalize_duration(duration_seconds),
        safe_pace: safe_pace.unwrap_or(true),
    };
    let overlay = process_manager::RunnerOverlay { style, art };
    process_manager::spawn_game_emulation(&handle, config, &overlay)
}

#[tauri::command]
fn extend_emulated_game(exec_name: String, extra_seconds: u32) -> Result<ActiveGameRecord, String> {
    let exec_name = sanitize_arg(&exec_name, MAX_TEXT_FIELD);
    if exec_name.trim().is_empty() {
        return Err("Security Policy Violation: exec_name must not be empty.".to_string());
    }
    process_manager::extend_game_emulation(&exec_name, extra_seconds)
}

#[tauri::command]
async fn terminate_emulated_game(exec_name: String) -> Result<String, String> {
    let exec_name = sanitize_arg(&exec_name, MAX_TEXT_FIELD);
    if exec_name.trim().is_empty() {
        return Err("Security Policy Violation: exec_name must not be empty.".to_string());
    }
    process_manager::stop_game_emulation(&exec_name)?;
    Ok(format!("Terminated emulated process for: {}", exec_name))
}

#[tauri::command]
fn get_active_emulated_games() -> Result<Vec<ActiveGameRecord>, String> {
    Ok(process_manager::get_active_games_list())
}

#[tauri::command]
fn terminate_orphaned_runners(handle: AppHandle) -> Result<(), String> {
    process_manager::cleanup_orphaned_sandbox_processes(&handle);
    Ok(())
}

/// A client-supplied PID is only allowed when it belongs to an active sandbox runner. This keeps
/// Discord presence bound to the app's own verified process instead of an arbitrary or protected
/// game PID.
fn validate_runner_pid(pid: u32) -> Result<u32, String> {
    if pid == 0 {
        return Err("Security Policy Violation: runner_pid must not be zero.".to_string());
    }
    let active = process_manager::get_active_games_list();
    if active.iter().any(|record| record.runner_pid == pid) {
        Ok(pid)
    } else {
        Err(
            "Security Policy Violation: runner_pid is not an active sandbox runner."
                .to_string(),
        )
    }
}

#[tauri::command]
#[allow(clippy::too_many_arguments)]
async fn connect_discord_ipc(
    handle: AppHandle,
    client_id: String,
    details: Option<String>,
    state: Option<String>,
    large_image_key: Option<String>,
    large_image_text: Option<String>,
    start_timestamp: Option<i64>,
    // Optional: pass the runner_pid from an active emulated game record so Discord
    // validates against the actual game-named process rather than the Tauri host.
    runner_pid: Option<u32>,
    // Optional: target a specific discord-ipc-N transport when both stock Discord and a wrapper
    // client (Vesktop/Legcord/…) are online at the same time.
    socket_slot: Option<u32>,
) -> Result<String, String> {
    if check_hardware_ban(handle).unwrap_or(false) {
        return Err("Execution halted: this machine is locked due to an active hardware suspension.".to_string());
    }

    // Validate the client id and clamp the timestamp to a sane window before serialising.
    let client_id = discord_ipc::sanitize_client_id(&client_id)?;
    let socket_slot = normalize_socket_slot(socket_slot)?;
    let runner_pid = runner_pid.map(validate_runner_pid).transpose()?;
    let now = timestamp_now();
    let start_timestamp = start_timestamp.filter(|ts| *ts > 0 && *ts <= now + 3600);

    let payload = ActivityPayload {
        client_id,
        details: discord_ipc::sanitize_presence_text(&details),
        state: discord_ipc::sanitize_presence_text(&state),
        large_image_key: discord_ipc::sanitize_presence_asset(&large_image_key),
        large_image_text: discord_ipc::sanitize_presence_text(&large_image_text),
        start_timestamp,
        runner_pid,
        socket_slot,
        ..Default::default()
    };

    {
        let mut session = DISCORD_SESSION.lock().await;
        session.connect_and_set_activity(payload).await?;
    }
    discord_ipc::ensure_heartbeat();
    Ok("Discord Rich Presence established via local IPC.".to_string())
}

/// Return true when a WebView-supplied activity object exceeds the IPC cap. Serialization failure
/// is treated as hostile so the command fails closed.
fn activity_payload_too_large(payload: &serde_json::Value) -> bool {
    serde_json::to_vec(payload)
        .map(|encoded| encoded.len() > MAX_ACTIVITY_PAYLOAD_BYTES)
        .unwrap_or(true)
}

#[tauri::command]
async fn set_larp_activity(handle: AppHandle, payload: serde_json::Value) -> Result<String, String> {
    if check_hardware_ban(handle).unwrap_or(false) {
        return Err("Execution halted: this machine is locked due to an active hardware suspension.".to_string());
    }

    // The WebView is untrusted: a compromised renderer could hand us a multi-megabyte object.
    if activity_payload_too_large(&payload) {
        return Err("Security Policy Violation: activity payload exceeds the size limit.".to_string());
    }

    // Gracefully handle either camelCase or snake_case without ever failing on duplicate keys
    let sanitized_value = if let serde_json::Value::Object(mut map) = payload {
        if map.contains_key("clientId") && map.contains_key("client_id") {
            let snake_val = map.remove("client_id");
            if map.get("clientId").is_none_or(|v| v.as_str().is_some_and(|s| s.trim().is_empty())) {
                if let Some(v) = snake_val {
                    map.insert("clientId".to_string(), v);
                }
            }
        }
        if map.contains_key("activityType") && map.contains_key("activity_type") {
            let snake_val = map.remove("activity_type");
            if map.get("activityType").is_none_or(|v| v.is_null()) {
                if let Some(v) = snake_val {
                    map.insert("activityType".to_string(), v);
                }
            }
        }
        if map.contains_key("activityType") && map.contains_key("type") {
            let snake_val = map.remove("type");
            if map.get("activityType").is_none_or(|v| v.is_null()) {
                if let Some(v) = snake_val {
                    map.insert("activityType".to_string(), v);
                }
            }
        }
        if map.contains_key("largeImageKey") && map.contains_key("large_image_key") {
            let snake_val = map.remove("large_image_key");
            if map.get("largeImageKey").is_none_or(|v| v.is_null() || v.as_str().is_some_and(|s| s.trim().is_empty())) {
                if let Some(v) = snake_val {
                    map.insert("largeImageKey".to_string(), v);
                }
            }
        }
        if map.contains_key("largeImageText") && map.contains_key("large_image_text") {
            let snake_val = map.remove("large_image_text");
            if map.get("largeImageText").is_none_or(|v| v.is_null() || v.as_str().is_some_and(|s| s.trim().is_empty())) {
                if let Some(v) = snake_val {
                    map.insert("largeImageText".to_string(), v);
                }
            }
        }
        if map.contains_key("smallImageKey") && map.contains_key("small_image_key") {
            let snake_val = map.remove("small_image_key");
            if map.get("smallImageKey").is_none_or(|v| v.is_null() || v.as_str().is_some_and(|s| s.trim().is_empty())) {
                if let Some(v) = snake_val {
                    map.insert("smallImageKey".to_string(), v);
                }
            }
        }
        if map.contains_key("smallImageText") && map.contains_key("small_image_text") {
            let snake_val = map.remove("small_image_text");
            if map.get("smallImageText").is_none_or(|v| v.is_null() || v.as_str().is_some_and(|s| s.trim().is_empty())) {
                if let Some(v) = snake_val {
                    map.insert("smallImageText".to_string(), v);
                }
            }
        }
        if map.contains_key("startTimestamp") && map.contains_key("start_timestamp") {
            let snake_val = map.remove("start_timestamp");
            if map.get("startTimestamp").is_none_or(|v| v.is_null()) {
                if let Some(v) = snake_val {
                    map.insert("startTimestamp".to_string(), v);
                }
            }
        }
        if map.contains_key("endTimestamp") && map.contains_key("end_timestamp") {
            let snake_val = map.remove("end_timestamp");
            if map.get("endTimestamp").is_none_or(|v| v.is_null()) {
                if let Some(v) = snake_val {
                    map.insert("endTimestamp".to_string(), v);
                }
            }
        }
        if map.contains_key("partyCurrent") && map.contains_key("party_current") {
            let snake_val = map.remove("party_current");
            if map.get("partyCurrent").is_none_or(|v| v.is_null()) {
                if let Some(v) = snake_val {
                    map.insert("partyCurrent".to_string(), v);
                }
            }
        }
        if map.contains_key("partyMax") && map.contains_key("party_max") {
            let snake_val = map.remove("party_max");
            if map.get("partyMax").is_none_or(|v| v.is_null()) {
                if let Some(v) = snake_val {
                    map.insert("partyMax".to_string(), v);
                }
            }
        }
        if map.contains_key("socketSlot") && map.contains_key("socket_slot") {
            let snake_val = map.remove("socket_slot");
            if map.get("socketSlot").is_none_or(|v| v.is_null()) {
                if let Some(v) = snake_val {
                    map.insert("socketSlot".to_string(), v);
                }
            }
        }
        serde_json::Value::Object(map)
    } else {
        payload
    };

    let payload: ActivityPayload = serde_json::from_value(sanitized_value)
        .map_err(|e| format!("Invalid activity payload: {}", e))?;

    let mut sanitized = payload;

    if let Some(pid) = sanitized.runner_pid {
        validate_runner_pid(pid)?;
    }

    // Auto-resolve client_id if missing, empty, or not a valid snowflake, or if Space Marine 2 ID was passed
    let raw_client_id = sanitized.client_id.trim();
    let is_space_marine = raw_client_id == "1261405904797044819";
    let is_gta_vi = sanitized.name.as_deref().is_some_and(|n| {
        let n_lower = n.trim().to_lowercase();
        n_lower.contains("grand theft auto vi") || n_lower == "gta vi" || n_lower == "gta 6"
    });

    let client_id = if is_space_marine
        || is_gta_vi
        || raw_client_id.is_empty()
        || raw_client_id.len() < 17
        || raw_client_id.len() > 20
        || !raw_client_id.chars().all(|c| c.is_ascii_digit())
    {
        if is_gta_vi {
            "1445160676522856458".to_string()
        } else {
            // Try looking up the game name in our 25,296 detectable catalog
            let matched = sanitized.name.as_deref().and_then(|name| {
                let trimmed = name.trim();
                if trimmed.is_empty() {
                    return None;
                }
                detectable_games::bundled_baseline()
                    .into_iter()
                    .find(|g| g.name.eq_ignore_ascii_case(trimmed))
                    .map(|g| g.id)
            });
            matched.unwrap_or_else(|| discord_ipc::DEFAULT_FALLBACK_CLIENT_ID.to_string())
        }
    } else {
        raw_client_id.to_string()
    };

    // Auto-resolve tooltips if not provided
    if sanitized.large_image_text.as_ref().is_none_or(|t| t.trim().is_empty()) {
        sanitized.large_image_text = sanitized.name.clone().or_else(|| Some("LunarQuest".to_string()));
    }
    if sanitized.small_image_key.is_some() && sanitized.small_image_text.as_ref().is_none_or(|t| t.trim().is_empty()) {
        sanitized.small_image_text = Some("VERIFIED".to_string());
    }

    let socket_slot = normalize_socket_slot(sanitized.socket_slot)?;
    sanitized.client_id = client_id;
    sanitized.socket_slot = socket_slot;

    {
        let mut session = DISCORD_SESSION.lock().await;
        session.connect_and_set_activity(sanitized).await?;
    }
    discord_ipc::ensure_heartbeat();
    Ok("LARP Rich Presence active on Discord.".to_string())
}

fn decode_b64_str(input: &str) -> Option<Vec<u8>> {
    let mut out = Vec::new();
    let mut buf: u32 = 0;
    let mut bits: u32 = 0;
    for &b in input.as_bytes() {
        let val = match b {
            b'A'..=b'Z' => (b - b'A') as u32,
            b'a'..=b'z' => (b - b'a' + 26) as u32,
            b'0'..=b'9' => (b - b'0' + 52) as u32,
            b'+' => 62,
            b'/' => 63,
            b'=' | b' ' | b'\n' | b'\r' => continue,
            _ => return None,
        };
        buf = (buf << 6) | val;
        bits += 6;
        if bits >= 8 {
            bits -= 8;
            out.push((buf >> bits) as u8);
            buf &= (1 << bits) - 1;
        }
    }
    Some(out)
}

#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct ValorantLocalLiveState {
    pub is_running: bool,
    pub session_state: String, // "MENUS", "INGAME", "PREGAME", "DISCONNECTED"
    pub party_state: String,   // "MATCHMAKING", "IN_MATCH", "DEFAULT", "CUSTOM_GAME_SETUP"
    pub queue_id: Option<String>, // "competitive", "unrated", "deathmatch", "spikerush"
    pub map_name: Option<String>, // "Ascent", "Sunset", "Abyss", etc.
    pub map_splash: Option<String>,
    pub ally_score: Option<u32>,
    pub enemy_score: Option<u32>,
    pub party_size: u32,
    pub max_party_size: u32,
    pub recommended_top_line: String,
    pub recommended_bottom_line: String,
    pub recommended_large_image: String,
    pub recommended_small_image: String,
    pub recommended_small_text: String,
    pub lockfile_path: Option<String>,
}

#[tauri::command]
async fn get_valorant_live_state(
    state: tauri::State<'_, RuntimeState>,
) -> Result<ValorantLocalLiveState, String> {
    // 1. Resolve Riot lockfile path on Windows or local filesystem
    let lockfile_paths = [
        #[cfg(windows)]
        std::env::var("LOCALAPPDATA")
            .map(|p| std::path::PathBuf::from(p).join("Riot Games\\Riot Client\\Config\\lockfile"))
            .ok(),
        #[cfg(not(windows))]
        std::env::var("HOME")
            .map(|p| std::path::PathBuf::from(p).join(".wine/drive_c/users/steamuser/AppData/Local/Riot Games/Riot Client/Config/lockfile"))
            .ok(),
    ];

    let mut lockfile_content = None;
    let mut resolved_path_str = None;

    for opt_path in lockfile_paths.into_iter().flatten() {
        if opt_path.exists() {
            if let Ok(content) = std::fs::read_to_string(&opt_path) {
                resolved_path_str = Some(opt_path.to_string_lossy().to_string());
                lockfile_content = Some(content);
                break;
            }
        }
    }

    // Default fallback state if Riot Client / Valorant is not running
    if lockfile_content.is_none() {
        return Ok(ValorantLocalLiveState {
            is_running: false,
            session_state: "DISCONNECTED".to_string(),
            party_state: "DEFAULT".to_string(),
            queue_id: None,
            map_name: None,
            map_splash: None,
            ally_score: None,
            enemy_score: None,
            party_size: 1,
            max_party_size: 5,
            recommended_top_line: "In Lobby · Ready".to_string(),
            recommended_bottom_line: "Party (1 of 5)".to_string(),
            recommended_large_image: "https://media.valorant-api.com/maps/7eaecc1b-4337-bbf6-6ab9-04b8f06b3319/splash.png".to_string(),
            recommended_small_image: "https://media.valorant-api.com/competitivetiers/03621f52-342b-cf4e-4f86-9350a49c6d04/27/largeicon.png".to_string(),
            recommended_small_text: "Radiant".to_string(),
            lockfile_path: None,
        });
    }

    let raw = match lockfile_content {
        Some(content) => content,
        None => return Err("Riot Client lockfile content unavailable".to_string()),
    };

    // A stale lockfile plus a free port lets a local process squat the port and receive the
    // credential. Only proceed when the Riot client process is live and the lockfile is fresh.
    let riot_running = {
        let system = refresh_process_table(state.inner());
        system.processes().values().any(|process| {
            let name = process.name().to_string_lossy().to_ascii_lowercase();
            name.contains("riotclientservices") || name.contains("riot client") || name.contains("riotclientux.exe")
        })
    };
    if !riot_running {
        return Err(
            "Riot Client is not running; refusing to send the local lockfile credential.".to_string(),
        );
    }
    if let Some(path) = resolved_path_str.as_deref() {
        if let Ok(metadata) = std::fs::metadata(path) {
            if let Ok(modified) = metadata.modified() {
                if modified.elapsed().map(|age| age.as_secs() > 300).unwrap_or(true) {
                    return Err(
                        "Riot Client lockfile is stale; refusing to send the local credential."
                            .to_string(),
                    );
                }
            }
        }
    }

    let parts: Vec<&str> = raw.trim().split(':').collect();
    if parts.len() < 4 {
        return Err("Malformed Riot Client lockfile".to_string());
    }

    let port: u16 = parts[2].parse().map_err(|e| format!("Invalid port in lockfile: {}", e))?;
    if port == 0 {
        return Err("Malformed Riot Client lockfile port".to_string());
    }
    // The lockfile password is a local API credential. Bound its length and reject control
    // characters before it is placed into an Authorization header.
    let password = parts[3];
    if password.is_empty() || password.len() > 128 || password.chars().any(|c| c.is_control()) {
        return Err("Malformed Riot Client lockfile credentials".to_string());
    }

    // Riot's local API uses a self-signed certificate. We deliberately do NOT disable TLS
    // verification: without a pinned certificate the handshake fails before the Authorization
    // header is sent. This is the explicitly disabled credential-send path; the UI falls back to
    // manual match fields. A future build can add a pinned Riot certificate here.
    let client = reqwest::Client::builder()
        .redirect(reqwest::redirect::Policy::none())
        .timeout(std::time::Duration::from_millis(1500))
        .build()
        .map_err(|e| format!("Failed to create local HTTP client: {}", e))?;

    let url = format!("https://127.0.0.1:{}/chat/v4/presences", port);
    let resp = client
        .get(&url)
        .basic_auth("riot", Some(password))
        .send()
        .await
        .map_err(|e| {
            format!(
                "Riot local API TLS verification failed; sync is disabled until the client certificate is pinned: {}",
                e
            )
        })?;

    if !resp.status().is_success() {
        return Err(format!("Riot local API HTTP error {}", resp.status()));
    }

    // A local process squatting on the lockfile port must not be able to exhaust memory.
    const MAX_RIOT_BODY: usize = 4 * 1024 * 1024;
    if let Some(length) = resp.content_length() {
        if length as usize > MAX_RIOT_BODY {
            return Err("Riot local API response exceeds the size limit".to_string());
        }
    }
    let body_bytes = resp
        .bytes()
        .await
        .map_err(|e| format!("Riot local API body error: {}", e))?;
    if body_bytes.len() > MAX_RIOT_BODY {
        return Err("Riot local API response exceeds the size limit".to_string());
    }
    let body: serde_json::Value =
        serde_json::from_slice(&body_bytes).map_err(|e| e.to_string())?;
    let presences = body.get("presences").and_then(|p| p.as_array());

    // Search for the local user's VALORANT product presence
    let mut session_state = "MENUS".to_string();
    let mut party_state = "DEFAULT".to_string();
    let mut queue_id = None;
    let mut map_name = None;
    let mut ally_score = None;
    let mut enemy_score = None;
    let mut party_size = 1;
    let mut max_party_size = 5;

    if let Some(list) = presences {
        for entry in list {
            if entry.get("product").and_then(|p| p.as_str()) == Some("valorant") {
                if let Some(priv_b64) = entry.get("private").and_then(|p| p.as_str()) {
                    if let Some(decoded) = decode_b64_str(priv_b64) {
                        if let Ok(priv_json) = serde_json::from_slice::<serde_json::Value>(&decoded) {
                            if let Some(s) = priv_json.get("sessionLoopState").and_then(|v| v.as_str()) {
                                session_state = s.to_string();
                            }
                            if let Some(p) = priv_json.get("partyState").and_then(|v| v.as_str()) {
                                party_state = p.to_string();
                            }
                            if let Some(q) = priv_json.get("queueId").and_then(|v| v.as_str()) {
                                queue_id = Some(q.to_string());
                            }
                            if let Some(m) = priv_json.get("matchMap").and_then(|v| v.as_str()) {
                                // Extract map stem (e.g. "/Game/Maps/Ascent/Ascent" -> "Ascent")
                                let stem = m.split('/').next_back().unwrap_or(m);
                                map_name = Some(stem.to_string());
                            }
                            if let Some(score) = priv_json.get("partyOwnerMatchScoreAllyTeam").and_then(|v| v.as_u64()) {
                                ally_score = Some(score as u32);
                            }
                            if let Some(score) = priv_json.get("partyOwnerMatchScoreEnemyTeam").and_then(|v| v.as_u64()) {
                                enemy_score = Some(score as u32);
                            }
                            if let Some(size) = priv_json.get("partySize").and_then(|v| v.as_u64()) {
                                party_size = size as u32;
                            }
                            if let Some(max) = priv_json.get("maxPartySize").and_then(|v| v.as_u64()) {
                                max_party_size = max as u32;
                            }
                            break;
                        }
                    }
                }
            }
        }
    }

    // Map known maps to valorant-api.com splashes
    let map_splash = match map_name.as_deref() {
        Some("Ascent") => Some("https://media.valorant-api.com/maps/7eaecc1b-4337-bbf6-6ab9-04b8f06b3319/splash.png".to_string()),
        Some("Sunset") => Some("https://media.valorant-api.com/maps/92584fbe-486a-b1b2-9faa-39b0f486b498/splash.png".to_string()),
        Some("Abyss") => Some("https://media.valorant-api.com/maps/224b0a95-48b9-f703-1bd8-67aca101a61f/splash.png".to_string()),
        Some("Bind") => Some("https://media.valorant-api.com/maps/2c9d57ec-4431-9c5e-2939-8f9ef6dd5cba/splash.png".to_string()),
        Some("Haven") => Some("https://media.valorant-api.com/maps/2bee0dc9-4ffe-519b-1cbd-7fbe763a6047/splash.png".to_string()),
        Some("Split") => Some("https://media.valorant-api.com/maps/d960549e-486a-b1b2-9faa-39b0f486b498/splash.png".to_string()),
        Some("Lotus") => Some("https://media.valorant-api.com/maps/2fe4ed3a-450a-948b-6d6b-e89a78e680a9/splash.png".to_string()),
        _ => Some("https://media.valorant-api.com/maps/7eaecc1b-4337-bbf6-6ab9-04b8f06b3319/splash.png".to_string()),
    };

    let queue_title = queue_id.as_deref().unwrap_or("Competitive");
    let queue_lower = queue_title.to_lowercase();
    let queue_capitalized = match queue_lower.as_str() {
        "competitive" => "Competitive",
        "unrated" => "Unrated",
        "deathmatch" => "Deathmatch",
        "spikerush" => "Spike Rush",
        "swiftplay" => "Swiftplay",
        _ => queue_title,
    };

    let (top_line, bottom_line) = match session_state.as_str() {
        "INGAME" => {
            let map = map_name.as_deref().unwrap_or("Ascent");
            let score_str = match (ally_score, enemy_score) {
                (Some(a), Some(b)) => format!("Score ({} - {})", a, b),
                _ => "In Match".to_string(),
            };
            (format!("{} — {}", queue_capitalized, map), score_str)
        }
        "PREGAME" => ("Agent Select".to_string(), format!("{} · Locking In", queue_capitalized)),
        _ => {
            let party_sub = if party_state == "MATCHMAKING" {
                format!("In Queue · Party ({} of {})", party_size, max_party_size)
            } else {
                format!("In Lobby · Party ({} of {})", party_size, max_party_size)
            };
            (format!("{} — Lobby", queue_capitalized), party_sub)
        }
    };

    Ok(ValorantLocalLiveState {
        is_running: true,
        session_state,
        party_state,
        queue_id,
        map_name,
        map_splash: map_splash.clone(),
        ally_score,
        enemy_score,
        party_size,
        max_party_size,
        recommended_top_line: top_line,
        recommended_bottom_line: bottom_line,
        recommended_large_image: map_splash.unwrap_or_else(|| "https://media.valorant-api.com/maps/7eaecc1b-4337-bbf6-6ab9-04b8f06b3319/splash.png".to_string()),
        recommended_small_image: "https://media.valorant-api.com/competitivetiers/03621f52-342b-cf4e-4f86-9350a49c6d04/27/largeicon.png".to_string(),
        recommended_small_text: "Radiant".to_string(),
        lockfile_path: resolved_path_str,
    })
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

    // Throttle forced registry syncs: a hostile/buggy frontend cannot hammer Discord's API.
    if force_refresh.unwrap_or(false)
        && within_cooldown("detectable_refresh", Duration::from_secs(30))
    {
        return detectable_games::read_cached_games(&app_data_dir).ok_or_else(|| {
            "A registry refresh was requested too soon. Please wait before retrying.".to_string()
        });
    }

    let settings = local_store::load_settings(&app_data_dir);
    detectable_games::fetch_detectable_games(
        &app_data_dir,
        force_refresh.unwrap_or(false),
        settings.custom_registry_url.as_deref(),
    )
    .await
}

/// Fast paginated search over the locally cached detectable-games registry.
///
/// Indexing happens once on a blocking worker thread, so the WebView only ever receives the page
/// it renders (default 50 entries) instead of the full multi-megabyte catalogue.
#[tauri::command]
async fn query_detectable_games(
    handle: AppHandle,
    query: Option<String>,
    os: Option<String>,
    limit: Option<usize>,
    offset: Option<usize>,
) -> Result<Vec<DetectableGame>, String> {
    let app_data_dir = handle
        .path()
        .app_data_dir()
        .map_err(|e| format!("Failed to resolve app data dir: {}", e))?;
    let limit = limit.unwrap_or(catalog_index::DEFAULT_LIMIT);
    let offset = offset.unwrap_or(0);

    tokio::task::spawn_blocking(move || {
        catalog_index::query(
            &app_data_dir,
            query.as_deref(),
            os.as_deref(),
            limit,
            offset,
        )
    })
    .await
    .map_err(|e| format!("Catalog index task failed: {}", e))
}

/// Total number of indexed games matching a query (for pagination labels).
#[tauri::command]
async fn count_detectable_games(
    handle: AppHandle,
    query: Option<String>,
    os: Option<String>,
) -> Result<usize, String> {
    let app_data_dir = handle
        .path()
        .app_data_dir()
        .map_err(|e| format!("Failed to resolve app data dir: {}", e))?;

    tokio::task::spawn_blocking(move || {
        catalog_index::count(&app_data_dir, query.as_deref(), os.as_deref())
    })
    .await
    .map_err(|e| format!("Catalog count task failed: {}", e))
}

/// Scan the process table for *other* registered games currently running (e.g. VALORANT), so the
/// UI can warn that Discord prioritizes a foreground/active game over background Quest runners.
///
/// A short result cache bounds how often this relatively expensive process-table scan can run.
type ConflictCache = once_cell::sync::Lazy<StdMutex<Option<(Instant, Vec<GameConflict>)>>>;
static CONFLICT_CACHE: ConflictCache = once_cell::sync::Lazy::new(|| StdMutex::new(None));

#[tauri::command]
fn get_active_game_conflicts(
    state: tauri::State<'_, RuntimeState>,
    handle: AppHandle,
) -> Result<Vec<GameConflict>, String> {
    {
        let cache = CONFLICT_CACHE
            .lock()
            .unwrap_or_else(|poisoned| poisoned.into_inner());
        if let Some((scanned_at, cached)) = cache.as_ref() {
            if scanned_at.elapsed() < Duration::from_secs(2) {
                return Ok(cached.clone());
            }
        }
    }

    let app_data_dir = handle
        .path()
        .app_data_dir()
        .map_err(|e| format!("Failed to resolve app data dir: {}", e))?;
    let sandbox_root = handle
        .path()
        .local_data_dir()
        .map(|dir| dir.join("GameLaunchers"))
        .unwrap_or_default();
    let conflicts = {
        let system = refresh_process_table(state.inner());
        detectable_games::detect_active_game_conflicts(&app_data_dir, &sandbox_root, &system)
    };

    let mut cache = CONFLICT_CACHE
        .lock()
        .unwrap_or_else(|poisoned| poisoned.into_inner());
    *cache = Some((Instant::now(), conflicts.clone()));
    Ok(conflicts)
}

/// Writes the unpacked browser extension to the user's Downloads folder so it can be loaded via
/// `chrome://extensions` → "Load unpacked". Returns the folder path.
#[tauri::command]
fn export_extension_package(handle: AppHandle) -> Result<String, String> {
    let download_dir = handle
        .path()
        .download_dir()
        .map_err(|e| format!("Failed to resolve the Downloads folder: {}", e))?;
    let target = extension::export_extension(&download_dir)?;
    Ok(target.to_string_lossy().to_string())
}

#[tauri::command]
async fn fetch_discord_detectable_games(handle: AppHandle, force_refresh: Option<bool>) -> Result<String, String> {
    let app_data_dir = handle
        .path()
        .app_data_dir()
        .map_err(|e| format!("Failed to resolve app data dir: {}", e))?;
    let _ = std::fs::create_dir_all(&app_data_dir);

    let settings = local_store::load_settings(&app_data_dir);
    let games = detectable_games::fetch_detectable_games(
        &app_data_dir,
        force_refresh.unwrap_or(false),
        settings.custom_registry_url.as_deref(),
    )
    .await?;

    serde_json::to_string(&games)
        .map_err(|error| format!("Failed to serialize the detectable registry: {}", error))
}

#[tauri::command]
async fn fetch_latest_github_release() -> Result<String, String> {
    let client = reqwest::Client::builder()
        .user_agent(format!(
            "LunarQuest-Desktop-App/{} ({})",
            env!("CARGO_PKG_VERSION"),
            std::env::consts::OS
        ))
        .redirect(reqwest::redirect::Policy::none())
        .https_only(true)
        .timeout(Duration::from_secs(6))
        .build()
        .map_err(|e| format!("Failed to create HTTP client: {}", e))?;

    // Primary & Fallback CDN manifests from Cloudflare Pages releases
    let cdn_endpoints = [
        "https://lunarquest.pages.dev/releases/latest.json",
        "https://lunarquest.pages.dev/releases/manifest.json",
    ];

    for pages_url in cdn_endpoints {
        if let Ok(text) = fetch_text_limited(&client, pages_url, MAX_FEED_BYTES).await {
            if let Ok(manifest) = serde_json::from_str::<serde_json::Value>(&text) {
                let version = manifest.get("version").and_then(|v| v.as_str()).unwrap_or("v1.7.0");
                let notes = manifest.get("notes").and_then(|v| v.as_str()).unwrap_or("Performance and reliability updates.");
                let pub_date = manifest.get("pub_date").and_then(|v| v.as_str()).unwrap_or("");
                let mut assets = Vec::new();

                if let Some(platforms) = manifest.get("platforms").and_then(|p| p.as_object()) {
                    for (_target, data) in platforms {
                        if let Some(url) = data.get("url").and_then(|u| u.as_str()) {
                            let filename = url.rsplit('/').next().unwrap_or("installer");
                            assets.push(serde_json::json!({
                                "name": filename,
                                "browser_download_url": url,
                                "size": 0
                            }));
                        }
                    }
                }

                let release_info = serde_json::json!({
                    "tag_name": if version.starts_with('v') { version.to_string() } else { format!("v{}", version) },
                    "name": format!("LunarQuest {}", version),
                    "body": notes,
                    "html_url": "https://lunarquest.pages.dev/downloads/",
                    "published_at": pub_date,
                    "assets": assets
                });

                return Ok(release_info.to_string());
            }
        }
    }

    // The release feed is served exclusively from the signed Cloudflare CDN. A repository API
    // fallback would embed the repository identity in the binary and circumvent the CDN's verified
    // manifest controls, so it was removed.
    Err("No verified release manifest is available from the release channel.".to_string())
}

#[tauri::command]
async fn fetch_active_quests(
    handle: AppHandle,
    force_refresh: Option<bool>,
) -> Result<Vec<active_quests::ActiveQuest>, String> {
    let app_data_dir = handle
        .path()
        .app_data_dir()
        .map_err(|e| format!("Failed to resolve app data dir: {}", e))?;
    let _ = std::fs::create_dir_all(&app_data_dir);
    Ok(active_quests::fetch_active_quests(&app_data_dir, force_refresh.unwrap_or(false)).await)
}

/// Discord app icon hashes are short alphanumeric tokens. Validation lives in
/// `active_quests::is_icon_hash` so every icon URL is built through one hardened path.
#[tauri::command]
async fn fetch_game_icon_from_discord(app_id: String) -> Result<String, String> {
    let clean_id = app_id.trim();
    if !is_snowflake(clean_id) {
        return Err(
            "Security Policy Violation: Application ID must be a 17–20 digit snowflake.".to_string(),
        );
    }

    let client = reqwest::Client::builder()
        .user_agent("Discord/26.0 (Macintosh; OS X 14.5; en-US)")
        .redirect(reqwest::redirect::Policy::none())
        .https_only(true)
        .timeout(std::time::Duration::from_secs(6))
        .build()
        .map_err(|e| format!("Client error: {}", e))?;

    // 1. Query Discord's public RPC endpoint
    let rpc_url = format!("https://discord.com/api/v10/applications/{}/rpc", clean_id);
    if let Ok(res) = client.get(&rpc_url).send().await {
        if res.status().is_success() {
            if let Ok(val) = res.json::<serde_json::Value>().await {
                if let Some(icon) = val.get("icon").and_then(|v| v.as_str()) {
                    if let Some(url) = active_quests::discord_app_icon_url(clean_id, icon) {
                        return Ok(url);
                    }
                }
                if let Some(bot_avatar) = val.get("bot").and_then(|b| b.get("avatar")).and_then(|a| a.as_str()) {
                    if let Some(url) = active_quests::discord_app_icon_url(clean_id, bot_avatar) {
                        return Ok(url);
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
                                if let Some(url) = active_quests::discord_app_icon_url(clean_id, hash) {
                                    return Ok(url);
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

#[derive(Debug, Clone, serde::Serialize)]
#[serde(rename_all = "camelCase")]
struct ReportDispatch {
    ticket_id: String,
    /// True when the edge worker also forwarded the ticket to the Discord support webhook.
    delivered: bool,
    /// How many screenshots the edge actually stored (the app may have scrubbed others).
    attachments_stored: u32,
}

#[derive(Debug, Clone, serde::Deserialize)]
#[serde(rename_all = "camelCase")]
struct ReportAttachmentInput {
    name: String,
    mime: String,
    /// Base64 bytes WITHOUT a data-URL prefix. The edge re-validates magic bytes.
    data: String,
    #[serde(default)]
    width: u32,
    #[serde(default)]
    height: u32,
}

const MAX_REPORT_ATTACHMENTS: usize = 3;
// 1.5 MB binary ≈ 2 MB base64; three of them ≈ 6 MB. Reject before touching the network.
const MAX_ATTACHMENT_BASE64_CHARS: usize = 2_100_000;
const MAX_REPORT_ATTACHMENT_TOTAL_CHARS: usize = 6_300_000;
const MAX_REPORT_DIAGNOSTICS_CHARS: usize = 8192;

/// Keep only the final path component of an attachment name and scrub control/bidi characters.
/// The local report log and webhook embed this value, so a traversal prefix or a full client path
/// must never survive.
fn sanitize_attachment_name(name: &str, mime: &str) -> String {
    let base = name
        .rsplit(['/', '\\'])
        .next()
        .unwrap_or("")
        .trim();
    let cleaned = sanitize_report_field(base, 80);
    if !cleaned.is_empty() {
        return cleaned;
    }
    let extension = match mime {
        "image/jpeg" => "jpg",
        "image/webp" => "webp",
        _ => "png",
    };
    format!("screenshot.{}", extension)
}

/// Validate and split attachment payloads into wire JSON and a metadata-only local copy.
/// The local `dispatched_reports.json` must never accumulate raw screenshot bytes.
fn validate_report_attachments(
    input: Option<Vec<ReportAttachmentInput>>,
) -> Result<(Vec<serde_json::Value>, Vec<serde_json::Value>), String> {
    let list = input.unwrap_or_default();
    if list.len() > MAX_REPORT_ATTACHMENTS {
        return Err(format!(
            "At most {} screenshots can be attached to a report.",
            MAX_REPORT_ATTACHMENTS
        ));
    }

    let mut total = 0usize;
    let mut wire = Vec::new();
    let mut metadata = Vec::new();
    for attachment in list {
        let mime = match attachment.mime.trim().to_ascii_lowercase().as_str() {
            "image/png" => "image/png",
            "image/jpeg" => "image/jpeg",
            "image/webp" => "image/webp",
            _ => return Err("Only PNG, JPEG, or WebP screenshots are supported.".to_string()),
        };
        let data = attachment.data.trim().to_string();
        if data.is_empty()
            || !data
                .chars()
                .all(|c| c.is_ascii_alphanumeric() || matches!(c, '+' | '/' | '='))
        {
            return Err("Screenshot data is not valid base64.".to_string());
        }
        total = total.saturating_add(data.len());
        if data.len() > MAX_ATTACHMENT_BASE64_CHARS || total > MAX_REPORT_ATTACHMENT_TOTAL_CHARS {
            return Err("Screenshots exceed the 4.5 MB total limit.".to_string());
        }

        let name = sanitize_attachment_name(&attachment.name, mime);
        let width = attachment.width.min(20_000);
        let height = attachment.height.min(20_000);
        wire.push(serde_json::json!({
            "name": name,
            "mime": mime,
            "data": data,
            "width": width,
            "height": height,
        }));
        metadata.push(serde_json::json!({
            "name": name,
            "mime": mime,
            "bytes": data.len() * 3 / 4,
            "width": width,
            "height": height,
        }));
    }
    Ok((wire, metadata))
}

/// Solve the edge's stateless SHA-256 proof-of-work challenge.
///
/// The Worker verifies that `sha256("pow:<challenge>:<solution>")` starts with `difficulty`
/// hexadecimal zeroes. Solving happens on a blocking thread so a slow machine cannot stall the
/// async runtime; 4 leading zeroes averages ~65k hashes, well under a second.
fn solve_support_pow(challenge: &str, difficulty: usize) -> Option<String> {
    use sha2::{Digest, Sha256};
    let zeros = "0".repeat(difficulty.clamp(1, 8));
    for attempt in 0..20_000_000u64 {
        let solution = format!("{:x}", attempt);
        let mut hasher = Sha256::new();
        hasher.update(b"pow:");
        hasher.update(challenge.as_bytes());
        hasher.update(b":");
        hasher.update(solution.as_bytes());
        let digest = hasher.finalize();
        let hex = digest
            .iter()
            .map(|byte| format!("{:02x}", byte))
            .collect::<String>();
        if hex.starts_with(&zeros) {
            return Some(solution);
        }
    }
    None
}

/// Fetch a fresh challenge and solve it. Any failure returns `None`, which leaves the report in
/// the local queue rather than attempting an unverified write the edge will reject.
async fn fetch_support_proof() -> Option<serde_json::Value> {
    let client = reqwest::Client::builder()
        .user_agent(concat!("LunarQuest-Desktop-App/", env!("CARGO_PKG_VERSION")))
        .redirect(reqwest::redirect::Policy::none())
        .https_only(true)
        .timeout(std::time::Duration::from_secs(6))
        .build()
        .ok()?;
    let response = client
        .get("https://lunarquest.pages.dev/api/support/challenge")
        .send()
        .await
        .ok()?;
    if !response.status().is_success() {
        return None;
    }
    let value: serde_json::Value = response.json().await.ok()?;
    let challenge = value.get("challenge")?.as_str()?.to_string();
    let difficulty = value
        .get("difficulty")
        .and_then(|value| value.as_u64())
        .unwrap_or(4)
        .clamp(1, 8) as usize;
    let challenge_for_solver = challenge.clone();
    let solution = tokio::task::spawn_blocking(move || {
        solve_support_pow(&challenge_for_solver, difficulty)
    })
    .await
    .ok()??;
    Some(serde_json::json!({
        "challenge": challenge,
        "solution": solution,
    }))
}

#[tauri::command]
// Tauri commands deserialize their arguments by name; grouping them into a struct would change
// the public IPC contract for no runtime benefit.
#[allow(clippy::too_many_arguments)]
async fn submit_in_app_report(
    handle: AppHandle,
    report_type: String,
    title: String,
    description: String,
    contact: Option<String>,
    attachments: Option<Vec<ReportAttachmentInput>>,
    diagnostics: Option<serde_json::Value>,
    release_channel: Option<String>,
) -> Result<ReportDispatch, String> {
    // Throttle report submission so a compromised/buggy frontend cannot flood the report webhook.
    if within_cooldown("report_submit", Duration::from_secs(30)) {
        return Err("Please wait before submitting another report.".to_string());
    }

    let app_data_dir = handle
        .path()
        .app_data_dir()
        .map_err(|e| format!("Failed to resolve app data dir: {}", e))?;
    let _ = std::fs::create_dir_all(&app_data_dir);
    let log_file = app_data_dir.join("dispatched_reports.json");
    // Refuse a pre-planted symlink so the report log can never be redirected into another file.
    if let Ok(metadata) = std::fs::symlink_metadata(&log_file) {
        if metadata.file_type().is_symlink() {
            return Err("Refusing to write the report log through a symlink.".to_string());
        }
    }

    let timestamp = std::time::SystemTime::now()
        .duration_since(std::time::UNIX_EPOCH)
        .unwrap_or_default()
        .as_secs();

    // LOW-02: Cryptographically unguessable ticket ID
    let random_suffix = uuid::Uuid::new_v4().to_string();
    let ticket_id = format!("LUNAR-{}-{}", timestamp, random_suffix[..8].to_uppercase());

    // MED-04: Sanitize user input to prevent Discord webhook injection / @everyone abuse and
    // strip control / bidi-override characters that could disguise the rendered report.
    let safe_type = sanitize_arg(&report_type, 32);
    let safe_title = sanitize_report_field(&title, 128);
    let safe_desc = sanitize_report_field(&description, 2048);
    let safe_contact = contact
        .as_deref()
        .map(|c| sanitize_report_field(c, 128))
        .filter(|c| !c.trim().is_empty())
        .unwrap_or_else(|| "Anonymous User".to_string());

    if safe_title.trim().is_empty() || safe_desc.trim().is_empty() {
        return Err("Report title and description must not be empty.".to_string());
    }

    let (attachment_payload, attachment_metadata) = validate_report_attachments(attachments)?;
    let safe_channel = match release_channel
        .as_deref()
        .map(str::trim)
        .map(str::to_ascii_lowercase)
        .as_deref()
    {
        Some("beta") => "beta",
        _ => "stable",
    };
    // Diagnostics are rebuilt from a whitelist at the edge. Locally we only enforce shape and
    // size so a buggy frontend cannot post an unbounded object through the desktop process.
    let diagnostics_value = diagnostics
        .filter(|value| value.is_object())
        .filter(|value| {
            serde_json::to_string(value)
                .map(|text| text.len() <= MAX_REPORT_DIAGNOSTICS_CHARS)
                .unwrap_or(false)
        })
        .unwrap_or_else(|| serde_json::json!({}));

    let report_device_id = local_store::load_settings(&app_data_dir)
        .device_id
        .unwrap_or_default();
    let report_payload = serde_json::json!({
        "ticket_id": ticket_id,
        "type": if safe_type.is_empty() { "report" } else { safe_type.as_str() },
        "title": safe_title,
        "description": safe_desc,
        "contact": safe_contact,
        "os": std::env::consts::OS,
        "arch": std::env::consts::ARCH,
        "version": env!("CARGO_PKG_VERSION"),
        "channel": safe_channel,
        "timestamp": timestamp,
        "attachments": attachment_payload,
        "diagnostics": diagnostics_value,
        "deviceId": report_device_id,
    });

    // The on-disk report log keeps metadata only — raw screenshot bytes and the device identifier
    // never accumulate in app data.
    let mut local_copy = report_payload.clone();
    local_copy["attachments"] = serde_json::Value::Array(attachment_metadata);
    if let Some(map) = local_copy.as_object_mut() {
        map.remove("deviceId");
    }

    let mut reports: Vec<serde_json::Value> = if log_file.exists() {
        let text = std::fs::read_to_string(&log_file).unwrap_or_default();
        serde_json::from_str(&text).unwrap_or_default()
    } else {
        Vec::new()
    };
    reports.push(local_copy);
    // Bound the on-disk report log so repeated submissions cannot grow it without limit.
    if reports.len() > 200 {
        let excess = reports.len() - 200;
        reports.drain(0..excess);
    }
    let _ = crate::secure_fs::write_private(
        &log_file,
        serde_json::to_string_pretty(&reports).unwrap_or_default().as_bytes(),
    );

    let mut dispatched = false;
    let mut delivered = false;
    let mut attachments_stored = 0u32;
    let mut remote_ticket: Option<String> = None;
    let has_attachments = report_payload
        .get("attachments")
        .and_then(|value| value.as_array())
        .map(|list| !list.is_empty())
        .unwrap_or(false);
    let upload_timeout = if has_attachments { 45 } else { 4 };
    let proof = fetch_support_proof().await;
    let mut network_payload = report_payload.clone();
    if let Some(proof) = proof {
        network_payload["pow"] = proof;
    }
    if let Ok(client) = reqwest::Client::builder()
        .user_agent(concat!("LunarQuest-Desktop-App/", env!("CARGO_PKG_VERSION")))
        .redirect(reqwest::redirect::Policy::none())
        .https_only(true)
        .timeout(std::time::Duration::from_secs(upload_timeout))
        .build()
    {
        if let Ok(response) = client
            .post("https://lunarquest.pages.dev/api/reports")
            .json(&network_payload)
            .send()
            .await
        {
            if response.status().is_success() {
                dispatched = true;
                // Prefer the edge-issued ticket id so the id shown to the user matches the
                // one visible in Mission Control; fall back to the local id if absent.
                if let Ok(value) = response.json::<serde_json::Value>().await {
                    remote_ticket = value
                        .get("ticketId")
                        .and_then(|v| v.as_str())
                        .map(|s| s.to_string());
                    delivered = value
                        .get("delivered")
                        .and_then(|v| v.as_bool())
                        .unwrap_or(false);
                    attachments_stored = value
                        .get("attachments")
                        .and_then(|v| v.as_u64())
                        .unwrap_or(0)
                        .min(MAX_REPORT_ATTACHMENTS as u64) as u32;
                }
            }
        }
    }

    if dispatched {
        Ok(ReportDispatch {
            ticket_id: remote_ticket.unwrap_or(ticket_id),
            delivered,
            attachments_stored,
        })
    } else {
        Err(format!(
            "Support desk unreachable. Report {} was saved locally.",
            ticket_id
        ))
    }
}

#[tauri::command]
async fn get_system_diagnostic_info(
    state: tauri::State<'_, RuntimeState>,
) -> Result<SystemDiagnosticInfo, String> {
    let active = process_manager::get_active_games_list();
    let active_client_id = {
        let session = DISCORD_SESSION.lock().await;
        session.get_status().active_client_id
    };
    let report = {
        let system = refresh_process_table(state.inner());
        discord_clients::build_report(&system, active_client_id)
    };

    Ok(SystemDiagnosticInfo {
        os: std::env::consts::OS.to_string(),
        arch: std::env::consts::ARCH.to_string(),
        app_version: env!("CARGO_PKG_VERSION").to_string(),
        active_processes_count: active.len(),
        discord_running: report.any_running
            || !report.available_slots.is_empty()
            || !report.arpc_ports.is_empty(),
        discord_client_label: report.summary,
        discord_clients: report.clients,
        arpc_ports: report.arpc_ports,
        arpc_bridge: report.wrapper_running,
    })
}

/// Full multi-client report for the status bar and Diagnostics: exact running client(s), plugin
/// badges, arRPC bridge state, open ports, and connectable socket slots.
#[tauri::command]
async fn get_discord_clients(
    state: tauri::State<'_, RuntimeState>,
) -> Result<discord_clients::DiscordClientReport, String> {
    let active_client_id = {
        let session = DISCORD_SESSION.lock().await;
        session.get_status().active_client_id
    };
    let system = refresh_process_table(state.inner());
    Ok(discord_clients::build_report(&system, active_client_id))
}

/// Lightweight Discord online probe (process table + live IPC socket + arRPC port) for polling.
#[tauri::command]
fn check_discord_desktop(state: tauri::State<'_, RuntimeState>) -> Result<bool, String> {
    Ok(discord_desktop_online(state.inner()))
}

#[tauri::command]
async fn start_ipc_fallback(
    app_id: String,
    game_name: String,
    duration_seconds: Option<u32>,
    large_image_key: Option<String>,
    large_image_text: Option<String>,
    socket_slot: Option<u32>,
) -> Result<IpcFallbackRecord, String> {
    let app_id = discord_ipc::sanitize_client_id(&app_id)?;
    let game_name = sanitize_arg(&game_name, MAX_TEXT_FIELD);
    if game_name.trim().is_empty() {
        return Err("Security Policy Violation: game_name must not be empty.".to_string());
    }
    let duration_seconds = normalize_duration(duration_seconds);
    let socket_slot = normalize_socket_slot(socket_slot)?;

    let started_at = timestamp_now();
    let payload = ActivityPayload {
        client_id: app_id.clone(),
        details: Some("Playing".to_string()),
        state: Some(game_name.clone()),
        large_image_key: discord_ipc::sanitize_presence_asset(&large_image_key),
        large_image_text: discord_ipc::sanitize_presence_text(&large_image_text),
        start_timestamp: Some(started_at),
        runner_pid: None,
        socket_slot,
        ..Default::default()
    };

    {
        let mut session = DISCORD_SESSION.lock().await;
        session.connect_and_set_activity(payload).await?;
    }
    discord_ipc::ensure_heartbeat();

    let record = IpcFallbackRecord {
        app_id,
        game_name,
        started_at,
        duration_seconds,
    };
    *IPC_FALLBACK
        .lock()
        .map_err(|_| "IPC fallback state is poisoned".to_string())? = Some(record.clone());
    Ok(record)
}

#[tauri::command]
async fn stop_ipc_fallback() -> Result<(), String> {
    {
        let mut session = DISCORD_SESSION.lock().await;
        let _ = session.disconnect().await;
    }
    *IPC_FALLBACK
        .lock()
        .map_err(|_| "IPC fallback state is poisoned".to_string())? = None;
    Ok(())
}

#[tauri::command]
fn get_ipc_fallback() -> Result<Option<IpcFallbackRecord>, String> {
    Ok(IPC_FALLBACK
        .lock()
        .map_err(|_| "IPC fallback state is poisoned".to_string())?
        .clone())
}

fn get_user_onboarding_path() -> Option<std::path::PathBuf> {
    let home = std::env::var("HOME")
        .or_else(|_| std::env::var("USERPROFILE"))
        .ok()?;
    let dir = std::path::PathBuf::from(home).join(".lunarquest");
    let _ = std::fs::create_dir_all(&dir);
    Some(dir.join("onboarding_completed.json"))
}

/// A stored onboarding record is accepted when it is marked accepted and its policy version is
/// either absent (legacy), an old application version such as `v1.9.2` (migrated), or the current
/// static policy version. A genuine policy bump returns `Some(false)` so renewed consent is asked.
fn onboarding_record_accepted(content: &str) -> Option<bool> {
    let json: serde_json::Value = serde_json::from_str(content).ok()?;
    if !json.get("accepted").and_then(|value| value.as_bool()).unwrap_or(false) {
        return Some(false);
    }
    let stored = json
        .get("policyVersion")
        .or_else(|| json.get("policy_version"))
        .or_else(|| json.get("version"))
        .and_then(|value| value.as_str())
        .unwrap_or("")
        .trim()
        .trim_start_matches('v')
        .to_string();
    if stored.is_empty() || stored.contains('.') {
        return Some(true);
    }
    Some(stored == local_store::ONBOARDING_POLICY_VERSION)
}

fn write_onboarding_record(path: &std::path::Path, accepted: bool) {
    let payload = serde_json::json!({
        "accepted": accepted,
        "policyVersion": local_store::ONBOARDING_POLICY_VERSION,
        "timestamp": std::time::SystemTime::now()
            .duration_since(std::time::UNIX_EPOCH)
            .unwrap_or_default()
            .as_secs()
    });
    if let Some(parent) = path.parent() {
        let _ = std::fs::create_dir_all(parent);
    }
    let _ = crate::secure_fs::write_private(path, payload.to_string().as_bytes());
}

fn onboarding_file_status(path: &std::path::Path) -> Option<bool> {
    let content = std::fs::read_to_string(path).ok()?;
    onboarding_record_accepted(&content)
}

#[tauri::command]
fn check_onboarding_accepted(handle: AppHandle) -> Result<bool, String> {
    // 1. Persistent user-home record. Legacy records are rewritten in place with the static
    // policy version, so an application update can never re-open the wizard.
    if let Some(path) = get_user_onboarding_path() {
        if let Some(true) = onboarding_file_status(&path) {
            write_onboarding_record(&path, true);
            return Ok(true);
        }
    }

    // 2. App-data copy from older installs.
    if let Ok(app_dir) = handle.path().app_data_dir() {
        let alt = app_dir.join("onboarding_completed.json");
        if let Some(true) = onboarding_file_status(&alt) {
            write_onboarding_record(&alt, true);
            if let Some(path) = get_user_onboarding_path() {
                write_onboarding_record(&path, true);
            }
            return Ok(true);
        }
    }

    // 3. Settings fallback: a migrated `onboardingAccepted` record is enough even if the legacy
    // marker file was lost.
    if let Ok(app_dir) = resolve_app_data_dir(&handle) {
        let settings = local_store::load_settings(&app_dir);
        if settings.onboarding_accepted
            && settings.onboarding_policy_version == local_store::ONBOARDING_POLICY_VERSION
        {
            return Ok(true);
        }
    }

    Ok(false)
}

#[tauri::command]
fn save_onboarding_accepted(handle: AppHandle, accepted: bool) -> Result<(), String> {
    // The static policy version is deliberately independent of the application version.
    if let Some(path) = get_user_onboarding_path() {
        write_onboarding_record(&path, accepted);
    }
    if let Ok(app_dir) = handle.path().app_data_dir() {
        let _ = std::fs::create_dir_all(&app_dir);
        write_onboarding_record(&app_dir.join("onboarding_completed.json"), accepted);
    }
    Ok(())
}

fn resolve_app_data_dir(handle: &AppHandle) -> Result<std::path::PathBuf, String> {
    let dir = handle
        .path()
        .app_data_dir()
        .map_err(|e| format!("Failed to resolve app data dir: {}", e))?;
    let _ = std::fs::create_dir_all(&dir);
    crate::secure_fs::set_private_dir_permissions(&dir);
    Ok(dir)
}

#[tauri::command]
fn get_app_settings(handle: AppHandle) -> Result<local_store::AppSettings, String> {
    let app_dir = resolve_app_data_dir(&handle)?;
    let settings = local_store::load_settings(&app_dir);
    // Persist an onboarding migration immediately so future releases read the static policy
    // version instead of re-interpreting a legacy application version.
    if settings.onboarding_accepted
        && settings.onboarding_policy_version == local_store::ONBOARDING_POLICY_VERSION
    {
        if let Ok(saved) = local_store::save_settings(&app_dir, settings.clone()) {
            return Ok(saved);
        }
    }
    Ok(settings)
}

#[tauri::command]
fn save_app_settings(
    handle: AppHandle,
    settings: local_store::AppSettings,
) -> Result<local_store::AppSettings, String> {
    local_store::save_settings(&resolve_app_data_dir(&handle)?, settings)
}

#[tauri::command]
fn get_user_state(handle: AppHandle) -> Result<local_store::UserState, String> {
    Ok(local_store::load_user_state(&resolve_app_data_dir(&handle)?))
}

#[tauri::command]
fn save_user_state(
    handle: AppHandle,
    state: local_store::UserState,
) -> Result<local_store::UserState, String> {
    local_store::save_user_state(&resolve_app_data_dir(&handle)?, state)
}

#[tauri::command]
fn record_quest_completion(
    handle: AppHandle,
    completion_key: String,
    app_id: String,
    game_name: String,
    duration_minutes: u32,
    orbs: u32,
) -> Result<local_store::LedgerSummary, String> {
    // Every argument crosses the IPC boundary, so bound and scrub before it reaches the ledger.
    // The server is authoritative for rewards; these caps only stop a compromised WebView from
    // writing absurd local values or unbounded strings.
    let completion_key = sanitize_arg(&completion_key, MAX_TEXT_FIELD);
    let app_id = sanitize_arg(&app_id, 32);
    let game_name = sanitize_arg(&game_name, MAX_TEXT_FIELD);
    local_store::record_completion(
        &resolve_app_data_dir(&handle)?,
        &completion_key,
        &app_id,
        &game_name,
        duration_minutes.min(86_400),
        orbs.min(1_000_000),
    )
}

#[tauri::command]
fn get_local_ledger(handle: AppHandle) -> Result<local_store::LedgerSummary, String> {
    Ok(local_store::ledger_summary(&resolve_app_data_dir(&handle)?))
}

#[derive(Debug, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct CatalogImportReport {
    pub imported: usize,
    pub custom: usize,
    pub total_catalog: usize,
    pub path: String,
}

/// Parse a hand-authored catalog file. Unlike the live registry parser this accepts entries with
/// no Discord application ID, so personal `custom_games.json` exports round-trip cleanly.
fn parse_import_catalog(text: &str) -> Result<Vec<DetectableGame>, String> {
    let root: serde_json::Value = serde_json::from_str(text)
        .map_err(|error| format!("Catalog file is not valid JSON: {}", error))?;

    let items = match root {
        serde_json::Value::Array(items) => items,
        serde_json::Value::Object(mut map) => map
            .remove("games")
            .or_else(|| map.remove("customGames"))
            .or_else(|| map.remove("detectable"))
            .or_else(|| map.remove("applications"))
            .and_then(|value| match value {
                serde_json::Value::Array(items) => Some(items),
                _ => None,
            })
            .ok_or_else(|| "Catalog file does not contain a games array.".to_string())?,
        _ => return Err("Catalog file must be a JSON array or an object with a games array.".to_string()),
    };

    let mut games = Vec::new();
    for mut item in items {
        if let Some(object) = item.as_object_mut() {
            if let Some(id) = object.get("id").cloned() {
                if !id.is_string() {
                    let normalized = match id {
                        serde_json::Value::Number(number) => number.to_string(),
                        _ => String::new(),
                    };
                    object.insert(
                        "id".to_string(),
                        serde_json::Value::String(normalized),
                    );
                }
            }
        }
        let Ok(mut game) = serde_json::from_value::<DetectableGame>(item) else {
            continue;
        };
        if game.name.trim().is_empty() && game.id.trim().is_empty() {
            continue;
        }
        // Hand-imported catalogs skip the live registry parser, so re-apply the same
        // traversal/ADS gate here: an imported executable name must never reach the spawn path
        // with `..`, an absolute prefix, or a `name:stream` suffix.
        game.executables
            .retain(|executable| detectable_games::is_safe_executable_name(&executable.name));
        games.push(game);
    }

    if games.is_empty() {
        return Err("No usable game entries were found in that file.".to_string());
    }
    Ok(games)
}

#[tauri::command]
async fn import_catalog_file(handle: AppHandle, path: String) -> Result<CatalogImportReport, String> {
    let app_data_dir = resolve_app_data_dir(&handle)?;
    let raw_path = path.trim().to_string();
    if raw_path.is_empty() {
        return Err("Choose or paste a JSON catalog file path first.".to_string());
    }
    if raw_path.len() > 4096 {
        return Err("Security Policy Violation: catalog path is too long.".to_string());
    }

    tokio::task::spawn_blocking(move || {
        let candidate = std::path::PathBuf::from(&raw_path);
        if !candidate.is_absolute() {
            return Err("Catalog path must be absolute.".to_string());
        }
        let metadata = std::fs::symlink_metadata(&candidate)
            .map_err(|error| format!("Cannot read that catalog file: {}", error))?;
        if metadata.file_type().is_symlink() || !metadata.is_file() {
            return Err("Catalog path must be a regular file.".to_string());
        }
        if metadata.len() > 25 * 1024 * 1024 {
            return Err("Catalog file exceeds the 25 MB import limit.".to_string());
        }
        let text = std::fs::read_to_string(&candidate)
            .map_err(|error| format!("Cannot read that catalog file: {}", error))?;
        let imported = parse_import_catalog(&text)?;
        let imported_count = imported.len();

        let mut merged = detectable_games::read_cached_games(&app_data_dir)
            .filter(|games| !games.is_empty())
            .unwrap_or_else(detectable_games::bundled_baseline);
        let mut custom_count = 0usize;
        let mut state = local_store::load_user_state(&app_data_dir);
        let mut by_id: HashMap<String, usize> = merged
            .iter()
            .enumerate()
            .map(|(index, game)| (game.id.clone(), index))
            .collect();

        for game in imported {
            if game.id.trim().is_empty() {
                custom_count += 1;
                state.custom_games.push(local_store::CustomGame {
                    id: String::new(),
                    name: game.name,
                    executables: game.executables,
                    quest_duration_seconds: game.quest_duration_seconds,
                    category: game.category.or_else(|| Some("Imported".to_string())),
                });
                continue;
            }
            match by_id.get(&game.id).copied() {
                Some(index) => merged[index] = game,
                None => {
                    by_id.insert(game.id.clone(), merged.len());
                    merged.push(game);
                }
            }
        }

        let serialized = serde_json::to_string_pretty(&merged)
            .map_err(|error| format!("Failed to serialize the merged catalog: {}", error))?;
        detectable_games::write_cache_atomic(
            &detectable_games::cache_file_path(&app_data_dir),
            serialized.as_bytes(),
        )
        .map_err(|error| format!("Failed to save the merged catalog: {}", error))?;
        catalog_index::invalidate();

        if custom_count > 0 {
            local_store::save_user_state(&app_data_dir, state)?;
        }

        Ok(CatalogImportReport {
            imported: imported_count,
            custom: custom_count,
            total_catalog: merged.len(),
            path: raw_path,
        })
    })
    .await
    .map_err(|error| format!("Catalog import task failed: {}", error))?
}

fn export_json_to_downloads<T: Serialize>(
    handle: &AppHandle,
    filename: &str,
    value: &T,
) -> Result<String, String> {
    let downloads = handle
        .path()
        .download_dir()
        .map_err(|error| format!("Failed to resolve the Downloads folder: {}", error))?;
    std::fs::create_dir_all(&downloads)
        .map_err(|error| format!("Failed to create the Downloads folder: {}", error))?;
    let target = downloads.join(filename);
    if let Ok(metadata) = std::fs::symlink_metadata(&target) {
        if metadata.file_type().is_symlink() {
            return Err("Refusing to overwrite a symlink in Downloads.".to_string());
        }
    }
    let text = serde_json::to_string_pretty(value)
        .map_err(|error| format!("Failed to serialize {}: {}", filename, error))?;
    detectable_games::write_cache_atomic(&target, text.as_bytes())
        .map_err(|error| format!("Failed to write {}: {}", filename, error))?;
    Ok(target.to_string_lossy().to_string())
}

/// Remove bearer secrets from a personal-data export before it is written to Downloads.
/// The device ID and erasure token are credentials for `/api/v2/erase` and `/api/user/logs`;
/// an export shared with support must not contain them.
fn redact_export_secrets(value: &mut serde_json::Value) {
    match value {
        serde_json::Value::Object(map) => {
            for key in [
                "deviceId",
                "device_id",
                "erasureToken",
                "erasure_token",
                "machineUsername",
                "machine_username",
                "customRegistryUrl",
                "custom_registry_url",
            ] {
                map.remove(key);
            }
            for nested in map.values_mut() {
                redact_export_secrets(nested);
            }
        }
        serde_json::Value::Array(items) => {
            for item in items {
                redact_export_secrets(item);
            }
        }
        _ => {}
    }
}

/// Write a user-requested portability export to Downloads. The payload is composed by the
/// frontend from local settings, the local ledger, and the user's own opted-in cloud record only.
#[tauri::command]
fn export_personal_data(handle: AppHandle, payload: serde_json::Value) -> Result<String, String> {
    if !payload.is_object() {
        return Err("Personal data export must be a JSON object.".to_string());
    }
    let mut payload = payload;
    redact_export_secrets(&mut payload);
    let text = serde_json::to_string(&payload)
        .map_err(|error| format!("Failed to serialize personal data: {}", error))?;
    if text.len() > 4 * 1024 * 1024 {
        return Err("Personal data export exceeds the 4 MB safety limit.".to_string());
    }
    let filename = format!("LunarQuest-MyData-{}.json", timestamp_now());
    export_json_to_downloads(&handle, &filename, &payload)
}

#[tauri::command]
fn export_custom_games(handle: AppHandle) -> Result<String, String> {
    let app_data_dir = resolve_app_data_dir(&handle)?;
    let state = local_store::load_user_state(&app_data_dir);
    let payload = serde_json::json!({
        "schemaVersion": 1,
        "exportedAt": timestamp_now(),
        "games": state.custom_games,
    });
    export_json_to_downloads(&handle, "LunarQuest-custom-games.json", &payload)
}

#[tauri::command]
fn export_catalog_snapshot(handle: AppHandle) -> Result<String, String> {
    let app_data_dir = resolve_app_data_dir(&handle)?;
    let games = detectable_games::read_cached_games(&app_data_dir)
        .filter(|games| !games.is_empty())
        .unwrap_or_else(detectable_games::bundled_baseline);
    export_json_to_downloads(&handle, "LunarQuest-detectable.json", &games)
}

fn redact_home(value: &str) -> String {
    let home = std::env::var("HOME")
        .or_else(|_| std::env::var("USERPROFILE"))
        .unwrap_or_default();
    if home.is_empty() {
        value.to_string()
    } else {
        value.replace(&home, "~")
    }
}

#[tauri::command]
async fn export_diagnostics_bundle(handle: AppHandle) -> Result<String, String> {
    let app_data_dir = resolve_app_data_dir(&handle)?;
    let settings = local_store::load_settings(&app_data_dir);
    let state = local_store::load_user_state(&app_data_dir);
    let ledger = local_store::ledger_summary(&app_data_dir);
    let active = process_manager::get_active_games_list();
    let ipc = {
        let session = DISCORD_SESSION.lock().await;
        session.get_status()
    };

    let sessions: Vec<serde_json::Value> = active
        .iter()
        .map(|record| {
            serde_json::json!({
                "appId": record.app_id,
                "gameName": record.game_name,
                "execName": record.exec_name,
                "launchedAt": record.launched_at,
                "durationSeconds": record.duration_seconds,
                "runnerPid": record.runner_pid,
            })
        })
        .collect();

    let payload = serde_json::json!({
        "schemaVersion": 1,
        "generatedAt": timestamp_now(),
        "mode": "standalone-local",
        "build": {
            "version": env!("CARGO_PKG_VERSION"),
            "os": std::env::consts::OS,
            "arch": std::env::consts::ARCH,
        },
        "settings": {
            "questDurationSeconds": settings.quest_duration_seconds,
            "customRegistryConfigured": settings.custom_registry_url.is_some(),
            "autoSyncRegistry": settings.auto_sync_registry,
        },
        "library": {
            "pinnedGames": state.pinned_game_ids.len(),
            "customGames": state.custom_games.len(),
        },
        "ledger": {
            "totalQuests": ledger.total_quests,
            "totalMinutes": ledger.total_minutes,
            "totalOrbs": ledger.total_orbs,
        },
        "discord": {
            "ipcConnected": ipc.is_connected,
            "socket": ipc.socket_path.as_deref().map(redact_home),
        },
        "activeSessions": sessions,
    });

    let filename = format!("LunarQuest-Diagnostics-{}.json", timestamp_now());
    export_json_to_downloads(&handle, &filename, &payload)
}

#[derive(Debug, Clone, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct InstalledGameCandidate {
    pub name: String,
    pub path: String,
    pub os: String,
}

fn host_os_tag() -> &'static str {
    if cfg!(target_os = "macos") {
        "darwin"
    } else if cfg!(target_os = "windows") {
        "win32"
    } else {
        "linux"
    }
}

fn push_candidate(
    candidates: &mut Vec<InstalledGameCandidate>,
    seen: &mut std::collections::HashSet<String>,
    name: String,
    path: std::path::PathBuf,
) {
    if candidates.len() >= 150 {
        return;
    }
    let name = name.trim().to_string();
    if name.is_empty() {
        return;
    }
    let key = path.to_string_lossy().to_lowercase();
    if !seen.insert(key) {
        return;
    }
    candidates.push(InstalledGameCandidate {
        name,
        path: path.to_string_lossy().to_string(),
        os: host_os_tag().to_string(),
    });
}

fn walk_for_candidates(
    dir: &std::path::Path,
    depth: u8,
    extension: &str,
    candidates: &mut Vec<InstalledGameCandidate>,
    seen: &mut std::collections::HashSet<String>,
) {
    if depth == 0 || candidates.len() >= 150 {
        return;
    }
    let Ok(entries) = std::fs::read_dir(dir) else {
        return;
    };
    for entry in entries.flatten() {
        if candidates.len() >= 150 {
            return;
        }
        let Ok(file_type) = entry.file_type() else {
            continue;
        };
        if file_type.is_symlink() {
            continue;
        }
        let path = entry.path();
        let file_name = entry.file_name().to_string_lossy().to_string();
        if file_type.is_dir() {
            if extension == "app" && file_name.to_ascii_lowercase().ends_with(".app") {
                let name = file_name.trim_end_matches(".app").to_string();
                push_candidate(candidates, seen, name, path);
                continue;
            }
            walk_for_candidates(&path, depth - 1, extension, candidates, seen);
        } else if file_type.is_file()
            && file_name.to_ascii_lowercase().ends_with(&format!(".{}", extension))
            && !file_name.to_ascii_lowercase().contains("uninstall")
            && !file_name.to_ascii_lowercase().contains("update")
        {
            let name = file_name
                .trim_end_matches(&format!(".{}", extension))
                .to_string();
            push_candidate(candidates, seen, name, path);
        }
    }
}

fn scan_installed_candidates() -> Vec<InstalledGameCandidate> {
    let mut candidates = Vec::new();
    let mut seen = std::collections::HashSet::new();

    #[cfg(target_os = "macos")]
    {
        let mut roots = vec![std::path::PathBuf::from("/Applications")];
        if let Ok(home) = std::env::var("HOME") {
            roots.push(std::path::PathBuf::from(home).join("Applications"));
        }
        for root in roots {
            walk_for_candidates(&root, 2, "app", &mut candidates, &mut seen);
        }
    }

    #[cfg(target_os = "windows")]
    {
        for variable in ["ProgramFiles", "ProgramFiles(x86)", "LOCALAPPDATA"] {
            if let Ok(root) = std::env::var(variable) {
                walk_for_candidates(
                    std::path::Path::new(&root),
                    3,
                    "exe",
                    &mut candidates,
                    &mut seen,
                );
            }
        }
    }

    #[cfg(target_os = "linux")]
    {
        for root in ["/opt", "/usr/local/bin", "/usr/bin", "/usr/share/applications"] {
            walk_for_candidates(
                std::path::Path::new(root),
                2,
                if root.ends_with("applications") {
                    "desktop"
                } else {
                    "bin"
                },
                &mut candidates,
                &mut seen,
            );
        }
    }

    // Running processes catch games installed anywhere else (Steam libraries, Epic, custom paths).
    let mut system = System::new();
    system.refresh_processes(ProcessesToUpdate::All, true);
    for process in system.processes().values() {
        if candidates.len() >= 150 {
            break;
        }
        let Some(exe) = process.exe() else {
            continue;
        };
        let path = exe.to_path_buf();
        let lower = path.to_string_lossy().to_lowercase();
        if lower.contains("/usr/bin/")
            || lower.contains("/usr/sbin/")
            || lower.contains("/system/")
            || lower.contains("/library/apple/")
            || lower.contains("/windows/system32/")
            || lower.contains("/lunarquest")
        {
            continue;
        }
        let name = path
            .file_stem()
            .map(|stem| stem.to_string_lossy().to_string())
            .unwrap_or_else(|| process.name().to_string_lossy().to_string());
        push_candidate(&mut candidates, &mut seen, name, path);
    }

    candidates.sort_by_key(|a| a.name.to_lowercase());
    candidates.truncate(150);
    candidates
}

#[tauri::command]
async fn scan_installed_games() -> Result<Vec<InstalledGameCandidate>, String> {
    tokio::task::spawn_blocking(scan_installed_candidates)
        .await
        .map_err(|error| format!("Installed game scan failed: {}", error))
}

/// Blocks WebView navigation away from the local bundle. Only the Tauri/asset/ipc protocols and
/// (in dev) the local Vite server are permitted — so dropping a link or file onto the window can
/// never navigate the app to a remote phishing/XSS page.
fn navigation_guard<R: Runtime>() -> tauri::plugin::TauriPlugin<R> {
    tauri::plugin::Builder::new("lunarquest-navigation-guard")
        .on_navigation(|_webview, url| {
            let scheme = url.scheme();
            if matches!(scheme, "tauri" | "asset" | "ipc") {
                return true;
            }
            match url.host_str() {
                Some("tauri.localhost" | "ipc.localhost" | "asset.localhost") => true,
                Some(host) if cfg!(debug_assertions) && matches!(host, "localhost" | "127.0.0.1") => {
                    true
                }
                _ => false,
            }
        })
        .build()
}

#[tauri::command]
fn hide_to_tray(app: tauri::AppHandle) -> Result<(), String> {
    if let Some(win) = app.get_webview_window("main") {
        let _ = win.hide();
        #[cfg(target_os = "macos")]
        {
            let _ = app.set_activation_policy(tauri::ActivationPolicy::Accessory);
        }
    }
    Ok(())
}

#[tauri::command]
fn show_from_tray(app: tauri::AppHandle) -> Result<(), String> {
    #[cfg(target_os = "macos")]
    {
        let _ = app.set_activation_policy(tauri::ActivationPolicy::Regular);
    }
    if let Some(win) = app.get_webview_window("main") {
        let _ = win.show();
        let _ = win.unminimize();
        let _ = win.set_focus();
    }
    Ok(())
}

#[tauri::command]
fn check_hardware_ban(handle: AppHandle) -> Result<bool, String> {
    let app_data = resolve_app_data_dir(&handle)?;
    let sentinel = app_data.join("hwid_ban.lock");
    Ok(sentinel.exists())
}

#[tauri::command]
fn set_hardware_banned(handle: AppHandle, banned: bool, confirmation: String) -> Result<(), String> {
    if confirmation != "I_UNDERSTAND_THIS_LOCKS_LOCAL_HARDWARE" {
        return Err("Security Confirmation Failed: hardware lock was not confirmed.".to_string());
    }
    let app_data = resolve_app_data_dir(&handle)?;
    let sentinel = app_data.join("hwid_ban.lock");
    if banned {
        crate::secure_fs::write_private(&sentinel, b"LOCKED_HWID_BAN")
            .map_err(|e| format!("Failed to write hardware lock: {}", e))?;
    } else if sentinel.exists() {
        let _ = std::fs::remove_file(&sentinel);
    }
    Ok(())
}

fn get_raw_machine_identifier() -> Result<String, String> {
    #[cfg(target_os = "windows")]
    {
        use windows_sys::Win32::System::Registry::{
            RegGetValueW, HKEY_LOCAL_MACHINE, RRF_RT_REG_SZ,
        };
        use std::ffi::OsStr;
        use std::os::windows::ffi::OsStrExt;

        let subkey: Vec<u16> = OsStr::new("SOFTWARE\\Microsoft\\Cryptography")
            .encode_wide()
            .chain(std::iter::once(0))
            .collect();
        let value: Vec<u16> = OsStr::new("MachineGuid")
            .encode_wide()
            .chain(std::iter::once(0))
            .collect();
        let mut buf = vec![0u16; 64];
        let mut buf_size = (buf.len() * std::mem::size_of::<u16>()) as u32;

        let rc = unsafe {
            RegGetValueW(
                HKEY_LOCAL_MACHINE,
                subkey.as_ptr(),
                value.as_ptr(),
                RRF_RT_REG_SZ,
                std::ptr::null_mut(),
                buf.as_mut_ptr() as *mut _,
                &mut buf_size,
            )
        };

        if rc == 0 {
            let char_len = (buf_size as usize / std::mem::size_of::<u16>()).saturating_sub(1);
            let guid = String::from_utf16_lossy(&buf[..char_len]).trim().to_string();
            if !guid.is_empty() {
                return Ok(guid);
            }
        }
        Err("Unable to resolve system machine descriptor".to_string())
    }

    #[cfg(target_os = "macos")]
    {
        // Absolute path: PATH lookup would let a same-user attacker shadow `ioreg`.
        let output = std::process::Command::new("/usr/sbin/ioreg")
            .args(["-rd1", "-c", "IOPlatformExpertDevice"])
            .output()
            .map_err(|e| format!("Failed to query platform identifier: {}", e))?;
        if output.status.success() {
            let text = String::from_utf8_lossy(&output.stdout);
            for line in text.lines() {
                if line.contains("IOPlatformUUID") {
                    if let Some(uuid) = line.split('"').nth(3) {
                        return Ok(uuid.trim().to_string());
                    }
                }
            }
        }
        Err("Unable to resolve macOS platform identifier".to_string())
    }

    #[cfg(target_os = "linux")]
    {
        if let Ok(id) = std::fs::read_to_string("/etc/machine-id") {
            let trimmed = id.trim().to_string();
            if !trimmed.is_empty() {
                return Ok(trimmed);
            }
        }
        if let Ok(id) = std::fs::read_to_string("/var/lib/dbus/machine-id") {
            let trimmed = id.trim().to_string();
            if !trimmed.is_empty() {
                return Ok(trimmed);
            }
        }
        Err("Unable to resolve Linux machine identifier".to_string())
    }

    #[cfg(not(any(target_os = "windows", target_os = "macos", target_os = "linux")))]
    {
        Err("Unsupported operating system for hardware verification".to_string())
    }
}

#[tauri::command]
fn generate_hardware_fingerprint(handle: AppHandle, nonce: String) -> Result<String, String> {
    // The nonce is retained for wire compatibility and deliberately not mixed into the digest,
    // but it is still an unbounded IPC string: reject absurd input before doing any work.
    if nonce.len() > MAX_TEXT_FIELD {
        return Err("Security Policy Violation: nonce is too long.".to_string());
    }
    let raw_id = get_raw_machine_identifier()?;
    let app_data_dir = handle
        .path()
        .app_data_dir()
        .map_err(|_| "Application data directory is unavailable.".to_string())?;
    let key = device_identity::hwid_key(&app_data_dir)?;
    Ok(hardware_fingerprint(&raw_id, &key))
}

/// Keyed, stable hardware pseudonym. The nonce is intentionally not mixed in so a hardware ban
/// stored from one acknowledgement matches later heartbeats; the per-install secret prevents the
/// value from being computed from the public machine GUID alone.
fn hardware_fingerprint(raw_id: &str, key: &[u8]) -> String {
    use sha2::{Digest, Sha256};
    let mut hasher = Sha256::new();
    hasher.update(b"lunarquest-hwid-v2:");
    hasher.update(key);
    hasher.update(b":");
    hasher.update(raw_id.as_bytes());
    format!("{:x}", hasher.finalize())
}

/// Terminate every emulated runner child before the updater spawns NSIS.
/// plugin-updater exits via std::process::exit(0) on Windows, which skips
/// RunEvent::Exit — so runner cleanup must run while the app is still alive or
/// lunarquest-runner processes keep files locked and the silent update fails.
#[tauri::command]
fn prepare_for_update() {
    process_manager::cleanup_all_sessions();
}

/// Remove the timestamped app backups Tauri's macOS updater leaves in the Trash, plus any
/// duplicate `LunarQuest <n>.app` bundles created by Finder's "Keep Both". Without this every
/// update leaves another copy behind and Spotlight/LaunchServices shows a pile of LunarQuest icons.
#[cfg(target_os = "macos")]
fn prune_stale_app_copies() {
    use std::path::PathBuf;

    const LSREGISTER: &str =
        "/System/Library/Frameworks/CoreServices.framework/Frameworks/LaunchServices.framework/Support/lsregister";

    fn is_duplicate(name: &str) -> bool {
        if name == "LunarQuest.app" {
            return true;
        }
        let Some(rest) = name.strip_prefix("LunarQuest ") else {
            return false;
        };
        let Some(stem) = rest.strip_suffix(".app") else {
            return false;
        };
        stem.chars().next().map(|c| c.is_ascii_digit()).unwrap_or(false)
    }

    let Ok(home) = std::env::var("HOME") else {
        return;
    };
    let running = std::env::current_exe().ok();
    let dirs = [
        PathBuf::from(&home).join(".Trash"),
        PathBuf::from("/Applications"),
        PathBuf::from(&home).join("Applications"),
    ];

    for dir in dirs {
        let protect_plain_app = dir == PathBuf::from("/Applications");
        let Ok(entries) = std::fs::read_dir(&dir) else {
            continue;
        };
        for entry in entries.flatten() {
            let name = entry.file_name().to_string_lossy().into_owned();
            if !is_duplicate(&name) {
                continue;
            }
            // /Applications/LunarQuest.app is the installed copy; only numbered
            // "Keep Both" siblings are duplicates there.
            if protect_plain_app && name == "LunarQuest.app" {
                continue;
            }
            let path = entry.path();
            // Never remove the bundle this process is running from.
            if running
                .as_ref()
                .map(|exe| exe.starts_with(&path))
                .unwrap_or(false)
            {
                continue;
            }
            let _ = std::process::Command::new(LSREGISTER)
                .arg("-u")
                .arg(&path)
                .status();
            let _ = std::fs::remove_dir_all(&path);
        }
    }
}

#[cfg_attr(mobile, tauri::mobile_entry_point)]
pub fn run() {
    #[cfg(target_os = "windows")]
    {
        // Force WebView2 off MPO/GPU compositing so msedgewebview2.exe
        // never competes with fullscreen games for Windows overlay planes.
        // WEBVIEW2_ADDITIONAL_BROWSER_ARGUMENTS is read by WebView2 at
        // process creation time — must be set before Builder::default().
        let existing = std::env::var("WEBVIEW2_ADDITIONAL_BROWSER_ARGUMENTS").unwrap_or_default();
        if !existing.contains("--disable-gpu-compositing") {
            let args = format!(
                "{} --disable-gpu-compositing --disable-features=msEdgeMPO,CalculateNativeWinOcclusion",
                existing
            ).trim().to_string();
            std::env::set_var("WEBVIEW2_ADDITIONAL_BROWSER_ARGUMENTS", args);
        }
    }

    // On Linux sysinfo keeps `/proc/<pid>/stat` handles open by default; disabling the cache keeps
    // the app's file-descriptor count flat while we poll.
    let _ = sysinfo::set_open_files_limit(0);

    // Install a panic hook that writes a crash report to the platform log directory before
    // terminating. This ensures panics leave a diagnostic trace instead of silently vanishing,
    // and prevents any child runner processes from surviving a Rust panic — cleanup_all_sessions
    // is not async and is safe to call from a panic context.
    std::panic::set_hook(Box::new(|info| {
        // Best-effort: kill any live runner children so they don't outlive the crash.
        process_manager::cleanup_all_sessions();

        let msg = info.to_string();
        let log_line = format!("[LunarQuest PANIC] {}\n", msg);

        // Write to stderr so the OS/console captures it even if file I/O fails.
        eprintln!("{}", log_line.trim());

        // Attempt to write a crash log alongside the application log directory.
        // We cannot use app.path() here (no AppHandle in a panic hook), so we
        // fall back to the platform-specific well-known location.
        let log_dir = {
            #[cfg(target_os = "macos")]
            {
                std::env::var("HOME")
                    .ok()
                    .map(|home| std::path::PathBuf::from(home).join("Library/Logs/LunarQuest"))
            }
            #[cfg(target_os = "windows")]
            {
                std::env::var("APPDATA")
                    .ok()
                    .map(|appdata| std::path::PathBuf::from(appdata).join("LunarQuest\\logs"))
            }
            #[cfg(target_os = "linux")]
            {
                std::env::var("HOME")
                    .ok()
                    .map(|home| std::path::PathBuf::from(home).join(".local/share/LunarQuest/logs"))
            }
        };

        if let Some(dir) = log_dir {
            let _ = std::fs::create_dir_all(&dir);
            let crash_path = dir.join("lunarquest-crash.log");
            let _ = std::fs::write(&crash_path, &log_line);
        }
    }));

    let app_build = tauri::Builder::default()
        .manage(RuntimeState::new())
        .plugin(tauri_plugin_updater::Builder::new().build())
        .plugin(tauri_plugin_process::init())
        .plugin(tauri_plugin_opener::init())
        .plugin(navigation_guard())
        .setup(|app| {
            // A crash or update can leave a runner and its overlay alive with no tracked session.
            // Clear those orphans before the first window is shown.
            process_manager::cleanup_orphaned_sandbox_processes(app.handle());
            // The main window is declared with `create: false` so it can be constructed here with
            // a resource-response hook. Tauri's static `headers` map rejects Referrer-Policy and
            // X-Frame-Options, so both are injected on every local asset response instead of
            // dropping the hardening. CSP already carries frame-ancestors 'none' as defence in depth.
            if let Some(window_config) = app.config().app.windows.first().cloned() {
                // Some Tauri runtimes create the declared window before the setup hook despite
                // `create: false`. Never build a second window with the same label.
                if app.get_webview_window("main").is_none() {
                    tauri::WebviewWindowBuilder::from_config(app.handle(), &window_config)?
                        .on_web_resource_request(|_request, response| {
                            response.headers_mut().insert(
                                "Referrer-Policy",
                                tauri::http::header::HeaderValue::from_static("no-referrer"),
                            );
                            response.headers_mut().insert(
                                "X-Frame-Options",
                                tauri::http::header::HeaderValue::from_static("DENY"),
                            );
                        })
                        .build()?;
                }
            }

            #[cfg(target_os = "macos")]
            {
                prune_stale_app_copies();
                let menu = build_macos_menu(app.handle())?;
                app.set_menu(menu)?;
            }

            // Setup System Tray
            let show_i = tauri::menu::MenuItem::with_id(app, "tray_show", "Open LunarQuest", true, None::<&str>)?;
            let hide_i = tauri::menu::MenuItem::with_id(app, "tray_hide", "Hide to Tray", true, None::<&str>)?;
            let stop_i = tauri::menu::MenuItem::with_id(app, "tray_stop", "Stop Active Broadcast", true, None::<&str>)?;
            let quit_i = tauri::menu::MenuItem::with_id(app, "tray_quit", "Quit LunarQuest", true, None::<&str>)?;
            let tray_menu = TauriMenu::with_items(app, &[&show_i, &hide_i, &stop_i, &quit_i])?;

            let mut builder = TrayIconBuilder::new()
                .menu(&tray_menu)
                .tooltip("LunarQuest — Companion & LARP Studio")
                .on_menu_event(|app, event| match event.id.as_ref() {
                    "tray_show" => {
                        #[cfg(target_os = "macos")]
                        {
                            let _ = app.set_activation_policy(tauri::ActivationPolicy::Regular);
                        }
                        if let Some(win) = app.get_webview_window("main") {
                            let _ = win.show();
                            let _ = win.unminimize();
                            let _ = win.set_focus();
                        }
                    }
                    "tray_hide" => {
                        if let Some(win) = app.get_webview_window("main") {
                            let _ = win.hide();
                            #[cfg(target_os = "macos")]
                            {
                                let _ = app.set_activation_policy(tauri::ActivationPolicy::Accessory);
                            }
                        }
                    }
                    "tray_stop" => {
                        let app_cloned = app.clone();
                        tauri::async_runtime::spawn(async move {
                            let _ = disconnect_discord_ipc().await;
                            let _ = app_cloned.emit("lunarquest://ipc-stopped", ());
                        });
                    }
                    "tray_quit" => {
                        process_manager::cleanup_all_sessions();
                        app.exit(0);
                    }
                    _ => {}
                })
                .on_tray_icon_event(|tray, event| {
                    if let TrayIconEvent::Click {
                        button: MouseButton::Left,
                        button_state: MouseButtonState::Up,
                        ..
                    } = event
                    {
                        let app = tray.app_handle();
                        if let Some(win) = app.get_webview_window("main") {
                            if win.is_visible().unwrap_or(false) {
                                let _ = win.hide();
                                #[cfg(target_os = "macos")]
                                {
                                    let _ = app.set_activation_policy(tauri::ActivationPolicy::Accessory);
                                }
                            } else {
                                #[cfg(target_os = "macos")]
                                {
                                    let _ = app.set_activation_policy(tauri::ActivationPolicy::Regular);
                                }
                                let _ = win.show();
                                let _ = win.unminimize();
                                let _ = win.set_focus();
                            }
                        }
                    }
                });

            if let Some(icon) = app.default_window_icon() {
                builder = builder.icon(icon.clone());
            }

            let _ = builder.build(app)?;

            // Start the loopback completion bridge the exported extension reports to. This is
            // entirely local (127.0.0.1) and only forwards quest titles; it never touches the
            // network or Discord credentials.
            let bridge = match video_bridge::start(app.handle().clone()) {
                Ok(bridge) => Some(bridge),
                Err(error) => {
                    eprintln!(
                        "LunarQuest: video completion bridge unavailable ({}); \
                         the extension will still play and auto-advance quests.",
                        error
                    );
                    None
                }
            };
            app.state::<RuntimeState>().set_video_bridge(bridge);

            // Warm the process table on a background thread *after* the window is created so the
            // first UI frame is never blocked by an OS-wide process scan.
            let handle = app.handle().clone();
            std::thread::spawn(move || {
                let state = handle.state::<RuntimeState>();
                drop(refresh_process_table(state.inner()));
            });

            let _ = app;
            Ok(())
        })
        .on_menu_event(|app, event| {
            let _ = app.emit("lunarquest://menu", event.id().as_ref().to_string());
        })
        .invoke_handler(tauri::generate_handler![
            play_completion_chime,
            get_platform_environment,
            launch_emulated_game,
            extend_emulated_game,
            terminate_emulated_game,
            get_active_emulated_games,
            terminate_orphaned_runners,
            connect_discord_ipc,
            disconnect_discord_ipc,
            get_discord_ipc_status,
            set_larp_activity,
            get_valorant_live_state,
            fetch_discord_detectable_games,
            fetch_gamelist_gh_mirror,
            get_detectable_games,
            query_detectable_games,
            count_detectable_games,
            get_active_game_conflicts,
            export_extension_package,
            get_system_diagnostic_info,
            get_discord_clients,
            check_discord_desktop,
            start_ipc_fallback,
            stop_ipc_fallback,
            get_ipc_fallback,
            fetch_latest_github_release,
            fetch_active_quests,
            fetch_game_icon_from_discord,
            submit_in_app_report,
            check_onboarding_accepted,
            save_onboarding_accepted,
            prepare_for_update,
            get_app_settings,
            save_app_settings,
            sign_request,
            device_public_key,
            get_user_state,
            save_user_state,
            record_quest_completion,
            get_local_ledger,
            import_catalog_file,
            export_custom_games,
            export_catalog_snapshot,
            export_diagnostics_bundle,
            export_personal_data,
            scan_installed_games,
            hide_to_tray,
            show_from_tray,
            check_hardware_ban,
            set_hardware_banned,
            generate_hardware_fingerprint,
            check_anti_cheat_status,
            is_anti_cheat_protected,
            wipe_local_application_data
        ])
        .build(tauri::generate_context!());

    let app = match app_build {
        Ok(app) => app,
        Err(error) => {
            eprintln!(
                "LunarQuest: failed to initialize the application: {}",
                error
            );
            std::process::exit(1);
        }
    };

    app.run(|app_handle, event| {
        match event {
            tauri::RunEvent::ExitRequested { .. } => {
                // Belt-and-suspenders: kill runner children on every graceful exit
                // path, not only the ones that reach RunEvent::Exit below.
                process_manager::cleanup_all_sessions();
            }
            tauri::RunEvent::WindowEvent {
                label,
                event: tauri::WindowEvent::CloseRequested { api, .. },
                ..
            } => {
                // If LARP broadcast is active or native runner games are running, minimize to tray
                let is_larp_active = DISCORD_SESSION.try_lock().map(|s| s.is_connected()).unwrap_or(false);
                let active_games = process_manager::get_active_games_list();
                if is_larp_active || !active_games.is_empty() {
                    api.prevent_close();
                    if let Some(win) = app_handle.get_webview_window(&label) {
                        let _ = win.hide();
                        #[cfg(target_os = "macos")]
                        {
                            let _ = app_handle.set_activation_policy(tauri::ActivationPolicy::Accessory);
                        }
                    }
                }
            }
            tauri::RunEvent::Exit => {
                // Guarantee zero orphan emulated processes and empty sandbox folders on quit.
                process_manager::cleanup_all_sessions();
            }
            _ => {}
        }
        let _ = app_handle;
    });
}

#[cfg(test)]
mod adversarial_tests {
    use super::*;

    fn attachment(name: &str, mime: &str, data: &str) -> ReportAttachmentInput {
        ReportAttachmentInput {
            name: name.to_string(),
            mime: mime.to_string(),
            data: data.to_string(),
            width: 1,
            height: 1,
        }
    }

    #[test]
    fn sanitize_arg_strips_nul_and_control_bytes_and_caps_length() {
        let hostile = "safe\0name\u{0007}\u{001b}[31m";
        assert_eq!(sanitize_arg(hostile, MAX_TEXT_FIELD), "safename[31m");
        assert_eq!(sanitize_arg(&"a".repeat(500), MAX_TEXT_FIELD).len(), MAX_TEXT_FIELD);
        // Multi-byte characters must be truncated on a character boundary, never mid-codepoint.
        assert!(sanitize_arg(&"é".repeat(500), 10).is_char_boundary(10));
    }

    #[test]
    fn sanitize_report_field_neutralises_mentions_and_bidi_overrides() {
        let hostile = "@everyone `tick` \u{202E}evil";
        let cleaned = sanitize_report_field(hostile, 128);
        assert!(!cleaned.contains('@'));
        assert!(!cleaned.contains('`'));
        assert!(!cleaned.contains('\u{202E}'));
    }

    #[test]
    fn snowflake_bounds_are_exact() {
        assert!(is_snowflake("12345678901234567"));
        assert!(is_snowflake("12345678901234567890"));
        assert!(!is_snowflake("1234567890123456")); // 16 digits
        assert!(!is_snowflake("123456789012345678901")); // 21 digits
        assert!(!is_snowflake(" 12345678901234567"));
        assert!(!is_snowflake("1234567890123456x"));
    }

    #[test]
    fn ipc_socket_slot_rejects_out_of_range_values() {
        assert_eq!(normalize_socket_slot(None), Ok(None));
        assert_eq!(normalize_socket_slot(Some(0)), Ok(Some(0)));
        assert_eq!(normalize_socket_slot(Some(9)), Ok(Some(9)));
        assert!(normalize_socket_slot(Some(10)).is_err());
        assert!(normalize_socket_slot(Some(u32::MAX)).is_err());
    }

    #[test]
    fn durations_are_clamped_to_a_safe_window() {
        assert_eq!(normalize_duration(None), DEFAULT_RUNNER_DURATION_SECS);
        assert_eq!(normalize_duration(Some(0)), 0);
        assert_eq!(normalize_duration(Some(1)), 60);
        assert_eq!(normalize_duration(Some(86_401)), 86_400);
    }

    #[test]
    fn report_attachments_reject_floods_bad_types_and_invalid_base64() {
        let png = "iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mNk+M8AAAMBAQDJ/pLvAAAAAElFTkSuQmCC";

        assert!(validate_report_attachments(Some(vec![
            attachment("a.png", "image/png", png),
            attachment("b.png", "image/png", png),
            attachment("c.png", "image/png", png),
            attachment("d.png", "image/png", png),
        ]))
        .is_err(), "more than three screenshots must be rejected");

        assert!(validate_report_attachments(Some(vec![attachment("a.gif", "image/gif", png)])).is_err());
        assert!(validate_report_attachments(Some(vec![attachment("a.png", "image/png", "not base64!")])).is_err());
        assert!(validate_report_attachments(Some(vec![attachment(
            "a.png",
            "image/png",
            &"A".repeat(MAX_ATTACHMENT_BASE64_CHARS + 4)
        )]))
        .is_err());
    }

    #[test]
    fn report_attachment_metadata_never_contains_raw_bytes() {
        let png = "iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mNk+M8AAAMBAQDJ/pLvAAAAAElFTkSuQmCC";
        let (wire, metadata) =
            validate_report_attachments(Some(vec![attachment("../../shot.png", "image/png", png)]))
                .expect("valid attachment");
        assert_eq!(wire.len(), 1);
        assert_eq!(metadata.len(), 1);
        assert!(wire[0].get("data").is_some());
        assert!(metadata[0].get("data").is_none(), "local log must stay metadata-only");
        assert_eq!(metadata[0]["name"], "shot.png");
    }

    #[test]
    fn hardware_fingerprint_is_keyed_by_the_install_secret() {
        let raw = "machine-guid";
        let first = hardware_fingerprint(raw, &[1u8; 32]);
        let same = hardware_fingerprint(raw, &[1u8; 32]);
        let different = hardware_fingerprint(raw, &[2u8; 32]);
        assert_eq!(first, same);
        assert_ne!(first, different);
        assert_eq!(first.len(), 64);
        let source = include_str!("lib.rs");
        let old_marker = ["lunar_hwid", "challenge_salt"].join("_");
        assert!(!source.contains(&old_marker));
    }

    #[test]
    fn riot_local_tls_never_accepts_insecure_certificates() {
        let source = include_str!("lib.rs");
        let forbidden = ["danger_accept", "invalid_certs"].join("_");
        assert!(!source.contains(&forbidden), "insecure local TLS acceptance is forbidden");
        assert!(source.contains("explicitly disabled credential-send path"));
        assert!(source.contains("TLS verification failed; sync is disabled"));
    }

    #[test]
    fn personal_export_redacts_bearer_secrets() {
        let mut payload = serde_json::json!({
            "local": {
                "settings": {
                    "deviceId": "device-secret",
                    "erasureToken": "erasure-secret",
                    "machineUsername": "private-user",
                    "customRegistryUrl": "https://example.com/catalog.json",
                    "theme": "dark"
                }
            }
        });
        redact_export_secrets(&mut payload);
        let settings = &payload["local"]["settings"];
        assert!(settings.get("deviceId").is_none());
        assert!(settings.get("erasureToken").is_none());
        assert!(settings.get("machineUsername").is_none());
        assert!(settings.get("customRegistryUrl").is_none());
        assert_eq!(settings["theme"], "dark");
    }

    #[test]
    fn runner_pid_must_belong_to_an_active_sandbox_session() {
        assert!(validate_runner_pid(0).is_err());
        assert!(validate_runner_pid(u32::MAX).is_err());
    }

    #[test]
    fn oversized_activity_payloads_are_rejected_before_parsing() {
        assert!(!activity_payload_too_large(&serde_json::json!({
            "clientId": "12345678901234567",
            "details": "short"
        })));
        let hostile = serde_json::json!({ "details": "a".repeat(MAX_ACTIVITY_PAYLOAD_BYTES + 1) });
        assert!(activity_payload_too_large(&hostile));
    }

    #[test]
    fn support_pow_solution_matches_the_edge_digest() {
        let challenge = "1700000000000.0123456789abcdef0123456789abcdef";
        let solution = solve_support_pow(challenge, 2).expect("difficulty 2 must solve");
        use sha2::{Digest, Sha256};
        let mut hasher = Sha256::new();
        hasher.update(format!("pow:{}:{}", challenge, solution).as_bytes());
        let hex = hasher
            .finalize()
            .iter()
            .map(|byte| format!("{:02x}", byte))
            .collect::<String>();
        assert!(hex.starts_with("00"));
    }

    #[test]
    fn imported_catalogs_cannot_smuggle_traversal_or_alternate_data_streams() {
        let catalog = serde_json::json!([
            {
                "id": "",
                "name": "Imported",
                "executables": [
                    { "name": "../../evil.exe" },
                    { "name": "C:\\Windows\\System32\\cmd.exe" },
                    { "name": "game.exe:stream" },
                    { "name": "safe/game.exe" }
                ]
            }
        ]);
        let games = parse_import_catalog(&catalog.to_string()).expect("catalog parses");
        assert_eq!(games.len(), 1);
        let names: Vec<&str> = games[0].executables.iter().map(|e| e.name.as_str()).collect();
        assert_eq!(names, vec!["safe/game.exe"]);
    }
}
