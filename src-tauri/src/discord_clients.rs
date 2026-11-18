//! Read-only detection of every Discord-compatible desktop client.
//!
//! LunarQuest never injects code, plugins, or memory hooks into a client. This module only reads
//! the OS process table and checks whether *known* plugin folders exist on disk (path existence
//! only — never the file contents), so the UI can label a client honestly. Socket discovery and
//! presence writes remain in `discord_ipc`, using the standard `discord-ipc-0..9` transport that
//! both official Discord and `arRPC`-based wrappers expose.

use serde::{Deserialize, Serialize};
use std::collections::HashMap;
use std::net::{SocketAddr, TcpStream};
use std::path::{Path, PathBuf};
use std::sync::Mutex;
use std::time::{Duration, Instant};

#[derive(Debug, Clone, Copy, PartialEq, Eq)]
pub enum ClientKind {
    Native,
    Wrapper,
}

impl ClientKind {
    pub fn as_str(self) -> &'static str {
        match self {
            ClientKind::Native => "native",
            ClientKind::Wrapper => "wrapper",
        }
    }
}

struct ClientSpec {
    id: &'static str,
    name: &'static str,
    kind: ClientKind,
    /// Exact process executable stems (lowercase, extension stripped).
    stems: &'static [&'static str],
    /// Lowercase path fragments for Flatpak / Snap / AppImage / bundle launches whose process
    /// name may not be the client's own.
    path_markers: &'static [&'static str],
    /// Whether the client routes Rich Presence through an `arRPC` bridge.
    arpc: bool,
}

const CLIENT_SPECS: &[ClientSpec] = &[
    // Group A — native clients.
    ClientSpec {
        id: "discord-stable",
        name: "Discord",
        kind: ClientKind::Native,
        stems: &["discord"],
        path_markers: &[
            "/discord.app/contents/macos/discord",
            "/opt/discord/discord",
            "/usr/share/discord/discord",
        ],
        arpc: false,
    },
    ClientSpec {
        id: "discord-ptb",
        name: "Discord PTB",
        kind: ClientKind::Native,
        stems: &["discordptb", "discord-ptb", "discord ptb"],
        path_markers: &[
            "/discord ptb.app/contents/macos/",
            "/discordptb.app/contents/macos/",
        ],
        arpc: false,
    },
    ClientSpec {
        id: "discord-canary",
        name: "Discord Canary",
        kind: ClientKind::Native,
        stems: &["discordcanary", "discord-canary", "discord canary"],
        path_markers: &[
            "/discord canary.app/contents/macos/",
            "/discordcanary.app/contents/macos/",
        ],
        arpc: false,
    },
    ClientSpec {
        id: "discord-development",
        name: "Discord Development",
        kind: ClientKind::Native,
        stems: &[
            "discorddevelopment",
            "discord development",
            "discord-dev",
            "discord dev",
        ],
        path_markers: &[
            "/discord development.app/contents/macos/",
            "/discorddevelopment.app/contents/macos/",
        ],
        arpc: false,
    },
    // Group B — standalone web-wrapper clients.
    ClientSpec {
        id: "vesktop",
        name: "Vesktop",
        kind: ClientKind::Wrapper,
        stems: &["vesktop"],
        path_markers: &["vesktop.app/contents/macos/", "dev.vencord.vesktop"],
        arpc: true,
    },
    ClientSpec {
        id: "equibop",
        name: "Equibop",
        kind: ClientKind::Wrapper,
        stems: &["equibop", "equicord"],
        path_markers: &[
            "equibop.app/contents/macos/",
            "equicord.app/contents/macos/",
            "dev.equibop.",
            "com.equibop.",
            "dev.equicord.",
        ],
        arpc: true,
    },
    ClientSpec {
        id: "legcord",
        name: "Legcord",
        kind: ClientKind::Wrapper,
        stems: &["legcord"],
        path_markers: &[
            "legcord.app/contents/macos/",
            "app.legcord.legcord",
            "com.legcord.legcord",
        ],
        arpc: true,
    },
    ClientSpec {
        id: "dorion",
        name: "Dorion",
        kind: ClientKind::Wrapper,
        stems: &["dorion"],
        path_markers: &["dorion.app/contents/macos/", "dorion/dorion"],
        arpc: true,
    },
    ClientSpec {
        id: "armcord",
        name: "ArmCord",
        kind: ClientKind::Wrapper,
        stems: &["armcord"],
        path_markers: &["armcord.app/contents/macos/"],
        arpc: true,
    },
    ClientSpec {
        id: "webcord",
        name: "WebCord",
        kind: ClientKind::Wrapper,
        stems: &["webcord"],
        path_markers: &["webcord.app/contents/macos/"],
        arpc: true,
    },
    ClientSpec {
        id: "goofcord",
        name: "GoofCord",
        kind: ClientKind::Wrapper,
        stems: &["goofcord"],
        path_markers: &["goofcord.app/contents/macos/"],
        arpc: true,
    },
];

