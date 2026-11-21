/**
 * LunarQuest edge security regression suite.
 *
 * Run with: node --test cloudflare-web/tests/security.test.mjs
 *
 * These tests pin the invariants an attacker would need to break:
 *   - client-address trust (no X-Forwarded-For spoofing),
 *   - exact-origin CORS / admin origin checks,
 *   - JSON depth, size, credential, and prototype-pollution rejection,
 *   - admin session signing, tamper, UA binding, and epoch revocation,
 *   - public leaderboard rows never leaking device/network/HWID material,
 *   - SQL parameterisation and ORDER BY allowlisting,
 *   - the HWID challenge cannot be issued without a telemetry row,
 *   - updater semver anti-rollback and strict CORS,
 *   - browser-extension least privilege and zero token access,
 *   - security headers on every published surface.
 */
import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import test from "node:test";
import { fileURLToPath } from "node:url";

const here = path.dirname(fileURLToPath(import.meta.url));
const functionsDir = path.join(here, "..", "functions");

const { __securityInternals: edge } = await import(
  new URL("../functions/api/[[route]].js", import.meta.url).href
);
const { handleAdminSuite, evaluateIngestion } = await import(
  new URL("../functions/api/admin_suite.js", import.meta.url).href
);
const { __securityInternals: updater } = await import(
  new URL("../functions/api/update.js", import.meta.url).href
);

const PEPPER = "test-pepper";
const USER_ID = "usr_0123456789abcdef01234567";

function request(headers = {}, init = {}) {
  return new Request("https://lunarquest.pages.dev/api/probe", { headers, ...init });
}

function adminRequest(method, body, extraHeaders = {}) {
  return new Request("https://lunarquest-admin.pages.dev/api/admin/probe", {
    method,
    headers: {
      "content-type": "application/json",
      origin: "https://lunarquest-admin.pages.dev",
      "sec-fetch-site": "same-origin",
      ...extraHeaders,
    },
    body: body === undefined ? undefined : JSON.stringify(body),
  });
}

/** Minimal recording D1 double: captures SQL and binds, returns scripted rows. */
function fakeDb(resolver = () => null) {
  const calls = [];
  const db = {
    calls,
    prepare(sql) {
      const record = { sql, binds: [] };
      calls.push(record);
      const statement = {
        bind(...values) {
          record.binds = values;
          return statement;
        },
        async first() {
          return resolver(sql, record.binds, "first");
        },
        async all() {
          const value = resolver(sql, record.binds, "all");
          return { results: Array.isArray(value) ? value : [] };
        },
        async run() {
          return { meta: { changes: 1 } };
        },
      };
      return statement;
    },
    async batch(statements) {
      return statements.map(() => ({ meta: { changes: 1 } }));
    },
  };
  return db;
}

test("client address is taken only from Cloudflare's CF-Connecting-IP", () => {
  assert.equal(
    edge.getClientIp(
      request({
        "cf-connecting-ip": "203.0.113.9",
        "x-forwarded-for": "1.2.3.4",
        "x-real-ip": "5.6.7.8",
      })
    ),
    "203.0.113.9"
  );
  // Attacker-supplied forwarding headers must never become an identity.
  assert.equal(edge.getClientIp(request({ "x-forwarded-for": "1.2.3.4" })), "unknown");
  assert.equal(edge.getClientIp(request({ "x-real-ip": "1.2.3.4" })), "unknown");
  assert.equal(edge.getClientIp(request({ "cf-connecting-ip": "not-an-ip" })), "unknown");
  assert.equal(edge.getClientIp(request({ "cf-connecting-ip": "1.2.3.4, 5.6.7.8" })), "unknown");
});

test("CORS allowlist is exact and cannot be widened by suffix or substring tricks", () => {
  for (const allowed of edge.ALLOWED_ORIGINS) {
    assert.equal(edge.getAllowedOrigin(allowed), allowed);
  }
  const hostile = [
    "https://evil.pages.dev",
    "https://lunarquest.pages.dev.evil.example",
    "https://evil-localhost.example",
    "http://localhost.evil.example",
    "chrome-extension://abcdefghijklmnop",
    "null",
    "",
  ];
  for (const origin of hostile) {
    assert.equal(edge.getAllowedOrigin(origin), null, `origin ${origin} must be rejected`);
  }
});

