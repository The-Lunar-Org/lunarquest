//! Durable local state that survives crashes, power loss, and the end of every remote service.
//!
//! Every document here is written atomically, read defensively, and repaired instead of crashing:
//! a corrupted file is moved aside to a timestamped `.bak` and re-initialised with clean defaults.

use serde::de::DeserializeOwned;
use serde::{Deserialize, Serialize};
use std::path::{Path, PathBuf};

use crate::detectable_games::{write_cache_atomic, DetectableExecutable};

pub const SETTINGS_FILE: &str = "settings.json";
pub const USER_STATE_FILE: &str = "user_state.json";

/// Static legal-policy version for the onboarding / ToS acceptance record.
///
/// This is intentionally decoupled from `CARGO_PKG_VERSION`: shipping a new app release must never
/// re-open the onboarding wizard. Bump this only for an explicit, material legal-policy change that
/// requires renewed consent.
pub const ONBOARDING_POLICY_VERSION: &str = "2";

/// Hard ceilings so a hostile or corrupted file can never exhaust memory.
const MAX_STATE_BYTES: u64 = 4 * 1024 * 1024;
const MAX_PINNED_GAMES: usize = 500;
const MAX_CUSTOM_GAMES: usize = 500;
pub const MAX_LEDGER_ENTRIES: usize = 500;

fn default_quest_duration() -> u32 {
    15 * 60
}

fn now_seconds() -> i64 {
    std::time::SystemTime::now()
        .duration_since(std::time::UNIX_EPOCH)
        .map(|duration| duration.as_secs() as i64)
        .unwrap_or(0)
}

fn clean_text(value: &str, max_len: usize) -> String {
    value
        .chars()
        .filter(|c| !c.is_control())
        .take(max_len)
        .collect::<String>()
        .trim()
        .to_string()
}

#[derive(Debug, Clone, Serialize, Deserialize, PartialEq)]
#[serde(rename_all = "camelCase", default)]
pub struct AppSettings {
    /// 0 means "continuous until stopped". Otherwise 60–86400 seconds.
    pub quest_duration_seconds: u32,
    /// Optional user-hosted registry endpoint; always HTTPS.
    pub custom_registry_url: Option<String>,
    pub auto_sync_registry: bool,
    /// Safe Pace Mode (default on): one active session, natural jitter, and queue cooldowns.
    pub safe_pace: bool,
    pub machine_username: Option<String>,
    pub leaderboard_opt_in: bool,
    pub sound_enabled: bool,
    pub theme: String,
    pub density: String,
    pub device_id: Option<String>,
    pub erasure_token: Option<String>,
    pub onboarding_accepted: bool,
    /// Static onboarding/legal-policy version, never the application version. Older builds wrote
    /// `onboardingVersion` / `onboarding_version` here (for example `1.9.2`), which is migrated on
    /// load instead of prompting the user again after every update.
    #[serde(default, alias = "onboardingVersion", alias = "onboarding_version")]
    pub onboarding_policy_version: String,
    /// Update channel: `stable` (default) or `beta`. Both consume the same signed binaries;
    /// the channel only selects which edge feed the updater asks for.
    pub release_channel: String,
    /// Native runner HUD style: `auto` (default), `minimal`, `themed`, `animated`, or `card`.
    pub runner_overlay: String,
}

impl Default for AppSettings {
    fn default() -> Self {
        Self {
            quest_duration_seconds: default_quest_duration(),
            custom_registry_url: None,
            auto_sync_registry: true,
            safe_pace: true,
            machine_username: None,
            leaderboard_opt_in: false,
            sound_enabled: true,
            theme: "system".to_string(),
            density: "comfortable".to_string(),
            device_id: None,
            erasure_token: None,
            onboarding_accepted: false,
            onboarding_policy_version: String::new(),
            release_channel: "stable".to_string(),
            runner_overlay: "auto".to_string(),
        }
    }
}

