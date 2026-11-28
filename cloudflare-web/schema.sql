-- LunarQuest canonical ledger — Mission Control rebuild.
-- Single canonical surface: members / events / member_stats / telemetry.
-- Legacy v1+v2 mirror tables are retired; migrations 0001-0011 document the history.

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

CREATE TABLE IF NOT EXISTS telemetry (
  member_id TEXT PRIMARY KEY,
  device_hash TEXT NOT NULL DEFAULT '',
  network_hash TEXT NOT NULL DEFAULT '',
  hwid_hash TEXT NOT NULL DEFAULT '',
  hwid_challenge_pending INTEGER NOT NULL DEFAULT 0,
  risk_score INTEGER NOT NULL DEFAULT 0,
  flagged INTEGER NOT NULL DEFAULT 0,
  subnet_hash TEXT NOT NULL DEFAULT '',
  asn INTEGER NOT NULL DEFAULT 0,
  last_event_at TEXT NOT NULL DEFAULT '',
  last_event_ts INTEGER NOT NULL DEFAULT 0,
  orbs_1h INTEGER NOT NULL DEFAULT 0,
  orbs_window_start INTEGER NOT NULL DEFAULT 0,
  updated_at TEXT NOT NULL DEFAULT '',
  FOREIGN KEY(member_id) REFERENCES members(id) ON DELETE CASCADE
);

