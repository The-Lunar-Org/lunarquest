//! Loopback bridge for real video-quest completions.
//!
//! The bundled browser extension runs inside Discord, so it needs a local channel to tell the
//! desktop app that a video quest actually finished. This module binds a tiny HTTP listener to
//! `127.0.0.1` only, guarded by a per-install secret, and re-emits each completion as a local
//! Tauri event. Nothing ever leaves the machine: the listener is loopback-only and the request
//! payload is a games/quest title, never credentials or tokens.

use serde::{Deserialize, Serialize};
use std::io::{Read, Write};
use std::net::{TcpListener, TcpStream};
use std::path::PathBuf;
use std::time::Duration;
use tauri::{AppHandle, Emitter, Manager};

/// Preferred port; if it is taken we walk upward so a second instance or an unrelated process
/// never blocks the bridge.
pub const DEFAULT_PORT: u16 = 47823;
const PORT_ATTEMPTS: u16 = 16;
const MAX_REQUEST_BYTES: usize = 64 * 1024;
const IO_TIMEOUT: Duration = Duration::from_secs(2);

/// Payload reported by the extension for a single completed video quest.
#[derive(Debug, Clone, Default, Serialize, Deserialize)]
pub struct VideoCompletion {
    #[serde(default)]
    pub title: String,
    #[serde(default, rename = "appId")]
    pub app_id: String,
    #[serde(default)]
    pub key: String,
}

#[derive(Debug, Clone)]
pub struct VideoBridge {
    pub port: u16,
    pub secret: String,
}

impl VideoBridge {
    /// The fully-qualified URL the exported extension should POST to. The secret travels in the
    /// query string so the background worker can use it without custom header logic.
    pub fn completion_url(&self) -> String {
        format!(
            "http://127.0.0.1:{}/complete?t={}",
            self.port, self.secret
        )
    }
}

/// Bind the loopback listener and start the accept thread. Returns the resolved bridge (with the
/// actual port) so callers can inject it into the exported extension.
pub fn start(app: AppHandle) -> Result<VideoBridge, String> {
    let secret = load_or_create_secret(&app);
    let mut last_error = String::from("no loopback port available");

    for port in candidate_ports(&app) {
        match TcpListener::bind(("127.0.0.1", port)) {
            Ok(listener) => {
                persist_port(&app, port);
                let bridge = VideoBridge { port, secret };
                let thread_bridge = bridge.clone();
                std::thread::spawn(move || accept_loop(listener, app, thread_bridge));
                return Ok(bridge);
            }
            Err(error) => last_error = format!("port {} unavailable: {}", port, error),
        }
    }

    Err(last_error)
}

/// The app-data directory, created on demand. `None` when it cannot be resolved.
fn bridge_dir(app: &AppHandle) -> Option<PathBuf> {
    let dir = app.path().app_data_dir().ok()?;
    let _ = std::fs::create_dir_all(&dir);
    Some(dir)
}

/// Reuse a persisted secret so an already-exported extension keeps working across restarts.
fn load_or_create_secret(app: &AppHandle) -> String {
    if let Some(dir) = bridge_dir(app) {
        let path = dir.join("video_bridge_secret");
        if let Ok(existing) = std::fs::read_to_string(&path) {
            let trimmed = existing.trim();
            if trimmed.len() >= 16 {
                return trimmed.to_string();
            }
        }
        let secret = uuid::Uuid::new_v4().to_string();
        let _ = std::fs::write(&path, &secret);
        secret
    } else {
        uuid::Uuid::new_v4().to_string()
    }
}

/// Try the last successful port first, then walk the block from `DEFAULT_PORT`.
fn candidate_ports(app: &AppHandle) -> Vec<u16> {
    let mut ports = Vec::new();
    if let Some(dir) = bridge_dir(app) {
        if let Ok(text) = std::fs::read_to_string(dir.join("video_bridge_port")) {
            if let Ok(port) = text.trim().parse::<u16>() {
                if port > 1024 {
                    ports.push(port);
                }
            }
        }
    }
    for offset in 0..PORT_ATTEMPTS {
        let port = DEFAULT_PORT.saturating_add(offset);
        if !ports.contains(&port) {
            ports.push(port);
        }
    }
    ports
}