impl AppSettings {
    pub fn normalize(mut self) -> Result<Self, String> {
        if self.quest_duration_seconds != 0 {
            self.quest_duration_seconds = self.quest_duration_seconds.clamp(60, 86_400);
        }

        self.machine_username = self.machine_username.map(|name| {
            name.chars()
                .filter(|c| c.is_ascii_alphanumeric() || *c == '_' || *c == '-')
                .take(24)
                .collect::<String>()
                .to_lowercase()
        });

        self.device_id = self.device_id.map(|id| clean_text(&id, 128));
        self.erasure_token = self.erasure_token.map(|tok| clean_text(&tok, 128));

        // Only two update channels exist. Anything else (hand-edited config, older build)
        // collapses to stable so the client can never point itself at an unknown feed.
        self.release_channel = match self.release_channel.trim().to_ascii_lowercase().as_str() {
            "beta" => "beta".to_string(),
            _ => "stable".to_string(),
        };

        // Only the five shipped overlay modes are accepted; anything else falls back to auto.
        self.runner_overlay = match self.runner_overlay.trim().to_ascii_lowercase().as_str() {
            "minimal" => "minimal".to_string(),
            "themed" => "themed".to_string(),
            "animated" => "animated".to_string(),
            "card" => "card".to_string(),
            _ => "auto".to_string(),
        };

        self.custom_registry_url = match self.custom_registry_url {
            None => None,
            Some(raw) => {
                let trimmed = raw.trim();
                if trimmed.is_empty() {
                    None
                } else if trimmed.len() > 2048
                    || crate::net_guard::validate_https_url_syntax(trimmed).is_err()
                    || trimmed.chars().any(|c| c.is_whitespace() || c.is_control())
                {
                    return Err(
                        "Custom registry URL must be a single HTTPS address (max 2048 characters)."
                            .to_string(),
                    );
                } else {
                    Some(trimmed.to_string())
                }
            }
        };

        // Onboarding policy migration.
        //
        // Legacy files either have no policy field, or they stored the *application* version
        // (`1.8.7`, `1.9.0`, `v1.9.2`, ...). Both cases mean the user already completed onboarding:
        // rebind them to the static policy version and preserve acceptance. A genuine policy bump
        // (for example `1` -> `2`) clears acceptance so renewed consent can be collected.
        let stored = self.onboarding_policy_version.trim().to_string();
        if stored.is_empty() {
            if self.onboarding_accepted {
                self.onboarding_policy_version = ONBOARDING_POLICY_VERSION.to_string();
            }
        } else if stored != ONBOARDING_POLICY_VERSION {
            let legacy_app_version = stored
                .strip_prefix('v')
                .unwrap_or(&stored)
                .contains('.');
            if legacy_app_version {
                self.onboarding_accepted = true;
                self.onboarding_policy_version = ONBOARDING_POLICY_VERSION.to_string();
            } else {
                self.onboarding_accepted = false;
            }
        }

        Ok(self)
    }
}

#[derive(Debug, Clone, Default, Serialize, Deserialize)]
#[serde(rename_all = "camelCase", default)]
pub struct CustomGame {
    pub id: String,
    pub name: String,
    pub executables: Vec<DetectableExecutable>,
    /// Per-game override. 0 means continuous; `null` inherits the app-wide setting.
    pub quest_duration_seconds: Option<u32>,
    pub category: Option<String>,
}

