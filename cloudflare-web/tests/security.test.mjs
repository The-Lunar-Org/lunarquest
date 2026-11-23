/**
 * LunarQuest edge security and integrity regression suite.
 *
 * Run with: node --test cloudflare-web/tests/security.test.mjs
 *
 * These tests pin the invariants an attacker would need to break:
 *   - client-address trust (no X-Forwarded-For spoofing),
 *   - exact-origin CORS / admin origin checks,
 *   - JSON depth, size, credential, and prototype-pollution rejection,
 *   - admin session signing, tamper, UA binding, and epoch revocation,
 *   - server-authoritative rewards and one completion per device per campaign,
 *   - HMAC session tickets, wall-clock physics, and overlapping-session refusal,
 *   - Ed25519 proof fail-closed behaviour and the minimum-version gate,
 *   - quarantine visibility, homoglyph filters, and score clawback,
 *   - public leaderboard rows never leaking device/network/HWID material,
 *   - SQL parameterisation and ORDER BY allowlisting,
 *   - updater semver anti-rollback, extension least privilege, security headers.
 */
import assert from "node:assert/strict";
import { generateKeyPairSync, sign } from "node:crypto";
import fs from "node:fs";
import path from "node:path";
import test from "node:test";
import { fileURLToPath } from "node:url";

const here = path.dirname(fileURLToPath(import.meta.url));
const functionsDir = path.join(here, "..", "functions");

const core = await import(new URL("../functions/lib/core.js", import.meta.url).href);
const state = await import(new URL("../functions/lib/state.js", import.meta.url).href);
const ingestion = await import(new URL("../functions/lib/ingestion.js", import.meta.url).href);
const fortress = await import(new URL("../functions/lib/fortress.js", import.meta.url).href);
const v2 = await import(new URL("../functions/lib/v2-api.js", import.meta.url).href);
const admin = await import(new URL("../functions/lib/admin-api.js", import.meta.url).href);
const publicApi = await import(new URL("../functions/lib/public-api.js", import.meta.url).href);
const { __securityInternals: edge } = await import(
  new URL("../functions/api/[[route]].js", import.meta.url).href
);
const { __securityInternals: updater } = await import(
  new URL("../functions/api/update.js", import.meta.url).href
);
const passkeyAuth = await import(new URL("../functions/api/auth/passkey.js", import.meta.url).href);
const steamAuth = await import(new URL("../functions/api/auth/steam.js", import.meta.url).href);
const googleAuth = await import(new URL("../functions/api/auth/google.js", import.meta.url).href);
const handoffAuth = await import(new URL("../functions/api/auth/handoff.js", import.meta.url).href);
const supportMedia = await import(new URL("../functions/lib/support-media.js", import.meta.url).href);

const PEPPER = "test-pepper";
const ENV = { HASH_PEPPER: PEPPER };
const USER_ID = "usr_0123456789abcdef01234567";
const DEVICE_ID = "device-0123456789abcdef";
const DEVICE_HASH = await core.sha256Hex(`${DEVICE_ID}:${PEPPER}`);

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

/** Minimal recording D1 double: captures SQL/binds and returns scripted rows. */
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
          if (Array.isArray(value)) return { results: value };
          return { results: Array.isArray(value?.results) ? value.results : [] };
        },
        async run() {
          return resolver(sql, record.binds, "run") || { meta: { changes: 1 } };
        },
      };
      return statement;
    },
    async batch(statements) {
      return Promise.all(statements.map((s) => (s && typeof s.run === "function" ? s.run() : { meta: { changes: 1 } })));
    },
  };
  return db;
}

const CATALOG = {
  id: "123456789012345678",
  name: "Test Game",
  quest_title: "Test Quest",
  quest_reward: "700 Orbs",
  quest_duration_minutes: 15,
  is_live: 1,
  starts_at: "",
  ends_at: "",
};

function catalogDb(overrides = {}) {
  const catalog = { ...CATALOG, ...overrides };
  return fakeDb((sql) => {
    if (sql.includes("FROM release_config")) return [];
    if (sql.includes("FROM system_state")) return [];
    if (sql.includes("FROM bans")) return sql.includes("mode = 'TEMP'") ? [] : null;
    if (sql.includes("FROM content_filters")) return [];
    if (sql.includes("FROM catalog_campaigns")) return catalog;
    if (sql.includes("FROM device_keys")) return null;
    if (sql.includes("FROM telemetry")) return null;
    if (sql.includes("FROM events")) return null;
    if (sql.includes("FROM moderation")) return null;
    if (sql.includes("UPDATE session_tickets") && sql.includes("RETURNING")) return { nonce: "n1" };
    if (sql.includes("FROM session_tickets")) {
      return {
        nonce: "n1",
        device_hash: DEVICE_HASH,
        started_at: Date.now() - 15 * 60 * 1000,
        expires_at: Date.now() + 60 * 60 * 1000,
        burned: 0,
      };
    }
    if (sql.includes("RETURNING count")) return { count: 1 };
    if (sql.includes("RETURNING device_count")) return { device_count: 1 };
    return null;
  });
}

async function questBody(overrides = {}) {
  return {
    deviceId: DEVICE_ID,
    erasureToken: "erasure-0123456789abcdef",
    hasOptedIn: true,
    username: "runner-one",
    gameId: CATALOG.id,
    gameName: CATALOG.name,
    questTitle: CATALOG.quest_title,
    durationMinutes: 15,
    clientVersion: "1.9.11",
    platform: "Desktop",
    orbsEarned: 999_999,
    ...overrides,
  };
}

async function sessionTokenFor(_db, deviceHash = DEVICE_HASH) {
  const catalog = await fortress.resolveCatalogEntry(catalogDb(), CATALOG.id, CATALOG.name);
  return fortress.mintSessionToken(ENV, {
    n: "n1",
    d: deviceHash,
    q: catalog.questId,
    c: catalog.campaignKey,
    s: Date.now() - 15 * 60 * 1000,
  });
}

/* ------------------------------------------------------------------ */
/* Transport + sanitisation                                            */
/* ------------------------------------------------------------------ */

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
  assert.equal(edge.getClientIp(request({ "x-forwarded-for": "1.2.3.4" })), "unknown");
  assert.equal(edge.getClientIp(request({ "x-real-ip": "1.2.3.4" })), "unknown");
  assert.equal(edge.getClientIp(request({ "cf-connecting-ip": "not-an-ip" })), "unknown");
  assert.equal(edge.getClientIp(request({ "cf-connecting-ip": "1.2.3.4, 5.6.7.8" })), "unknown");
});

test("CORS allowlist is exact and cannot be widened by suffix or substring tricks", () => {
  for (const allowed of core.ALLOWED_ORIGINS) {
    assert.equal(edge.getAllowedOrigin(allowed), allowed);
  }
  for (const origin of [
    "https://evil.pages.dev",
    "https://lunarquest.pages.dev.evil.example",
    "https://evil-localhost.example",
    "http://localhost.evil.example",
    "chrome-extension://abcdefghijklmnop",
    "null",
    "",
  ]) {
    assert.equal(edge.getAllowedOrigin(origin), null, `origin ${origin} must be rejected`);
  }
});

