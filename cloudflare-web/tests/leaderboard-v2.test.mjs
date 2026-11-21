import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..", "..");
const read = (relative) => fs.readFileSync(path.join(root, relative), "utf8");

test("leaderboard v2 schema is additive, indexed, and event-first", () => {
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
    assert.ok(schema.includes(`CREATE TABLE IF NOT EXISTS ${table}`), `schema missing ${table}`);
    assert.ok(migration.includes(`CREATE TABLE IF NOT EXISTS ${table}`), `migration missing ${table}`);
  }
  assert.ok(migration.includes("INSERT OR IGNORE INTO lb_profiles"));
  assert.ok(migration.includes("INSERT OR IGNORE INTO lb_events"));
  assert.ok(migration.includes("INSERT OR REPLACE INTO lb_profile_stats"));
  assert.ok(!/DROP TABLE/i.test(migration), "migration must not drop legacy data");
});

test("leaderboard v2 API keeps identity, dedup, and abuse controls", () => {
  const source = read("cloudflare-web/functions/api/leaderboard_v2.js");
  assert.ok(source.includes("evaluateIngestion"));
  assert.ok(source.includes("findActiveBan"));
  assert.ok(source.includes("commitTelemetry"));
  assert.ok(source.includes("matchContentFilter"));
  assert.ok(source.includes("dedupKey"));
  assert.ok(source.includes("v2_dev_events_24h"));
  assert.ok(source.includes("v2_net_events_24h"));
  assert.ok(source.includes("lb_rate_limits"));
  assert.ok(source.includes("cf-connecting-ip"));
  assert.ok(!/x-forwarded-for|x-real-ip/i.test(source));
});

test("leaderboard v2 never accepts credentials or plaintext device identifiers", () => {
  const source = read("cloudflare-web/functions/api/leaderboard_v2.js");
  assert.ok(!/discord[_-]?token|access[_-]?token|refresh[_-]?token|authorization|bearer|cookie/i.test(source));
  assert.ok(source.includes("sha256Hex(`${deviceId}:${env.HASH_PEPPER}`)"));
  assert.ok(source.includes("sha256Hex(`net:${getClientIp(request)}:${env.HASH_PEPPER}`)"));
});

test("leaderboard v2 erasure removes canonical and mirrored records", () => {
  const source = read("cloudflare-web/functions/api/leaderboard_v2.js");
  assert.ok(source.includes("DELETE FROM lb_events WHERE profile_id = ?"));
  assert.ok(source.includes("DELETE FROM lb_profile_stats WHERE profile_id = ?"));
  assert.ok(source.includes("DELETE FROM lb_profiles WHERE public_id = ?"));
  assert.ok(source.includes("DELETE FROM quest_events WHERE user_id = ?"));
  assert.ok(source.includes("DELETE FROM community_users WHERE id = ?"));
});

test("desktop, public, telemetry, and admin surfaces target v2", () => {
  const client = read("src/lib/leaderboardApi.ts");
  const telemetry = read("src/lib/telemetry.ts");
  const publicApp = read("cloudflare-web/sites/leaderboard/app.js");
  const admin = read("cloudflare-web/functions/api/admin_suite.js");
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
  assert.ok(admin.includes("recomputeV2ProfileStats"));
  assert.ok(admin.includes("DELETE FROM lb_events"));
  assert.ok(admin.includes("UPDATE lb_profiles SET status"));
  const v2 = read("cloudflare-web/functions/api/leaderboard_v2.js");
  assert.ok(v2.includes("recoverIdentity"));
  assert.ok(v2.includes("identity.recover"));
});
