-- Zero-trust support attachments + sanitized diagnostics.
--
-- Media bytes live in R2 (`SUPPORT_MEDIA`); D1 only keeps the metadata needed to serve an
-- authenticated thumbnail. A resolved ticket's media is purged by the admin purge path, and
-- deleted/spam tickets lose their objects immediately.
ALTER TABLE support_requests ADD COLUMN diagnostics_json TEXT NOT NULL DEFAULT '{}';
ALTER TABLE support_requests ADD COLUMN client_version TEXT NOT NULL DEFAULT '';
ALTER TABLE support_requests ADD COLUMN release_channel TEXT NOT NULL DEFAULT 'stable';

CREATE TABLE IF NOT EXISTS support_attachments (
  id TEXT PRIMARY KEY,
  ticket_id TEXT NOT NULL,
  r2_key TEXT NOT NULL,
  file_name TEXT NOT NULL DEFAULT '',
  mime_type TEXT NOT NULL DEFAULT '',
  byte_size INTEGER NOT NULL DEFAULT 0,
  width INTEGER NOT NULL DEFAULT 0,
  height INTEGER NOT NULL DEFAULT 0,
  sha256 TEXT NOT NULL DEFAULT '',
  created_at TEXT NOT NULL,
  FOREIGN KEY(ticket_id) REFERENCES support_requests(ticket_id) ON DELETE CASCADE
);

CREATE INDEX IF NOT EXISTS idx_support_attachments_ticket ON support_attachments(ticket_id);