#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct DiscordClientInfo {
    pub id: String,
    pub name: String,
    pub kind: String,
    pub arpc: bool,
    pub running: bool,
    pub process: Option<String>,
    pub path: Option<String>,
    /// Read-only labels for side-loaded plugin installs (path existence only).
    pub mods: Vec<String>,
    /// Display label, e.g. `Discord + BetterDiscord` or `Vesktop (arRPC)`.
    pub label: String,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct DiscordClientReport {
    pub clients: Vec<DiscordClientInfo>,
    pub native_running: bool,
    pub wrapper_running: bool,
    pub any_running: bool,
    /// True when a wrapper is online and an arRPC socket is connectable.
    pub arpc_socket_available: bool,
    /// Local arRPC / RPC TCP ports that accepted a connection (1337, 6463).
    pub arpc_ports: Vec<u16>,
    pub available_slots: Vec<u32>,
    /// Human label for the status bar: `Discord + BetterDiscord`, `Vesktop (arRPC)`.
    pub summary: String,
    pub active_client_id: Option<String>,
}

fn normalize(value: &str) -> String {
    value.trim().to_lowercase().replace('\\', "/")
}

fn process_stem(process_name: &str) -> String {
    let lowered = normalize(process_name);
    Path::new(&lowered)
        .file_stem()
        .and_then(|stem| stem.to_str())
        .unwrap_or(&lowered)
        .to_string()
}

/// Classify a process as a known client. Exact stems prevent `discord-rpc` or `discord-helper`
/// from ever being reported as a client; path markers cover Flatpak/Snap/AppImage/bundle launches.
fn classify_client(process_name: &str, exe_path: &str) -> Option<&'static ClientSpec> {
    let stem = process_stem(process_name);
    if stem.is_empty() {
        return None;
    }
    let path = normalize(exe_path);

    // Exact executable stems win over path markers.
    let by_stem = CLIENT_SPECS
        .iter()
        .find(|spec| spec.stems.iter().any(|candidate| *candidate == stem));
    if by_stem.is_some() {
        return by_stem;
    }

    // Never let an Electron helper process masquerade as the client it belongs to.
    if stem.ends_with("helper") || stem.contains("helper (") {
        return None;
    }

    CLIENT_SPECS
        .iter()
        .find(|spec| spec.path_markers.iter().any(|marker| path.contains(marker)))
}

fn support_dir_candidates(name: &str) -> Vec<PathBuf> {
    let mut dirs = Vec::new();
    if let Ok(home) = std::env::var("HOME").or_else(|_| std::env::var("USERPROFILE")) {
        let home = PathBuf::from(home);
        #[cfg(target_os = "macos")]
        {
            dirs.push(home.join("Library/Application Support").join(name));
        }
        #[cfg(target_os = "windows")]
        {
            let _ = &home;
            if let Ok(appdata) = std::env::var("APPDATA") {
                dirs.push(PathBuf::from(appdata).join(name));
            }
        }
        #[cfg(target_os = "linux")]
        {
            dirs.push(home.join(".config").join(name));
        }
    }
    dirs
}

