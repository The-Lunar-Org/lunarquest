use serde::{Deserialize, Serialize};
use std::fs;
use std::path::{Component, Path, PathBuf};
use std::sync::{Mutex, OnceLock};
use tauri::{path::BaseDirectory, AppHandle, Manager};

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct GameLaunchConfig {
    pub app_id: u64,
    pub game_name: String,
    pub exec_name: String,
    /// 0 means "continuous until stopped"; otherwise the configured session length in seconds.
    #[serde(default)]
    pub duration_seconds: u32,
    /// Safe Pace Mode: when true, only one emulated session may run at a time.
    #[serde(default = "default_true")]
    pub safe_pace: bool,
}

fn default_true() -> bool {
    true
}

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct ActiveGameRecord {
    pub app_id: u64,
    pub game_name: String,
    pub exec_name: String,
    pub bundle_path: String,
    pub launched_at: i64,
    /// OS-level PID of the spawned runner process.
    /// Discord cross-checks this PID when validating a Quest activity — it must be a real
    /// running process whose executable name matches what Discord's detectable list expects.
    pub runner_pid: u32,
    /// Configured session length in seconds; 0 means continuous until stopped.
    #[serde(default)]
    pub duration_seconds: u32,
    /// Concrete HUD style actually handed to the runner (`minimal` / `themed` / `animated` / `card`).
    /// Exposed so the UI can confirm that a setting choice reached the native process.
    #[serde(default)]
    pub overlay_style: String,
    /// Absolute path to the per-application sandbox folder. Kept out of the JSON payload sent to
    /// the frontend; it exists so we can delete the temporary binary copies when the session ends.
    #[serde(skip)]
    pub sandbox_dir: std::path::PathBuf,
}

static ACTIVE_GAMES: once_cell::sync::Lazy<Mutex<Vec<ActiveGameRecord>>> =
    once_cell::sync::Lazy::new(|| Mutex::new(Vec::new()));

/// Serialises the launch decision. Without it, two concurrent `launch_emulated_game` invocations
/// can both pass the active-session ceiling before either inserts its record.
static SPAWN_GATE: once_cell::sync::Lazy<Mutex<()>> =
    once_cell::sync::Lazy::new(|| Mutex::new(()));

/// Never allow more than this many concurrent emulated runner sessions.
const MAX_ACTIVE_SESSIONS: usize = 8;

/// Poison-safe accessor for the active-games table (a poisoned lock must not panic a command).
fn active_games_lock() -> std::sync::MutexGuard<'static, Vec<ActiveGameRecord>> {
    ACTIVE_GAMES
        .lock()
        .unwrap_or_else(|poisoned| poisoned.into_inner())
}

/// Canonical root of every per-session sandbox folder. Set once when the sandbox is first
/// resolved so cleanup routines can prove a delete target actually lives inside it.
static SANDBOX_ROOT: OnceLock<PathBuf> = OnceLock::new();

/// Built-in Anti-Cheat Protected Executable Denylist.
/// Spawning a sandboxed native binary matching any of these protected anti-cheat clients,
/// launchers, or services is hard-blocked to eliminate any potential triggers with
/// Vanguard, Easy Anti-Cheat, BattlEye, Ricochet, FACEIT, or EA Javelin.
pub const ANTI_CHEAT_PROTECTED_EXECUTABLES: &[&str] = &[
    // Riot Vanguard (VALORANT / League of Legends)
    "valorant-win64-shipping.exe",
    "valorant.exe",
    "league of legends.exe",
    "leagueclient.exe",
    "leagueclientux.exe",
    "leagueclientuxrender.exe",
    "riotclientux.exe",
    "riotclientservices.exe",
    "vgc.exe",
    "vgtray.exe",
    // Easy Anti-Cheat (EAC)
    "easyanticheat.exe",
    "easyanticheat_eos.exe",
    "easyanticheat_setup.exe",
    "start_protected_game.exe",
    // BattlEye
    "beservice.exe",
    "beservice_x64.exe",
    "bedaisy.sys",
    // FACEIT
    "faceitclient.exe",
    "faceitservice.exe",
    // Call of Duty / Ricochet
    "cod.exe",
    "bootstrapper.exe",
    "randgrid.sys",
    // EA Javelin / EA Anti-Cheat
    "eaanticheat.gameservice.exe",
    "eaanticheat.gameservicelauncher.exe",
    "eaconnect_x64.exe",
    // Valve Anti-Cheat / CS2
    "cs2.exe",
    "vac.exe",
    // Rainbow Six / Ubisoft
    "rainbowsix.exe",
    "rainbowsix_vulkan.exe",
    // Apex Legends
    "r5apex.exe",
    // Fortnite
    "fortniteclient-win64-shipping.exe",
    "fortnitelauncher.exe",
    // Destiny 2
    "destiny2.exe",
];

/// Actively monitored live anti-cheat game processes.
/// If any of these games are currently running in the system process table, native runner
/// binary spawning is automatically blocked to ensure 100% safety and zero anti-cheat conflict.
/// Background tray utilities and kernel services (like vgtray/vgc) are intentionally excluded
/// so that having Vanguard/EAC installed does not block emulating unrelated games.
pub const LIVE_ANTI_CHEAT_PROCESSES: &[&str] = &[
    "valorant-win64-shipping.exe",
    "valorant.exe",
    "league of legends.exe",
    "cod.exe",
    "r5apex.exe",
    "fortniteclient-win64-shipping.exe",
    "destiny2.exe",
    "cs2.exe",
    "rainbowsix.exe",
    "rainbowsix_vulkan.exe",
];

/// Returns true if the given executable name matches any protected anti-cheat title.
pub fn is_anti_cheat_protected_executable(exec_name: &str) -> bool {
    let lower = exec_name.trim().to_lowercase();
    let (_, clean) = parse_executable_path(&lower);
    let clean_lower = clean.to_lowercase();
    let base_lower = clean_lower.strip_suffix(".app").unwrap_or(&clean_lower);
    let with_exe = if base_lower.ends_with(".exe") {
        base_lower.to_string()
    } else {
        format!("{}.exe", base_lower)
    };

    ANTI_CHEAT_PROTECTED_EXECUTABLES.iter().any(|&item| {
        clean_lower == item || with_exe == item || lower.ends_with(item)
    })
}

