use serde::{Deserialize, Serialize};
use serde_json::Value;
#[cfg(unix)]
use std::env;
use std::path::PathBuf;
use std::sync::atomic::{AtomicBool, Ordering};
use std::sync::Arc;
use tokio::io::{AsyncReadExt, AsyncWriteExt};
#[cfg(unix)]
use tokio::net::UnixStream;
#[cfg(windows)]
use tokio::net::windows::named_pipe::{ClientOptions, NamedPipeClient};
use tokio::sync::Mutex;
use uuid::Uuid;

#[allow(dead_code)]
const OPCODE_HANDSHAKE: u32 = 0;
#[allow(dead_code)]
const OPCODE_FRAME: u32 = 1;
#[allow(dead_code)]
const OPCODE_CLOSE: u32 = 2;

/// Hard cap on any Discord IPC frame we will read or write. Discord's own frames are tiny; a
/// malicious/broken local socket must never be able to OOM or panic the Rust runtime.
const MAX_IPC_PACKET_LEN: u32 = 64 * 1024;
/// Bound every socket operation so a hung peer cannot stall the app.
const IPC_IO_TIMEOUT: std::time::Duration = std::time::Duration::from_secs(3);
/// Minimum interval between full socket-scan probes (prevents scan-based CPU/FD exhaustion).
const SOCKET_SCAN_COOLDOWN: std::time::Duration = std::time::Duration::from_millis(1000);
/// Maximum length of a Rich Presence text field.
const MAX_RICH_PRESENCE_TEXT: usize = 128;
/// Maximum length of an external asset URL or key (supports animated GIFs and Discord CDN URLs).
pub const DEFAULT_FALLBACK_CLIENT_ID: &str = "1445160676522856458";

/// Validate a Discord application id (snowflake: 17–20 ASCII digits).
/// If empty, whitespace, or non-numeric, gracefully defaults to DEFAULT_FALLBACK_CLIENT_ID.
pub fn sanitize_client_id(value: &str) -> Result<String, String> {
    let trimmed = value.trim();
    if trimmed.is_empty()
        || trimmed.len() < 17
        || trimmed.len() > 20
        || !trimmed.chars().all(|c| c.is_ascii_digit())
    {
        return Ok(DEFAULT_FALLBACK_CLIENT_ID.to_string());
    }
    Ok(trimmed.to_string())
}

/// Strip control characters, cap length, and drop empty values from arbitrary Rich Presence text.
pub fn sanitize_presence_text(value: &Option<String>) -> Option<String> {
    value.as_ref().map(|text| {
        text.chars()
            .filter(|c| !c.is_control())
            .take(MAX_RICH_PRESENCE_TEXT)
            .collect::<String>()
    })
    .filter(|text| !text.is_empty())
}

/// Sanitize an image URL or asset key for Rich Presence.
///
/// Only `https://` URLs (Discord proxies them via `mp:external/`) and plain Discord asset keys
/// are allowed. Anything else — `http:`, `javascript:`, `file:`, `data:`, `blob:`, or a string
/// with whitespace/control characters — is dropped rather than handed to the Discord client.
pub fn sanitize_presence_asset(value: &Option<String>) -> Option<String> {
    value.as_ref().and_then(|val| {
        let trimmed = val.trim();
        if trimmed.is_empty() || trimmed.len() > 256 {
            return None;
        }
        if trimmed.starts_with("https://") {
            if trimmed.len() <= "https://".len()
                || trimmed.chars().any(|c| c.is_control() || c.is_whitespace())
            {
                return None;
            }
            return Some(trimmed.to_string());
        }
        let is_asset_key = trimmed
            .chars()
            .all(|c| c.is_ascii_alphanumeric() || c == '_' || c == '-');
        if is_asset_key {
            Some(trimmed.to_string())
        } else {
            None
        }
    })
}

/// Sanitize an action button URL. Must be an absolute HTTPS URL of at most 512 characters.
/// Plain `http://` is rejected: Discord rejects mixed-content embeds, and accepting it made the
/// presence silently downgrade.
pub fn sanitize_button_url(url: &str) -> Option<String> {
    let trimmed = url.trim();
    if trimmed.len() > 512 || trimmed.len() <= "https://".len() {
        return None;
    }
    if !trimmed.starts_with("https://")
        || trimmed.chars().any(|c| c.is_control() || c.is_whitespace())
    {
        return None;
    }
    Some(trimmed.to_string())
}

/// Verify (on Unix) that a candidate Discord IPC path is a real socket owned by the current user
/// and is not a symlink. This prevents an attacker-controlled symlink or fake file from being
/// used to redirect our IPC writes.
#[cfg(unix)]
pub fn is_secure_discord_socket(path: &std::path::Path) -> bool {
    use std::os::unix::fs::{FileTypeExt, MetadataExt};

    let Ok(metadata) = std::fs::symlink_metadata(path) else {
        return false;
    };
    if metadata.file_type().is_symlink() {
        return false;
    }
    if !metadata.file_type().is_socket() {
        return false;
    }
    let current_uid = unsafe { libc::geteuid() };
    metadata.uid() == current_uid
}

