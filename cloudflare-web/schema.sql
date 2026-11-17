CREATE TABLE IF NOT EXISTS community_users (
  id TEXT PRIMARY KEY,
  device_hash TEXT NOT NULL UNIQUE,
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

INSERT OR IGNORE INTO system_state (key, value) VALUES ('leaderboard_status', 'in_build');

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
