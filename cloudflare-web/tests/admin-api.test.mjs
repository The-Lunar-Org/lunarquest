import test from "node:test";
import assert from "node:assert/strict";
import { getSystemFlags } from "../functions/lib/state.js";
import { readReleaseConfig } from "../functions/lib/core.js";

// Mock D1 Database
function createMockD1() {
  const state = new Map([
    ["app_version", "1.8.6"],
    ["installer_version", "1.8.6"],
    ["release_channel", "stable"],
    ["pause_leaderboard_ingestion", "0"],
    ["pause_support_submissions", "0"],
    ["strict_auto_shadowban", "0"],
    ["emergency_ipc_override", "0"],
    ["leaderboard_status", "live"],
  ]);

  return {
    prepare(query) {
      return {
        bind(...args) {
          return this;
        },
        async first() {
          if (query.includes("FROM system_state WHERE key = ?")) {
            return null;
          }
          if (query.includes("FROM system_state")) {
            return { c: state.size };
          }
          if (query.includes("COUNT(*)")) {
            return { c: 5 };
          }
          return null;
        },
        async all() {
          if (query.includes("FROM system_state")) {
            return {
              results: Array.from(state.entries()).map(([key, value]) => ({ key, value })),
            };
          }
          if (query.includes("FROM release_config")) {
            return {
              results: [
                { key: "min_supported_version", value: "1.8.0" },
                { key: "require_signatures", value: "1" },
              ],
            };
          }
          return { results: [] };
        },
        async run() {
          return { success: true };
        },
      };
    },
  };
}

test("system flags contain zero ad or sponsorship controls and include emergency IPC override", async () => {
  const db = createMockD1();
  const flags = await getSystemFlags(db);

  assert.equal(flags.appVersion, "1.8.6");
  assert.equal(flags.installerVersion, "1.8.6");
  assert.equal(flags.emergencyIpcOverride, false);
  assert.equal(flags.adsEnabled, undefined, "adsEnabled must be completely excluded");
  assert.equal(flags.adActivationUserThreshold, undefined, "adActivationUserThreshold must be completely excluded");
});

test("release configuration defaults to 1.8.0 minimum version gate and allows signature enforcement", async () => {
  const db = createMockD1();
  const release = await readReleaseConfig(db);

  assert.equal(release.minSupportedVersion, "1.8.0");
  assert.equal(release.requireSignatures, true);
});

test("catalog campaign status computes LIVE, ENDING_SOON, EXPIRED, and DISABLED accurately from UTC", () => {
  function computeStatus(c, nowMs) {
    if (Number(c.is_live) !== 1) return "DISABLED";
    if (c.ends_at) {
      const end = new Date(c.ends_at).getTime();
      if (!Number.isNaN(end)) {
        if (end < nowMs) return "EXPIRED";
        if (end - nowMs <= 72 * 3600 * 1000) return "ENDING_SOON";
      }
    }
    return "LIVE";
  }

  const referenceNow = new Date("2026-11-21T12:00:00Z").getTime();

  // Expired in past (e.g. 2026-11-19)
  assert.equal(computeStatus({ is_live: 1, ends_at: "2026-11-19T23:59:59Z" }, referenceNow), "EXPIRED");

  // Ending soon (e.g. within 48h, 2026-11-23)
  assert.equal(computeStatus({ is_live: 1, ends_at: "2026-11-23T10:00:00Z" }, referenceNow), "ENDING_SOON");

  // Live and plenty of time left (e.g. 2026-12-31)
  assert.equal(computeStatus({ is_live: 1, ends_at: "2026-12-31T23:59:59Z" }, referenceNow), "LIVE");

  // Disabled regardless of date
  assert.equal(computeStatus({ is_live: 0, ends_at: "2026-12-31T23:59:59Z" }, referenceNow), "DISABLED");
});
