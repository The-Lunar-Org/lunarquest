-- 0008: v1.9.7 release configuration.
-- Updates the Mission Control release surfaces to the shipping version. Idempotent.
INSERT OR REPLACE INTO system_state (key, value) VALUES ('app_version', '1.9.7');
INSERT OR REPLACE INTO system_state (key, value) VALUES ('installer_version', '1.9.7');
INSERT OR REPLACE INTO system_state (key, value) VALUES ('release_channel', 'stable');
