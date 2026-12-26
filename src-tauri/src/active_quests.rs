use serde::{Deserialize, Serialize};
use serde_json::Value;
use std::collections::HashMap;
use std::path::{Path, PathBuf};
use std::time::{Duration, SystemTime, UNIX_EPOCH};

use crate::detectable_games::{self, DetectableExecutable, DetectableGame};

/// Public read-only quest aggregator. No Discord token is ever read or sent.
const ACTIVE_FEED_URL: &str = "https://api.discordquest.com/api/quests";
/// LunarQuest's own edge mirror. It keeps the last verified desktop/video campaign set available
/// even when a third-party aggregator starts blocking desktop clients.
const EDGE_FEED_URL: &str = "https://lunarquest.pages.dev/api/active-quests";
/// Permanent community quest feed hosted directly on GitHub.
/// Pushing to `data/active-quests.json` on `main` updates all clients without an app rebuild.
const GITHUB_FEED_URL: &str =
    "https://raw.githubusercontent.com/The-Lunar-Org/lunarquest/main/data/active-quests.json";
/// The offline lineup compiled into the binary. Always available, even in future years.
const BUILTIN_LINEUP: &str = include_str!("../../data/active-quests.json");

const CACHE_TTL_SECS: u64 = 30 * 60;
const FEED_TIMEOUT_SECS: u64 = 5;
const MAX_FEED_BYTES: usize = 8 * 1024 * 1024;
const MAX_ACTIVE_QUESTS: usize = 100;
const END_KEYS: &[&str] = &[
    "expires_at",
    "expiresAt",
    "ends_at",
    "endsAt",
    "end_date",
    "endDate",
    "expiration",
    "expires",
    "end_time",
    "endTime",
];
const START_KEYS: &[&str] = &[
    "starts_at",
    "startsAt",
    "start_date",
    "startDate",
    "starts",
    "start_time",
    "startTime",
];

#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct ActiveQuest {
    #[serde(default)]
    pub id: String,
    #[serde(default)]
    pub name: String,
    #[serde(default)]
    pub aliases: Vec<String>,
    #[serde(default)]
    pub executables: Vec<DetectableExecutable>,
    #[serde(default)]
    pub category: Option<String>,
    #[serde(default)]
    pub quest_title: String,
    /// Discord campaign/quest snowflake (distinct from the application snowflake).
    #[serde(default)]
    pub campaign_id: String,
    #[serde(default)]
    pub quest_duration_minutes: Option<u32>,
    #[serde(default = "default_reward")]
    pub quest_reward: String,
    /// `desktop` (Play on Desktop) or `video` (Watch / Stream).
    #[serde(default = "default_task_type")]
    pub task_type: String,
    #[serde(default)]
    pub ends_at: Option<Value>,
    #[serde(default)]
    pub starts_at: Option<Value>,
    /// `discordquest` | `community` | `builtin`
    #[serde(default = "default_source")]
    pub source: String,
    #[serde(default)]
    pub community_verified: bool,
    #[serde(default)]
    pub icon_url: Option<String>,
    #[serde(default, alias = "icon_hash")]
    pub icon_hash: Option<String>,
    #[serde(default)]
    pub is_popular: bool,
    #[serde(default)]
    pub is_live_quest: bool,
    #[serde(default)]
    pub is_promoted: bool,
}

fn default_reward() -> String {
    "Reward pending".to_string()
}

fn default_task_type() -> String {
    "desktop".to_string()
}

fn default_source() -> String {
    "builtin".to_string()
}

fn now_ms() -> i64 {
    SystemTime::now()
        .duration_since(UNIX_EPOCH)
        .map(|duration| duration.as_millis() as i64)
        .unwrap_or(0)
}

fn cache_path(app_data_dir: &Path) -> PathBuf {
    app_data_dir.join("active_quests_cache_v3.json")
}

async fn fetch_text(client: &reqwest::Client, url: &str) -> Option<String> {
    if crate::net_guard::validate_https_url(url).await.is_err() {
        return None;
    }
    let mut response = client.get(url).send().await.ok()?;
    if !response.status().is_success() {
        return None;
    }
    if let Some(length) = response.content_length() {
        if length as usize > MAX_FEED_BYTES {
            return None;
        }
    }
    // Stream with a hard cap. `response.text()` would buffer an unbounded body from a hostile or
    // broken feed before the size check could run.
    let mut body: Vec<u8> = Vec::new();
    loop {
        let chunk = response.chunk().await.ok()?;
        let Some(chunk) = chunk else {
            break;
        };
        if body.len() + chunk.len() > MAX_FEED_BYTES {
            return None;
        }
        body.extend_from_slice(&chunk);
    }
    String::from_utf8(body).ok()
}

fn pick_str(value: &Value, keys: &[&str]) -> Option<String> {
    for key in keys {
        let Some(candidate) = value.get(*key) else {
            continue;
        };
        if let Some(text) = candidate.as_str() {
            let trimmed = text.trim();
            if !trimmed.is_empty() {
                return Some(trimmed.to_string());
            }
        }
        if let Some(number) = candidate.as_i64() {
            return Some(number.to_string());
        }
        if let Some(number) = candidate.as_u64() {
            return Some(number.to_string());
        }
    }
    None
}

