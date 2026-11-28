use serde::{Deserialize, Serialize};
use std::collections::{HashMap, HashSet};
use std::io::Read;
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
    #[serde(default)]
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
    /// Present on personal `custom_games.json` exports; ignored for live registry entries.
    #[serde(default, alias = "questDurationSeconds")]
    pub quest_duration_seconds: Option<u32>,
    #[serde(default)]
    pub category: Option<String>,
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

const DISCORD_DETECTABLE_URLS: &[&str] = &[
    // Versioned endpoints first: Discord has historically shipped v9 then v10 without notice.
    "https://discord.com/api/v10/applications/detectable",
    "https://discord.com/api/v9/applications/detectable",
    // Unversioned alias, still served today.
    "https://discord.com/api/applications/detectable",
];
/// Compressed registry snapshot embedded at build time. This is the final fallback: it works with
/// no network, no cache, and no release server, forever.
const BASELINE_GZ: &[u8] = include_bytes!(concat!(env!("OUT_DIR"), "/detectable_baseline.json.gz"));
/// Hard cap on any manifest body. Discord's registry is a few MB; 25 MB is a generous ceiling.
const MAX_MANIFEST_BYTES: usize = 25 * 1024 * 1024;
const MANIFEST_TIMEOUT_SECS: u64 = 15;

/// Fetch a manifest over HTTPS with a hard body-size cap so a hostile or broken endpoint cannot
/// exhaust memory. Only validated public HTTPS URLs are ever accepted here.
async fn fetch_manifest_text(client: &reqwest::Client, url: &str) -> Result<String, String> {
    crate::net_guard::validate_https_url(url).await?;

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

/// True when an executable name is safe to materialise inside the sandbox.
///
/// Rejects traversal (`..`), absolute/UNC/drive prefixes, alternate-data-stream separators,
/// NUL/control characters, and over-long names. This is applied to every registry, cache, and
/// hand-imported catalog entry before it can ever reach the spawn path.
pub fn is_safe_executable_name(name: &str) -> bool {
    let trimmed = name.trim();
    if trimmed.is_empty() || trimmed.len() > 260 {
        return false;
    }
    if trimmed.contains("..") || trimmed.starts_with('/') || trimmed.starts_with('\\') {
        return false;
    }
    if trimmed.contains(':') || trimmed.chars().any(|c| c.is_control() || c == '\0') {
        return false;
    }
    true
}

/// Write a cache file atomically (temp file + fsync + rename) so a power loss never leaves a
/// truncated JSON document that blocks startup.
///
/// The temp file is opened with `create_new`, so a pre-created symlink or file at the predictable
/// temp name cannot redirect the write outside the app-data directory.
pub fn write_cache_atomic(path: &Path, contents: &[u8]) -> std::io::Result<()> {
    use std::io::Write;

    if let Some(parent) = path.parent() {
        std::fs::create_dir_all(parent)?;
    }
    let mut last_error = None;
    for attempt in 0..8u32 {
        let suffix = if attempt == 0 {
            std::process::id()
        } else {
            std::process::id().wrapping_add(attempt * 7919)
        };
        let tmp = path.with_extension(format!("tmp.{}", suffix));
        let file = match std::fs::OpenOptions::new()
            .write(true)
            .create_new(true)
            .open(&tmp)
        {
            Ok(file) => file,
            Err(error) if error.kind() == std::io::ErrorKind::AlreadyExists => {
                last_error = Some(error);
                continue;
            }
            Err(error) => return Err(error),
        };
        let result = (|| -> std::io::Result<()> {
            let mut file = file;
            file.write_all(contents)?;
            file.sync_all()?;
            drop(file);
            std::fs::rename(&tmp, path)?;
            crate::secure_fs::set_private_permissions(path);
            Ok(())
        })();
        if result.is_err() {
            let _ = std::fs::remove_file(&tmp);
        }
        return result;
    }
    Err(last_error.unwrap_or_else(|| {
        std::io::Error::new(std::io::ErrorKind::AlreadyExists, "temporary cache file exists")
    }))
}

pub fn parse_detectable_json(text: &str) -> Result<Vec<DetectableGame>, String> {
    let root: serde_json::Value = serde_json::from_str(text)
        .map_err(|e| format!("Failed to parse detectable games JSON: {}", e))?;

    // Accept the plain Discord array, plus the common wrapper objects people export by hand.
    let raw: Vec<serde_json::Value> = match root {
        serde_json::Value::Array(items) => items,
        serde_json::Value::Object(mut map) => map
            .remove("games")
            .or_else(|| map.remove("detectable"))
            .or_else(|| map.remove("applications"))
            .and_then(|value| match value {
                serde_json::Value::Array(items) => Some(items),
                _ => None,
            })
            .ok_or_else(|| "Registry object does not contain a games array.".to_string())?,
        _ => return Err("Registry JSON must be an array or an object with a games array.".to_string()),
    };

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
                        if !is_safe_executable_name(&name) {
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
            quest_duration_seconds: obj
                .get("quest_duration_seconds")
                .or_else(|| obj.get("questDurationSeconds"))
                .and_then(|value| value.as_u64())
                .map(|value| value as u32),
            category: obj
                .get("category")
                .and_then(|value| value.as_str())
                .map(|value| value.to_string()),
        });
    }

    Ok(games)
}