fn persist_port(app: &AppHandle, port: u16) {
    if let Some(dir) = bridge_dir(app) {
        let _ = std::fs::write(dir.join("video_bridge_port"), port.to_string());
    }
}

fn accept_loop(listener: TcpListener, app: AppHandle, bridge: VideoBridge) {
    for stream in listener.incoming() {
        let Ok(stream) = stream else { continue };
        let app = app.clone();
        let bridge = bridge.clone();
        // One short-lived thread per request keeps a slow client from stalling the accept loop.
        std::thread::spawn(move || handle_connection(stream, &app, &bridge));
    }
}

fn handle_connection(mut stream: TcpStream, app: &AppHandle, bridge: &VideoBridge) {
    let _ = stream.set_read_timeout(Some(IO_TIMEOUT));
    let _ = stream.set_write_timeout(Some(IO_TIMEOUT));

    let Some(request) = read_request(&mut stream) else {
        let _ = respond(&mut stream, 400, "Bad Request", "{\"ok\":false}");
        return;
    };

    let (head, body) = request;
    let mut lines = head.split("\r\n");
    let request_line = lines.next().unwrap_or("");
    let mut parts = request_line.split_whitespace();
    let method = parts.next().unwrap_or("");
    let path = parts.next().unwrap_or("");

    // CORS preflight — the extension talks to us from a chrome-extension:// origin.
    if method.eq_ignore_ascii_case("OPTIONS") {
        let _ = respond(&mut stream, 204, "No Content", "");
        return;
    }

    // Tokenless discovery for Chrome Web Store builds: the exported build already receives a
    // token at export time, but a store build cannot. Only extension origins may read the token,
    // so a normal web page (Origin: https://…) can never harvest it.
    if method.eq_ignore_ascii_case("GET") && path.starts_with("/handshake") {
        let origin = head
            .split("\r\n")
            .skip(1)
            .find_map(|line| {
                let (name, value) = line.split_once(':')?;
                name.eq_ignore_ascii_case("origin").then(|| value.trim())
            })
            .unwrap_or("");
        if !origin.starts_with("chrome-extension://") {
            let _ = respond(&mut stream, 403, "Forbidden", "{\"ok\":false}");
            return;
        }
        let payload = format!(
            "{{\"version\":\"{}\",\"token\":\"{}\"}}",
            env!("CARGO_PKG_VERSION"),
            bridge.secret
        );
        let _ = respond(&mut stream, 200, "OK", &payload);
        return;
    }

    // Accept the token from the query string (`?t=…`) or an `X-LQ-Token` header.
    let query_token = path
        .split_once("t=")
        .map(|(_, tail)| tail.split('&').next().unwrap_or(""))
        .unwrap_or("");
    let header_token = head
        .split("\r\n")
        .skip(1)
        .find_map(|line| {
            let (name, value) = line.split_once(':')?;
            name.eq_ignore_ascii_case("x-lq-token").then(|| value.trim())
        })
        .unwrap_or("");
    let token = if !query_token.is_empty() { query_token } else { header_token };

    if token != bridge.secret {
        let _ = respond(&mut stream, 401, "Unauthorized", "{\"ok\":false}");
        return;
    }

    // Version probe used by the extension's updater. Also refreshes the exported extension folder
    // when its on-disk version is stale, so a following `chrome.runtime.reload()` picks up the
    // current build (unpacked extensions cannot update themselves silently).
    if method.eq_ignore_ascii_case("GET") && path.starts_with("/version") {
        refresh_exported_extension(app, bridge);
        let payload = format!("{{\"version\":\"{}\"}}", env!("CARGO_PKG_VERSION"));
        let _ = respond(&mut stream, 200, "OK", &payload);
        return;
    }

    if !method.eq_ignore_ascii_case("POST") {
        let _ = respond(&mut stream, 405, "Method Not Allowed", "{\"ok\":false}");
        return;
    }

    let completion: VideoCompletion = serde_json::from_str(body.trim()).unwrap_or_default();
    // Ignore empty payloads so a stray probe cannot mark a blank quest complete.
    if completion.title.trim().is_empty() && completion.app_id.trim().is_empty() {
        let _ = respond(&mut stream, 204, "No Content", "");
        return;
    }

    let _ = app.emit("lunarquest://video-completed", completion);
    let _ = respond(&mut stream, 200, "OK", "{\"ok\":true}");
}

