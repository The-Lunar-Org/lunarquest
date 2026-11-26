-- 0018: Retire leaderboard, usernames/machine handles, and OAuth/passkey recovery.
--
-- Additive and idempotent. No table or column is dropped: an older installed client may still
-- submit legacy telemetry fields, and the dispatcher accepts them while ignoring the retired
-- values. These flags only make the disabled state explicit to older readers and the admin UI.
INSERT INTO release_config (key, value) VALUES
  ('passkey_auth_enabled', '0'),
  ('steam_auth_enabled', '0'),
  ('google_auth_enabled', '0'),
  ('leaderboard_enabled', '0')
ON CONFLICT(key) DO UPDATE SET value = '0';

INSERT OR IGNORE INTO system_state (key, value) VALUES
  ('leaderboard_status', 'in_build'),
  ('pause_leaderboard_ingestion', '0'),
  ('pause_telemetry_ingestion', '0');

-- Advance the public-cache epoch once so every previously cached leaderboard projection key is
-- unreachable. This avoids a database lookup on the unauthenticated 410 path.
INSERT INTO system_state (key, value) VALUES ('lb_cache_epoch', '1')
ON CONFLICT(key) DO UPDATE SET value = CAST(CAST(value AS INTEGER) + 1 AS TEXT);