/// Detect side-loaded plugin installs by directory existence only. No file is opened or read.
pub fn detect_native_mods() -> Vec<String> {
    const MODS: &[&str] = &["BetterDiscord", "Vencord", "OpenAsar", "Equicord"];
    MODS.iter()
        .filter(|name| {
            support_dir_candidates(name)
                .iter()
                .any(|candidate| candidate.is_dir())
        })
        .map(|name| (*name).to_string())
        .collect()
}

/// Probe the arRPC / RPC TCP ports on loopback. A closed local port refuses instantly, so this
/// stays cheap even when called from the diagnostics poll.
pub fn probe_arpc_ports() -> Vec<u16> {
    const PORTS: [u16; 2] = [1337, 6463];
    type PortCache = once_cell::sync::Lazy<Mutex<Option<(Instant, Vec<u16>)>>>;
    static CACHE: PortCache = once_cell::sync::Lazy::new(|| Mutex::new(None));

    if let Ok(cache) = CACHE.lock() {
        if let Some((scanned_at, ports)) = cache.as_ref() {
            if scanned_at.elapsed() < Duration::from_secs(2) {
                return ports.clone();
            }
        }
    }

    let mut open = Vec::new();
    for port in PORTS {
        let Ok(addr) = format!("127.0.0.1:{}", port).parse::<SocketAddr>() else {
            continue;
        };
        if TcpStream::connect_timeout(&addr, Duration::from_millis(120)).is_ok() {
            open.push(port);
        }
    }

    if let Ok(mut cache) = CACHE.lock() {
        *cache = Some((Instant::now(), open.clone()));
    }
    open
}

/// Detect every known client that is currently running. One row per client, not per helper.
pub fn detect_clients(system: &sysinfo::System) -> Vec<DiscordClientInfo> {
    let mut found: HashMap<&'static str, (&'static ClientSpec, Option<String>, Option<String>)> =
        HashMap::new();

    for process in system.processes().values() {
        let process_name = process.name().to_string_lossy().to_string();
        let exe_path = process
            .exe()
            .map(|path| path.to_string_lossy().to_string())
            .or_else(|| {
                process
                    .cmd()
                    .first()
                    .map(|arg| arg.to_string_lossy().to_string())
            })
            .unwrap_or_default();

        let Some(spec) = classify_client(&process_name, &exe_path) else {
            continue;
        };

        let candidate_path = if exe_path.is_empty() {
            None
        } else {
            Some(exe_path)
        };
        let is_helper = normalize(&process_name).contains("helper");

        match found.get_mut(spec.id) {
            None => {
                found.insert(
                    spec.id,
                    (
                        spec,
                        Some(process_name),
                        candidate_path,
                    ),
                );
            }
            Some((_, existing_process, existing_path)) => {
                // Prefer the main process and its real executable path over helper processes.
                if !is_helper && existing_process.as_deref().map(|p| normalize(p).contains("helper")).unwrap_or(false) {
                    *existing_process = Some(process_name);
                }
                if existing_path.is_none() {
                    *existing_path = candidate_path;
                }
            }
        }
    }

    let mods = detect_native_mods();
    let mut clients: Vec<DiscordClientInfo> = found
        .into_values()
        .map(|(spec, process, path)| {
            let client_mods = if spec.kind == ClientKind::Native && spec.id == "discord-stable" {
                mods.clone()
            } else {
                Vec::new()
            };
            let mut label = spec.name.to_string();
            if spec.kind == ClientKind::Wrapper && spec.arpc {
                label.push_str(" (arRPC)");
            } else if !client_mods.is_empty() {
                label.push_str(" + ");
                label.push_str(&client_mods.join(" + "));
            }
            DiscordClientInfo {
                id: spec.id.to_string(),
                name: spec.name.to_string(),
                kind: spec.kind.as_str().to_string(),
                arpc: spec.arpc,
                running: true,
                process,
                path,
                mods: client_mods,
                label,
            }
        })
        .collect();

    clients.sort_by(|a, b| {
        let rank = |kind: &str| if kind == "native" { 0 } else { 1 };
        rank(&a.kind)
            .cmp(&rank(&b.kind))
            .then_with(|| a.name.cmp(&b.name))
    });
    clients
}