/// Checks the local system process table for any active anti-cheat protected game sessions.
/// Returns the name of the first active anti-cheat process detected, if any.
pub fn detect_live_anti_cheat_session() -> Option<String> {
    use sysinfo::{ProcessRefreshKind, ProcessesToUpdate, System, UpdateKind};
    let mut sys = System::new();
    sys.refresh_processes_specifics(
        ProcessesToUpdate::All,
        true,
        ProcessRefreshKind::nothing()
            .with_exe(UpdateKind::OnlyIfNotSet),
    );

    for process in sys.processes().values() {
        let name_lower = process.name().to_string_lossy().to_lowercase();
        let exe_name_lower = process
            .exe()
            .and_then(|p| p.file_name())
            .map(|f| f.to_string_lossy().to_lowercase())
            .unwrap_or_default();

        let clean_name = name_lower.strip_suffix(".exe").unwrap_or(&name_lower);
        let clean_exe = exe_name_lower.strip_suffix(".exe").unwrap_or(&exe_name_lower);

        for &ac_proc in LIVE_ANTI_CHEAT_PROCESSES {
            let clean_ac = ac_proc.strip_suffix(".exe").unwrap_or(ac_proc);
            if name_lower == ac_proc
                || exe_name_lower == ac_proc
                || clean_name == clean_ac
                || clean_exe == clean_ac
            {
                return Some(ac_proc.to_string());
            }
        }
    }
    None
}

/// Hard cap on any single component (filename or folder) materialised inside the sandbox.
const MAX_PATH_COMPONENT: usize = 128;
/// Hard cap on any argument handed to a spawned runner process.
const MAX_SPAWN_ARG: usize = 128;

mod runner_hashes {
    include!(concat!(env!("OUT_DIR"), "/runner_hashes.rs"));
}

/// Root folder that holds materialised game launchers. It intentionally lives in the neutral
/// user-local runtime directory with a clean name (`GameLaunchers`) so a local process scan of
/// `exePath` sees an ordinary launch path rather than an application-specific sandbox.
fn get_sandbox_dir(handle: &AppHandle) -> Result<PathBuf, String> {
    let local_data_dir = handle
        .path()
        .local_data_dir()
        .map_err(|e| format!("Failed to resolve local data dir: {}", e))?;
    let games_dir = local_data_dir.join("GameLaunchers");
    fs::create_dir_all(&games_dir)
        .map_err(|e| format!("Failed to create game launchers dir: {}", e))?;
    restrict_dir_permissions(&games_dir);
    // Cache the canonical root for later delete-time jail checks.
    if let Ok(canonical) = fs::canonicalize(&games_dir) {
        let _ = SANDBOX_ROOT.set(canonical);
    }
    Ok(games_dir)
}

fn resolve_runner_resource(handle: &AppHandle) -> Result<PathBuf, String> {
    #[cfg(target_os = "macos")]
    let resource_subpath = "resources/lunarquest-runner-darwin";

    #[cfg(target_os = "windows")]
    let resource_subpath = "resources/lunarquest-runner-windows.exe";

    #[cfg(target_os = "linux")]
    let resource_subpath = "resources/lunarquest-runner-linux";

    handle
        .path()
        .resolve(resource_subpath, BaseDirectory::Resource)
        .map_err(|e| format!("Failed to resolve runner resource ({}): {}", resource_subpath, e))
}

fn expected_runner_hash() -> &'static str {
    #[cfg(target_os = "macos")]
    {
        runner_hashes::LUNARQUEST_RUNNER_DARWIN
    }
    #[cfg(target_os = "windows")]
    {
        runner_hashes::LUNARQUEST_RUNNER_WINDOWS_EXE
    }
    #[cfg(target_os = "linux")]
    {
        runner_hashes::LUNARQUEST_RUNNER_LINUX
    }
}

fn constant_time_eq(a: &str, b: &str) -> bool {
    let a = a.as_bytes();
    let b = b.as_bytes();
    if a.len() != b.len() {
        return false;
    }
    let mut diff = 0u8;
    for i in 0..a.len() {
        diff |= a[i] ^ b[i];
    }
    diff == 0
}

/// Verify that the runner we are about to execute is our own compiled artefact and not a symlink
/// swapped in by another local process. Returns the verified bytes so the caller can write exactly
/// what was hashed (closing the verify→copy→spawn TOCTOU window). SHA-256 is embedded at build time
/// by `build.rs`.
///
/// Fails CLOSED: an absent, malformed, or empty embedded digest is a hard error. Previously a
/// build that could not read the resource produced an empty constant and integrity verification
/// was skipped entirely, so any binary placed at the resource path would be spawned.
fn load_verified_runner(path: &Path) -> Result<Vec<u8>, String> {
    let metadata = fs::symlink_metadata(path)
        .map_err(|e| format!("Runner binary is missing or unreadable ({:?}): {}", path, e))?;
    if metadata.file_type().is_symlink() {
        return Err(format!(
            "Security Policy Violation: runner binary {:?} is a symlink and will not be executed.",
            path
        ));
    }
    if !metadata.is_file() {
        return Err(format!(
            "Security Policy Violation: runner resource {:?} is not a regular file.",
            path
        ));
    }
    if metadata.len() == 0 {
        return Err("Security Policy Violation: runner binary is empty.".to_string());
    }

    let expected = expected_runner_hash();
    if expected.len() != 64 || !expected.bytes().all(|byte| byte.is_ascii_hexdigit()) {
        return Err(
            "Security Policy Violation: this build has no embedded runner digest, so binary \
             integrity cannot be proven. Rebuild with the runner resources staged."
                .to_string(),
        );
    }

    let bytes = fs::read(path)
        .map_err(|e| format!("Failed to read runner binary for verification: {}", e))?;

    use sha2::{Digest, Sha256};
    let mut hasher = Sha256::new();
    hasher.update(&bytes);
    let actual = format!("{:x}", hasher.finalize());
    if !constant_time_eq(&actual, expected) {
        return Err(
            "Security Policy Violation: runner binary failed integrity verification (SHA-256 mismatch)."
                .to_string(),
        );
    }
    Ok(bytes)
}

/// True when a path relative to the sandbox root tries to escape it (`..`, absolute roots,
/// Windows prefixes / UNC paths).
fn has_forbidden_component(path: &Path) -> bool {
    path.components().any(|component| {
        matches!(
            component,
            Component::ParentDir | Component::RootDir | Component::Prefix(_)
        )
    })
}

/// Reject any symlink that sits between `root` and `target` so a pre-created link cannot
/// redirect a sandbox write outside the jail.
fn ensure_no_symlink_between(root: &Path, target: &Path) -> Result<(), String> {
    let relative = target
        .strip_prefix(root)
        .map_err(|_| "Security Policy Violation: path is outside the sandbox root.".to_string())?;
    if has_forbidden_component(relative) {
        return Err(
            "Security Policy Violation: sandbox path contains traversal or an absolute prefix."
                .to_string(),
        );
    }

    let mut cursor = root.to_path_buf();
    for component in relative.components() {
        cursor.push(component.as_os_str());
        if let Ok(metadata) = fs::symlink_metadata(&cursor) {
            if metadata.file_type().is_symlink() {
                return Err(format!(
                    "Security Policy Violation: refusing to follow symlink at {:?}.",
                    cursor
                ));
            }
        }
    }
    Ok(())
}

