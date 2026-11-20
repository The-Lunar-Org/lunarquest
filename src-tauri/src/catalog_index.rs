//! Lazily-built, in-memory index over Discord's detectable-games registry + Live Quests.
//!
//! The WebView should never receive the whole multi-megabyte registry just to show one page, and
//! the registry should not be re-parsed on every process scan. We parse the cached registry once
//! on a blocking worker thread, pre-compute lowercase search keys, acronyms, Roman/Arabic aliases,
//! and a per-game OS bitmask, and then serve scored, paginated queries in well under a millisecond.

use crate::detectable_games::DetectableGame;
use std::collections::HashSet;
use std::path::Path;
use std::sync::Mutex;

const OS_DARWIN: u8 = 1 << 0;
const OS_WIN32: u8 = 1 << 1;
const OS_LINUX: u8 = 1 << 2;

/// Default page size and the hard ceiling for any single response.
pub const DEFAULT_LIMIT: usize = 50;
pub const MAX_LIMIT: usize = 200;

#[derive(Debug, Clone)]
struct IndexedItem {
    game: DetectableGame,
    name_lower: String,
    title_words: Vec<String>,
    acronyms: Vec<String>,
    aliases_lower: Vec<String>,
    executables_lower: Vec<String>,
    os_mask: u8,
    is_live_quest: bool,
}

struct CatalogIndex {
    items: Vec<IndexedItem>,
    games_cache: Vec<DetectableGame>,
}

static INDEX: once_cell::sync::Lazy<Mutex<Option<CatalogIndex>>> =
    once_cell::sync::Lazy::new(|| Mutex::new(None));

fn os_bit(os: &str) -> u8 {
    match os.trim().to_ascii_lowercase().as_str() {
        "darwin" | "macos" | "mac" => OS_DARWIN,
        "win32" | "windows" => OS_WIN32,
        "linux" => OS_LINUX,
        _ => 0,
    }
}

const ROMAN_NUMERALS: &[(&str, &str)] = &[
    ("i", "1"),
    ("ii", "2"),
    ("iii", "3"),
    ("iv", "4"),
    ("v", "5"),
    ("vi", "6"),
    ("vii", "7"),
    ("viii", "8"),
    ("ix", "9"),
    ("x", "10"),
];

fn roman_to_arabic(s: &str) -> Option<&'static str> {
    ROMAN_NUMERALS.iter().find(|(r, _)| *r == s).map(|(_, a)| *a)
}

fn arabic_to_roman(s: &str) -> Option<&'static str> {
    ROMAN_NUMERALS.iter().find(|(_, a)| *a == s).map(|(r, _)| *r)
}

fn tokenize_words(s: &str) -> Vec<String> {
    s.split(|c: char| !c.is_alphanumeric())
        .filter(|w| !w.is_empty())
        .map(|w| w.to_lowercase())
        .collect()
}

/// Generate acronyms, abbreviations, and Roman/Arabic numeral aliases for a title.
/// e.g. "Grand Theft Auto VI" -> aliases ["grand theft auto 6"], acronyms ["gta", "gtavi", "gta vi", "gta6", "gta 6"]
/// "Counter-Strike 2" -> aliases ["counter strike ii"], acronyms ["cs", "cs2", "cs 2", "csii", "csgo"]
fn generate_aliases_and_acronyms(name: &str) -> (Vec<String>, Vec<String>) {
    let mut aliases = Vec::new();
    let mut acronyms = Vec::new();

    let tokens = tokenize_words(name);
    if tokens.is_empty() {
        return (aliases, acronyms);
    }

    // 1. Roman <-> Arabic numeral full title conversions
    let mut has_numeral = false;
    let mut converted_tokens = tokens.clone();
    for token in &mut converted_tokens {
        if let Some(arabic) = roman_to_arabic(token) {
            *token = arabic.to_string();
            has_numeral = true;
        } else if let Some(roman) = arabic_to_roman(token) {
            *token = roman.to_string();
            has_numeral = true;
        }
    }
    if has_numeral {
        aliases.push(converted_tokens.join(" "));
    }

    // 2. Acronym generation from word initials
    let initials: String = tokens
        .iter()
        .filter_map(|t| t.chars().next())
        .collect();

    if initials.len() >= 2 {
        acronyms.push(initials.clone());
    }

    // If last token is a number or roman numeral, separate the base initials and number
    if let Some(last) = tokens.last() {
        let is_roman = roman_to_arabic(last).is_some();
        let is_arabic = arabic_to_roman(last).is_some();

        if (is_roman || is_arabic) && tokens.len() >= 2 {
            let base_words = &tokens[..tokens.len() - 1];
            let base_acronym: String = base_words
                .iter()
                .filter_map(|t| t.chars().next())
                .collect();

            if !base_acronym.is_empty() {
                acronyms.push(base_acronym.clone());

                if is_roman {
                    if let Some(arabic) = roman_to_arabic(last) {
                        acronyms.push(format!("{}{}", base_acronym, last));
                        acronyms.push(format!("{} {}", base_acronym, last));
                        acronyms.push(format!("{}{}", base_acronym, arabic));
                        acronyms.push(format!("{} {}", base_acronym, arabic));
                    }
                } else if let Some(roman) = arabic_to_roman(last) {
                    acronyms.push(format!("{}{}", base_acronym, last));
                    acronyms.push(format!("{} {}", base_acronym, last));
                    acronyms.push(format!("{}{}", base_acronym, roman));
                    acronyms.push(format!("{} {}", base_acronym, roman));
                }
            }
        }
    }

    // 3. Common gaming franchise aliases
    let lower_name = name.to_lowercase();
    if lower_name.contains("grand theft auto") {
        acronyms.push("gta".to_string());
    }
    if lower_name.contains("counter-strike") || lower_name.contains("counter strike") {
        acronyms.push("cs".to_string());
        if lower_name.contains("global offensive") {
            acronyms.push("csgo".to_string());
            acronyms.push("cs:go".to_string());
        }
    }
    if lower_name.contains("call of duty") {
        acronyms.push("cod".to_string());
    }
    if lower_name.contains("half-life") || lower_name.contains("half life") {
        acronyms.push("hl".to_string());
    }

    aliases.sort();
    aliases.dedup();
    acronyms.sort();
    acronyms.dedup();

    (aliases, acronyms)
}