/// If the user has already exported the extension to Downloads and its manifest is older than
/// this build, rewrite it in place. This is what lets the extension's updater work: it asks for
/// the version, the folder is refreshed, and a reload then runs the current code.
fn refresh_exported_extension(app: &AppHandle, bridge: &VideoBridge) {
    let Ok(download_dir) = app.path().download_dir() else { return };
    let target = download_dir.join("LunarQuest-Extension");
    if !target.exists() {
        return;
    }
    let on_disk_version = std::fs::read_to_string(target.join("manifest.json"))
        .ok()
        .and_then(|text| serde_json::from_str::<serde_json::Value>(&text).ok())
        .and_then(|value| {
            value
                .get("version")
                .and_then(|version| version.as_str())
                .map(str::to_string)
        });
    if on_disk_version.as_deref() == Some(env!("CARGO_PKG_VERSION")) {
        return;
    }
    let _ = crate::extension::export_extension(&download_dir, Some(&bridge.completion_url()));
}

/// Read a single HTTP request (headers + body) with a hard size cap. Returns `(head, body)`.
fn read_request(stream: &mut TcpStream) -> Option<(String, String)> {
    let mut buffer = Vec::new();
    let mut chunk = [0u8; 4096];
    let mut header_end: Option<usize> = None;
    let mut content_length = 0usize;

    loop {
        let read = stream.read(&mut chunk).ok()?;
        if read == 0 {
            break;
        }
        buffer.extend_from_slice(&chunk[..read]);
        if buffer.len() > MAX_REQUEST_BYTES {
            return None;
        }

        if header_end.is_none() {
            if let Some(index) = find_subsequence(&buffer, b"\r\n\r\n") {
                let end = index + 4;
                header_end = Some(end);
                let head = String::from_utf8_lossy(&buffer[..end]).to_string();
                content_length = head
                    .split("\r\n")
                    .find_map(|line| {
                        let (name, value) = line.split_once(':')?;
                        name.eq_ignore_ascii_case("content-length")
                            .then(|| value.trim().parse::<usize>().ok())
                            .flatten()
                    })
                    .unwrap_or(0);
            }
        }

        if let Some(end) = header_end {
            if buffer.len() >= end + content_length {
                break;
            }
        }
    }

    let end = header_end?;
    let head = String::from_utf8_lossy(&buffer[..end]).to_string();
    let body = String::from_utf8_lossy(&buffer[end..]).to_string();
    Some((head, body))
}

fn find_subsequence(haystack: &[u8], needle: &[u8]) -> Option<usize> {
    haystack
        .windows(needle.len())
        .position(|window| window == needle)
}

fn respond(stream: &mut TcpStream, status: u16, reason: &str, body: &str) -> std::io::Result<()> {
    let mut response = format!("HTTP/1.1 {} {}\r\n", status, reason);
    response.push_str("Access-Control-Allow-Origin: *\r\n");
    response.push_str("Access-Control-Allow-Methods: POST, OPTIONS\r\n");
    response.push_str("Access-Control-Allow-Headers: Content-Type, X-LQ-Token\r\n");
    // Chrome's Private Network Access preflight expects this acknowledgement.
    response.push_str("Access-Control-Allow-Private-Network: true\r\n");
    response.push_str("Content-Type: application/json\r\n");
    response.push_str(&format!("Content-Length: {}\r\n", body.len()));
    response.push_str("Connection: close\r\n\r\n");
    response.push_str(body);
    stream.write_all(response.as_bytes())?;
    stream.flush()
}
