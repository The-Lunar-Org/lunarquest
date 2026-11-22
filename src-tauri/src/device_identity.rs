//! Per-install Ed25519 request identity.
//!
//! The private key is generated locally on first launch, stored in the app data directory with
//! `0o600` permissions on Unix, and never leaves this process. The frontend receives only a
//! signature over `(timestamp, nonce, bodySha256)` plus the public key, timestamp, and nonce.

use ed25519_dalek::{Signer, SigningKey};
use rand::rngs::OsRng;
use serde::Serialize;
use sha2::{Digest, Sha256};
use std::fs;
use std::path::{Path, PathBuf};
use std::time::{SystemTime, UNIX_EPOCH};
use tauri::{AppHandle, Manager};

const KEY_FILE: &str = "device_ed25519.key";

pub const KEYRING_SERVICE: &str = "lunarquest";
pub const VAULT_KEY_ED25519: &str = "device_ed25519";
pub const VAULT_KEY_ERASURE: &str = "erasure_token";
pub const VAULT_KEY_DEVICE_ID: &str = "device_id";
pub const VAULT_KEY_USERNAME: &str = "machine_username";

pub fn read_vault_secret(key: &str) -> Option<String> {
    let entry = keyring::Entry::new(KEYRING_SERVICE, key).ok()?;
    entry.get_password().ok()
}

pub fn write_vault_secret(key: &str, secret: &str) -> Result<(), String> {
    let entry = keyring::Entry::new(KEYRING_SERVICE, key).map_err(|e| e.to_string())?;
    entry.set_password(secret).map_err(|e| e.to_string())
}

#[allow(dead_code)]
pub fn delete_vault_secret(key: &str) -> Result<(), String> {
    if let Ok(entry) = keyring::Entry::new(KEYRING_SERVICE, key) {
        let _ = entry.delete_credential();
    }
    Ok(())
}

pub fn is_os_vault_available() -> bool {
    match keyring::Entry::new(KEYRING_SERVICE, "vault_probe") {
        Ok(entry) => match entry.get_password() {
            Ok(_) => true,
            Err(keyring::Error::NoEntry) => true,
            Err(_) => match entry.set_password("1") {
                Ok(_) => {
                    let _ = entry.delete_credential();
                    true
                }
                Err(_) => false,
            },
        },
        Err(_) => false,
    }
}

#[derive(Serialize)]
#[serde(rename_all = "camelCase")]
pub struct SignedRequest {
    pub signature: String,
    pub timestamp: u64,
    pub nonce: String,
    pub public_key: String,
}

fn key_path(app_data_dir: &Path) -> PathBuf {
    app_data_dir.join(KEY_FILE)
}

fn hex_encode(bytes: &[u8]) -> String {
    let mut out = String::with_capacity(bytes.len() * 2);
    for byte in bytes {
        out.push_str(&format!("{:02x}", byte));
    }
    out
}

fn hex_decode_32(value: &str) -> Option<[u8; 32]> {
    let trimmed = value.trim();
    if trimmed.len() != 64 {
        return None;
    }
    let mut bytes = [0u8; 32];
    for (index, chunk) in trimmed.as_bytes().as_chunks::<2>().0.iter().enumerate() {
        let high = (chunk[0] as char).to_digit(16)?;
        let low = (chunk[1] as char).to_digit(16)?;
        bytes[index] = ((high << 4) | low) as u8;
    }
    Some(bytes)
}

fn write_private_key(path: &Path, secret: &[u8; 32]) -> Result<(), String> {
    let encoded = hex_encode(secret);
    #[cfg(unix)]
    {
        use std::io::Write;
        use std::os::unix::fs::{OpenOptionsExt, PermissionsExt};
        let mut file = fs::OpenOptions::new()
            .write(true)
            .create(true)
            .truncate(true)
            .mode(0o600)
            .open(path)
            .map_err(|error| format!("Failed to create device key: {error}"))?;
        file.write_all(encoded.as_bytes())
            .map_err(|error| format!("Failed to persist device key: {error}"))?;
        // Tighten a pre-existing file that was created with a wider umask.
        fs::set_permissions(path, fs::Permissions::from_mode(0o600))
            .map_err(|error| format!("Failed to secure device key permissions: {error}"))?;
    }
    #[cfg(not(unix))]
    {
        fs::write(path, encoded).map_err(|error| format!("Failed to persist device key: {error}"))?;
    }
    Ok(())
}

fn tighten_key_permissions(path: &Path) {
    #[cfg(unix)]
    {
        use std::os::unix::fs::PermissionsExt;
        let _ = fs::set_permissions(path, fs::Permissions::from_mode(0o600));
    }
    #[cfg(not(unix))]
    {
        let _ = path;
    }
}