fn build(app_data_dir: &Path) -> CatalogIndex {
    let mut games = crate::detectable_games::read_cached_games(app_data_dir)
        .filter(|games| !games.is_empty())
        .unwrap_or_else(crate::detectable_games::bundled_baseline);

    // Merge Live Quests
    let live_quests = crate::active_quests::active_quest_lineup(app_data_dir);
    let mut live_quest_ids = HashSet::new();

    for quest in live_quests {
        if quest.id.is_empty() && quest.name.trim().is_empty() {
            continue;
        }

        let existing = games.iter_mut().find(|g| {
            (!quest.id.is_empty() && g.id == quest.id)
                || g.name.eq_ignore_ascii_case(&quest.name)
        });

        if let Some(game) = existing {
            if game.icon_hash.is_none() && quest.icon_hash.is_some() {
                game.icon_hash = quest.icon_hash;
            }
            if game.executables.is_empty() && !quest.executables.is_empty() {
                game.executables = quest.executables;
            }
            for alias in quest.aliases {
                if !game.aliases.iter().any(|a| a.eq_ignore_ascii_case(&alias)) {
                    game.aliases.push(alias);
                }
            }
            live_quest_ids.insert(game.id.clone());
        } else {
            let id = if !quest.id.is_empty() {
                quest.id.clone()
            } else {
                format!("quest-{}", quest.name.replace(|c: char| !c.is_alphanumeric(), "").to_lowercase())
            };
            live_quest_ids.insert(id.clone());
            games.push(DetectableGame {
                id,
                name: quest.name,
                aliases: quest.aliases,
                executables: quest.executables,
                icon_hash: quest.icon_hash,
                cover_image_hash: None,
                themes: None,
                quest_duration_seconds: quest.quest_duration_minutes.map(|m| m * 60),
                category: quest.category,
            });
        }
    }

    let mut items = Vec::with_capacity(games.len());

    for game in &games {
        let name_lower = game.name.to_lowercase();
        let title_words = tokenize_words(&game.name);
        let (generated_aliases, generated_acronyms) = generate_aliases_and_acronyms(&game.name);

        let mut aliases_lower: Vec<String> = game
            .aliases
            .iter()
            .map(|a| a.to_lowercase())
            .collect();
        aliases_lower.extend(generated_aliases);
        aliases_lower.sort();
        aliases_lower.dedup();

        let executables_lower: Vec<String> = game
            .executables
            .iter()
            .map(|e| e.name.to_lowercase())
            .collect();

        let os_mask = game
            .executables
            .iter()
            .fold(0u8, |mask, executable| mask | os_bit(&executable.os));

        let is_live_quest = live_quest_ids.contains(&game.id);

        items.push(IndexedItem {
            game: game.clone(),
            name_lower,
            title_words,
            acronyms: generated_acronyms,
            aliases_lower,
            executables_lower,
            os_mask,
            is_live_quest,
        });
    }

    // Default sorting: Live quests first, then alphabetical by name
    items.sort_by(|a, b| {
        b.is_live_quest
            .cmp(&a.is_live_quest)
            .then_with(|| a.name_lower.cmp(&b.name_lower))
    });

    let games_cache = items.iter().map(|item| item.game.clone()).collect();

    CatalogIndex {
        items,
        games_cache,
    }
}