/// Flatpak application IDs that expose an arRPC/Discord socket under `$XDG_RUNTIME_DIR/app/`.
#[cfg(unix)]
const FLATPAK_APP_IDS: &[&str] = &[
    "com.discordapp.Discord",
    "com.discordapp.DiscordPTB",
    "com.discordapp.DiscordCanary",
    "dev.vencord.Vesktop",
    "dev.equibop.Equibop",
    "com.equibop.Equibop",
    "dev.equicord.Equicord",
    "app.legcord.Legcord",
    "io.github.spacingbat3.webcord",
];

/// Subdirectories every runtime base may contain: native, Flatpak, and Snap layouts.
#[cfg(unix)]
const SOCKET_SUBDIRS: &[&str] = &[
    "",
    "app/com.discordapp.Discord",
    "app/com.discordapp.DiscordPTB",
    "app/com.discordapp.DiscordCanary",
    "app/dev.vencord.Vesktop",
    "app/dev.equibop.Equibop",
    "app/com.equibop.Equibop",
    "app/dev.equicord.Equicord",
    "app/app.legcord.Legcord",
    "app/io.github.spacingbat3.webcord",
    "snap.discord",
    "snap.discord-ptb",
    "snap.discord-canary",
    "snap.vesktop",
    "snap.legcord",
    "snap.equibop",
];

#[cfg(unix)]
fn add_socket_candidate(candidates: &mut Vec<PathBuf>, path: PathBuf) {
    if !candidates.contains(&path) {
        candidates.push(path);
    }
}

#[cfg(unix)]
fn add_socket_base(candidates: &mut Vec<PathBuf>, base: PathBuf) {
    for subdir in SOCKET_SUBDIRS {
        let path = if subdir.is_empty() {
            base.clone()
        } else {
            base.join(subdir)
        };
        add_socket_candidate(candidates, path);
    }
}

#[derive(Debug, Clone, Serialize, Deserialize, Default)]
#[serde(default, rename_all = "camelCase")]
pub struct ActivityButton {
    pub label: String,
    pub url: String,
}

#[derive(Debug, Clone, Serialize, Deserialize, Default)]
#[serde(default, rename_all = "camelCase")]
pub struct ActivityPayload {
    #[serde(alias = "client_id")]
    pub client_id: String,
    #[serde(alias = "name")]
    pub name: Option<String>,
    #[serde(alias = "activity_type", alias = "type")]
    pub activity_type: Option<u8>,
    #[serde(alias = "platform")]
    pub platform: Option<String>,
    #[serde(alias = "details")]
    pub details: Option<String>,
    #[serde(alias = "state")]
    pub state: Option<String>,
    #[serde(alias = "large_image_key", alias = "largeImageKey", alias = "large_image", alias = "largeImage")]
    pub large_image_key: Option<String>,
    #[serde(alias = "large_image_text", alias = "largeImageText", alias = "large_text", alias = "largeText")]
    pub large_image_text: Option<String>,
    #[serde(alias = "small_image_key", alias = "smallImageKey", alias = "small_image", alias = "smallImage")]
    pub small_image_key: Option<String>,
    #[serde(alias = "small_image_text", alias = "smallImageText", alias = "small_text", alias = "smallText")]
    pub small_image_text: Option<String>,
    #[serde(alias = "start_timestamp", alias = "startTimestamp")]
    pub start_timestamp: Option<i64>,
    #[serde(alias = "end_timestamp", alias = "endTimestamp")]
    pub end_timestamp: Option<i64>,
    #[serde(alias = "party_current", alias = "partyCurrent")]
    pub party_current: Option<i32>,
    #[serde(alias = "party_max", alias = "partyMax")]
    pub party_max: Option<i32>,
    #[serde(alias = "party_id", alias = "partyId")]
    pub party_id: Option<String>,
    #[serde(alias = "buttons")]
    pub buttons: Option<Vec<ActivityButton>>,
    #[serde(alias = "status_display_type", alias = "statusDisplayType")]
    pub status_display_type: Option<u8>,
    /// PID of the actual runner process to report to Discord.
    /// Discord validates this PID exists in the OS process table.
    /// When None the IPC falls back to our own process PID (direct IPC mode).
    #[serde(alias = "runner_pid", alias = "runnerPid")]
    pub runner_pid: Option<u32>,
    /// Optional explicit `discord-ipc-N` slot (0–9). When set, that transport is used instead of
    /// auto-discovery, so stock Discord and a wrapper client can be targeted independently.
    #[serde(alias = "socket_slot", alias = "socketSlot")]
    pub socket_slot: Option<u32>,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct DiscordIpcStatus {
    pub is_connected: bool,
    pub active_client_id: Option<String>,
    pub socket_path: Option<String>,
    pub last_error: Option<String>,
    #[serde(default)]
    pub available_slots: Vec<u32>,
}

/// Discord expires an inactive presence after a short window, so re-send SET_ACTIVITY on a timer.
const HEARTBEAT_INTERVAL_SECS: u64 = 30;

#[cfg(windows)]
fn secure_client_options() -> ClientOptions {
    let mut options = ClientOptions::new();
    // SECURITY_SQOS_PRESENT (0x00100000) | SECURITY_IDENTIFICATION (0x00010000)
    // Prevents rogue local pipe servers from impersonating the client process token.
    options.security_qos_flags(0x00100000 | 0x00010000);
    options
}

pub struct DiscordIpcSession {
    #[cfg(unix)]
    stream: Option<UnixStream>,
    #[cfg(windows)]
    stream: Option<NamedPipeClient>,
    active_client_id: Option<String>,
    socket_path: Option<String>,
    is_connected: Arc<AtomicBool>,
    /// Last `(pid, activity payload)` we successfully sent, replayed by the keepalive loop so the
    /// presence never lapses while a quest is running.
    last_activity: Option<(u32, Value)>,
}

impl DiscordIpcSession {
    pub fn new() -> Self {
        Self {
            #[cfg(unix)]
            stream: None,
            #[cfg(windows)]
            stream: None,
            active_client_id: None,
            socket_path: None,
            is_connected: Arc::new(AtomicBool::new(false)),
            last_activity: None,
        }
    }