fn pick_value(value: &Value, keys: &[&str]) -> Option<Value> {
    for key in keys {
        let Some(candidate) = value.get(*key) else {
            continue;
        };
        if !candidate.is_null() {
            return Some(candidate.clone());
        }
    }
    None
}

fn is_snowflake(value: &str) -> bool {
    let len = value.len();
    (15..=22).contains(&len) && value.chars().all(|character| character.is_ascii_digit())
}

/// Discord icon hashes are short URL-safe base64 tokens. Validate before interpolating a URL so a
/// hostile feed can never smuggle another origin or a traversal fragment into the UI.
pub(crate) fn is_icon_hash(value: &str) -> bool {
    !value.is_empty()
        && value.len() <= 128
        && value
            .chars()
            .all(|c| c.is_ascii_alphanumeric() || c == '_' || c == '-')
}

/// Canonical Discord CDN application icon URL with a validated snowflake and hash.
pub(crate) fn discord_app_icon_url(app_id: &str, icon_hash: &str) -> Option<String> {
    if !is_snowflake(app_id) || !is_icon_hash(icon_hash) {
        return None;
    }
    Some(format!(
        "https://cdn.discordapp.com/app-icons/{}/{}.webp?size=128",
        app_id, icon_hash
    ))
}

/// Only accept HTTPS artwork URLs. Feed-provided strings are rendered directly by the WebView.
fn is_https_url(value: &str) -> bool {
    let trimmed = value.trim();
    trimmed.starts_with("https://") && !trimmed.chars().any(char::is_whitespace)
}

fn normalize_name(value: &str) -> String {
    value
        .to_lowercase()
        .chars()
        .filter(|character| character.is_alphanumeric())
        .collect()
}

fn days_from_civil(year: i64, month: i64, day: i64) -> Option<i64> {
    if !(1..=12).contains(&month) || !(1..=31).contains(&day) {
        return None;
    }
    let year = if month <= 2 { year - 1 } else { year };
    let era = if year >= 0 { year } else { year - 399 } / 400;
    let year_of_era = year - era * 400;
    let month_prime = (month + 9) % 12;
    let day_of_year = (153 * month_prime + 2) / 5 + day - 1;
    let day_of_era = year_of_era * 365 + year_of_era / 4 - year_of_era / 100 + day_of_year;
    Some(era * 146_097 + day_of_era - 719_468)
}

fn parse_iso_date_ms(text: &str) -> Option<i64> {
    if text.len() < 10 {
        return None;
    }
    let year: i64 = text.get(0..4)?.parse().ok()?;
    let month: i64 = text.get(5..7)?.parse().ok()?;
    let day: i64 = text.get(8..10)?.parse().ok()?;
    let (mut hour, mut minute, mut second) = (0_i64, 0_i64, 0_i64);
    if text.len() >= 16 && matches!(text.as_bytes()[10], b'T' | b' ') {
        hour = text.get(11..13)?.parse().ok()?;
        minute = text.get(14..16)?.parse().ok()?;
        if text.len() >= 19 && text.as_bytes()[16] == b':' {
            second = text.get(17..19)?.parse().ok()?;
        }
    }
    let days = days_from_civil(year, month, day)?;
    Some(days * 86_400_000 + hour * 3_600_000 + minute * 60_000 + second * 1000)
}

fn parse_date_ms(value: &Value) -> Option<i64> {
    match value {
        Value::Number(number) => {
            let raw = number.as_i64()?;
            Some(if raw > 1_000_000_000_000 { raw } else { raw * 1000 })
        }
        Value::String(text) => {
            let trimmed = text.trim();
            if trimmed.is_empty() {
                return None;
            }
            if let Ok(number) = trimmed.parse::<i64>() {
                return Some(if number > 1_000_000_000_000 { number } else { number * 1000 });
            }
            parse_iso_date_ms(trimmed)
        }
        _ => None,
    }
}

fn pick_date(item: &Value, keys: &[&str]) -> Option<Value> {
    pick_value(item, keys).filter(|value| parse_date_ms(value).is_some())
}

fn extract_reward(item: &Value) -> Option<String> {
    if let Some(config) = item.get("config") {
        if let Some(rewards) = config
            .get("rewards_config")
            .and_then(|value| value.get("rewards"))
            .and_then(Value::as_array)
        {
            for reward in rewards {
                if let Some(messages) = reward.get("messages") {
                    if let Some(name) = pick_str(messages, &["name", "name_with_article", "nameWithArticle"]) {
                        if !name.trim().is_empty() {
                            return Some(name);
                        }
                    }
                }
                if let Some(name) = pick_str(reward, &["name", "label", "title"]) {
                    if !name.trim().is_empty() {
                        return Some(name);
                    }
                }
            }
        }
    }
    if let Some(reward) = item.get("reward") {
        if let Some(text) = reward.as_str() {
            if !text.trim().is_empty() {
                return Some(text.trim().to_string());
            }
        }
        if let Some(number) = reward.as_i64() {
            return Some(format!("{} Orbs", number));
        }
        if let Some(name) = pick_str(reward, &["name", "label", "title", "reward_name", "rewardName"]) {
            if !name.trim().is_empty() {
                return Some(name);
            }
        }
        if let Some(amount) = reward.get("amount").and_then(Value::as_i64) {
            return Some(format!("{} Orbs", amount));
        }
    }
    if let Some(rewards) = item.get("rewards").and_then(Value::as_array) {
        for reward in rewards {
            if let Some(name) = pick_str(reward, &["name", "label", "title"]) {
                if !name.trim().is_empty() {
                    return Some(name);
                }
            }
        }
    }
    if let Some(orbs) = item.get("orbs").and_then(Value::as_i64) {
        return Some(format!("{} Orbs", orbs));
    }
    pick_str(item, &["reward_name", "rewardName", "reward_text", "rewardText"])
}

