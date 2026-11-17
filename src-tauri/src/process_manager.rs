use serde::{Deserialize, Serialize};
use std::fs;
use std::path::PathBuf;
use std::sync::Mutex;
use tauri::{path::BaseDirectory, AppHandle, Manager};

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct GameLaunchConfig {
    pub app_id: u64,
    pub game_name: String,
    pub exec_name: String,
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
}

static ACTIVE_GAMES: once_cell::sync::Lazy<Mutex<Vec<ActiveGameRecord>>> =
    once_cell::sync::Lazy::new(|| Mutex::new(Vec::new()));

fn get_sandbox_dir(handle: &AppHandle) -> Result<PathBuf, String> {
    let app_data_dir = handle
        .path()
        .app_data_dir()
        .map_err(|e| format!("Failed to resolve app data dir: {}", e))?;
    let games_dir = app_data_dir.join("simulated_games");
    fs::create_dir_all(&games_dir)
        .map_err(|e| format!("Failed to create simulated games dir: {}", e))?;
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

/// Strip characters that are unsafe for filesystem paths but keep the characters that
/// appear in real game executable names (spaces, dots, hyphens, underscores, commas, parentheses).
pub fn sanitize_filename(name: &str) -> String {
    let sanitized: String = name.chars()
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
        .collect();

    // Prevent directory traversal or empty/hidden filenames
    let trimmed = sanitized.trim_matches(['.', ' ']).to_string();
    if trimmed.is_empty() || trimmed.contains("..") {
        "game_binary".to_string()
    } else {
        trimmed
    }
}

/// Separates subpath and sanitized filename from executable path.
/// Discord detectable games sometimes use relative paths like:
/// - "_retail_/wow-64.exe"
/// - "win64/stormground.exe"
/// - "bin\Shipping.exe"
/// - ">javaw.exe"
pub fn parse_executable_path(name: &str) -> (PathBuf, String) {
    let clean = name.trim().trim_start_matches(['>', '<']);
    let normalized = clean.replace('\\', "/");
    let mut parts: Vec<&str> = normalized.split('/').filter(|s| !s.is_empty()).collect();

    if parts.is_empty() {
        return (PathBuf::new(), "game.exe".to_string());
    }

    let file_part = parts.pop().unwrap_or("game.exe");
    let clean_filename = sanitize_filename(file_part);

    let mut subpath = PathBuf::new();
    for part in parts {
        let clean_dir = sanitize_filename(part);
        if !clean_dir.is_empty() {
            subpath.push(clean_dir);
        }
    }

    (subpath, clean_filename)
}

pub fn spawn_game_emulation(handle: &AppHandle, config: GameLaunchConfig) -> Result<ActiveGameRecord, String> {
    let runner_src = resolve_runner_resource(handle)?;
    if !runner_src.exists() {
        return Err(format!(
            "Embedded runner binary not found at {:?}. Please run build-runners first.",
            runner_src
        ));
    }

    let games_dir = get_sandbox_dir(handle)?;
    let app_folder = games_dir.join(config.app_id.to_string());
    fs::create_dir_all(&app_folder)
        .map_err(|e| format!("Failed to create app folder: {}", e))?;

    let (subpath, clean_exec) = parse_executable_path(&config.exec_name);

    // CRIT-05: Path traversal prevention & sandbox boundary validation
    let proposed_subpath = PathBuf::from(config.app_id.to_string()).join(&subpath);
    let proposed_str = proposed_subpath.to_string_lossy();
    if proposed_str.contains("..") || proposed_str.starts_with('/') || proposed_str.starts_with('\\') {
        return Err(format!(
            "Security Policy Violation: Executable path contains illegal traversal elements: {:?}",
            config.exec_name
        ));
    }
    if clean_exec.contains("..") || clean_exec.starts_with('/') || clean_exec.starts_with('\\') {
        return Err(format!(
            "Security Policy Violation: Executable filename contains illegal traversal elements: {:?}",
            clean_exec
        ));
    }

    let target_dir = if subpath.as_os_str().is_empty() {
        app_folder.clone()
    } else {
        let p = app_folder.join(&subpath);
        fs::create_dir_all(&p)
            .map_err(|e| format!("Failed to create executable subfolder {:?}: {}", p, e))?;
        p
    };

    let is_bundle = clean_exec.ends_with(".app");

    #[cfg(target_os = "macos")]
    {
        let final_bundle_path: PathBuf;
        if is_bundle {
            let bundle_path = target_dir.join(&clean_exec);
            let macos_dir = bundle_path.join("Contents/MacOS");
            fs::create_dir_all(&macos_dir)
                .map_err(|e| format!("Failed to create bundle directories: {}", e))?;

            let binary_name = clean_exec.strip_suffix(".app").unwrap_or(&clean_exec);
            let dst_binary = macos_dir.join(binary_name);
            fs::copy(&runner_src, &dst_binary)
                .map_err(|e| format!("Failed to copy runner binary to bundle: {}", e))?;

            use std::os::unix::fs::PermissionsExt;
            let mut perms = fs::metadata(&dst_binary)
                .map_err(|e| format!("Failed to read metadata: {}", e))?
                .permissions();
            perms.set_mode(0o755);
            fs::set_permissions(&dst_binary, perms)
                .map_err(|e| format!("Failed to set permissions: {}", e))?;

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
    <string>com.projectlunar.sim.{binary}</string>
    <key>CFBundleName</key>
    <string>{title}</string>
    <key>CFBundlePackageType</key>
    <string>APPL</string>
    <key>CFBundleShortVersionString</key>
    <string>1.0.0</string>
    <key>LSMinimumSystemVersion</key>
    <string>11.0</string>
</dict>
</plist>"#,
                title = config.game_name,
                binary = binary_name
            );

            fs::write(bundle_path.join("Contents/Info.plist"), info_plist_content)
                .map_err(|e| format!("Failed to write Info.plist: {}", e))?;

            // Spawn the bundle binary directly to guarantee long-lived process PID
            // that matches the CFBundleExecutable and stays alive for the entire quest session
            let mut cmd = std::process::Command::new(&dst_binary);
            cmd.args(["--title", &config.game_name]);

            let child = cmd
                .spawn()
                .map_err(|e| format!("Failed to spawn bundle executable {:?}: {}", dst_binary, e))?;
            let runner_pid = child.id();

            final_bundle_path = bundle_path;

            let record = ActiveGameRecord {
                app_id: config.app_id,
                game_name: config.game_name,
                exec_name: config.exec_name,
                bundle_path: final_bundle_path.to_string_lossy().to_string(),
                launched_at: chrono_timestamp_now(),
                runner_pid,
            };

            let mut lock = ACTIVE_GAMES.lock().unwrap();
            lock.retain(|g| g.exec_name != record.exec_name);
            lock.push(record.clone());

            return Ok(record);
        } else {
            let direct_binary = target_dir.join(&clean_exec);
            fs::copy(&runner_src, &direct_binary)
                .map_err(|e| format!("Failed to copy runner binary: {}", e))?;

            use std::os::unix::fs::PermissionsExt;
            let mut perms = fs::metadata(&direct_binary)
                .map_err(|e| format!("Failed to read metadata: {}", e))?
                .permissions();
            perms.set_mode(0o755);
            fs::set_permissions(&direct_binary, perms)
                .map_err(|e| format!("Failed to set permissions: {}", e))?;

            let mut cmd = std::process::Command::new(&direct_binary);
            cmd.args(["--title", &config.game_name]);
            let child = cmd
                .spawn()
                .map_err(|e| format!("Failed to spawn process {:?}: {}", direct_binary, e))?;
            let runner_pid = child.id();

            final_bundle_path = direct_binary;

            let record = ActiveGameRecord {
                app_id: config.app_id,
                game_name: config.game_name,
                exec_name: config.exec_name,
                bundle_path: final_bundle_path.to_string_lossy().to_string(),
                launched_at: chrono_timestamp_now(),
                runner_pid,
            };

            let mut lock = ACTIVE_GAMES.lock().unwrap();
            lock.retain(|g| g.exec_name != record.exec_name);
            lock.push(record.clone());

            return Ok(record);
        }
    }

    #[cfg(target_os = "windows")]
    {
        let final_exec_name = if clean_exec.to_lowercase().ends_with(".exe") {
            clean_exec.clone()
        } else {
            format!("{}.exe", clean_exec)
        };

        let target_exe = target_dir.join(&final_exec_name);
        fs::copy(&runner_src, &target_exe)
            .map_err(|e| format!("Failed to copy runner executable: {}", e))?;

        let mut cmd = std::process::Command::new(&target_exe);
        cmd.args(["--title", &config.game_name]);
        let child = cmd
            .spawn()
            .map_err(|e| format!("Failed to spawn Windows process: {}", e))?;
        let runner_pid = child.id();

        let record = ActiveGameRecord {
            app_id: config.app_id,
            game_name: config.game_name,
            exec_name: config.exec_name,
            bundle_path: target_exe.to_string_lossy().to_string(),
            launched_at: chrono_timestamp_now(),
            runner_pid,
        };

        let mut lock = ACTIVE_GAMES.lock().unwrap();
        lock.retain(|g| g.exec_name != record.exec_name);
        lock.push(record.clone());

        return Ok(record);
    }

    #[cfg(target_os = "linux")]
    {
        let target_bin = target_dir.join(&clean_exec);
        fs::copy(&runner_src, &target_bin)
            .map_err(|e| format!("Failed to copy Linux runner binary: {}", e))?;

        use std::os::unix::fs::PermissionsExt;
        let mut perms = fs::metadata(&target_bin)
            .map_err(|e| format!("Failed to read metadata: {}", e))?
            .permissions();
        perms.set_mode(0o755);
        fs::set_permissions(&target_bin, perms)
            .map_err(|e| format!("Failed to set permissions: {}", e))?;

        let mut cmd = std::process::Command::new(&target_bin);
        cmd.args(["--title", &config.game_name]);
        let child = cmd
            .spawn()
            .map_err(|e| format!("Failed to spawn Linux process: {}", e))?;
        let runner_pid = child.id();

        let record = ActiveGameRecord {
            app_id: config.app_id,
            game_name: config.game_name,
            exec_name: config.exec_name,
            bundle_path: target_bin.to_string_lossy().to_string(),
            launched_at: chrono_timestamp_now(),
            runner_pid,
        };

        let mut lock = ACTIVE_GAMES.lock().unwrap();
        lock.retain(|g| g.exec_name != record.exec_name);
        lock.push(record.clone());

        return Ok(record);
    }

    #[cfg(not(any(target_os = "macos", target_os = "windows", target_os = "linux")))]
    {
        Err("Unsupported operating system for local game emulation.".to_string())
    }
}

