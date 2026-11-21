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

INSERT OR IGNORE INTO system_state (key, value) VALUES ('app_version', '1.9.2');
INSERT OR IGNORE INTO system_state (key, value) VALUES ('installer_version', '1.9.2');
INSERT OR IGNORE INTO system_state (key, value) VALUES ('release_channel', 'stable');
INSERT OR IGNORE INTO system_state (key, value) VALUES ('catalog_verified_at', '');