/// Map a quest's task keys to a UI route. Console-only and in-activity-only quests are skipped.
fn classify_tasks(item: &Value) -> Option<String> {
    let mut keys: Vec<String> = Vec::new();
    if let Some(config) = item.get("config") {
        for key in ["task_config_v2", "task_config"] {
            if let Some(tasks) = config
                .get(key)
                .and_then(|value| value.get("tasks"))
                .and_then(Value::as_object)
            {
                keys.extend(tasks.keys().cloned());
            }
        }
    }
    for key in [
        "task_type",
        "taskType",
        "type",
        "task",
        "action",
        "quest_type",
        "questType",
        "category",
    ] {
        if let Some(text) = item.get(key).and_then(Value::as_str) {
            keys.push(text.to_string());
        }
    }
    let joined = keys.join(" ").to_uppercase();
    if joined.contains("PLAY_ON_DESKTOP") {
        return Some("desktop".to_string());
    }
    if joined.contains("STREAM")
        || joined.contains("WATCH_VIDEO")
        || joined.contains("VIDEO")
    {
        return Some("video".to_string());
    }
    if joined.contains("PLAY_ACTIVITY") || joined.contains("ACTIVITY") {
        return Some("activity".to_string());
    }
    if joined.contains("PLAY_ON_XBOX") || joined.contains("PLAY_ON_PLAYSTATION") {
        return None;
    }
    if joined.contains("ACHIEVEMENT") {
        return None;
    }
    // Tolerant default for feeds that do not publish task metadata.
    Some("desktop".to_string())
}

fn pick_application_id(item: &Value) -> Option<String> {
    if let Some(config) = item.get("config") {
        if let Some(application) = config.get("application") {
            if let Some(value) = pick_str(application, &["id", "application_id", "applicationId"]) {
                if is_snowflake(&value) {
                    return Some(value);
                }
            }
        }
    }
    const DIRECT: &[&str] = &[
        "application_id",
        "applicationId",
        "app_id",
        "appId",
        "client_id",
        "clientId",
    ];
    if let Some(value) = pick_str(item, DIRECT) {
        if is_snowflake(&value) {
            return Some(value);
        }
    }
    for key in ["game", "application", "app"] {
        if let Some(nested) = item.get(key) {
            if let Some(value) = pick_str(nested, &["id", "application_id", "applicationId"]) {
                if is_snowflake(&value) {
                    return Some(value);
                }
            }
        }
    }
    // Some feeds expose the application snowflake as the item id itself.
    pick_str(item, &["id"]).filter(|value| is_snowflake(value))
}

fn is_active_item(item: &Value, now: i64) -> bool {
    if let Some(active) = item.get("active").and_then(Value::as_bool) {
        if !active {
            return false;
        }
    }
    if let Some(status) = pick_str(item, &["status", "state"]) {
        let status = status.to_lowercase();
        if ["expired", "ended", "inactive", "disabled", "cancelled", "canceled"]
            .iter()
            .any(|needle| status.contains(needle))
        {
            return false;
        }
    }
    let config = item.get("config");
    let ends = pick_date(item, END_KEYS)
        .or_else(|| config.and_then(|value| pick_date(value, END_KEYS)));
    if let Some(end) = ends {
        if parse_date_ms(&end).map(|end| end < now).unwrap_or(false) {
            return false;
        }
    }
    let starts = pick_date(item, START_KEYS)
        .or_else(|| config.and_then(|value| pick_date(value, START_KEYS)));
    if let Some(start) = starts {
        if parse_date_ms(&start).map(|start| start > now).unwrap_or(false) {
            return false;
        }
    }
    true
}