#[derive(Debug, Clone, Serialize, Deserialize, Default)]
#[serde(rename_all = "camelCase", default)]
pub struct LedgerEntry {
    /// Stable de-duplication key so repeated ticks never double-count a session.
    pub key: String,
    pub app_id: String,
    pub game_name: String,
    pub completed_at: i64,
    pub duration_minutes: u32,
    pub orbs: u32,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase", default)]
pub struct UserState {
    pub schema_version: u32,
    pub pinned_game_ids: Vec<String>,
    pub custom_games: Vec<CustomGame>,
    pub ledger: Vec<LedgerEntry>,
}

impl Default for UserState {
    fn default() -> Self {
        Self {
            schema_version: 1,
            pinned_game_ids: Vec::new(),
            custom_games: Vec::new(),
            ledger: Vec::new(),
        }
    }
}

impl UserState {
    fn normalize(mut self) -> Self {
        self.schema_version = 1;
        self.pinned_game_ids = self
            .pinned_game_ids
            .into_iter()
            .map(|id| clean_text(&id, 32))
            .filter(|id| !id.is_empty())
            .fold(Vec::new(), |mut acc, id| {
                if !acc.contains(&id) && acc.len() < MAX_PINNED_GAMES {
                    acc.push(id);
                }
                acc
            });

        self.custom_games.truncate(MAX_CUSTOM_GAMES);
        for game in &mut self.custom_games {
            game.id = clean_text(&game.id, 32);
            game.name = clean_text(&game.name, 128);
            game.executables.truncate(16);
            for executable in &mut game.executables {
                executable.name = clean_text(&executable.name, 256);
                executable.os = match executable.os.trim().to_ascii_lowercase().as_str() {
                    "darwin" | "macos" | "mac" => "darwin".to_string(),
                    "linux" => "linux".to_string(),
                    _ => "win32".to_string(),
                };
            }
            // Traversal, absolute paths, alternate data streams, and control characters must not
            // survive into the persisted library that later feeds the spawn path.
            game.executables
                .retain(|executable| crate::detectable_games::is_safe_executable_name(&executable.name));
            if let Some(duration) = game.quest_duration_seconds {
                game.quest_duration_seconds = if duration == 0 {
                    Some(0)
                } else {
                    Some(duration.clamp(60, 86_400))
                };
            }
            if let Some(category) = &game.category {
                game.category = Some(clean_text(category, 64));
            }
        }
        self.custom_games
            .retain(|game| !game.name.is_empty() && !game.executables.is_empty());

        for entry in &mut self.ledger {
            entry.key = clean_text(&entry.key, 160);
            entry.app_id = clean_text(&entry.app_id, 32);
            entry.game_name = clean_text(&entry.game_name, 128);
            entry.duration_minutes = entry.duration_minutes.min(24 * 60);
            entry.orbs = entry.orbs.min(1_000_000);
        }
        if self.ledger.len() > MAX_LEDGER_ENTRIES {
            let excess = self.ledger.len() - MAX_LEDGER_ENTRIES;
            self.ledger.drain(0..excess);
        }

        self
    }
}

#[derive(Debug, Clone, Serialize, Deserialize, Default)]
#[serde(rename_all = "camelCase")]
pub struct LedgerSummary {
    pub total_quests: u32,
    pub total_minutes: u32,
    pub total_orbs: u32,
    pub entries: Vec<LedgerEntry>,
}

/// Move an unreadable document aside so the original bytes are never silently destroyed.
fn backup_corrupt(path: &Path) {
    if !path.exists() {
        return;
    }
    let backup = path.with_extension(format!("corrupt-{}.bak", now_seconds()));
    let _ = std::fs::rename(path, backup);
}

fn read_json<T: DeserializeOwned + Default>(path: &Path) -> T {
    let metadata = match std::fs::metadata(path) {
        Ok(metadata) => metadata,
        Err(_) => return T::default(),
    };
    if !metadata.is_file() {
        return T::default();
    }
    if metadata.len() > MAX_STATE_BYTES {
        backup_corrupt(path);
        return T::default();
    }

    let text = match std::fs::read_to_string(path) {
        Ok(text) => text,
        Err(_) => return T::default(),
    };
    if text.trim().is_empty() {
        return T::default();
    }

    match serde_json::from_str::<T>(&text) {
        Ok(value) => value,
        Err(_) => {
            backup_corrupt(path);
            T::default()
        }
    }
}

fn write_json<T: Serialize>(path: &Path, value: &T) -> Result<(), String> {
    let text = serde_json::to_string_pretty(value)
        .map_err(|error| format!("Failed to serialize local state: {}", error))?;
    write_cache_atomic(path, text.as_bytes())
        .map_err(|error| format!("Failed to persist local state: {}", error))
}

pub fn settings_path(app_data_dir: &Path) -> PathBuf {
    app_data_dir.join(SETTINGS_FILE)
}

pub fn user_state_path(app_data_dir: &Path) -> PathBuf {
    app_data_dir.join(USER_STATE_FILE)
}

pub fn load_settings(app_data_dir: &Path) -> AppSettings {
    let mut settings = read_json::<AppSettings>(&settings_path(app_data_dir))
        .normalize()
        .unwrap_or_default();

    // Auto-restore the anonymous device identifiers from the OS vault after a reinstall.
    let mut restored = false;
    if settings.device_id.is_none() {
        if let Some(val) = crate::device_identity::read_vault_secret(crate::device_identity::VAULT_KEY_DEVICE_ID) {
            settings.device_id = Some(val);
            restored = true;
        }
    }
    if settings.erasure_token.is_none() {
        if let Some(val) = crate::device_identity::read_vault_secret(crate::device_identity::VAULT_KEY_ERASURE) {
            settings.erasure_token = Some(val);
            restored = true;
        }
    }

    if restored {
        let _ = write_json(&settings_path(app_data_dir), &settings);
    }

    settings
}

pub fn save_settings(app_data_dir: &Path, settings: AppSettings) -> Result<AppSettings, String> {
    let normalized = settings.normalize()?;
    std::fs::create_dir_all(app_data_dir)
        .map_err(|error| format!("Failed to create app data directory: {}", error))?;
    crate::secure_fs::set_private_dir_permissions(app_data_dir);
    write_json(&settings_path(app_data_dir), &normalized)?;

    // Persist anonymous device identifiers into the OS vault.
    if let Some(ref dev_id) = normalized.device_id {
        let _ = crate::device_identity::write_vault_secret(crate::device_identity::VAULT_KEY_DEVICE_ID, dev_id);
    }
    if let Some(ref tok) = normalized.erasure_token {
        let _ = crate::device_identity::write_vault_secret(crate::device_identity::VAULT_KEY_ERASURE, tok);
    }

    Ok(normalized)
}

pub fn load_user_state(app_data_dir: &Path) -> UserState {
    read_json::<UserState>(&user_state_path(app_data_dir)).normalize()
}

pub fn save_user_state(app_data_dir: &Path, state: UserState) -> Result<UserState, String> {
    let normalized = state.normalize();
    std::fs::create_dir_all(app_data_dir)
        .map_err(|error| format!("Failed to create app data directory: {}", error))?;
    crate::secure_fs::set_private_dir_permissions(app_data_dir);
    write_json(&user_state_path(app_data_dir), &normalized)?;
    Ok(normalized)
}

pub fn ledger_summary(app_data_dir: &Path) -> LedgerSummary {
    summarize(&load_user_state(app_data_dir))
}

fn summarize(state: &UserState) -> LedgerSummary {
    let mut entries = state.ledger.clone();
    entries.sort_by_key(|a| std::cmp::Reverse(a.completed_at));
    LedgerSummary {
        total_quests: entries.len() as u32,
        total_minutes: entries.iter().map(|entry| entry.duration_minutes).sum(),
        total_orbs: entries.iter().map(|entry| entry.orbs).sum(),
        entries,
    }
}

pub fn record_completion(
    app_data_dir: &Path,
    key: &str,
    app_id: &str,
    game_name: &str,
    duration_minutes: u32,
    orbs: u32,
) -> Result<LedgerSummary, String> {
    let mut state = load_user_state(app_data_dir);
    let key = clean_text(key, 160);
    if key.is_empty() {
        return Err("A completion key is required.".to_string());
    }
    if state.ledger.iter().any(|entry| entry.key == key) {
        return Ok(summarize(&state));
    }

    state.ledger.push(LedgerEntry {
        key,
        app_id: clean_text(app_id, 32),
        game_name: clean_text(game_name, 128),
        completed_at: now_seconds(),
        duration_minutes: duration_minutes.min(24 * 60),
        orbs: orbs.min(1_000_000),
    });
    if state.ledger.len() > MAX_LEDGER_ENTRIES {
        let excess = state.ledger.len() - MAX_LEDGER_ENTRIES;
        state.ledger.drain(0..excess);
    }

    let saved = save_user_state(app_data_dir, state)?;
    Ok(summarize(&saved))
}

#[cfg(test)]
mod tests {
    use super::*;