/// Canonical containment check: the resolved target must start with the canonical sandbox root.
fn ensure_canonical_within(root: &Path, target: &Path) -> Result<(), String> {
    let canonical_root = fs::canonicalize(root)
        .map_err(|e| format!("Failed to resolve sandbox root {:?}: {}", root, e))?;
    let canonical_target = fs::canonicalize(target)
        .map_err(|e| format!("Failed to resolve sandbox target {:?}: {}", target, e))?;
    if !canonical_target.starts_with(&canonical_root) {
        return Err(format!(
            "Security Policy Violation: {:?} escapes sandbox root {:?}.",
            canonical_target, canonical_root
        ));
    }
    Ok(())
}

/// Create a directory (and parents) inside the jail, refusing symlinked components.
fn safe_create_dir(root: &Path, dir: &Path) -> Result<(), String> {
    ensure_no_symlink_between(root, dir)?;
    fs::create_dir_all(dir).map_err(|e| format!("Failed to create directory {:?}: {}", dir, e))?;
    ensure_canonical_within(root, dir)
}

/// Copy the verified runner bytes to `target`, refusing to overwrite a symlink. Writing from the
/// already-hashed bytes means the spawned file is exactly the verified artefact.
fn safe_write_binary(root: &Path, source_bytes: &[u8], target: &Path) -> Result<(), String> {
    ensure_no_symlink_between(root, target)?;
    if let Ok(metadata) = fs::symlink_metadata(target) {
        if metadata.file_type().is_symlink() {
            return Err(format!(
                "Security Policy Violation: refusing to overwrite symlink at {:?}.",
                target
            ));
        }
    }
    crate::secure_fs::write_private(target, source_bytes)
        .map_err(|e| format!("Failed to write runner to {:?}: {}", target, e))?;
    ensure_canonical_within(root, target)
}

/// Write a small generated file (for example `Info.plist`) inside the jail. `fs::write` follows
/// symlinks, so a pre-created link would redirect the write outside the sandbox; reject that.
#[cfg(target_os = "macos")]
fn safe_write_file(root: &Path, contents: &str, target: &Path) -> Result<(), String> {
    ensure_no_symlink_between(root, target)?;
    if let Ok(metadata) = fs::symlink_metadata(target) {
        if metadata.file_type().is_symlink() {
            return Err(format!(
                "Security Policy Violation: refusing to write through symlink at {:?}.",
                target
            ));
        }
    }
    crate::secure_fs::write_private(target, contents.as_bytes())
        .map_err(|e| format!("Failed to write {:?}: {}", target, e))?;
    ensure_canonical_within(root, target)
}

/// Restrict a sandbox directory to the current user (0o700) on Unix.
fn restrict_dir_permissions(dir: &Path) {
    #[cfg(unix)]
    {
        use std::os::unix::fs::PermissionsExt;
        if let Ok(metadata) = fs::metadata(dir) {
            let mut perms = metadata.permissions();
            perms.set_mode(0o700);
            let _ = fs::set_permissions(dir, perms);
        }
    }
    #[cfg(not(unix))]
    {
        let _ = dir;
    }
}

/// Escape a value for safe inclusion in the generated `Info.plist` XML document.
#[cfg(target_os = "macos")]
fn xml_escape(value: &str) -> String {
    value
        .replace('&', "&amp;")
        .replace('<', "&lt;")
        .replace('>', "&gt;")
        .replace('"', "&quot;")
        .replace('\'', "&apos;")
}

/// Strip control characters and cap the length of an argument handed to a spawned process.
fn sanitize_spawn_arg(value: &str) -> String {
    value
        .chars()
        .filter(|c| !c.is_control())
        .take(MAX_SPAWN_ARG)
        .collect()
}

/// Strip characters that are unsafe for filesystem paths but keep the characters that
/// appear in real game executable names (spaces, dots, hyphens, underscores, commas, parentheses).
pub fn sanitize_filename(name: &str) -> String {
    let sanitized: String = name
        .chars()
        .filter(|c| !c.is_control() && *c != '\0')
        .map(|c| {
            if c.is_alphanumeric()
                || c == '.'
                || c == '-'
                || c == '_'
                || c == ' '
                || c == ','
                || c == '('
                || c == ')'
            {
                c
            } else {
                '_'
            }
        })
        .take(MAX_PATH_COMPONENT)
        .collect();

    // Prevent directory traversal or empty/hidden filenames.
    let trimmed = sanitized.trim_matches(['.', ' ']).to_string();
    if trimmed.is_empty() || trimmed.contains("..") {
        return "game_binary".to_string();
    }

    // Windows reserved device names must never become a filename inside the sandbox.
    let stem = trimmed.split('.').next().unwrap_or("").to_ascii_uppercase();
    const RESERVED: &[&str] = &[
        "CON", "PRN", "AUX", "NUL", "COM1", "COM2", "COM3", "COM4", "COM5", "COM6", "COM7",
        "COM8", "COM9", "LPT1", "LPT2", "LPT3", "LPT4", "LPT5", "LPT6", "LPT7", "LPT8", "LPT9",
    ];
    if RESERVED.contains(&stem.as_str()) {
        return "game_binary".to_string();
    }

    trimmed
}

/// Separates subpath and sanitized filename from executable path.
/// Discord detectable games sometimes use relative paths like:
/// - "_retail_/wow-64.exe"
/// - "win64/stormground.exe"
/// - "bin\Shipping.exe"
/// - ">javaw.exe"
///
/// Any traversal-like segment (`..`, `.`) is dropped, and every component is sanitised and
/// length-capped so it can never escape the per-session sandbox folder.
pub fn parse_executable_path(name: &str) -> (PathBuf, String) {
    let clean = name.trim().trim_start_matches(['>', '<']);
    let normalized = clean.replace('\\', "/");
    let mut parts: Vec<&str> = normalized
        .split('/')
        .filter(|s| !s.is_empty() && *s != "." && *s != "..")
        .collect();

    if parts.is_empty() {
        return (PathBuf::new(), "game.exe".to_string());
    }

    let file_part = parts.pop().unwrap_or("game.exe");
    let clean_filename = sanitize_filename(file_part);

    // Preserve EVERY parent directory segment so manifests such as
    // `world of warcraft/_forever_/wow.exe` materialise the exact nested sandbox tree Discord
    // matches against. `PathBuf` renders native separators (backslash on Windows).
    let mut subpath = PathBuf::new();
    for part in parts.into_iter().take(32) {
        let clean_dir = sanitize_filename(part);
        if !clean_dir.is_empty() {
            subpath.push(clean_dir);
        }
    }

    (subpath, clean_filename)
}