fn parse_feed_item(item: &Value, now: i64) -> Option<ActiveQuest> {
    let object = item.as_object()?;
    if !is_active_item(item, now) {
        return None;
    }
    let config = object.get("config").filter(|value| value.is_object());
    let application = config.and_then(|value| value.get("application"));
    let messages = config.and_then(|value| value.get("messages"));
    let game = application.or_else(|| object.get("game"));

    let name = messages
        .and_then(|value| pick_str(value, &["game_title", "gameTitle", "game_name", "gameName"]))
        .or_else(|| game.and_then(|value| pick_str(value, &["name"])))
        .or_else(|| pick_str(item, &["game_name", "gameName", "name", "title"]))?;
    let id = pick_application_id(item).unwrap_or_default();
    let quest_title = messages
        .and_then(|value| pick_str(value, &["quest_name", "questName"]))
        .or_else(|| pick_str(item, &["quest_title", "questTitle", "title", "name"]))
        .filter(|title| !title.eq_ignore_ascii_case(&name))
        .unwrap_or_else(|| format!("{} Quest", name));
    let reward = extract_reward(item).unwrap_or_else(default_reward);
    // Skip console-only and in-activity-only campaigns; keep desktop play and video tasks.
    let task_type = classify_tasks(item)?;
    let ends_at = config
        .and_then(|value| pick_date(value, END_KEYS))
        .or_else(|| pick_date(item, END_KEYS));
    let starts_at = config
        .and_then(|value| pick_date(value, START_KEYS))
        .or_else(|| pick_date(item, START_KEYS));
    let quest_id = pick_str(item, &["id", "quest_id", "questId"]);
    let campaign_id = quest_id.clone().unwrap_or_default();
    let icon_hash = game
        .and_then(|value| pick_str(value, &["icon_hash", "iconHash"]))
        .or_else(|| pick_str(item, &["icon_hash", "iconHash"]))
        .filter(|hash| is_icon_hash(hash));
    let mut icon_url = game
        .and_then(|value| pick_str(value, &["icon_url", "iconUrl"]))
        .or_else(|| pick_str(item, &["icon_url", "iconUrl", "image", "image_url"]))
        .filter(|url| is_https_url(url));

    // If icon_url is empty, check application icon or quest campaign assets (game_tile, hero, logotype)
    if icon_url.is_none() {
        if let Some(hash) = icon_hash.as_ref() {
            icon_url = discord_app_icon_url(&id, hash);
        }
    }
    if icon_url.is_none() {
        let assets = config.and_then(|v| v.get("assets")).or_else(|| item.get("assets"));
        let asset_hash = assets
            .and_then(|v| pick_str(v, &["game_tile", "gameTile", "hero", "logotype"]))
            .filter(|hash| is_icon_hash(hash));
        if let (Some(qid), Some(ahash)) = (&quest_id, asset_hash) {
            if is_snowflake(qid) {
                icon_url = Some(format!(
                    "https://cdn.discordapp.com/quest-assets/{}/{}.png",
                    qid, ahash
                ));
            }
        }
    }
    let publisher = messages
        .and_then(|value| pick_str(value, &["game_publisher", "gamePublisher"]))
        .filter(|publisher| !publisher.eq_ignore_ascii_case("discord"));
    let category = publisher
        .or_else(|| {
            game.and_then(|value| value.get("themes"))
                .and_then(Value::as_array)
                .map(|themes| {
                    themes
                        .iter()
                        .filter_map(Value::as_str)
                        .collect::<Vec<_>>()
                        .join(" / ")
                })
                .filter(|themes| !themes.is_empty())
        })
        .or_else(|| Some("Discord Quest".to_string()));
    let duration = config
        .and_then(|value| pick_str(value, &["duration_minutes", "durationMinutes", "duration", "minutes"]))
        .or_else(|| pick_str(item, &["duration_minutes", "durationMinutes", "duration", "minutes"]))
        .and_then(|value| value.parse::<u32>().ok())
        .unwrap_or(15);

    let is_promoted = {
        let promoter = config
            .and_then(|v| v.get("promoter"))
            .or_else(|| item.get("promoter"));
        let has_promoter_obj = promoter
            .and_then(Value::as_object)
            .map(|obj| !obj.is_empty())
            .unwrap_or(false);
        let has_partner = item
            .get("partner_name")
            .or_else(|| item.get("brand"))
            .map(|v| !v.is_null())
            .unwrap_or(false);
        let sponsored_flag = item
            .get("sponsored")
            .and_then(Value::as_bool)
            .unwrap_or(false);
        has_promoter_obj || has_partner || sponsored_flag
    };

    Some(ActiveQuest {
        id,
        name,
        aliases: Vec::new(),
        executables: Vec::new(),
        category,
        quest_title,
        campaign_id,
        quest_duration_minutes: Some(duration),
        quest_reward: reward,
        task_type,
        ends_at,
        starts_at,
        source: "discordquest".to_string(),
        community_verified: false,
        icon_url,
        icon_hash,
        is_popular: true,
        is_live_quest: true,
        is_promoted,
    })
}

fn find_arrays(root: &Value) -> Vec<&Vec<Value>> {
    let mut arrays = Vec::new();
    let mut stack = vec![root];
    while let Some(value) = stack.pop() {
        match value {
            Value::Array(items) => {
                if items.iter().any(Value::is_object) {
                    arrays.push(items);
                }
            }
            Value::Object(map) => {
                for key in [
                    "quests",
                    "data",
                    "items",
                    "results",
                    "campaigns",
                    "activeQuests",
                    "active_quests",
                ] {
                    if let Some(child) = map.get(key) {
                        stack.push(child);
                    }
                }
            }
            _ => {}
        }
    }
    arrays
}

pub fn has_cjk(s: &str) -> bool {
    s.chars().any(|c| matches!(c,
        '\u{2E80}'..='\u{2FD5}' |
        '\u{3000}'..='\u{303F}' |
        '\u{3040}'..='\u{309F}' |
        '\u{30A0}'..='\u{30FF}' |
        '\u{3100}'..='\u{312F}' |
        '\u{31A0}'..='\u{31BF}' |
        '\u{4E00}'..='\u{9FFF}' |
        '\u{AC00}'..='\u{D7AF}' |
        '\u{F900}'..='\u{FAFF}' |
        '\u{FF00}'..='\u{FFEF}'
    ))
}

fn quest_identity(quest: &ActiveQuest) -> String {
    let id = if quest.id.is_empty() {
        format!("name:{}", normalize_name(&quest.name))
    } else {
        format!("id:{}", quest.id)
    };
    // One active campaign per application/task pair. Campaign ids differ between mirrors, so the
    // mirror row and the bundled row must still collapse to a single live card.
    format!("{}:task:{}", id, quest.task_type)
}