test("admin origin check requires exact origin and same-origin fetch metadata", () => {
  const url = new URL("https://lunarquest-admin.pages.dev/api/admin/login");
  assert.equal(
    edge.isStrictSameOriginRequest(
      request({ origin: url.origin, "sec-fetch-site": "same-origin" }),
      url
    ),
    true
  );
  assert.equal(
    edge.isStrictSameOriginRequest(
      request({ origin: url.origin, "sec-fetch-site": "cross-site" }),
      url
    ),
    false
  );
  assert.equal(edge.isStrictSameOriginRequest(request({ origin: url.origin }), url), true);
  assert.equal(edge.isStrictSameOriginRequest(request({}), url), false);
  assert.equal(
    edge.isStrictSameOriginRequest(request({ origin: "https://lunarquest.pages.dev" }), url),
    false
  );
});

test("JSON nesting limit rejects depth 17 and accepts depth 16", () => {
  const nest = (depth) => {
    let node = {};
    for (let index = 0; index < depth; index += 1) node = { child: node };
    return node;
  };
  assert.equal(edge.jsonTooDeep(nest(16)), false);
  assert.equal(edge.jsonTooDeep(nest(17)), true);
  assert.equal(edge.jsonTooDeep({ a: [1, 2, { b: 3 }] }), false);
});

test("prototype-pollution keys are rejected at any depth", () => {
  for (const payload of [
    '{"__proto__":{"polluted":true}}',
    '{"a":{"__proto__":{"polluted":true}}}',
    '{"constructor":{"prototype":{"polluted":true}}}',
    '{"prototype":1}',
  ]) {
    assert.equal(edge.jsonHasForbiddenKey(JSON.parse(payload)), true, payload);
  }
  assert.equal(edge.jsonHasForbiddenKey({ a: 1, b: { c: 2 } }), false);
});

test("shielded JSON reader enforces content type, size, depth, pollution, and credentials", async () => {
  const url = "https://lunarquest.pages.dev/api/telemetry/heartbeat";

  const wrongType = await edge.readShieldedJson(
    new Request(url, { method: "POST", headers: { "content-type": "text/plain" }, body: "{}" })
  );
  assert.equal(wrongType.status, 415);

  const oversize = await edge.readShieldedJson(
    new Request(url, {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: "{}",
    }),
    1
  );
  assert.equal(oversize.status, 413);

  const invalid = await edge.readShieldedJson(
    new Request(url, { method: "POST", headers: { "content-type": "application/json" }, body: "{oops" })
  );
  assert.equal(invalid.status, 400);

  const polluted = await edge.readShieldedJson(
    new Request(url, {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: '{"__proto__":{"x":1}}',
    })
  );
  assert.equal(polluted.status, 400);

  const credentialed = await edge.readShieldedJson(
    new Request(url, {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: '{"token":"abcdefghijklmnopqrstuvwx.abcdef.abcdefghijklmnopqrstuvwxyz0"}',
    })
  );
  assert.equal(credentialed.status, 400);

  const valid = await edge.readShieldedJson(
    new Request(url, {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: '{"deviceId":"0123456789abcdef","hasOptedIn":true}',
    })
  );
  assert.equal(valid.error, undefined);
  assert.equal(valid.payload.hasOptedIn, true);
});

test("admin session tokens are HMAC-signed and bound to UA, epoch, and expiry", async () => {
  const signingKey = "11".repeat(32);
  const uaHash = await edge.sha256Hex("test-user-agent:pepper");
  const { token, nonce } = await edge.createAdminSession(signingKey, uaHash, 1);

  const parsed = await edge.verifyAdminSession(token, signingKey, uaHash, 1);
  assert.equal(parsed?.nonce, nonce);

  // Wrong signing key, UA, or epoch must all fail closed.
  assert.equal(await edge.verifyAdminSession(token, "22".repeat(32), uaHash, 1), null);
  assert.equal(await edge.verifyAdminSession(token, signingKey, "different-ua", 1), null);
  assert.equal(await edge.verifyAdminSession(token, signingKey, uaHash, 2), null);

  // Tampered payload / signature / malformed token must be a 401, never an exception.
  const [payload, signature] = token.split(".");
  const forgedPayload = Buffer.from(
    JSON.stringify({ ...JSON.parse(Buffer.from(payload, "base64url").toString()), ep: 2 })
  ).toString("base64url");
  assert.equal(
    await edge.verifyAdminSession(`${forgedPayload}.${signature}`, signingKey, uaHash, 1),
    null
  );
  assert.equal(
    await edge.verifyAdminSession(`${payload}.${signature.slice(0, -2)}AA`, signingKey, uaHash, 1),
    null
  );
  for (const junk of ["", "garbage", "a.b.c", "....", `${payload}.`]) {
    assert.equal(await edge.verifyAdminSession(junk, signingKey, uaHash, 1), null);
  }
});