    #[cfg(unix)]
    fn socket_candidates() -> Vec<PathBuf> {
        let mut candidates: Vec<PathBuf> = Vec::new();

        // Native packages, Flatpak, and Snap each place discord-ipc-* in a different runtime dir.
        if let Ok(tmpdir) = env::var("TMPDIR") {
            add_socket_base(&mut candidates, PathBuf::from(tmpdir));
        }
        if let Ok(xdg) = env::var("XDG_RUNTIME_DIR") {
            add_socket_base(&mut candidates, PathBuf::from(xdg));
        }
        #[cfg(target_os = "linux")]
        {
            let uid = unsafe { libc::getuid() };
            add_socket_base(&mut candidates, PathBuf::from(format!("/run/user/{}", uid)));
        }
        if let Ok(home) = env::var("HOME") {
            // Flatpak's persistent per-app directory, used by some Discord builds.
            let flatpak = PathBuf::from(&home).join(".var/app");
            for id in FLATPAK_APP_IDS {
                add_socket_candidate(&mut candidates, flatpak.join(id));
            }
        }
        if let Ok(tmp) = env::var("TMP") {
            add_socket_base(&mut candidates, PathBuf::from(tmp));
        }
        if let Ok(temp) = env::var("TEMP") {
            add_socket_base(&mut candidates, PathBuf::from(temp));
        }
        add_socket_base(&mut candidates, PathBuf::from("/tmp"));
        add_socket_base(&mut candidates, PathBuf::from("/var/tmp"));
        candidates
    }

    // Used by the Unix connect path; retained on Windows for named-pipe discovery tooling.
    #[cfg_attr(windows, allow(dead_code))]
    pub fn find_socket_path() -> Result<PathBuf, String> {
        #[cfg(unix)]
        {
            for base in Self::socket_candidates() {
                for i in 0..10 {
                    let path = base.join(format!("discord-ipc-{}", i));
                    // Only accept a real, same-UID, non-symlink socket — never an arbitrary file.
                    if is_secure_discord_socket(&path) {
                        return Ok(path);
                    }
                }
            }
            Err("No active Discord local IPC socket found. Please verify Discord desktop or an arRPC client is running.".to_string())
        }

        #[cfg(windows)]
        {
            // Windows Named Pipes: \\.\pipe\discord-ipc-0 through 9
            for index in 0..10 {
                let path = format!(r"\\.\pipe\discord-ipc-{}", index);
                if secure_client_options().open(&path).is_ok() {
                    return Ok(PathBuf::from(path));
                }
            }
            Err("No active Discord named pipe found (\\\\.\\pipe\\discord-ipc-0..9). Please verify Discord desktop or an arRPC client is running."
                .to_string())
        }
    }

    /// Open a specific `discord-ipc-<slot>` socket/pipe so the user can choose between stock
    /// Discord and a wrapper client when both expose a transport at the same time.
    #[cfg_attr(windows, allow(dead_code))]
    pub fn find_socket_slot(slot: u32) -> Result<PathBuf, String> {
        if slot > 9 {
            return Err("Security Policy Violation: IPC slot must be between 0 and 9.".to_string());
        }

        #[cfg(unix)]
        {
            for base in Self::socket_candidates() {
                let path = base.join(format!("discord-ipc-{}", slot));
                if is_secure_discord_socket(&path) {
                    return Ok(path);
                }
            }
            Err(format!(
                "discord-ipc-{} is not available. Choose another slot or start the client.",
                slot
            ))
        }

        #[cfg(windows)]
        {
            let path = format!(r"\\.\pipe\discord-ipc-{}", slot);
            if secure_client_options().open(&path).is_ok() {
                Ok(PathBuf::from(path))
            } else {
                Err(format!(
                    "discord-ipc-{} named pipe is not available. Choose another slot or start the client.",
                    slot
                ))
            }
        }
    }

