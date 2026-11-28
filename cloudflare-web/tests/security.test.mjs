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
import { createHash, generateKeyPairSync, sign } from "node:crypto";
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
const adminAuth = await import(new URL("../functions/lib/admin-auth.js", import.meta.url).href);
const publicApi = await import(new URL("../functions/lib/public-api.js", import.meta.url).href);
const routerModule = await import(
  new URL("../functions/api/[[route]].js", import.meta.url).href
);
const { __securityInternals: edge } = routerModule;
const updateModule = await import(
  new URL("../functions/api/update.js", import.meta.url).href
);
const { __securityInternals: updater } = updateModule;
const supportMedia = await import(new URL("../functions/lib/support-media.js", import.meta.url).href);
const runtimeConfig = await import(new URL("../functions/lib/runtime-config.js", import.meta.url).href);
const supportPow = await import(new URL("../functions/lib/support-pow.js", import.meta.url).href);

const PEPPER = "test-pepper";
const ENV = { HASH_PEPPER: PEPPER };
const USER_ID = "usr_0123456789abcdef01234567";
const DEVICE_ID = "device-0123456789abcdef";
const DEVICE_HASH = await core.sha256Hex(`${DEVICE_ID}:${PEPPER}`);
const TEST_SIGNING_KEY = generateKeyPairSync("ed25519");
const TEST_PUBLIC_HEX = TEST_SIGNING_KEY.publicKey
  .export({ format: "der", type: "spki" })
  .subarray(-32)
  .toString("hex");
let testNonce = 0;

/** Produce a valid Ed25519 proof for the exact serialized body. */
async function signedHeaders(body) {
  const raw = typeof body === "string" ? body : JSON.stringify(body);
  const bodySha = await core.sha256Hex(raw);
  const timestamp = String(Date.now());
  const nonce = `test-nonce-${++testNonce}`;
  const message = core.canonicalSignatureMessage(timestamp, nonce, bodySha);
  const signature = sign(null, Buffer.from(message), TEST_SIGNING_KEY.privateKey).toString("hex");
  return {
    "x-lq-pubkey": TEST_PUBLIC_HEX,
    "x-lq-timestamp": timestamp,
    "x-lq-nonce": nonce,
    "x-lq-signature": signature,
  };
}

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
    clientVersion: "2.1.1",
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
/* Admin authentication boundary                                       */
/* ------------------------------------------------------------------ */

const ADMIN_ENV = {
  ...ENV,
  ADMIN_PASSWORD_HASH: "a".repeat(64),
  ADMIN_PASSWORD_SALT: "b".repeat(64),
  ADMIN_SESSION_SIGNING_KEY: "c".repeat(64),
  ADMIN_HOST: "lunarquest-admin.pages.dev",
};

test("a forged admin cookie cannot reach the admin API", async () => {
  const db = fakeDb(() => null);
  const env = { ...ADMIN_ENV, DB: db };
  for (const path of ["admin/overview", "admin/members", "admin/snapshot"]) {
    const req = new Request(`https://lunarquest-admin.pages.dev/api/${path}`, {
      headers: {
        cookie: `${adminAuth.ADMIN_SESSION_COOKIE}=forged`,
        origin: "https://lunarquest-admin.pages.dev",
      },
    });
    const response = await routerModule.onRequest({ request: req, env });
    assert.equal(response.status, 401, `${path} accepted a forged session cookie`);
  }
});

test("handleAdminApi refuses a direct call without a session", async () => {
  const response = await admin.handleAdminApi({
    path: "admin/overview",
    request: adminRequest("GET"),
    url: new URL("https://lunarquest-admin.pages.dev/api/admin/overview"),
    db: fakeDb(() => null),
    env: ENV,
    origin: "https://lunarquest-admin.pages.dev",
    ipHash: "hash",
  });
  assert.equal(response.status, 401);
});

test("a genuinely signed admin session still reaches the admin API", async () => {
  const ua = "lunarquest-test-agent";
  const req = new Request("https://lunarquest-admin.pages.dev/api/admin/overview", {
    headers: { "user-agent": ua, origin: "https://lunarquest-admin.pages.dev" },
  });
  const uaHash = await core.hashUa(req, ADMIN_ENV);
  const { token, nonce } = await adminAuth.createAdminSession(
    ADMIN_ENV.ADMIN_SESSION_SIGNING_KEY,
    uaHash,
    1
  );
  const now = new Date().toISOString();
  const db = fakeDb((sql) => {
    if (sql.includes("SELECT epoch FROM admin_session_state")) return { epoch: 1 };
    if (sql.includes("SELECT * FROM admin_sessions")) {
      return { id: nonce, ua_hash: uaHash, epoch: 1, created_at: now, last_seen: now, revoked: 0 };
    }
    return null;
  });
  const env = { ...ADMIN_ENV, DB: db };
  req.headers.set("cookie", `${adminAuth.ADMIN_SESSION_COOKIE}=${token}`);
  const response = await routerModule.onRequest({ request: req, env });
  assert.equal(response.status, 200);
});

/* ------------------------------------------------------------------ */
/* Legacy write-path parity                                            */
/* ------------------------------------------------------------------ */

