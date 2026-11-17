-- Initial Community Seed Data for LunarQuest Leaderboard

INSERT OR IGNORE INTO users (id, device_id, username, avatar_badge, platform, client_version, total_quests, total_minutes, total_orbs, favorite_game, opt_in_timestamp, last_active_at) VALUES
('usr_lunar_01', 'seed-usr_lunar_01', 'CyberValkyrie#9921', '👑', 'macOS arm64', '1.1.0', 48, 720, 33600, 'Delta Force', '2026-11-10T10:00:00Z', '2026-11-17T11:45:00Z'),
('usr_lunar_02', 'seed-usr_lunar_02', 'ShadowRunner_X', '⚡', 'Windows x64', '1.1.0', 42, 630, 29400, 'Warhammer 40,000: Space Marine 2', '2026-11-11T14:20:00Z', '2026-11-17T11:15:00Z'),
('usr_lunar_03', 'seed-usr_lunar_03', 'AstroNova#402', '🚀', 'macOS arm64', '1.1.0', 37, 555, 25900, 'Genshin Impact', '2026-11-12T08:30:00Z', '2026-11-17T10:30:00Z'),
('usr_lunar_04', 'seed-usr_lunar_04', 'KernelPanic_00', '🐧', 'Linux ELF', '1.1.0', 35, 525, 24500, 'THE FINALS', '2026-11-12T19:00:00Z', '2026-11-17T09:50:00Z'),
('usr_lunar_05', 'seed-usr_lunar_05', 'NeonSpecter#11', '🔮', 'Windows x64', '1.1.0', 31, 465, 21700, 'Honkai: Star Rail', '2026-11-13T12:00:00Z', '2026-11-17T08:15:00Z'),
('usr_lunar_06', 'seed-usr_lunar_06', 'VoidDrifter#77', '🌌', 'macOS arm64', '1.1.0', 28, 420, 19600, 'Asphalt Legends Unite', '2026-11-13T16:45:00Z', '2026-11-16T22:30:00Z'),
('usr_lunar_07', 'seed-usr_lunar_07', 'GlitchWeaver', '👾', 'Windows x64', '1.1.0', 25, 375, 17500, 'Marvel Rivals', '2026-11-14T05:10:00Z', '2026-11-16T20:10:00Z'),
('usr_lunar_08', 'seed-usr_lunar_08', 'LunarEcho#808', '🌙', 'macOS arm64', '1.1.0', 22, 330, 15400, 'Fortnite', '2026-11-14T11:00:00Z', '2026-11-16T18:00:00Z'),
('usr_lunar_09', 'seed-usr_lunar_09', 'TuxPilot#55', '🐧', 'Linux ELF', '1.1.0', 19, 285, 13300, 'Dead by Daylight', '2026-11-15T09:20:00Z', '2026-11-16T15:20:00Z'),
('usr_lunar_10', 'seed-usr_lunar_10', 'QuantumRebel#03', '💠', 'Windows x64', '1.1.0', 16, 240, 11200, 'Lethal Company', '2026-11-15T18:40:00Z', '2026-11-16T12:10:00Z'),
('usr_lunar_11', 'seed-usr_lunar_11', 'SolarisZen#44', '☀️', 'macOS arm64', '1.1.0', 14, 210, 9800, 'Zenless Zone Zero', '2026-11-16T08:10:00Z', '2026-11-16T10:45:00Z'),
('usr_lunar_12', 'seed-usr_lunar_12', 'PixelSamurai', '🗡️', 'Windows x64', '1.1.0', 11, 165, 7700, 'Overwatch 2', '2026-11-16T14:30:00Z', '2026-11-16T09:00:00Z');

INSERT OR IGNORE INTO quest_logs (id, user_id, game_id, game_name, quest_title, duration_minutes, orbs_earned, completed_at, deduplication_key) VALUES
('log_001', 'usr_lunar_01', '1314682894106497096', 'Delta Force', 'NEW SEASON AURORA QUEST', 15, 700, '2026-11-17T11:45:00Z', 'seed-usr_lunar_01:1314682894106497096:2026-11-17-01'),
('log_002', 'usr_lunar_01', '1124351901702570034', 'Asphalt Legends Unite', 'ASPHALT LEGENDS QUEST', 15, 700, '2026-11-17T10:15:00Z', 'seed-usr_lunar_01:1124351901702570034:2026-11-17-02'),
('log_003', 'usr_lunar_01', '1259250000000000000', 'Warhammer 40,000: Space Marine 2', 'SPACE MARINE 2 BADGE CAMPAIGN', 15, 700, '2026-11-17T08:45:00Z', 'seed-usr_lunar_01:1259250000000000000:2026-11-17-03'),
('log_004', 'usr_lunar_02', '1259250000000000000', 'Warhammer 40,000: Space Marine 2', 'SPACE MARINE 2 BADGE CAMPAIGN', 15, 700, '2026-11-17T11:15:00Z', 'seed-usr_lunar_02:1259250000000000000:2026-11-17-04'),
('log_005', 'usr_lunar_02', '1314682894106497096', 'Delta Force', 'NEW SEASON AURORA QUEST', 15, 700, '2026-11-17T09:30:00Z', 'seed-usr_lunar_02:1314682894106497096:2026-11-17-05'),
('log_006', 'usr_lunar_03', '1099682894106497000', 'Genshin Impact', 'VER 5.2 NATLAN EXPLORATION QUEST', 15, 700, '2026-11-17T10:30:00Z', 'seed-usr_lunar_03:1099682894106497000:2026-11-17-06'),
('log_007', 'usr_lunar_04', '1188000000000000000', 'THE FINALS', 'SEASON 4 ARENA SHOWDOWN', 15, 700, '2026-11-17T09:50:00Z', 'seed-usr_lunar_04:1188000000000000000:2026-11-17-07'),
('log_008', 'usr_lunar_05', '1154000000000000000', 'Honkai: Star Rail', 'AMPHOREUS ASTRAL JOURNEY', 15, 700, '2026-11-17T08:15:00Z', 'seed-usr_lunar_05:1154000000000000000:2026-11-17-08'),
('log_009', 'usr_lunar_06', '1124351901702570034', 'Asphalt Legends Unite', 'ASPHALT LEGENDS QUEST', 15, 700, '2026-11-16T22:30:00Z', 'seed-usr_lunar_06:1124351901702570034:2026-11-16-09'),
('log_010', 'usr_lunar_07', '1277000000000000000', 'Marvel Rivals', 'CLOSED BETA REWARD CAMPAIGN', 15, 700, '2026-11-16T20:10:00Z', 'seed-usr_lunar_07:1277000000000000000:2026-11-16-10');