/// Build the index on first use and return a guard holding the shared state.
fn ensure_index(app_data_dir: &Path) -> std::sync::MutexGuard<'static, Option<CatalogIndex>> {
    {
        let mut index = INDEX
            .lock()
            .unwrap_or_else(|poisoned| poisoned.into_inner());
        if index.is_none() {
            *index = Some(build(app_data_dir));
        }
    }
    INDEX
        .lock()
        .unwrap_or_else(|poisoned| poisoned.into_inner())
}

/// Drop the cached index so the next query rebuilds from a freshly written registry file.
pub fn invalidate() {
    let mut index = INDEX
        .lock()
        .unwrap_or_else(|poisoned| poisoned.into_inner());
    *index = None;
}

/// Borrow the parsed registry without cloning it.
pub fn with_games<R>(app_data_dir: &Path, f: impl FnOnce(&[DetectableGame]) -> R) -> R {
    let index = ensure_index(app_data_dir);
    match index.as_ref() {
        Some(index) => f(&index.games_cache),
        None => f(&[]),
    }
}

/// Calculate relevance match score for a given query needle against an indexed item.
/// Score strictly:
/// - Exact title or exact acronym: 1000
/// - Exact alias: 950
/// - Exact ID: 900
/// - Word-prefix match (title starts with needle or word starts with needle): 800
/// - Whole-word match: 500
/// - Title substring: 100
/// - Executable name match (ONLY IF needle contains ".exe"): 600 (exact) or 200 (substring).
///   If needle does NOT contain ".exe", executable names are NEVER matched!
fn calculate_match_score(item: &IndexedItem, needle: &str, is_exe_search: bool) -> u32 {
    let mut score = 0u32;

    // 1. Exact title match
    if item.name_lower == needle {
        score = score.max(1000);
    }

    // 2. Exact acronym match (e.g. "gta", "cs", "cs2", "cod", "gtavi", "gta 6")
    if item.acronyms.iter().any(|a| a == needle) {
        score = score.max(1000);
    }

    // 3. Exact alias match
    if item.aliases_lower.iter().any(|a| a == needle) {
        score = score.max(950);
    }

    // 4. Exact ID match
    if item.game.id == needle {
        score = score.max(900);
    }

    // 5. Word-prefix matches (800)
    if item.name_lower.starts_with(needle) {
        score = score.max(800);
    }
    if item.title_words.iter().any(|w| w.starts_with(needle)) {
        score = score.max(800);
    }
    if item.acronyms.iter().any(|a| a.starts_with(needle)) {
        score = score.max(800);
    }
    if item.aliases_lower.iter().any(|a| a.starts_with(needle)) {
        score = score.max(800);
    }

    // 6. Whole-word matches (500)
    if item.title_words.iter().any(|w| w == needle) {
        score = score.max(500);
    }
    if item.aliases_lower.iter().any(|a| a.split_whitespace().any(|w| w == needle)) {
        score = score.max(500);
    }

    // 7. Title substring matches (100)
    if item.name_lower.contains(needle) {
        score = score.max(100);
    }
    if item.aliases_lower.iter().any(|a| a.contains(needle)) {
        score = score.max(90);
    }

    // 8. Executable match — STRICTLY ONLY when query explicitly mentions .exe
    if is_exe_search {
        if item.executables_lower.iter().any(|e| e == needle) {
            score = score.max(600);
        } else if item.executables_lower.iter().any(|e| e.contains(needle)) {
            score = score.max(200);
        }
    }

    if score > 0 {
        // Bonus for active live quests
        if item.is_live_quest {
            score += 50;
        }
        // Small length-bonus so shorter, more concise matches rank higher
        let length_bonus = 50u32.saturating_sub((item.name_lower.len() / 2) as u32);
        score += length_bonus;
    }

    score
}

