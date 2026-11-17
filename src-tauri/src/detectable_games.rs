use serde::{Deserialize, Serialize};
use std::collections::{HashMap, HashSet};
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
/// Hard cap on any manifest body. Discord's registry is a few MB; 25 MB is a generous ceiling.
const MAX_MANIFEST_BYTES: usize = 25 * 1024 * 1024;
const MANIFEST_TIMEOUT_SECS: u64 = 15;

/// Fetch a manifest over HTTPS with a hard body-size cap so a hostile or broken endpoint cannot
/// exhaust memory. Only `https://` URLs are ever accepted here.
async fn fetch_manifest_text(client: &reqwest::Client, url: &str) -> Result<String, String> {
    if !url.starts_with("https://") {
        return Err("Refusing non-HTTPS manifest URL.".to_string());
    }

    let response = client
        .get(url)
        .send()
        .await
        .map_err(|e| format!("Manifest request failed: {}", e))?;

    if !response.status().is_success() {
        return Err(format!("Manifest request returned HTTP {}", response.status()));
    }

    if let Some(length) = response.content_length() {
        if length as usize > MAX_MANIFEST_BYTES {
            return Err("Manifest response exceeds the 25 MB security limit.".to_string());
        }
    }

    let mut response = response;
    let mut body: Vec<u8> = Vec::new();
    while let Some(chunk) = response
        .chunk()
        .await
        .map_err(|e| format!("Failed to read manifest body: {}", e))?
    {
        if body.len() + chunk.len() > MAX_MANIFEST_BYTES {
            return Err("Manifest response exceeds the 25 MB security limit.".to_string());
        }
        body.extend_from_slice(&chunk);
    }

    String::from_utf8(body).map_err(|e| format!("Manifest body was not valid UTF-8: {}", e))
}

pub fn cache_file_path(app_data_dir: &Path) -> PathBuf {
    app_data_dir.join("detectable_games_cache.json")
}

