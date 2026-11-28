-- Link support tickets to the salted device hash so a self-service erasure removes the ticket
-- metadata (including any contact field) along with the telemetry row. The raw device identifier
-- is never stored; the Worker computes the same salted hash it uses for members.
--
-- Apply with:
--   wrangler d1 execute lunarquest-ledger --remote --file=migrations/0024_support_request_device_hash.sql

ALTER TABLE support_requests ADD COLUMN device_hash TEXT NOT NULL DEFAULT '';

CREATE INDEX IF NOT EXISTS idx_support_device_hash ON support_requests(device_hash);
