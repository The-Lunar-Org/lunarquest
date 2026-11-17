-- LunarQuest Community Leaderboard & Quest Stats
-- Cloudflare D1 Database Schema
-- Designed for GDPR/CCPA Compliance: Data Minimization, Device Ownership & Idempotency

CREATE TABLE IF NOT EXISTS users (
    id TEXT PRIMARY KEY,                       -- Internal UUID
    device_id TEXT UNIQUE NOT NULL,            -- Client ownership anchor (UUID v4)
    username TEXT NOT NULL,                    -- User-chosen public handle (e.g. AstroRunner#4021)
    avatar_badge TEXT DEFAULT '🌙',             -- Lunar badge/avatar icon
    platform TEXT NOT NULL,                    -- Host OS: 'macOS arm64', 'Windows x64', 'Linux'
    client_version TEXT DEFAULT '1.1.0',       -- LunarQuest Client Version
    total_quests INTEGER DEFAULT 0,            -- Cumulative completed quests
    total_minutes INTEGER DEFAULT 0,           -- Total emulated time in minutes
    total_orbs INTEGER DEFAULT 0,              -- Estimated total Discord Orbs earned
    favorite_game TEXT DEFAULT 'Delta Force',   -- Most frequent quest title
    opt_in_timestamp TEXT NOT NULL,            -- ISO 8601 record of user explicit legal opt-in
    last_active_at TEXT NOT NULL               -- ISO 8601 timestamp of last quest completion
);

CREATE TABLE IF NOT EXISTS quest_logs (
    id TEXT PRIMARY KEY,                       -- Unique Quest Log ID
    user_id TEXT NOT NULL,                     -- Foreign Key to users.id
    game_id TEXT NOT NULL,                     -- Discord Application ID
    game_name TEXT NOT NULL,                   -- e.g. 'Delta Force', 'Warhammer 40,000'
    quest_title TEXT NOT NULL,                 -- e.g. 'NEW SEASON AURORA QUEST'
    duration_minutes INTEGER DEFAULT 15,       -- Standard quest threshold (typically 15 min)
    orbs_earned INTEGER DEFAULT 700,           -- Standard quest reward
    completed_at TEXT NOT NULL,                -- ISO 8601 completion timestamp
    deduplication_key TEXT UNIQUE,             -- SHA256/hash of (device_id:game_id:date) for idempotency
    FOREIGN KEY(user_id) REFERENCES users(id) ON DELETE CASCADE
);

-- Indexing for high-performance edge leaderboard querying & security lookups
CREATE INDEX IF NOT EXISTS idx_users_device ON users(device_id);
CREATE INDEX IF NOT EXISTS idx_users_quests ON users(total_quests DESC);
CREATE INDEX IF NOT EXISTS idx_users_orbs ON users(total_orbs DESC);
CREATE INDEX IF NOT EXISTS idx_users_platform ON users(platform);
CREATE INDEX IF NOT EXISTS idx_quest_logs_user ON quest_logs(user_id);
CREATE INDEX IF NOT EXISTS idx_quest_logs_completed ON quest_logs(completed_at DESC);
CREATE INDEX IF NOT EXISTS idx_quest_logs_dedup ON quest_logs(deduplication_key);