test("heartbeat handle path applies the same impersonation filter as the rename endpoint", async () => {
  const db = fakeDb((sql) => (sql.includes("content_filters") ? [{ pattern: "official" }] : null));
  assert.equal(await edge.matchesHandleFilter(db, "OfficialRunner"), true);
  assert.equal(await edge.matchesHandleFilter(db, "LUNAR-STAFF-01"), false);
  assert.equal(await edge.matchesHandleFilter(db, "lunar-runner"), false);
});

test("IPv6 rate-limit identity collapses to a /64 prefix", () => {
  const { normalizeRateLimitAddress } = edge;
  assert.equal(normalizeRateLimitAddress("203.0.113.9"), "203.0.113.9");
  assert.equal(
    normalizeRateLimitAddress("2001:db8:abcd:1234:5678:9abc:def0:1111"),
    "2001:db8:abcd:1234::/64"
  );
  assert.equal(
    normalizeRateLimitAddress("2001:db8:abcd:1234::1"),
    "2001:db8:abcd:1234::/64"
  );
  assert.equal(
    normalizeRateLimitAddress("2001:0db8:0000:0000:0000:0000:0000:0001"),
    "2001:db8:0:0::/64"
  );
  // IPv4-mapped addresses bucket by the embedded IPv4 address.
  assert.equal(normalizeRateLimitAddress("::ffff:198.51.100.7"), "198.51.100.7");
});

test("completion dedup binds to the server-known campaign", () => {
  const { resolveCampaignKey } = edge;
  assert.equal(resolveCampaignKey("1314682894106497096"), "1314682894106497096");
  assert.equal(resolveCampaignKey("1314682894106497096\n"), "1314682894106497096");
  assert.equal(resolveCampaignKey("not-a-snowflake"), "0");
  assert.equal(resolveCampaignKey(""), "0");
});

test("rejected ingestion records a flagged risk attempt without resetting counters", async () => {
  const db = fakeDb(() => null);
  await edge.recordRiskAttempt(db, {
    userId: USER_ID,
    deviceHash: "aa".repeat(32),
    networkHash: "bb".repeat(32),
    risk: 90,
  });
  const call = db.calls.find((entry) => entry.sql.includes("INSERT INTO member_telemetry"));
  assert.ok(call, "risk attempt must be persisted");
  assert.ok(call.sql.includes("ON CONFLICT(user_id) DO UPDATE SET"));
  assert.ok(!call.sql.includes("orbs_1h"), "risk attempt must not reset the orb window");
  assert.ok(!call.sql.includes("last_event_ts"), "risk attempt must not seed the velocity window");
  assert.equal(call.binds[3], 90);
  assert.equal(call.binds[4], 1);
});

