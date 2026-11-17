//! Lazily-built, in-memory index over Discord's detectable-games registry.
//!
//! The WebView should never receive the whole multi-megabyte registry just to show one page, and
//! the registry should not be re-parsed on every process scan. We parse the cached registry once
//! on a blocking worker thread, pre-compute lowercase search keys and a per-game OS bitmask, and
//! then serve paginated queries in well under a millisecond.

use crate::detectable_games::DetectableGame;
use std::path::Path;
use std::sync::Mutex;

const OS_DARWIN: u8 = 1 << 0;
const OS_WIN32: u8 = 1 << 1;
const OS_LINUX: u8 = 1 << 2;

/// Default page size and the hard ceiling for any single response.
pub const DEFAULT_LIMIT: usize = 50;
pub const MAX_LIMIT: usize = 200;

struct CatalogIndex {
    games: Vec<DetectableGame>,
    /// Lowercase name + id + aliases + executable names, joined for O(1) substring scans.
    haystacks: Vec<String>,
    os_masks: Vec<u8>,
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

fn indexed_haystack(game: &DetectableGame) -> String {
    let mut haystack = String::with_capacity(game.name.len() + 32);
    haystack.push_str(&game.name.to_lowercase());
    haystack.push(' ');
    haystack.push_str(&game.id);
    for alias in &game.aliases {
        haystack.push(' ');
        haystack.push_str(&alias.to_lowercase());
    }
    for executable in &game.executables {
        haystack.push(' ');
        haystack.push_str(&executable.name.to_lowercase());
    }
    haystack
}

fn build(app_data_dir: &Path) -> CatalogIndex {
    let games = crate::detectable_games::read_cached_games(app_data_dir)
        .filter(|games| !games.is_empty())
        .unwrap_or_else(crate::detectable_games::bundled_baseline);
    let mut indexed: Vec<(DetectableGame, String, u8)> = games
        .into_iter()
        .map(|game| {
            let haystack = indexed_haystack(&game);
            let os_mask = game
                .executables
                .iter()
                .fold(0u8, |mask, executable| mask | os_bit(&executable.os));
            (game, haystack, os_mask)
        })
        .collect();

    indexed.sort_by(|a, b| {
        a.0.name
            .to_lowercase()
            .cmp(&b.0.name.to_lowercase())
    });

    let mut result = CatalogIndex {
        games: Vec::with_capacity(indexed.len()),
        haystacks: Vec::with_capacity(indexed.len()),
        os_masks: Vec::with_capacity(indexed.len()),
    };
    for (game, haystack, os_mask) in indexed {
        result.games.push(game);
        result.haystacks.push(haystack);
        result.os_masks.push(os_mask);
    }
    result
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

/// Borrow the parsed registry without cloning it. Used by conflict detection so a process scan
/// never re-reads or re-parses the multi-megabyte cache file.
pub fn with_games<R>(app_data_dir: &Path, f: impl FnOnce(&[DetectableGame]) -> R) -> R {
    let index = ensure_index(app_data_dir);
    match index.as_ref() {
        Some(index) => f(&index.games),
        None => f(&[]),
    }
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

    let needle = needle.unwrap_or("").trim().to_lowercase();
    let os_filter = os.and_then(|value| {
        let bit = os_bit(value);
        (bit != 0).then_some(bit)
    });
    let limit = limit.clamp(1, MAX_LIMIT);

    index
        .games
        .iter()
        .enumerate()
        .filter(|(i, _)| {
            os_filter
                .map(|bit| index.os_masks[*i] & bit != 0)
                .unwrap_or(true)
        })
        .filter(|(i, _)| needle.is_empty() || index.haystacks[*i].contains(&needle))
        .skip(offset)
        .take(limit)
        .map(|(_, game)| game.clone())
        .collect()
}

/// Number of indexed games matching a query, without materialising the page.
pub fn count(app_data_dir: &Path, needle: Option<&str>, os: Option<&str>) -> usize {
    let index = ensure_index(app_data_dir);
    let Some(index) = index.as_ref() else {
        return 0;
    };

    let needle = needle.unwrap_or("").trim().to_lowercase();
    let os_filter = os.and_then(|value| {
        let bit = os_bit(value);
        (bit != 0).then_some(bit)
    });

    (0..index.games.len())
        .filter(|i| {
            os_filter
                .map(|bit| index.os_masks[*i] & bit != 0)
                .unwrap_or(true)
        })
        .filter(|i| needle.is_empty() || index.haystacks[*i].contains(&needle))
        .count()
}
