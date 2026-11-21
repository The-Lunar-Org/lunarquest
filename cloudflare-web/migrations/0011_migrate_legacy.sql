-- 0011: Mission Control rebuild — data migration into the canonical core.
-- Merges the v1 ledger (community_users / quest_events) and the v2 mirror (lb_profiles /
-- lb_events / lb_profile_stats / member_telemetry) into members / events / member_stats /
-- telemetry. Every statement is idempotent: re-running converges to the same state.

-- ------------------------------------------------------------------
-- members: v1 rows first, then v2 fills gaps (newest erasure hash, freshest activity)
-- ------------------------------------------------------------------
INSERT INTO members (id, device_hash, erasure_hash, handle, display_name, platform, client_version, status, opt_in_at, last_active_at, created_at)
SELECT id, device_hash, erasure_hash,
       COALESCE(NULLIF(username, ''), display_name, 'lunar-' || SUBSTR(id, 5, 6)),
       COALESCE(NULLIF(username, ''), display_name, 'Runner'),
       COALESCE(NULLIF(platform, ''), 'Desktop'),
       COALESCE(NULLIF(client_version, ''), 'unknown'),
       'active', opt_in_at, last_active_at, ''
FROM community_users
WHERE device_hash <> ''
ON CONFLICT(id) DO NOTHING;

INSERT INTO members (id, device_hash, erasure_hash, handle, display_name, platform, client_version, status, opt_in_at, last_active_at, created_at)
SELECT public_id, device_hash, erasure_hash, handle, handle, platform, client_version,
       CASE WHEN status = 'banned' THEN 'banned' ELSE 'active' END,
       opt_in_at, last_active_at, created_at
FROM lb_profiles
WHERE device_hash <> ''
ON CONFLICT(id) DO UPDATE SET
  erasure_hash = CASE WHEN members.erasure_hash = '' THEN excluded.erasure_hash ELSE members.erasure_hash END,
  handle = CASE WHEN excluded.handle <> '' THEN excluded.handle ELSE members.handle END,
  platform = excluded.platform,
  client_version = CASE WHEN excluded.client_version <> 'unknown' THEN excluded.client_version ELSE members.client_version END,
  status = CASE WHEN excluded.status = 'banned' THEN 'banned' ELSE members.status END,
  last_active_at = MAX(members.last_active_at, excluded.last_active_at);

-- ------------------------------------------------------------------
-- events: dedup_key is shared across v1 and v2, so the merge cannot double-count
-- ------------------------------------------------------------------
INSERT OR IGNORE INTO events (id, member_id, campaign_id, game_id, game_name, quest_title, method, duration_minutes, orbs, completed_at, dedup_key)
SELECT id, user_id, '', game_id, game_name, quest_title, 'desktop', duration_minutes, orbs_earned, completed_at, dedup_key
FROM quest_events
WHERE user_id IN (SELECT id FROM members);

INSERT OR IGNORE INTO events (id, member_id, campaign_id, game_id, game_name, quest_title, method, duration_minutes, orbs, completed_at, dedup_key)
SELECT id, profile_id, campaign_id, game_id, game_name, quest_title, method, duration_minutes, orbs, completed_at, dedup_key
FROM lb_events
WHERE profile_id IN (SELECT id FROM members);

-- ------------------------------------------------------------------
-- member_stats: rebuilt authoritatively from the merged events ledger
-- ------------------------------------------------------------------
INSERT INTO member_stats (member_id, total_quests, total_minutes, total_orbs, active_days, last_completed_at, favorite_game, updated_at)
SELECT e.member_id,
       COUNT(*),
       COALESCE(SUM(e.duration_minutes), 0),
       COALESCE(SUM(e.orbs), 0),
       COUNT(DISTINCT SUBSTR(e.completed_at, 1, 10)),
       COALESCE(MAX(e.completed_at), ''),
       COALESCE((SELECT e2.game_name FROM events e2 WHERE e2.member_id = e.member_id GROUP BY e2.game_name ORDER BY COUNT(*) DESC LIMIT 1), 'General Quests'),
       ''
FROM events e
GROUP BY e.member_id
ON CONFLICT(member_id) DO UPDATE SET
  total_quests = excluded.total_quests,
  total_minutes = excluded.total_minutes,
  total_orbs = excluded.total_orbs,
  active_days = excluded.active_days,
  last_completed_at = excluded.last_completed_at,
  favorite_game = excluded.favorite_game;

-- ------------------------------------------------------------------
-- telemetry: carry over risk/enforcement state (member_telemetry is canonical here)
-- ------------------------------------------------------------------
INSERT INTO telemetry (member_id, device_hash, network_hash, hwid_hash, hwid_challenge_pending, risk_score, flagged, last_event_at, last_event_ts, orbs_1h, orbs_window_start, updated_at)
SELECT user_id, device_hash, network_hash, hwid_hash, hwid_challenge_pending, risk_score, flagged, last_event_at, last_event_ts, orbs_1h, orbs_window_start, updated_at
FROM member_telemetry
WHERE user_id IN (SELECT id FROM members)
ON CONFLICT(member_id) DO UPDATE SET
  device_hash = excluded.device_hash,
  network_hash = CASE WHEN excluded.network_hash <> '' THEN excluded.network_hash ELSE telemetry.network_hash END,
  hwid_hash = CASE WHEN excluded.hwid_hash <> '' THEN excluded.hwid_hash ELSE telemetry.hwid_hash END,
  hwid_challenge_pending = MAX(telemetry.hwid_challenge_pending, excluded.hwid_challenge_pending),
  risk_score = MAX(telemetry.risk_score, excluded.risk_score),
  flagged = MAX(telemetry.flagged, excluded.flagged),
  last_event_at = excluded.last_event_at,
  last_event_ts = excluded.last_event_ts,
  orbs_1h = excluded.orbs_1h,
  orbs_window_start = excluded.orbs_window_start,
  updated_at = excluded.updated_at;

-- ------------------------------------------------------------------
-- bans: link active sanctions to members by device/network hash
-- ------------------------------------------------------------------
UPDATE bans SET member_id = COALESCE((SELECT m.id FROM members m WHERE m.device_hash = bans.device_hash), '')
WHERE member_id = '';

-- ------------------------------------------------------------------
-- abuse_flags: link observations to members
-- ------------------------------------------------------------------
UPDATE abuse_flags SET member_id = COALESCE((SELECT m.id FROM members m WHERE m.device_hash = abuse_flags.device_hash), '')
WHERE member_id = '';

-- ------------------------------------------------------------------
-- daily_stats: seeded from lb_daily_stats (same shape), idempotent
-- ------------------------------------------------------------------
INSERT OR IGNORE INTO daily_stats (day, platform, quest_count, minutes, orbs)
SELECT day, platform, quest_count, minutes, orbs FROM lb_daily_stats;

-- ------------------------------------------------------------------
-- Detectable catalog seed: matches the edge ACTIVE_QUESTS snapshot exactly
-- ------------------------------------------------------------------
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
