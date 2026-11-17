-- 1.5.3: grief-safe self-serve erasure (Charter §5.1).
-- Stores only a salted SHA-256 hash of the client-generated erasure token.
ALTER TABLE community_users ADD COLUMN erasure_hash TEXT NOT NULL DEFAULT '';