/// Neutral metadata handed to a native runner through its environment. No custom CLI flags are
/// passed, so the spawned process command line is exactly the executable path — indistinguishable
/// from an ordinary game launch to a local process scan.
fn apply_runner_metadata(
    cmd: &mut std::process::Command,
    game_name: &str,
    exec_name: &str,
    duration_seconds: u32,
    overlay: &RunnerOverlay,
) {
    cmd.env("GAME_WINDOW_TITLE", sanitize_spawn_arg(game_name))
        .env("GAME_EXECUTABLE_NAME", exec_name)
        .env("GAME_SESSION_SECONDS", duration_seconds.to_string())
        .env("RUNNER_OVERLAY_STYLE", &overlay.style);
    match overlay.art.as_deref() {
        Some(path) => {
            cmd.env("RUNNER_OVERLAY_ART", path);
        }
        None => {
            cmd.env_remove("RUNNER_OVERLAY_ART");
        }
    }
}

/// Visual preferences handed to the native runner.
#[derive(Debug, Clone)]
pub struct RunnerOverlay {
    /// auto | minimal | themed | animated | card
    pub style: String,
    /// Absolute path inside the session sandbox, already magic-byte validated.
    pub art: Option<PathBuf>,
}

impl Default for RunnerOverlay {
    fn default() -> Self {
        Self {
            style: "auto".to_string(),
            art: None,
        }
    }
}

/// Resolve (and create) the per-application sandbox folder used for runner copies and art.
#[cfg(target_os = "windows")]
pub fn sandbox_app_dir(handle: &AppHandle, app_id: u64) -> Result<PathBuf, String> {
    let games_dir = get_sandbox_dir(handle)?;
    let app_folder = games_dir.join(app_id.to_string());
    safe_create_dir(&games_dir, &app_folder)?;
    restrict_dir_permissions(&app_folder);
    Ok(app_folder)
}

