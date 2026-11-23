-- Dual release channels: stable + public beta.
--
-- Beta is a *channel over one signed binary stream*, not a prerelease SemVer: the beta feed
-- advertises the next patch while stable keeps serving the last promoted build. The Tauri
-- updater and check-version.mjs both require strict `x.y.z`, so `x.y.z-beta.N` only ever
-- appears as an operator label in the pipeline CLI, never in a published manifest.
INSERT OR IGNORE INTO release_config (key, value) VALUES
  ('beta_version', ''),
  ('beta_published_at', ''),
  ('beta_rollout_pct', '0'),
  ('beta_gate_sha', ''),
  ('stable_version', ''),
  ('stable_rollout_pct', '100');

-- Aggregate updater telemetry. Deliberately no device, address, or handle columns: this is a
-- coarse served/held/current ratio for the admin Release panel, never a per-user trace.
CREATE TABLE IF NOT EXISTS update_check_stats (
  day TEXT NOT NULL,
  channel TEXT NOT NULL,
  outcome TEXT NOT NULL,
  count INTEGER NOT NULL DEFAULT 0,
  PRIMARY KEY (day, channel, outcome)
);
