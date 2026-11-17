-- ========================================================================
-- LunarQuest Supabase Database & Storage Schema
-- Run this in your Supabase SQL Editor (https://supabase.com/dashboard)
-- ========================================================================

-- 1. Users Table (Community Leaderboard Profiles)
CREATE TABLE IF NOT EXISTS public.users (
    id TEXT PRIMARY KEY,
    username TEXT NOT NULL,
    avatar_badge TEXT DEFAULT '🌙',
    platform TEXT NOT NULL,
    client_version TEXT DEFAULT '1.1.0',
    total_quests INTEGER DEFAULT 0,
    total_minutes INTEGER DEFAULT 0,
    total_orbs INTEGER DEFAULT 0,
    favorite_game TEXT DEFAULT 'Delta Force',
    opt_in_timestamp TIMESTAMPTZ DEFAULT NOW(),
    last_active_at TIMESTAMPTZ DEFAULT NOW()
);

-- Enable Row Level Security (RLS)
ALTER TABLE public.users ENABLE ROW LEVEL SECURITY;

-- Allow public read access to leaderboard
CREATE POLICY "Allow public read users" ON public.users 
    FOR SELECT USING (true);

-- Allow edge worker to insert/update with anon key
CREATE POLICY "Allow edge worker upsert users" ON public.users 
    FOR ALL USING (true) WITH CHECK (true);

-- 2. Quest Logs Table (Individual Quest Milestones)
CREATE TABLE IF NOT EXISTS public.quest_logs (
    id TEXT PRIMARY KEY,
    user_id TEXT REFERENCES public.users(id) ON DELETE CASCADE,
    game_id TEXT NOT NULL,
    game_name TEXT NOT NULL,
    quest_title TEXT NOT NULL,
    duration_minutes INTEGER DEFAULT 15,
    orbs_earned INTEGER DEFAULT 700,
    completed_at TIMESTAMPTZ DEFAULT NOW()
);

ALTER TABLE public.quest_logs ENABLE ROW LEVEL SECURITY;

CREATE POLICY "Allow public read quest logs" ON public.quest_logs 
    FOR SELECT USING (true);

CREATE POLICY "Allow edge worker insert quest logs" ON public.quest_logs 
    FOR INSERT WITH CHECK (true);

-- 3. Security Audit Logs Table (Tracks failed passwords & alerts to Discord 1572149879281688636)
CREATE TABLE IF NOT EXISTS public.security_audit_logs (
    id TEXT PRIMARY KEY,
    event_type TEXT NOT NULL DEFAULT 'FAILED_LOGIN_ATTEMPT',
    target_channel TEXT NOT NULL DEFAULT '1572149879281688636',
    attempted_pass TEXT,
    ip_masked TEXT,
    user_agent TEXT,
    dispatched_to_discord BOOLEAN DEFAULT false,
    created_at TIMESTAMPTZ DEFAULT NOW()
);

ALTER TABLE public.security_audit_logs ENABLE ROW LEVEL SECURITY;

CREATE POLICY "Allow edge worker insert security logs" ON public.security_audit_logs 
    FOR INSERT WITH CHECK (true);

-- 4. Supabase Storage Bucket for Quest Assets & Avatars
INSERT INTO storage.buckets (id, name, public) 
VALUES ('lunarquest-assets', 'lunarquest-assets', true)
ON CONFLICT (id) DO NOTHING;

CREATE POLICY "Public Access for LunarQuest Assets" 
ON storage.objects FOR SELECT USING (bucket_id = 'lunarquest-assets');

-- 5. Indexes for Edge Query Performance
CREATE INDEX IF NOT EXISTS idx_supabase_users_quests ON public.users(total_quests DESC);
CREATE INDEX IF NOT EXISTS idx_supabase_users_orbs ON public.users(total_orbs DESC);
CREATE INDEX IF NOT EXISTS idx_supabase_quest_logs_user ON public.quest_logs(user_id);
CREATE INDEX IF NOT EXISTS idx_supabase_security_created ON public.security_audit_logs(created_at DESC);