pub fn stop_game_emulation(exec_name: &str) -> Result<(), String> {
    let (_, clean_filename) = parse_executable_path(exec_name);
    let binary_name_no_ext = clean_filename
        .strip_suffix(".app")
        .or_else(|| clean_filename.strip_suffix(".exe"))
        .unwrap_or(&clean_filename);

    // 1. Terminate all matching active game records by their exact PID
    {
        let lock = ACTIVE_GAMES.lock().unwrap();
        for g in lock.iter() {
            if g.exec_name == exec_name
                || g.exec_name == clean_filename
                || g.game_name == exec_name
                || g.bundle_path.contains(&clean_filename)
            {
                if g.runner_pid > 0 {
                    #[cfg(unix)]
                    {
                        unsafe {
                            let _ = libc::kill(g.runner_pid as i32, libc::SIGTERM);
                            // Graceful termination window before force kill
                            std::thread::sleep(std::time::Duration::from_millis(200));
                            let _ = libc::kill(g.runner_pid as i32, libc::SIGKILL);
                        }
                    }
                    #[cfg(windows)]
                    {
                        let _ = std::process::Command::new("taskkill")
                            .args(["/F", "/PID", &g.runner_pid.to_string()])
                            .output();
                    }
                }
            }
        }
    }

    // 2. Fallback process-name cleanup
    #[cfg(target_os = "macos")]
    {
        let _ = std::process::Command::new("pkill")
            .arg("-x")
            .arg(binary_name_no_ext)
            .output();

        let _ = std::process::Command::new("pkill")
            .arg("-x")
            .arg(&clean_filename)
            .output();

        let pattern = format!("{}/Contents/MacOS", clean_filename);
        let _ = std::process::Command::new("pkill")
            .arg("-f")
            .arg(&pattern)
            .output();
    }

    #[cfg(target_os = "windows")]
    {
        let win_target = if clean_filename.to_lowercase().ends_with(".exe") {
            clean_filename.clone()
        } else {
            format!("{}.exe", clean_filename)
        };
        let _ = std::process::Command::new("taskkill")
            .arg("/F")
            .arg("/IM")
            .arg(&win_target)
            .output();
    }

    #[cfg(target_os = "linux")]
    {
        let _ = std::process::Command::new("pkill")
            .arg("-f")
            .arg(binary_name_no_ext)
            .output();
    }

    let mut lock = ACTIVE_GAMES.lock().unwrap();
    lock.retain(|g| {
        g.exec_name != exec_name
            && g.exec_name != clean_filename
            && !g.bundle_path.contains(&clean_filename)
    });
    Ok(())
}

pub fn get_active_games_list() -> Vec<ActiveGameRecord> {
    let lock = ACTIVE_GAMES.lock().unwrap();
    lock.clone()
}

fn chrono_timestamp_now() -> i64 {
    std::time::SystemTime::now()
        .duration_since(std::time::UNIX_EPOCH)
        .map(|d| d.as_secs() as i64)
        .unwrap_or(0)
}