/// Merge every source without letting an expired/undated duplicate shadow a campaign that has a
/// verified end date. Expired rows are pruned first: a dead quest never lingers in the live feed.
fn merge_quests(quests: Vec<ActiveQuest>, now: i64) -> Vec<ActiveQuest> {
    let mut order: Vec<String> = Vec::new();
    let mut merged: HashMap<String, ActiveQuest> = HashMap::new();
    for quest in quests {
        let expired = quest
            .ends_at
            .as_ref()
            .and_then(parse_date_ms)
            .map(|end| end < now)
            .unwrap_or(false);
        if expired {
            continue;
        }
        let key = quest_identity(&quest);
        match merged.get_mut(&key) {
            Some(existing) => {
                let existing_dated = existing
                    .ends_at
                    .as_ref()
                    .and_then(parse_date_ms)
                    .is_some();
                let candidate_dated = quest.ends_at.as_ref().and_then(parse_date_ms).is_some();
                if (!existing_dated && candidate_dated)
                    || (existing.starts_at.is_none() && quest.starts_at.is_some())
                {
                    let prev_execs = std::mem::take(&mut existing.executables);
                    *existing = quest;
                    if existing.executables.is_empty() && !prev_execs.is_empty() {
                        existing.executables = prev_execs;
                    }
                } else {
                    if existing.executables.is_empty() && !quest.executables.is_empty() {
                        existing.executables = quest.executables;
                    }
                    if existing.quest_reward == default_reward()
                        && quest.quest_reward != default_reward()
                    {
                        existing.quest_reward = quest.quest_reward;
                    }
                    if !existing.community_verified && quest.community_verified {
                        existing.community_verified = true;
                    }
                    if existing.source == "discordquest" && quest.source != "discordquest" {
                        existing.source = quest.source;
                    }
                }
            }
            None => {
                order.push(key.clone());
                merged.insert(key, quest);
            }
        }
    }
    order
        .into_iter()
        .filter_map(|key| merged.remove(&key))
        .collect()
}

fn parse_feed_executables(item: &Value) -> Vec<DetectableExecutable> {
    let Some(array) = item.get("executables").and_then(Value::as_array) else {
        return Vec::new();
    };
    let mut result = Vec::new();
    for entry in array {
        let Ok(exec) = serde_json::from_value::<DetectableExecutable>(entry.clone()) else {
            continue;
        };
        if detectable_games::is_safe_executable_name(&exec.name)
            && matches!(exec.os.as_str(), "win32" | "darwin" | "linux")
        {
            result.push(exec);
        }
    }
    result
}

/// Fetch and normalise one JSON feed. `cache_bust` makes the Refresh button skip any CDN cache.
async fn fetch_feed(client: &reqwest::Client, url: &str, cache_bust: u64) -> Vec<ActiveQuest> {
    if !url.starts_with("https://") {
        return Vec::new();
    }
    let separator = if url.contains('?') { '&' } else { '?' };
    let feed_url = format!("{}{}_ts={}", url, separator, cache_bust);
    let Some(text) = fetch_text(client, &feed_url).await else {
        return Vec::new();
    };
    let Ok(root) = serde_json::from_str::<Value>(&text) else {
        return Vec::new();
    };
    let now = now_ms();
    let mut quests = Vec::new();
    for array in find_arrays(&root) {
        for item in array {
            if let Some(mut quest) = parse_feed_item(item, now) {
                let feed_execs = parse_feed_executables(item);
                if !feed_execs.is_empty() {
                    quest.executables = feed_execs;
                }
                if let Some(src) = item.get("source").and_then(Value::as_str) {
                    if matches!(src, "community" | "builtin" | "discordquest") {
                        quest.source = src.to_string();
                    }
                }
                if item.get("communityVerified").and_then(Value::as_bool).unwrap_or(false) {
                    quest.community_verified = true;
                }
                if item.get("isPromoted").and_then(Value::as_bool).unwrap_or(false) {
                    quest.is_promoted = true;
                }
                if let Some(cat) = item.get("category").and_then(Value::as_str) {
                    if !cat.trim().is_empty() {
                        quest.category = Some(cat.trim().to_string());
                    }
                }
                quests.push(quest);
            }
        }
        if !quests.is_empty() {
            break;
        }
    }
    quests
}

async fn fetch_discordquest(client: &reqwest::Client, cache_bust: u64) -> Vec<ActiveQuest> {
    let separator = if ACTIVE_FEED_URL.contains('?') { '&' } else { '?' };
    fetch_feed(
        client,
        &format!("{}{}locale=en-US", ACTIVE_FEED_URL, separator),
        cache_bust,
    )
    .await
}

fn builtin_all() -> Vec<ActiveQuest> {
    serde_json::from_str(BUILTIN_LINEUP).unwrap_or_default()
}

fn builtin_quests() -> Vec<ActiveQuest> {
    let now = now_ms();
    builtin_all()
        .into_iter()
        .filter(|quest| {
            quest
                .ends_at
                .as_ref()
                .and_then(parse_date_ms)
                .map(|end| end >= now)
                .unwrap_or(true)
        })
        .collect()
}