/// Query the index, building it on first use. Returns at most `limit` games.
pub fn query(
    app_data_dir: &Path,
    needle: Option<&str>,
    os: Option<&str>,
    limit: usize,
    offset: usize,
) -> Vec<DetectableGame> {
    let index = ensure_index(app_data_dir);
    let Some(index) = index.as_ref() else {
        return Vec::new();
    };

    let needle_str = needle.unwrap_or("").trim().to_lowercase();
    let os_filter = os.and_then(|value| {
        let bit = os_bit(value);
        (bit != 0).then_some(bit)
    });
    let limit = limit.clamp(1, MAX_LIMIT);

    if needle_str.is_empty() {
        return index
            .items
            .iter()
            .filter(|item| {
                os_filter
                    .map(|bit| item.os_mask & bit != 0)
                    .unwrap_or(true)
            })
            .skip(offset)
            .take(limit)
            .map(|item| item.game.clone())
            .collect();
    }

    let is_exe_search = needle_str.contains(".exe");

    let mut scored: Vec<(u32, &IndexedItem)> = index
        .items
        .iter()
        .filter(|item| {
            os_filter
                .map(|bit| item.os_mask & bit != 0)
                .unwrap_or(true)
        })
        .filter_map(|item| {
            let score = calculate_match_score(item, &needle_str, is_exe_search);
            if score > 0 {
                Some((score, item))
            } else {
                None
            }
        })
        .collect();

    // Sort descending by match score, then alphabetical by name
    scored.sort_by(|a, b| {
        b.0.cmp(&a.0)
            .then_with(|| a.1.name_lower.cmp(&b.1.name_lower))
    });

    scored
        .into_iter()
        .skip(offset)
        .take(limit)
        .map(|(_, item)| item.game.clone())
        .collect()
}

/// Number of indexed games matching a query, without materialising the page.
pub fn count(app_data_dir: &Path, needle: Option<&str>, os: Option<&str>) -> usize {
    let index = ensure_index(app_data_dir);
    let Some(index) = index.as_ref() else {
        return 0;
    };

    let needle_str = needle.unwrap_or("").trim().to_lowercase();
    let os_filter = os.and_then(|value| {
        let bit = os_bit(value);
        (bit != 0).then_some(bit)
    });

    if needle_str.is_empty() {
        return index
            .items
            .iter()
            .filter(|item| {
                os_filter
                    .map(|bit| item.os_mask & bit != 0)
                    .unwrap_or(true)
            })
            .count();
    }

    let is_exe_search = needle_str.contains(".exe");

    index
        .items
        .iter()
        .filter(|item| {
            os_filter
                .map(|bit| item.os_mask & bit != 0)
                .unwrap_or(true)
        })
        .filter(|item| calculate_match_score(item, &needle_str, is_exe_search) > 0)
        .count()
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn test_generate_aliases_and_acronyms_gta_vi() {
        let (aliases, acronyms) = generate_aliases_and_acronyms("Grand Theft Auto VI");
        assert!(aliases.contains(&"grand theft auto 6".to_string()));
        assert!(acronyms.contains(&"gta".to_string()));
        assert!(acronyms.contains(&"gtavi".to_string()));
        assert!(acronyms.contains(&"gta vi".to_string()));
        assert!(acronyms.contains(&"gta6".to_string()));
        assert!(acronyms.contains(&"gta 6".to_string()));
    }

    #[test]
    fn test_generate_aliases_and_acronyms_cs2() {
        let (aliases, acronyms) = generate_aliases_and_acronyms("Counter-Strike 2");
        assert!(aliases.contains(&"counter strike ii".to_string()));
        assert!(acronyms.contains(&"cs".to_string()));
        assert!(acronyms.contains(&"cs2".to_string()));
        assert!(acronyms.contains(&"cs 2".to_string()));
    }

    #[test]
    fn test_never_matches_exe_unless_exe_is_typed() {
        let item = IndexedItem {
            game: DetectableGame {
                id: "123".to_string(),
                name: "Chasing Tails".to_string(),
                aliases: vec![],
                executables: vec![crate::detectable_games::DetectableExecutable {
                    name: "chasingtails_gtav.exe".to_string(),
                    os: "win32".to_string(),
                    is_launcher: false,
                }],
                icon_hash: None,
                cover_image_hash: None,
                themes: None,
                quest_duration_seconds: None,
                category: None,
            },
            name_lower: "chasing tails".to_string(),
            title_words: vec!["chasing".to_string(), "tails".to_string()],
            acronyms: vec!["ct".to_string()],
            aliases_lower: vec![],
            executables_lower: vec!["chasingtails_gtav.exe".to_string()],
            os_mask: OS_WIN32,
            is_live_quest: false,
        };

        // Searching "gta" should NOT match Chasing Tails
        assert_eq!(calculate_match_score(&item, "gta", false), 0);

        // Searching "gtav.exe" SHOULD match because .exe is typed
        assert!(calculate_match_score(&item, "gtav.exe", true) > 0);
    }
}
