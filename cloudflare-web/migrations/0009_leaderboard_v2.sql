-- 0009: Leaderboard v2 event-first schema.
-- Additive and idempotent. Legacy community_users / quest_events remain in place as the
-- compatibility mirror for the admin console, while v2 reads canonical lb_* tables.

CREATE TABLE IF NOT EXISTS lb_profiles (
  public_id TEXT PRIMARY KEY,
  device_hash TEXT NOT NULL UNIQUE,
  erasure_hash TEXT NOT NULL DEFAULT '',
  handle TEXT NOT NULL UNIQUE COLLATE NOCASE,
  platform TEXT NOT NULL DEFAULT 'Desktop',
  client_version TEXT NOT NULL DEFAULT 'unknown',
  opt_in_at TEXT NOT NULL,
  last_active_at TEXT NOT NULL,
  status TEXT NOT NULL DEFAULT 'active',
  created_at TEXT NOT NULL DEFAULT ''
);

CREATE TABLE IF NOT EXISTS lb_events (
  id TEXT PRIMARY KEY,
  profile_id TEXT NOT NULL,
  campaign_id TEXT NOT NULL DEFAULT '',
  game_id TEXT NOT NULL DEFAULT '',
  game_name TEXT NOT NULL,
  quest_title TEXT NOT NULL,
  method TEXT NOT NULL DEFAULT 'desktop',
  duration_minutes INTEGER NOT NULL DEFAULT 15,
  orbs INTEGER NOT NULL DEFAULT 0,
  completed_at TEXT NOT NULL,
  dedup_key TEXT NOT NULL UNIQUE,
  FOREIGN KEY(profile_id) REFERENCES lb_profiles(public_id) ON DELETE CASCADE
);

CREATE TABLE IF NOT EXISTS lb_profile_stats (
  profile_id TEXT PRIMARY KEY,
  total_quests INTEGER NOT NULL DEFAULT 0,
  total_minutes INTEGER NOT NULL DEFAULT 0,
  total_orbs INTEGER NOT NULL DEFAULT 0,
  active_days INTEGER NOT NULL DEFAULT 0,
  last_completed_at TEXT NOT NULL DEFAULT '',
  favorite_game TEXT NOT NULL DEFAULT 'General Quests',
  updated_at TEXT NOT NULL DEFAULT ''
);

CREATE TABLE IF NOT EXISTS lb_daily_stats (
  day TEXT NOT NULL,
  platform TEXT NOT NULL,
  quest_count INTEGER NOT NULL DEFAULT 0,
  minutes INTEGER NOT NULL DEFAULT 0,
  orbs INTEGER NOT NULL DEFAULT 0,
  PRIMARY KEY (day, platform)
);

CREATE TABLE IF NOT EXISTS lb_rate_limits (
  rate_key TEXT PRIMARY KEY,
  window_start INTEGER NOT NULL,
  count INTEGER NOT NULL DEFAULT 0
);