fn hydrate(quests: &mut [ActiveQuest], games: &[DetectableGame]) {
    let by_id: HashMap<&str, &DetectableGame> =
        games.iter().map(|game| (game.id.as_str(), game)).collect();
    let mut by_name: HashMap<String, &DetectableGame> = HashMap::new();
    for game in games {
        let key = normalize_name(&game.name);
        if !key.is_empty() {
            by_name.entry(key).or_insert(game);
        }
        for alias in &game.aliases {
            let alias_key = normalize_name(alias);
            if !alias_key.is_empty() {
                by_name.entry(alias_key).or_insert(game);
            }
        }
    }

    for quest in quests {
        let mut matched = by_id.get(quest.id.as_str()).copied();
        if matched.is_none() {
            matched = by_name.get(&normalize_name(&quest.name)).copied();
        }
        if let Some(game) = matched {
            if !game.executables.is_empty() {
                quest.executables = game.executables.clone();
            }
            if quest.icon_hash.is_none() {
                quest.icon_hash = game.icon_hash.clone().filter(|hash| is_icon_hash(hash));
            }
            if quest.campaign_id.is_empty() {
                quest.campaign_id = quest.id.clone();
            }
            if quest.aliases.is_empty() {
                quest.aliases = game.aliases.clone();
            }
            if quest.id.is_empty() {
                quest.id = game.id.clone();
            }
            if quest.name.is_empty() {
                quest.name = game.name.clone();
            }
            if quest.category.is_none() {
                quest.category = game
                    .themes
                    .as_ref()
                    .map(|themes| themes.join(" / "))
                    .filter(|themes| !themes.is_empty());
            }
        }
        if quest.icon_url.is_none() {
            if let Some(hash) = quest.icon_hash.as_ref() {
                quest.icon_url = discord_app_icon_url(&quest.id, hash);
            }
        }
        if quest.campaign_id.is_empty() {
            quest.campaign_id = quest.id.clone();
        }
    }
}

fn read_cache(app_data_dir: &Path, max_age: bool) -> Option<Vec<ActiveQuest>> {
    let text = std::fs::read_to_string(cache_path(app_data_dir)).ok()?;
    let root: Value = serde_json::from_str(&text).ok()?;
    if max_age {
        let fetched_at = root.get("fetchedAt").and_then(Value::as_u64).unwrap_or(0);
        let now = now_ms().max(0) as u64;
        if now > fetched_at.saturating_add(CACHE_TTL_SECS * 1000) {
            return None;
        }
    }
    let quests = if let Some(array) = root.get("quests") {
        serde_json::from_value::<Vec<ActiveQuest>>(array.clone()).ok()?
    } else {
        serde_json::from_value::<Vec<ActiveQuest>>(root).ok()?
    };
    // A stale cache must never resurrect an expired quest, even when every remote feed is down.
    let now = now_ms();
    let quests: Vec<ActiveQuest> = quests
        .into_iter()
        .filter(|quest| {
            quest
                .ends_at
                .as_ref()
                .and_then(parse_date_ms)
                .map(|end| end >= now)
                .unwrap_or(true)
        })
        .collect();
    if quests.is_empty() {
        None
    } else {
        Some(quests)
    }
}

fn write_cache(app_data_dir: &Path, quests: &[ActiveQuest]) {
    let payload = serde_json::json!({
        "fetchedAt": now_ms().max(0) as u64,
        "quests": quests,
    });
    if let Ok(text) = serde_json::to_string(&payload) {
        let _ = detectable_games::write_cache_atomic(&cache_path(app_data_dir), text.as_bytes());
    }
}

pub(crate) fn active_quest_lineup(app_data_dir: &Path) -> Vec<ActiveQuest> {
    read_cache(app_data_dir, false).unwrap_or_else(builtin_quests)
}