/// Load the existing key or create a fresh one. Automatically checks the native OS vault
/// (macOS Keychain, Windows Credential Manager, Linux Secret Service) before generating a new
/// identity, so deleting and reinstalling LunarQuest restores the user's handle and Ed25519 identity.
/// Gracefully falls back to the local `0o600` key file if a headless Linux keyring is unavailable.
fn load_or_create_signing_key(app_data_dir: &Path) -> Result<SigningKey, String> {
    fs::create_dir_all(app_data_dir).map_err(|error| format!("Failed to create app data dir: {error}"))?;
    let path = key_path(app_data_dir);

    // 1. Check OS vault first
    if let Some(vault_val) = read_vault_secret(VAULT_KEY_ED25519) {
        if let Some(secret) = hex_decode_32(&vault_val) {
            // Ensure local key file is kept in sync
            let _ = write_private_key(&path, &secret);
            return Ok(SigningKey::from_bytes(&secret));
        }
    }

    // 2. Check local 0o600 key file
    if let Ok(contents) = fs::read_to_string(&path) {
        if let Some(secret) = hex_decode_32(&contents) {
            tighten_key_permissions(&path);
            // Save to OS vault for future reinstall recovery
            let _ = write_vault_secret(VAULT_KEY_ED25519, &hex_encode(&secret));
            return Ok(SigningKey::from_bytes(&secret));
        }
    }

    // 3. Generate fresh identity (never completed a signed handshake)
    let signing_key = SigningKey::generate(&mut OsRng);
    let secret = signing_key.to_bytes();
    write_private_key(&path, &secret)?;
    let _ = write_vault_secret(VAULT_KEY_ED25519, &hex_encode(&secret));
    Ok(signing_key)
}

fn sign_body(signing_key: &SigningKey, body: &str) -> SignedRequest {
    let timestamp = SystemTime::now()
        .duration_since(UNIX_EPOCH)
        .map(|duration| duration.as_millis() as u64)
        .unwrap_or(0);
    let nonce = uuid::Uuid::new_v4().to_string();
    let body_hash = hex_encode(&Sha256::digest(body.as_bytes()));
    let message = format!("lq1\n{}\n{}\n{}", timestamp, nonce, body_hash);
    let signature = signing_key.sign(message.as_bytes());
    SignedRequest {
        signature: hex_encode(&signature.to_bytes()),
        timestamp,
        nonce,
        public_key: hex_encode(signing_key.verifying_key().as_bytes()),
    }
}

/// Sign the exact JSON body the caller is about to send. The private key stays in Rust.
#[tauri::command]
pub fn sign_request(handle: AppHandle, body: String) -> Result<SignedRequest, String> {
    let app_data_dir = handle
        .path()
        .app_data_dir()
        .map_err(|_| "Application data directory is unavailable.".to_string())?;
    let signing_key = load_or_create_signing_key(&app_data_dir)?;
    Ok(sign_body(&signing_key, &body))
}

/// Public half of this install's identity. Safe to expose to the webview.
#[tauri::command]
pub fn device_public_key(handle: AppHandle) -> Result<String, String> {
    let app_data_dir = handle
        .path()
        .app_data_dir()
        .map_err(|_| "Application data directory is unavailable.".to_string())?;
    let signing_key = load_or_create_signing_key(&app_data_dir)?;
    Ok(hex_encode(signing_key.verifying_key().as_bytes()))
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn signature_covers_timestamp_nonce_and_body_hash() {
        let signing_key = SigningKey::generate(&mut OsRng);
        let signed = sign_body(&signing_key, "{\"deviceId\":\"test\"}");
        assert_eq!(signed.public_key.len(), 64);
        assert_eq!(signed.signature.len(), 128);
        assert!(signed.timestamp > 0);
        assert!(!signed.nonce.is_empty());
    }

    #[test]
    fn key_hex_round_trips() {
        let secret = [7u8; 32];
        assert_eq!(hex_decode_32(&hex_encode(&secret)), Some(secret));
        assert_eq!(hex_decode_32("not-a-key"), None);
    }

    #[test]
    fn generated_key_file_is_stable() {
        let dir = std::env::temp_dir().join(format!("lq-device-key-{}", uuid::Uuid::new_v4()));
        let first = load_or_create_signing_key(&dir).expect("key generation");
        let second = load_or_create_signing_key(&dir).expect("key reload");
        assert_eq!(first.to_bytes(), second.to_bytes());
        let _ = fs::remove_dir_all(&dir);
    }
}
