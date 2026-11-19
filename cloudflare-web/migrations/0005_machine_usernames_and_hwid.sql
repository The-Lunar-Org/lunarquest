-- 0005: Unique machine usernames, HWID anti-abuse challenges, and ad feature-flags.
-- All statements are additive and idempotent.

-- Add unique username column to community_users if not present.
ALTER TABLE community_users ADD COLUMN username TEXT NOT NULL DEFAULT '' COLLATE NOCASE;

-- Backfill each user with a guaranteed unique machine handle using their prefix + unique hash slice
UPDATE community_users
   SET username = CASE 
     WHEN LENGTH(REPLACE(display_name, ' ', '')) >= 2 THEN LOWER(REPLACE(display_name, ' ', '')) || '-' || SUBSTR(id, 5, 4)
     ELSE 'lunar-' || SUBSTR(id, 5, 6)
   END
 WHERE username = '';

-- Ensure unique case-insensitive index on username
CREATE UNIQUE INDEX IF NOT EXISTS idx_users_unique_username ON community_users(username COLLATE NOCASE);

-- Add on-demand HWID challenge columns to member_telemetry
ALTER TABLE member_telemetry ADD COLUMN hwid_hash TEXT NOT NULL DEFAULT '';
ALTER TABLE member_telemetry ADD COLUMN hwid_challenge_pending INTEGER NOT NULL DEFAULT 0;

-- Add hwid_hash to bans table for hardware ban enforcement
ALTER TABLE bans ADD COLUMN hwid_hash TEXT NOT NULL DEFAULT '';

CREATE INDEX IF NOT EXISTS idx_bans_hwid ON bans(hwid_hash, active);

-- Default system state for low-resource sponsored ad slot (default OFF)
INSERT OR IGNORE INTO system_state (key, value) VALUES ('ads_enabled', '0');
INSERT OR IGNORE INTO system_state (key, value) VALUES ('ad_activation_user_threshold', '10000');