fn backup_corrupt_cache(path: &Path) {
    let stamp = std::time::SystemTime::now()
        .duration_since(std::time::UNIX_EPOCH)
        .map(|duration| duration.as_secs())
        .unwrap_or(0);
    let _ = std::fs::rename(
        path,
        path.with_extension(format!("corrupt-{}.bak", stamp)),
    );
}

/// Read a previously synced registry, repairing a corrupted document instead of failing startup.
pub fn read_cached_games(app_data_dir: &Path) -> Option<Vec<DetectableGame>> {
    let candidates = [
        cache_file_path(app_data_dir),
        app_data_dir.join("detectable_cache.json"),
    ];

    for cache_file in candidates {
        // `fs::metadata` follows symlinks; refuse a linked cache so an attacker cannot point the
        // parser at an arbitrary file on disk.
        let Ok(link_metadata) = std::fs::symlink_metadata(&cache_file) else {
            continue;
        };
        if link_metadata.file_type().is_symlink() {
            continue;
        }
        let metadata = link_metadata;
        if !metadata.is_file() {
            continue;
        }
        if metadata.len() as usize > MAX_MANIFEST_BYTES {
            backup_corrupt_cache(&cache_file);
            continue;
        }
        let Ok(text) = std::fs::read_to_string(&cache_file) else {
            continue;
        };
        if text.trim().len() < 2 {
            backup_corrupt_cache(&cache_file);
            continue;
        }
        match parse_detectable_json(&text) {
            Ok(games) if !games.is_empty() => return Some(games),
            _ => backup_corrupt_cache(&cache_file),
        }
    }
    None
}

/// Decompress the registry snapshot embedded in the binary at build time.
pub fn bundled_baseline() -> Vec<DetectableGame> {
    let mut decoder = flate2::read::GzDecoder::new(BASELINE_GZ);
    let mut text = String::new();
    if decoder.read_to_string(&mut text).is_err() {
        return Vec::new();
    }
    parse_detectable_json(&text).unwrap_or_default()
}

pub async fn fetch_detectable_games(
    app_data_dir: &Path,
    force: bool,
    custom_registry_url: Option<&str>,
) -> Result<Vec<DetectableGame>, String> {
    if !force {
        if let Some(cached) = read_cached_games(app_data_dir) {
            return Ok(cached);
        }
    }

    let client = reqwest::Client::builder()
        .user_agent(
            "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 \
             (KHTML, like Gecko) Chrome/131.0.0.0 Safari/537.36",
        )
        .redirect(reqwest::redirect::Policy::none())
        .https_only(true)
        .timeout(std::time::Duration::from_secs(MANIFEST_TIMEOUT_SECS))
        .build()
        .map_err(|e| format!("Failed to create HTTP client: {}", e))?;

    // Ordered resilience cascade. The optional user-hosted registry always wins so an operator can
    // keep discovering games long after every first-party endpoint is gone.
    let mut endpoints: Vec<String> = Vec::new();
    if let Some(url) = custom_registry_url {
        let trimmed = url.trim();
        if crate::net_guard::validate_https_url_syntax(trimmed).is_ok()
            && !trimmed.chars().any(char::is_whitespace)
        {
            endpoints.push(trimmed.to_string());
        }
    }
    for url in DISCORD_DETECTABLE_URLS {
        endpoints.push((*url).to_string());
    }
    // No third-party mirror is consulted. The official Discord API is primary, the on-disk cache
    // is second, and the build-time baseline snapshot is the offline final fallback.

    let mut seen = HashSet::new();
    for url in endpoints {
        if !seen.insert(url.clone()) {
            continue;
        }
        let Ok(text) = fetch_manifest_text(&client, &url).await else {
            continue;
        };
        let Ok(games) = parse_detectable_json(&text) else {
            continue;
        };
        if games.is_empty() {
            continue;
        }
        if std::fs::create_dir_all(app_data_dir).is_ok() {
            let _ = write_cache_atomic(&cache_file_path(app_data_dir), text.as_bytes());
            crate::catalog_index::invalidate();
        }
        return Ok(games);
    }

    // Offline fallback 1: the most recent valid snapshot, even when a refresh was requested.
    if let Some(cached) = read_cached_games(app_data_dir) {
        return Ok(cached);
    }

    // Offline fallback 2: the compressed snapshot compiled into the binary forever.
    let baseline = bundled_baseline();
    if !baseline.is_empty() {
        return Ok(baseline);
    }

    Err("No registry source is reachable and no bundled baseline is available.".to_string())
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
        quest_duration_seconds: None,
        category: None,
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
    sandbox_root: &Path,
    system: &sysinfo::System,
) -> Vec<GameConflict> {
    // Reuse the lazily built catalog index instead of re-parsing the multi-megabyte cache file on
    // every process scan.
    crate::catalog_index::with_games(app_data_dir, |indexed| {
        detect_active_game_conflicts_from(indexed, app_data_dir, sandbox_root, system)
    })
}

