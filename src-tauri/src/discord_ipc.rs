use serde::{Deserialize, Serialize};
#[cfg(unix)]
use serde_json::Value;
#[cfg(unix)]
use std::env;
use std::path::PathBuf;
use std::sync::atomic::{AtomicBool, Ordering};
use std::sync::Arc;
#[cfg(unix)]
use tokio::io::{AsyncReadExt, AsyncWriteExt};
#[cfg(unix)]
use tokio::net::UnixStream;
use tokio::sync::Mutex;
#[cfg(unix)]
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
        let packet = encode_ipc_packet(opcode, payload);
        stream
            .write_all(&packet)
            .await
            .map_err(|e| format!("IPC write packet error: {}", e))?;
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

        // DoS Guard: Cap maximum packet size to 1MB to prevent OOM panics
        const MAX_IPC_PACKET_LEN: u32 = 1024 * 1024;
        if len > MAX_IPC_PACKET_LEN {
            return Err(format!(
                "IPC packet length exceeds 1MB security limit: {} bytes",
                len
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
    }
}

/// Encodes an IPC packet into Discord's binary framing:
/// [opcode: u32 LE] [length: u32 LE] [payload bytes]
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
    if len > 1024 * 1024 {
        return Err(format!("IPC packet payload exceeds 1MB limit: {} bytes", len));
    }
    if bytes.len() < 8 + len {
        return Err(format!("Incomplete payload: expected {} bytes, got {}", len, bytes.len() - 8));
    }
    let payload_str = String::from_utf8(bytes[8..8 + len].to_vec())
        .map_err(|e| format!("Invalid UTF-8 payload: {}", e))?;
    Ok((opcode, payload_str))
}

pub static DISCORD_SESSION: once_cell::sync::Lazy<Arc<Mutex<DiscordIpcSession>>> =
    once_cell::sync::Lazy::new(|| Arc::new(Mutex::new(DiscordIpcSession::new())));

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
        };
        let encoded = serde_json::to_string(&payload).expect("serialization works");
        assert!(encoded.contains("Chapter 1"));
        assert!(encoded.contains("4242"));
    }
}
