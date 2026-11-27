-- 0020: Add the ARKHERON early-access Discord quest campaign.
-- Idempotent upsert: an imported feed row is refreshed with the verified quest metadata.
INSERT INTO catalog_campaigns
  (id, name, category, quest_title, quest_duration_minutes, quest_reward, executables_json, icon_url, icon_hash, is_popular, is_live, task_type, starts_at, ends_at, updated_at)
VALUES
  ('1428186199440228452', 'Arkheron', 'Action / Fantasy · Early Access', 'ARKHERON Early Access Quest', 15, '700 Orbs',
   '[{"name": "arkheron.exe", "os": "win32", "is_launcher": false}]',
   'https://cdn.discordapp.com/app-icons/1428186199440228452/59527077456c488199fddc75294895d5.webp?size=128',
   '59527077456c488199fddc75294895d5', 1, 1, 'desktop', '', '2026-11-30T07:59:00Z', '')
ON CONFLICT(id) DO UPDATE SET
  name = excluded.name,
  category = excluded.category,
  quest_title = excluded.quest_title,
  quest_duration_minutes = excluded.quest_duration_minutes,
  quest_reward = excluded.quest_reward,
  executables_json = excluded.executables_json,
  icon_url = excluded.icon_url,
  icon_hash = excluded.icon_hash,
  is_popular = excluded.is_popular,
  is_live = excluded.is_live,
  task_type = excluded.task_type,
  starts_at = excluded.starts_at,
  ends_at = excluded.ends_at,
  updated_at = excluded.updated_at;