    pub async fn connect_and_set_activity(&mut self, payload: ActivityPayload) -> Result<(), String> {
        let client_id = sanitize_client_id(&payload.client_id)?;
        let name = sanitize_presence_text(&payload.name);
        let details = sanitize_presence_text(&payload.details);
        let state = sanitize_presence_text(&payload.state);
        let large_image_key = sanitize_presence_asset(&payload.large_image_key);
        let large_image_text = sanitize_presence_text(&payload.large_image_text);
        let small_image_key = sanitize_presence_asset(&payload.small_image_key);
        let small_image_text = sanitize_presence_text(&payload.small_image_text);

        // The activity object is identical across every transport, so build it exactly once.
        let mut activity_map = serde_json::Map::new();
        if let Some(name) = name {
            activity_map.insert("name".to_string(), Value::String(name));
        }
        if let Some(act_type) = payload.activity_type {
            activity_map.insert("type".to_string(), serde_json::json!(act_type));
        }
        let status_type = payload.status_display_type.unwrap_or(0);
        activity_map.insert("status_display_type".to_string(), serde_json::json!(status_type));
        if let Some(platform) = &payload.platform {
            let p_clean = platform.trim().to_lowercase();
            if !p_clean.is_empty() {
                activity_map.insert("platform".to_string(), Value::String(p_clean));
            }
        }
        if let Some(details) = details {
            activity_map.insert("details".to_string(), Value::String(details));
        }
        if let Some(state) = state {
            activity_map.insert("state".to_string(), Value::String(state));
        }

        // Timestamps (support start elapsed and countdown end)
        let mut timestamps_map = serde_json::Map::new();
        if let Some(ts) = payload.start_timestamp {
            timestamps_map.insert("start".to_string(), serde_json::json!(ts));
        }
        if let Some(ts) = payload.end_timestamp {
            timestamps_map.insert("end".to_string(), serde_json::json!(ts));
        }
        if !timestamps_map.is_empty() {
            activity_map.insert("timestamps".to_string(), Value::Object(timestamps_map));
        }

        // Assets (large/small images with external URL or asset key + tooltips)
        if large_image_key.is_some()
            || large_image_text.is_some()
            || small_image_key.is_some()
            || small_image_text.is_some()
        {
            let mut assets = serde_json::Map::new();
            if let Some(key) = large_image_key {
                assets.insert("large_image".to_string(), Value::String(key));
            }
            if let Some(txt) = large_image_text {
                assets.insert("large_text".to_string(), Value::String(txt));
            }
            if let Some(key) = small_image_key {
                assets.insert("small_image".to_string(), Value::String(key));
                // Discord requires small_text when small_image is set, otherwise small_image is omitted
                let tooltip = small_image_text.clone().unwrap_or_else(|| "Ranked".to_string());
                assets.insert("small_text".to_string(), Value::String(tooltip));
            } else if let Some(txt) = small_image_text {
                assets.insert("small_text".to_string(), Value::String(txt));
            }
            activity_map.insert("assets".to_string(), Value::Object(assets));
        }

        // Party
        if let (Some(cur), Some(max)) = (payload.party_current, payload.party_max) {
            if cur > 0 && max >= cur {
                let party_id = payload.party_id.clone().unwrap_or_else(|| Uuid::new_v4().to_string());
                activity_map.insert("party".to_string(), serde_json::json!({
                    "id": party_id,
                    "size": [cur, max]
                }));
            }
        }

        // Buttons (up to 2 external clickable actions)
        if let Some(buttons) = payload.buttons {
            let mut valid_buttons = Vec::new();
            for btn in buttons.into_iter().take(2) {
                if let Some(valid_url) = sanitize_button_url(&btn.url) {
                    let label = sanitize_presence_text(&Some(btn.label)).unwrap_or_default();
                    if !label.is_empty() {
                        valid_buttons.push(serde_json::json!({
                            "label": label.chars().take(32).collect::<String>(),
                            "url": valid_url
                        }));
                    }
                }
            }
            if !valid_buttons.is_empty() {
                activity_map.insert("buttons".to_string(), Value::Array(valid_buttons));
            }
        }

        let activity = Value::Object(activity_map);

        // Use the runner process PID when available — Discord validates the PID against running
        // processes to confirm the game is actually running. Fall back to our own PID for IPC-only.
        let pid = payload.runner_pid.unwrap_or_else(std::process::id);
        let frame = build_activity_frame(pid, &activity);

        // Fast-path: if already connected to the same client_id, re-use the established socket!
        if self.is_connected.load(Ordering::SeqCst)
            && self.active_client_id.as_deref() == Some(&client_id)
            && self.stream.is_some()
        {
            #[cfg(unix)]
            {
                if let Some(stream) = self.stream.as_mut() {
                    if Self::write_packet(stream, OPCODE_FRAME, &frame).await.is_ok() {
                        self.last_activity = Some((pid, activity));
                        return Ok(());
                    }
                }
            }
            #[cfg(windows)]
            {
                if let Some(pipe) = self.stream.as_mut() {
                    if Self::write_packet(pipe, OPCODE_FRAME, &frame).await.is_ok() {
                        self.last_activity = Some((pid, activity));
                        return Ok(());
                    }
                }
            }
        }

        let handshake = serde_json::json!({ "v": 1, "client_id": &client_id }).to_string();

        #[cfg(unix)]
        {
            let socket_path = match payload.socket_slot {
                Some(slot) => Self::find_socket_slot(slot)?,
                None => Self::find_socket_path()?,
            };
            let mut stream = tokio::time::timeout(IPC_IO_TIMEOUT, UnixStream::connect(&socket_path))
                .await
                .map_err(|_| format!("Timed out connecting to Discord IPC socket at {:?}", socket_path))?
                .map_err(|e| {
                    format!(
                        "Failed to connect to Discord IPC socket at {:?}: {}",
                        socket_path, e
                    )
                })?;

            // Opcode 0 handshake, then read Discord's readiness response.
            Self::write_packet(&mut stream, OPCODE_HANDSHAKE, &handshake).await?;
            let _response = Self::read_packet(&mut stream).await?;

            // Opcode 1 SET_ACTIVITY.
            Self::write_packet(&mut stream, OPCODE_FRAME, &frame).await?;
            self.stream = Some(stream);
            self.socket_path = Some(socket_path.to_string_lossy().to_string());
        }

        #[cfg(windows)]
        {
            let (socket_path, mut pipe) = match payload.socket_slot {
                Some(slot) => {
                    let path = format!(r"\\.\pipe\discord-ipc-{}", slot);
                    let client = secure_client_options().open(&path).map_err(|e| {
                        format!("Failed to open Discord named pipe at {}: {}", path, e)
                    })?;
                    (path, client)
                }
                None => {
                    let mut found = None;
                    for index in 0..10 {
                        let path = format!(r"\\.\pipe\discord-ipc-{}", index);
                        if let Ok(client) = secure_client_options().open(&path) {
                            found = Some((path, client));
                            break;
                        }
                    }
                    found.ok_or_else(|| {
                        "No active Discord named pipe found (\\\\.\\pipe\\discord-ipc-0..9). Please verify Discord desktop or an arRPC client is running.".to_string()
                    })?
                }
            };

            // Opcode 0 handshake, then read Discord's readiness response.
            Self::write_packet(&mut pipe, OPCODE_HANDSHAKE, &handshake).await?;
            let _response = Self::read_packet(&mut pipe).await?;

            // Opcode 1 SET_ACTIVITY.
            Self::write_packet(&mut pipe, OPCODE_FRAME, &frame).await?;
            self.stream = Some(pipe);
            self.socket_path = Some(socket_path);
        }

        self.active_client_id = Some(client_id);
        self.last_activity = Some((pid, activity));
        self.is_connected.store(true, Ordering::SeqCst);

        Ok(())
    }