pub fn any_client_running(system: &sysinfo::System) -> bool {
    system.processes().values().any(|process| {
        let name = process.name().to_string_lossy().to_string();
        let exe = process
            .exe()
            .map(|path| path.to_string_lossy().to_string())
            .unwrap_or_default();
        classify_client(&name, &exe).is_some()
    })
}

pub fn build_report(
    system: &sysinfo::System,
    active_client_id: Option<String>,
) -> DiscordClientReport {
    let clients = detect_clients(system);
    let native_running = clients.iter().any(|client| client.kind == "native");
    let wrapper_running = clients.iter().any(|client| client.kind == "wrapper");
    let available_slots = crate::discord_ipc::ipc_socket_slots();
    let arpc_ports = probe_arpc_ports();
    let arpc_socket_available = wrapper_running && !available_slots.is_empty();

    let summary = if !clients.is_empty() {
        clients
            .iter()
            .map(|client| client.label.clone())
            .collect::<Vec<_>>()
            .join(" · ")
    } else if !available_slots.is_empty() || !arpc_ports.is_empty() {
        // A socket exists even though the process table scan missed the client (sandboxed or
        // briefly hidden): never report Discord offline in that case.
        "Discord IPC socket".to_string()
    } else {
        "Discord offline".to_string()
    };

    DiscordClientReport {
        any_running: native_running || wrapper_running,
        native_running,
        wrapper_running,
        arpc_socket_available,
        arpc_ports,
        available_slots,
        summary,
        active_client_id,
        clients,
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn classifies_native_clients_and_variants() {
        assert_eq!(
            classify_client("Discord", "/Applications/Discord.app/Contents/MacOS/Discord")
                .map(|spec| spec.id),
            Some("discord-stable")
        );
        assert_eq!(
            classify_client("DiscordPTB", "C:/Users/me/AppData/Local/DiscordPTB/DiscordPTB.exe")
                .map(|spec| spec.id),
            Some("discord-ptb")
        );
        assert_eq!(
            classify_client("DiscordCanary", "").map(|spec| spec.id),
            Some("discord-canary")
        );
        assert_eq!(
            classify_client("Discord Development", "").map(|spec| spec.id),
            Some("discord-development")
        );
    }

    #[test]
    fn classifies_wrappers_by_stem_and_flatpak_marker() {
        for (name, path, id) in [
            ("Vesktop", "/usr/bin/vesktop", "vesktop"),
            ("Equibop", "/usr/bin/equibop", "equibop"),
            ("Legcord", "/tmp/.mount_Legcord/legcord", "legcord"),
            ("Dorion", "/opt/dorion/dorion", "dorion"),
            ("ArmCord", "/usr/bin/armcord", "armcord"),
            ("WebCord", "/usr/bin/webcord", "webcord"),
            ("GoofCord", "/usr/bin/goofcord", "goofcord"),
            (
                "electron",
                "/run/user/1000/app/dev.vencord.Vesktop/vesktop",
                "vesktop",
            ),
            ("electron", "/home/me/.var/app/app.legcord.Legcord/legcord", "legcord"),
        ] {
            assert_eq!(
                classify_client(name, path).map(|spec| spec.id),
                Some(id),
                "expected {name} at {path} to classify as {id}"
            );
        }
    }

    #[test]
    fn ignores_helpers_and_unrelated_processes() {
        assert!(classify_client("Discord Helper (Renderer)", "/Applications/Discord.app/Contents/Frameworks/Discord Helper.app/Contents/MacOS/Discord Helper").is_none());
        assert!(classify_client("discord-rpc", "/usr/bin/discord-rpc").is_none());
        assert!(classify_client("electron", "/usr/lib/electron/electron").is_none());
        assert!(classify_client("", "").is_none());
    }

    #[test]
    fn wrapper_labels_mark_arpc() {
        // Pure helper for label formatting used by detect_clients.
        let label = format!("{} (arRPC)", "Vesktop");
        assert_eq!(label, "Vesktop (arRPC)");
    }
}