pub fn spawn_game_emulation(
    handle: &AppHandle,
    config: GameLaunchConfig,
    overlay: &RunnerOverlay,
) -> Result<ActiveGameRecord, String> {
    // Hold the launch gate across the count check, integrity verification, and process creation.
    let _spawn_guard = SPAWN_GATE
        .lock()
        .unwrap_or_else(|poisoned| poisoned.into_inner());

    // The game name is only ever used for display (window title / plist metadata); strip
    // control characters and cap it so it cannot break out of an argument or XML document.
    let safe_game_name = sanitize_spawn_arg(&config.game_name);
    let safe_exec_name: String = config
        .exec_name
        .chars()
        .filter(|c| !c.is_control() && *c != '\0')
        .take(MAX_PATH_COMPONENT)
        .collect();

    // Enforce the session ceiling. Safe Pace Mode defaults to a single active session so the
    // process table never shows several same-time game launches.
    let session_limit = if config.safe_pace {
        1
    } else {
        MAX_ACTIVE_SESSIONS
    };
    {
        let active = active_games_lock();
        if active.len() >= session_limit {
            return Err(if config.safe_pace {
                "Safe Pace Mode is on: only one game may run at a time. Stop the active session or disable Safe Pace Mode in Settings → General."
                    .to_string()
            } else {
                format!(
                    "Security Policy Violation: at most {} concurrent runner sessions are allowed.",
                    MAX_ACTIVE_SESSIONS
                )
            });
        }
    }

    // Enforce anti-cheat safety denylist: protected game binaries must never be spawned on disk.
    if is_anti_cheat_protected_executable(&safe_exec_name) {
        return Err(format!(
            "Anti-Cheat Safety Guard: Executable {:?} is on the anti-cheat protected denylist (Vanguard/EAC/BattlEye/FACEIT/Ricochet/Javelin). Direct Discord IPC must be used instead.",
            config.exec_name
        ));
    }

    // Live Anti-Cheat Safety Guard: If a live anti-cheat session is active on the machine,
    // block spawning native binaries to eliminate any potential conflict.
    if let Some(active_ac) = detect_live_anti_cheat_session() {
        return Err(format!(
            "Active anti-cheat session detected ({}): native runner spawning is paused to prevent conflicts with Vanguard/EAC/BattlEye. Direct IPC mode must be used.",
            active_ac
        ));
    }

    let runner_src = resolve_runner_resource(handle)?;
    // Hash the runner once and use the exact verified bytes below.
    let runner_bytes = load_verified_runner(&runner_src)?;

    let games_dir = get_sandbox_dir(handle)?;
    let app_folder = games_dir.join(config.app_id.to_string());
    safe_create_dir(&games_dir, &app_folder)?;
    restrict_dir_permissions(&app_folder);

    let (subpath, clean_exec) = parse_executable_path(&safe_exec_name);

    // CRIT-05: Path traversal prevention & sandbox boundary validation.
    if has_forbidden_component(&subpath) {
        return Err(format!(
            "Security Policy Violation: Executable path contains illegal traversal elements: {:?}",
            config.exec_name
        ));
    }
    if clean_exec.contains("..")
        || clean_exec.starts_with('/')
        || clean_exec.starts_with('\\')
        || clean_exec.contains('\0')
    {
        return Err(format!(
            "Security Policy Violation: Executable filename contains illegal traversal elements: {:?}",
            clean_exec
        ));
    }

    let target_dir = if subpath.as_os_str().is_empty() {
        app_folder.clone()
    } else {
        let p = app_folder.join(&subpath);
        safe_create_dir(&games_dir, &p)?;
        p
    };

    #[cfg(target_os = "macos")]
    {
        // Cross-OS Win32-path emulation.
        //
        // Discord ships different detectable registries per host OS. When a campaign has no
        // `darwin` executable (Where Winds Meet, Illegal Soccer on Roblox, etc.) the registry
        // still publishes the canonical Win32 path. The macOS detector credits the quest when a
        // live process matching that exact path is present, so we materialise the SHA-256-verified
        // native Mach-O runner at the sanitized `.exe` path (including any safe relative folders)
        // and execute it directly. The anti-cheat denylist and the live-anti-cheat probe above
        // already rejected protected titles; explicit IPC-only sessions never reach this branch.
        let win32_path = clean_exec.to_ascii_lowercase().ends_with(".exe");
        if win32_path {
            let target_bin = target_dir.join(&clean_exec);
            safe_write_binary(&games_dir, &runner_bytes, &target_bin)?;

            use std::os::unix::fs::PermissionsExt;
            let mut perms = fs::metadata(&target_bin)
                .map_err(|e| format!("Failed to read metadata: {}", e))?
                .permissions();
            perms.set_mode(0o755);
            fs::set_permissions(&target_bin, perms)
                .map_err(|e| format!("Failed to set permissions: {}", e))?;

            let mut cmd = std::process::Command::new(&target_bin);
            cmd.current_dir(&target_dir);
            apply_runner_metadata(&mut cmd, &safe_game_name, &clean_exec, config.duration_seconds, overlay);
            let child = cmd.spawn().map_err(|e| {
                format!(
                    "Failed to spawn Win32-path runner {:?} on macOS: {}",
                    target_bin, e
                )
            })?;
            let runner_pid = child.id();

            let record = ActiveGameRecord {
                app_id: config.app_id,
                game_name: safe_game_name,
                exec_name: config.exec_name,
                bundle_path: target_bin.to_string_lossy().to_string(),
                launched_at: chrono_timestamp_now(),
                runner_pid,
                duration_seconds: config.duration_seconds,
                overlay_style: overlay.style.clone(),
                sandbox_dir: app_folder.clone(),
            };

            replace_session(record.clone());
            return Ok(record);
        }

        // Native macOS entries keep the Application Bundle path: Discord's macOS detector
        // recognises GUI bundles with an Info.plist plus a matching Contents/MacOS executable.
        let bundle_name = if clean_exec.ends_with(".app") {
            clean_exec.clone()
        } else {
            let stripped = clean_exec.strip_suffix(".exe").unwrap_or(&clean_exec);
            format!("{}.app", stripped)
        };

        let bundle_path = target_dir.join(&bundle_name);
        let macos_dir = bundle_path.join("Contents/MacOS");
        safe_create_dir(&games_dir, &macos_dir)?;

        let binary_name = bundle_name.strip_suffix(".app").unwrap_or(&bundle_name);
        let dst_binary = macos_dir.join(binary_name);
        safe_write_binary(&games_dir, &runner_bytes, &dst_binary)?;

        use std::os::unix::fs::PermissionsExt;
        let mut perms = fs::metadata(&dst_binary)
            .map_err(|e| format!("Failed to read metadata: {}", e))?
            .permissions();
        perms.set_mode(0o755);
        fs::set_permissions(&dst_binary, perms.clone())
            .map_err(|e| format!("Failed to set permissions: {}", e))?;

        // If the game also expects the original raw binary name (e.g. asphalt9_steam_x64_rtl.exe),
        // copy runner inside Contents/MacOS so both process name lookups succeed.
        if !clean_exec.ends_with(".app") && clean_exec != binary_name {
            let alt_binary = macos_dir.join(&clean_exec);
            let _ = safe_write_binary(&games_dir, &runner_bytes, &alt_binary);
            let mut alt_perms = perms.clone();
            alt_perms.set_mode(0o755);
            let _ = fs::set_permissions(&alt_binary, alt_perms);
        }

        let info_plist_content = format!(
            r#"<?xml version="1.0" encoding="UTF-8"?>
<!DOCTYPE plist PUBLIC "-//Apple//DTD PLIST 1.0//EN" "http://www.apple.com/DTDs/PropertyList-1.0.dtd">
<plist version="1.0">
<dict>
    <key>CFBundleDisplayName</key>
    <string>{title}</string>
    <key>CFBundleExecutable</key>
    <string>{binary}</string>
    <key>CFBundleIdentifier</key>
    <string>com.projectlunar.sim.{app_id}</string>
    <key>CFBundleName</key>
    <string>{bundle_name}</string>
    <key>CFBundlePackageType</key>
    <string>APPL</string>
    <key>CFBundleShortVersionString</key>
    <string>1.0.0</string>
    <key>LSMinimumSystemVersion</key>
    <string>11.0</string>
</dict>
</plist>"#,
            title = xml_escape(&safe_game_name),
            binary = xml_escape(binary_name),
            bundle_name = xml_escape(binary_name),
            app_id = config.app_id
        );

            safe_write_file(&games_dir, &info_plist_content, &bundle_path.join("Contents/Info.plist"))?;

        // Spawn the bundle binary directly to guarantee long-lived process PID
        // that matches the CFBundleExecutable and stays alive for the entire quest session.
        let mut cmd = std::process::Command::new(&dst_binary);
        cmd.current_dir(&target_dir);
        apply_runner_metadata(&mut cmd, &safe_game_name, &clean_exec, config.duration_seconds, overlay);

        let child = cmd
            .spawn()
            .map_err(|e| format!("Failed to spawn bundle executable {:?}: {}", dst_binary, e))?;
        let runner_pid = child.id();

        let final_bundle_path = bundle_path;

        let record = ActiveGameRecord {
            app_id: config.app_id,
            game_name: safe_game_name,
            exec_name: config.exec_name,
            bundle_path: final_bundle_path.to_string_lossy().to_string(),
            launched_at: chrono_timestamp_now(),
            runner_pid,
            duration_seconds: config.duration_seconds,
            overlay_style: overlay.style.clone(),
            sandbox_dir: app_folder.clone(),
        };

        replace_session(record.clone());

        Ok(record)
    }

    #[cfg(target_os = "windows")]
    {
        let final_exec_name = if clean_exec.to_lowercase().ends_with(".exe") {
            clean_exec.clone()
        } else {
            format!("{}.exe", clean_exec)
        };

        let target_exe = target_dir.join(&final_exec_name);
        safe_write_binary(&games_dir, &runner_bytes, &target_exe)?;

        let mut cmd = std::process::Command::new(&target_exe);
        // DLL sideloading prevention: pin working directory explicitly to the isolated target directory.
        cmd.current_dir(&target_dir);
        apply_runner_metadata(&mut cmd, &safe_game_name, &final_exec_name, config.duration_seconds, overlay);
        let child = cmd
            .spawn()
            .map_err(|e| format!("Failed to spawn Windows process: {}", e))?;
        let mut child = child;
        attach_kill_on_close_job(&mut child)?;
        let runner_pid = child.id();

        let record = ActiveGameRecord {
            app_id: config.app_id,
            game_name: safe_game_name,
            exec_name: config.exec_name,
            bundle_path: target_exe.to_string_lossy().to_string(),
            launched_at: chrono_timestamp_now(),
            runner_pid,
            duration_seconds: config.duration_seconds,
            overlay_style: overlay.style.clone(),
            sandbox_dir: app_folder.clone(),
        };

        replace_session(record.clone());

        Ok(record)
    }

    #[cfg(target_os = "linux")]
    {
        let target_bin = target_dir.join(&clean_exec);
        safe_write_binary(&games_dir, &runner_bytes, &target_bin)?;

        use std::os::unix::fs::PermissionsExt;
        let mut perms = fs::metadata(&target_bin)
            .map_err(|e| format!("Failed to read metadata: {}", e))?
            .permissions();
        perms.set_mode(0o755);
        fs::set_permissions(&target_bin, perms)
            .map_err(|e| format!("Failed to set permissions: {}", e))?;

        let mut cmd = std::process::Command::new(&target_bin);
        cmd.current_dir(&target_dir);
        apply_runner_metadata(&mut cmd, &safe_game_name, &clean_exec, config.duration_seconds, overlay);
        let child = cmd
            .spawn()
            .map_err(|e| format!("Failed to spawn Linux process: {}", e))?;
        let runner_pid = child.id();

        let record = ActiveGameRecord {
            app_id: config.app_id,
            game_name: safe_game_name,
            exec_name: config.exec_name,
            bundle_path: target_bin.to_string_lossy().to_string(),
            launched_at: chrono_timestamp_now(),
            runner_pid,
            duration_seconds: config.duration_seconds,
            overlay_style: overlay.style.clone(),
            sandbox_dir: app_folder.clone(),
        };

        replace_session(record.clone());

        return Ok(record);
    }

    #[cfg(not(any(target_os = "macos", target_os = "windows", target_os = "linux")))]
    {
        Err("Unsupported operating system for local game emulation.".to_string())
    }
}