test("legacy quest-complete requires a signature and a server session", async () => {
  const db = catalogDb();
  const body = await questBody();
  const base = {
    path: "telemetry/quest-complete",
    url: new URL("https://lunarquest.pages.dev/api/telemetry/quest-complete"),
    db,
    env: ENV,
    origin: "https://lunarquest.pages.dev",
    ipHash: "hash",
    body,
    rawBody: JSON.stringify(body),
  };

  const unsignedReq = new Request(base.url, {
    method: "POST",
    headers: { "content-type": "application/json" },
    body: JSON.stringify(body),
  });
  const unsigned = await publicApi.handlePublicApi({ ...base, request: unsignedReq });
  assert.equal(unsigned.status, 401);
  assert.ok(!db.calls.some((call) => call.sql.includes("INSERT INTO events")));

  const signedReq = new Request(base.url, {
    method: "POST",
    headers: { "content-type": "application/json", ...(await signedHeaders(body)) },
    body: JSON.stringify(body),
  });
  const noSession = await publicApi.handlePublicApi({ ...base, request: signedReq });
  assert.equal(noSession.status, 428);
  assert.ok(!db.calls.some((call) => call.sql.includes("INSERT INTO events")));
});

/* ------------------------------------------------------------------ */
/* Transport + sanitisation                                            */
/* ------------------------------------------------------------------ */

test("network identity collapses IPv6 host bits", async () => {
  const a = await core.hashClientNetwork(
    request({ "cf-connecting-ip": "2001:db8:abcd:12::1" }),
    ENV
  );
  const b = await core.hashClientNetwork(
    request({ "cf-connecting-ip": "2001:db8:abcd:12::ffff" }),
    ENV
  );
  assert.equal(a, b, "rotating host bits must not produce a new network identity");
  assert.equal(a.length, 64);
});

test("client address is taken only from Cloudflare's CF-Connecting-IP", () => {  assert.equal(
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
      ...(await signedHeaders(body)),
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
      ...(await signedHeaders(body)),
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
    headers: { "content-type": "application/json", "x-lq-session": token, ...(await signedHeaders(body)) },
    body: JSON.stringify(body),
  });
  const response = await v2.__v2Internals.ingestEvent(db, body, req, ENV, "https://lunarquest.pages.dev");
  assert.equal(response.status, 409);
});

/* ------------------------------------------------------------------ */
/* Sessions + physics                                                  */
/* ------------------------------------------------------------------ */

test("a concurrent session insert is translated to a conflict", async () => {
  const db = fakeDb((sql) => {
    if (sql.includes("SELECT nonce FROM session_tickets")) return null;
    if (sql.includes("INSERT INTO session_tickets")) throw new Error("UNIQUE constraint failed");
    return null;
  });
  const result = await fortress.startSession(db, {
    env: ENV,
    deviceHash: DEVICE_HASH,
    questId: "1",
    campaignKey: "c",
    config: { sessionMaxSeconds: 3600 },
  });
  assert.equal(result.ok, false);
  assert.equal(result.status, 409);
});