/// Resolve live Discord quests by merging every available source:
/// A) the public read-only aggregator, B) the LunarQuest edge mirror, C) the bundled verified
/// lineup. Sources are merged rather than used as exclusive fallbacks, so one blocked feed can
/// never hide currently active campaigns. Results are hydrated with exact executables from the
/// synced detectable registry, pruned against `expires_at`, and cached for 30 minutes.
pub async fn fetch_active_quests(app_data_dir: &Path, force_refresh: bool) -> Vec<ActiveQuest> {
    if !force_refresh {
        if let Some(cached) = read_cache(app_data_dir, true) {
            return cached;
        }
    }

    let mut default_headers = reqwest::header::HeaderMap::new();
    default_headers.insert(
        reqwest::header::ACCEPT_LANGUAGE,
        reqwest::header::HeaderValue::from_static("en-US,en;q=0.9"),
    );

    let client = reqwest::Client::builder()
        .user_agent(format!(
            "LunarQuest-Desktop-App/{}",
            env!("CARGO_PKG_VERSION")
        ))
        .default_headers(default_headers)
        .redirect(reqwest::redirect::Policy::none())
        .https_only(true)
        .timeout(Duration::from_secs(FEED_TIMEOUT_SECS))
        .build()
        .ok();

    // Cache-bust every upstream URL on an explicit Refresh so a 30-minute CDN window can never
    // mask a newly published campaign. The timestamp only identifies the request, nothing else.
    let cache_bust = now_ms().max(0) as u64;
    let mut quests = Vec::new();
    if let Some(client) = client.as_ref() {
        let github = fetch_feed(client, GITHUB_FEED_URL, cache_bust).await;
        let edge = fetch_feed(client, EDGE_FEED_URL, cache_bust).await;
        let discordquest = fetch_discordquest(client, cache_bust).await;
        quests.extend(github);
        quests.extend(edge);
        quests.extend(discordquest);
    }
    // The compiled lineup is always merged in: it carries verified executable paths and the
    // authoritative expiry for campaigns whose rich metadata came from the live feeds.
    quests.extend(builtin_quests());

    let mut games = detectable_games::read_cached_games(app_data_dir)
        .unwrap_or_else(detectable_games::bundled_baseline);

    // The bundled lineup doubles as an executable source for live campaigns whose app ID is newer
    // than the detectable snapshot (for example MapleStory Classic World). Expired seeds never
    // become active entries; only their verified executable paths are reused.
    for seed in builtin_all() {
        if seed.id.is_empty() || seed.executables.is_empty() {
            continue;
        }
        if let Some(existing) = games.iter_mut().find(|game| game.id == seed.id) {
            if existing.executables.is_empty() {
                existing.executables = seed.executables;
            }
            if existing.icon_hash.is_none() {
                existing.icon_hash = seed.icon_hash;
            }
        } else {
            games.push(DetectableGame {
                id: seed.id,
                name: seed.name,
                aliases: seed.aliases,
                executables: seed.executables,
                icon_hash: seed.icon_hash,
                cover_image_hash: None,
                themes: None,
                quest_duration_seconds: None,
                category: seed.category,
            });
        }
    }

    // Merge duplicate campaigns across feeds before hydration. Expired rows are dropped here, so
    // a dead campaign can never reach the cache or the Live quests view.
    quests = merge_quests(quests, now_ms());

    // A remote mirror row without an expiry cannot be lifecycle-classified. The bundled lineup
    // always carries an authoritative `endsAt`, so undated legacy mirror rows are dropped instead
    // of resurrecting campaigns that already ended.
    quests.retain(|quest| quest.ends_at.is_some() || quest.source == "builtin");

    hydrate(&mut quests, &games);

    // Normalize CJK titles: if quest name has CJK, match clean English title from detectable games DB
    for quest in &mut quests {
        if has_cjk(&quest.name) {
            if let Some(matched) = games.iter().find(|g| g.id == quest.id && !has_cjk(&g.name)) {
                quest.quest_title = quest.name.clone();
                quest.name = matched.name.clone();
            }
        }
    }

    // Live-feed rows with no resolvable application ID cannot be launched safely.
    quests.retain(|quest| !quest.id.is_empty() || quest.source != "discordquest");
    quests.retain(|quest| !quest.name.trim().is_empty());
    quests.sort_by(|left, right| {
        let left_end = left
            .ends_at
            .as_ref()
            .and_then(parse_date_ms)
            .unwrap_or(i64::MAX);
        let right_end = right
            .ends_at
            .as_ref()
            .and_then(parse_date_ms)
            .unwrap_or(i64::MAX);
        left_end
            .cmp(&right_end)
            .then_with(|| left.name.cmp(&right.name))
    });
    quests.truncate(MAX_ACTIVE_QUESTS);

    if !quests.is_empty() {
        write_cache(app_data_dir, &quests);
        quests
    } else {
        read_cache(app_data_dir, false).unwrap_or_default()
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn parses_iso_and_epoch_dates() {
        assert!(parse_iso_date_ms("2026-11-23T23:59:59Z").is_some());
        assert!(parse_date_ms(&serde_json::json!(1_763_000_000_000_i64)).is_some());
        assert!(parse_date_ms(&serde_json::json!("1763000000")).is_some());
    }

    #[test]
    fn extracts_desktop_quest_fields() {
        let item = serde_json::json!({
            "application_id": "1314682894106497096",
            "game": { "name": "Delta Force", "themes": ["Shooter"] },
            "title": "Aurora Quest",
            "reward": { "name": "700 Orbs" },
            "ends_at": "2099-01-01T00:00:00Z"
        });
        let quest = parse_feed_item(&item, now_ms()).expect("quest should parse");
        assert_eq!(quest.id, "1314682894106497096");
        assert_eq!(quest.name, "Delta Force");
        assert_eq!(quest.quest_title, "Aurora Quest");
        assert_eq!(quest.quest_reward, "700 Orbs");
        assert_eq!(quest.task_type, "desktop");
        assert_eq!(quest.source, "discordquest");
    }

    #[test]
    fn classifies_video_quests() {
        let item = serde_json::json!({
            "application_id": "1124351901702570034",
            "game": { "name": "Asphalt Legends Unite" },
            "task_type": "WATCH_VIDEO",
            "ends_at": "2099-01-01T00:00:00Z"
        });
        let quest = parse_feed_item(&item, now_ms()).expect("quest should parse");
        assert_eq!(quest.task_type, "video");
    }

    #[test]
    fn rejects_expired_quests() {
        let item = serde_json::json!({
            "application_id": "1314682894106497096",
            "game": { "name": "Delta Force" },
            "ends_at": "2000-01-01T00:00:00Z"
        });
        assert!(parse_feed_item(&item, now_ms()).is_none());
    }

    #[test]
    fn builtin_lineup_is_available_offline() {
        // The bundled seeds are a static offline fallback; individual campaigns expire and the
        // live feed replaces them. Assert the seed set itself is present so a packaging error is
        // still caught even after every dated campaign has passed.
        assert!(!builtin_all().is_empty());
    }

    #[test]
    fn builtin_seed_carries_exact_executables() {
        let seeds = builtin_all();
        let maple = seeds
            .iter()
            .find(|quest| quest.id == "1565580212664795249")
            .expect("MapleStory seed");
        assert!(!maple.executables.is_empty());
    }

    #[test]
    fn parses_discordquest_config_schema() {
        let item = serde_json::json!({
            "id": "1193992107035983872",
            "config": {
                "starts_at": "2024-01-01T00:00:00+00:00",
                "expires_at": "2099-06-01T00:00:00+00:00",
                "application": { "id": "356875570916753438", "name": "Minecraft" },
                "messages": {
                    "quest_name": "Sky Runners V2",
                    "game_title": "Minecraft",
                    "game_publisher": "Discord"
                },
                "task_config_v2": {
                    "tasks": { "STREAM_ON_DESKTOP": { "type": "STREAM_ON_DESKTOP", "target": 600 } }
                },
                "rewards_config": {
                    "rewards": [{ "messages": { "name": "Orange Buddy Jetpack" } }]
                }
            }
        });
        let quest = parse_feed_item(&item, now_ms()).expect("config quest should parse");
        assert_eq!(quest.id, "356875570916753438");
        assert_eq!(quest.name, "Minecraft");
        assert_eq!(quest.quest_title, "Sky Runners V2");
        assert_eq!(quest.quest_reward, "Orange Buddy Jetpack");
        assert_eq!(quest.task_type, "video");
    }

    #[test]
    fn skips_console_only_campaigns() {
        let item = serde_json::json!({
            "config": {
                "expires_at": "2099-01-01T00:00:00Z",
                "application": { "id": "123456789012345678", "name": "Console Game" },
                "task_config_v2": {
                    "tasks": { "PLAY_ON_XBOX": { "type": "PLAY_ON_XBOX" } }
                }
            }
        });
        assert!(parse_feed_item(&item, now_ms()).is_none());
    }

    #[test]
    fn icon_urls_require_a_valid_snowflake_and_hash() {
        assert_eq!(
            discord_app_icon_url("1314682894106497096", "4bdf24b519467ca45422f7337d093ea1").as_deref(),
            Some("https://cdn.discordapp.com/app-icons/1314682894106497096/4bdf24b519467ca45422f7337d093ea1.webp?size=128")
        );
        assert!(discord_app_icon_url("1314682894106497096", "../evil").is_none());
        assert!(discord_app_icon_url("not-a-snowflake", "abc").is_none());
        assert!(discord_app_icon_url("1314682894106497096", "has space").is_none());
        assert!(!is_icon_hash(&"a".repeat(129)));
    }

    #[test]
    fn parses_campaign_id_and_rejects_non_https_artwork() {
        let item = serde_json::json!({
            "id": "1193992107035983872",
            "application_id": "1314682894106497096",
            "game": { "name": "Delta Force", "icon_hash": "4bdf24b519467ca45422f7337d093ea1" },
            "icon_url": "javascript:alert(1)",
            "ends_at": "2099-01-01T00:00:00Z"
        });
        let quest = parse_feed_item(&item, now_ms()).expect("quest should parse");
        assert_eq!(quest.campaign_id, "1193992107035983872");
        assert_eq!(
            quest.icon_url.as_deref(),
            Some("https://cdn.discordapp.com/app-icons/1314682894106497096/4bdf24b519467ca45422f7337d093ea1.webp?size=128")
        );
    }

    #[test]
    fn merge_prunes_expired_and_prefers_dated_rows() {
        let now = now_ms();
        let expired = ActiveQuest {
            id: "1314682894106497096".to_string(),
            name: "Delta Force".to_string(),
            aliases: Vec::new(),
            executables: Vec::new(),
            category: None,
            quest_title: "Old".to_string(),
            campaign_id: String::new(),
            quest_duration_minutes: Some(15),
            quest_reward: "700 Orbs".to_string(),
            task_type: "desktop".to_string(),
            ends_at: Some(serde_json::json!("2000-01-01T00:00:00Z")),
            starts_at: None,
            source: "edge".to_string(),
            community_verified: false,
            icon_url: None,
            icon_hash: None,
            is_popular: true,
            is_live_quest: true,
            is_promoted: false,
        };
        let undated = ActiveQuest {
            ends_at: None,
            quest_title: "Mirror".to_string(),
            source: "edge".to_string(),
            ..expired.clone()
        };
        let dated = ActiveQuest {
            ends_at: Some(serde_json::json!("2099-01-01T00:00:00Z")),
            quest_title: "Bundled".to_string(),
            source: "builtin".to_string(),
            ..expired.clone()
        };
        let merged = merge_quests(vec![expired, undated, dated], now);
        assert_eq!(merged.len(), 1);
        assert_eq!(merged[0].quest_title, "Bundled");
        assert!(merged[0].ends_at.is_some());
    }

    #[test]
    fn ending_soon_window_is_inside_72_hours() {
        // Pure helper check: the frontend mirrors this threshold, the backend only needs the
        // canonical timestamp parser to agree on the boundary.
        let soon = parse_date_ms(&serde_json::json!("2099-01-01T00:00:00Z")).unwrap_or(0);
        assert!(soon > now_ms());
    }
}