fn detect_active_game_conflicts_from(
    indexed: &[DetectableGame],
    app_data_dir: &Path,
    sandbox_root: &Path,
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

    let sandbox_root = normalize_path(&sandbox_root.to_string_lossy());
    let legacy_sandbox_root = normalize_path(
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
            || (!legacy_sandbox_root.is_empty() && proc_norm.starts_with(&legacy_sandbox_root))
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

    #[test]
    fn parser_tolerates_future_schema_changes() {
        // Unknown fields, a numeric id, a missing name, aliases, and executables must all parse.
        let json = r#"[
            {
                "id": 12345678901234567,
                "name": "Future Game",
                "brand_new_field": { "nested": true },
                "aliases": ["FG"],
                "executables": [
                    { "name": "future.exe", "future_os_tag": "neon" },
                    { "name": 42, "os": "darwin", "launch_args": ["--x"] }
                ]
            },
            { "id": "98765432109876543", "executables": [] },
            { "no_id": true }
        ]"#;
        let games = parse_detectable_json(json).expect("tolerant parse");
        assert_eq!(games.len(), 2);
        assert_eq!(games[0].id, "12345678901234567");
        assert_eq!(games[0].name, "Future Game");
        assert_eq!(games[0].executables.len(), 1);
        assert_eq!(games[0].executables[0].os, "win32");
        assert_eq!(games[1].name, "Unknown Game");
        assert!(games[1].executables.is_empty());
    }

    #[test]
    fn parser_accepts_wrapped_exports() {
        let json = r#"{ "version": 9, "games": [{ "id": "1", "name": "Wrapped", "executables": [] }] }"#;
        let games = parse_detectable_json(json).expect("wrapper parse");
        assert_eq!(games.len(), 1);
        assert_eq!(games[0].name, "Wrapped");
    }

    #[test]
    fn custom_exports_keep_their_timer() {
        let json = r#"{ "id": "", "name": "Future Game", "questDurationSeconds": 1800, "executables": [] }"#;
        let game: DetectableGame = serde_json::from_str(json).expect("custom export parse");
        assert_eq!(game.quest_duration_seconds, Some(1800));
        assert!(game.id.is_empty());
    }

    #[test]
    fn bundled_baseline_is_always_present() {
        let baseline = bundled_baseline();
        assert!(!baseline.is_empty());
        assert!(baseline.iter().any(|game| game.id == "1314682894106497096"));
    }

    #[test]
    fn bundled_baseline_covers_the_full_registry() {
        // A curated handful of titles is not enough: the offline fallback must contain the whole
        // Discord detectable catalogue so any game is searchable on first launch with no network.
        let baseline = bundled_baseline();
        assert!(
            baseline.len() > 10_000,
            "expected a full registry snapshot, found only {} games",
            baseline.len()
        );
        assert!(baseline
            .iter()
            .any(|game| game.name.contains("Asphalt Legends")));
    }

    #[test]
    fn executable_names_reject_traversal_and_alternate_streams() {
        assert!(is_safe_executable_name("game.exe"));
        assert!(is_safe_executable_name("win64/cs2.exe"));
        assert!(is_safe_executable_name("_retail_/wow-64.exe"));

        assert!(!is_safe_executable_name(""));
        assert!(!is_safe_executable_name("   "));
        assert!(!is_safe_executable_name("../../evil.exe"));
        assert!(!is_safe_executable_name("..\\..\\evil.exe"));
        assert!(!is_safe_executable_name("/etc/passwd"));
        assert!(!is_safe_executable_name("\\\\.\\pipe\\x"));
        assert!(!is_safe_executable_name("C:\\Windows\\System32\\cmd.exe"));
        assert!(!is_safe_executable_name("game.exe:secret"));
        assert!(!is_safe_executable_name("game\u{0}.exe"));
        assert!(!is_safe_executable_name(&"a".repeat(261)));
    }
}