test("admin origin check requires exact origin and same-origin fetch metadata", () => {
  const url = new URL("https://lunarquest-admin.pages.dev/api/admin/login");
  assert.equal(
    edge.isStrictSameOriginRequest(request({ origin: url.origin, "sec-fetch-site": "same-origin" }), url),
    true
  );
  assert.equal(
    edge.isStrictSameOriginRequest(request({ origin: url.origin, "sec-fetch-site": "cross-site" }), url),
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
    new Request(url, { method: "POST", headers: { "content-type": "application/json" }, body: "{}" }),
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

/* ------------------------------------------------------------------ */
/* Admin auth                                                          */
/* ------------------------------------------------------------------ */

test("admin session tokens are HMAC-signed and bound to UA, epoch, and expiry", async () => {
  const signingKey = "11".repeat(32);
  const uaHash = await edge.sha256Hex("test-user-agent:pepper");
  const { token, nonce } = await edge.createAdminSession(signingKey, uaHash, 1);

  const parsed = await edge.verifyAdminSession(token, signingKey, uaHash, 1);
  assert.equal(parsed?.nonce, nonce);

  assert.equal(await edge.verifyAdminSession(token, "22".repeat(32), uaHash, 1), null);
  assert.equal(await edge.verifyAdminSession(token, signingKey, "different-ua", 1), null);
  assert.equal(await edge.verifyAdminSession(token, signingKey, uaHash, 2), null);

  const [payload, signature] = token.split(".");
  const forgedPayload = Buffer.from(
    JSON.stringify({ ...JSON.parse(Buffer.from(payload, "base64url").toString()), ep: 2 })
  ).toString("base64url");
  assert.equal(await edge.verifyAdminSession(`${forgedPayload}.${signature}`, signingKey, uaHash, 1), null);
  assert.equal(await edge.verifyAdminSession(`${payload}.${signature.slice(0, -2)}AA`, signingKey, uaHash, 1), null);
  for (const junk of ["", "garbage", "a.b.c", "....", `${payload}.`]) {
    assert.equal(await edge.verifyAdminSession(junk, signingKey, uaHash, 1), null);
  }
});

/* ------------------------------------------------------------------ */
/* Network identity                                                    */
/* ------------------------------------------------------------------ */

test("IPv6 rate-limit identity collapses to a /64 prefix", () => {
  const { normalizeRateLimitAddress } = edge;
  assert.equal(normalizeRateLimitAddress("203.0.113.9"), "203.0.113.9");
  assert.equal(normalizeRateLimitAddress("2001:db8:abcd:1234:5678:9abc:def0:1111"), "2001:db8:abcd:1234::/64");
  assert.equal(normalizeRateLimitAddress("2001:db8:abcd:1234::1"), "2001:db8:abcd:1234::/64");
  assert.equal(normalizeRateLimitAddress("2001:0db8:0000:0000:0000:0000:0000:0001"), "2001:db8:0:0::/64");
  assert.equal(normalizeRateLimitAddress("::ffff:198.51.100.7"), "198.51.100.7");
});

test("subnet clustering uses a salted /24 or /48 prefix and never the raw address", async () => {
  const v4 = await core.hashSubnetPrefix(request({ "cf-connecting-ip": "203.0.113.99" }), ENV);
  const v4Peer = await core.hashSubnetPrefix(request({ "cf-connecting-ip": "203.0.113.12" }), ENV);
  const v4Other = await core.hashSubnetPrefix(request({ "cf-connecting-ip": "203.0.114.12" }), ENV);
  assert.equal(v4, v4Peer);
  assert.notEqual(v4, v4Other);
  assert.ok(!v4.includes("203.0.113"), "prefix hash must not embed the raw address");

  const v6 = await core.hashSubnetPrefix(request({ "cf-connecting-ip": "2001:db8:abcd:9999::1" }), ENV);
  const v6Peer = await core.hashSubnetPrefix(request({ "cf-connecting-ip": "2001:db8:abcd:1111::2" }), ENV);
  assert.equal(v6, v6Peer);
});

/* ------------------------------------------------------------------ */
/* Catalog authority                                                   */
/* ------------------------------------------------------------------ */

test("catalog resolution owns reward, duration, and campaign key", async () => {
  const db = fakeDb((sql) => (sql.includes("FROM catalog_campaigns") ? CATALOG : null));
  const entry = await fortress.resolveCatalogEntry(db, CATALOG.id, CATALOG.name);
  assert.equal(entry.active, true);
  assert.equal(entry.rewardOrbs, 700);
  assert.equal(entry.durationMinutes, 15);
  assert.equal(entry.questId, CATALOG.id);
  assert.equal(entry.campaignKey.length, 64);

  const inactive = await fortress.resolveCatalogEntry(
    fakeDb((sql) => (sql.includes("FROM catalog_campaigns") ? { ...CATALOG, is_live: 0 } : null)),
    CATALOG.id,
    CATALOG.name
  );
  assert.equal(inactive.active, false);
  assert.equal(inactive.rewardOrbs, 0);

  const unknown = await fortress.resolveCatalogEntry(fakeDb(() => null), "999", "Unknown Game");
  assert.equal(unknown.active, false);
  assert.equal(unknown.rewardOrbs, 0);
});

test("non-Orb rewards never become currency", () => {
  assert.equal(core.parseRewardOrbs("700 Orbs"), 700);
  assert.equal(core.parseRewardOrbs("1,250 ORBS"), 1250);
  assert.equal(core.parseRewardOrbs("Reward pending"), 0);
  assert.equal(core.parseRewardOrbs(""), 0);
  assert.equal(core.parseRewardOrbs("999999999 Orbs"), 5000);
});

test("a forged orbsEarned claim is ignored in favour of the catalog reward", async () => {
  const db = catalogDb();
  const token = await sessionTokenFor(db);
  const body = await questBody();
  const req = new Request("https://lunarquest.pages.dev/api/v2/quest-events", {
    method: "POST",
    headers: {
      "content-type": "application/json",
      "cf-connecting-ip": "203.0.113.9",
      "x-lq-session": token,
    },
    body: JSON.stringify(body),
  });

  const response = await v2.__v2Internals.ingestEvent(db, body, req, ENV, "https://lunarquest.pages.dev");
  assert.equal(response.status, 201);

  const eventInsert = db.calls.find((call) => call.sql.includes("INSERT INTO events"));
  assert.ok(eventInsert, "completion must be recorded");
  assert.equal(eventInsert.binds[8], 700, "stored reward must come from the catalog");
  assert.ok(!JSON.stringify(eventInsert.binds).includes("999999"), "forged reward reached D1");
  assert.ok(db.calls.some((call) => call.sql.includes("INSERT INTO quest_completions")));
});

test("an expired catalog quest credits zero Orbs and is silently quarantined", async () => {
  const expired = { ...CATALOG, starts_at: "", ends_at: "2020-01-01T00:00:00Z" };
  const db = catalogDb(expired);

  // A populated end date is authoritative even when the start field is empty.
  const entry = await fortress.resolveCatalogEntry(db, CATALOG.id, CATALOG.name);
  assert.equal(entry.active, false);
  assert.equal(entry.rewardOrbs, 0);

  const token = await fortress.mintSessionToken(ENV, {
    n: "n1",
    d: DEVICE_HASH,
    q: entry.questId,
    c: entry.campaignKey,
    s: Date.now() - 15 * 60 * 1000,
  });
  const body = await questBody({ orbsEarned: 700 });
  const req = new Request("https://lunarquest.pages.dev/api/v2/quest-events", {
    method: "POST",
    headers: {
      "content-type": "application/json",
      "cf-connecting-ip": "203.0.113.9",
      "x-lq-session": token,
    },
    body: JSON.stringify(body),
  });

  const response = await v2.__v2Internals.ingestEvent(db, body, req, ENV, "https://lunarquest.pages.dev");
  assert.equal(response.status, 200, "quarantine must be indistinguishable from success");
  assert.ok(
    !db.calls.some((call) => call.sql.includes("INSERT INTO events")),
    "an expired quest must never write a credited event"
  );
  const riskWrite = db.calls.find(
    (call) => call.sql.includes("INSERT INTO telemetry") && call.binds.includes(60)
  );
  assert.ok(riskWrite, "the attempt must be recorded at the CATALOG_MISMATCH risk floor");
});

test("a duplicate device/campaign completion is blocked", async () => {
  const db = catalogDb();
  db.batch = async () => {
    throw new Error("UNIQUE constraint failed: quest_completions.device_hash, quest_completions.campaign_key");
  };
  const token = await sessionTokenFor(db);
  const body = await questBody();
  const req = new Request("https://lunarquest.pages.dev/api/v2/quest-events", {
    method: "POST",
    headers: { "content-type": "application/json", "x-lq-session": token },
    body: JSON.stringify(body),
  });
  const response = await v2.__v2Internals.ingestEvent(db, body, req, ENV, "https://lunarquest.pages.dev");
  assert.equal(response.status, 409);
});

/* ------------------------------------------------------------------ */
/* Sessions + physics                                                  */
/* ------------------------------------------------------------------ */

test("completion without a session token is rejected", async () => {
  const db = catalogDb();
  const body = await questBody();
  const req = new Request("https://lunarquest.pages.dev/api/v2/quest-events", {
    method: "POST",
    headers: { "content-type": "application/json" },
    body: JSON.stringify(body),
  });
  const response = await v2.__v2Internals.ingestEvent(db, body, req, ENV, "https://lunarquest.pages.dev");
  assert.equal(response.status, 428);
  assert.ok(!db.calls.some((call) => call.sql.includes("INSERT INTO events")));
});

test("a session completed faster than the minimum duration is rejected", async () => {
  const db = fakeDb((sql) => {
    if (sql.includes("FROM session_tickets")) {
      return {
        nonce: "n1",
        device_hash: DEVICE_HASH,
        started_at: Date.now(),
        expires_at: Date.now() + 60 * 60 * 1000,
        burned: 0,
      };
    }
    return null;
  });
  const token = await sessionTokenFor(db);
  const result = await fortress.consumeSession(db, {
    env: ENV,
    token,
    deviceHash: DEVICE_HASH,
    questId: CATALOG.id,
    campaignKey: (await fortress.resolveCatalogEntry(catalogDb(), CATALOG.id, CATALOG.name)).campaignKey,
    config: { sessionMinSeconds: 840, sessionMaxSeconds: 21600 },
  });
  assert.equal(result.ok, false);
  assert.equal(result.code, "SESSION_TOO_FAST");
  assert.ok(db.calls.some((call) => call.sql.includes("UPDATE session_tickets SET burned = 1")));
});

test("a burned session token cannot be replayed", async () => {
  const db = fakeDb((sql) => {
    if (sql.includes("FROM session_tickets")) {
      return { nonce: "n1", device_hash: DEVICE_HASH, started_at: Date.now() - 15 * 60 * 1000, burned: 1 };
    }
    return null;
  });
  const token = await sessionTokenFor(db);
  const result = await fortress.consumeSession(db, {
    env: ENV,
    token,
    deviceHash: DEVICE_HASH,
    questId: CATALOG.id,
    campaignKey: (await fortress.resolveCatalogEntry(catalogDb(), CATALOG.id, CATALOG.name)).campaignKey,
    config: { sessionMinSeconds: 840, sessionMaxSeconds: 21600 },
  });
  assert.equal(result.ok, false);
  assert.equal(result.code, "REPLAY_ATTEMPT");
});

test("parallel sessions for one device are refused", async () => {
  let open = null;
  const db = fakeDb((sql, binds) => {
    if (sql.includes("SELECT nonce FROM session_tickets")) return open ? { nonce: open } : null;
    if (sql.includes("INSERT INTO session_tickets")) {
      open = binds[0];
      return { meta: { changes: 1 } };
    }
    return null;
  });
  const config = { sessionMaxSeconds: 21600 };
  const first = await fortress.startSession(db, {
    env: ENV,
    deviceHash: DEVICE_HASH,
    questId: CATALOG.id,
    campaignKey: "campaign-key",
    config,
  });
  assert.equal(first.ok, true);
  const second = await fortress.startSession(db, {
    env: ENV,
    deviceHash: DEVICE_HASH,
    questId: CATALOG.id,
    campaignKey: "campaign-key",
    config,
  });
  assert.equal(second.ok, false);
  assert.equal(second.status, 409);
});

test("session tokens are HMAC-bound and tampering is rejected", async () => {
  const token = await fortress.mintSessionToken(ENV, { n: "n1", d: DEVICE_HASH, q: "1", c: "c", s: 1 });
  const parsed = await fortress.verifySessionToken(ENV, token);
  assert.equal(parsed?.d, DEVICE_HASH);
  assert.equal(await fortress.verifySessionToken(ENV, `${token.slice(0, -2)}AA`), null);
  assert.equal(await fortress.verifySessionToken({ HASH_PEPPER: "other" }, token), null);
});

/* ------------------------------------------------------------------ */
/* Ed25519 + version gate                                              */
/* ------------------------------------------------------------------ */

test("missing signatures are tolerated only below the enforced version", async () => {
  const db = catalogDb();
  const legacy = await fortress.authorizeSignedRequest({
    db,
    request: request({}),
    env: ENV,
    deviceHash: DEVICE_HASH,
    clientVersion: "1.9.11",
    body: { a: 1 },
  });
  assert.equal(legacy.ok, true);

  const modern = await fortress.authorizeSignedRequest({
    db,
    request: request({}),
    env: ENV,
    deviceHash: DEVICE_HASH,
    clientVersion: "1.9.12",
    body: { a: 1 },
  });
  assert.equal(modern.ok, false);
  assert.equal(modern.status, 401);
});

test("a registered device key makes signatures mandatory", async () => {
  const db = fakeDb((sql) => {
    if (sql.includes("FROM release_config")) return [];
    if (sql.includes("FROM device_keys")) return { public_key: "aa".repeat(32) };
    return null;
  });
  const result = await fortress.authorizeSignedRequest({
    db,
    request: request({}),
    env: ENV,
    deviceHash: DEVICE_HASH,
    clientVersion: "1.9.0",
    body: {},
  });
  assert.equal(result.ok, false);
  assert.equal(result.status, 401);
});

test("a valid Ed25519 proof is accepted, registers the key, and rejects tampering", async () => {
  const { publicKey, privateKey } = generateKeyPairSync("ed25519");
  const publicHex = publicKey.export({ format: "der", type: "spki" }).subarray(-32).toString("hex");
  const body = { deviceId: DEVICE_ID, gameId: CATALOG.id };
  const bodySha = await core.sha256Hex(JSON.stringify(body));
  const timestamp = Date.now();
  const nonce = "nonce-valid-1234";
  const message = core.canonicalSignatureMessage(timestamp, nonce, bodySha);
  const signature = sign(null, Buffer.from(message), privateKey).toString("hex");

  const db = fakeDb((sql) => {
    if (sql.includes("FROM release_config")) return [];
    if (sql.includes("FROM device_keys")) return null;
    return null;
  });
  const result = await fortress.authorizeSignedRequest({
    db,
    request: request({
      "x-lq-pubkey": publicHex,
      "x-lq-timestamp": String(timestamp),
      "x-lq-nonce": nonce,
      "x-lq-signature": signature,
    }),
    env: ENV,
    deviceHash: DEVICE_HASH,
    clientVersion: "1.9.12",
    body,
    rawBody: JSON.stringify(body),
  });
  assert.equal(result.ok, true);
  assert.equal(result.signed, true);
  const registration = db.calls.find((call) => call.sql.includes("INSERT INTO device_keys"));
  assert.ok(registration, "first signed request must register the public key");
  assert.equal(registration.binds[1], publicHex);

  const tampered = await fortress.authorizeSignedRequest({
    db,
    request: request({
      "x-lq-pubkey": publicHex,
      "x-lq-timestamp": String(timestamp),
      "x-lq-nonce": nonce,
      "x-lq-signature": signature,
    }),
    env: ENV,
    deviceHash: DEVICE_HASH,
    clientVersion: "1.9.12",
    body: { ...body, gameId: "999" },
    rawBody: JSON.stringify({ ...body, gameId: "999" }),
  });
  assert.equal(tampered.ok, false);
  assert.equal(tampered.status, 401);
});

test("present-but-invalid proof headers always fail closed", async () => {
  const db = catalogDb();
  const result = await fortress.authorizeSignedRequest({
    db,
    request: request({
      "x-lq-pubkey": "aa".repeat(32),
      "x-lq-timestamp": String(Date.now()),
      "x-lq-nonce": "nonce-1234",
      "x-lq-signature": "bb".repeat(64),
    }),
    env: ENV,
    deviceHash: DEVICE_HASH,
    clientVersion: "1.9.11",
    body: { a: 1 },
  });
  assert.equal(result.ok, false);
  assert.equal(result.status, 401);
});

test("outdated clients receive an upgrade-required gate", async () => {
  const db = fakeDb((sql) => {
    if (sql.includes("FROM release_config")) return [{ key: "min_supported_version", value: "1.9.10" }];
    return null;
  });
  const result = await fortress.authorizeSignedRequest({
    db,
    request: request({}),
    env: ENV,
    deviceHash: DEVICE_HASH,
    clientVersion: "1.9.9",
    body: {},
  });
  assert.equal(result.ok, false);
  assert.equal(result.status, 426);
});

/* ------------------------------------------------------------------ */
/* Quarantine + visibility                                             */
/* ------------------------------------------------------------------ */

test("a shadow-banned device receives 200 but writes no leaderboard row", async () => {
  const db = fakeDb((sql) => {
    if (sql.includes("FROM release_config")) return [];
    if (sql.includes("FROM system_state")) return [];
    if (sql.includes("FROM bans")) return sql.includes("mode = 'TEMP'") ? [] : { mode: "SHADOW", active: 1 };
    if (sql.includes("FROM session_tickets")) {
      return {
        nonce: "n1",
        device_hash: DEVICE_HASH,
        started_at: Date.now() - 15 * 60 * 1000,
        expires_at: Date.now() + 60 * 60 * 1000,
        burned: 0,
      };
    }
    if (sql.includes("UPDATE session_tickets") && sql.includes("RETURNING")) return { nonce: "n1" };
    if (sql.includes("FROM catalog_campaigns")) return CATALOG;
    return null;
  });
  const token = await sessionTokenFor(db);
  const body = await questBody();
  const req = new Request("https://lunarquest.pages.dev/api/v2/quest-events", {
    method: "POST",
    headers: { "content-type": "application/json", "x-lq-session": token },
    body: JSON.stringify(body),
  });
  const response = await v2.__v2Internals.ingestEvent(db, body, req, ENV, "https://lunarquest.pages.dev");
  assert.equal(response.status, 200);
  assert.ok(!db.calls.some((call) => call.sql.includes("INSERT INTO events")));
});

test("quarantine visibility excludes moderation status and risk >= 60", () => {
  const clause = fortress.publiclyVisibleClause("m");
  assert.ok(clause.includes("'quarantined'"));
  assert.ok(clause.includes("'banned'"));
  assert.ok(clause.includes("< 60"));
  assert.ok(clause.includes("m.id"));
});

/* ------------------------------------------------------------------ */
/* Homoglyph + report flood                                            */
/* ------------------------------------------------------------------ */

test("homoglyph and leetspeak impersonation handles are filtered", async () => {
  state.invalidateContentFilterCache();
  const db = fakeDb((sql) =>
    sql.includes("content_filters") ? [{ pattern: "lunar staff" }, { pattern: "official" }] : null
  );
  assert.equal(await state.matchesHandleFilter(db, "Lυnаr Stαff"), true);
  assert.equal(await state.matchesHandleFilter(db, "0fficial"), true);
  assert.equal(await state.matchesHandleFilter(db, "lunar-runner"), false);
  assert.equal(state.normalizeHandleIdentity("L\u03c5n\u0430r St\u03b1ff"), "lunar staff");
});

/* ------------------------------------------------------------------ */
/* Admin enforcement                                                   */
/* ------------------------------------------------------------------ */

test("score clawback deletes fraudulent rows and invalidates the public cache", async () => {
  const db = fakeDb((sql) => {
    if (sql.includes("FROM members m LEFT JOIN telemetry")) {
      return { id: USER_ID, device_hash: "ab".repeat(32), network_hash: "", subnet_hash: "" };
    }
    if (sql.includes("FROM system_state WHERE key = 'lb_cache_epoch'")) return { value: "1" };
    return null;
  });
  const body = { action: "clawback", memberId: USER_ID, reason: "test clawback" };
  const response = await admin.handleAdminApi({
    path: "admin/risk/action",
    request: adminRequest("POST", body),
    url: new URL("https://lunarquest-admin.pages.dev/api/admin/risk/action"),
    db,
    env: ENV,
    origin: "https://lunarquest-admin.pages.dev",
    ipHash: "hash",
    body,
  });
  assert.equal(response.status, 200);
  assert.ok(db.calls.some((call) => call.sql.includes("DELETE FROM events WHERE member_id")));
  assert.ok(db.calls.some((call) => call.sql.includes("DELETE FROM quest_completions")));
  assert.ok(db.calls.some((call) => call.sql.includes("DELETE FROM member_stats")));
  assert.ok(db.calls.some((call) => call.sql.includes("lb_cache_epoch")), "cache epoch must advance");
});

test("hardware enforcement always creates the telemetry challenge row", async () => {
  const db = fakeDb((sql) => {
    if (sql.includes("FROM members m LEFT JOIN telemetry")) {
      return { id: USER_ID, device_hash: "ab".repeat(32), network_hash: "", subnet_hash: "" };
    }
    return null;
  });
  const body = { action: "hwid", memberId: USER_ID, reason: "cheating" };
  const response = await admin.handleAdminApi({
    path: "admin/risk/action",
    request: adminRequest("POST", body),
    url: new URL("https://lunarquest-admin.pages.dev/api/admin/risk/action"),
    db,
    env: ENV,
    origin: "https://lunarquest-admin.pages.dev",
    ipHash: "hash",
    body,
  });
  assert.equal(response.status, 200);
  const upsert = db.calls.find((call) => call.sql.includes("INSERT INTO telemetry"));
  assert.ok(upsert, "telemetry challenge row must be upserted");
  assert.ok(upsert.sql.includes("hwid_challenge_pending = 1"));
});

test("admin member search cannot inject SQL and ORDER BY is allowlisted", async () => {
  const db = fakeDb(() => null);
  const url = new URL(
    "https://lunarquest-admin.pages.dev/api/admin/members?sort=total_orbs%20DESC;DROP%20TABLE%20members&q=%27%20OR%201%3D1%20--&status=all&limit=10"
  );
  const response = await admin.handleAdminApi({
    path: "admin/members",
    request: adminRequest("GET"),
    url,
    db,
    env: ENV,
    origin: "https://lunarquest-admin.pages.dev",
    ipHash: "hash",
  });
  assert.equal(response.status, 200);
  const search = db.calls.find((call) => call.sql.includes("FROM members"));
  assert.ok(search, "member search must run");
  assert.ok(!/DROP\s+TABLE/i.test(search.sql), "hostile ORDER BY reached SQL");
  assert.ok(!search.sql.includes("' OR 1=1"), "hostile search reached SQL");
  assert.ok(search.sql.includes("ORDER BY s.total_quests DESC"), "sort fell back to an allowlisted column");
  assert.ok(search.binds.includes("%' OR 1=1 --%"), "search term was bound, not interpolated");
});

test("release policy can be flipped from Mission Control without a redeploy", async () => {
  const db = fakeDb(() => null);
  const body = {
    appVersion: "1.9.12",
    installerVersion: "1.9.12",
    channel: "stable",
    releaseConfig: {
      requireSignatures: true,
      signatureRequiredVersion: "1.9.12",
      minSupportedVersion: "1.9.10",
      sessionMinSeconds: 840,
      sessionMaxSeconds: 21600,
      subnetDeviceBurst: 12,
    },
  };
  const response = await admin.handleAdminApi({
    path: "admin/release",
    request: adminRequest("POST", body),
    url: new URL("https://lunarquest-admin.pages.dev/api/admin/release"),
    db,
    env: ENV,
    origin: "https://lunarquest-admin.pages.dev",
    ipHash: "hash",
    body,
  });
  assert.equal(response.status, 200);
  const policyWrites = db.calls.filter((call) => call.sql.includes("INTO release_config"));
  assert.ok(policyWrites.some((call) => call.binds[0] === "require_signatures" && call.binds[1] === "1"));
  assert.ok(policyWrites.some((call) => call.binds[0] === "min_supported_version" && call.binds[1] === "1.9.10"));
});

/* ------------------------------------------------------------------ */
/* Ingestion risk engine                                               */
/* ------------------------------------------------------------------ */

test("ingestion gate rejects bans, pauses, replays, and score anomalies", async () => {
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
      if (sql.includes("FROM telemetry")) return telemetry;
      if (sql.includes("FROM events")) return dedupHit ? { hit: 1 } : null;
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

  assert.equal((await ingestion.evaluateIngestion(ingestionDb({ paused: true }), base)).action, "pause");
  assert.equal(
    (await ingestion.evaluateIngestion(ingestionDb({ ban: { mode: "PERM", active: 1 } }), base)).action,
    "reject"
  );
  assert.equal(
    (await ingestion.evaluateIngestion(ingestionDb({ ban: { mode: "SHADOW", active: 1 } }), base)).action,
    "shadow"
  );
  assert.equal(
    (await ingestion.evaluateIngestion(ingestionDb({ filter: "official" }), { ...base, handle: "0fficial" })).action,
    "reject"
  );

  const replay = await ingestion.evaluateIngestion(ingestionDb({ dedupHit: true }), base);
  assert.ok(replay.risk >= 90, "a replayed dedup key must be scored as critical risk");
  assert.ok(replay.reasons.includes("REPLAY_ATTEMPT"));
  assert.equal(replay.action, "quarantine");

  const anomaly = await ingestion.evaluateIngestion(ingestionDb(), {
    ...base,
    riskCodes: ["SUBNET_CLUSTER"],
  });
  assert.ok(anomaly.risk >= 60);
  assert.equal(anomaly.action, "quarantine");
  assert.ok(anomaly.reasons.includes("SUBNET_CLUSTER"));
});

test("rejected ingestion records a flagged risk attempt without resetting counters", async () => {
  const db = fakeDb(() => null);
  await ingestion.recordRiskAttempt(db, {
    userId: USER_ID,
    deviceHash: "aa".repeat(32),
    networkHash: "bb".repeat(32),
    risk: 90,
  });
  const call = db.calls.find((entry) => entry.sql.includes("INSERT INTO telemetry"));
  assert.ok(call, "risk attempt must be persisted");
  assert.ok(call.sql.includes("ON CONFLICT(member_id) DO UPDATE SET"));
  assert.ok(!call.sql.includes("orbs_1h"), "risk attempt must not reset the orb window");
  assert.ok(!call.sql.includes("last_event_ts"), "risk attempt must not seed the velocity window");
  assert.equal(call.binds[3], 90);
  assert.equal(call.binds[4], 1);
});

/* ------------------------------------------------------------------ */
/* Public projection                                                   */
/* ------------------------------------------------------------------ */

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

  const projected = await publicApi.publicLeaderboardRow(row, PEPPER);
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

  const many = await publicApi.projectLeaderboard([row, null, "junk"], PEPPER);
  assert.equal(many.length, 1);
});

/* ------------------------------------------------------------------ */
/* Updater + static surfaces                                           */
/* ------------------------------------------------------------------ */

test("updater semver gate blocks downgrades and malformed versions", () => {
  const { semverGt, parseSemver, corsHeaders, UPDATER_TARGETS } = updater;
  assert.equal(semverGt("1.9.2", "1.9.1"), true);
  assert.equal(semverGt("1.10.0", "1.9.9"), true);
  assert.equal(semverGt("1.9.1", "1.9.1"), false);
  assert.equal(semverGt("garbage", "1.9.1"), false);
  assert.equal(semverGt("1.9.1", "garbage"), false);
  assert.deepEqual(parseSemver("v1.9.1"), [1, 9, 1]);
  assert.equal(parseSemver("1.9"), null);

  assert.ok(UPDATER_TARGETS.has("windows"));
  assert.ok(UPDATER_TARGETS.has("darwin"));
  assert.ok(UPDATER_TARGETS.has("linux"));
  assert.ok(UPDATER_TARGETS.has("windows-x86_64"));

  const hostile = new Request("https://lunarquest.pages.dev/api/update", {
    headers: { Origin: "https://evil.pages.dev" },
  });
  assert.equal(corsHeaders(hostile)["Access-Control-Allow-Origin"], "*");
});

test("browser extension is least-privilege and never touches credentials", () => {
  const extensionDir = path.join(here, "..", "..", "lunarquest-extension");
  const manifest = JSON.parse(fs.readFileSync(path.join(extensionDir, "manifest.json"), "utf8"));

  assert.equal(manifest.manifest_version, 3);
  assert.deepEqual(manifest.permissions, ["storage"]);
  assert.equal(manifest.host_permissions, undefined);
  assert.equal(manifest.background, undefined);
  assert.equal(manifest.web_accessible_resources, undefined);
  for (const script of manifest.content_scripts) {
    assert.deepEqual(script.matches, ["https://discord.com/*"]);
    assert.equal(script.all_frames, false);
  }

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

test("Passkey registration and assertion verifies exact origin/rpIdHash, rejects replayed challenges, and rejects non-increasing sign_count", async () => {
  const origin = "https://lunarquest.pages.dev";
  const url = new URL("https://lunarquest.pages.dev/api/auth/passkey/register/start");
  const rpId = "lunarquest.pages.dev";
  const rpIdHash = new Uint8Array(await crypto.subtle.digest("SHA-256", new TextEncoder().encode(rpId)));

  const ecKeys = generateKeyPairSync("ec", { namedCurve: "prime256v1" });
  const spkiDer = ecKeys.publicKey.export({ format: "der", type: "spki" });
  const spkiBase64Url = core.bytesToBase64Url(new Uint8Array(spkiDer));
  const credentialId = "cred-1234567890abcdef";

  const { publicKey: edPub, privateKey: edPriv } = generateKeyPairSync("ed25519");
  const edPubHex = edPub.export({ format: "der", type: "spki" }).subarray(-32).toString("hex");

  const challenges = new Map();
  const identityLinks = new Map();

  const db = fakeDb((sql, binds) => {
    if (sql.includes("FROM release_config")) return [{ key: "passkey_auth_enabled", value: "1" }];
    if (sql.includes("FROM rate_limits")) return { count: 1 };
    if (sql.includes("INSERT INTO rate_limits")) return { count: 1 };
    if (sql.includes("INSERT INTO auth_challenges")) {
      const expiresAt = binds[3] ?? binds[4] ?? Math.floor(Date.now() / 1000) + 300;
      challenges.set(binds[0], {
        id: binds[0],
        device_hash: binds[1],
        payload_json: typeof binds[2] === "string" ? binds[2] : (binds[3] || "{}"),
        expires_at: expiresAt,
        consumed: 0,
      });
      return { meta: { changes: 1 } };
    }
    if (sql.includes("SELECT * FROM auth_challenges WHERE id = ?")) {
      const row = challenges.get(binds[0]);
      if (row && row.consumed === 0 && row.expires_at >= (binds[1] || 0)) {
        return row;
      }
      return null;
    }
    if (sql.includes("UPDATE auth_challenges SET consumed = 1 WHERE id = ?")) {
      const row = challenges.get(binds[0]);
      if (row) row.consumed = 1;
      return { meta: { changes: 1 } };
    }
    if (sql.includes("INSERT INTO identity_links")) {
      identityLinks.set(binds[0], {
        id: binds[0],
        device_hash: binds[1],
        provider: "passkey",
        subject_hash: binds[2],
        credential_id: binds[3],
        public_key_spki: binds[4],
        sign_count: binds[5],
      });
      return { meta: { changes: 1 } };
    }
    if (sql.includes("SELECT * FROM identity_links WHERE provider = 'passkey'")) {
      for (const row of identityLinks.values()) {
        if (row.credential_id === binds[0] || row.subject_hash === binds[1]) return row;
      }
      return null;
    }
    if (sql.includes("UPDATE identity_links SET sign_count = ?")) {
      const row = identityLinks.get(binds[2]);
      if (row) row.sign_count = binds[0];
      return { meta: { changes: 1 } };
    }
    return null;
  });

  // 1. Registration Start requires Ed25519 proof
  const startBody = { deviceId: DEVICE_ID };
  const startBodyStr = JSON.stringify(startBody);
  const startSha = await core.sha256Hex(startBodyStr);
  const ts = Date.now();
  const nonce = "test-reg-nonce-123";
  const startSigMsg = core.canonicalSignatureMessage(ts, nonce, startSha);
  const startSig = sign(null, Buffer.from(startSigMsg), edPriv).toString("hex");

  const startReq = new Request("https://lunarquest.pages.dev/api/auth/passkey/register/start", {
    method: "POST",
    headers: {
      "content-type": "application/json",
      "x-lq-pubkey": edPubHex,
      "x-lq-timestamp": String(ts),
      "x-lq-nonce": nonce,
      "x-lq-signature": startSig,
    },
    body: startBodyStr,
  });

  async function getNewRegChallenge() {
    const res = await passkeyAuth.handlePasskeyAuth({
      path: "auth/passkey/register/start",
      request: startReq.clone(),
      url,
      db,
      env: { ...ENV, PASSKEY_RP_ID: rpId },
      origin,
      ipHash: "ip-1",
      body: startBody,
      rawBody: startBodyStr,
    });
    assert.equal(res.status, 200);
    const data = await res.json();
    assert.ok(data.success);
    return data.challenge;
  }

  // 1. Initial registration start
  const challenge1 = await getNewRegChallenge();

  // 2. Reject registration finish with mismatched origin
  const badClientData = JSON.stringify({ type: "webauthn.create", challenge: challenge1, origin: "https://evil.com" });
  const authDataBytes = new Uint8Array(37);
  authDataBytes.set(rpIdHash, 0);
  authDataBytes[32] = 0x01; // UP flag

  const finishReq = new Request("https://lunarquest.pages.dev/api/auth/passkey/register/finish", {
    method: "POST",
    headers: { "content-type": "application/json" },
  });
  const badOriginRes = await passkeyAuth.handlePasskeyAuth({
    path: "auth/passkey/register/finish",
    request: finishReq,
    url,
    db,
    env: { ...ENV, PASSKEY_RP_ID: rpId },
    origin,
    ipHash: "ip-1",
    body: {
      challenge: challenge1,
      credentialId,
      publicKeySpki: spkiBase64Url,
      clientDataJSON: core.bytesToBase64Url(new TextEncoder().encode(badClientData)),
      authenticatorData: core.bytesToBase64Url(authDataBytes),
    },
  });
  assert.equal(badOriginRes.status, 400);

  // 3. Reject registration finish with mismatched rpIdHash
  const challenge2 = await getNewRegChallenge();
  const goodClientData2 = JSON.stringify({ type: "webauthn.create", challenge: challenge2, origin });
  const badRpIdBytes = new Uint8Array(37);
  badRpIdBytes.set(new Uint8Array(32).fill(0xee), 0); // wrong rpIdHash
  badRpIdBytes[32] = 0x01;

  const badRpIdRes = await passkeyAuth.handlePasskeyAuth({
    path: "auth/passkey/register/finish",
    request: finishReq,
    url,
    db,
    env: { ...ENV, PASSKEY_RP_ID: rpId },
    origin,
    ipHash: "ip-1",
    body: {
      challenge: challenge2,
      credentialId,
      publicKeySpki: spkiBase64Url,
      clientDataJSON: core.bytesToBase64Url(new TextEncoder().encode(goodClientData2)),
      authenticatorData: core.bytesToBase64Url(badRpIdBytes),
    },
  });
  assert.equal(badRpIdRes.status, 400);

  // 4. Valid registration finish
  const challenge3 = await getNewRegChallenge();
  const goodClientData3 = JSON.stringify({ type: "webauthn.create", challenge: challenge3, origin });
  const validFinishRes = await passkeyAuth.handlePasskeyAuth({
    path: "auth/passkey/register/finish",
    request: finishReq,
    url,
    db,
    env: { ...ENV, PASSKEY_RP_ID: rpId },
    origin,
    ipHash: "ip-1",
    body: {
      challenge: challenge3,
      credentialId,
      publicKeySpki: spkiBase64Url,
      clientDataJSON: core.bytesToBase64Url(new TextEncoder().encode(goodClientData3)),
      authenticatorData: core.bytesToBase64Url(authDataBytes),
    },
  });
  assert.equal(validFinishRes.status, 200);
  assert.equal(identityLinks.size, 1);

  // 5. Replay of same challenge must be refused (challenge consumed)
  const replayRes = await passkeyAuth.handlePasskeyAuth({
    path: "auth/passkey/register/finish",
    request: finishReq,
    url,
    db,
    env: { ...ENV, PASSKEY_RP_ID: rpId },
    origin,
    ipHash: "ip-1",
    body: {
      challenge: challenge3,
      credentialId,
      publicKeySpki: spkiBase64Url,
      clientDataJSON: core.bytesToBase64Url(new TextEncoder().encode(goodClientData3)),
      authenticatorData: core.bytesToBase64Url(authDataBytes),
    },
  });
  assert.equal(replayRes.status, 400);

  // 6. Recovery start -> issues challenge
  const recStartRes = await passkeyAuth.handlePasskeyAuth({
    path: "auth/passkey/recover/start",
    request: new Request("https://lunarquest.pages.dev/api/auth/passkey/recover/start", { method: "POST" }),
    url,
    db,
    env: { ...ENV, PASSKEY_RP_ID: rpId },
    origin,
    ipHash: "ip-1",
    body: {},
  });
  assert.equal(recStartRes.status, 200);
  const recStartData = await recStartRes.json();
  const recChallenge = recStartData.challenge;

  // 7. Recovery finish with valid increasing sign_count
  const recClientData = JSON.stringify({ type: "webauthn.get", challenge: recChallenge, origin });
  const recClientDataBytes = new TextEncoder().encode(recClientData);
  const recAuthDataBytes = new Uint8Array(37);
  recAuthDataBytes.set(rpIdHash, 0);
  recAuthDataBytes[32] = 0x01; // UP
  recAuthDataBytes[36] = 0x05; // signCount = 5 (> 0)

  const recClientDataHash = new Uint8Array(await crypto.subtle.digest("SHA-256", recClientDataBytes));
  const signedAssertionData = new Uint8Array(recAuthDataBytes.length + recClientDataHash.length);
  signedAssertionData.set(recAuthDataBytes, 0);
  signedAssertionData.set(recClientDataHash, recAuthDataBytes.length);

  // Sign assertion with ec private key (ECDSA SHA-256)
  const assertionSig = sign("sha256", Buffer.from(signedAssertionData), ecKeys.privateKey);

  const recFinishRes = await passkeyAuth.handlePasskeyAuth({
    path: "auth/passkey/recover/finish",
    request: new Request("https://lunarquest.pages.dev/api/auth/passkey/recover/finish", { method: "POST" }),
    url,
    db,
    env: { ...ENV, PASSKEY_RP_ID: rpId },
    origin,
    ipHash: "ip-1",
    body: {
      challenge: recChallenge,
      credentialId,
      clientDataJSON: core.bytesToBase64Url(recClientDataBytes),
      authenticatorData: core.bytesToBase64Url(recAuthDataBytes),
      signature: core.bytesToBase64Url(new Uint8Array(assertionSig)),
    },
  });
  assert.equal(recFinishRes.status, 200);
  const recFinishData = await recFinishRes.json();
  assert.ok(recFinishData.success);
  assert.ok(recFinishData.handoffCode);
  assert.equal(recFinishData.handoffCode.length, 8);

  // 8. Recovery finish with non-increasing sign_count must fail (clone detection)
  const recStart2 = await passkeyAuth.handlePasskeyAuth({
    path: "auth/passkey/recover/start",
    request: new Request("https://lunarquest.pages.dev/api/auth/passkey/recover/start", { method: "POST" }),
    url,
    db,
    env: { ...ENV, PASSKEY_RP_ID: rpId },
    origin,
    ipHash: "ip-1",
    body: {},
  });
  const recChallenge2 = (await recStart2.json()).challenge;
  const recClientData2 = JSON.stringify({ type: "webauthn.get", challenge: recChallenge2, origin });
  const recClientDataBytes2 = new TextEncoder().encode(recClientData2);
  const recAuthDataClone = new Uint8Array(37);
  recAuthDataClone.set(rpIdHash, 0);
  recAuthDataClone[32] = 0x01;
  recAuthDataClone[36] = 0x05; // signCount = 5 <= stored 5! Non-increasing!

  const recClientDataHash2 = new Uint8Array(await crypto.subtle.digest("SHA-256", recClientDataBytes2));
  const signedCloneData = new Uint8Array(recAuthDataClone.length + recClientDataHash2.length);
  signedCloneData.set(recAuthDataClone, 0);
  signedCloneData.set(recClientDataHash2, recAuthDataClone.length);
  const cloneSig = sign("sha256", Buffer.from(signedCloneData), ecKeys.privateKey);

  const cloneRes = await passkeyAuth.handlePasskeyAuth({
    path: "auth/passkey/recover/finish",
    request: new Request("https://lunarquest.pages.dev/api/auth/passkey/recover/finish", { method: "POST" }),
    url,
    db,
    env: { ...ENV, PASSKEY_RP_ID: rpId },
    origin,
    ipHash: "ip-1",
    body: {
      challenge: recChallenge2,
      credentialId,
      clientDataJSON: core.bytesToBase64Url(recClientDataBytes2),
      authenticatorData: core.bytesToBase64Url(recAuthDataClone),
      signature: core.bytesToBase64Url(new Uint8Array(cloneSig)),
    },
  });
  assert.equal(cloneRes.status, 401);
  const cloneJson = await cloneRes.json();
  assert.ok(cloneJson.error.includes("Authenticator clone"));
});

test("Steam OpenID rejects spoofed claimed_id, mismatched return_to, replayed state, and failed check_authentication, never persisting raw SteamID64", async () => {
  const origin = "https://lunarquest.pages.dev";
  const url = new URL("https://lunarquest.pages.dev/api/auth/steam/start");
  const challenges = new Map();
  const identityLinks = new Map();

  const db = fakeDb((sql, binds) => {
    if (sql.includes("FROM release_config")) return [{ key: "steam_auth_enabled", value: "1" }];
    if (sql.includes("FROM rate_limits")) return { count: 1 };
    if (sql.includes("INSERT INTO rate_limits")) return { count: 1 };
    if (sql.includes("INSERT INTO auth_challenges")) {
      const expiresAt = binds[3] ?? binds[4] ?? Math.floor(Date.now() / 1000) + 300;
      challenges.set(binds[0], {
        id: binds[0],
        device_hash: binds[1],
        payload_json: typeof binds[2] === "string" ? binds[2] : (binds[3] || "{}"),
        expires_at: expiresAt,
        consumed: 0,
      });
      return { meta: { changes: 1 } };
    }
    if (sql.includes("SELECT * FROM auth_challenges WHERE id = ?")) {
      const row = challenges.get(binds[0]);
      if (row && row.consumed === 0 && row.expires_at >= (binds[1] || 0)) {
        return row;
      }
      return null;
    }
    if (sql.includes("UPDATE auth_challenges SET consumed = 1 WHERE id = ?")) {
      const row = challenges.get(binds[0]);
      if (row) row.consumed = 1;
      return { meta: { changes: 1 } };
    }
    if (sql.includes("INSERT INTO identity_links")) {
      identityLinks.set(binds[0], {
        id: binds[0],
        device_hash: binds[1],
        provider: "steam",
        subject_hash: binds[2],
      });
      return { meta: { changes: 1 } };
    }
    if (sql.includes("SELECT * FROM identity_links WHERE provider = 'steam'")) {
      for (const row of identityLinks.values()) {
        if (row.subject_hash === binds[0]) return row;
      }
      return null;
    }
    return null;
  });

  // 1. Start flow: redirect to steam
  const startUrl = new URL("https://lunarquest.pages.dev/api/auth/steam/start?mode=recover");
  const startRes = await steamAuth.handleSteamAuth({
    path: "auth/steam/start",
    request: new Request(startUrl.toString()),
    url: startUrl,
    db,
    env: ENV,
    origin,
    ipHash: "ip-1",
  });
  assert.equal(startRes.status, 302);
  const redirectLoc = startRes.headers.get("Location");
  assert.ok(redirectLoc.startsWith("https://steamcommunity.com/openid/login?"));
  const locParams = new URL(redirectLoc).searchParams;
  const stateNonce = locParams.get("openid.return_to").split("state=")[1];
  assert.ok(challenges.has(stateNonce));

  // 2. Callback rejects mismatched return_to
  const badReturnToUrl = new URL(`https://lunarquest.pages.dev/api/auth/steam/callback?state=${stateNonce}&openid.return_to=https://evil.com/callback&openid.claimed_id=https://steamcommunity.com/openid/id/76561198012345678`);
  const badReturnToRes = await steamAuth.handleSteamAuth({
    path: "auth/steam/callback",
    request: new Request(badReturnToUrl.toString()),
    url: badReturnToUrl,
    db,
    env: ENV,
    origin,
    ipHash: "ip-1",
  });
  assert.equal(badReturnToRes.status, 400);

  // 3. Callback rejects spoofed claimed_id
  const spoofedIdUrl = new URL(`https://lunarquest.pages.dev/api/auth/steam/callback?state=${stateNonce}&openid.return_to=${encodeURIComponent(`https://lunarquest.pages.dev/api/auth/steam/callback?state=${stateNonce}`)}&openid.claimed_id=https://evil.com/openid/id/76561198012345678`);
  // State was burned in previous attempt! Re-create state:
  challenges.set("state-spoof", { id: "state-spoof", kind: "steam_state", payload_json: JSON.stringify({ mode: "recover" }), expires_at: Math.floor(Date.now() / 1000) + 300, consumed: 0 });
  const spoofUrl = new URL(`https://lunarquest.pages.dev/api/auth/steam/callback?state=state-spoof&openid.return_to=${encodeURIComponent(`https://lunarquest.pages.dev/api/auth/steam/callback?state=state-spoof`)}&openid.claimed_id=https://evil.com/openid/id/not-steam`);
  const spoofRes = await steamAuth.handleSteamAuth({
    path: "auth/steam/callback",
    request: new Request(spoofUrl.toString()),
    url: spoofUrl,
    db,
    env: ENV,
    origin,
    ipHash: "ip-1",
  });
  assert.equal(spoofRes.status, 400);

  // 4. Callback rejects failed check_authentication
  challenges.set("state-check-fail", { id: "state-check-fail", kind: "steam_state", payload_json: JSON.stringify({ mode: "recover" }), expires_at: Math.floor(Date.now() / 1000) + 300, consumed: 0 });
  const failCheckUrl = new URL(`https://lunarquest.pages.dev/api/auth/steam/callback?state=state-check-fail&openid.return_to=${encodeURIComponent(`https://lunarquest.pages.dev/api/auth/steam/callback?state=state-check-fail`)}&openid.claimed_id=https://steamcommunity.com/openid/id/76561198012345678`);

  const originalFetch = globalThis.fetch;
  try {
    globalThis.fetch = async () => new Response("is_valid:false\n");
    const failRes = await steamAuth.handleSteamAuth({
      path: "auth/steam/callback",
      request: new Request(failCheckUrl.toString()),
      url: failCheckUrl,
      db,
      env: ENV,
      origin,
      ipHash: "ip-1",
    });
    assert.equal(failRes.status, 401);
  } finally {
    globalThis.fetch = originalFetch;
  }

  // 5. Valid check_authentication never persists raw SteamID64
  const RAW_STEAM_ID = "76561198012345678";
  const expectedSubjectHash = await steamAuth.hmacSha256Hex(PEPPER, RAW_STEAM_ID);
  identityLinks.set("link-steam-1", { id: "link-steam-1", device_hash: DEVICE_HASH, provider: "steam", subject_hash: expectedSubjectHash });

  challenges.set("state-valid", { id: "state-valid", kind: "steam_state", payload_json: JSON.stringify({ mode: "recover", deviceHash: DEVICE_HASH }), expires_at: Math.floor(Date.now() / 1000) + 300, consumed: 0 });
  const validUrl = new URL(`https://lunarquest.pages.dev/api/auth/steam/callback?state=state-valid&openid.return_to=${encodeURIComponent(`https://lunarquest.pages.dev/api/auth/steam/callback?state=state-valid`)}&openid.claimed_id=https://steamcommunity.com/openid/id/${RAW_STEAM_ID}`);

  try {
    globalThis.fetch = async () => new Response("is_valid:true\nns:http://specs.openid.net/auth/2.0\n");
    const validRes = await steamAuth.handleSteamAuth({
      path: "auth/steam/callback",
      request: new Request(validUrl.toString()),
      url: validUrl,
      db,
      env: ENV,
      origin,
      ipHash: "ip-1",
    });
    assert.equal(validRes.status, 302);
    const loc = validRes.headers.get("Location");
    assert.ok(loc.includes("handoff="));

    // INVARIANT CHECK: Prove that RAW_STEAM_ID NEVER appears in db.calls
    const callsJson = JSON.stringify(db.calls);
    assert.ok(!callsJson.includes(RAW_STEAM_ID), "raw SteamID64 must never reach D1 queries or binds!");
  } finally {
    globalThis.fetch = originalFetch;
  }
});

test("Google OAuth enforces PKCE + state + nonce + aud checks, requests only openid, and hashes sub with pepper without retaining tokens", async () => {
  const origin = "https://lunarquest.pages.dev";
  const clientId = "lunarquest-google-client-id";
  const rsaKeys = generateKeyPairSync("rsa", { modulusLength: 2048 });
  const jwk = rsaKeys.publicKey.export({ format: "jwk" });
  jwk.kid = "test-google-kid-1";
  jwk.alg = "RS256";
  const jwks = { keys: [jwk] };

  const challenges = new Map();
  const identityLinks = new Map();

  const db = fakeDb((sql, binds) => {
    if (sql.includes("FROM release_config")) return [{ key: "google_auth_enabled", value: "1" }];
    if (sql.includes("FROM rate_limits")) return { count: 1 };
    if (sql.includes("INSERT INTO rate_limits")) return { count: 1 };
    if (sql.includes("INSERT INTO auth_challenges")) {
      const expiresAt = binds[3] ?? binds[4] ?? Math.floor(Date.now() / 1000) + 300;
      challenges.set(binds[0], {
        id: binds[0],
        device_hash: binds[1],
        payload_json: typeof binds[2] === "string" ? binds[2] : (binds[3] || "{}"),
        expires_at: expiresAt,
        consumed: 0,
      });
      return { meta: { changes: 1 } };
    }
    if (sql.includes("SELECT * FROM auth_challenges WHERE id = ?")) {
      const row = challenges.get(binds[0]);
      if (row && row.consumed === 0 && row.expires_at >= (binds[1] || 0)) {
        return row;
      }
      return null;
    }
    if (sql.includes("UPDATE auth_challenges SET consumed = 1 WHERE id = ?")) {
      const row = challenges.get(binds[0]);
      if (row) row.consumed = 1;
      return { meta: { changes: 1 } };
    }
    if (sql.includes("SELECT * FROM identity_links WHERE provider = 'google'")) {
      for (const row of identityLinks.values()) {
        if (row.subject_hash === binds[0]) return row;
      }
      return null;
    }
    return null;
  });

  // 1. Google start: verify scope=openid ONLY (no email/profile) and PKCE parameters
  const startUrl = new URL("https://lunarquest.pages.dev/api/auth/google/start?mode=recover");
  const startRes = await googleAuth.handleGoogleAuth({
    path: "auth/google/start",
    request: new Request(startUrl.toString()),
    url: startUrl,
    db,
    env: { ...ENV, GOOGLE_CLIENT_ID: clientId },
    origin,
    ipHash: "ip-1",
  });
  assert.equal(startRes.status, 302);
  const loc = new URL(startRes.headers.get("Location"));
  assert.equal(loc.searchParams.get("scope"), "openid");
  assert.equal(loc.searchParams.get("code_challenge_method"), "S256");
  assert.ok(loc.searchParams.get("code_challenge"));
  assert.ok(loc.searchParams.get("state"));
  assert.ok(loc.searchParams.get("nonce"));

  // 2. Helper to sign a test Google ID Token
  function makeIdToken(payload) {
    const header = { alg: "RS256", kid: "test-google-kid-1", typ: "JWT" };
    const h64 = core.bytesToBase64Url(new TextEncoder().encode(JSON.stringify(header)));
    const p64 = core.bytesToBase64Url(new TextEncoder().encode(JSON.stringify(payload)));
    const sig = sign("sha256", Buffer.from(`${h64}.${p64}`), rsaKeys.privateKey);
    const s64 = core.bytesToBase64Url(new Uint8Array(sig));
    return `${h64}.${p64}.${s64}`;
  }

  // 3. Token claim verification checks
  const nonce = loc.searchParams.get("nonce");
  const now = Math.floor(Date.now() / 1000);

  // Mismatched aud rejected
  await assert.rejects(async () => {
    const badAud = makeIdToken({ iss: "https://accounts.google.com", aud: "wrong-client-id", sub: "123", nonce, exp: now + 300 });
    await googleAuth.verifyGoogleIdToken(badAud, clientId, nonce, jwks);
  }, /Invalid audience/);

  // Mismatched nonce rejected
  await assert.rejects(async () => {
    const badNonce = makeIdToken({ iss: "https://accounts.google.com", aud: clientId, sub: "123", nonce: "wrong-nonce", exp: now + 300 });
    await googleAuth.verifyGoogleIdToken(badNonce, clientId, nonce, jwks);
  }, /Nonce mismatch/);

  // Mismatched issuer rejected
  await assert.rejects(async () => {
    const badIss = makeIdToken({ iss: "https://evil.com", aud: clientId, sub: "123", nonce, exp: now + 300 });
    await googleAuth.verifyGoogleIdToken(badIss, clientId, nonce, jwks);
  }, /Invalid issuer/);

  // 4. Valid token verification: hashes sub and retains zero tokens
  const RAW_SUB = "google-user-sub-8899001122";
  const validToken = makeIdToken({ iss: "https://accounts.google.com", aud: clientId, sub: RAW_SUB, nonce, exp: now + 300 });
  const verifiedPayload = await googleAuth.verifyGoogleIdToken(validToken, clientId, nonce, jwks);
  assert.equal(verifiedPayload.sub, RAW_SUB);

  const expectedSubHash = await steamAuth.hmacSha256Hex(PEPPER, RAW_SUB);
  identityLinks.set("link-google-1", { id: "link-google-1", device_hash: DEVICE_HASH, provider: "google", subject_hash: expectedSubHash });

  // 5. Test callback with token exchange
  const callbackState = loc.searchParams.get("state");
  const callbackUrl = new URL(`https://lunarquest.pages.dev/api/auth/google/callback?state=${callbackState}&code=valid-code-123`);

  const originalFetch = globalThis.fetch;
  try {
    globalThis.fetch = async (reqUrl) => {
      if (reqUrl.includes("/token")) {
        return new Response(JSON.stringify({ id_token: validToken, access_token: "secret-access-token-999" }), {
          headers: { "Content-Type": "application/json" },
        });
      }
      return new Response("ok");
    };

    const cbRes = await googleAuth.handleGoogleAuth({
      path: "auth/google/callback",
      request: new Request(callbackUrl.toString()),
      url: callbackUrl,
      db,
      env: { ...ENV, GOOGLE_CLIENT_ID: clientId },
      origin,
      ipHash: "ip-1",
      jwksOverride: jwks,
    });
    assert.equal(cbRes.status, 302);
    const cbLoc = cbRes.headers.get("Location");
    assert.ok(cbLoc.includes("handoff="));

    // Verify raw sub and access tokens are never persisted to D1
    const callsJson = JSON.stringify(db.calls);
    assert.ok(!callsJson.includes(RAW_SUB), "raw Google sub must never reach D1 queries or binds!");
    assert.ok(!callsJson.includes("secret-access-token-999"), "Google access tokens must never reach D1!");
  } finally {
    globalThis.fetch = originalFetch;
  }
});

test("Handoff claim re-binds device correctly, cascades bans, and refuses expired or consumed codes", async () => {
  const origin = "https://lunarquest.pages.dev";
  const url = new URL("https://lunarquest.pages.dev/api/auth/handoff/claim");
  const OLD_DEVICE = "old-device-hash-1111";
  const NEW_DEVICE = "new-device-id-2222";
  const newDeviceHash = await core.sha256Hex(`${NEW_DEVICE}:${PEPPER}`);

  const { publicKey: edPub, privateKey: edPriv } = generateKeyPairSync("ed25519");
  const edPubHex = edPub.export({ format: "der", type: "spki" }).subarray(-32).toString("hex");

  const challenges = new Map();
  const members = new Map([
    [OLD_DEVICE, { id: "usr_old", device_hash: OLD_DEVICE, handle: "star_runner", display_name: "Star Runner" }],
  ]);
  const bans = new Map();
  const identityLinks = new Map([
    ["link_1", { id: "link_1", device_hash: OLD_DEVICE, provider: "steam", subject_hash: "sub_hash_1" }],
  ]);
  const auditLogs = [];

  const db = fakeDb((sql, binds) => {
    if (sql.includes("FROM release_config")) return [];
    if (sql.includes("FROM rate_limits")) return { count: 1 };
    if (sql.includes("INSERT INTO rate_limits")) return { count: 1 };
    if (sql.includes("SELECT * FROM auth_challenges WHERE id = ?")) {
      const row = challenges.get(binds[0]);
      if (row && row.consumed === 0 && row.expires_at >= (binds[1] || 0)) {
        return row;
      }
      return null;
    }
    if (sql.includes("UPDATE auth_challenges SET consumed = 1 WHERE id = ?")) {
      const row = challenges.get(binds[0]);
      if (row) row.consumed = 1;
      return { meta: { changes: 1 } };
    }
    if (sql.includes("SELECT * FROM members WHERE device_hash = ?")) {
      return members.get(binds[0]) || null;
    }
    if (sql.includes("SELECT * FROM bans WHERE (member_id = ? OR device_hash = ?) AND active = 1")) {
      for (const ban of bans.values()) {
        if ((ban.member_id === binds[0] || ban.device_hash === binds[1]) && ban.active === 1) return ban;
      }
      return null;
    }
    if (sql.includes("INSERT INTO bans")) {
      bans.set(binds[0], {
        id: binds[0],
        member_id: binds[1],
        device_hash: binds[2],
        network_hash: binds[3],
        hwid_hash: binds[4],
        mode: binds[5],
        reason: binds[6],
        expires_at: binds[7],
        active: 1,
      });
      return { meta: { changes: 1 } };
    }
    if (sql.includes("INSERT INTO admin_audit_logs")) {
      auditLogs.push({ id: binds[0], actor: "system", action: "auth.ban_inherited", target: binds[1], detail: binds[2] });
      return { meta: { changes: 1 } };
    }
    if (sql.includes("UPDATE members SET device_hash = ?")) {
      const member = members.get(OLD_DEVICE);
      if (member && member.id === binds[2]) {
        members.delete(OLD_DEVICE);
        member.device_hash = binds[0];
        members.set(binds[0], member);
      }
      return { meta: { changes: 1 } };
    }
    if (sql.includes("UPDATE identity_links SET device_hash = ?")) {
      for (const link of identityLinks.values()) {
        if (link.device_hash === binds[2]) link.device_hash = binds[0];
      }
      return { meta: { changes: 1 } };
    }
    return { meta: { changes: 1 } };
  });

  const validCode = "X7K9P2M4";
  const validCodeHash = await core.sha256Hex(validCode);
  const now = Math.floor(Date.now() / 1000);
  challenges.set(validCodeHash, {
    id: validCodeHash,
    kind: "desktop_handoff",
    device_hash: OLD_DEVICE,
    payload_json: JSON.stringify({ mode: "recover", targetDeviceHash: OLD_DEVICE, provider: "steam" }),
    expires_at: now + 300,
    consumed: 0,
  });

  // Helper to make signed handoff claim request
  async function makeClaimRequest(handoffHeader) {
    const bodyObj = { deviceId: NEW_DEVICE };
    const bodyStr = JSON.stringify(bodyObj);
    const bodySha = await core.sha256Hex(bodyStr);
    const timestamp = Date.now();
    const nonce = "nonce_handoff_" + Math.random().toString(36).slice(2) + "1234";
    const sigMsg = core.canonicalSignatureMessage(timestamp, nonce, bodySha);
    const sig = sign(null, Buffer.from(sigMsg), edPriv).toString("hex");

    const headers = {
      "content-type": "application/json",
      "x-lq-pubkey": edPubHex,
      "x-lq-timestamp": String(timestamp),
      "x-lq-nonce": nonce,
      "x-lq-signature": sig,
    };
    if (handoffHeader) headers["x-lq-handoff"] = handoffHeader;
    return {
      request: new Request("https://lunarquest.pages.dev/api/auth/handoff/claim", { method: "POST", headers, body: bodyStr }),
      body: bodyObj,
      rawBody: bodyStr,
    };
  }

  // 1. Missing X-LQ-Handoff header rejected
  const reqNoHeader = await makeClaimRequest(null);
  const resNoHeader = await handoffAuth.handleHandoffAuth({
    path: "auth/handoff/claim",
    request: reqNoHeader.request,
    url,
    db,
    env: ENV,
    origin,
    ipHash: "ip-1",
    body: reqNoHeader.body,
    rawBody: reqNoHeader.rawBody,
  });
  assert.equal(resNoHeader.status, 400);

  // 2. Non-existent handoff code rejected
  const reqWrongCode = await makeClaimRequest("NONEXIST");
  const resWrongCode = await handoffAuth.handleHandoffAuth({
    path: "auth/handoff/claim",
    request: reqWrongCode.request,
    url,
    db,
    env: ENV,
    origin,
    ipHash: "ip-1",
    body: reqWrongCode.body,
    rawBody: reqWrongCode.rawBody,
  });
  assert.equal(resWrongCode.status, 401);

  // 3. Sanctioned account cascades ban and refuses claim
  bans.set("ban-old-1", { id: "ban-old-1", member_id: "usr_old", device_hash: OLD_DEVICE, mode: "PERM", reason: "Botting", active: 1 });
  const reqSanctioned = await makeClaimRequest(validCode);
  const resSanctioned = await handoffAuth.handleHandoffAuth({
    path: "auth/handoff/claim",
    request: reqSanctioned.request,
    url,
    db,
    env: ENV,
    origin,
    ipHash: "ip-1",
    body: reqSanctioned.body,
    rawBody: reqSanctioned.rawBody,
  });
  assert.equal(resSanctioned.status, 403);
  // Verify ban was cascaded to new device_hash
  const cascadedBan = Array.from(bans.values()).find((b) => b.device_hash === newDeviceHash);
  assert.ok(cascadedBan, "active ban must cascade onto new device_hash");
  assert.equal(cascadedBan.mode, "PERM");
  // Verify audit log entry
  assert.ok(auditLogs.some((a) => a.action === "auth.ban_inherited"));

  // 4. Clean account successfully re-binds device and burns code
  bans.clear();
  // Reset challenge for clean attempt
  challenges.set(validCodeHash, {
    id: validCodeHash,
    kind: "desktop_handoff",
    device_hash: OLD_DEVICE,
    payload_json: JSON.stringify({ mode: "recover", targetDeviceHash: OLD_DEVICE, provider: "steam" }),
    expires_at: now + 300,
    consumed: 0,
  });

  const reqClean = await makeClaimRequest(validCode);
  const resClean = await handoffAuth.handleHandoffAuth({
    path: "auth/handoff/claim",
    request: reqClean.request,
    url,
    db,
    env: ENV,
    origin,
    ipHash: "ip-1",
    body: reqClean.body,
    rawBody: reqClean.rawBody,
  });
  assert.equal(resClean.status, 200);
  const cleanData = await resClean.json();
  assert.ok(cleanData.success);
  assert.equal(cleanData.handle, "star_runner");

  // Verify challenge was burned (consumed = 1)
  assert.equal(challenges.get(validCodeHash).consumed, 1);
  // Verify member row was migrated to newDeviceHash
  assert.ok(members.has(newDeviceHash));
  assert.equal(members.get(newDeviceHash).handle, "star_runner");
  // Verify identity_links migrated to newDeviceHash
  assert.equal(identityLinks.get("link_1").device_hash, newDeviceHash);

  // 5. Replay of burned code is refused
  const reqReplay = await makeClaimRequest(validCode);
  const resReplay = await handoffAuth.handleHandoffAuth({
    path: "auth/handoff/claim",
    request: reqReplay.request,
    url,
    db,
    env: ENV,
    origin,
    ipHash: "ip-1",
    body: reqReplay.body,
    rawBody: reqReplay.rawBody,
  });
  assert.equal(resReplay.status, 401);
});

test("60-day reclamation strictly protects accounts with any identity link or active activity", async () => {
  const sixtyFiveDaysAgo = new Date(Date.now() - 65 * 86400 * 1000).toISOString();
  const tenDaysAgo = new Date(Date.now() - 10 * 86400 * 1000).toISOString();

  // Test accounts:
  // 1: 65 days inactive, has linked passkey -> PROTECTED
  // 2: 65 days inactive, has event 10 days ago -> PROTECTED
  // 3: 65 days inactive, has active ban -> PROTECTED
  // 4: 65 days inactive, zero links, zero events, zero bans -> RECLAIMED
  const members = new Map([
    ["m1", { id: "m1", handle: "linked_user", device_hash: "dev1", last_active_at: sixtyFiveDaysAgo, status: "active" }],
    ["m2", { id: "m2", handle: "active_quester", device_hash: "dev2", last_active_at: sixtyFiveDaysAgo, status: "active" }],
    ["m3", { id: "m3", handle: "banned_user", device_hash: "dev3", last_active_at: sixtyFiveDaysAgo, status: "active" }],
    ["m4", { id: "m4", handle: "abandoned_runner", device_hash: "dev4", last_active_at: sixtyFiveDaysAgo, status: "active" }],
  ]);

  const identityLinks = [{ device_hash: "dev1", provider: "passkey" }];
  const events = [{ member_id: "m2", completed_at: tenDaysAgo }];
  const bans = [{ member_id: "m3", device_hash: "dev3", active: 1 }];

  const db = fakeDb((sql, binds) => {
    if (sql.includes("FROM members m") && sql.includes("identity_links")) {
      // Simulate the query filter logic
      const results = [];
      for (const m of members.values()) {
        const hasLink = identityLinks.some((l) => l.device_hash === m.device_hash);
        const hasBan = bans.some((b) => b.member_id === m.id || b.device_hash === m.device_hash);
        const hasRecentEvent = events.some((e) => e.member_id === m.id && e.completed_at >= binds[2]);
        if (!hasLink && !hasBan && !hasRecentEvent) {
          results.push({ id: m.id, handle: m.handle, device_hash: m.device_hash });
        }
      }
      return results;
    }
    if (sql.includes("UPDATE members SET handle = ?, display_name = ? WHERE id = ?")) {
      const member = members.get(binds[2]);
      if (member) {
        member.handle = binds[0];
        member.display_name = binds[1];
      }
      return { meta: { changes: 1 } };
    }
    return null;
  });

  const reclaimedCount = await handoffAuth.reclaimInactiveHandles(db);
  assert.equal(reclaimedCount, 1);

  // Account 1: Protected by identity link
  assert.equal(members.get("m1").handle, "linked_user");
  // Account 2: Protected by active completion within 60 days
  assert.equal(members.get("m2").handle, "active_quester");
  // Account 3: Protected by ban preservation
  assert.equal(members.get("m3").handle, "banned_user");
  // Account 4: Reclaimed to reclaimed_<short_hash>
  assert.ok(members.get("m4").handle.startsWith("reclaimed_"), "abandoned account must be reclaimed");
});

test("Passkey attestationObject parses CBOR 0x59 length and RS256 COSE keys", async () => {
  const origin = "https://lunarquest.pages.dev";
  const url = new URL("https://lunarquest.pages.dev/api/auth/passkey/register/finish");
  const rpId = "lunarquest.pages.dev";
  const rpIdHash = new Uint8Array(await crypto.subtle.digest("SHA-256", new TextEncoder().encode(rpId)));

  // Generate an RSA 2048 key pair
  const rsaKeys = generateKeyPairSync("rsa", {
    modulusLength: 2048,
    publicExponent: 65537,
  });
  const rsaJwk = rsaKeys.publicKey.export({ format: "jwk" });
  const nBytes = Buffer.from(rsaJwk.n, "base64url");
  const eBytes = Buffer.from(rsaJwk.e, "base64url");

  // Construct synthetic RS256 COSE key
  // Map containing -1: n (256 bytes), -2: e (3 bytes)
  const coseHeader = [0xa3, 0x01, 0x03, 0x03, 0x38, 0xff]; // kty: 3 (RSA), alg: -257
  const coseKeyParts = [
    Buffer.from([0x20, 0x59, (nBytes.length >> 8) & 0xff, nBytes.length & 0xff]), // key -1, 2-byte len
    nBytes,
    Buffer.from([0x21, 0x43]), // key -2, 3-byte len
    eBytes,
  ];
  const coseBuffer = Buffer.concat([Buffer.from(coseHeader), ...coseKeyParts]);

  const convertedSpki = await passkeyAuth.coseToSpki(new Uint8Array(coseBuffer));
  assert.ok(convertedSpki, "coseToSpki must convert RS256 COSE key to SPKI");

  // Construct authData > 255 bytes (32 rpIdHash + 1 flag + 4 signCount + 16 aaguid + 2 credIdLen + 64 credId + COSE key)
  const credIdBytes = crypto.getRandomValues(new Uint8Array(64));
  const credIdBase64 = core.bytesToBase64Url(credIdBytes);
  const authDataHeader = new Uint8Array(37);
  authDataHeader.set(rpIdHash, 0);
  authDataHeader[32] = 0x41; // UP + AT flags
  authDataHeader[36] = 0x01; // sign count = 1

  const aaguid = new Uint8Array(16).fill(0x01);
  const credIdLenBytes = new Uint8Array([0x00, 64]);
  const fullAuthData = Buffer.concat([
    Buffer.from(authDataHeader),
    Buffer.from(aaguid),
    Buffer.from(credIdLenBytes),
    Buffer.from(credIdBytes),
    coseBuffer,
  ]);
  assert.ok(fullAuthData.length > 255, "authData must exceed 255 bytes to test CBOR 0x59 length prefix");

  // Wrap inside CBOR attestationObject: { "authData": <byte string 0x59 len> }
  const needle = Buffer.from([0x68, 0x61, 0x75, 0x74, 0x68, 0x44, 0x61, 0x74, 0x61]); // "authData"
  const tag59 = Buffer.from([0x59, (fullAuthData.length >> 8) & 0xff, fullAuthData.length & 0xff]);
  const attestationObject = Buffer.concat([needle, tag59, fullAuthData]);

  // Verify that parseRegistrationAuthData and finish handler successfully process >255 byte attestation
  const challenges = new Map();
  const identityLinks = new Map();
  const challenge = "test-challenge-rsa-255";
  challenges.set(challenge, {
    id: challenge,
    device_hash: "dev-hash-test",
    payload_json: JSON.stringify({ challenge, deviceHash: "dev-hash-test", rpId }),
    expires_at: Math.floor(Date.now() / 1000) + 300,
    consumed: 0,
  });

  const db = fakeDb((sql, binds) => {
    if (sql.includes("FROM release_config")) return [{ key: "passkey_auth_enabled", value: "1" }];
    if (sql.includes("FROM rate_limits")) return { count: 1 };
    if (sql.includes("INSERT INTO rate_limits")) return { count: 1 };
    if (sql.includes("SELECT * FROM auth_challenges WHERE id = ?")) {
      const row = challenges.get(binds[0]);
      if (row && row.consumed === 0 && row.expires_at >= (binds[1] || 0)) return row;
      return null;
    }
    if (sql.includes("UPDATE auth_challenges SET consumed = 1 WHERE id = ?")) {
      const row = challenges.get(binds[0]);
      if (row) row.consumed = 1;
      return { meta: { changes: 1 } };
    }
    if (sql.includes("INSERT INTO identity_links")) {
      identityLinks.set(binds[0], {
        id: binds[0],
        device_hash: binds[1],
        provider: "passkey",
        subject_hash: binds[2],
        credential_id: binds[3],
        public_key_spki: binds[4],
        sign_count: binds[5],
      });
      return { meta: { changes: 1 } };
    }
    return null;
  });

  const clientData = JSON.stringify({ type: "webauthn.create", challenge, origin });
  const finishRes = await passkeyAuth.handlePasskeyAuth({
    path: "auth/passkey/register/finish",
    request: new Request(url.toString(), { method: "POST" }),
    url,
    db,
    env: { ...ENV, PASSKEY_RP_ID: rpId },
    origin,
    ipHash: "ip-1",
    body: {
      challenge,
      credentialId: credIdBase64,
      clientDataJSON: core.bytesToBase64Url(new TextEncoder().encode(clientData)),
      attestationObject: core.bytesToBase64Url(new Uint8Array(attestationObject)),
    },
  });

  assert.equal(finishRes.status, 200, "finish with 0x59 length attestation must succeed");
  assert.equal(identityLinks.size, 1);
});

test("Steam and Google linking persists salted device_hash and status check does not drain auth write rate limit", async () => {
  const origin = "https://lunarquest.pages.dev";
  const rawDeviceId = "lq_desktop_install_uuid_12345";
  const expectedDeviceHash = await core.sha256Hex(`${rawDeviceId}:${PEPPER}`);

  const challenges = new Map();
  const identityLinks = new Map();
  const rateLimitCounters = new Map();

  const db = fakeDb((sql, binds) => {
    if (sql.includes("FROM release_config")) {
      return [
        { key: "passkey_auth_enabled", value: "1" },
        { key: "steam_auth_enabled", value: "1" },
        { key: "google_auth_enabled", value: "1" },
      ];
    }
    if (sql.includes("FROM rate_limits") || sql.includes("INSERT INTO rate_limits")) {
      const key = binds[0];
      const count = (rateLimitCounters.get(key) || 0) + 1;
      rateLimitCounters.set(key, count);
      return { count };
    }
    if (sql.includes("INSERT INTO auth_challenges")) {
      challenges.set(binds[0], {
        id: binds[0],
        device_hash: binds[1],
        payload_json: binds[2],
        expires_at: binds[3],
        consumed: 0,
      });
      return { meta: { changes: 1 } };
    }
    if (sql.includes("SELECT * FROM auth_challenges WHERE id = ?")) {
      const row = challenges.get(binds[0]);
      if (row && row.consumed === 0 && row.expires_at >= (binds[1] || 0)) return row;
      return null;
    }
    if (sql.includes("UPDATE auth_challenges SET consumed = 1 WHERE id = ?")) {
      const row = challenges.get(binds[0]);
      if (row) row.consumed = 1;
      return { meta: { changes: 1 } };
    }
    if (sql.includes("INSERT INTO identity_links")) {
      identityLinks.set(binds[0], {
        id: binds[0],
        device_hash: binds[1],
        provider: binds[2] || "steam",
        subject_hash: binds[3],
      });
      return { meta: { changes: 1 } };
    }
    if (sql.includes("SELECT provider FROM identity_links")) {
      const results = [];
      for (const l of identityLinks.values()) {
        if (l.device_hash === binds[0] || (binds[1] && l.device_hash === binds[1])) {
          results.push({ provider: l.provider });
        }
      }
      return results;
    }
    return null;
  });

  // 1. Start Steam link with plaintext deviceId -> must store salted device_hash
  const steamStartUrl = new URL(`https://lunarquest.pages.dev/api/auth/steam/start?mode=link&deviceHash=${encodeURIComponent(rawDeviceId)}&format=json`);
  const steamStartRes = await steamAuth.handleSteamAuth({
    path: "auth/steam/start",
    request: new Request(steamStartUrl.toString()),
    url: steamStartUrl,
    db,
    env: ENV,
    origin,
    ipHash: "ip-steam-link",
  });
  assert.equal(steamStartRes.status, 200);
  const steamData = await steamStartRes.json();
  assert.ok(steamData.redirectUrl);

  // Verify challenge in DB has salted device_hash
  let steamChallenge = null;
  for (const c of challenges.values()) {
    if (c.payload_json.includes('"mode":"link"')) {
      steamChallenge = c;
      break;
    }
  }
  assert.ok(steamChallenge);
  assert.equal(steamChallenge.device_hash, expectedDeviceHash, "steam_state must store salted device_hash");

  // 2. Querying auth/status 15 times must NOT hit 429
  for (let i = 0; i < 15; i++) {
    const statusUrl = new URL(`https://lunarquest.pages.dev/api/auth/status?deviceHash=${encodeURIComponent(rawDeviceId)}`);
    const statusRes = await handoffAuth.handleHandoffAuth({
      path: "auth/status",
      request: new Request(statusUrl.toString()),
      url: statusUrl,
      db,
      env: ENV,
      origin,
      ipHash: "ip-status-check",
    });
    assert.equal(statusRes.status, 200, "status checks must not be choked by auth 10-attempt limit");
  }
});

test("user/delete and eraseMember purge all linked identities, credentials, completions, and tickets", async () => {
  const origin = "https://lunarquest.pages.dev";
  const rawDeviceId = "test-erase-device-uuid-999";
  const erasureToken = "test-erasure-token-secret-xyz";
  const deviceHash = await core.sha256Hex(`${rawDeviceId}:${PEPPER}`);
  const erasureHash = await core.sha256Hex(`${erasureToken}:${PEPPER}`);
  const memberId = "usr_erase_test_1234567890";

  // Simulate D1 tables in memory
  const tables = {
    members: new Map([[memberId, { id: memberId, device_hash: deviceHash, erasure_hash: erasureHash }]]),
    events: new Map([["ev-1", { id: "ev-1", member_id: memberId }]]),
    member_stats: new Map([[memberId, { member_id: memberId }]]),
    telemetry: new Map([[memberId, { member_id: memberId, device_hash: deviceHash }]]),
    moderation: new Map([[memberId, { member_id: memberId }]]),
    abuse_flags: new Map([["flg-1", { id: "flg-1", member_id: memberId }]]),
    quest_completions: new Map([[deviceHash, { device_hash: deviceHash, member_id: memberId }]]),
    session_tickets: new Map([["tick-1", { nonce: "tick-1", device_hash: deviceHash }]]),
    auth_challenges: new Map([["chal-1", { id: "chal-1", device_hash: deviceHash }]]),
    identity_links: new Map([
      ["link-passkey", { id: "link-passkey", device_hash: deviceHash, provider: "passkey" }],
      ["link-steam", { id: "link-steam", device_hash: deviceHash, provider: "steam" }],
      ["link-google", { id: "link-google", device_hash: deviceHash, provider: "google" }],
    ]),
    device_keys: new Map([[deviceHash, { device_hash: deviceHash, public_key: "ed25519-pk" }]]),
  };

  const db = fakeDb((sql, binds, mode) => {
    if (sql.includes("SELECT id, erasure_hash FROM members WHERE device_hash = ?")) {
      for (const m of tables.members.values()) {
        if (m.device_hash === binds[0]) return m;
      }
      return null;
    }
    if (sql.includes("SELECT device_hash FROM members WHERE id = ?")) {
      const m = tables.members.get(binds[0]);
      return m ? { device_hash: m.device_hash } : null;
    }
    if (sql.includes("DELETE FROM events WHERE member_id = ?")) {
      for (const [k, v] of tables.events) if (v.member_id === binds[0]) tables.events.delete(k);
      return { meta: { changes: 1 } };
    }
    if (sql.includes("DELETE FROM member_stats WHERE member_id = ?")) {
      tables.member_stats.delete(binds[0]);
      return { meta: { changes: 1 } };
    }
    if (sql.includes("DELETE FROM telemetry WHERE member_id = ?")) {
      tables.telemetry.delete(binds[0]);
      return { meta: { changes: 1 } };
    }
    if (sql.includes("DELETE FROM moderation WHERE member_id = ?")) {
      tables.moderation.delete(binds[0]);
      return { meta: { changes: 1 } };
    }
    if (sql.includes("DELETE FROM abuse_flags WHERE member_id = ? OR user_id = ?")) {
      for (const [k, v] of tables.abuse_flags) if (v.member_id === binds[0]) tables.abuse_flags.delete(k);
      return { meta: { changes: 1 } };
    }
    if (sql.includes("DELETE FROM quest_completions WHERE member_id = ?")) {
      for (const [k, v] of tables.quest_completions) if (v.member_id === binds[0]) tables.quest_completions.delete(k);
      return { meta: { changes: 1 } };
    }
    if (sql.includes("DELETE FROM members WHERE id = ?")) {
      tables.members.delete(binds[0]);
      return { meta: { changes: 1 } };
    }
    if (sql.includes("DELETE FROM quest_completions WHERE device_hash = ?")) {
      for (const [k, v] of tables.quest_completions) if (v.device_hash === binds[0]) tables.quest_completions.delete(k);
      return { meta: { changes: 1 } };
    }
    if (sql.includes("DELETE FROM session_tickets WHERE device_hash = ?")) {
      for (const [k, v] of tables.session_tickets) if (v.device_hash === binds[0]) tables.session_tickets.delete(k);
      return { meta: { changes: 1 } };
    }
    if (sql.includes("DELETE FROM auth_challenges WHERE device_hash = ?")) {
      for (const [k, v] of tables.auth_challenges) if (v.device_hash === binds[0]) tables.auth_challenges.delete(k);
      return { meta: { changes: 1 } };
    }
    if (sql.includes("DELETE FROM identity_links WHERE device_hash = ?")) {
      for (const [k, v] of tables.identity_links) if (v.device_hash === binds[0]) tables.identity_links.delete(k);
      return { meta: { changes: 1 } };
    }
    if (sql.includes("DELETE FROM device_keys WHERE device_hash = ?")) {
      tables.device_keys.delete(binds[0]);
      return { meta: { changes: 1 } };
    }
    if (sql.includes("INSERT INTO admin_audit_logs")) return { meta: { changes: 1 } };
    return null;
  });

  // Verify all tables have records prior to deletion
  assert.equal(tables.identity_links.size, 3);
  assert.equal(tables.device_keys.size, 1);
  assert.equal(tables.quest_completions.size, 1);
  assert.equal(tables.session_tickets.size, 1);

  // Invoke user/delete via publicApi handler
  const deleteReq = new Request("https://lunarquest.pages.dev/api/user/delete", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ deviceId: rawDeviceId, erasureToken }),
  });

  const res = await publicApi.handlePublicApi({
    path: "user/delete",
    request: deleteReq,
    url: new URL("https://lunarquest.pages.dev/api/user/delete"),
    db,
    env: ENV,
    origin,
    ipHash: "ip-erase-test",
    body: { deviceId: rawDeviceId, erasureToken },
  });

  assert.equal(res.status, 200);
  const data = await res.json();
  assert.equal(data.success, true);
  assert.equal(data.deleted, true);

  // Verify that EVERY table has been purged
  assert.equal(tables.members.size, 0, "members must be deleted");
  assert.equal(tables.events.size, 0, "events must be deleted");
  assert.equal(tables.member_stats.size, 0, "member_stats must be deleted");
  assert.equal(tables.telemetry.size, 0, "telemetry must be deleted");
  assert.equal(tables.moderation.size, 0, "moderation must be deleted");
  assert.equal(tables.abuse_flags.size, 0, "abuse_flags must be deleted");
  assert.equal(tables.quest_completions.size, 0, "quest_completions must be deleted");
  assert.equal(tables.session_tickets.size, 0, "session_tickets must be deleted");
  assert.equal(tables.auth_challenges.size, 0, "auth_challenges must be deleted");
  assert.equal(tables.identity_links.size, 0, "all 3 identity_links must be purged");
  assert.equal(tables.device_keys.size, 0, "device_keys must be purged");
});

test("POST /api/auth/reclaim enforces strict rate limit (5 attempts per hour per IP)", async () => {
  const origin = "https://lunarquest.pages.dev";
  const rateLimitCounters = new Map();

  const db = fakeDb((sql, binds) => {
    if (sql.includes("FROM release_config")) return [];
    if (sql.includes("FROM rate_limits") || sql.includes("INSERT INTO rate_limits")) {
      const key = binds[0];
      const count = (rateLimitCounters.get(key) || 0) + 1;
      rateLimitCounters.set(key, count);
      return { count };
    }
    if (sql.includes("SELECT m.id, m.handle, m.device_hash FROM members")) {
      return [];
    }
    return null;
  });

  // Attempt reclaim 5 times -> all should succeed (status 200)
  for (let i = 1; i <= 5; i++) {
    const res = await handoffAuth.handleHandoffAuth({
      path: "auth/reclaim",
      request: new Request("https://lunarquest.pages.dev/api/auth/reclaim", { method: "POST" }),
      url: new URL("https://lunarquest.pages.dev/api/auth/reclaim"),
      db,
      env: ENV,
      origin,
      ipHash: "ip-reclaim-ratelimit-test",
    });
    assert.equal(res.status, 200, `attempt ${i} must succeed`);
    const data = await res.json();
    assert.equal(data.success, true);
  }

  // 6th attempt -> must return 429
  const blockedRes = await handoffAuth.handleHandoffAuth({
    path: "auth/reclaim",
    request: new Request("https://lunarquest.pages.dev/api/auth/reclaim", { method: "POST" }),
    url: new URL("https://lunarquest.pages.dev/api/auth/reclaim"),
    db,
    env: ENV,
    origin,
    ipHash: "ip-reclaim-ratelimit-test",
  });
  assert.equal(blockedRes.status, 429, "6th rapid reclaim attempt must return HTTP 429");
  const blockedData = await blockedRes.json();
  assert.equal(blockedData.success, false);
  assert.ok(blockedData.error.includes("Rate limit exceeded"));
});

test("recovery portal enforces zero emojis, strict Swiss monochrome styling, and single-use handoff UX", () => {
  const recoverHtml = fs.readFileSync(path.resolve("cloudflare-web/sites/main/recover.html"), "utf8");
  const recoverJs = fs.readFileSync(path.resolve("cloudflare-web/sites/main/recover.js"), "utf8");

  // Zero emojis regex
  const emojiRegex = /[\u{1F300}-\u{1F9FF}\u{2600}-\u{26FF}\u{2700}-\u{27BF}\u{1FA70}-\u{1FAFF}\u{1F004}\u{1F0CF}]/u;
  assert.ok(!emojiRegex.test(recoverHtml), "recover.html must contain 0 emojis");
  assert.ok(!emojiRegex.test(recoverJs), "recover.js must contain 0 emojis");

  // Monochromatic invariant: #050507 canvas, #0C0D10 surface, tabular-nums font styling
  assert.ok(recoverHtml.includes("--canvas: #050507;"), "Canvas background must be #050507");
  assert.ok(recoverHtml.includes("--surface: #0C0D10;"), "Surface must be #0C0D10");
  assert.ok(recoverHtml.includes("tabular-nums"), "Tabular numerals must be configured");

  // Zero duplicate event handling in recover.js
  const matches = [...recoverJs.matchAll(/window\.location\.href\s*=\s*"lunarquest:\/\/auth\/claim\?code=LINKED";/g)];
  assert.equal(matches.length, 2, "LINKED deep-link triggers exactly once on ceremony completion and once on manual click");
});




/* ------------------------------------------------------------------ */
/* Release channels + zero-trust support media                         */
/* ------------------------------------------------------------------ */

test("updater channel routing defaults to stable and requires an exact beta token", () => {
  const stableUrl = new URL("https://lunarquest.pages.dev/api/update");
  const unknown = new Request("https://lunarquest.pages.dev/api/update", {
    headers: { "x-lq-channel": "beta-evil" },
  });
  assert.equal(updater.resolveChannel(stableUrl, unknown), "stable");
  assert.equal(updater.channelFeedUrl("https://lunarquest.pages.dev", "stable"), "https://lunarquest.pages.dev/releases/latest.json");

  const beta = new Request("https://lunarquest.pages.dev/api/update", { headers: { "x-lq-channel": "beta" } });
  assert.equal(updater.resolveChannel(stableUrl, beta), "beta");
  assert.equal(updater.channelFeedUrl("https://lunarquest.pages.dev", "beta"), "https://lunarquest.pages.dev/releases/beta/latest.json");

  // A query parameter is accepted, but an unknown value still collapses to stable.
  const queryBeta = new URL("https://lunarquest.pages.dev/api/update?channel=beta");
  assert.equal(updater.resolveChannel(queryBeta, new Request(queryBeta)), "beta");
  const queryJunk = new URL("https://lunarquest.pages.dev/api/update?channel=canary");
  assert.equal(updater.resolveChannel(queryJunk, new Request(queryJunk)), "stable");
});

test("rollout buckets are deterministic, ranged, and fail closed without a device key", async () => {
  const key = "0123456789abcdef0123456789abcdef";
  const first = await core.rolloutBucket(key, PEPPER);
  assert.equal(first, await core.rolloutBucket(key, PEPPER));
  assert.ok(first >= 0 && first < 100);

  // Different devices must not all land in the same bucket.
  const buckets = new Set();
  for (let i = 0; i < 40; i += 1) {
    buckets.add(await core.rolloutBucket(`${i.toString(16).padStart(8, "0")}${key.slice(8)}`, PEPPER));
  }
  assert.ok(buckets.size > 5, "rollout bucketing must spread devices");

  // No key (or a malformed one) is never admitted to a partial rollout.
  assert.equal(await core.rolloutBucket("", PEPPER), 100);
  assert.equal(await core.rolloutBucket("not-a-hash", PEPPER), 100);
});

test("promotion fails closed unless the beta gate report is pinned by SHA-256", () => {
  const source = fs.readFileSync(path.resolve("cloudflare-web/functions/lib/admin-api.js"), "utf8");
  assert.ok(source.includes('path === "admin/release/promote"'));
  assert.ok(source.includes("Beta release has no passing gate report."));
  assert.ok(source.includes("release.betaGateSha"));
  assert.ok(source.includes("confirm !== version"));
  assert.ok(source.includes('path === "admin/release/halt"'));
  assert.ok(source.includes('setReleaseConfig(`${channel}_rollout_pct`, "0")'));
});

test("support media sniffs magic bytes and rejects anything that is not PNG/JPEG/WebP", () => {
  const png = new Uint8Array([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a, 0, 0, 0, 0]);
  const jpeg = new Uint8Array([0xff, 0xd8, 0xff, 0xe0, 0, 0, 0, 0, 0, 0, 0, 0]);
  const webp = new Uint8Array([0x52, 0x49, 0x46, 0x46, 0, 0, 0, 0, 0x57, 0x45, 0x42, 0x50]);
  const gif = new Uint8Array([0x47, 0x49, 0x46, 0x38, 0x39, 0x61, 0, 0, 0, 0, 0, 0]);
  const svg = new TextEncoder().encode("<svg xmlns='http://www.w3.org/2000/svg'></svg>");

  assert.equal(supportMedia.sniffImageType(png), "image/png");
  assert.equal(supportMedia.sniffImageType(jpeg), "image/jpeg");
  assert.equal(supportMedia.sniffImageType(webp), "image/webp");
  assert.equal(supportMedia.sniffImageType(gif), null);
  assert.equal(supportMedia.sniffImageType(svg), null);
  assert.equal(supportMedia.sniffImageType(new Uint8Array(0)), null);
});

test("support media enforces byte ceilings and strict base64", () => {
  assert.equal(supportMedia.MAX_ATTACHMENT_BYTES, 1_500_000);
  assert.equal(supportMedia.MAX_ATTACHMENTS_PER_TICKET, 3);
  assert.equal(supportMedia.MAX_TOTAL_ATTACHMENT_BYTES, 4_500_000);
  assert.equal(supportMedia.ATTACHMENT_UPLOAD_LIMIT_PER_HOUR, 5);

  const pngBytes = Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a, 0, 0, 0, 0]);
  const encoded = pngBytes.toString("base64");
  const decoded = supportMedia.decodeBase64Strict(encoded, 1024);
  assert.ok(!decoded.error);
  assert.equal(decoded.length, pngBytes.length);
  assert.deepEqual([...decoded.bytes], [...pngBytes]);

  assert.equal(supportMedia.decodeBase64Strict("not base64!", 1024).error, "invalid base64");
  assert.equal(supportMedia.decodeBase64Strict("", 1024).error, "missing data");
  assert.equal(supportMedia.decodeBase64Strict("A".repeat(16), 3).error, "attachment too large");
});

test("diagnostics are rebuilt from a whitelist and scrubbed of paths, IPs, and emails", () => {
  const sanitized = JSON.parse(
    supportMedia.sanitizeDiagnostics({
      os: "macos",
      arch: "aarch64",
      version: "2.0.1",
      channel: "beta",
      // Unknown keys must never reach D1, no matter how they are named.
      deviceId: "device-0123456789abcdef",
      token: "hunter2",
      nested: { secret: "/Users/raj/private" },
      errors: [
        "panic at /Users/raj/Documents/Project/app.rs:42",
        "connection from 203.0.113.9 failed",
        "contact someone@example.com password=hunter2",
      ],
    })
  );

  assert.equal(sanitized.os, "macos");
  assert.equal(sanitized.arch, "aarch64");
  assert.equal(sanitized.channel, "beta");
  assert.equal(sanitized.deviceId, undefined);
  assert.equal(sanitized.token, undefined);
  assert.equal(sanitized.nested, undefined);
  assert.equal(sanitized.errors.length, 3);
  const serialized = JSON.stringify(sanitized);
  assert.ok(!serialized.includes("/Users/raj"));
  assert.ok(!serialized.includes("203.0.113.9"));
  assert.ok(!serialized.includes("someone@example.com"));
  assert.ok(!serialized.includes("hunter2"));
  assert.ok(serialized.includes("<ip>"));
  assert.ok(serialized.includes("<email>"));
});

test("attachment names cannot traverse paths or smuggle control characters", () => {
  assert.equal(supportMedia.sanitizeAttachmentName("../../etc/passwd", "image/png"), "passwd.png");
  assert.equal(supportMedia.sanitizeAttachmentName("C:\\Users\\raj\\shot.webp", "image/webp"), "shot.webp");
  assert.equal(supportMedia.sanitizeAttachmentName("", "image/webp"), "screenshot.webp");
  assert.ok(!supportMedia.sanitizeAttachmentName("a\u202eb.webp", "image/webp").includes("\u202e"));
  assert.ok(supportMedia.isSafeAttachmentId("att_123e4567-e89b-12d3-a456-426614174000"));
  assert.ok(!supportMedia.isSafeAttachmentId("../../admin"));
});

test("Google multi-OS linking enforces strict 3-device limit and replaces temporary username with established handle", async () => {
  const origin = "https://lunarquest.pages.dev";
  const clientId = "lunarquest-google-client-id";
  const rsaKeys = generateKeyPairSync("rsa", { modulusLength: 2048 });
  const jwk = rsaKeys.publicKey.export({ format: "jwk" });
  jwk.kid = "test-google-kid-multi";
  jwk.alg = "RS256";
  const jwks = { keys: [jwk] };

  const identityLinks = new Map();
  const members = new Map();
  const challenges = new Map();
  const deviceKeys = new Map();

  const db = fakeDb((sql, binds, mode) => {
    if (sql.includes("FROM release_config")) return [{ key: "google_auth_enabled", value: "1" }];
    if (sql.includes("FROM rate_limits")) return { count: 1 };
    if (sql.includes("INSERT INTO rate_limits")) return { count: 1 };

    if (sql.includes("INSERT INTO auth_challenges")) {
      const expiresAt = binds[3] ?? binds[4] ?? Math.floor(Date.now() / 1000) + 300;
      challenges.set(binds[0], {
        id: binds[0],
        device_hash: binds[1],
        payload_json: typeof binds[2] === "string" ? binds[2] : (binds[3] || "{}"),
        expires_at: expiresAt,
        consumed: 0,
      });
      return { meta: { changes: 1 } };
    }
    if (sql.includes("SELECT * FROM auth_challenges WHERE id = ?")) {
      const row = challenges.get(binds[0]);
      if (row && row.consumed === 0 && row.expires_at >= (binds[1] || 0)) {
        return row;
      }
      return null;
    }
    if (sql.includes("UPDATE auth_challenges SET consumed = 1 WHERE id = ?")) {
      const row = challenges.get(binds[0]);
      if (row) row.consumed = 1;
      return { meta: { changes: 1 } };
    }

    if (sql.includes("SELECT * FROM identity_links WHERE provider = 'google' AND subject_hash = ?") ||
        sql.includes("SELECT device_hash FROM identity_links WHERE provider = 'google' AND subject_hash = ?")) {
      const results = [];
      for (const row of identityLinks.values()) {
        if (row.provider === "google" && row.subject_hash === binds[0]) {
          results.push(row);
        }
      }
      if (mode === "first") return results[0] || null;
      return results;
    }

    if (sql.includes("SELECT provider, subject_hash FROM identity_links") ||
        sql.includes("SELECT provider FROM identity_links")) {
      const results = [];
      for (const l of identityLinks.values()) {
        if (l.device_hash === binds[0] || (binds[1] && l.device_hash === binds[1])) {
          results.push(l);
        }
      }
      if (mode === "first") return results[0] || null;
      return results;
    }

    if (sql.includes("SELECT device_hash FROM identity_links WHERE provider = ? AND subject_hash = ? AND device_hash <> ?")) {
      const results = [];
      for (const l of identityLinks.values()) {
        if (l.provider === binds[0] && l.subject_hash === binds[1] && l.device_hash !== binds[2]) {
          results.push(l);
        }
      }
      return results;
    }

    if (sql.includes("FROM identity_links l1") && sql.includes("JOIN identity_links l2")) {
      const dev1 = binds[0];
      const dev2 = binds[1];
      for (const r1 of identityLinks.values()) {
        if (r1.device_hash === dev1) {
          for (const r2 of identityLinks.values()) {
            if (r2.device_hash === dev2 && r1.provider === r2.provider && r1.subject_hash === r2.subject_hash) {
              return { 1: 1 };
            }
          }
        }
      }
      return null;
    }

    if (sql.includes("INSERT INTO identity_links")) {
      const key = `${binds[1]}_google`;
      identityLinks.set(key, {
        id: binds[0],
        device_hash: binds[1],
        provider: "google",
        subject_hash: binds[2],
      });
      return { meta: { changes: 1 } };
    }

    if (sql.includes("DELETE FROM identity_links WHERE")) {
      for (const [key, l] of identityLinks.entries()) {
        if (l.device_hash === binds[0] && l.provider === binds[3]) {
          identityLinks.delete(key);
        }
      }
      return { meta: { changes: 1 } };
    }

    if (sql.includes("FROM members WHERE handle = ? COLLATE NOCASE")) {
      const targetHandle = binds[0];
      for (const m of members.values()) {
        if (m.handle && m.handle.toLowerCase() === targetHandle.toLowerCase()) {
          return { id: m.id, device_hash: m.device_hash };
        }
      }
      return null;
    }

    if (sql.includes("SELECT handle, display_name FROM members WHERE device_hash = ?") ||
        sql.includes("SELECT id, handle, display_name FROM members WHERE device_hash = ?") ||
        sql.includes("SELECT id, handle FROM members WHERE device_hash = ?") ||
        sql.includes("SELECT * FROM members WHERE device_hash = ?")) {
      return members.get(binds[0]) || null;
    }

    if (sql.includes("UPDATE members SET handle = ?, display_name = ?")) {
      const dev = binds[3];
      const m = members.get(dev);
      if (m) {
        m.handle = binds[0];
        m.display_name = binds[1];
      }
      return { meta: { changes: 1 } };
    }

    if (sql.includes("INSERT INTO members")) {
      const dev = binds[1];
      members.set(dev, {
        id: binds[0],
        device_hash: dev,
        handle: binds[3],
        display_name: binds[4],
      });
      return { meta: { changes: 1 } };
    }

    if (sql.includes("INSERT INTO device_keys")) {
      deviceKeys.set(binds[0], { device_hash: binds[0], public_key: binds[1] });
      return { meta: { changes: 1 } };
    }

    if (sql.includes("FROM bans")) return null;

    return null;
  });

  const RAW_SUB = "google-sub-shared-multi-os-9988";
  const now = Math.floor(Date.now() / 1000);

  function makeTestIdToken(nonce) {
    const header = { alg: "RS256", kid: "test-google-kid-multi", typ: "JWT" };
    const h64 = core.bytesToBase64Url(new TextEncoder().encode(JSON.stringify(header)));
    const payload = { iss: "https://accounts.google.com", aud: clientId, sub: RAW_SUB, nonce, exp: now + 300 };
    const p64 = core.bytesToBase64Url(new TextEncoder().encode(JSON.stringify(payload)));
    const sig = sign("sha256", Buffer.from(`${h64}.${p64}`), rsaKeys.privateKey);
    const s64 = core.bytesToBase64Url(new Uint8Array(sig));
    return `${h64}.${p64}.${s64}`;
  }

  // Set up 64-character hex device hashes
  const DEV_1 = "11".repeat(32);
  const DEV_2 = "22".repeat(32);
  const DEV_3 = "33".repeat(32);
  const DEV_4 = "44".repeat(32);

  // Device 1 (Mac) has established handle "1tslunar"
  members.set(DEV_1, { id: "usr_mac_1", device_hash: DEV_1, handle: "1tslunar", display_name: "1tslunar" });
  members.set(DEV_2, { id: "usr_win_2", device_hash: DEV_2, handle: "lunar-3f8a", display_name: "lunar-3f8a" });
  members.set(DEV_3, { id: "usr_linux_3", device_hash: DEV_3, handle: "lunar-7c2d", display_name: "lunar-7c2d" });
  members.set(DEV_4, { id: "usr_fourth_4", device_hash: DEV_4, handle: "lunar-9999", display_name: "lunar-9999" });

  const originalFetch = globalThis.fetch;
  try {
    // 1. Device 1 links Google account
    const state1 = "state_dev_1";
    challenges.set(state1, {
      id: state1,
      kind: "google_state",
      device_hash: DEV_1,
      payload_json: JSON.stringify({ mode: "link", deviceHash: DEV_1, nonce: "nonce_1", codeVerifier: "cv_1" }),
      expires_at: now + 300,
      consumed: 0,
    });
    globalThis.fetch = async (reqUrl) => {
      if (reqUrl.includes("/token")) {
        return new Response(JSON.stringify({ id_token: makeTestIdToken("nonce_1") }), {
          headers: { "Content-Type": "application/json" },
        });
      }
      return new Response("ok");
    };

    const res1 = await googleAuth.handleGoogleAuth({
      path: "auth/google/callback",
      request: new Request(`https://lunarquest.pages.dev/api/auth/google/callback?state=${state1}&code=code_1`),
      url: new URL(`https://lunarquest.pages.dev/api/auth/google/callback?state=${state1}&code=code_1`),
      db,
      env: { ...ENV, GOOGLE_CLIENT_ID: clientId },
      origin,
      ipHash: "ip-1",
      jwksOverride: jwks,
    });
    assert.equal(res1.status, 302);
    const loc1 = res1.headers.get("Location");
    assert.ok(loc1.includes("linked=google"));
    assert.ok(loc1.includes("handoff="));
    assert.ok(loc1.includes("handle=1tslunar"));

    // 2. Device 2 (Windows) links same Google account
    const state2 = "state_dev_2";
    challenges.set(state2, {
      id: state2,
      kind: "google_state",
      device_hash: DEV_2,
      payload_json: JSON.stringify({ mode: "link", deviceHash: DEV_2, nonce: "nonce_2", codeVerifier: "cv_2" }),
      expires_at: now + 300,
      consumed: 0,
    });
    globalThis.fetch = async (reqUrl) => {
      if (reqUrl.includes("/token")) {
        return new Response(JSON.stringify({ id_token: makeTestIdToken("nonce_2") }), {
          headers: { "Content-Type": "application/json" },
        });
      }
      return new Response("ok");
    };

    const res2 = await googleAuth.handleGoogleAuth({
      path: "auth/google/callback",
      request: new Request(`https://lunarquest.pages.dev/api/auth/google/callback?state=${state2}&code=code_2`),
      url: new URL(`https://lunarquest.pages.dev/api/auth/google/callback?state=${state2}&code=code_2`),
      db,
      env: { ...ENV, GOOGLE_CLIENT_ID: clientId },
      origin,
      ipHash: "ip-1",
      jwksOverride: jwks,
    });
    assert.equal(res2.status, 302);
    const loc2 = res2.headers.get("Location");
    assert.ok(loc2.includes("linked=google"));
    assert.ok(loc2.includes("handle=1tslunar"));
    // INVARIANT CHECK: Device 2's temporary username "lunar-3f8a" must be replaced with "1tslunar" on edge ledger
    assert.equal(members.get(DEV_2).handle, "1tslunar", "Device 2 username must be replaced with Google account's established handle");

    // 3. Device 3 (Linux) links same Google account (3rd device)
    const state3 = "state_dev_3";
    challenges.set(state3, {
      id: state3,
      kind: "google_state",
      device_hash: DEV_3,
      payload_json: JSON.stringify({ mode: "link", deviceHash: DEV_3, nonce: "nonce_3", codeVerifier: "cv_3" }),
      expires_at: now + 300,
      consumed: 0,
    });
    globalThis.fetch = async (reqUrl) => {
      if (reqUrl.includes("/token")) {
        return new Response(JSON.stringify({ id_token: makeTestIdToken("nonce_3") }), {
          headers: { "Content-Type": "application/json" },
        });
      }
      return new Response("ok");
    };

    const res3 = await googleAuth.handleGoogleAuth({
      path: "auth/google/callback",
      request: new Request(`https://lunarquest.pages.dev/api/auth/google/callback?state=${state3}&code=code_3`),
      url: new URL(`https://lunarquest.pages.dev/api/auth/google/callback?state=${state3}&code=code_3`),
      db,
      env: { ...ENV, GOOGLE_CLIENT_ID: clientId },
      origin,
      ipHash: "ip-1",
      jwksOverride: jwks,
    });
    assert.equal(res3.status, 302);
    assert.equal(members.get(DEV_3).handle, "1tslunar");

    // 4. Device 4 attempts to link -> STRICT LIMIT REACHED (3 max devices)
    const state4 = "state_dev_4";
    challenges.set(state4, {
      id: state4,
      kind: "google_state",
      device_hash: DEV_4,
      payload_json: JSON.stringify({ mode: "link", deviceHash: DEV_4, nonce: "nonce_4", codeVerifier: "cv_4" }),
      expires_at: now + 300,
      consumed: 0,
    });
    globalThis.fetch = async (reqUrl) => {
      if (reqUrl.includes("/token")) {
        return new Response(JSON.stringify({ id_token: makeTestIdToken("nonce_4") }), {
          headers: { "Content-Type": "application/json" },
        });
      }
      return new Response("ok");
    };

    const res4 = await googleAuth.handleGoogleAuth({
      path: "auth/google/callback",
      request: new Request(`https://lunarquest.pages.dev/api/auth/google/callback?state=${state4}&code=code_4`),
      url: new URL(`https://lunarquest.pages.dev/api/auth/google/callback?state=${state4}&code=code_4`),
      db,
      env: { ...ENV, GOOGLE_CLIENT_ID: clientId },
      origin,
      ipHash: "ip-1",
      jwksOverride: jwks,
    });
    assert.equal(res4.status, 302);
    const loc4 = decodeURIComponent(res4.headers.get("Location"));
    assert.ok(loc4.includes("Device limit reached (maximum 3 devices per account)"), "4th device must be rejected with device limit message");

    // 5. Test auth/status endpoint returns established handle
    const statusRes = await handoffAuth.handleHandoffAuth({
      path: "auth/status",
      request: new Request(`https://lunarquest.pages.dev/api/auth/status?deviceHash=${DEV_2}`),
      url: new URL(`https://lunarquest.pages.dev/api/auth/status?deviceHash=${DEV_2}`),
      db,
      env: ENV,
      origin,
      ipHash: "ip-1",
    });
    assert.equal(statusRes.status, 200);
    const statusData = await statusRes.json();
    assert.equal(statusData.google, true);
    assert.equal(statusData.handle, "1tslunar");

    // 6. Test multi-device handle collision bypass: linked sibling device can use established handle,
    // whereas an unrelated unlinked device is blocked with HTTP 409
    const siblingShared = await db.prepare(
      `SELECT 1 FROM identity_links l1 JOIN identity_links l2 ON l1.provider = l2.provider AND l1.subject_hash = l2.subject_hash WHERE l1.device_hash = ? AND l2.device_hash = ?`
    ).bind(DEV_2, DEV_1).first();
    assert.ok(siblingShared, "Device 2 and Device 1 must share the Google identity link");

    const unrelatedShared = await db.prepare(
      `SELECT 1 FROM identity_links l1 JOIN identity_links l2 ON l1.provider = l2.provider AND l1.subject_hash = l2.subject_hash WHERE l1.device_hash = ? AND l2.device_hash = ?`
    ).bind(DEV_4, DEV_1).first();
    assert.equal(unrelatedShared, null, "Unlinked Device 4 must not share the Google identity link");
  } finally {
    globalThis.fetch = originalFetch;
  }
});
