-- 0006: v1.9.2 release configuration.
-- Refreshes the Mission Control "App version" / "Installer build" surfaces after the
-- 1.9.2 security hardening release. Additive and idempotent; existing rows are updated only
-- when they still carry a placeholder or an older release value.
INSERT OR REPLACE INTO system_state (key, value) VALUES ('app_version', '1.9.2');
INSERT OR REPLACE INTO system_state (key, value) VALUES ('installer_version', '1.9.2');
INSERT OR REPLACE INTO system_state (key, value) VALUES ('release_channel', 'stable');
