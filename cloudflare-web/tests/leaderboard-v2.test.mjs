import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..", "..");
const read = (relative) => fs.readFileSync(path.join(root, relative), "utf8");

test("canonical schema keeps the legacy v2 tables indexed and event-first", () => {
  const schema = read("cloudflare-web/schema.sql");
  const migration = read("cloudflare-web/migrations/0009_leaderboard_v2.sql");
  for (const table of [
    "lb_profiles",
    "lb_events",
    "lb_profile_stats",
    "lb_daily_stats",
    "lb_rate_limits",
    "lb_bans",
    "lb_abuse_flags",
    "lb_audit_log",
  ]) {
    assert.ok(migration.includes(`CREATE TABLE IF NOT EXISTS ${table}`), `migration missing ${table}`);
  }
  assert.ok(migration.includes("INSERT OR IGNORE INTO lb_profiles"));
  assert.ok(migration.includes("INSERT OR IGNORE INTO lb_events"));
  assert.ok(!/DROP TABLE/i.test(migration), "migration must not drop legacy data");
});

test("canonical core migration is additive, indexed, and merges legacy data", () => {
  const core = read("cloudflare-web/migrations/0010_rebuild_core.sql");
  const data = read("cloudflare-web/migrations/0011_migrate_legacy.sql");
  for (const table of ["members", "events", "member_stats", "telemetry", "support_notes", "catalog_campaigns", "daily_stats"]) {
    assert.ok(core.includes(`CREATE TABLE IF NOT EXISTS ${table}`), `core migration missing ${table}`);
  }
  assert.ok(!/DROP TABLE/i.test(core), "core migration must not drop legacy data");
  assert.ok(data.includes("INSERT OR IGNORE INTO events"), "event merge must be dedup-key guarded");
  assert.ok(data.includes("ON CONFLICT(member_id) DO UPDATE"), "stats migration must be an idempotent upsert");
  assert.ok(data.includes("INSERT OR IGNORE INTO catalog_campaigns"), "catalog seed must be idempotent");
});

test("v2 API keeps identity, dedup, and abuse controls", () => {
  const source = read("cloudflare-web/functions/lib/v2-api.js");
  const core = read("cloudflare-web/functions/lib/core.js");
  assert.ok(source.includes("evaluateIngestion"));
  assert.ok(source.includes("findActiveBan"));
  assert.ok(source.includes("commitTelemetry"));
  assert.ok(source.includes("matchContentFilter"));
  assert.ok(source.includes("dedupKey"));
  assert.ok(source.includes("v2_dev_events_24h"));
  assert.ok(source.includes("v2_net_events_24h"));
  assert.ok(source.includes("checkWeightedLimit") || core.includes("checkWeightedLimit"));
  // The only trusted client address is Cloudflare's CF-Connecting-IP; the network ban hash
  // is a non-rotating salted digest. Both live in the shared core module.
  assert.ok(core.includes("cf-connecting-ip"));
  assert.ok(core.includes("sha256Hex(`net:${getClientIp(request)}:${env.HASH_PEPPER}`)"));
  assert.ok(!/x-forwarded-for|x-real-ip/i.test(source));
});

test("v2 API never accepts credentials or plaintext device identifiers", () => {
  const source = read("cloudflare-web/functions/lib/v2-api.js");
  assert.ok(!/discord[_-]?token|access[_-]?token|refresh[_-]?token|authorization|bearer|cookie/i.test(source));
  assert.ok(source.includes("sha256Hex(`${deviceId}:${env.HASH_PEPPER}`)"));
});

test("v2 erasure removes the canonical member record", () => {
  const v2 = read("cloudflare-web/functions/lib/v2-api.js");
  assert.ok(v2.includes("recoverIdentity"));
  assert.ok(v2.includes("identity.recover"));
  const ingestion = read("cloudflare-web/functions/lib/ingestion.js");
  assert.ok(ingestion.includes("DELETE FROM events WHERE member_id = ?"));
  assert.ok(ingestion.includes("DELETE FROM member_stats WHERE member_id = ?"));
  assert.ok(ingestion.includes("DELETE FROM members WHERE id = ?"));
});

test("desktop, public, telemetry, and admin surfaces target the canonical ledger", () => {
  const client = read("src/lib/leaderboardApi.ts");
  const telemetry = read("src/lib/telemetry.ts");
  const publicApp = read("cloudflare-web/sites/leaderboard/app.js");
  const admin = read("cloudflare-web/functions/lib/admin-api.js");
  const v2 = read("cloudflare-web/functions/lib/v2-api.js");
  assert.ok(client.includes("/api/v2/leaderboard"));
  assert.ok(client.includes("/api/v2/stats"));
  assert.ok(client.includes("/api/v2/events"));
  assert.ok(client.includes("/api/v2/identity"));
  assert.ok(client.includes("/api/v2/erase"));
  assert.ok(client.includes("/api/v2/identity/recover"));
  assert.ok(publicApp.includes("/api/v2/leaderboard"));
  assert.ok(publicApp.includes("/api/v2/stats"));
  assert.ok(telemetry.includes("/api/v2/consent"));
  assert.ok(telemetry.includes("/api/v2/quest-events"));
  assert.ok(telemetry.includes("/api/v2/identity"));
  assert.ok(telemetry.includes("/api/v2/erase"));
  assert.ok(admin.includes("recomputeMemberStats"));
  assert.ok(admin.includes("DELETE FROM events"));
  assert.ok(admin.includes("UPDATE members SET status"));
});