    /// Re-send the stored activity with a fresh nonce. Driven by the keepalive loop so a long
    /// quest never loses its Discord presence mid-session.
    pub async fn refresh_activity(&mut self) -> Result<(), String> {
        if !self.is_connected.load(Ordering::SeqCst) {
            return Ok(());
        }
        let Some((pid, activity)) = self.last_activity.clone() else {
            return Ok(());
        };
        let frame = build_activity_frame(pid, &activity);

        #[cfg(unix)]
        {
            if let Some(stream) = self.stream.as_mut() {
                Self::write_packet(stream, OPCODE_FRAME, &frame).await?;
            }
        }

        #[cfg(windows)]
        {
            if let Some(pipe) = self.stream.as_mut() {
                Self::write_packet(pipe, OPCODE_FRAME, &frame).await?;
            }
        }

        Ok(())
    }

    pub async fn disconnect(&mut self) -> Result<(), String> {
        let close_payload = serde_json::json!({ "v": 1 });

        #[cfg(unix)]
        {
            if let Some(mut stream) = self.stream.take() {
                let _ = Self::write_packet(&mut stream, OPCODE_CLOSE, &close_payload.to_string()).await;
                let _ = stream.shutdown().await;
            }
        }

        #[cfg(windows)]
        {
            if let Some(mut pipe) = self.stream.take() {
                let _ = Self::write_packet(&mut pipe, OPCODE_CLOSE, &close_payload.to_string()).await;
                let _ = pipe.shutdown().await;
            }
        }

        self.active_client_id = None;
        self.last_activity = None;
        self.is_connected.store(false, Ordering::SeqCst);
        Ok(())
    }

    pub fn get_status(&self) -> DiscordIpcStatus {
        DiscordIpcStatus {
            is_connected: self.is_connected.load(Ordering::SeqCst),
            active_client_id: self.active_client_id.clone(),
            socket_path: self.socket_path.clone(),
            last_error: None,
            available_slots: ipc_socket_slots(),
        }
    }

    pub fn is_connected(&self) -> bool {
        self.is_connected.load(Ordering::SeqCst)
    }

