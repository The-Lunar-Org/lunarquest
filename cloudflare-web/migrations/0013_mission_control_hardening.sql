-- 0013: Mission Control schema hardening and resilience.
-- Idempotent schema migration ensuring all canonical tables, columns,
-- and fallback projections exist for the rebuilt Mission Control.

-- 1. Moderation table
CREATE TABLE IF NOT EXISTS moderation (
  member_id TEXT PRIMARY KEY,
  status TEXT NOT NULL DEFAULT 'clear',
  reason TEXT NOT NULL DEFAULT '',
  updated_at TEXT NOT NULL
);

-- Backfill from legacy leaderboard_moderation if present
INSERT OR IGNORE INTO moderation (member_id, status, reason, updated_at)
SELECT user_id, status, reason, updated_at FROM leaderboard_moderation
WHERE user_id IS NOT NULL;

-- 2. Anti-sybil & release policy config tables
CREATE TABLE IF NOT EXISTS release_config (
  key TEXT PRIMARY KEY,
  value TEXT NOT NULL
);

INSERT OR IGNORE INTO release_config (key, value) VALUES
  ('require_signatures', '0'),
  ('signature_required_version', '1.9.12'),
  ('min_supported_version', '1.9.0'),
  ('session_min_seconds', '840'),
  ('session_max_seconds', '21600'),
  ('subnet_device_burst', '12');

CREATE TABLE IF NOT EXISTS device_keys (
  device_hash TEXT PRIMARY KEY,
  public_key TEXT NOT NULL,
  first_seen TEXT NOT NULL,
  last_seen TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS session_tickets (
  nonce TEXT PRIMARY KEY,
  device_hash TEXT NOT NULL,
  quest_id TEXT NOT NULL DEFAULT '',
  campaign_key TEXT NOT NULL DEFAULT '',
  started_at INTEGER NOT NULL,
  expires_at INTEGER NOT NULL,
  burned INTEGER NOT NULL DEFAULT 0,
  created_at TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS quest_completions (
  device_hash TEXT NOT NULL,
  campaign_key TEXT NOT NULL,
  member_id TEXT NOT NULL DEFAULT '',
  quest_id TEXT NOT NULL DEFAULT '',
  completed_at TEXT NOT NULL,
  PRIMARY KEY (device_hash, campaign_key)
);

CREATE TABLE IF NOT EXISTS subnet_clusters (
  subnet_hash TEXT PRIMARY KEY,
  asn INTEGER NOT NULL DEFAULT 0,
  device_count INTEGER NOT NULL DEFAULT 0,
  event_count INTEGER NOT NULL DEFAULT 0,
  window_start INTEGER NOT NULL DEFAULT 0,
  last_seen TEXT NOT NULL DEFAULT '',
  created_at TEXT NOT NULL DEFAULT ''
);

-- 3. Content filters table
CREATE TABLE IF NOT EXISTS content_filters (
  id TEXT PRIMARY KEY,
  pattern TEXT NOT NULL UNIQUE COLLATE NOCASE,
  kind TEXT NOT NULL DEFAULT 'handle',
  created_at TEXT NOT NULL
);

-- 4. Daily stats table
CREATE TABLE IF NOT EXISTS daily_stats (
  day TEXT NOT NULL,
  platform TEXT NOT NULL,
  quest_count INTEGER NOT NULL DEFAULT 0,
  minutes INTEGER NOT NULL DEFAULT 0,
  orbs INTEGER NOT NULL DEFAULT 0,
  PRIMARY KEY (day, platform)
);

-- 5. Support notes table
CREATE TABLE IF NOT EXISTS support_notes (
  id TEXT PRIMARY KEY,
  ticket_id TEXT NOT NULL,
  author TEXT NOT NULL DEFAULT 'admin',
  body TEXT NOT NULL,
  created_at TEXT NOT NULL
);

-- 6. Indexes for query acceleration
CREATE INDEX IF NOT EXISTS idx_moderation_status ON moderation(status);
CREATE INDEX IF NOT EXISTS idx_quest_completions_member ON quest_completions(member_id, completed_at DESC);
CREATE INDEX IF NOT EXISTS idx_device_keys_seen ON device_keys(last_seen DESC);
CREATE INDEX IF NOT EXISTS idx_subnet_last_seen ON subnet_clusters(last_seen DESC);
CREATE INDEX IF NOT EXISTS idx_session_device ON session_tickets(device_hash, burned);
CREATE INDEX IF NOT EXISTS idx_session_expires ON session_tickets(expires_at);
