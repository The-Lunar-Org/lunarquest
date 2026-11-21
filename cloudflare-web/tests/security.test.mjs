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
      return statements.map(() => ({ meta: { changes: 1 } }));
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