/// Assign a spawned runner to a Windows job object flagged `KILL_ON_JOB_CLOSE`. The job handle is
/// kept alive for the lifetime of the app, so if LunarQuest exits or crashes the OS closes the
/// handle and terminates the runner — no orphaned emulated-game processes.
#[cfg(windows)]
/// Owned runner job objects, keyed by the PID we spawned. `terminate_pid` uses these handles to
/// tear down the whole process tree with `TerminateJobObject`: no external process-kill utility, no PID
/// reuse race, and no PATH lookup.
#[cfg(windows)]
static JOB_HANDLES: once_cell::sync::Lazy<Mutex<Vec<(u32, isize)>>> =
    once_cell::sync::Lazy::new(|| Mutex::new(Vec::new()));

#[cfg(windows)]
fn attach_kill_on_close_job(child: &mut std::process::Child) -> Result<(), String> {
    use std::os::windows::io::AsRawHandle;
    use windows_sys::Win32::System::JobObjects::{
        AssignProcessToJobObject, CreateJobObjectW, JobObjectExtendedLimitInformation,
        SetInformationJobObject, JOBOBJECT_EXTENDED_LIMIT_INFORMATION,
        JOB_OBJECT_LIMIT_KILL_ON_JOB_CLOSE,
    };

    // If any step fails, the child must not survive unmanaged: kill and reap it, close the job
    // handle, and report the failure. A silently leaked child is an orphaned runner process.
    fn abort_spawn(child: &mut std::process::Child, job: isize, message: &str) -> Result<(), String> {
        unsafe {
            windows_sys::Win32::Foundation::CloseHandle(job);
        }
        let _ = child.kill();
        let _ = child.wait();
        Err(message.to_string())
    }

    unsafe {
        let job = CreateJobObjectW(std::ptr::null(), std::ptr::null());
        if job == 0 {
            return abort_spawn(child, job, "Failed to create runner job object.");
        }

        let mut info: JOBOBJECT_EXTENDED_LIMIT_INFORMATION = std::mem::zeroed();
        info.BasicLimitInformation.LimitFlags = JOB_OBJECT_LIMIT_KILL_ON_JOB_CLOSE;
        let configured = SetInformationJobObject(
            job,
            JobObjectExtendedLimitInformation,
            &info as *const _ as *const core::ffi::c_void,
            std::mem::size_of::<JOBOBJECT_EXTENDED_LIMIT_INFORMATION>() as u32,
        );
        if configured == 0 {
            return abort_spawn(child, job, "Failed to configure runner job object.");
        }

        let process = child.as_raw_handle() as isize;
        if AssignProcessToJobObject(job, process) == 0 {
            return abort_spawn(child, job, "Failed to assign runner to job object.");
        }

        JOB_HANDLES
            .lock()
            .unwrap_or_else(|poisoned| poisoned.into_inner())
            .push((child.id(), job));
    }
    Ok(())
}

/// Insert a session, replacing any live session for the same `exec_name`. The displaced
/// runner is terminated and its sandbox reclaimed — silently dropping the record would orphan
/// the process and leak the sandbox folder.
fn replace_session(record: ActiveGameRecord) {
    let displaced: Vec<ActiveGameRecord> = {
        let mut lock = active_games_lock();
        let (kept, removed): (Vec<_>, Vec<_>) = lock
            .drain(..)
            .partition(|g| g.exec_name != record.exec_name);
        *lock = kept;
        lock.push(record);
        removed
    };
    for old in displaced {
        terminate_pid(old.runner_pid);
        remove_unused_sandbox(&old.sandbox_dir);
    }
}

fn terminate_pid(pid: u32) {
    if pid == 0 {
        return;
    }

    #[cfg(unix)]
    {
        unsafe {
            let _ = libc::kill(pid as i32, libc::SIGTERM);
            // Give the process a short graceful window before enforcing termination.
            std::thread::sleep(std::time::Duration::from_millis(200));
            let _ = libc::kill(pid as i32, libc::SIGKILL);
        }
    }

    #[cfg(windows)]
    {
        use windows_sys::Win32::Foundation::CloseHandle;
        use windows_sys::Win32::System::JobObjects::TerminateJobObject;

        // The runner was launched into a KILL_ON_JOB_CLOSE job that this process owns. Terminating
        // the job takes down the whole tree without spawning a system utility and without reopening a
        // process by PID (which is vulnerable to PID reuse). If the PID is unknown — a stale
        // record from a previous instance — the OS already closed the job handle on exit, which
        // killed the child at that time.
        let owned_job = {
            let mut handles = JOB_HANDLES
                .lock()
                .unwrap_or_else(|poisoned| poisoned.into_inner());
            handles
                .iter()
                .position(|(owned_pid, _)| *owned_pid == pid)
                .map(|index| handles.swap_remove(index).1)
        };
        if let Some(job) = owned_job {
            unsafe {
                let _ = TerminateJobObject(job, 1);
                let _ = CloseHandle(job);
            }
        }
    }
}

/// `pkill -f` interprets its argument as an ERE, so every character that is not a plain path
/// literal must be escaped — otherwise a game filename containing `.`/`(`/`)` could widen the
/// match and kill unrelated user processes.
#[cfg(unix)]
fn pkill_under_path(path: &Path) {
    // Resolve pkill to a fixed system path; PATH lookup would allow a same-user binary shadow.
    let pkill = ["/usr/bin/pkill", "/bin/pkill"]
        .iter()
        .find(|candidate| std::path::Path::new(candidate).is_file());
    let Some(pkill) = pkill else {
        return;
    };
    let raw = path.to_string_lossy();
    let mut pattern = String::with_capacity(raw.len() * 2);
    for ch in raw.chars() {
        if ch.is_ascii_alphanumeric() || matches!(ch, '/' | '-' | '_') {
            pattern.push(ch);
        } else {
            pattern.push('\\');
            pattern.push(ch);
        }
    }
    let _ = std::process::Command::new(pkill)
        .arg("-f")
        .arg(&pattern)
        .output();
}

