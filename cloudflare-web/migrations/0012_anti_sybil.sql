-- 0012: Anti-bot, anti-sybil, and leaderboard integrity fortress.
--
-- Additive only. Every table is keyed by a salted hash; no raw address, plaintext
-- identifier, or private key material is ever persisted.

-- Live release policy. Flippable from Mission Control without a redeploy.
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

-- Per-install Ed25519 public keys. The private key never leaves the desktop process.
CREATE TABLE IF NOT EXISTS device_keys (
  device_hash TEXT PRIMARY KEY,
  public_key TEXT NOT NULL,
  first_seen TEXT NOT NULL,
  last_seen TEXT NOT NULL
);

-- Single-use session tickets. The HMAC token is stateless; only its nonce is stored so a
-- completion can burn it atomically and a parallel completion cannot reuse it.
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

-- One credentialing completion per device per campaign window. A new quest for the same
-- game produces a new campaign_key, so future campaigns remain earnable.
CREATE TABLE IF NOT EXISTS quest_completions (
  device_hash TEXT NOT NULL,
  campaign_key TEXT NOT NULL,
  member_id TEXT NOT NULL DEFAULT '',
  quest_id TEXT NOT NULL DEFAULT '',
  completed_at TEXT NOT NULL,
  PRIMARY KEY (device_hash, campaign_key)
);

-- Salted subnet aggregate counters. Stores only a salted /24 (IPv4) or /48 (IPv6) hash.
CREATE TABLE IF NOT EXISTS subnet_clusters (
  subnet_hash TEXT PRIMARY KEY,
  asn INTEGER NOT NULL DEFAULT 0,
  device_count INTEGER NOT NULL DEFAULT 0,
  event_count INTEGER NOT NULL DEFAULT 0,
  window_start INTEGER NOT NULL DEFAULT 0,
  last_seen TEXT NOT NULL DEFAULT '',
  created_at TEXT NOT NULL DEFAULT ''
);

ALTER TABLE telemetry ADD COLUMN subnet_hash TEXT NOT NULL DEFAULT '';
ALTER TABLE telemetry ADD COLUMN asn INTEGER NOT NULL DEFAULT 0;

CREATE INDEX IF NOT EXISTS idx_session_device ON session_tickets(device_hash, burned);
CREATE INDEX IF NOT EXISTS idx_session_expires ON session_tickets(expires_at);
CREATE INDEX IF NOT EXISTS idx_quest_completions_member ON quest_completions(member_id, completed_at DESC);
CREATE INDEX IF NOT EXISTS idx_device_keys_seen ON device_keys(last_seen DESC);
CREATE INDEX IF NOT EXISTS idx_subnet_last_seen ON subnet_clusters(last_seen DESC);
CREATE INDEX IF NOT EXISTS idx_telemetry_subnet ON telemetry(subnet_hash);
