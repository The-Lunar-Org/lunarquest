use serde::{Deserialize, Serialize};
use std::path::{Path, PathBuf};

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct DetectableExecutable {
    #[serde(default)]
    pub name: String,
    #[serde(default)]
    pub os: String,
    #[serde(default)]
    pub is_launcher: bool,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct DetectableGame {
    pub id: String,
    #[serde(default)]
    pub name: String,
    #[serde(default)]
    pub aliases: Vec<String>,
    #[serde(default)]
    pub executables: Vec<DetectableExecutable>,
    #[serde(default)]
    pub icon_hash: Option<String>,
    #[serde(default)]
    pub cover_image_hash: Option<String>,
    #[serde(default)]
    pub themes: Option<Vec<String>>,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct GameConflict {
    pub game_id: Option<String>,
    pub game_name: String,
    pub executable: String,
    /// Best-effort foreground flag. Currently reported as `false` on all platforms because
    /// reliable "foreground window" detection varies so heavily across OSes; the warning copy
    /// must remain honest about this and phrase the risk around a *running* game.
    pub is_foreground: bool,
}

const DISCORD_DETECTABLE_URL: &str = "https://discord.com/api/applications/detectable";
const DETECTABLE_MIRROR_URL: &str =
    "https://markterence.github.io/discord-quest-completer/detectable.json";

pub fn cache_file_path(app_data_dir: &Path) -> PathBuf {
    app_data_dir.join("detectable_games_cache.json")
}

fn parse_detectable_json(text: &str) -> Result<Vec<DetectableGame>, String> {
    let raw: Vec<serde_json::Value> = serde_json::from_str(text)
        .map_err(|e| format!("Failed to parse detectable games JSON: {}", e))?;

    let mut games = Vec::with_capacity(raw.len());
    for item in raw {
        let Some(obj) = item.as_object() else {
            continue;
        };

        let id = obj
            .get("id")
            .map(|v| match v {
                serde_json::Value::String(s) => s.clone(),
                serde_json::Value::Number(n) => n.to_string(),
                _ => String::new(),
            })
            .unwrap_or_default();

        if id.is_empty() {
            continue;
        }

        let name = obj
            .get("name")
            .and_then(|v| v.as_str())
            .unwrap_or("Unknown Game")
            .to_string();

        let aliases = obj
            .get("aliases")
            .and_then(|v| v.as_array())
            .map(|arr| {
                arr.iter()
                    .filter_map(|a| a.as_str().map(|s| s.to_string()))
                    .collect::<Vec<String>>()
            })
            .unwrap_or_default();

        let executables = obj
            .get("executables")
            .and_then(|v| v.as_array())
            .map(|arr| {
                arr.iter()
                    .filter_map(|ex| ex.as_object())
                    .filter_map(|ex| {
                        let name = ex
                            .get("name")
                            .and_then(|v| v.as_str())
                            .unwrap_or("")
                            .to_string();

                        // Defense in depth: never allow a registry entry to smuggle path
                        // traversal into the sandbox materialization step.
                        if name.is_empty()
                            || name.contains("..")
                            || name.starts_with('/')
                            || name.starts_with('\\')
                        {
                            return None;
                        }

                        Some(DetectableExecutable {
                            name,
                            os: ex
                                .get("os")
                                .and_then(|v| v.as_str())
                                .unwrap_or("win32")
                                .to_string(),
                            is_launcher: ex
                                .get("is_launcher")
                                .and_then(|v| v.as_bool())
                                .unwrap_or(false),
                        })
                    })
                    .collect::<Vec<DetectableExecutable>>()
            })
            .unwrap_or_default();

        games.push(DetectableGame {
            id,
            name,
            aliases,
            executables,
            icon_hash: obj
                .get("icon_hash")
                .and_then(|v| v.as_str())
                .map(|s| s.to_string()),
            cover_image_hash: obj
                .get("cover_image_hash")
                .and_then(|v| v.as_str())
                .map(|s| s.to_string()),
            themes: obj.get("themes").and_then(|v| v.as_array()).map(|arr| {
                arr.iter()
                    .filter_map(|t| t.as_str().map(|s| s.to_string()))
                    .collect::<Vec<String>>()
            }),
        });
    }

    Ok(games)
}

pub fn read_cached_games(app_data_dir: &Path) -> Option<Vec<DetectableGame>> {
    let cache_file = cache_file_path(app_data_dir);
    let text = std::fs::read_to_string(&cache_file).ok()?;
    if text.trim().len() < 2 {
        return None;
    }
    parse_detectable_json(&text).ok()
}

pub async fn fetch_detectable_games(
    app_data_dir: &Path,
    force: bool,
) -> Result<Vec<DetectableGame>, String> {
    if let Some(cached) = read_cached_games(app_data_dir) {
        if !force && !cached.is_empty() {
            return Ok(cached);
        }
    }

    let client = reqwest::Client::builder()
        .user_agent(
            "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 \
             (KHTML, like Gecko) Chrome/131.0.0.0 Safari/537.36",
        )
        .timeout(std::time::Duration::from_secs(25))
        .build()
        .map_err(|e| format!("Failed to create HTTP client: {}", e))?;

    // Primary source is Discord's official detectable registry. The GitHub Pages mirror is a
    // reliable secondary source when Discord blocks or rate-limits the request.
    for url in [DISCORD_DETECTABLE_URL, DETECTABLE_MIRROR_URL] {
        if let Ok(res) = client.get(url).send().await {
            if res.status().is_success() {
                if let Ok(text) = res.text().await {
                    if let Ok(games) = parse_detectable_json(&text) {
                        if !games.is_empty() {
                            if std::fs::create_dir_all(app_data_dir).is_ok() {
                                let _ = std::fs::write(cache_file_path(app_data_dir), &text);
                            }
                            return Ok(games);
                        }
                    }
                }
            }
        }
    }

    // Offline fallback: the most recent valid snapshot, even when a refresh was requested.
    read_cached_games(app_data_dir)
        .filter(|games| !games.is_empty())
        .ok_or_else(|| {
            "Could not fetch Discord's detectable games registry and no offline cache is available."
                .to_string()
        })
}

/// A small, verifiable fallback set used only when no cached registry exists yet. This is
/// intentionally conservative — the live registry is the source of truth the moment it arrives.
fn fallback_conflict_executables() -> Vec<(&'static str, &'static str)> {
    vec![
        ("VALORANT", "VALORANT-Win64-Shipping.exe"),
        ("Fortnite", "FortniteClient-Win64-Shipping.exe"),
        ("Apex Legends", "r5apex.exe"),
        ("Overwatch 2", "Overwatch.exe"),
        ("League of Legends", "League of Legends.exe"),
        ("Counter-Strike 2", "win64/cs2.exe"),
    ]
}

fn normalize_process_token(name: &str) -> String {
    let lower = name.trim().to_lowercase();
    // Strip a leading `>` marker Discord uses for special launchers and any trailing extension.
    let cleaned = lower.trim_start_matches('>').trim().to_string();
    for ext in [".exe", ".app", ".bin", ".dmg"] {
        if let Some(stripped) = cleaned.strip_suffix(ext) {
            return stripped.to_string();
        }
    }
    cleaned
}

/// Scan the OS process table for *other* registered games that are currently running. These are
/// conflict candidates because Discord's game detection prioritizes a foreground/active game over
/// background Quest runner processes.
pub fn detect_active_game_conflicts(app_data_dir: &Path) -> Vec<GameConflict> {
    let games = read_cached_games(app_data_dir).unwrap_or_else(|| {
        fallback_conflict_executables()
            .into_iter()
            .map(|(name, executable)| DetectableGame {
                id: String::new(),
                name: name.to_string(),
                aliases: Vec::new(),
                executables: vec![DetectableExecutable {
                    name: executable.to_string(),
                    os: "win32".to_string(),
                    is_launcher: false,
                }],
                icon_hash: None,
                cover_image_hash: None,
                themes: None,
            })
            .collect()
    });

    // Exclude our own emulated runner processes so we never warn the user about themselves.
    let self_pids: std::collections::HashSet<u32> =
        crate::process_manager::get_active_games_list()
            .into_iter()
            .map(|record| record.runner_pid)
            .filter(|pid| *pid > 0)
            .collect();

    let system = sysinfo::System::new_all();
    let mut conflicts: Vec<GameConflict> = Vec::new();

    for (pid, process) in system.processes() {
        if self_pids.contains(&pid.as_u32()) {
            continue;
        }

        let proc_token = normalize_process_token(&process.name().to_string_lossy());

        for game in &games {
            let mut matched = false;
            for exe in &game.executables {
                let exe_token = normalize_process_token(&exe.name);
                if !exe_token.is_empty()
                    && (proc_token == exe_token
                        || proc_token == game.name.to_lowercase()
                        || exe_token.contains(&proc_token)
                        || proc_token.contains(&exe_token))
                {
                    conflicts.push(GameConflict {
                        game_id: if game.id.is_empty() {
                            None
                        } else {
                            Some(game.id.clone())
                        },
                        game_name: game.name.clone(),
                        executable: exe.name.clone(),
                        is_foreground: false,
                    });
                    matched = true;
                    break;
                }
            }

            // Deduplicate a game to a single row even when several of its executables match.
            if matched {
                break;
            }
        }
    }

    // Collapse duplicate (game_name, executable) pairs from repeated process scans.
    conflicts.sort_by(|a, b| {
        a.game_name
            .cmp(&b.game_name)
            .then_with(|| a.executable.cmp(&b.executable))
    });
    conflicts.dedup_by(|a, b| a.game_name == b.game_name && a.executable == b.executable);

    conflicts
}