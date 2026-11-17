-- 0004: Admin command suite, anti-abuse engine, audit log, and D1-backed session hardening.
-- All statements are additive and idempotent; no existing column or row is altered or dropped.

-- Per-member telemetry that must not live on the public row.
CREATE TABLE IF NOT EXISTS member_telemetry (
  user_id TEXT PRIMARY KEY,
  device_hash TEXT NOT NULL DEFAULT '',
  network_hash TEXT NOT NULL DEFAULT '',
  risk_score INTEGER NOT NULL DEFAULT 0,
  flagged INTEGER NOT NULL DEFAULT 0,
  last_event_at TEXT NOT NULL DEFAULT '',
  last_event_ts INTEGER NOT NULL DEFAULT 0,
  orbs_1h INTEGER NOT NULL DEFAULT 0,
  orbs_window_start INTEGER NOT NULL DEFAULT 0,
  updated_at TEXT NOT NULL DEFAULT ''
);

-- Granular bans keyed by irreversible salted hashes.
CREATE TABLE IF NOT EXISTS bans (
  id TEXT PRIMARY KEY,
  device_hash TEXT NOT NULL DEFAULT '',
  network_hash TEXT NOT NULL DEFAULT '',
  mode TEXT NOT NULL,
  reason TEXT NOT NULL,
  expires_at TEXT NOT NULL DEFAULT '',
  active INTEGER NOT NULL DEFAULT 1,
  created_by TEXT NOT NULL DEFAULT 'admin',
  created_at TEXT NOT NULL
);

-- Append-only abuse/risk observations.
CREATE TABLE IF NOT EXISTS abuse_flags (
  id TEXT PRIMARY KEY,
  user_id TEXT NOT NULL DEFAULT '',
  device_hash TEXT NOT NULL DEFAULT '',
  network_hash TEXT NOT NULL DEFAULT '',
  kind TEXT NOT NULL,
  detail TEXT NOT NULL DEFAULT '',
  risk_score INTEGER NOT NULL DEFAULT 0,
  resolved INTEGER NOT NULL DEFAULT 0,
  created_at TEXT NOT NULL
);

-- Immutable admin audit trail.
CREATE TABLE IF NOT EXISTS admin_audit_logs (
  id TEXT PRIMARY KEY,
  actor TEXT NOT NULL DEFAULT 'admin',
  action TEXT NOT NULL,
  target TEXT NOT NULL DEFAULT '',
  detail TEXT NOT NULL DEFAULT '',
  ip_hash TEXT NOT NULL DEFAULT '',
  created_at TEXT NOT NULL
);

-- D1-backed brute-force tracking (never Worker RAM).
CREATE TABLE IF NOT EXISTS admin_login_attempts (
  ip_hash TEXT PRIMARY KEY,
  failures INTEGER NOT NULL DEFAULT 0,
  locked_until TEXT NOT NULL DEFAULT '',
  updated_at TEXT NOT NULL
);

-- Server-side sessions (enables idle timeout + panic revoke).
CREATE TABLE IF NOT EXISTS admin_sessions (
  id TEXT PRIMARY KEY,
  ua_hash TEXT NOT NULL DEFAULT '',
  epoch INTEGER NOT NULL DEFAULT 1,
  created_at TEXT NOT NULL,
  last_seen TEXT NOT NULL,
  revoked INTEGER NOT NULL DEFAULT 0
);

-- Global session epoch; incrementing it invalidates every session.
CREATE TABLE IF NOT EXISTS admin_session_state (
  id INTEGER PRIMARY KEY CHECK (id = 1),
  epoch INTEGER NOT NULL DEFAULT 1,
  updated_at TEXT NOT NULL DEFAULT ''
);
INSERT OR IGNORE INTO admin_session_state (id, epoch, updated_at) VALUES (1, 1, '');

-- Editable handle/profanity/impersonation/spam filters.
CREATE TABLE IF NOT EXISTS content_filters (
  id TEXT PRIMARY KEY,
  pattern TEXT NOT NULL UNIQUE,
  kind TEXT NOT NULL DEFAULT 'handle',
  created_at TEXT NOT NULL
);

CREATE INDEX IF NOT EXISTS idx_member_risk ON member_telemetry(risk_score DESC);
CREATE INDEX IF NOT EXISTS idx_member_flagged ON member_telemetry(flagged);
CREATE INDEX IF NOT EXISTS idx_member_last_event ON member_telemetry(last_event_at DESC);
CREATE INDEX IF NOT EXISTS idx_bans_device ON bans(device_hash, active);
CREATE INDEX IF NOT EXISTS idx_bans_network ON bans(network_hash, active);
CREATE INDEX IF NOT EXISTS idx_bans_mode ON bans(mode, active);
CREATE INDEX IF NOT EXISTS idx_bans_expires ON bans(expires_at);
CREATE INDEX IF NOT EXISTS idx_abuse_user ON abuse_flags(user_id, resolved);
CREATE INDEX IF NOT EXISTS idx_abuse_created ON abuse_flags(created_at DESC);
CREATE INDEX IF NOT EXISTS idx_audit_created ON admin_audit_logs(created_at DESC);
CREATE INDEX IF NOT EXISTS idx_audit_action ON admin_audit_logs(action);
CREATE INDEX IF NOT EXISTS idx_sessions_epoch ON admin_sessions(epoch, revoked);

-- Kill-switches and configuration defaults.
INSERT OR IGNORE INTO system_state (key, value) VALUES ('pause_leaderboard_ingestion', '0');
INSERT OR IGNORE INTO system_state (key, value) VALUES ('pause_support_submissions', '0');
INSERT OR IGNORE INTO system_state (key, value) VALUES ('strict_auto_shadowban', '0');
INSERT OR IGNORE INTO system_state (key, value) VALUES ('catalog_checksum', '');

-- Eliminate app/installer version drift: the installer build always follows the app version.
UPDATE system_state
   SET value = COALESCE((SELECT value FROM system_state WHERE key = 'app_version'), value)
 WHERE key = 'installer_version';

-- Seed the default impersonation/spam filters (editable from Mission Control).
INSERT OR IGNORE INTO content_filters (id, pattern, kind, created_at) VALUES
  ('flt_official', 'official', 'handle', ''),
  ('flt_staff', 'lunar staff', 'handle', ''),
  ('flt_admin', 'administrator', 'handle', ''),
  ('flt_moderator', 'moderator', 'handle', ''),
  ('flt_support', 'support team', 'handle', ''),
  ('flt_discord', 'discord', 'handle', ''),
  ('flt_freeorbs', 'free orbs', 'spam', ''),
  ('flt_hack', 'hack', 'spam', '');