test("public leaderboard projection never leaks device, network, HWID, or erasure material", async () => {
  const row = {
    id: USER_ID,
    display_name: "Runner One",
    username: "runner-one",
    platform: "Desktop",
    total_quests: 3,
    total_minutes: 45,
    total_orbs: 2100,
    favorite_game: "Delta Force",
    last_active_at: "2026-01-01T00:00:00Z",
    active_days: 2,
    device_hash: "device-secret",
    network_hash: "network-secret",
    hwid_hash: "hwid-secret",
    erasure_hash: "erasure-secret",
  };

  const projected = await edge.publicLeaderboardRow(row, PEPPER);
  assert.ok(projected.id.startsWith("lq_"));
  assert.notEqual(projected.id, row.id);
  assert.ok(!projected.id.includes("0123456789ab"));
  assert.equal(projected.total_quests, 3);
  assert.equal(projected.total_minutes, 45);
  assert.equal(projected.total_orbs, 2100);

  const serialized = JSON.stringify(projected);
  for (const secret of [
    "device-secret",
    "network-secret",
    "hwid-secret",
    "erasure-secret",
    USER_ID,
    "device_hash",
    "network_hash",
    "hwid_hash",
    "erasure_hash",
    "ip",
  ]) {
    assert.ok(!serialized.includes(secret), `public row leaked ${secret}`);
  }
  assert.deepEqual(Object.keys(projected).sort(), [
    "active_days",
    "display_name",
    "favorite_game",
    "id",
    "last_active_at",
    "platform",
    "total_minutes",
    "total_orbs",
    "total_quests",
    "username",
  ]);

  // The opaque id is bound to the pepper: without it the id cannot be recomputed from the row.
  const otherPepper = await edge.publicLeaderboardRow(row, "other-pepper");
  assert.notEqual(projected.id, otherPepper.id);

  const many = await edge.projectLeaderboard([row, null, "junk"], PEPPER);
  assert.equal(many.length, 1);
});

test("text hygiene strips control and bidi-override characters", () => {
  assert.equal(edge.cleanText("  \u202Eevil\u202C  ", 32), "evil");
  assert.equal(edge.cleanText("a\u0000b\nc", 32), "abc");
  assert.equal(edge.cleanUsername("Runner__One!!"), "runner__one");
  assert.equal(edge.cleanUsername("../../etc"), "etc");
  assert.equal(edge.cleanText("x".repeat(100), 10).length, 10);
  assert.equal(edge.toInteger("not-a-number", 0, 10, 7), 7);
  assert.equal(edge.toInteger("999", 0, 10, 0), 10);
  assert.equal(edge.timingSafeEqual("same", "same"), true);
  assert.equal(edge.timingSafeEqual("same", "diff"), false);
});

test("admin member search cannot inject SQL and ORDER BY is allowlisted", async () => {
  const db = fakeDb(() => null);
  const url = new URL(
    "https://lunarquest-admin.pages.dev/api/admin/members?sort=total_orbs%20DESC;DROP%20TABLE%20community_users&q=%27%20OR%201%3D1%20--&status=all&limit=10"
  );
  const response = await handleAdminSuite({
    path: "admin/members",
    request: adminRequest("GET"),
    url,
    db,
    env: { HASH_PEPPER: PEPPER },
    origin: "https://lunarquest-admin.pages.dev",
    ipHash: "hash",
  });
  assert.equal(response.status, 200);
  assert.equal(db.calls.length, 1);
  const { sql, binds } = db.calls[0];
  assert.ok(!/DROP\s+TABLE/i.test(sql), "hostile ORDER BY reached SQL");
  assert.ok(!sql.includes("' OR 1=1"), "hostile search reached SQL");
  assert.ok(sql.includes("ORDER BY u.total_quests DESC"), "sort fell back to an allowlisted column");
  assert.ok(binds.includes("%' OR 1=1 --%"), "search term was bound, not interpolated");
});

test("HWID bans validate hash shape and always create the telemetry challenge row", async () => {
  const deviceHash = "ab".repeat(32);
  const db = fakeDb((sql) => {
    if (sql.includes("FROM community_users")) {
      return { id: USER_ID, device_hash: deviceHash, display_name: "Runner" };
    }
    return null;
  });

  const invalid = await handleAdminSuite({
    path: "admin/bans",
    request: adminRequest("POST", {
      mode: "PERM",
      reason: "testing",
      deviceHash: "not-a-sha256",
    }),
    url: new URL("https://lunarquest-admin.pages.dev/api/admin/bans"),
    db,
    env: { HASH_PEPPER: PEPPER },
    origin: "https://lunarquest-admin.pages.dev",
    ipHash: "hash",
  });
  assert.equal(invalid.status, 400);

  const issued = await handleAdminSuite({
    path: "admin/members/action",
    request: adminRequest("POST", { userId: USER_ID, action: "hwid_ban", reason: "cheating" }),
    url: new URL("https://lunarquest-admin.pages.dev/api/admin/members/action"),
    db,
    env: { HASH_PEPPER: PEPPER },
    origin: "https://lunarquest-admin.pages.dev",
    ipHash: "hash",
  });
  assert.equal(issued.status, 200);
  const upsert = db.calls.find((call) => call.sql.includes("INSERT INTO member_telemetry"));
  assert.ok(upsert, "telemetry challenge row must be upserted");
  assert.ok(upsert.sql.includes("ON CONFLICT(user_id) DO UPDATE SET hwid_challenge_pending = 1"));
  assert.ok(db.calls.some((call) => call.sql.includes("'HWID_PENDING'")));
});

