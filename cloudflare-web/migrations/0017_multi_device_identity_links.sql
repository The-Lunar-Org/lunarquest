-- 0017: Multi-OS execution with device limit for identity links.
-- Allows up to 3 devices per identity provider while preserving unique device link bindings.

CREATE TABLE IF NOT EXISTS identity_links_v2 (
  id TEXT PRIMARY KEY,
  device_hash TEXT NOT NULL,
  provider TEXT NOT NULL CHECK(provider IN ('passkey', 'steam', 'google')),
  subject_hash TEXT NOT NULL,
  credential_id TEXT,
  public_key_spki TEXT,
  sign_count INTEGER DEFAULT 0,
  created_at TEXT NOT NULL,
  last_used_at TEXT NOT NULL,
  UNIQUE(device_hash, provider)
);

INSERT OR IGNORE INTO identity_links_v2
  SELECT id, device_hash, provider, subject_hash, credential_id, public_key_spki, sign_count, created_at, last_used_at
  FROM identity_links;

DROP TABLE IF EXISTS identity_links;
ALTER TABLE identity_links_v2 RENAME TO identity_links;

CREATE INDEX IF NOT EXISTS idx_identity_device ON identity_links(device_hash);
CREATE INDEX IF NOT EXISTS idx_identity_provider_subject ON identity_links(provider, subject_hash);

DROP INDEX IF EXISTS idx_members_handle;
CREATE INDEX IF NOT EXISTS idx_members_handle ON members(handle COLLATE NOCASE);
