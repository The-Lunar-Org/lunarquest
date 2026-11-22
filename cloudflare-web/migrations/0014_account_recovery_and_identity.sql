-- 0014: Unified Zero-PII Account Recovery and Identity Links.
-- Idempotent schema migration for WebAuthn passkeys, blind-hashed Steam OpenID 2.0,
-- blind-hashed Google Sign-In, and atomic desktop handoff.

CREATE TABLE IF NOT EXISTS identity_links (
  id TEXT PRIMARY KEY,
  device_hash TEXT NOT NULL,
  provider TEXT NOT NULL CHECK(provider IN ('passkey', 'steam', 'google')),
  subject_hash TEXT NOT NULL,
  credential_id TEXT,
  public_key_spki TEXT,
  sign_count INTEGER DEFAULT 0,
  created_at TEXT NOT NULL,
  last_used_at TEXT NOT NULL,
  UNIQUE(provider, subject_hash)
);

CREATE TABLE IF NOT EXISTS auth_challenges (
  id TEXT PRIMARY KEY,
  kind TEXT NOT NULL CHECK(kind IN ('passkey_reg', 'passkey_auth', 'steam_state', 'google_state', 'desktop_handoff')),
  device_hash TEXT,
  payload_json TEXT NOT NULL,
  expires_at INTEGER NOT NULL,
  consumed INTEGER DEFAULT 0
);

CREATE INDEX IF NOT EXISTS idx_identity_device ON identity_links(device_hash);
CREATE INDEX IF NOT EXISTS idx_identity_provider_subject ON identity_links(provider, subject_hash);
CREATE INDEX IF NOT EXISTS idx_challenges_kind_expires ON auth_challenges(kind, expires_at);
CREATE INDEX IF NOT EXISTS idx_challenges_consumed ON auth_challenges(consumed);

INSERT OR IGNORE INTO release_config (key, value) VALUES
  ('passkey_auth_enabled', '1'),
  ('steam_auth_enabled', '1'),
  ('google_auth_enabled', '1');
