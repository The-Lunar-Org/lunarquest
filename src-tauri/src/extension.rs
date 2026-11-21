use std::path::{Path, PathBuf};

// The unpacked extension is embedded at compile time so "Download extension" works offline and
// without relying on resource-path packaging that differs between dev and bundled builds.
const MANIFEST_JSON: &str = include_str!("../../lunarquest-extension/manifest.json");
const CONTENT_JS: &str = include_str!("../../lunarquest-extension/content.js");
const BRIDGE_JS: &str = include_str!("../../lunarquest-extension/bridge.js");
const BACKGROUND_JS: &str = include_str!("../../lunarquest-extension/background.js");
const POPUP_HTML: &str = include_str!("../../lunarquest-extension/popup.html");
const POPUP_JS: &str = include_str!("../../lunarquest-extension/popup.js");
const ICON_32: &[u8] = include_bytes!("../../lunarquest-extension/icons/icon-32.png");
const ICON_48: &[u8] = include_bytes!("../../lunarquest-extension/icons/icon-48.png");
const ICON_128: &[u8] = include_bytes!("../../lunarquest-extension/icons/icon-128.png");

fn reject_symlink(path: &Path) -> Result<(), String> {
    if let Ok(metadata) = std::fs::symlink_metadata(path) {
        if metadata.file_type().is_symlink() {
            return Err(format!(
                "Security Policy Violation: refusing to write through symlink at {:?}.",
                path
            ));
        }
    }
    Ok(())
}

fn write_text(path: &Path, content: &str) -> Result<(), String> {
    reject_symlink(path)?;
    std::fs::write(path, content).map_err(|e| format!("Failed to write {:?}: {}", path, e))
}

fn write_bytes(path: &Path, content: &[u8]) -> Result<(), String> {
    reject_symlink(path)?;
    std::fs::write(path, content).map_err(|e| format!("Failed to write {:?}: {}", path, e))
}

/// Writes the unpacked "Load unpacked" extension into `<download_dir>/LunarQuest-Extension/`
/// and returns the folder path. Existing files are overwritten so the user always gets the
/// version that ships with this build.
///
/// `bridge_url` is injected into `background.js` so real video-quest completions can be reported
/// back to the desktop app's loopback listener. When the listener is unavailable the placeholder
/// is replaced with an empty string and the extension still plays/advances quests — it simply
/// cannot report completions.
pub fn export_extension(download_dir: &Path, bridge_url: Option<&str>) -> Result<PathBuf, String> {
    let target = download_dir.join("LunarQuest-Extension");
    let icons = target.join("icons");
    reject_symlink(&target)?;
    reject_symlink(&icons)?;
    std::fs::create_dir_all(&icons)
        .map_err(|e| format!("Failed to create extension folder {:?}: {}", target, e))?;
    // Re-check after creation: `create_dir_all` follows a pre-existing link, so the final paths
    // must be re-validated before any file is written through them.
    reject_symlink(&target)?;
    reject_symlink(&icons)?;

    let background = BACKGROUND_JS.replace("__LQ_BRIDGE_URL__", bridge_url.unwrap_or(""));

    write_text(&target.join("manifest.json"), MANIFEST_JSON)?;
    write_text(&target.join("content.js"), CONTENT_JS)?;
    write_text(&target.join("bridge.js"), BRIDGE_JS)?;
    write_text(&target.join("background.js"), &background)?;
    write_text(&target.join("popup.html"), POPUP_HTML)?;
    write_text(&target.join("popup.js"), POPUP_JS)?;
    write_bytes(&icons.join("icon-32.png"), ICON_32)?;
    write_bytes(&icons.join("icon-48.png"), ICON_48)?;
    write_bytes(&icons.join("icon-128.png"), ICON_128)?;

    Ok(target)
}