CREATE TABLE IF NOT EXISTS bans (
  id TEXT PRIMARY KEY,
  member_id TEXT NOT NULL DEFAULT '',
  device_hash TEXT NOT NULL DEFAULT '',
  network_hash TEXT NOT NULL DEFAULT '',
  hwid_hash TEXT NOT NULL DEFAULT '',
  mode TEXT NOT NULL,
  reason TEXT NOT NULL,
  expires_at TEXT NOT NULL DEFAULT '',
  active INTEGER NOT NULL DEFAULT 1,
  created_by TEXT NOT NULL DEFAULT 'admin',
  created_at TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS abuse_flags (
  id TEXT PRIMARY KEY,
  member_id TEXT NOT NULL DEFAULT '',
  user_id TEXT NOT NULL DEFAULT '',
  device_hash TEXT NOT NULL DEFAULT '',
  network_hash TEXT NOT NULL DEFAULT '',
  kind TEXT NOT NULL,
  detail TEXT NOT NULL DEFAULT '',
  risk_score INTEGER NOT NULL DEFAULT 0,
  resolved INTEGER NOT NULL DEFAULT 0,
  created_at TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS release_config (
  key TEXT PRIMARY KEY,
  value TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS device_keys (
  device_hash TEXT PRIMARY KEY,
  public_key TEXT NOT NULL,
  first_seen TEXT NOT NULL,
  last_seen TEXT NOT NULL
);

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

-- One live quest session per device. The partial unique index makes the check-then-insert
-- in startSession atomic and closes the concurrent double-start window.
CREATE UNIQUE INDEX IF NOT EXISTS idx_session_one_open
  ON session_tickets(device_hash) WHERE burned = 0;

-- Single-use support proof-of-work challenges. A challenge is consumed before any D1/R2 write.
CREATE TABLE IF NOT EXISTS support_pow_used (
  challenge_hash TEXT PRIMARY KEY,
  ip_hash TEXT NOT NULL DEFAULT '',
  used_at TEXT NOT NULL
);
CREATE INDEX IF NOT EXISTS idx_support_pow_used_at ON support_pow_used(used_at);

-- Server-issued HWID challenge nonces. The acknowledgment must present the exact nonce and
-- consume it atomically, so a caller who only knows a device id cannot force a hardware ban.
CREATE TABLE IF NOT EXISTS hwid_challenges (
  member_id TEXT PRIMARY KEY,
  nonce TEXT NOT NULL,
  created_at TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS quest_completions (
  device_hash TEXT NOT NULL,
  campaign_key TEXT NOT NULL,
  member_id TEXT NOT NULL DEFAULT '',
  quest_id TEXT NOT NULL DEFAULT '',
  completed_at TEXT NOT NULL,
  PRIMARY KEY (device_hash, campaign_key)
);

CREATE TABLE IF NOT EXISTS subnet_clusters (
  subnet_hash TEXT PRIMARY KEY,
  asn INTEGER NOT NULL DEFAULT 0,
  device_count INTEGER NOT NULL DEFAULT 0,
  event_count INTEGER NOT NULL DEFAULT 0,
  window_start INTEGER NOT NULL DEFAULT 0,
  last_seen TEXT NOT NULL DEFAULT '',
  created_at TEXT NOT NULL DEFAULT ''
);

CREATE TABLE IF NOT EXISTS moderation (
  member_id TEXT PRIMARY KEY,
  status TEXT NOT NULL DEFAULT 'clear',
  reason TEXT NOT NULL DEFAULT '',
  updated_at TEXT NOT NULL DEFAULT ''
);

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
  diagnostics_json TEXT NOT NULL DEFAULT '{}',
  client_version TEXT NOT NULL DEFAULT '',
  release_channel TEXT NOT NULL DEFAULT 'stable',
  device_hash TEXT NOT NULL DEFAULT '',
  status TEXT NOT NULL DEFAULT 'open',
  created_at TEXT NOT NULL,
  updated_at TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS support_notes (
  id TEXT PRIMARY KEY,
  ticket_id TEXT NOT NULL,
  author TEXT NOT NULL DEFAULT 'admin',
  body TEXT NOT NULL,
  created_at TEXT NOT NULL,
  FOREIGN KEY(ticket_id) REFERENCES support_requests(ticket_id) ON DELETE CASCADE
);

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

CREATE TABLE IF NOT EXISTS daily_stats (
  day TEXT NOT NULL,
  platform TEXT NOT NULL,
  quest_count INTEGER NOT NULL DEFAULT 0,
  minutes INTEGER NOT NULL DEFAULT 0,
  orbs INTEGER NOT NULL DEFAULT 0,
  PRIMARY KEY (day, platform)
);

CREATE TABLE IF NOT EXISTS system_state (
  key TEXT PRIMARY KEY,
  value TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS rate_limits (
  rate_key TEXT PRIMARY KEY,
  window_start INTEGER NOT NULL,
  count INTEGER NOT NULL DEFAULT 1
);

CREATE TABLE IF NOT EXISTS content_filters (
  id TEXT PRIMARY KEY,
  pattern TEXT NOT NULL UNIQUE,
  kind TEXT NOT NULL DEFAULT 'handle',
  created_at TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS admin_audit_logs (
  id TEXT PRIMARY KEY,
  actor TEXT NOT NULL DEFAULT 'admin',
  action TEXT NOT NULL,
  target TEXT NOT NULL DEFAULT '',
  detail TEXT NOT NULL DEFAULT '',
  ip_hash TEXT NOT NULL DEFAULT '',
  created_at TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS admin_login_attempts (
  ip_hash TEXT PRIMARY KEY,
  failures INTEGER NOT NULL DEFAULT 0,
  locked_until TEXT NOT NULL DEFAULT '',
  updated_at TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS admin_sessions (
  id TEXT PRIMARY KEY,
  ua_hash TEXT NOT NULL DEFAULT '',
  epoch INTEGER NOT NULL DEFAULT 1,
  created_at TEXT NOT NULL,
  last_seen TEXT NOT NULL,
  revoked INTEGER NOT NULL DEFAULT 0
);

CREATE TABLE IF NOT EXISTS admin_session_state (
  id INTEGER PRIMARY KEY CHECK (id = 1),
  epoch INTEGER NOT NULL DEFAULT 1,
  updated_at TEXT NOT NULL DEFAULT ''
);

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
  UNIQUE(device_hash, provider)
);

CREATE TABLE IF NOT EXISTS auth_challenges (
  id TEXT PRIMARY KEY,
  kind TEXT NOT NULL CHECK(kind IN ('passkey_reg', 'passkey_auth', 'steam_state', 'google_state', 'desktop_handoff')),
  device_hash TEXT,
  payload_json TEXT NOT NULL,
  expires_at INTEGER NOT NULL,
  consumed INTEGER DEFAULT 0
);

CREATE VIEW IF NOT EXISTS active_bans AS SELECT * FROM bans WHERE active = 1;

CREATE INDEX IF NOT EXISTS idx_events_member ON events(member_id, completed_at DESC);
CREATE INDEX IF NOT EXISTS idx_events_completed ON events(completed_at DESC);
CREATE INDEX IF NOT EXISTS idx_events_game ON events(game_name);
CREATE INDEX IF NOT EXISTS idx_member_stats_quests ON member_stats(total_quests DESC);
CREATE INDEX IF NOT EXISTS idx_member_stats_orbs ON member_stats(total_orbs DESC);
CREATE INDEX IF NOT EXISTS idx_telemetry_risk ON telemetry(risk_score DESC);
CREATE INDEX IF NOT EXISTS idx_telemetry_flagged ON telemetry(flagged);
CREATE INDEX IF NOT EXISTS idx_telemetry_device ON telemetry(device_hash);
CREATE INDEX IF NOT EXISTS idx_telemetry_network ON telemetry(network_hash);
CREATE INDEX IF NOT EXISTS idx_bans_device ON bans(device_hash, active);
CREATE INDEX IF NOT EXISTS idx_bans_network ON bans(network_hash, active);
CREATE INDEX IF NOT EXISTS idx_bans_hwid ON bans(hwid_hash, active);
CREATE INDEX IF NOT EXISTS idx_bans_mode ON bans(mode, active);
CREATE INDEX IF NOT EXISTS idx_bans_expires ON bans(expires_at);
CREATE INDEX IF NOT EXISTS idx_bans_member ON bans(member_id, active);
CREATE INDEX IF NOT EXISTS idx_abuse_member ON abuse_flags(member_id, resolved);
CREATE INDEX IF NOT EXISTS idx_abuse_created ON abuse_flags(created_at DESC);
CREATE INDEX IF NOT EXISTS idx_audit_created ON admin_audit_logs(created_at DESC);
CREATE INDEX IF NOT EXISTS idx_audit_action ON admin_audit_logs(action);
CREATE INDEX IF NOT EXISTS idx_sessions_epoch ON admin_sessions(epoch, revoked);
CREATE INDEX IF NOT EXISTS idx_support_status_created ON support_requests(status, created_at DESC);
CREATE INDEX IF NOT EXISTS idx_support_device_hash ON support_requests(device_hash);
CREATE INDEX IF NOT EXISTS idx_support_created ON support_requests(created_at DESC);
CREATE INDEX IF NOT EXISTS idx_support_notes_ticket ON support_notes(ticket_id, created_at);
CREATE INDEX IF NOT EXISTS idx_daily_stats_day ON daily_stats(day DESC);
CREATE INDEX IF NOT EXISTS idx_rate_limits_window ON rate_limits(window_start);
CREATE INDEX IF NOT EXISTS idx_session_device ON session_tickets(device_hash, burned);
CREATE INDEX IF NOT EXISTS idx_session_expires ON session_tickets(expires_at);
CREATE INDEX IF NOT EXISTS idx_quest_completions_member ON quest_completions(member_id, completed_at DESC);
CREATE INDEX IF NOT EXISTS idx_device_keys_seen ON device_keys(last_seen DESC);
CREATE INDEX IF NOT EXISTS idx_subnet_last_seen ON subnet_clusters(last_seen DESC);
CREATE INDEX IF NOT EXISTS idx_telemetry_subnet ON telemetry(subnet_hash);
CREATE INDEX IF NOT EXISTS idx_members_handle ON members(handle COLLATE NOCASE);
CREATE INDEX IF NOT EXISTS idx_identity_device ON identity_links(device_hash);
CREATE INDEX IF NOT EXISTS idx_identity_provider_subject ON identity_links(provider, subject_hash);
CREATE INDEX IF NOT EXISTS idx_challenges_kind_expires ON auth_challenges(kind, expires_at);
CREATE INDEX IF NOT EXISTS idx_challenges_consumed ON auth_challenges(consumed);

INSERT OR IGNORE INTO system_state (key, value) VALUES
  ('leaderboard_status', 'live'),
  ('app_version', '1.9.7'),
  ('installer_version', '1.9.7'),
  ('release_channel', 'stable'),
  ('catalog_verified_at', ''),
  ('catalog_checksum', ''),
  ('pause_leaderboard_ingestion', '0'),
  ('pause_support_submissions', '0'),
  ('strict_auto_shadowban', '0'),
  ('ads_enabled', '0'),
  ('ad_activation_user_threshold', '10000');

INSERT OR IGNORE INTO admin_session_state (id, epoch, updated_at) VALUES (1, 1, '');

INSERT OR IGNORE INTO release_config (key, value) VALUES
  ('require_signatures', '0'),
  ('signature_required_version', '1.9.12'),
  ('min_supported_version', '1.9.0'),
  ('session_min_seconds', '840'),
  ('session_max_seconds', '21600'),
  ('subnet_device_burst', '12'),
  ('passkey_auth_enabled', '1'),
  ('steam_auth_enabled', '1'),
  ('google_auth_enabled', '1');

INSERT OR IGNORE INTO content_filters (id, pattern, kind, created_at) VALUES
  ('flt_official', 'official', 'handle', ''),
  ('flt_staff', 'lunar staff', 'handle', ''),
  ('flt_admin', 'administrator', 'handle', ''),
  ('flt_moderator', 'moderator', 'handle', ''),
  ('flt_support', 'support team', 'handle', ''),
  ('flt_discord', 'discord', 'handle', ''),
  ('flt_freeorbs', 'free orbs', 'spam', ''),
  ('flt_hack', 'hack', 'spam', '');

INSERT OR IGNORE INTO catalog_campaigns (id, name, category, quest_title, quest_duration_minutes, quest_reward, executables_json, icon_url, icon_hash, is_popular, is_live, task_type, starts_at, ends_at, updated_at) VALUES
  ('1553234742529364018', 'World of Warcraft: Forever', 'MMORPG / Blizzard', 'World of Warcraft: Forever Play', 15, '700 Orbs',
   '[{"name": "_forever_/world of warcraft.app", "os": "darwin", "is_launcher": false}, {"name": "wowb.exe", "os": "win32", "is_launcher": false}, {"name": "_forever_/wow.exe", "os": "win32", "is_launcher": false}]',
   'https://cdn.discordapp.com/app-icons/1553234742529364018/2545836bb433906f74f1fa5785a1342e.webp?size=128', '2545836bb433906f74f1fa5785a1342e', 1, 1, 'desktop', '', '2026-11-19T01:00:00Z', ''),
  ('1314682894106497096', 'Delta Force', 'Tactical Shooter / Team Jade', 'New Season Aurora', 15, '700 Orbs',
   '[{"name": "deltaforceclient.exe", "os": "win32", "is_launcher": false}, {"name": "df_garena/deltaforceclient.exe", "os": "win32", "is_launcher": false}, {"name": "win64/deltaforceclient-win64-shipping.exe", "os": "win32", "is_launcher": false}, {"name": "launcher/df_launcher_global.exe", "os": "win32", "is_launcher": true}, {"name": "launcher/df_launcher.exe", "os": "win32", "is_launcher": true}]',
   'https://cdn.discordapp.com/app-icons/1314682894106497096/4bdf24b519467ca45422f7337d093ea1.webp?size=128', '4bdf24b519467ca45422f7337d093ea1', 1, 1, 'desktop', '', '2026-11-20T01:00:00Z', ''),
  ('1124351901702570034', 'Asphalt Legends', 'Racing / Gameloft', 'Asphalt Legends', 15, '700 Orbs',
   '[{"name": "asphalt 9 legends/asphalt9_steam_x64_rtl.exe", "os": "win32", "is_launcher": false}]',
   'https://cdn.discordapp.com/app-icons/1124351901702570034/5ef6801f10b038424d2541b89463df2f.webp?size=128', '5ef6801f10b038424d2541b89463df2f', 1, 1, 'desktop', '', '2026-11-19T07:59:00Z', ''),
  ('363445589247131668', 'Illegal Soccer on Roblox', 'Metaverse / Roblox Corp', 'Illegal Soccer', 15, '700 Orbs',
   '[{"name": "roblox.app", "os": "darwin", "is_launcher": false}, {"name": "robloxplayerbeta.exe", "os": "win32", "is_launcher": false}, {"name": "roblox.exe", "os": "win32", "is_launcher": false}]',
   'https://cdn.discordapp.com/app-icons/363445589247131668/f2b60e350a2097289b3b0b877495e55f.webp?size=128', 'f2b60e350a2097289b3b0b877495e55f', 1, 1, 'desktop', '', '2026-11-26T01:00:00Z', ''),
  ('1461154307171811401', 'ARKNIGHTS: ENDFIELD', '3D RPG / Gryphline', 'New Operator: Argent Flow', 15, '700 Orbs',
   '[{"name": "endfield.exe", "os": "win32", "is_launcher": false}]',
   'https://cdn.discordapp.com/app-icons/1461154307171811401/a1c43f46f274856e6fb9edc8afda149d.webp?size=128', 'a1c43f46f274856e6fb9edc8afda149d', 1, 1, 'desktop', '', '2026-11-25T04:00:00Z', ''),
  ('1565580212664795249', 'MapleStory Classic World', 'MMORPG / Nexon America', 'MapleStory Classic World', 15, '700 Orbs',
   '[{"name": "maplestory classic world.app", "os": "darwin", "is_launcher": false}, {"name": "maplestorycw/appdata/maplestory.exe", "os": "win32", "is_launcher": false}, {"name": "mscw/maplestory.exe", "os": "win32", "is_launcher": false}]',
   'https://cdn.discordapp.com/app-icons/1565580212664795249/fe17ff11b4cb337c3d03185ac8cdd997.webp?size=128', 'fe17ff11b4cb337c3d03185ac8cdd997', 1, 1, 'desktop', '', '2026-11-19T07:59:00Z', ''),
  ('1437509662303059998', 'Where Winds Meet', 'Open World Wuxia / NetEase', 'Anniversary | Claim over $150 in rewards', 15, '700 Orbs',
   '[{"name": "wwm.exe", "os": "win32", "is_launcher": false}, {"name": "where winds meet.exe", "os": "win32", "is_launcher": false}]',
   'https://cdn.discordapp.com/app-icons/1437509662303059998/54b48542501564ce5e9837f7fa3171a5.webp?size=128', '54b48542501564ce5e9837f7fa3171a5', 1, 1, 'desktop', '', '2026-11-23T07:59:00Z', '');