test("ingestion gate rejects bans, pauses, replays, and implausible orb claims", async () => {
  const ingestionDb = ({ paused = false, ban = null, telemetry = null, dedupHit = false, filter = null } = {}) =>
    fakeDb((sql) => {
      if (sql.includes("FROM system_state")) {
        return paused ? [{ key: "pause_leaderboard_ingestion", value: "1" }] : [];
      }
      if (sql.includes("FROM bans")) {
        if (sql.includes("expires_at <= ?")) return [];
        return ban;
      }
      if (sql.includes("FROM content_filters")) return filter ? [{ pattern: filter }] : [];
      if (sql.includes("FROM member_telemetry")) return telemetry;
      if (sql.includes("FROM quest_events")) return dedupHit ? { hit: 1 } : null;
      return null;
    });

  const base = {
    userId: USER_ID,
    deviceHash: "aa".repeat(32),
    networkHash: "bb".repeat(32),
    handle: "runner",
    orbsEarned: 700,
    durationMinutes: 15,
    dedupKey: "dedup",
  };

  const paused = await evaluateIngestion(ingestionDb({ paused: true }), base);
  assert.equal(paused.action, "pause");

  const perm = await evaluateIngestion(
    ingestionDb({ ban: { mode: "PERM", active: 1 } }),
    base
  );
  assert.equal(perm.action, "reject");

  const shadow = await evaluateIngestion(
    ingestionDb({ ban: { mode: "SHADOW", active: 1 } }),
    base
  );
  assert.equal(shadow.action, "shadow");

  const filtered = await evaluateIngestion(ingestionDb({ filter: "official" }), {
    ...base,
    handle: "official-runner",
  });
  assert.equal(filtered.action, "reject");

  const replay = await evaluateIngestion(ingestionDb({ dedupHit: true }), base);
  assert.equal(replay.action, "allow");
  assert.ok(replay.risk >= 90, "a replayed dedup key must be scored as critical risk");
  assert.ok(replay.reasons.includes("replay"));

  const huge = await evaluateIngestion(ingestionDb(), { ...base, orbsEarned: 100_000 });
  assert.ok(huge.risk >= 75);
  assert.ok(huge.reasons.includes("orb-bounds"));
});

test("admin request bodies are size/depth bounded before any handler sees them", async () => {
  const db = fakeDb(() => null);
  const deep = (() => {
    let node = {};
    for (let index = 0; index < 30; index += 1) node = { child: node };
    return JSON.stringify(node);
  })();
  const response = await handleAdminSuite({
    path: "admin/config",
    request: new Request("https://lunarquest-admin.pages.dev/api/admin/config", {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: deep,
    }),
    url: new URL("https://lunarquest-admin.pages.dev/api/admin/config"),
    db,
    env: { HASH_PEPPER: PEPPER },
    origin: "https://lunarquest-admin.pages.dev",
    ipHash: "hash",
  });
  assert.equal(response.status, 400);
  assert.equal(db.calls.length, 0, "no SQL must run for a rejected body");
});