CREATE TABLE IF NOT EXISTS lb_bans (
  id TEXT PRIMARY KEY,
  device_hash TEXT NOT NULL DEFAULT '',
  network_hash TEXT NOT NULL DEFAULT '',
  mode TEXT NOT NULL DEFAULT 'TEMP',
  reason TEXT NOT NULL DEFAULT '',
  expires_at TEXT NOT NULL DEFAULT '',
  active INTEGER NOT NULL DEFAULT 1,
  created_at TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS lb_abuse_flags (
  id TEXT PRIMARY KEY,
  profile_id TEXT NOT NULL DEFAULT '',
  kind TEXT NOT NULL,
  detail TEXT NOT NULL DEFAULT '',
  risk INTEGER NOT NULL DEFAULT 0,
  resolved INTEGER NOT NULL DEFAULT 0,
  created_at TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS lb_audit_log (
  id TEXT PRIMARY KEY,
  actor TEXT NOT NULL DEFAULT 'edge',
  action TEXT NOT NULL,
  target TEXT NOT NULL DEFAULT '',
  detail TEXT NOT NULL DEFAULT '',
  created_at TEXT NOT NULL
);

CREATE INDEX IF NOT EXISTS idx_lb_profiles_device ON lb_profiles(device_hash);
CREATE INDEX IF NOT EXISTS idx_lb_profiles_handle ON lb_profiles(handle COLLATE NOCASE);
CREATE INDEX IF NOT EXISTS idx_lb_events_profile ON lb_events(profile_id, completed_at DESC);
CREATE INDEX IF NOT EXISTS idx_lb_events_completed ON lb_events(completed_at DESC);
CREATE INDEX IF NOT EXISTS idx_lb_stats_orbs ON lb_profile_stats(total_orbs DESC);
CREATE INDEX IF NOT EXISTS idx_lb_stats_quests ON lb_profile_stats(total_quests DESC);
CREATE INDEX IF NOT EXISTS idx_lb_rate_window ON lb_rate_limits(window_start);
CREATE INDEX IF NOT EXISTS idx_lb_bans_device ON lb_bans(device_hash, active);
CREATE INDEX IF NOT EXISTS idx_lb_bans_network ON lb_bans(network_hash, active);
CREATE INDEX IF NOT EXISTS idx_lb_flags_created ON lb_abuse_flags(created_at DESC);

-- Backfill profiles from the legacy ledger. public_id intentionally matches the legacy user id so
-- moderation records, bans, and admin tooling keep referring to the same identity.
INSERT OR IGNORE INTO lb_profiles
  (public_id, device_hash, erasure_hash, handle, platform, client_version, opt_in_at, last_active_at, status, created_at)
SELECT
  u.id,
  u.device_hash,
  u.erasure_hash,
  COALESCE(NULLIF(u.username, ''), NULLIF(u.display_name, ''), 'lunar-' || SUBSTR(u.id, 5, 6)),
  u.platform,
  u.client_version,
  u.opt_in_at,
  u.last_active_at,
  CASE WHEN EXISTS (
    SELECT 1 FROM leaderboard_moderation m WHERE m.user_id = u.id AND m.status = 'banned'
  ) THEN 'banned' ELSE 'active' END,
  u.opt_in_at
FROM community_users u;

-- Backfill events, preserving the legacy dedup key so replay protection remains intact.
INSERT OR IGNORE INTO lb_events
  (id, profile_id, campaign_id, game_id, game_name, quest_title, method, duration_minutes, orbs, completed_at, dedup_key)
SELECT
  e.id,
  e.user_id,
  COALESCE(NULLIF(e.game_id, ''), '0'),
  COALESCE(NULLIF(e.game_id, ''), '0'),
  e.game_name,
  e.quest_title,
  'desktop',
  e.duration_minutes,
  e.orbs_earned,
  e.completed_at,
  e.dedup_key
FROM quest_events e
WHERE EXISTS (SELECT 1 FROM community_users u WHERE u.id = e.user_id);

-- Rebuild derived profile statistics from the canonical event rows.
INSERT OR REPLACE INTO lb_profile_stats
  (profile_id, total_quests, total_minutes, total_orbs, active_days, last_completed_at, favorite_game, updated_at)
SELECT
  e.profile_id,
  COUNT(*),
  COALESCE(SUM(e.duration_minutes), 0),
  COALESCE(SUM(e.orbs), 0),
  COUNT(DISTINCT SUBSTR(e.completed_at, 1, 10)),
  MAX(e.completed_at),
  COALESCE((
    SELECT e2.game_name FROM lb_events e2
    WHERE e2.profile_id = e.profile_id
    ORDER BY e2.completed_at DESC LIMIT 1
  ), 'General Quests'),
  datetime('now')
FROM lb_events e
GROUP BY e.profile_id;

-- Backfill daily aggregates used by the rebuilt stats endpoint.
INSERT OR REPLACE INTO lb_daily_stats (day, platform, quest_count, minutes, orbs)
SELECT
  SUBSTR(e.completed_at, 1, 10),
  COALESCE(NULLIF(p.platform, ''), 'Desktop'),
  COUNT(*),
  COALESCE(SUM(e.duration_minutes), 0),
  COALESCE(SUM(e.orbs), 0)
FROM lb_events e
JOIN lb_profiles p ON p.public_id = e.profile_id
GROUP BY SUBSTR(e.completed_at, 1, 10), COALESCE(NULLIF(p.platform, ''), 'Desktop');