    fn temp_dir(label: &str) -> PathBuf {
        let dir = std::env::temp_dir().join(format!(
            "lunarquest-test-{}-{}-{}",
            label,
            std::process::id(),
            std::time::SystemTime::now()
                .duration_since(std::time::UNIX_EPOCH)
                .map(|duration| duration.as_nanos())
                .unwrap_or(0)
        ));
        std::fs::create_dir_all(&dir).expect("temp dir");
        dir
    }

    #[test]
    fn settings_default_and_validation() {
        let dir = temp_dir("settings");
        let defaults = load_settings(&dir);
        assert_eq!(defaults.quest_duration_seconds, 900);

        let saved = save_settings(
            &dir,
            AppSettings {
                quest_duration_seconds: 10,
                custom_registry_url: Some("https://example.com/catalog.json".to_string()),
                auto_sync_registry: true,
                safe_pace: true,
                ..AppSettings::default()
            },
        )
        .expect("saves");
        assert_eq!(saved.quest_duration_seconds, 60);
        assert_eq!(load_settings(&dir), saved);

        let rejected = save_settings(
            &dir,
            AppSettings {
                custom_registry_url: Some("http://insecure.example/catalog.json".to_string()),
                ..AppSettings::default()
            },
        );
        assert!(rejected.is_err());
        let _ = std::fs::remove_dir_all(dir);
    }

