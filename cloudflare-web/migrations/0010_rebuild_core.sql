-- 0010: Mission Control rebuild — canonical unified core.
-- The v1 tables (community_users / quest_events) and the v2 mirror (lb_*) are consolidated into
-- a single canonical surface: members / events / member_stats / telemetry. Every new read and
-- write path targets these tables. Statements are additive and idempotent; legacy tables are
-- not dropped here (0011 migrates their data in, and a later release retires them).

-- ------------------------------------------------------------------
-- Canonical members (merges community_users + lb_profiles)
-- ------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS members (
  id TEXT PRIMARY KEY,
  device_hash TEXT NOT NULL UNIQUE,
  erasure_hash TEXT NOT NULL DEFAULT '',
  handle TEXT NOT NULL DEFAULT '' COLLATE NOCASE,
  display_name TEXT NOT NULL DEFAULT '',
  platform TEXT NOT NULL DEFAULT 'Desktop',
  client_version TEXT NOT NULL DEFAULT 'unknown',
  status TEXT NOT NULL DEFAULT 'active',
  opt_in_at TEXT NOT NULL DEFAULT '',
  last_active_at TEXT NOT NULL DEFAULT '',
  created_at TEXT NOT NULL DEFAULT ''
);

-- ------------------------------------------------------------------
-- Canonical quest events (merges quest_events + lb_events on dedup_key)
-- ------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS events (
  id TEXT PRIMARY KEY,
  member_id TEXT NOT NULL,
  campaign_id TEXT NOT NULL DEFAULT '',
  game_id TEXT NOT NULL DEFAULT '0',
  game_name TEXT NOT NULL,
  quest_title TEXT NOT NULL,
  method TEXT NOT NULL DEFAULT 'desktop',
  duration_minutes INTEGER NOT NULL DEFAULT 15,
  orbs INTEGER NOT NULL DEFAULT 0,
  completed_at TEXT NOT NULL,
  dedup_key TEXT NOT NULL UNIQUE,
  FOREIGN KEY(member_id) REFERENCES members(id) ON DELETE CASCADE
);

CREATE INDEX IF NOT EXISTS idx_events_member ON events(member_id, completed_at DESC);
CREATE INDEX IF NOT EXISTS idx_events_completed ON events(completed_at DESC);
CREATE INDEX IF NOT EXISTS idx_events_game ON events(game_name);

-- ------------------------------------------------------------------
-- Canonical per-member aggregates (rebuilt from events after migration)
-- ------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS member_stats (
  member_id TEXT PRIMARY KEY,
  total_quests INTEGER NOT NULL DEFAULT 0,
  total_minutes INTEGER NOT NULL DEFAULT 0,
  total_orbs INTEGER NOT NULL DEFAULT 0,
  active_days INTEGER NOT NULL DEFAULT 0,
  last_completed_at TEXT NOT NULL DEFAULT '',
  favorite_game TEXT NOT NULL DEFAULT 'General Quests',
  updated_at TEXT NOT NULL DEFAULT '',
  FOREIGN KEY(member_id) REFERENCES members(id) ON DELETE CASCADE
);

CREATE INDEX IF NOT EXISTS idx_member_stats_quests ON member_stats(total_quests DESC);
CREATE INDEX IF NOT EXISTS idx_member_stats_orbs ON member_stats(total_orbs DESC);

-- ------------------------------------------------------------------
-- Canonical per-member telemetry (from member_telemetry; never stores plaintext IPs)
-- ------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS telemetry (
  member_id TEXT PRIMARY KEY,
  device_hash TEXT NOT NULL DEFAULT '',
  network_hash TEXT NOT NULL DEFAULT '',
  hwid_hash TEXT NOT NULL DEFAULT '',
  hwid_challenge_pending INTEGER NOT NULL DEFAULT 0,
  risk_score INTEGER NOT NULL DEFAULT 0,
  flagged INTEGER NOT NULL DEFAULT 0,
  last_event_at TEXT NOT NULL DEFAULT '',
  last_event_ts INTEGER NOT NULL DEFAULT 0,
  orbs_1h INTEGER NOT NULL DEFAULT 0,
  orbs_window_start INTEGER NOT NULL DEFAULT 0,
  updated_at TEXT NOT NULL DEFAULT '',
  FOREIGN KEY(member_id) REFERENCES members(id) ON DELETE CASCADE
);

