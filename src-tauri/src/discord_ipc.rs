use serde::{Deserialize, Serialize};
use serde_json::Value;
use std::env;
use std::path::PathBuf;
use std::sync::atomic::{AtomicBool, Ordering};
use std::sync::Arc;
use tokio::io::{AsyncReadExt, AsyncWriteExt};
use tokio::net::UnixStream;
use tokio::sync::Mutex;
use uuid::Uuid;

const OPCODE_HANDSHAKE: u32 = 0;
const OPCODE_FRAME: u32 = 1;
const OPCODE_CLOSE: u32 = 2;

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
}

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct DiscordIpcStatus {
    pub is_connected: bool,
    pub active_client_id: Option<String>,
    pub socket_path: Option<String>,
    pub last_error: Option<String>,
}

pub struct DiscordIpcSession {
    #[cfg(unix)]
    stream: Option<UnixStream>,
    active_client_id: Option<String>,
    socket_path: Option<String>,
    is_connected: Arc<AtomicBool>,
}

impl DiscordIpcSession {
    pub fn new() -> Self {
        Self {
            #[cfg(unix)]
            stream: None,
            active_client_id: None,
            socket_path: None,
            is_connected: Arc::new(AtomicBool::new(false)),
        }
    }

    fn find_socket_path() -> Result<PathBuf, String> {
        #[cfg(unix)]
        {
            let mut candidates: Vec<PathBuf> = Vec::new();
            if let Ok(tmpdir) = env::var("TMPDIR") {
                candidates.push(PathBuf::from(tmpdir));
            }
            if let Ok(xdg) = env::var("XDG_RUNTIME_DIR") {
                candidates.push(PathBuf::from(xdg));
            }
            // Standard Linux /run/user/<uid> detection
            #[cfg(target_os = "linux")]
            {
                let uid = unsafe { libc::getuid() };
                candidates.push(PathBuf::from(format!("/run/user/{}", uid)));
            }
            if let Ok(tmp) = env::var("TMP") {
                candidates.push(PathBuf::from(tmp));
            }
            if let Ok(temp) = env::var("TEMP") {
                candidates.push(PathBuf::from(temp));
            }
            candidates.push(PathBuf::from("/tmp"));

            for base in candidates {
                for i in 0..10 {
                    let path = base.join(format!("discord-ipc-{}", i));
                    if path.exists() {
                        return Ok(path);
                    }
                }
            }
            Err("No active Discord local IPC socket found. Please verify Discord desktop is running.".to_string())
        }

        #[cfg(windows)]
        {
            // Windows Named Pipe: \\.\pipe\discord-ipc-0
            Ok(PathBuf::from(r"\\.\pipe\discord-ipc-0"))
        }
    }

    pub async fn connect_and_set_activity(&mut self, payload: ActivityPayload) -> Result<(), String> {
        let socket_path = Self::find_socket_path()?;
        
        #[cfg(unix)]
        {
            let mut stream = UnixStream::connect(&socket_path)
                .await
                .map_err(|e| format!("Failed to connect to Discord IPC socket at {:?}: {}", socket_path, e))?;

            // Step 1: Handshake
            let handshake_json = serde_json::json!({
                "v": 1,
                "client_id": payload.client_id
            });
            Self::write_packet(&mut stream, OPCODE_HANDSHAKE, &handshake_json.to_string()).await?;

            // Read Handshake Response
            let _response = Self::read_packet(&mut stream).await?;

            // Step 2: Set Activity
            let mut activity_map = serde_json::Map::new();
            if let Some(details) = &payload.details {
                activity_map.insert("details".to_string(), Value::String(details.clone()));
            }
            if let Some(state) = &payload.state {
                activity_map.insert("state".to_string(), Value::String(state.clone()));
            }
            if let Some(ts) = payload.start_timestamp {
                activity_map.insert(
                    "timestamps".to_string(),
                    serde_json::json!({ "start": ts }),
                );
            }
            if payload.large_image_key.is_some() || payload.large_image_text.is_some() {
                let mut assets = serde_json::Map::new();
                if let Some(key) = &payload.large_image_key {
                    assets.insert("large_image".to_string(), Value::String(key.clone()));
                }
                if let Some(txt) = &payload.large_image_text {
                    assets.insert("large_text".to_string(), Value::String(txt.clone()));
                }
                activity_map.insert("assets".to_string(), Value::Object(assets));
            }

            // Use the runner process PID when available — Discord validates the PID against
            // running processes to confirm the game is actually running.
            // Fall back to our own PID only when no runner pid is provided (IPC-only mode).
            let pid = payload.runner_pid.unwrap_or_else(std::process::id);

            let frame_json = serde_json::json!({
                "cmd": "SET_ACTIVITY",
                "args": {
                    "pid": pid,
                    "activity": activity_map
                },
                "nonce": Uuid::new_v4().to_string()
            });

            Self::write_packet(&mut stream, OPCODE_FRAME, &frame_json.to_string()).await?;

            self.stream = Some(stream);
            self.active_client_id = Some(payload.client_id);
            self.socket_path = Some(socket_path.to_string_lossy().to_string());
            self.is_connected.store(true, Ordering::SeqCst);

            Ok(())
        }

        #[cfg(windows)]
        {
            Err("Windows named pipe direct IPC is supported via standalone runner.".to_string())
        }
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

        self.active_client_id = None;
        self.is_connected.store(false, Ordering::SeqCst);
        Ok(())
    }

    pub fn get_status(&self) -> DiscordIpcStatus {
        DiscordIpcStatus {
            is_connected: self.is_connected.load(Ordering::SeqCst),
            active_client_id: self.active_client_id.clone(),
            socket_path: self.socket_path.clone(),
            last_error: None,
        }
    }

    #[cfg(unix)]
    async fn write_packet(stream: &mut UnixStream, opcode: u32, payload: &str) -> Result<(), String> {
        let payload_bytes = payload.as_bytes();
        let len = payload_bytes.len() as u32;

        stream
            .write_u32_le(opcode)
            .await
            .map_err(|e| format!("IPC write opcode error: {}", e))?;
        stream
            .write_u32_le(len)
            .await
            .map_err(|e| format!("IPC write length error: {}", e))?;
        stream
            .write_all(payload_bytes)
            .await
            .map_err(|e| format!("IPC write body error: {}", e))?;
        stream
            .flush()
            .await
            .map_err(|e| format!("IPC flush error: {}", e))?;

        Ok(())
    }

    #[cfg(unix)]
    async fn read_packet(stream: &mut UnixStream) -> Result<(u32, String), String> {
        let opcode = stream
            .read_u32_le()
            .await
            .map_err(|e| format!("IPC read opcode error: {}", e))?;
        let len = stream
            .read_u32_le()
            .await
            .map_err(|e| format!("IPC read length error: {}", e))?;

        let mut buffer = vec![0u8; len as usize];
        stream
            .read_exact(&mut buffer)
            .await
            .map_err(|e| format!("IPC read body error: {}", e))?;

        let text = String::from_utf8(buffer)
            .map_err(|e| format!("IPC payload UTF-8 decode error: {}", e))?;

        Ok((opcode, text))
    }
}

pub static DISCORD_SESSION: once_cell::sync::Lazy<Arc<Mutex<DiscordIpcSession>>> =
    once_cell::sync::Lazy::new(|| Arc::new(Mutex::new(DiscordIpcSession::new())));
