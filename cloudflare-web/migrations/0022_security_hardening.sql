-- 0022 security hardening
--
-- 1. One live quest session per device: dedupe existing rows, then enforce atomically.
-- 2. Single-use support proof-of-work challenges.
-- 3. Server-issued HWID challenge nonces.
--
-- Apply with:
--   wrangler d1 execute lunarquest-ledger --remote --file=migrations/0022_security_hardening.sql

-- Keep at most one unburned ticket per device (the lowest nonce is deterministic).
UPDATE session_tickets
SET burned = 1
WHERE burned = 0
  AND nonce NOT IN (
    SELECT MIN(nonce) FROM session_tickets WHERE burned = 0 GROUP BY device_hash
  );

CREATE UNIQUE INDEX IF NOT EXISTS idx_session_one_open
  ON session_tickets(device_hash) WHERE burned = 0;

CREATE TABLE IF NOT EXISTS support_pow_used (
  challenge_hash TEXT PRIMARY KEY,
  ip_hash TEXT NOT NULL DEFAULT '',
  used_at TEXT NOT NULL
);
CREATE INDEX IF NOT EXISTS idx_support_pow_used_at ON support_pow_used(used_at);

CREATE TABLE IF NOT EXISTS hwid_challenges (
  member_id TEXT PRIMARY KEY,
  nonce TEXT NOT NULL,
  created_at TEXT NOT NULL
);

-- Opportunity cleanup for old proof records; the Worker also prunes these.
DELETE FROM support_pow_used WHERE used_at < datetime('now', '-2 days');