CREATE INDEX IF NOT EXISTS idx_telemetry_risk ON telemetry(risk_score DESC);
CREATE INDEX IF NOT EXISTS idx_telemetry_flagged ON telemetry(flagged);
CREATE INDEX IF NOT EXISTS idx_telemetry_device ON telemetry(device_hash);
CREATE INDEX IF NOT EXISTS idx_telemetry_network ON telemetry(network_hash);

-- ------------------------------------------------------------------
-- Bans: link sanctions to a member for directory joins
-- ------------------------------------------------------------------
ALTER TABLE bans ADD COLUMN member_id TEXT NOT NULL DEFAULT '';
CREATE INDEX IF NOT EXISTS idx_bans_member ON bans(member_id, active);

-- ------------------------------------------------------------------
-- Abuse flags: link observations to a member
-- ------------------------------------------------------------------
ALTER TABLE abuse_flags ADD COLUMN member_id TEXT NOT NULL DEFAULT '';
CREATE INDEX IF NOT EXISTS idx_abuse_member ON abuse_flags(member_id, resolved);

-- ------------------------------------------------------------------
-- Support: internal notes thread per ticket (NEW capability)
-- ------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS support_notes (
  id TEXT PRIMARY KEY,
  ticket_id TEXT NOT NULL,
  author TEXT NOT NULL DEFAULT 'admin',
  body TEXT NOT NULL,
  created_at TEXT NOT NULL,
  FOREIGN KEY(ticket_id) REFERENCES support_requests(ticket_id) ON DELETE CASCADE
);
CREATE INDEX IF NOT EXISTS idx_support_notes_ticket ON support_notes(ticket_id, created_at);

-- ------------------------------------------------------------------
-- Detectable catalog: campaigns editable from Mission Control (NEW capability)
-- ------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS catalog_campaigns (
  id TEXT PRIMARY KEY,
  name TEXT NOT NULL,
  category TEXT NOT NULL DEFAULT '',
  quest_title TEXT NOT NULL DEFAULT '',
  quest_duration_minutes INTEGER NOT NULL DEFAULT 15,
  quest_reward TEXT NOT NULL DEFAULT '700 Orbs',
  executables_json TEXT NOT NULL DEFAULT '[]',
  icon_url TEXT NOT NULL DEFAULT '',
  icon_hash TEXT NOT NULL DEFAULT '',
  is_popular INTEGER NOT NULL DEFAULT 1,
  is_live INTEGER NOT NULL DEFAULT 1,
  task_type TEXT NOT NULL DEFAULT 'desktop',
  starts_at TEXT NOT NULL DEFAULT '',
  ends_at TEXT NOT NULL DEFAULT '',
  updated_at TEXT NOT NULL DEFAULT ''
);

-- ------------------------------------------------------------------
-- Daily platform aggregates (renamed alias of lb_daily_stats semantics)
-- ------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS daily_stats (
  day TEXT NOT NULL,
  platform TEXT NOT NULL,
  quest_count INTEGER NOT NULL DEFAULT 0,
  minutes INTEGER NOT NULL DEFAULT 0,
  orbs INTEGER NOT NULL DEFAULT 0,
  PRIMARY KEY (day, platform)
);

-- ------------------------------------------------------------------
-- Active-ban projection used by every ingestion gate
-- ------------------------------------------------------------------
CREATE VIEW IF NOT EXISTS active_bans AS
  SELECT * FROM bans WHERE active = 1;

CREATE INDEX IF NOT EXISTS idx_daily_stats_day ON daily_stats(day DESC);