/// Windows equivalent: kill only processes whose executable path lives under the sandbox
/// folder. Uses sysinfo to enumerate processes by their exe path, so no shell utility is spawned.
#[cfg(windows)]
fn kill_under_path(path: &Path) {
    use sysinfo::{ProcessRefreshKind, ProcessesToUpdate, System, UpdateKind};
    let canonical_prefix = match std::fs::canonicalize(path) {
        Ok(p) => p,
        Err(_) => path.to_path_buf(),
    };
    let mut sys = System::new();
    sys.refresh_processes_specifics(
        ProcessesToUpdate::All,
        true,
        ProcessRefreshKind::nothing().with_exe(UpdateKind::OnlyIfNotSet),
    );
    for (pid, proc) in sys.processes() {
        if let Some(exe) = proc.exe() {
            if let Ok(canonical_exe) = std::fs::canonicalize(exe) {
                if canonical_exe.starts_with(&canonical_prefix) {
                    terminate_pid(pid.as_u32());
                }
            }
        }
    }
}

fn kill_sandbox_processes(sandboxes: &[PathBuf]) {
    for sandbox in sandboxes {
        if sandbox.exists() {
            #[cfg(unix)]
            pkill_under_path(sandbox);
            #[cfg(windows)]
            kill_under_path(sandbox);
        }
    }
}

fn is_record_match(record: &ActiveGameRecord, exec_name: &str, clean_filename: &str) -> bool {
    if record.exec_name == exec_name
        || record.exec_name == clean_filename
        || record.game_name == exec_name
    {
        return true;
    }
    // Only the final path component is compared. The previous `bundle_path.contains(...)` check
    // let a one-character name match an unrelated session on another game.
    Path::new(&record.bundle_path)
        .file_name()
        .and_then(|name| name.to_str())
        .map(|name| name.eq_ignore_ascii_case(clean_filename))
        .unwrap_or(false)
}

/// Delete a sandbox folder only when it is provably the canonical `<sandbox_root>/<app_id>`
/// folder. Corrupted state can never turn this into a recursive delete of a user directory.
fn safe_remove_sandbox(sandbox_dir: &Path) {
    let Some(root) = SANDBOX_ROOT.get() else {
        return;
    };
    let Ok(canonical) = fs::canonicalize(sandbox_dir) else {
        return;
    };
    if canonical == *root {
        return;
    }
    let Ok(relative) = canonical.strip_prefix(root) else {
        return;
    };
    let components: Vec<_> = relative.components().collect();
    // Must be at least one level below the sandbox root and no deeper than a sane session tree.
    if components.is_empty() || components.len() > 8 {
        return;
    }
    // The first component is always the numeric application id.
    let first = components[0].as_os_str().to_string_lossy();
    if first.is_empty() || !first.chars().all(|c| c.is_ascii_digit()) {
        return;
    }
    let _ = fs::remove_dir_all(&canonical);
}

/// Remove a per-application sandbox folder only when no other live session still relies on it
/// (a game can technically have several executables running at once under one `app_id`).
fn remove_unused_sandbox(sandbox_dir: &Path) {
    let still_in_use = ACTIVE_GAMES
        .lock()
        .map(|lock| lock.iter().any(|g| g.sandbox_dir == sandbox_dir))
        .unwrap_or(false);

    if !still_in_use && sandbox_dir.exists() {
        safe_remove_sandbox(sandbox_dir);
    }
}

/// Add extra runtime to a live session so a quest can outlast Discord's heartbeat lag. The
/// runner process (and its native window) stays alive; only the recorded target moves.
pub fn extend_game_emulation(exec_name: &str, extra_seconds: u32) -> Result<ActiveGameRecord, String> {
    let (_, clean_filename) = parse_executable_path(exec_name);
    let extra = extra_seconds.clamp(60, 3_600);

    let mut lock = active_games_lock();
    let updated = lock
        .iter_mut()
        .find(|record| is_record_match(record, exec_name, &clean_filename))
        .map(|record| {
            if record.duration_seconds > 0 {
                record.duration_seconds = record
                    .duration_seconds
                    .saturating_add(extra)
                    .min(86_400);
            }
            record.clone()
        });

    updated.ok_or_else(|| "No active session matched that executable.".to_string())
}

pub fn stop_game_emulation(exec_name: &str) -> Result<(), String> {
    let (_, clean_filename) = parse_executable_path(exec_name);

    // 1. Collect matching sessions first — never run terminate_pid (SIGTERM+grace
    // period+SIGKILL on Unix, TerminateJobObject on Windows) while holding the sessions lock,
    // or every other session command stalls behind the kill window.
    let (matching_sandboxes, matching_pids): (Vec<PathBuf>, Vec<u32>) = {
        let lock = active_games_lock();
        lock.iter()
            .filter(|g| is_record_match(g, exec_name, &clean_filename))
            .map(|g| (g.sandbox_dir.clone(), g.runner_pid))
            .unzip()
    };

    for pid in matching_pids {
        terminate_pid(pid);
    }

    // 2. Best-effort fallback scoped to the sandbox folders: catches a runner that escaped the
    // PID table without ever matching a real game install elsewhere on the system.
    kill_sandbox_processes(&matching_sandboxes);

    // 3. Drop matching records, then clean up the sandbox copies they owned.
    {
        let mut lock = active_games_lock();
        lock.retain(|g| !is_record_match(g, exec_name, &clean_filename));
    }
    for sandbox in matching_sandboxes {
        remove_unused_sandbox(&sandbox);
    }

    Ok(())
}

/// Terminate every active session and delete all temporary sandbox copies. Called on app exit so
/// the process table and `%APPDATA%`/App Support sandbox are left clean.
pub fn cleanup_all_sessions() {
    // Snapshot pids/sandboxes under the lock, then terminate outside it — the panic
    // hook and every exit path call this, and blocking kills must not serialize
    // behind (or deadlock with) other session-table access.
    let (pids, sandboxes): (Vec<u32>, Vec<PathBuf>) = {
        let lock = active_games_lock();
        lock.iter()
            .map(|g| (g.runner_pid, g.sandbox_dir.clone()))
            .unzip()
    };

    for pid in pids {
        terminate_pid(pid);
    }

    {
        let mut lock = active_games_lock();
        lock.clear();
    }

    for sandbox in sandboxes {
        if sandbox.exists() {
            safe_remove_sandbox(&sandbox);
        }
    }
}

/// Kill runner processes left behind by a crash, update, or forced quit and remove their
/// sandbox copies. Runs before any new session exists, so only orphans are affected.
pub fn cleanup_orphaned_sandbox_processes(handle: &AppHandle) {
    let Ok(root) = get_sandbox_dir(handle) else {
        return;
    };
    if !root.exists() {
        return;
    }
    kill_sandbox_processes(std::slice::from_ref(&root));
    if let Ok(entries) = fs::read_dir(&root) {
        for entry in entries.flatten() {
            let path = entry.path();
            if path.is_dir() {
                safe_remove_sandbox(&path);
            }
        }
    }
}

pub fn get_active_games_list() -> Vec<ActiveGameRecord> {
    let lock = active_games_lock();
    lock.clone()
}

