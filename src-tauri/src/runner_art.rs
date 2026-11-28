//! Runner overlay art resolution.
//!
//! The runner process is deliberately offline, so the desktop app resolves the game's icon and
//! writes a validated local copy into the session sandbox. The runner only ever sees a file path.
//!
//! Accepted sources: the Discord application icon / catalog artwork URL supplied by the UI
//! (`https://` only), validated by magic bytes. Anything else falls back to the built-in mark
//! drawn by the runner.

use std::path::{Path, PathBuf};
use std::time::Duration;

const MAX_ART_BYTES: usize = 4 * 1024 * 1024;
const MAX_URL_LENGTH: usize = 2048;

/// Download and validate one overlay image into `app_folder`.
pub async fn prepare(app_folder: &Path, art_url: Option<&str>) -> Option<PathBuf> {
    let url = art_url?.trim();
    if url.is_empty() || url.len() > MAX_URL_LENGTH {
        return None;
    }
    crate::net_guard::validate_https_url(url).await.ok()?;

    let client = reqwest::Client::builder()
        .redirect(reqwest::redirect::Policy::none())
        .https_only(true)
        .timeout(Duration::from_secs(7))
        .build()
        .ok()?;
    let mut response = client.get(url).send().await.ok()?;
    if !response.status().is_success() {
        return None;
    }
    if response.content_length().unwrap_or(0) as usize > MAX_ART_BYTES {
        return None;
    }

    let mut bytes: Vec<u8> = Vec::new();
    while let Some(chunk) = response.chunk().await.ok()? {
        if bytes.len().saturating_add(chunk.len()) > MAX_ART_BYTES {
            return None;
        }
        bytes.extend_from_slice(&chunk);
    }

    let extension = sniff(&bytes)?;
    clear_previous(app_folder);
    let path = app_folder.join(format!("overlay-art.{extension}"));
    crate::secure_fs::write_private(&path, &bytes).ok()?;
    Some(path)
}

fn sniff(bytes: &[u8]) -> Option<&'static str> {
    if bytes.len() < 12 {
        return None;
    }
    if bytes.starts_with(&[0x89, 0x50, 0x4E, 0x47, 0x0D, 0x0A, 0x1A, 0x0A]) {
        return Some("png");
    }
    if bytes.starts_with(&[0xFF, 0xD8, 0xFF]) {
        return Some("jpg");
    }
    if bytes.starts_with(b"BM") {
        return Some("bmp");
    }
    None
}

fn clear_previous(app_folder: &Path) {
    for extension in ["png", "jpg", "bmp", "webp"] {
        let _ = std::fs::remove_file(app_folder.join(format!("overlay-art.{extension}")));
    }
}
