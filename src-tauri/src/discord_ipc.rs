use serde::{Deserialize, Serialize};
use serde_json::Value;
#[cfg(unix)]
use std::env;
#[cfg(windows)]
use std::io::{Read, Write};
use std::path::PathBuf;
use std::sync::atomic::{AtomicBool, Ordering};
use std::sync::Arc;
#[cfg(unix)]
use tokio::io::{AsyncReadExt, AsyncWriteExt};
#[cfg(unix)]
use tokio::net::UnixStream;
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
#[cfg(unix)]
const IPC_IO_TIMEOUT: std::time::Duration = std::time::Duration::from_secs(3);
/// Minimum interval between full socket-scan probes (prevents scan-based CPU/FD exhaustion).
#[cfg(unix)]
const SOCKET_SCAN_COOLDOWN: std::time::Duration = std::time::Duration::from_millis(1000);
/// Maximum length of a Rich Presence text field.
const MAX_RICH_PRESENCE_TEXT: usize = 128;

/// Validate a Discord application id (snowflake: 17–20 ASCII digits).
pub fn sanitize_client_id(value: &str) -> Result<String, String> {
    let trimmed = value.trim();
    if trimmed.len() < 17
        || trimmed.len() > 20
        || !trimmed.chars().all(|c| c.is_ascii_digit())
    {
        return Err("Security Policy Violation: client_id must be a 17–20 digit snowflake.".to_string());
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

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct ActivityPayload {
    pub client_id: String,
    pub details: Option<String>,
    pub state: Option<String>,
    pub large_image_key: Option<String>,
    pub large_image_text: Option<String>,
    pub start_timestamp: Option<i64>,
    /// PID of the actual runner process to report to Discord.
    /// Discord validates this PID exists in the OS process table.
    /// When None the IPC falls back to our own process PID (direct IPC mode).
    pub runner_pid: Option<u32>,
    /// Optional explicit `discord-ipc-N` slot (0–9). When set, that transport is used instead of
    /// auto-discovery, so stock Discord and a wrapper client can be targeted independently.
    #[serde(default)]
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

pub struct DiscordIpcSession {
    #[cfg(unix)]
    stream: Option<UnixStream>,
    #[cfg(windows)]
    stream: Option<std::fs::File>,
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
                if let Ok(path) = Self::find_socket_slot(index) {
                    return Ok(path);
                }
            }
            Err("No active Discord named pipe found. Please verify Discord desktop or an arRPC client is running."
                .to_string())
        }
    }

    /// Open a specific `discord-ipc-<slot>` socket/pipe so the user can choose between stock
    /// Discord and a wrapper client when both expose a transport at the same time.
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
            std::fs::OpenOptions::new()
                .read(true)
                .write(true)
                .open(&path)
                .map(|_| PathBuf::from(&path))
                .map_err(|_| {
                    format!(
                        "discord-ipc-{} is not available. Choose another slot or start the client.",
                        slot
                    )
                })
        }
    }

    pub async fn connect_and_set_activity(&mut self, payload: ActivityPayload) -> Result<(), String> {
        let client_id = sanitize_client_id(&payload.client_id)?;
        let details = sanitize_presence_text(&payload.details);
        let state = sanitize_presence_text(&payload.state);
        let large_image_key = sanitize_presence_text(&payload.large_image_key);
        let large_image_text = sanitize_presence_text(&payload.large_image_text);

        // The activity object is identical across every transport, so build it exactly once.
        let mut activity_map = serde_json::Map::new();
        if let Some(details) = details {
            activity_map.insert("details".to_string(), Value::String(details));
        }
        if let Some(state) = state {
            activity_map.insert("state".to_string(), Value::String(state));
        }
        if let Some(ts) = payload.start_timestamp {
            activity_map.insert("timestamps".to_string(), serde_json::json!({ "start": ts }));
        }
        if large_image_key.is_some() || large_image_text.is_some() {
            let mut assets = serde_json::Map::new();
            if let Some(key) = large_image_key {
                assets.insert("large_image".to_string(), Value::String(key));
            }
            if let Some(txt) = large_image_text {
                assets.insert("large_text".to_string(), Value::String(txt));
            }
            activity_map.insert("assets".to_string(), Value::Object(assets));
        }
        let activity = Value::Object(activity_map);

        // Use the runner process PID when available — Discord validates the PID against running
        // processes to confirm the game is actually running. Fall back to our own PID for IPC-only.
        let pid = payload.runner_pid.unwrap_or_else(std::process::id);

        let socket_path = match payload.socket_slot {
            Some(slot) => Self::find_socket_slot(slot)?,
            None => Self::find_socket_path()?,
        };
        let handshake = serde_json::json!({ "v": 1, "client_id": &client_id }).to_string();
        let frame = build_activity_frame(pid, &activity);

        #[cfg(unix)]
        {
            let mut stream = tokio::time::timeout(IPC_IO_TIMEOUT, UnixStream::connect(&socket_path))
                .await
                .map_err(|_| format!("Timed out connecting to Discord IPC socket at {:?}", socket_path))?
                .map_err(|e| {
                    format!(
                        "Failed to connect to Discord IPC socket at {:?}: {}",
                        socket_path, e
                    )
                })?;

            // Step 1: Opcode 0 handshake, then read Discord's readiness response.
            Self::write_packet(&mut stream, OPCODE_HANDSHAKE, &handshake).await?;
            let _response = Self::read_packet(&mut stream).await?;

            // Step 2: Opcode 1 SET_ACTIVITY.
            Self::write_packet(&mut stream, OPCODE_FRAME, &frame).await?;
            self.stream = Some(stream);
        }

        #[cfg(windows)]
        {
            let mut pipe = std::fs::OpenOptions::new()
                .read(true)
                .write(true)
                .open(&socket_path)
                .map_err(|e| {
                    format!(
                        "Failed to open Discord named pipe at {:?}: {}",
                        socket_path, e
                    )
                })?;

            // Step 1: Opcode 0 handshake, then read Discord's readiness response.
            Self::write_packet_sync(&mut pipe, OPCODE_HANDSHAKE, &handshake)?;
            let _response = Self::read_packet_sync(&mut pipe)?;

            // Step 2: Opcode 1 SET_ACTIVITY.
            Self::write_packet_sync(&mut pipe, OPCODE_FRAME, &frame)?;
            self.stream = Some(pipe);
        }

        self.active_client_id = Some(client_id);
        self.socket_path = Some(socket_path.to_string_lossy().to_string());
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
                Self::write_packet_sync(pipe, OPCODE_FRAME, &frame)?;
            }
        }

        Ok(())
    }

    pub async fn disconnect(&mut self) -> Result<(), String> {
        #[cfg(unix)]
        {
            if let Some(mut stream) = self.stream.take() {
                let close_payload = serde_json::json!({
                    "v": 1
                });
                let _ = Self::write_packet(&mut stream, OPCODE_CLOSE, &close_payload.to_string()).await;
                let _ = stream.shutdown().await;
            }
        }

        #[cfg(windows)]
        {
            if let Some(mut pipe) = self.stream.take() {
                let close_payload = serde_json::json!({
                    "v": 1
                });
                let _ = Self::write_packet_sync(&mut pipe, OPCODE_CLOSE, &close_payload.to_string());
                let _ = pipe.flush();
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

    #[cfg(unix)]
    async fn write_packet(stream: &mut UnixStream, opcode: u32, payload: &str) -> Result<(), String> {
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

    #[cfg(unix)]
    async fn read_packet(stream: &mut UnixStream) -> Result<(u32, String), String> {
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

    /// Write a framed packet to a Windows named pipe. Named pipes are synchronous, so the same
    /// Discord framing is written with blocking IO.
    #[cfg(windows)]
    fn write_packet_sync(pipe: &mut std::fs::File, opcode: u32, payload: &str) -> Result<(), String> {
        if payload.len() as u32 > MAX_IPC_PACKET_LEN {
            return Err(format!(
                "IPC payload exceeds {} byte security limit.",
                MAX_IPC_PACKET_LEN
            ));
        }
        pipe.write_all(&encode_ipc_packet(opcode, payload))
            .map_err(|e| format!("IPC write packet error: {}", e))?;
        pipe.flush()
            .map_err(|e| format!("IPC flush error: {}", e))?;
        Ok(())
    }

    #[cfg(windows)]
    fn read_packet_sync(pipe: &mut std::fs::File) -> Result<(u32, String), String> {
        let mut header = [0u8; 8];
        pipe.read_exact(&mut header)
            .map_err(|e| format!("IPC read header error: {}", e))?;
        let opcode = u32::from_le_bytes([header[0], header[1], header[2], header[3]]);
        let len = u32::from_le_bytes([header[4], header[5], header[6], header[7]]);

        // DoS Guard: Cap maximum packet size to 64KB to prevent OOM panics.
        if len > MAX_IPC_PACKET_LEN {
            return Err(format!(
                "IPC packet length exceeds {} byte security limit: {} bytes",
                MAX_IPC_PACKET_LEN, len
            ));
        }

        let mut buffer = vec![0u8; len as usize];
        pipe.read_exact(&mut buffer)
            .map_err(|e| format!("IPC read body error: {}", e))?;
        let text = String::from_utf8(buffer)
            .map_err(|e| format!("IPC payload UTF-8 decode error: {}", e))?;
        Ok((opcode, text))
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
/// packaging change that moves the pipe index never breaks presence.
#[cfg(windows)]
pub fn ipc_socket_slots() -> Vec<u32> {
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
        };
        let encoded = serde_json::to_string(&payload).expect("serialization works");
        assert!(encoded.contains("Chapter 1"));
        assert!(encoded.contains("4242"));
    }
}