    #[test]
    fn onboarding_migrates_legacy_app_versions_without_re_prompting() {
        let legacy: AppSettings = serde_json::from_str(
            r#"{
                "onboardingAccepted": false,
                "onboardingVersion": "v1.9.2",
                "machineUsername": "lunar-keep",
                "leaderboardOptIn": true
            }"#,
        )
        .expect("legacy settings parse");
        let migrated = legacy.normalize().expect("migrates");
        assert!(migrated.onboarding_accepted);
        assert_eq!(migrated.onboarding_policy_version, ONBOARDING_POLICY_VERSION);
        assert_eq!(migrated.machine_username.as_deref(), Some("lunar-keep"));
        assert!(migrated.leaderboard_opt_in);

        let legacy_bare: AppSettings = serde_json::from_str(
            r#"{ "onboardingAccepted": true, "onboarding_version": "1.8.5" }"#,
        )
        .expect("legacy settings parse");
        let migrated_bare = legacy_bare.normalize().expect("migrates");
        assert!(migrated_bare.onboarding_accepted);
        assert_eq!(
            migrated_bare.onboarding_policy_version,
            ONBOARDING_POLICY_VERSION
        );

        let unversioned: AppSettings =
            serde_json::from_str(r#"{ "onboardingAccepted": true }"#).expect("settings parse");
        let migrated_unversioned = unversioned.normalize().expect("migrates");
        assert!(migrated_unversioned.onboarding_accepted);
        assert_eq!(
            migrated_unversioned.onboarding_policy_version,
            ONBOARDING_POLICY_VERSION
        );

        let fresh: AppSettings =
            serde_json::from_str(r#"{ "onboardingAccepted": false }"#).expect("settings parse");
        let fresh_normalized = fresh.normalize().expect("normalizes");
        assert!(!fresh_normalized.onboarding_accepted);
        assert!(fresh_normalized.onboarding_policy_version.is_empty());

        let bumped: AppSettings = serde_json::from_str(
            r#"{ "onboardingAccepted": true, "onboardingPolicyVersion": "0" }"#,
        )
        .expect("settings parse");
        let bumped_normalized = bumped.normalize().expect("normalizes");
        assert!(!bumped_normalized.onboarding_accepted);
    }

    #[test]
    fn legacy_user_state_fields_deserialize_without_panicking() {
        let dir = temp_dir("legacy-identity");
        std::fs::create_dir_all(&dir).expect("create dir");
        std::fs::write(
            user_state_path(&dir),
            r#"{
                "schemaVersion": 1,
                "pinnedGameIds": ["123"],
                "customGames": [],
                "ledger": [],
                "username": "retired-handle",
                "machineUsername": "retired-handle",
                "leaderboardOptIn": true,
                "leaderboard_opt_in": true
            }"#,
        )
        .expect("write legacy user_state.json");
        let state = load_user_state(&dir);
        assert_eq!(state.pinned_game_ids, vec!["123".to_string()]);
        assert_eq!(state.schema_version, 1);
        let _ = std::fs::remove_dir_all(dir);
    }