fn chrono_timestamp_now() -> i64 {
    std::time::SystemTime::now()
        .duration_since(std::time::UNIX_EPOCH)
        .map(|d| d.as_secs() as i64)
        .unwrap_or(0)
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn test_anti_cheat_denylist_catches_vanguard_and_eac() {
        assert!(is_anti_cheat_protected_executable("VALORANT-Win64-Shipping.exe"));
        assert!(is_anti_cheat_protected_executable("valorant.exe"));
        assert!(is_anti_cheat_protected_executable("League of Legends.exe"));
        assert!(is_anti_cheat_protected_executable("vgc.exe"));
        assert!(is_anti_cheat_protected_executable("vgtray.exe"));
        assert!(is_anti_cheat_protected_executable("EasyAntiCheat.exe"));
        assert!(is_anti_cheat_protected_executable("EasyAntiCheat_EOS.exe"));
        assert!(is_anti_cheat_protected_executable("BEService.exe"));
        assert!(is_anti_cheat_protected_executable("faceitclient.exe"));
        assert!(is_anti_cheat_protected_executable("cod.exe"));
        assert!(is_anti_cheat_protected_executable("cs2.exe"));
        assert!(is_anti_cheat_protected_executable("r5apex.exe"));
        assert!(is_anti_cheat_protected_executable("fortniteclient-win64-shipping.exe"));
        assert!(is_anti_cheat_protected_executable("destiny2.exe"));
        assert!(is_anti_cheat_protected_executable("EAAntiCheat.GameService.exe"));
        // Path prefixed
        assert!(is_anti_cheat_protected_executable("Riot Games/VALORANT/live/VALORANT-Win64-Shipping.exe"));
    }

    #[test]
    fn test_anti_cheat_denylist_allows_normal_games() {
        assert!(!is_anti_cheat_protected_executable("GenshinImpact.exe"));
        assert!(!is_anti_cheat_protected_executable("Warframe.x64.exe"));
        assert!(!is_anti_cheat_protected_executable("Cyberpunk2077.exe"));
        assert!(!is_anti_cheat_protected_executable("ZenlessZoneZero.exe"));
    }

    #[test]
    fn sanitize_filename_rejects_traversal_and_windows_devices() {
        assert_eq!(sanitize_filename(".."), "game_binary");
        assert_eq!(sanitize_filename("."), "game_binary");
        assert_eq!(sanitize_filename("../../evil.exe"), "game_binary");
        assert_eq!(sanitize_filename("..\\..\\evil.exe"), "game_binary");
        assert_eq!(sanitize_filename(""), "game_binary");
        assert_eq!(sanitize_filename("   "), "game_binary");
        assert_eq!(sanitize_filename("CON"), "game_binary");
        assert_eq!(sanitize_filename("CON.txt"), "game_binary");
        assert_eq!(sanitize_filename("nul.exe"), "game_binary");
        assert_eq!(sanitize_filename("LPT1"), "game_binary");
        assert_eq!(sanitize_filename("COM9.log"), "game_binary");
        assert_eq!(sanitize_filename("normal.exe"), "normal.exe");
        assert_eq!(sanitize_filename("game:stream.exe"), "game_stream.exe");
    }

    #[test]
    fn parse_executable_path_cannot_escape_the_sandbox() {
        for raw in [
            "../../evil.exe",
            "..\\..\\evil.exe",
            "/etc/passwd",
            "C:\\Windows\\System32\\cmd.exe",
            "a/../../../b.exe",
        ] {
            let (subpath, filename) = parse_executable_path(raw);
            assert!(!has_forbidden_component(&subpath), "traversal survived for {raw}");
            assert!(!filename.contains(".."), "filename traversal survived for {raw}");
            assert!(!filename.starts_with('/') && !filename.starts_with('\\'));
            assert!(!filename.contains('\0'));
        }
    }

    #[test]
    fn win32_exe_paths_preserve_safe_subfolders_and_extension() {
        let (subpath, filename) = parse_executable_path("win64/Where Winds Meet.exe");
        assert_eq!(subpath, std::path::PathBuf::from("win64"));
        assert_eq!(filename, "Where Winds Meet.exe");
        assert!(filename.ends_with(".exe"));

        let (subpath, filename) = parse_executable_path("mscw/MapleStory.exe");
        assert_eq!(subpath, std::path::PathBuf::from("mscw"));
        assert_eq!(filename, "MapleStory.exe");
    }

    #[test]
    fn session_matching_is_exact_and_never_substring() {
        let record = ActiveGameRecord {
            app_id: 12345678901234567,
            game_name: "Delta Force".to_string(),
            exec_name: "deltaforceclient.exe".to_string(),
            bundle_path: "/tmp/GameLaunchers/12345678901234567/deltaforceclient.exe".to_string(),
            launched_at: 0,
            runner_pid: 4242,
            duration_seconds: 900,
            overlay_style: "themed".to_string(),
            sandbox_dir: std::path::PathBuf::from("/tmp/GameLaunchers/12345678901234567"),
        };
        assert!(is_record_match(&record, "deltaforceclient.exe", "deltaforceclient.exe"));
        assert!(is_record_match(&record, "Delta Force", "x"));
        assert!(!is_record_match(&record, "a", "a"));
        assert!(!is_record_match(&record, "12345678901234567", "12345678901234567"));
    }

    #[cfg(unix)]
    #[test]
    fn runner_loader_rejects_a_symlinked_resource() {
        use std::os::unix::fs::symlink;
        let dir = std::env::temp_dir().join(format!("lq-runner-symlink-{}", std::process::id()));
        let _ = std::fs::remove_dir_all(&dir);
        std::fs::create_dir_all(&dir).expect("create probe dir");
        let real = dir.join("real.bin");
        std::fs::write(&real, b"not-a-real-runner").expect("write probe file");
        let link = dir.join("link.bin");
        symlink(&real, &link).expect("create symlink");
        let error = load_verified_runner(&link).expect_err("symlinked runner must be rejected");
        assert!(error.contains("symlink"), "unexpected error: {error}");
        let _ = std::fs::remove_dir_all(&dir);
    }

    #[cfg(unix)]
    #[test]
    fn sandbox_writer_refuses_a_symlinked_target() {
        use std::os::unix::fs::symlink;
        let dir = std::env::temp_dir().join(format!("lq-write-symlink-{}", std::process::id()));
        let _ = std::fs::remove_dir_all(&dir);
        let root = dir.join("root");
        std::fs::create_dir_all(&root).expect("create sandbox root");
        let outside = dir.join("outside.txt");
        std::fs::write(&outside, b"untouched").expect("write outside file");
        let target = root.join("runner.bin");
        symlink(&outside, &target).expect("create target symlink");
        let error = safe_write_binary(&root, b"payload", &target).expect_err("symlink must be refused");
        assert!(error.contains("symlink"), "unexpected error: {error}");
        assert_eq!(std::fs::read(&outside).expect("read outside"), b"untouched");
        let _ = std::fs::remove_dir_all(&dir);
    }
}
