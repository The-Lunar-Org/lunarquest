-- Supabase Database Schema for LunarQuest Telemetry Vault
-- Run in Supabase SQL Editor: https://supabase.com/dashboard/project/wvcffggtvloufvlubjka/sql/new

-- 1. Community Users Table
CREATE TABLE IF NOT EXISTS public.community_users (
  id TEXT PRIMARY KEY,
  username TEXT NOT NULL,
  display_name TEXT NOT NULL,
  discord_id TEXT,
  avatar_badge TEXT DEFAULT 'rocket',
  platform TEXT DEFAULT 'Desktop',
  client_version TEXT DEFAULT '1.2.0',
  total_quests INTEGER DEFAULT 0,
  total_minutes INTEGER DEFAULT 0,
  total_orbs BIGINT DEFAULT 0,
  favorite_game TEXT DEFAULT 'General Quests',
  is_banned BOOLEAN DEFAULT false,
  last_active_at TIMESTAMPTZ DEFAULT NOW(),
  created_at TIMESTAMPTZ DEFAULT NOW()
);

-- 2. Quest Logs Table
CREATE TABLE IF NOT EXISTS public.quest_logs (
  id TEXT PRIMARY KEY DEFAULT gen_random_uuid()::text,
  user_id TEXT REFERENCES public.community_users(id) ON DELETE CASCADE,
  username TEXT NOT NULL,
  game_name TEXT NOT NULL,
  quest_title TEXT NOT NULL,
  game_id TEXT,
  duration_minutes INTEGER DEFAULT 15,
  orbs_earned INTEGER DEFAULT 700,
  platform TEXT DEFAULT 'Desktop',
  completed_at TIMESTAMPTZ DEFAULT NOW()
);

-- 3. Security Incidents Table
CREATE TABLE IF NOT EXISTS public.security_incidents (
  id TEXT PRIMARY KEY DEFAULT gen_random_uuid()::text,
  target_channel TEXT DEFAULT '1572149879281688636',
  attempted_pass TEXT,
  ip_masked TEXT,
  user_agent TEXT,
  created_at TIMESTAMPTZ DEFAULT NOW()
);

-- 4. Banned IPs Table
CREATE TABLE IF NOT EXISTS public.banned_ips (
  ip TEXT PRIMARY KEY,
  reason TEXT DEFAULT 'Network Abuse / Rate Limit',
  banned_at TIMESTAMPTZ DEFAULT NOW()
);

-- Enable Row Level Security (RLS)
ALTER TABLE public.community_users ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.quest_logs ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.security_incidents ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.banned_ips ENABLE ROW LEVEL SECURITY;

-- Public Read Policies
DROP POLICY IF EXISTS "Public read community_users" ON public.community_users;
CREATE POLICY "Public read community_users" ON public.community_users FOR SELECT USING (true);

DROP POLICY IF EXISTS "Public read quest_logs" ON public.quest_logs;
CREATE POLICY "Public read quest_logs" ON public.quest_logs FOR SELECT USING (true);

DROP POLICY IF EXISTS "Public read banned_ips" ON public.banned_ips;
CREATE POLICY "Public read banned_ips" ON public.banned_ips FOR SELECT USING (true);

DROP POLICY IF EXISTS "Anon insert security_incidents" ON public.security_incidents;
CREATE POLICY "Anon insert security_incidents" ON public.security_incidents FOR INSERT WITH CHECK (true);

DROP POLICY IF EXISTS "Anon insert quest_logs" ON public.quest_logs;
CREATE POLICY "Anon insert quest_logs" ON public.quest_logs FOR INSERT WITH CHECK (true);

-- Seed Initial Astronaut Records
INSERT INTO public.community_users (id, username, display_name, discord_id, avatar_badge, platform, total_quests, total_minutes, total_orbs, favorite_game)
VALUES
  ('usr_lunar_01', 'CyberValkyrie#9921', 'Cyber Valkyrie', '1571213717633237003', 'crown', 'Desktop', 48, 720, 33600, 'Delta Force'),
  ('usr_lunar_02', 'ShadowRunner_X', 'Shadow Runner', '1314682894106497096', 'bolt', 'Desktop', 42, 630, 29400, 'Warhammer 40,000: Space Marine 2'),
  ('usr_lunar_03', 'AstroNova#402', 'Astro Nova', '1124351901702570034', 'rocket', 'Desktop', 37, 555, 25900, 'Genshin Impact'),
  ('usr_lunar_04', 'KernelPanic_00', 'Kernel Panic', '1188000000000000000', 'terminal', 'Desktop', 35, 525, 24500, 'THE FINALS'),
  ('usr_lunar_05', 'NeonSpecter#11', 'Neon Specter', '1154000000000000000', 'visor', 'Desktop', 31, 465, 21700, 'Honkai: Star Rail'),
  ('usr_lunar_ext_01', 'ChromeVanguard#771', 'Chrome Vanguard', '1199345678901234567', 'bolt', 'Extension', 29, 435, 20300, 'Genshin Impact'),
  ('usr_lunar_06', 'VoidDrifter#77', 'Void Drifter', '1277000000000000000', 'satellite', 'Desktop', 28, 420, 19600, 'Asphalt Legends Unite'),
  ('usr_lunar_07', 'GlitchWeaver', 'Glitch Weaver', '1259250000000000000', 'visor', 'Desktop', 25, 375, 17500, 'Marvel Rivals'),
  ('usr_lunar_08', 'LunarEcho#808', 'Lunar Echo', '1099682894106497000', 'satellite', 'Desktop', 22, 330, 15400, 'Fortnite'),
  ('usr_lunar_ext_02', 'BrowserPilot#802', 'Browser Pilot', '1211456789012345678', 'satellite', 'Extension', 21, 315, 14700, 'Delta Force'),
  ('usr_lunar_09', 'TuxPilot#55', 'Tux Pilot', '1314682894106497000', 'terminal', 'Desktop', 19, 285, 13300, 'Dead by Daylight'),
  ('usr_lunar_ext_03', 'WebSurge_99', 'Web Surge', '1222567890123456789', 'terminal', 'Extension', 18, 270, 12600, 'Honkai: Star Rail'),
  ('usr_lunar_10', 'QuantumRebel#03', 'Quantum Rebel', '1200000000000000001', 'visor', 'Desktop', 16, 240, 11200, 'Lethal Company'),
  ('usr_lunar_11', 'SolarisZen#44', 'Solaris Zen', '1200000000000000002', 'rocket', 'Desktop', 14, 210, 9800, 'Zenless Zone Zero'),
  ('usr_lunar_12', 'PixelSamurai', 'Pixel Samurai', '1200000000000000003', 'bolt', 'Desktop', 11, 165, 7700, 'Overwatch 2')
ON CONFLICT (id) DO UPDATE SET
  total_quests = EXCLUDED.total_quests,
  total_minutes = EXCLUDED.total_minutes,
  total_orbs = EXCLUDED.total_orbs,
  display_name = EXCLUDED.display_name;