/// Write a cache file atomically (temp file + fsync + rename) so a power loss never leaves a
/// truncated JSON document that blocks startup.
pub fn write_cache_atomic(path: &Path, contents: &[u8]) -> std::io::Result<()> {
    use std::io::Write;

    if let Some(parent) = path.parent() {
        std::fs::create_dir_all(parent)?;
    }
    let tmp = path.with_extension(format!("tmp.{}", std::process::id()));
    {
        let mut file = std::fs::File::create(&tmp)?;
        file.write_all(contents)?;
        file.sync_all()?;
    }
    std::fs::rename(&tmp, path)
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
    // Never deserialize an oversized/hostile cache file.
    let metadata = std::fs::metadata(&cache_file).ok()?;
    if !metadata.is_file() || metadata.len() as usize > MAX_MANIFEST_BYTES {
        return None;
    }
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
        .timeout(std::time::Duration::from_secs(MANIFEST_TIMEOUT_SECS))
        .build()
        .map_err(|e| format!("Failed to create HTTP client: {}", e))?;

    // Primary source is Discord's official detectable registry. The GitHub Pages mirror is a
    // reliable secondary source when Discord blocks or rate-limits the request. Both are pinned
    // HTTPS constants; no caller-supplied URL is ever fetched here.
    for url in [DISCORD_DETECTABLE_URL, DETECTABLE_MIRROR_URL] {
        if let Ok(text) = fetch_manifest_text(&client, url).await {
            if let Ok(games) = parse_detectable_json(&text) {
                if !games.is_empty() {
                    if std::fs::create_dir_all(app_data_dir).is_ok() {
                        let _ = write_cache_atomic(&cache_file_path(app_data_dir), text.as_bytes());
                        crate::catalog_index::invalidate();
                    }
                    return Ok(games);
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

/// A small, verifiable fallback set used only when no cached registry exists yet. The host-OS
/// filter below drops these on macOS/Linux, so they cannot produce false positives there.
fn fallback_conflict_games() -> Vec<DetectableGame> {
    [
        ("VALORANT", "VALORANT-Win64-Shipping.exe"),
        ("Fortnite", "FortniteClient-Win64-Shipping.exe"),
        ("Apex Legends", "r5apex.exe"),
        ("Overwatch 2", "Overwatch.exe"),
        ("League of Legends", "League of Legends.exe"),
        ("Counter-Strike 2", "win64/cs2.exe"),
    ]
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
}

/// Discord's manifest `os` value for the host we are running on.
fn host_manifest_os() -> &'static str {
    if cfg!(target_os = "macos") {
        "darwin"
    } else if cfg!(target_os = "windows") {
        "win32"
    } else {
        "linux"
    }
}

fn normalize_path(value: &str) -> String {
    value
        .trim()
        .trim_start_matches(['>', '<'])
        .replace('\\', "/")
        .to_lowercase()
}

fn is_system_path(normalized: &str) -> bool {
    const PREFIXES: &[&str] = &[
        "/usr/",
        "/bin/",
        "/sbin/",
        "/lib/",
        "/libexec/",
        "/system/",
        "/library/apple/",
        "/library/privateframeworks/",
        "/private/var/",
        "/private/etc/",
        "/var/db/",
        "/dev/",
        "/cores/",
    ];
    PREFIXES.iter().any(|prefix| normalized.starts_with(prefix))
}

/// On macOS, only real game install locations are considered. This keeps system daemons,
/// `/Library/Apple`, XPC services, and browser/Electron helpers out of conflict detection.
fn is_mac_game_location(normalized: &str) -> bool {
    normalized.contains("/applications/")
        || normalized.contains("steamapps/common/")
        || normalized.contains("/epic games/")
}

/// Known non-game macOS paths that occasionally appear under `/Applications`.
fn is_mac_non_game_path(normalized: &str) -> bool {
    const MARKERS: &[&str] = &[
        "/google chrome.app/",
        "/chromium.app/",
        "/microsoft edge.app/",
        "/firefox.app/",
        "/safari.app/",
        "/code helper",
        "/electron",
        "/xpcservice/",
        "/cgsi",
        "/gpu process",
        "/renderer",
        "/library/apple/",
    ];
    MARKERS.iter().any(|marker| normalized.contains(marker))
}

const GENERIC_STEMS: &[&str] = &[
    "main", "game", "client", "launcher", "app", "run", "start", "update", "helper", "service",
    "daemon", "node", "electron", "python", "java", "index", "background", "worker", "setup",
];

/// Strictly decide whether a manifest executable corresponds to a running process.
///
/// Rules:
/// - `.app` entries require the process to live inside `<bundle>.app/Contents/MacOS/`.
/// - Multi-segment entries (e.g. `win64/game.exe`) require the process path to END WITH them.
/// - Bare single-segment filenames are never matched on macOS, and elsewhere only when they are
///   distinctive (not `main`, `eco`, `game`, etc.), so system daemons cannot trip the detector.
fn executable_matches_process(exe_name: &str, proc_norm: &str, host_is_macos: bool) -> bool {
    let exe_norm = normalize_path(exe_name);
    if exe_norm.is_empty() || proc_norm.is_empty() {
        return false;
    }

    // Windows executable names must never be matched against macOS processes, even when the
    // manifest entry includes a multi-segment path. This closes the last stripped-`.exe` loophole.
    if host_is_macos
        && (exe_norm.ends_with(".exe")
            || exe_norm.ends_with(".dll")
            || exe_norm.ends_with(".bat")
            || exe_norm.ends_with(".cmd"))
    {
        return false;
    }

    if exe_norm.ends_with(".app") {
        // Real installs live at `<name>.app/Contents/MacOS/<binary>`; use the app bundle's own
        // name (last segment) so nested manifest paths like `_retail_/world of warcraft.app`
        // still match the running bundle.
        let bundle = exe_norm.rsplit('/').next().unwrap_or(&exe_norm);
        let needle = format!("{}/contents/macos/", bundle);
        return proc_norm.contains(&needle);
    }

    let parts: Vec<&str> = exe_norm.split('/').filter(|part| !part.is_empty()).collect();
    if parts.len() >= 2 {
        let suffix = parts.join("/");
        return proc_norm == suffix || proc_norm.ends_with(&format!("/{}", suffix));
    }

    // Bare single-segment filename. Never match these against macOS system processes.
    if host_is_macos {
        return false;
    }

    let basename = parts.first().copied().unwrap_or("");
    let stem = basename
        .strip_suffix(".exe")
        .or_else(|| basename.strip_suffix(".bin"))
        .unwrap_or(basename);
    if stem.len() < 4 || GENERIC_STEMS.contains(&stem) {
        return false;
    }

    let distinctive =
        stem.chars().any(|c| c.is_ascii_digit() || c == '_' || c == '-');
    if !distinctive && stem.len() < 10 {
        return false;
    }

    proc_norm.ends_with(&format!("/{}", basename))
}

/// Scan the OS process table for *other* registered games that are currently running.
///
/// False positives were previously caused by loose substring matching against short daemon names
/// and by counting LunarQuest's own sandboxed runner processes. This now:
/// - excludes the app itself, every active runner PID, all descendants of those PIDs, and anything
///   living inside the simulated-games sandbox;
/// - only compares executables declared for the host OS;
/// - requires a full trailing path (or `.app/Contents/MacOS/` bundle) match;
/// - caps the result at two verified candidates.
pub fn detect_active_game_conflicts(
    app_data_dir: &Path,
    system: &sysinfo::System,
) -> Vec<GameConflict> {
    // Reuse the lazily built catalog index instead of re-parsing the multi-megabyte cache file on
    // every process scan.
    crate::catalog_index::with_games(app_data_dir, |indexed| {
        detect_active_game_conflicts_from(indexed, app_data_dir, system)
    })
}

fn detect_active_game_conflicts_from(
    indexed: &[DetectableGame],
    app_data_dir: &Path,
    system: &sysinfo::System,
) -> Vec<GameConflict> {
    let fallback;
    let games: &[DetectableGame] = if indexed.is_empty() {
        fallback = fallback_conflict_games();
        &fallback
    } else {
        indexed
    };
    let host_manifest = host_manifest_os();
    let host_is_macos = cfg!(target_os = "macos");

    let self_pid = std::process::id();
    let mut excluded_roots: HashSet<u32> = HashSet::new();
    excluded_roots.insert(self_pid);
    for record in crate::process_manager::get_active_games_list() {
        if record.runner_pid > 0 {
            excluded_roots.insert(record.runner_pid);
        }
    }

    let sandbox_root = normalize_path(
        &app_data_dir
            .join("simulated_games")
            .to_string_lossy(),
    );

    // Build a pid -> parent map once so we can exclude descendants of LunarQuest.
    let mut parent_map: HashMap<u32, u32> = HashMap::new();
    for (pid, process) in system.processes() {
        if let Some(parent) = process.parent() {
            parent_map.insert(pid.as_u32(), parent.as_u32());
        }
    }

    let is_descendant_of_excluded = |pid: u32| -> bool {
        let mut current = pid;
        for _ in 0..12 {
            match parent_map.get(&current) {
                Some(&parent) => {
                    if excluded_roots.contains(&parent) {
                        return true;
                    }
                    current = parent;
                }
                None => return false,
            }
        }
        false
    };

    let mut conflicts: Vec<GameConflict> = Vec::new();

    for (pid, process) in system.processes() {
        let pid_u32 = pid.as_u32();
        if excluded_roots.contains(&pid_u32) || is_descendant_of_excluded(pid_u32) {
            continue;
        }

        let proc_path = process
            .exe()
            .map(|exe| exe.to_string_lossy().to_string())
            .or_else(|| {
                process
                    .cmd()
                    .first()
                    .map(|arg| arg.to_string_lossy().to_string())
            })
            .unwrap_or_else(|| process.name().to_string_lossy().to_string());
        let proc_norm = normalize_path(&proc_path);

        if proc_norm.is_empty()
            || is_system_path(&proc_norm)
            || proc_norm.contains("/lunarquest")
            || (!sandbox_root.is_empty() && proc_norm.starts_with(&sandbox_root))
        {
            continue;
        }

        // macOS: only real game install locations count; ignore browsers, Electron/Chrome helpers,
        // XPC services, and the Apple system libraries.
        if host_is_macos
            && (!is_mac_game_location(&proc_norm) || is_mac_non_game_path(&proc_norm))
        {
            continue;
        }

        for game in games {
            let mut matched: Option<String> = None;
            for exe in &game.executables {
                if exe.os != host_manifest {
                    continue;
                }
                if executable_matches_process(&exe.name, &proc_norm, host_is_macos) {
                    matched = Some(exe.name.clone());
                    break;
                }
            }

            if let Some(executable) = matched {
                conflicts.push(GameConflict {
                    game_id: if game.id.is_empty() {
                        None
                    } else {
                        Some(game.id.clone())
                    },
                    game_name: game.name.clone(),
                    executable,
                    is_foreground: false,
                });
                // One row per game is enough.
                break;
            }
        }
    }

    conflicts.sort_by(|a, b| {
        a.game_name
            .cmp(&b.game_name)
            .then_with(|| a.executable.cmp(&b.executable))
    });
    conflicts.dedup_by(|a, b| a.game_name == b.game_name && a.executable == b.executable);

    // Never flood the banner: at most two verified candidates.
    conflicts.truncate(2);
    conflicts
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn macos_never_matches_bare_short_tokens() {
        // These are exactly the false positives reported (Eco, RAGE, Unheard, BirdGut...).
        assert!(!executable_matches_process("eco.exe", "/usr/bin/eco", true));
        assert!(!executable_matches_process("main", "/usr/libexec/main", true));
        assert!(!executable_matches_process("game.exe", "/Applications/Foo/Contents/MacOS/game", true));
        // Bare single-segment entries are rejected on macOS regardless of length.
        assert!(!executable_matches_process(
            "VALORANT-Win64-Shipping.exe",
            "/usr/local/bin/valorant-win64-shipping.exe",
            true
        ));
        assert!(!executable_matches_process(
            "win64/r5apex.exe",
            "/applications/apex/win64/r5apex.exe",
            true
        ));
        assert!(!executable_matches_process(
            "r5apex.exe",
            "/applications/apex/contents/macos/r5apex.exe",
            true
        ));
    }

    #[test]
    fn macos_matches_app_bundle_structure_only() {
        assert!(executable_matches_process(
            "Lethal Company.app",
            "/applications/lethal company.app/contents/macos/lethal company",
            true
        ));
        assert!(executable_matches_process(
            "_retail_/world of warcraft.app",
            "/applications/world of warcraft.app/contents/macos/world of warcraft",
            true
        ));
        // A bare process name is not enough for a bundle.
        assert!(!executable_matches_process("Lethal Company.app", "/applications/lethal company", true));
    }

    #[test]
    fn multi_segment_paths_require_trailing_match() {
        assert!(executable_matches_process(
            "win64/cs2.exe",
            "c:/program files/steam/steamapps/common/cs2/win64/cs2.exe",
            false
        ));
        assert!(!executable_matches_process(
            "win64/cs2.exe",
            "c:/program files/steam/steamapps/common/other/win64/notcs2.exe",
            false
        ));
    }

    #[test]
    fn windows_bare_names_require_distinctive_stem() {
        assert!(executable_matches_process(
            "VALORANT-Win64-Shipping.exe",
            "c:/riot games/valorant/valorant-win64-shipping.exe",
            false
        ));
        assert!(executable_matches_process(
            "r5apex.exe",
            "c:/program files/apex/r5apex.exe",
            false
        ));
        // Generic daemon-ish names are rejected even on Windows.
        assert!(!executable_matches_process("main.exe", "c:/games/foo/main.exe", false));
        assert!(!executable_matches_process("eco.exe", "c:/games/eco/eco.exe", false));
    }

    #[test]
    fn system_paths_are_detected() {
        assert!(is_system_path("/usr/bin/python3"));
        assert!(is_system_path("/system/library/coreServices/x"));
        assert!(!is_system_path("/applications/lethal company.app/contents/macos/lethal company"));
    }

    #[test]
    fn macos_only_considers_game_install_locations() {
        assert!(is_mac_game_location(
            "/applications/lethal company.app/contents/macos/lethal company"
        ));
        assert!(is_mac_game_location(
            "/users/me/applications/game.app/contents/macos/game"
        ));
        assert!(is_mac_game_location(
            "/users/me/library/application support/steam/steamapps/common/game/game.app/contents/macos/game"
        ));
        assert!(is_mac_game_location("/users/shared/epic games/game.app/contents/macos/game"));
        assert!(!is_mac_game_location("/usr/bin/python3"));
        assert!(!is_mac_game_location("/system/library/coreservices/aerd"));
        assert!(is_mac_non_game_path(
            "/applications/google chrome.app/contents/frameworks/helper.app/contents/macos/helper"
        ));
    }
}