CREATE TABLE IF NOT EXISTS support_requests (
  id TEXT PRIMARY KEY,
  ticket_id TEXT NOT NULL UNIQUE,
  type TEXT NOT NULL DEFAULT 'bug_report',
  title TEXT NOT NULL,
  description TEXT NOT NULL,
  contact TEXT NOT NULL DEFAULT '',
  platform TEXT NOT NULL DEFAULT 'unknown',
  arch TEXT NOT NULL DEFAULT 'unknown',
  application_id TEXT NOT NULL DEFAULT '',
  executable_name TEXT NOT NULL DEFAULT '',
  status TEXT NOT NULL DEFAULT 'open',
  created_at TEXT NOT NULL,
  updated_at TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS leaderboard_moderation (
  user_id TEXT PRIMARY KEY,
  status TEXT NOT NULL DEFAULT 'clear',
  reason TEXT NOT NULL DEFAULT '',
  updated_at TEXT NOT NULL
);

CREATE INDEX IF NOT EXISTS idx_support_status_created ON support_requests(status, created_at DESC);
CREATE INDEX IF NOT EXISTS idx_support_created ON support_requests(created_at DESC);
CREATE INDEX IF NOT EXISTS idx_moderation_status ON leaderboard_moderation(status);

INSERT OR IGNORE INTO system_state (key, value) VALUES ('app_version', '1.3.2');
INSERT OR IGNORE INTO system_state (key, value) VALUES ('installer_version', '1.3.1');
INSERT OR IGNORE INTO system_state (key, value) VALUES ('release_channel', 'stable');
INSERT OR IGNORE INTO system_state (key, value) VALUES ('catalog_verified_at', '');