    #[test]
    fn corrupted_state_is_backed_up_and_reset() {
        let dir = temp_dir("corrupt");
        std::fs::write(user_state_path(&dir), "{not valid json").expect("write corrupt file");
        let state = load_user_state(&dir);
        assert!(state.pinned_game_ids.is_empty());
        let backups: Vec<_> = std::fs::read_dir(&dir)
            .expect("read dir")
            .filter_map(|entry| entry.ok())
            .filter(|entry| entry.file_name().to_string_lossy().contains("corrupt-"))
            .collect();
        assert_eq!(backups.len(), 1);
        let _ = std::fs::remove_dir_all(dir);
    }

    #[test]
    fn ledger_deduplicates_and_totals() {
        let dir = temp_dir("ledger");
        let first = record_completion(&dir, "native:test:1", "12345678901234567", "Test", 15, 700)
            .expect("records");
        assert_eq!(first.total_quests, 1);
        let duplicate =
            record_completion(&dir, "native:test:1", "12345678901234567", "Test", 15, 700)
                .expect("dedupes");
        assert_eq!(duplicate.total_quests, 1);
        assert_eq!(duplicate.total_minutes, 15);
        assert_eq!(duplicate.total_orbs, 700);
        let _ = std::fs::remove_dir_all(dir);
    }

    #[test]
    fn user_state_normalizes_pins() {
        let dir = temp_dir("pins");
        let saved = save_user_state(
            &dir,
            UserState {
                pinned_game_ids: vec![
                    " 123 ".to_string(),
                    "123".to_string(),
                    "".to_string(),
                    "456".to_string(),
                ],
                ..UserState::default()
            },
        )
        .expect("saves");
        assert_eq!(saved.pinned_game_ids, vec!["123", "456"]);
        let _ = std::fs::remove_dir_all(dir);
    }

    #[test]
    fn custom_games_drop_unsafe_executable_names() {
        let dir = temp_dir("unsafe-execs");
        let saved = save_user_state(
            &dir,
            UserState {
                custom_games: vec![CustomGame {
                    id: String::new(),
                    name: "Local Game".to_string(),
                    executables: vec![
                        DetectableExecutable {
                            name: "good.exe".to_string(),
                            os: "win32".to_string(),
                            is_launcher: false,
                        },
                        DetectableExecutable {
                            name: "../../evil.exe".to_string(),
                            os: "win32".to_string(),
                            is_launcher: false,
                        },
                        DetectableExecutable {
                            name: "C:\\Windows\\System32\\cmd.exe".to_string(),
                            os: "win32".to_string(),
                            is_launcher: false,
                        },
                        DetectableExecutable {
                            name: "game.exe:stream".to_string(),
                            os: "win32".to_string(),
                            is_launcher: false,
                        },
                    ],
                    quest_duration_seconds: None,
                    category: None,
                }],
                ..UserState::default()
            },
        )
        .expect("saves");
        assert_eq!(saved.custom_games.len(), 1);
        assert_eq!(saved.custom_games[0].executables.len(), 1);
        assert_eq!(saved.custom_games[0].executables[0].name, "good.exe");
        let _ = std::fs::remove_dir_all(dir);
    }
}
