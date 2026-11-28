-- Query-plan coverage for the remaining hot paths.
--
-- These are additive, idempotent, and safe to re-run on a live database. Each index exists to
-- remove a full table scan from a query that is reachable by an unauthenticated caller or by the
-- admin console on every dashboard load:
--
--   * members(client_version)            -> version cohort counts and beta-device lookups
--   * support_requests(release_channel,
--     status)                            -> beta triage counter
--   * catalog_campaigns(is_live, name)   -> the public catalog read (filter + sort in one index)
--
-- `EXPLAIN QUERY PLAN` for each target query is asserted by scripts/test-security.mjs so a future
-- query rewrite cannot silently regress to `SCAN TABLE`.

CREATE INDEX IF NOT EXISTS idx_members_client_version ON members(client_version);

CREATE INDEX IF NOT EXISTS idx_support_release_status ON support_requests(release_channel, status);

CREATE INDEX IF NOT EXISTS idx_catalog_live_name ON catalog_campaigns(is_live, name);
