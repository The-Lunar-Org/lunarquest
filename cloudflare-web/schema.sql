CREATE TABLE IF NOT EXISTS community_users (
  id TEXT PRIMARY KEY,
  device_hash TEXT NOT NULL UNIQUE,
  erasure_hash TEXT NOT NULL DEFAULT '',
  username TEXT NOT NULL UNIQUE COLLATE NOCASE,
  display_name TEXT NOT NULL,
  platform TEXT NOT NULL,
  client_version TEXT NOT NULL DEFAULT 'unknown',
  total_quests INTEGER NOT NULL DEFAULT 0,
  total_minutes INTEGER NOT NULL DEFAULT 0,
  total_orbs INTEGER NOT NULL DEFAULT 0,
  favorite_game TEXT NOT NULL DEFAULT 'General Quests',
  opt_in_at TEXT NOT NULL,
  last_active_at TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS quest_events (
  id TEXT PRIMARY KEY,
  user_id TEXT NOT NULL,
  game_id TEXT NOT NULL,
  game_name TEXT NOT NULL,
  quest_title TEXT NOT NULL,
  duration_minutes INTEGER NOT NULL,
  orbs_earned INTEGER NOT NULL,
  completed_at TEXT NOT NULL,
  dedup_key TEXT NOT NULL UNIQUE,
  FOREIGN KEY(user_id) REFERENCES community_users(id) ON DELETE CASCADE
);

CREATE TABLE IF NOT EXISTS system_state (
  key TEXT PRIMARY KEY,
  value TEXT NOT NULL
);

INSERT OR IGNORE INTO system_state (key, value) VALUES ('leaderboard_status', 'live');

CREATE TABLE IF NOT EXISTS rate_limits (
  rate_key TEXT PRIMARY KEY,
  window_start INTEGER NOT NULL,
  count INTEGER NOT NULL DEFAULT 1
);

CREATE INDEX IF NOT EXISTS idx_users_quests ON community_users(total_quests DESC);
CREATE INDEX IF NOT EXISTS idx_users_orbs ON community_users(total_orbs DESC);
CREATE INDEX IF NOT EXISTS idx_events_user ON quest_events(user_id);
CREATE INDEX IF NOT EXISTS idx_events_completed ON quest_events(completed_at DESC);
CREATE INDEX IF NOT EXISTS idx_rate_limits_window ON rate_limits(window_start);

CREATE TABLE IF NOT EXISTS support_requests (
  id TEXT PRIMARY KEY,
  ticket_id TEXT NOT NULL UNIQUE,
  type TEXT NOT NULL DEFAULT 'bug_report',
  title TEXT NOT NULL,
  description TEXT NOT NULL,
  contact TEXT NOT NULL DEFAULT '',
  platform TEXT NOT NULL DEFAULT 'unknown',
  arch TEXT NOT NULL DEFAULT 'unknown',
  application_id TEXT NOT NULL DEFAULT '',
  executable_name TEXT NOT NULL DEFAULT '',
  status TEXT NOT NULL DEFAULT 'open',
  created_at TEXT NOT NULL,
  updated_at TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS leaderboard_moderation (
  user_id TEXT PRIMARY KEY,
  status TEXT NOT NULL DEFAULT 'clear',
  reason TEXT NOT NULL DEFAULT '',
  updated_at TEXT NOT NULL
);

CREATE INDEX IF NOT EXISTS idx_support_status_created ON support_requests(status, created_at DESC);
CREATE INDEX IF NOT EXISTS idx_support_created ON support_requests(created_at DESC);
CREATE INDEX IF NOT EXISTS idx_moderation_status ON leaderboard_moderation(status);

INSERT OR IGNORE INTO system_state (key, value) VALUES ('app_version', '1.9.7');
INSERT OR IGNORE INTO system_state (key, value) VALUES ('installer_version', '1.9.7');
INSERT OR IGNORE INTO system_state (key, value) VALUES ('release_channel', 'stable');
INSERT OR IGNORE INTO system_state (key, value) VALUES ('catalog_verified_at', '');

-- Leaderboard v2 canonical tables (event-first; mirrored into legacy tables for admin compatibility).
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
CREATE INDEX IF NOT EXISTS idx_lb_events_profile ON lb_events(profile_id, completed_at DESC);
CREATE INDEX IF NOT EXISTS idx_lb_events_completed ON lb_events(completed_at DESC);
CREATE INDEX IF NOT EXISTS idx_lb_stats_orbs ON lb_profile_stats(total_orbs DESC);
CREATE INDEX IF NOT EXISTS idx_lb_stats_quests ON lb_profile_stats(total_quests DESC);
CREATE INDEX IF NOT EXISTS idx_lb_rate_window ON lb_rate_limits(window_start);
CREATE INDEX IF NOT EXISTS idx_lb_bans_device ON lb_bans(device_hash, active);
CREATE INDEX IF NOT EXISTS idx_lb_bans_network ON lb_bans(network_hash, active);