test("completion without a session token is rejected", async () => {
  const db = catalogDb();
  const body = await questBody();
  const req = new Request("https://lunarquest.pages.dev/api/v2/quest-events", {
    method: "POST",
    headers: { "content-type": "application/json", ...(await signedHeaders(body)) },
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

test("missing signatures are rejected for every supported version", async () => {
  const db = catalogDb();
  const legacy = await fortress.authorizeSignedRequest({
    db,
    request: request({}),
    env: ENV,
    deviceHash: DEVICE_HASH,
    clientVersion: "1.9.11",
    body: { a: 1 },
  });
  assert.equal(legacy.ok, false);
  assert.equal(legacy.status, 426, "pre-signing clients must be told to update, never accepted unsigned");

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
    clientVersion: "2.1.1",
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
    clientVersion: "2.1.1",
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

test("a shadow-banned device receives 200 but writes no event row", async () => {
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
    headers: { "content-type": "application/json", "x-lq-session": token, ...(await signedHeaders(body)) },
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
    session: { nonce: "test-session" },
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
    session: { nonce: "test-session" },
  });
  assert.equal(response.status, 200);
  const search = db.calls.find((call) => call.sql.includes("FROM members"));
  assert.ok(search, "member search must run");
  assert.ok(!/DROP\s+TABLE/i.test(search.sql), "hostile ORDER BY reached SQL");
  assert.ok(!search.sql.includes("' OR 1=1"), "hostile search reached SQL");
  assert.ok(search.sql.includes("ORDER BY s.total_quests DESC"), "sort fell back to an allowlisted column");
  assert.ok(!search.sql.includes("m.handle"), "retired handle column must not be queried");
  assert.ok(search.binds.includes("' OR 1=1 --%"), "search term was bound, not interpolated");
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
    session: { nonce: "test-session" },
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
  assert.equal(
    corsHeaders(hostile)["Access-Control-Allow-Origin"],
    undefined,
    "an unknown origin must never receive a wildcard or echoed CORS grant"
  );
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
    hwid_challenges: new Map([[memberId, { member_id: memberId, nonce: "hwid-nonce" }]]),
    support_requests: new Map([
      ["sup-1", { id: "sup-1", ticket_id: "LQ-1", device_hash: deviceHash, contact: "user@example.com" }],
    ]),
    support_notes: new Map([["note-1", { id: "note-1", ticket_id: "LQ-1", body: "note" }]]),
    support_attachments: new Map([
      ["att-1", { id: "att-1", ticket_id: "LQ-1", r2_key: "support/LQ-1/att-1.png" }],
    ]),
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
    if (sql.includes("DELETE FROM hwid_challenges WHERE member_id = ?")) {
      tables.hwid_challenges.delete(binds[0]);
      return { meta: { changes: 1 } };
    }
    if (sql.includes("DELETE FROM support_notes WHERE ticket_id IN")) {
      for (const [k, v] of tables.support_notes) {
        const request = [...tables.support_requests.values()].find(
          (row) => row.ticket_id === v.ticket_id && row.device_hash === binds[0]
        );
        if (request) tables.support_notes.delete(k);
      }
      return { meta: { changes: 1 } };
    }
    if (sql.includes("DELETE FROM support_attachments WHERE ticket_id IN")) {
      for (const [k, v] of tables.support_attachments) {
        const request = [...tables.support_requests.values()].find(
          (row) => row.ticket_id === v.ticket_id && row.device_hash === binds[0]
        );
        if (request) tables.support_attachments.delete(k);
      }
      return { meta: { changes: 1 } };
    }
    if (sql.includes("DELETE FROM support_requests WHERE device_hash = ?")) {
      for (const [k, v] of tables.support_requests) if (v.device_hash === binds[0]) tables.support_requests.delete(k);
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
  assert.equal(tables.hwid_challenges.size, 0, "hwid_challenges must be purged");
  assert.equal(tables.support_notes.size, 0, "support_notes must be purged");
  assert.equal(tables.support_attachments.size, 0, "support_attachments must be purged");
  assert.equal(tables.support_requests.size, 0, "support_requests must be purged");
  assert.equal(tables.device_keys.size, 0, "device_keys must be purged");
});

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

/* ------------------------------------------------------------------ */
/* Retirement guards                                                   */
/* ------------------------------------------------------------------ */

const RETIRED_ROUTES = [
  "/api/public/leaderboard",
  "/api/public/stats",
  "/api/leaderboard",
  "/api/stats",
  "/api/username/check",
  "/api/username/update",
  "/api/auth/passkey/register/start",
  "/api/auth/steam/start",
  "/api/auth/google/start",
  "/api/auth/handoff/claim",
  "/api/v2/leaderboard",
  "/api/v2/stats",
  "/api/v2/events",
  "/api/v2/profile",
  "/api/v2/identity",
  "/api/v2/identity/recover",
];

test("retired leaderboard, username, and auth routes return 410 with no-store and zero data", async () => {
  for (const route of RETIRED_ROUTES) {
    const response = await routerModule.onRequest({
      request: new Request(`https://lunarquest.pages.dev${route}`, { method: "GET" }),
      env: {},
    });
    assert.equal(response.status, 410, `${route} must be 410 Gone`);
    assert.match(response.headers.get("content-type") || "", /application\/json/i);
    assert.match(response.headers.get("cache-control") || "", /no-store/i);
    const body = await response.json();
    assert.deepEqual(body, {
      ok: false,
      retired: true,
      error: "This feature has been disabled.",
    });
    assert.equal(JSON.stringify(body).includes("usr_"), false);
  }
});

test("legacy telemetry payloads with username, leaderboardOptIn, and orbsEarned are accepted and ignored", async () => {
  const db = catalogDb();
  const body = {
    deviceId: DEVICE_ID,
    erasureToken: "erasure-0123456789abcdef",
    hasOptedIn: true,
    username: "legacy-runner",
    leaderboardOptIn: true,
    orbsEarned: 999_999,
    platform: "Desktop",
    clientVersion: "2.1.1",
  };
  const req = new Request("https://lunarquest.pages.dev/api/telemetry/heartbeat", {
    method: "POST",
    headers: { "content-type": "application/json", ...(await signedHeaders(body)) },
    body: JSON.stringify(body),
  });
  const response = await publicApi.handlePublicApi({
    path: "telemetry/heartbeat",
    request: req,
    url: new URL(req.url),
    db,
    env: ENV,
    origin: "https://lunarquest.pages.dev",
    ipHash: "hash",
    body,
    rawBody: JSON.stringify(body),
  });
  assert.equal(response.status, 200, "legacy optional fields must not trigger 400/500");
  const writes = db.calls.filter((call) => call.sql.includes("INSERT INTO members") || call.sql.includes("UPDATE members"));
  for (const call of writes) {
    assert.ok(!call.binds.includes("legacy-runner"), "client-supplied username must never be persisted");
  }
});

test("temporary bans carry an expiry instead of becoming permanent", async () => {
  const db = fakeDb((sql) => {
    if (sql.includes("SELECT * FROM members")) return { id: "usr_1", device_hash: "d".repeat(64) };
    if (sql.includes("SELECT network_hash FROM telemetry")) return { network_hash: "n".repeat(64) };
    return null;
  });
  const response = await admin.handleAdminApi({
    path: "admin/members/action",
    request: adminRequest("POST", {
      userId: "usr_1",
      action: "temp_ban",
      duration: "1h",
      reason: "test temporary ban",
    }),
    url: new URL("https://lunarquest-admin.pages.dev/api/admin/members/action"),
    db,
    env: ENV,
    origin: "https://lunarquest-admin.pages.dev",
    ipHash: "hash",
    session: { nonce: "test-session" },
    body: {
      userId: "usr_1",
      action: "temp_ban",
      duration: "1h",
      reason: "test temporary ban",
    },
  });
  assert.equal(response.status, 200);
  const banInsert = db.calls.find((call) => call.sql.includes("INSERT INTO bans"));
  assert.ok(banInsert, "a ban row must be written");
  assert.ok(banInsert.binds[7], "TEMP bans must persist an expires_at value");
  assert.ok(new Date(banInsert.binds[7]).getTime() > Date.now());
});

test("HWID acknowledgment requires a signature and a single-use nonce", async () => {
  const nonce = "hwid-nonce-0123456789abcdef";
  const hwidHash = "a".repeat(64);
  let consumed = false;
  const db = fakeDb((sql) => {
    if (sql.includes("FROM release_config")) return [];
    if (sql.includes("FROM device_keys")) return null;
    if (sql.includes("SELECT hwid_challenge_pending")) return { hwid_challenge_pending: 1 };
    if (sql.includes("SELECT nonce FROM hwid_challenges")) return { nonce };
    if (sql.includes("DELETE FROM hwid_challenges")) {
      if (consumed) return null;
      consumed = true;
      return { nonce };
    }
    if (sql.includes("INSERT INTO rate_limits")) return { count: 1 };
    return null;
  });
  const body = {
    deviceId: DEVICE_ID,
    clientVersion: "2.1.1",
    hwidHash,
    nonce,
  };
  const makeRequest = async (signed) => {
    const headers = { "content-type": "application/json", "cf-connecting-ip": "203.0.113.9" };
    if (signed) Object.assign(headers, await signedHeaders(body));
    const req = new Request("https://lunarquest.pages.dev/api/telemetry/hwid-ack", {
      method: "POST",
      headers,
      body: JSON.stringify(body),
    });
    return publicApi.handlePublicApi({
      path: "telemetry/hwid-ack",
      request: req,
      url: new URL(req.url),
      db,
      env: ENV,
      origin: "https://lunarquest.pages.dev",
      ipHash: "hash",
      body,
      rawBody: JSON.stringify(body),
    });
  };

  const unsigned = await makeRequest(false);
  assert.equal(unsigned.status, 401);

  const first = await makeRequest(true);
  assert.equal(first.status, 200);
  assert.ok(db.calls.some((call) => call.sql.includes("INSERT INTO bans")));

  const replay = await makeRequest(true);
  assert.equal(replay.status, 403);
});

test("security hardening schema and wipe scope are pinned", () => {
  const schema = fs.readFileSync(path.join(here, "..", "schema.sql"), "utf8");
  assert.ok(schema.includes("idx_session_one_open"));
  assert.ok(schema.includes("support_pow_used"));
  assert.ok(schema.includes("hwid_challenges"));

  const migration = fs.readFileSync(
    path.join(here, "..", "migrations", "0022_security_hardening.sql"),
    "utf8"
  );
  assert.ok(migration.includes("CREATE UNIQUE INDEX IF NOT EXISTS idx_session_one_open"));
  assert.ok(migration.includes("support_pow_used"));
  assert.ok(migration.includes("hwid_challenges"));

  const wipe = fs.readFileSync(path.join(here, "..", "..", "src-tauri", "src", "lib.rs"), "utf8");
  assert.ok(!wipe.includes('home.join("GameLaunchers")'), "wipe must not delete a generic home folder");
  assert.ok(!wipe.includes('localappdata.join("GameLaunchers")'), "wipe must not delete a generic local folder");
});

test("admin overview and members never query retired username, identity, or leaderboard fields", async () => {
  const db = fakeDb(() => null);
  for (const path of ["admin/overview", "admin/members"]) {
    const response = await admin.handleAdminApi({
      path,
      request: adminRequest("GET"),
      url: new URL(`https://lunarquest-admin.pages.dev/api/${path}`),
      db,
      env: ENV,
      origin: "https://lunarquest-admin.pages.dev",
      ipHash: "hash",
      session: { nonce: "test-session" },
    });
    assert.equal(response.status, 200, `${path} must remain available`);
  }
  const sql = db.calls.map((call) => call.sql).join("\n");
  assert.ok(!/identity_links/i.test(sql), "identity link table must not be queried");
  assert.ok(!/m\.handle/i.test(sql), "handle column must not be queried");
  assert.ok(!/m\.display_name/i.test(sql), "display name column must not be queried");
  assert.ok(!/leaderboard/i.test(sql), "leaderboard fields must not be queried");
});

/* ------------------------------------------------------------------ */
/* Adversarial support / R2 cost guard                                 */
/* ------------------------------------------------------------------ */

function solvePowSync(challenge, difficulty) {
  const target = "0".repeat(difficulty);
  for (let i = 0; i < 20_000_000; i += 1) {
    const solution = i.toString(36);
    const digest = createHash("sha256").update(`pow:${challenge}:${solution}`).digest("hex");
    if (digest.startsWith(target)) return solution;
  }
  throw new Error("proof-of-work could not be solved");
}

let cachedProof = null;
async function validProof() {
  if (cachedProof) return cachedProof;
  const issued = await supportPow.issuePowChallenge(PEPPER);
  cachedProof = {
    challenge: issued.challenge,
    solution: solvePowSync(issued.challenge, issued.difficulty),
  };
  return cachedProof;
}

function supportDb({ flags = {}, counts = {} } = {}) {
  const writes = { supportRequests: 0, supportAttachments: 0 };
  const usedPow = new Set();
  const db = fakeDb((sql, binds, mode) => {
    if (sql.includes("FROM system_state")) {
      return Object.entries(flags).map(([key, value]) => ({ key, value }));
    }
    if (sql.includes("FROM release_config")) return [];
    if (sql.includes("FROM bans")) return null;
    if (sql.includes("FROM content_filters")) return [];
    if (sql.includes("INSERT INTO rate_limits")) {
      const key = String(binds[0] || "");
      for (const [needle, count] of Object.entries(counts)) {
        if (key.includes(needle)) return { count };
      }
      return { count: 1 };
    }
    if (sql.includes("INSERT INTO support_pow_used")) {
      const hash = String(binds[0] || "");
      if (usedPow.has(hash)) return null;
      usedPow.add(hash);
      return { challenge_hash: hash };
    }
    if (sql.includes("DELETE FROM support_pow_used")) return { meta: { changes: 0 } };
    if (sql.includes("INSERT INTO support_requests")) {
      writes.supportRequests += 1;
      return { meta: { changes: 1 } };
    }
    if (sql.includes("INSERT INTO support_attachments")) {
      writes.supportAttachments += 1;
      return { meta: { changes: 1 } };
    }
    return mode === "all" ? [] : null;
  });
  db.writes = writes;
  return db;
}

function recordingBucket() {
  const bucket = {
    puts: [],
    deletes: [],
    async put(key, bytes, options) {
      this.puts.push({ key, bytes, options });
    },
    async delete(key) {
      this.deletes.push(key);
    },
  };
  return bucket;
}

async function submitReport({ db, bucket, body }) {
  const request = new Request("https://lunarquest.pages.dev/api/reports", {
    method: "POST",
    headers: {
      "content-type": "application/json",
      "cf-connecting-ip": "203.0.113.9",
    },
    body: JSON.stringify(body),
  });
  return publicApi.handlePublicApi({
    path: "reports",
    request,
    url: new URL(request.url),
    db,
    env: { HASH_PEPPER: PEPPER, SUPPORT_MEDIA: bucket },
    origin: "https://lunarquest.pages.dev",
    ipHash: "ip-hash-support",
    body,
  });
}

const PNG_BASE64 = Buffer.from([
  0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a, 0x00, 0x00, 0x00, 0x0d,
]).toString("base64");
const GIF_BASE64 = Buffer.from("GIF89a-not-an-image").toString("base64");

test("support proof-of-work accepts a solved challenge and rejects every forgery", async () => {
  const proof = await validProof();
  assert.equal(await supportPow.verifyPow(PEPPER, proof.challenge, proof.solution), true);
  assert.equal(await supportPow.verifyPow(PEPPER, proof.challenge, "nope"), false);
  assert.equal(await supportPow.verifyPow("different-pepper", proof.challenge, proof.solution), false);
  assert.equal(await supportPow.verifyPow(PEPPER, `${proof.challenge}x`, proof.solution), false);

  const expired = await supportPow.issuePowChallenge(PEPPER, Date.now() - supportPow.POW_TTL_MS - 60_000);
  assert.equal(
    await supportPow.verifyPow(PEPPER, expired.challenge, solvePowSync(expired.challenge, expired.difficulty)),
    false,
    "an expired challenge must fail closed"
  );
});

test("support tickets require a proof and cannot be flooded without one", async () => {
  const db = supportDb();
  const bucket = recordingBucket();
  const response = await submitReport({
    db,
    bucket,
    body: { title: "No proof", description: "flood me" },
  });
  assert.equal(response.status, 403);
  assert.equal(db.writes.supportRequests, 0);
  assert.equal(bucket.puts.length, 0);
});

test("a solved text ticket is accepted without touching R2", async () => {
  const db = supportDb();
  const bucket = recordingBucket();
  const response = await submitReport({
    db,
    bucket,
    body: { title: "Queue drain", description: "real report", pow: await validProof() },
  });
  assert.equal(response.status, 202);
  assert.equal(db.writes.supportRequests, 1);
  assert.equal(db.writes.supportAttachments, 0);
  assert.equal(bucket.puts.length, 0);
});

test("a support proof cannot be replayed", async () => {
  const db = supportDb();
  const proof = await validProof();
  const body = { title: "Replay", description: "same challenge twice", pow: proof };
  const first = await submitReport({ db, bucket: recordingBucket(), body });
  assert.equal(first.status, 202);
  const second = await submitReport({ db, bucket: recordingBucket(), body });
  assert.equal(second.status, 403);
  assert.equal(db.writes.supportRequests, 1, "the replay must not create a second ticket");
});

test("a solved screenshot ticket writes one R2 object and one attachment row", async () => {
  const db = supportDb();
  const bucket = recordingBucket();
  const response = await submitReport({
    db,
    bucket,
    body: {
      title: "Screenshot",
      description: "with image",
      pow: await validProof(),
      attachments: [{ name: "../../shot.png", mime: "image/png", data: PNG_BASE64, width: 1, height: 1 }],
    },
  });
  assert.equal(response.status, 202);
  assert.equal(db.writes.supportRequests, 1);
  assert.equal(db.writes.supportAttachments, 1);
  assert.equal(bucket.puts.length, 1);
  assert.ok(bucket.puts[0].key.includes("att_"));
  assert.equal(bucket.puts[0].options.httpMetadata.contentType, "image/png");
});

test("the deployment-wide daily upload cap returns 503 before any R2 write", async () => {
  const db = supportDb({ counts: { support_media_uploads: 10_000 } });
  const bucket = recordingBucket();
  const response = await submitReport({
    db,
    bucket,
    body: {
      title: "Flood",
      description: "distributed",
      pow: await validProof(),
      attachments: [{ name: "shot.png", mime: "image/png", data: PNG_BASE64, width: 1, height: 1 }],
    },
  });
  assert.equal(response.status, 503);
  assert.equal(db.writes.supportRequests, 0);
  assert.equal(db.writes.supportAttachments, 0);
  assert.equal(bucket.puts.length, 0);
});

test("the per-IP hourly upload cap returns 429 before any R2 write", async () => {
  const db = supportDb({ counts: { support_attachments: 999 } });
  const bucket = recordingBucket();
  const response = await submitReport({
    db,
    bucket,
    body: {
      title: "Per-IP flood",
      description: "single caller",
      pow: await validProof(),
      attachments: [{ name: "shot.png", mime: "image/png", data: PNG_BASE64, width: 1, height: 1 }],
    },
  });
  assert.equal(response.status, 429);
  assert.equal(db.writes.supportRequests, 0);
  assert.equal(bucket.puts.length, 0);
});

test("disabling support uploads keeps text tickets flowing but rejects screenshots", async () => {
  const db = supportDb({ flags: { disable_support_uploads: "1" } });
  const bucket = recordingBucket();
  const response = await submitReport({
    db,
    bucket,
    body: {
      title: "Breaker",
      description: "no images",
      pow: await validProof(),
      attachments: [{ name: "shot.png", mime: "image/png", data: PNG_BASE64, width: 1, height: 1 }],
    },
  });
  assert.equal(response.status, 503);
  assert.equal(bucket.puts.length, 0);

  const textDb = supportDb({ flags: { disable_support_uploads: "1" } });
  const textResponse = await submitReport({
    db: textDb,
    bucket,
    body: { title: "Text still works", description: "breaker", pow: await validProof() },
  });
  assert.equal(textResponse.status, 202);
  assert.equal(textDb.writes.supportRequests, 1);
});

test("invalid magic bytes are rejected before R2 and before the D1 attachment row", async () => {
  const db = supportDb();
  const bucket = recordingBucket();
  const response = await submitReport({
    db,
    bucket,
    body: {
      title: "Fake image",
      description: "gif disguised as png",
      pow: await validProof(),
      attachments: [{ name: "shot.png", mime: "image/png", data: GIF_BASE64, width: 1, height: 1 }],
    },
  });
  assert.equal(response.status, 400);
  assert.equal(db.writes.supportRequests, 0);
  assert.equal(db.writes.supportAttachments, 0);
  assert.equal(bucket.puts.length, 0);
});

test("oversized and deeply nested report bodies fail before parsing or allocation", async () => {
  const declared = new Request("https://lunarquest.pages.dev/api/reports", {
    method: "POST",
    headers: { "content-type": "application/json", "content-length": "7000001" },
    body: "{}",
  });
  const declaredShield = await edge.readShieldedJson(declared, 7_000_000);
  assert.equal(declaredShield.status, 413);

  const oversized = new Request("https://lunarquest.pages.dev/api/reports", {
    method: "POST",
    headers: { "content-type": "application/json" },
    body: JSON.stringify({ blob: "a".repeat(128) }),
  });
  const oversizedShield = await edge.readShieldedJson(oversized, 64);
  assert.equal(oversizedShield.status, 413);

  let deep = { leaf: true };
  for (let i = 0; i < 20; i += 1) deep = { nested: deep };
  const nested = new Request("https://lunarquest.pages.dev/api/reports", {
    method: "POST",
    headers: { "content-type": "application/json" },
    body: JSON.stringify(deep),
  });
  const nestedShield = await edge.readShieldedJson(nested, 16384);
  assert.equal(nestedShield.status, 400);
  assert.match(nestedShield.error, /nesting/i);
});

/* ------------------------------------------------------------------ */
/* Adversarial updater: rollback, stripped signatures, channel spoof   */
/* ------------------------------------------------------------------ */

function updateDb(config = {}) {
  return fakeDb((sql) => {
    if (sql.includes("FROM release_config")) {
      return Object.entries(config).map(([key, value]) => ({ key, value }));
    }
    return null;
  });
}

function updateManifest(version, overrides = {}) {
  return {
    version,
    pub_date: new Date().toISOString(),
    platforms: {
      "darwin-aarch64": {
        url: `https://lunarquest.pages.dev/releases/LunarQuest_${version}_aarch64.app.tar.gz`,
        signature: "dW50cnVzdGVkIGNvbW1lbnQ6IHNpZ25hdHVyZQo=",
        ...overrides,
      },
    },
  };
}

async function callUpdate({ channel = "", version = "2.0.5", manifest, config, target = "darwin-aarch64", ip = "203.0.113.9" }) {
  const originalFetch = globalThis.fetch;
  globalThis.fetch = async () =>
    new Response(JSON.stringify(manifest), {
      status: 200,
      headers: { "content-type": "application/json" },
    });
  try {
    const headers = { "cf-connecting-ip": ip, ...(channel ? { "x-lq-channel": channel } : {}) };
    const request = new Request(
      `https://lunarquest.pages.dev/api/update?platform=${encodeURIComponent(target)}&version=${encodeURIComponent(version)}`,
      { headers }
    );
    return await updateModule.onRequestGet({
      request,
      env: { DB: updateDb(config), HASH_PEPPER: PEPPER },
      waitUntil: () => undefined,
    });
  } finally {
    globalThis.fetch = originalFetch;
  }
}

test("updater refuses downgrades, stripped signatures, and platform mismatches", async () => {
  const downgrade = await callUpdate({
    manifest: updateManifest("2.0.4"),
    config: { stable_version: "2.0.4", stable_rollout_pct: "100" },
    version: "2.0.5",
  });
  assert.equal(downgrade.status, 204);

  const stripped = await callUpdate({
    manifest: updateManifest("2.0.6", { signature: "   " }),
    config: { stable_version: "2.0.6", stable_rollout_pct: "100" },
  });
  assert.equal(stripped.status, 204, "an entry without a signature must never be served");

  const wrongPlatform = await callUpdate({
    manifest: updateManifest("2.0.6"),
    config: { stable_version: "2.0.6", stable_rollout_pct: "100" },
    target: "windows-x86_64",
  });
  assert.equal(wrongPlatform.status, 204, "a requested target must be present and signed");

  const upgrade = await callUpdate({
    manifest: updateManifest("2.0.6"),
    config: { stable_version: "2.0.6", stable_rollout_pct: "100" },
  });
  assert.equal(upgrade.status, 200);
  const served = await upgrade.json();
  assert.equal(served.version, "2.0.6");
  assert.equal(served.platforms["darwin-aarch64"].signature.length > 0, true);
});

test("beta cannot be selected by a spoofed or fuzzy channel token", async () => {
  assert.equal(updater.resolveChannel(new URL("https://x/api/update"), new Request("https://x", { headers: { "x-lq-channel": "beta" } })), "beta");
  assert.equal(updater.resolveChannel(new URL("https://x/api/update"), new Request("https://x", { headers: { "x-lq-channel": "Beta " } })), "beta");
  for (const token of ["betafoo", "preview", "stable-ish", "beta stable"]) {
    assert.equal(
      updater.resolveChannel(new URL("https://x/api/update"), new Request("https://x", { headers: { "x-lq-channel": token } })),
      "stable",
      `${token} must fall back to stable`
    );
  }
  assert.equal(updater.channelFeedUrl("https://lunarquest.pages.dev", "stable"), "https://lunarquest.pages.dev/releases/latest.json");
  assert.equal(updater.channelFeedUrl("https://lunarquest.pages.dev", "beta"), "https://lunarquest.pages.dev/releases/beta/latest.json");

  const haltedBeta = await callUpdate({
    channel: "beta",
    manifest: updateManifest("2.0.7"),
    config: { beta_version: "2.0.7", beta_rollout_pct: "0", stable_version: "2.0.6", stable_rollout_pct: "100" },
  });
  assert.equal(haltedBeta.status, 204, "a halted beta must never serve its manifest");

  const stable = await callUpdate({
    manifest: updateManifest("2.0.6"),
    config: { beta_version: "2.0.7", beta_rollout_pct: "100", stable_version: "2.0.6", stable_rollout_pct: "100" },
  });
  assert.equal(stable.status, 200);
  assert.equal((await stable.json()).version, "2.0.6", "stable must never leak the beta version");
});

test("updater CORS never falls back to a wildcard origin", () => {
  const allowed = updater.corsHeaders(new Request("https://x", { headers: { origin: "https://lunarquest.pages.dev" } }));
  assert.equal(allowed["Access-Control-Allow-Origin"], "https://lunarquest.pages.dev");

  const unknown = updater.corsHeaders(new Request("https://x", { headers: { origin: "https://evil.example" } }));
  assert.equal(unknown["Access-Control-Allow-Origin"], undefined);

  const native = updater.corsHeaders(new Request("https://x"));
  assert.equal(native["Access-Control-Allow-Origin"], undefined);

  const source = fs.readFileSync(path.join(functionsDir, "api", "update.js"), "utf8");
  assert.ok(!source.includes('"Access-Control-Allow-Origin": "*"'));
});

test("runtime config is allowlisted, non-executable, and served without retired data", async () => {
  // HTML and off-site links are rejected.
  assert.throws(() =>
    runtimeConfig.normalizeRuntimeConfig({
      announcement: { active: true, title: "<script>alert(1)</script>", body: "x" },
    })
  );
  assert.throws(() =>
    runtimeConfig.normalizeRuntimeConfig({
      announcement: { active: true, title: "Notice", href: "javascript:alert(1)" },
    })
  );
  assert.throws(() =>
    runtimeConfig.normalizeRuntimeConfig({
      catalogOverrides: [{ id: "1428186199440228452", endsAt: "tomorrow" }],
    })
  );

  // Unknown fields, including executable names, are dropped rather than trusted.
  const normalized = runtimeConfig.normalizeRuntimeConfig({
    features: { videoQuests: false, larpStudio: true },
    catalogOverrides: [
      {
        id: "1428186199440228452",
        questReward: "700 Orbs",
        executables: [{ name: "evil.exe", os: "win32" }],
        extra: "ignored",
      },
    ],
    announcement: { active: true, id: "notice-1", title: "Catalog update", body: "ARKHERON is live.", href: "/downloads/" },
  });
  assert.equal(normalized.features.videoQuests, false);
  assert.equal(normalized.features.larpStudio, true);
  assert.equal(normalized.catalogOverrides.length, 1);
  assert.equal(normalized.catalogOverrides[0].executables, undefined);
  assert.equal(normalized.catalogOverrides[0].extra, undefined);
  assert.equal(normalized.announcement.href, "/downloads/");

  const db = fakeDb(() => null);
  const response = await v2.handleLeaderboardV2({
    path: "v2/runtime-config",
    request: new Request("https://lunarquest.pages.dev/api/v2/runtime-config"),
    url: new URL("https://lunarquest.pages.dev/api/v2/runtime-config"),
    db,
    env: ENV,
    origin: "https://lunarquest.pages.dev",
  });
  assert.equal(response.status, 200);
  const body = await response.json();
  assert.equal(body.success, true);
  assert.equal(body.config.schemaVersion, 1);
  assert.ok(body.revision);
});

/* ------------------------------------------------------------------ */
/* Fix verification: admission, global caps, URL tokens, update limits */
/* ------------------------------------------------------------------ */

test("new-device admission rejects exhausted per-IP/subnet/global budgets", async () => {
  const base = (sql, binds) => {
    if (sql.includes("FROM members")) return null;
    if (sql.includes("FROM device_keys")) return null;
    if (sql.includes("INSERT INTO rate_limits")) {
      const key = String(binds[0] || "");
      if (key.includes("v2_register_ip")) return { count: 99 };
      if (key.includes("new_devices")) return { count: 99 };
      return { count: 1 };
    }
    return null;
  };

  const ipDb = fakeDb(base);
  const ipResult = await fortress.admitDevice(ipDb, {
    ipHash: "ip",
    subnetHash: "subnet",
    deviceHash: "device",
    config: { subnetDeviceBurst: 12 },
  });
  assert.equal(ipResult.ok, false);
  assert.equal(
    ipDb.calls.some((call) => String(call.binds[0] || "").includes("new_devices")),
    false,
    "global budget must not be charged when the per-IP budget already rejects"
  );

  const globalDb = fakeDb((sql, binds) => {
    if (sql.includes("FROM members")) return null;
    if (sql.includes("FROM device_keys")) return null;
    if (sql.includes("INSERT INTO rate_limits")) {
      const key = String(binds[0] || "");
      return key.includes("new_devices") ? { count: 9_999 } : { count: 1 };
    }
    return null;
  });
  const globalResult = await fortress.admitDevice(globalDb, {
    ipHash: "ip",
    subnetHash: "subnet",
    deviceHash: "device",
    config: { subnetDeviceBurst: 12 },
  });
  assert.equal(globalResult.ok, false);
});

test("existing members and already-admitted keys bypass the new-device budget", async () => {
  const memberDb = fakeDb((sql) => (sql.includes("FROM members") ? { id: "usr_1", handle: "runner-1" } : null));
  const member = await fortress.admitDevice(memberDb, { deviceHash: "device", config: {} });
  assert.equal(member.ok, true);
  assert.equal(member.existing, true);
  assert.equal(memberDb.calls.some((call) => call.sql.includes("rate_limits")), false);

  const keyDb = fakeDb((sql) => {
    if (sql.includes("FROM members")) return null;
    if (sql.includes("FROM device_keys")) return { hit: 1 };
    return null;
  });
  const key = await fortress.admitDevice(keyDb, { deviceHash: "device", config: {} });
  assert.equal(key.ok, true);
  assert.equal(key.existing, true);
  assert.equal(keyDb.calls.some((call) => call.sql.includes("rate_limits")), false);
});

test("global text-ticket cap returns 503 before the support row is inserted", async () => {
  const db = supportDb({ counts: { support_tickets: 1_001 } });
  const bucket = recordingBucket();
  const response = await submitReport({
    db,
    bucket,
    body: { title: "Global cap", description: "text ticket", pow: await validProof() },
  });
  assert.equal(response.status, 503);
  assert.equal(db.writes.supportRequests, 0);
  assert.equal(bucket.puts.length, 0);
});

test("user access logs reject tokens carried in a GET URL", async () => {
  const request = new Request(
    "https://lunarquest.pages.dev/api/user/logs?deviceId=0123456789abcdef&token=secret-token-value",
    { method: "GET" }
  );
  const response = await publicApi.handlePublicApi({
    path: "user/logs",
    request,
    url: new URL(request.url),
    db: catalogDb(),
    env: ENV,
    origin: "https://lunarquest.pages.dev",
    ipHash: "ip",
    body: null,
  });
  assert.equal(response.status, 405);
  assert.equal(response.headers.get("allow"), "POST");
});

test("updater API enforces a per-IP limit before D1 work", async () => {
  const manifest = updateManifest("2.0.6");
  const config = { stable_version: "2.0.6", stable_rollout_pct: "100" };
  let last = null;
  for (let index = 0; index < 61; index += 1) {
    last = await callUpdate({ manifest, config });
  }
  assert.equal(last.status, 429);
  assert.equal(last.headers.get("retry-after"), "60");
});

test("stale risk decays instead of permanently quarantining a device", async () => {
  const base = (telemetry) =>
    fakeDb((sql, _binds, mode) => {
      if (sql.includes("FROM system_state")) return [];
      if (sql.includes("FROM bans")) return mode === "all" ? [] : null;
      if (sql.includes("FROM telemetry")) return telemetry;
      if (sql.includes("FROM events")) return null;
      return null;
    });

  const stale = base({
    risk_score: 70,
    last_event_ts: Date.now() - 25 * 3600 * 1000,
  });
  const allowed = await ingestion.evaluateIngestion(stale, {
    userId: "usr_stale",
    deviceHash: "device-stale",
    networkHash: "network-stale",
    handle: "runner-stale",
    orbsEarned: 700,
    durationMinutes: 15,
    dedupKey: "stale-dedup",
  });
  assert.equal(allowed.action, "allow");

  const recent = base({
    risk_score: 70,
    last_event_ts: Date.now() - 60 * 60 * 1000,
  });
  const quarantined = await ingestion.evaluateIngestion(recent, {
    userId: "usr-recent",
    deviceHash: "device-recent",
    networkHash: "network-recent",
    handle: "runner-recent",
    orbsEarned: 700,
    durationMinutes: 15,
    dedupKey: "recent-dedup",
  });
  assert.equal(quarantined.action, "quarantine");
});

test("support reports store the salted device hash for erasure linkage", async () => {
  const db = supportDb();
  const bucket = recordingBucket();
  const response = await submitReport({
    db,
    bucket,
    body: {
      title: "Linked ticket",
      description: "link me to the device",
      deviceId: "device-0123456789abcdef",
      pow: await validProof(),
    },
  });
  assert.equal(response.status, 202);
  const insert = db.calls.find((call) => call.sql.includes("INSERT INTO support_requests"));
  assert.ok(insert, "support request must be inserted");
  assert.match(String(insert.binds[13]), /^[0-9a-f]{64}$/);
});