    async fn write_packet<T: AsyncWriteExt + Unpin>(stream: &mut T, opcode: u32, payload: &str) -> Result<(), String> {
        if payload.len() as u32 > MAX_IPC_PACKET_LEN {
            return Err(format!(
                "IPC payload exceeds {} byte security limit.",
                MAX_IPC_PACKET_LEN
            ));
        }
        let packet = encode_ipc_packet(opcode, payload);
        tokio::time::timeout(IPC_IO_TIMEOUT, async {
            stream
                .write_all(&packet)
                .await
                .map_err(|e| format!("IPC write packet error: {}", e))?;
            stream
                .flush()
                .await
                .map_err(|e| format!("IPC flush error: {}", e))?;
            Ok::<(), String>(())
        })
        .await
        .map_err(|_| "IPC write timed out.".to_string())??;

        Ok(())
    }

    async fn read_packet<T: AsyncReadExt + Unpin>(stream: &mut T) -> Result<(u32, String), String> {
        tokio::time::timeout(IPC_IO_TIMEOUT, async {
            let opcode = stream
                .read_u32_le()
                .await
                .map_err(|e| format!("IPC read opcode error: {}", e))?;
            let len = stream
                .read_u32_le()
                .await
                .map_err(|e| format!("IPC read length error: {}", e))?;

            // DoS Guard: Cap maximum packet size to 64KB to prevent OOM panics.
            if len > MAX_IPC_PACKET_LEN {
                return Err(format!(
                    "IPC packet length exceeds {} byte security limit: {} bytes",
                    MAX_IPC_PACKET_LEN, len
                ));
            }

            let mut buffer = vec![0u8; len as usize];
            stream
                .read_exact(&mut buffer)
                .await
                .map_err(|e| format!("IPC read body error: {}", e))?;

            let text = String::from_utf8(buffer)
                .map_err(|e| format!("IPC payload UTF-8 decode error: {}", e))?;

            Ok((opcode, text))
        })
        .await
        .map_err(|_| "IPC read timed out.".to_string())?
    }
}

/// Build an Opcode 1 `SET_ACTIVITY` frame with a fresh nonce.
fn build_activity_frame(pid: u32, activity: &Value) -> String {
    serde_json::json!({
        "cmd": "SET_ACTIVITY",
        "args": {
            "pid": pid,
            "activity": activity
        },
        "nonce": Uuid::new_v4().to_string()
    })
    .to_string()
}

/// Encodes an IPC packet into Discord's binary framing:
/// [opcode: u32 LE] [length: u32 LE] [payload bytes]
#[allow(dead_code)]
pub fn encode_ipc_packet(opcode: u32, payload: &str) -> Vec<u8> {
    let payload_bytes = payload.as_bytes();
    let len = payload_bytes.len() as u32;
    let mut buf = Vec::with_capacity(8 + payload_bytes.len());
    buf.extend_from_slice(&opcode.to_le_bytes());
    buf.extend_from_slice(&len.to_le_bytes());
    buf.extend_from_slice(payload_bytes);
    buf
}

/// Parses a framed binary IPC packet
#[allow(dead_code)]
pub fn parse_ipc_packet_bytes(bytes: &[u8]) -> Result<(u32, String), String> {
    if bytes.len() < 8 {
        return Err("Packet too short, must contain at least 8-byte header".to_string());
    }
    let opcode = u32::from_le_bytes([bytes[0], bytes[1], bytes[2], bytes[3]]);
    let len = u32::from_le_bytes([bytes[4], bytes[5], bytes[6], bytes[7]]) as usize;
    if len > MAX_IPC_PACKET_LEN as usize {
        return Err(format!(
            "IPC packet payload exceeds {} byte limit: {} bytes",
            MAX_IPC_PACKET_LEN, len
        ));
    }
    if bytes.len() < 8 + len {
        return Err(format!("Incomplete payload: expected {} bytes, got {}", len, bytes.len() - 8));
    }
    let payload_str = String::from_utf8(bytes[8..8 + len].to_vec())
        .map_err(|e| format!("Invalid UTF-8 payload: {}", e))?;
    Ok((opcode, payload_str))
}

/// True when a live `discord-ipc-0..9` socket is actually connectable. On macOS/Linux a successful
/// connect is definitive proof the Discord desktop client is online (a stale socket file alone is
/// not enough).
#[cfg(unix)]
pub fn ipc_socket_slots() -> Vec<u32> {
    use std::os::unix::net::UnixStream;

    // Cache the scan for >=1s so a 3s UI poll (or a hostile caller) cannot force repeated
    // connect() probes against every candidate socket slot.
    type SlotsCache =
        once_cell::sync::Lazy<std::sync::Mutex<Option<(std::time::Instant, Vec<u32>)>>>;
    static SLOTS_CACHE: SlotsCache =
        once_cell::sync::Lazy::new(|| std::sync::Mutex::new(None));

    if let Ok(cache) = SLOTS_CACHE.lock() {
        if let Some((scanned_at, slots)) = cache.as_ref() {
            if scanned_at.elapsed() < SOCKET_SCAN_COOLDOWN {
                return slots.clone();
            }
        }
    }

    let mut slots = Vec::new();
    for base in DiscordIpcSession::socket_candidates() {
        for index in 0..10 {
            let path = base.join(format!("discord-ipc-{}", index));
            if !is_secure_discord_socket(&path) {
                continue;
            }
            if let Ok(stream) = UnixStream::connect(&path) {
                let _ = stream.shutdown(std::net::Shutdown::Both);
                slots.push(index);
            }
        }
    }
    slots.sort_unstable();
    slots.dedup();

    if let Ok(mut cache) = SLOTS_CACHE.lock() {
        *cache = Some((std::time::Instant::now(), slots.clone()));
    }
    slots
}

#[cfg(unix)]
pub fn ipc_socket_available() -> bool {
    !ipc_socket_slots().is_empty()
}

/// Windows Named Pipe discovery: probe every `discord-ipc-0..9` pipe, so a future Discord
/// packaging change that moves the pipe index never breaks presence. Results are cached for
/// at least 1s (same as the Unix path) because each probe is a synchronous pipe open and callers such
/// as `get_status()` invoke this while holding the session lock on every UI poll.
#[cfg(windows)]
pub fn ipc_socket_slots() -> Vec<u32> {
    type SlotsCache =
        once_cell::sync::Lazy<std::sync::Mutex<Option<(std::time::Instant, Vec<u32>)>>>;
    static SLOTS_CACHE: SlotsCache =
        once_cell::sync::Lazy::new(|| std::sync::Mutex::new(None));

    if let Ok(cache) = SLOTS_CACHE.lock() {
        if let Some((scanned_at, slots)) = cache.as_ref() {
            if scanned_at.elapsed() < SOCKET_SCAN_COOLDOWN {
                return slots.clone();
            }
        }
    }

    let mut slots = Vec::new();
    for index in 0..10 {
        let path = format!(r"\\.\pipe\discord-ipc-{}", index);
        if std::fs::OpenOptions::new()
            .read(true)
            .write(true)
            .open(path)
            .is_ok()
        {
            slots.push(index);
        }
    }

    if let Ok(mut cache) = SLOTS_CACHE.lock() {
        *cache = Some((std::time::Instant::now(), slots.clone()));
    }
    slots
}

#[cfg(windows)]
pub fn ipc_socket_available() -> bool {
    !ipc_socket_slots().is_empty()
}

pub static DISCORD_SESSION: once_cell::sync::Lazy<Arc<Mutex<DiscordIpcSession>>> =
    once_cell::sync::Lazy::new(|| Arc::new(Mutex::new(DiscordIpcSession::new())));

/// Guards against starting more than one keepalive loop per process.
static HEARTBEAT_STARTED: AtomicBool = AtomicBool::new(false);

/// Start the process-wide keepalive loop. Idempotent, so every connect path can call it.
///
/// Without this, a quest that runs for 15–60 minutes can lose its Discord presence after the
/// client's inactivity window; re-sending SET_ACTIVITY keeps the activity pinned for the whole
/// session on every OS.
pub fn ensure_heartbeat() {
    if HEARTBEAT_STARTED.swap(true, Ordering::SeqCst) {
        return;
    }
    tokio::spawn(async move {
        let mut ticker =
            tokio::time::interval(std::time::Duration::from_secs(HEARTBEAT_INTERVAL_SECS));
        ticker.set_missed_tick_behavior(tokio::time::MissedTickBehavior::Delay);
        loop {
            ticker.tick().await;
            let mut session = DISCORD_SESSION.lock().await;
            if session.is_connected.load(Ordering::SeqCst) {
                if let Err(error) = session.refresh_activity().await {
                    eprintln!("LunarQuest: Discord IPC keepalive failed: {}", error);
                }
            }
        }
    });
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn test_encode_and_parse_packet() {
        let payload = r#"{"v":1,"client_id":"1261405904797044819"}"#;
        let encoded = encode_ipc_packet(OPCODE_HANDSHAKE, payload);
        assert_eq!(encoded.len(), 8 + payload.len());

        let (opcode, decoded_payload) = parse_ipc_packet_bytes(&encoded).expect("parse should succeed");
        assert_eq!(opcode, OPCODE_HANDSHAKE);
        assert_eq!(decoded_payload, payload);
    }

    #[test]
    fn test_packet_too_short() {
        let short = vec![0u8; 4];
        assert!(parse_ipc_packet_bytes(&short).is_err());
    }

    #[test]
    fn test_activity_frame_json_structure() {
        let payload = ActivityPayload {
            client_id: "12345".to_string(),
            details: Some("Chapter 1".to_string()),
            state: Some("In Battle".to_string()),
            large_image_key: Some("logo".to_string()),
            large_image_text: Some("My Game".to_string()),
            start_timestamp: Some(1700000000),
            runner_pid: Some(4242),
            socket_slot: None,
            ..Default::default()
        };
        let encoded = serde_json::to_string(&payload).expect("serialization works");
        assert!(encoded.contains("Chapter 1"));
        assert!(encoded.contains("4242"));
    }

    #[test]
    fn test_larp_activity_frame_serialization() {
        let payload = ActivityPayload {
            client_id: "987654321098765432".to_string(),
            name: Some("Custom Studio Game".to_string()),
            activity_type: Some(0),
            details: Some("Ranked Ascendant III".to_string()),
            state: Some("In Competitive Lobby".to_string()),
            large_image_key: Some("https://example.com/art.gif".to_string()),
            large_image_text: Some("Ascendant Rank".to_string()),
            small_image_key: Some("https://example.com/badge.png".to_string()),
            small_image_text: Some("Verified".to_string()),
            start_timestamp: Some(1700000000),
            end_timestamp: Some(1700003600),
            party_current: Some(4),
            party_max: Some(5),
            party_id: Some("larp_party_123".to_string()),
            buttons: Some(vec![
                ActivityButton {
                    label: "Join Party".to_string(),
                    url: "https://example.com/join".to_string(),
                },
            ]),
            ..Default::default()
        };
        let encoded = serde_json::to_string(&payload).expect("serialization works");
        assert!(encoded.contains("Custom Studio Game"));
        assert!(encoded.contains("Ranked Ascendant III"));
        assert!(encoded.contains("https://example.com/art.gif"));
        assert!(encoded.contains("Join Party"));
        assert!(encoded.contains("larp_party_123"));

        let activity = serde_json::json!({
            "name": payload.name,
            "type": payload.activity_type,
            "details": payload.details,
            "state": payload.state,
        });
        let frame = build_activity_frame(1234, &activity);
        assert!(frame.contains("SET_ACTIVITY"));
        assert!(frame.contains("Custom Studio Game"));
    }

    #[test]
    fn test_activity_payload_camel_case_and_aliases() {
        let json_camel = r#"{
            "clientId": "1445160676522856458",
            "name": "Grand Theft Auto VI",
            "activityType": 0,
            "platform": "ps5",
            "details": "Story Mode — Leonida",
            "state": "Vice City",
            "largeImageKey": "https://example.com/gta6.png",
            "partyCurrent": 1,
            "partyMax": 4,
            "buttons": [
                { "label": "PlayStation Store", "url": "https://store.playstation.com" }
            ]
        }"#;
        let parsed: ActivityPayload = serde_json::from_str(json_camel).expect("camelCase payload parses");
        assert_eq!(parsed.client_id, "1445160676522856458");
        assert_eq!(parsed.name.as_deref(), Some("Grand Theft Auto VI"));
        assert_eq!(parsed.platform.as_deref(), Some("ps5"));
        assert_eq!(parsed.details.as_deref(), Some("Story Mode — Leonida"));
        assert_eq!(parsed.state.as_deref(), Some("Vice City"));
        assert_eq!(parsed.large_image_key.as_deref(), Some("https://example.com/gta6.png"));
        assert_eq!(parsed.party_current, Some(1));
        assert_eq!(parsed.party_max, Some(4));
        assert_eq!(parsed.buttons.as_ref().map(|b| b.len()), Some(1));

        // Test completely empty JSON or snake_case payload without client_id
        let empty_json = r#"{}"#;
        let empty_parsed: ActivityPayload = serde_json::from_str(empty_json).expect("empty JSON deserializes without error");
        assert_eq!(empty_parsed.client_id, "");

        // Test data: URI rejection in sanitize_presence_asset
        let data_uri = Some("data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAA".to_string());
        assert_eq!(sanitize_presence_asset(&data_uri), None);

        let valid_https = Some("https://example.com/badge.png".to_string());
        assert_eq!(sanitize_presence_asset(&valid_https), Some("https://example.com/badge.png".to_string()));
    }

    #[test]
    fn presence_assets_and_buttons_reject_active_or_insecure_schemes() {
        assert_eq!(sanitize_presence_asset(&Some("javascript:alert(1)".to_string())), None);
        assert_eq!(sanitize_presence_asset(&Some("file:///etc/passwd".to_string())), None);
        assert_eq!(sanitize_presence_asset(&Some("http://example.com/a.png".to_string())), None);
        assert_eq!(sanitize_presence_asset(&Some("blob:https://x/y".to_string())), None);
        assert_eq!(sanitize_presence_asset(&Some("https://example.com/a b.png".to_string())), None);
        assert_eq!(sanitize_presence_asset(&Some("mp:external/abc123".to_string())), None);
        assert_eq!(
            sanitize_presence_asset(&Some("discord_asset-key_1".to_string())),
            Some("discord_asset-key_1".to_string())
        );

        assert_eq!(sanitize_button_url("http://example.com"), None);
        assert_eq!(sanitize_button_url("javascript:alert(1)"), None);
        assert_eq!(sanitize_button_url("https://example.com/a b"), None);
        assert_eq!(
            sanitize_button_url("https://example.com/join"),
            Some("https://example.com/join".to_string())
        );
    }
}