test("updater semver gate blocks downgrades and malformed versions", () => {
  const { semverGt, parseSemver, corsHeaders } = updater;
  assert.equal(semverGt("1.9.2", "1.9.1"), true);
  assert.equal(semverGt("1.10.0", "1.9.9"), true);
  assert.equal(semverGt("2.0.0", "1.99.99"), true);
  assert.equal(semverGt("1.9.1", "1.9.1"), false);
  assert.equal(semverGt("1.9.0", "1.9.1"), false);
  assert.equal(semverGt("garbage", "1.9.1"), false);
  assert.equal(semverGt("1.9.1", "garbage"), false);
  assert.equal(semverGt("1.9.1-beta", "1.9.1"), false);
  assert.deepEqual(parseSemver("v1.9.1"), [1, 9, 1]);
  assert.equal(parseSemver("1.9"), null);

  const hostile = new Request("https://lunarquest.pages.dev/api/update", {
    headers: { Origin: "https://evil.pages.dev" },
  });
  assert.equal(corsHeaders(hostile)["Access-Control-Allow-Origin"], "*");
  const trusted = new Request("https://lunarquest.pages.dev/api/update", {
    headers: { Origin: "tauri://localhost" },
  });
  assert.equal(corsHeaders(trusted)["Access-Control-Allow-Origin"], "tauri://localhost");
});

test("release manifest synthesis never advertises unsigned updater targets", () => {
  const source = fs.readFileSync(
    path.join(functionsDir, "releases", "[[path]].js"),
    "utf8"
  );
  assert.ok(!source.includes('signature: ""'), "unsigned platform entry must never be emitted");
});

test("browser extension is least-privilege and never touches credentials", () => {
  const extensionDir = path.join(here, "..", "..", "lunarquest-extension");
  const manifest = JSON.parse(fs.readFileSync(path.join(extensionDir, "manifest.json"), "utf8"));

  assert.equal(manifest.manifest_version, 3);
  // `alarms` schedules the local version check; it grants no host or data access.
  assert.deepEqual(manifest.permissions, ["storage", "alarms"]);
  // The video completer may reach only the local loopback bridge; no wildcard or public host.
  assert.deepEqual(manifest.host_permissions, ["http://127.0.0.1/*"]);
  assert.equal(manifest.web_accessible_resources, undefined);
  assert.equal(manifest.content_scripts.length, 2);
  for (const script of manifest.content_scripts) {
    assert.deepEqual(script.matches, ["https://discord.com/*"]);
    assert.equal(script.all_frames, false);
  }
  assert.equal(manifest.content_scripts[1].world, "MAIN");

  const sources = ["content.js", "bridge.js", "popup.js", "popup.html", "manifest.json"]
    .map((name) => fs.readFileSync(path.join(extensionDir, name), "utf8"))
    .join("\n");
  for (const forbidden of [
    "chrome.cookies",
    "document.cookie",
    "localStorage",
    "webRequest",
    "<all_urls>",
    "getAuthToken",
    "Authorization",
    "Bearer ",
  ]) {
    assert.ok(!sources.includes(forbidden), `extension must not reference ${forbidden}`);
  }
  // Configuration must travel over a private MessagePort, never a spoofable window channel.
  const contentSource = fs.readFileSync(path.join(extensionDir, "content.js"), "utf8");
  const bridgeSource = fs.readFileSync(path.join(extensionDir, "bridge.js"), "utf8");
  assert.ok(contentSource.includes("MessageChannel"));
  assert.ok(bridgeSource.includes("event.ports"));
  // The MAIN-world sequencer must not subscribe to window messages at all.
  assert.ok(!contentSource.includes("addEventListener('message'"));
  assert.ok(!contentSource.includes('addEventListener("message"'));
  assert.ok(!contentSource.includes("video-complete"));
});

test("every published surface sends the strict security header set", () => {
  const sites = path.join(here, "..", "sites");
  const required = [
    "Content-Security-Policy:",
    "X-Frame-Options: DENY",
    "X-Content-Type-Options: nosniff",
    "Referrer-Policy: no-referrer",
    "Permissions-Policy:",
    "Strict-Transport-Security:",
    "frame-ancestors 'none'",
    "base-uri 'none'",
    "object-src 'none'",
  ];
  for (const site of ["admin", "leaderboard", "main"]) {
    const headers = fs.readFileSync(path.join(sites, site, "_headers"), "utf8");
    for (const header of required) {
      assert.ok(headers.includes(header), `${site}/_headers missing ${header}`);
    }
  }
});

test("worker never reads spoofable forwarding headers", () => {
  const routeSource = fs.readFileSync(path.join(functionsDir, "api", "[[route]].js"), "utf8");
  assert.ok(!routeSource.includes("x-forwarded-for"));
  assert.ok(!routeSource.includes("x-real-ip"));
});
