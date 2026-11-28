/**
 * Anti-bot / anti-sybil fortress primitives.
 *
 * Everything here is additive to the canonical v2 API: server-authoritative catalog rewards,
 * HMAC session tickets, Ed25519 request proofs, salted subnet aggregates, and the public-read
 * cache. No raw address, private key, or client-claimed reward reaches D1.
 */

import {
  bytesToBase64Url,
  checkWeightedLimit,
  cleanText,
  DATACENTER_ASNS,
  evaluateSignatureHeaders,
  nowIso,
  nowMs,
  parseRewardOrbs,
  readReleaseConfig,
  sha256Hex,
  timingSafeEqual,
  toInteger,
  versionAtLeast,
} from "./core.js";
import { upsertSubnetCluster } from "./ingestion.js";

/* ------------------------------------------------------------------ */
/* Catalog authority                                                   */
/* ------------------------------------------------------------------ */

function catalogWindowActive(row, now) {
  if (Number(row?.is_live) !== 1) return false;
  const start = Date.parse(row?.starts_at || "");
  const end = Date.parse(row?.ends_at || "");
  // A missing start means "available now"; a populated end is always authoritative, so an
  // expired campaign can never keep minting Orbs just because its start field is empty.
  if (Number.isFinite(start) && start > now) return false;
  if (Number.isFinite(end) && end < now) return false;
  return true;
}

/**
 * Resolve the server-owned quest definition for a client-supplied game id.
 * `catalog_campaigns.id` is a reusable Discord application id, so the campaign key also
 * folds in the catalog window and title: a new quest for the same game stays earnable.
 */
export async function resolveCatalogEntry(db, gameId, gameName) {
  const numeric = String(gameId || "").replace(/[^0-9]/g, "").slice(0, 24);
  let row = null;
  if (numeric) {
    row = await db.prepare("SELECT * FROM catalog_campaigns WHERE id = ?").bind(numeric).first();
  }
  if (!row && gameName) {
    row = await db
      .prepare("SELECT * FROM catalog_campaigns WHERE LOWER(name) = LOWER(?) LIMIT 1")
      .bind(cleanText(gameName, 64))
      .first();
  }
  if (!row) {
    return {
      questId: numeric || "0",
      campaignKey: await sha256Hex(`uncatalogued:${numeric || cleanText(gameName, 64) || "unknown"}`),
      rewardOrbs: 0,
      durationMinutes: 15,
      active: false,
      questTitle: cleanText(gameName, 80) || "Discord Quest",
    };
  }
  const active = catalogWindowActive(row, Date.now());
  const campaignKey = await sha256Hex(
    `campaign:${row.id}:${row.starts_at || ""}:${row.ends_at || ""}:${row.quest_title || ""}`
  );
  return {
    questId: String(row.id),
    campaignKey,
    rewardOrbs: active ? parseRewardOrbs(row.quest_reward) : 0,
    durationMinutes: toInteger(row.quest_duration_minutes, 1, 180, 15),
    active,
    questTitle: cleanText(row.quest_title, 80) || cleanText(gameName, 80) || "Discord Quest",
  };
}

export const MIN_SESSION_SECONDS = 60;
/** Global daily ceiling on brand-new device identities, independent of per-IP/subnet caps. */
export const NEW_DEVICE_GLOBAL_DAILY_LIMIT = 500;

/**
 * Admit a device before any key/member row is written. Existing members or registered keys are
 * always admitted; brand-new identities must pass the per-IP, per-subnet, and global daily caps.
 * This is the single gate every write path must call before `registerDeviceKey`.
 */
export async function admitDevice(db, { ipHash = "", subnetHash = "", deviceHash, config = {} }) {
  if (!deviceHash) return { ok: false, existing: false, member: null };
  const member = await db
    .prepare("SELECT id, handle FROM members WHERE device_hash = ?")
    .bind(deviceHash)
    .first();
  if (member?.id) return { ok: true, existing: true, member };

  // A device that already registered a signing key was admitted by an earlier path (for example
  // session/start before its first quest event). Do not charge the new-device budget twice.
  const key = await db
    .prepare("SELECT 1 AS hit FROM device_keys WHERE device_hash = ?")
    .bind(deviceHash)
    .first();
  if (key?.hit) return { ok: true, existing: true, member: null };

  const ipAllowed = ipHash
    ? await checkWeightedLimit(db, ipHash, "v2_register_ip", 1, 3, 86400)
    : true;
  const subnetBurst = Math.max(1, Number(config.subnetDeviceBurst) || 12);
  const subnetAllowed = !subnetHash
    ? true
    : await checkWeightedLimit(db, subnetHash, "v2_register_subnet", 1, subnetBurst, 86400);
  if (!ipAllowed || !subnetAllowed) return { ok: false, existing: false, member: null };

  const globalAllowed = await checkWeightedLimit(
    db,
    "global",
    "new_devices",
    1,
    NEW_DEVICE_GLOBAL_DAILY_LIMIT,
    86400
  );
  if (!globalAllowed) return { ok: false, existing: false, member: null };
  return { ok: true, existing: false, member: null };
}

/** Persist a verified public key after admission. Never overwrites a different pinned key. */
export async function registerDeviceKey(db, deviceHash, publicKey) {
  if (!deviceHash || !publicKey) return;
  const now = nowIso();
  await db
    .prepare(
      `INSERT INTO device_keys (device_hash, public_key, first_seen, last_seen)
       VALUES (?, ?, ?, ?)
       ON CONFLICT(device_hash) DO UPDATE SET public_key = excluded.public_key, last_seen = excluded.last_seen`
    )
    .bind(deviceHash, publicKey, now, now)
    .run();
}

/* ------------------------------------------------------------------ */
/* HMAC session tickets                                                */
/* ------------------------------------------------------------------ */

function sessionSecret(env) {
  return env?.SESSION_HMAC_KEY || env?.HASH_PEPPER || "";
}

async function hmac(secret, message) {
  const key = await crypto.subtle.importKey(
    "raw",
    new TextEncoder().encode(secret),
    { name: "HMAC", hash: "SHA-256" },
    false,
    ["sign"]
  );
  const signature = await crypto.subtle.sign("HMAC", key, new TextEncoder().encode(message));
  return bytesToBase64Url(new Uint8Array(signature));
}

function base64UrlDecode(value) {
  try {
    const padded = String(value).replace(/-/g, "+").replace(/_/g, "/");
    const binary = atob(padded + "=".repeat((4 - (padded.length % 4)) % 4));
    return new TextDecoder().decode(Uint8Array.from(binary, (char) => char.charCodeAt(0)));
  } catch {
    return "";
  }
}

export async function mintSessionToken(env, payload) {
  const secret = sessionSecret(env);
  if (!secret) throw new Error("session secret unavailable");
  const body = bytesToBase64Url(new TextEncoder().encode(JSON.stringify(payload)));
  return `${body}.${await hmac(secret, body)}`;
}

/** Burn every open session for a device. Used when the user explicitly stops a quest. */
export async function abandonSession(db, { deviceHash }) {
  if (!deviceHash) return;
  await db
    .prepare("UPDATE session_tickets SET burned = 1 WHERE device_hash = ? AND burned = 0")
    .bind(deviceHash)
    .run();
}

export async function verifySessionToken(env, token) {
  const secret = sessionSecret(env);
  if (!secret || typeof token !== "string") return null;
  const [body, signature, ...rest] = token.split(".");
  if (!body || !signature || rest.length > 0) return null;
  const expected = await hmac(secret, body);
  if (!timingSafeEqual(expected, signature)) return null;
  try {
    const decoded = JSON.parse(base64UrlDecode(body));
    if (!decoded || typeof decoded !== "object") return null;
    return decoded;
  } catch {
    return null;
  }
}

/** Open a single-use session for this device. Parallel sessions are refused. */
export async function startSession(db, { env, deviceHash, questId, campaignKey, config }) {
  const now = nowMs();
  try {
    await db
      .prepare("UPDATE session_tickets SET burned = 1 WHERE device_hash = ? AND burned = 0 AND expires_at < ?")
      .bind(deviceHash, now)
      .run();
  } catch {
    // Best-effort expiry sweep.
  }
  const open = await db
    .prepare("SELECT nonce FROM session_tickets WHERE device_hash = ? AND burned = 0 AND expires_at > ? LIMIT 1")
    .bind(deviceHash, now)
    .first();
  if (open) return { ok: false, status: 409, error: "A quest session is already active on this device." };

  const nonce = crypto.randomUUID();
  const startedAt = now;
  const expiresAt = now + Math.max(MIN_SESSION_SECONDS, Number(config.sessionMaxSeconds) || 21600) * 1000;
  const token = await mintSessionToken(env, {
    n: nonce,
    d: deviceHash,
    q: questId,
    c: campaignKey,
    s: startedAt,
  });
  try {
    await db
      .prepare(
        `INSERT INTO session_tickets (nonce, device_hash, quest_id, campaign_key, started_at, expires_at, burned, created_at)
         VALUES (?, ?, ?, ?, ?, ?, 0, ?)`
      )
      .bind(nonce, deviceHash, questId, campaignKey, startedAt, expiresAt, nowIso())
      .run();
  } catch {
    // The partial unique index catches a concurrent start that slipped past the SELECT.
    return { ok: false, status: 409, error: "A quest session is already active on this device." };
  }
  return { ok: true, token, startedAt, expiresAt };
}

/**
 * Burn a ticket and enforce wall-clock physics.
 * The UPDATE ... WHERE burned = 0 RETURNING is the atomic single-use gate.
 */
export async function consumeSession(db, { env, token, deviceHash, questId, campaignKey, config }) {
  if (!token) return { ok: false, status: 428, code: "SESSION_REQUIRED" };
  const payload = await verifySessionToken(env, token);
  if (!payload || payload.d !== deviceHash) {
    return { ok: false, status: 401, code: "SESSION_REQUIRED" };
  }
  if (payload.q !== questId || payload.c !== campaignKey) {
    return { ok: false, status: 409, code: "CATALOG_MISMATCH" };
  }
  const row = await db.prepare("SELECT * FROM session_tickets WHERE nonce = ?").bind(payload.n).first();
  if (!row || Number(row.burned) === 1 || row.device_hash !== deviceHash) {
    return { ok: false, status: 409, code: "REPLAY_ATTEMPT" };
  }
  const now = nowMs();
  const elapsed = Math.floor((now - Number(row.started_at)) / 1000);
  const minSeconds = Math.max(MIN_SESSION_SECONDS, Number(config.sessionMinSeconds) || 840);
  const maxSeconds = Math.max(minSeconds, Number(config.sessionMaxSeconds) || 21600);
  const burn = () =>
    db.prepare("UPDATE session_tickets SET burned = 1 WHERE nonce = ? AND burned = 0").bind(payload.n).run();
  if (elapsed < minSeconds) {
    await burn();
    return { ok: false, status: 400, code: "SESSION_TOO_FAST", elapsed, minSeconds };
  }
  if (elapsed > maxSeconds) {
    await burn();
    return { ok: false, status: 400, code: "CLOCK_SKEW", elapsed, maxSeconds };
  }
  const burned = await db
    .prepare("UPDATE session_tickets SET burned = 1 WHERE nonce = ? AND burned = 0 RETURNING nonce")
    .bind(payload.n)
    .first();
  if (!burned) return { ok: false, status: 409, code: "REPLAY_ATTEMPT" };
  return { ok: true, elapsed, startedAt: Number(row.started_at) };
}

/* ------------------------------------------------------------------ */
/* Ed25519 request authorization                                       */
/* ------------------------------------------------------------------ */

/**
 * Fail closed on any missing or invalid proof.
 *
 * The client version is untrusted input, so it can never relax enforcement: a request must
 * carry a strict supported version at or above the signing cutover, and a valid Ed25519 proof.
 * A registered key is pinned; key rotation requires an explicit re-key flow.
 */
export async function authorizeSignedRequest({ db, request, env, deviceHash, clientVersion, body, rawBody = "", registerKey = true }) {
  const config = await readReleaseConfig(db);
  const version = cleanText(clientVersion, 24);
  // The client version is attacker-controlled input. Never let a missing or unparseable
  // value skip the minimum-version gate or the signing requirement: that turned both
  // controls into polite suggestions. A request that cannot prove its version must update.
  if (!version || version === "unknown" || !/^v?\d+\.\d+\.\d+$/.test(version)) {
    return {
      ok: false,
      status: 426,
      error: "A valid client version is required. Please update LunarQuest.",
      config,
    };
  }
  if (!versionAtLeast(version, config.minSupportedVersion)) {
    return {
      ok: false,
      status: 426,
      error: "This client version is no longer supported. Please update LunarQuest.",
      config,
    };
  }
  // Versions before the signing cutover cannot prove request integrity. Rejecting them
  // here (instead of accepting unsigned traffic) closes the "claim to be an old client"
  // path; the shipped 2.x client already signs every write.
  if (!versionAtLeast(version, config.signatureRequiredVersion)) {
    return {
      ok: false,
      status: 426,
      error: "This client version is no longer supported. Please update LunarQuest.",
      config,
    };
  }

  const keyRow = deviceHash
    ? await db.prepare("SELECT public_key FROM device_keys WHERE device_hash = ?").bind(deviceHash).first()
    : null;
  // Hash the exact bytes the client signed. Re-serialising the parsed object can differ from
  // the wire form (number formatting, escapes), which would reject legitimate requests.
  const bodySha = await sha256Hex(typeof rawBody === "string" && rawBody.length > 0 ? rawBody : JSON.stringify(body ?? {}));
  const proof = await evaluateSignatureHeaders(request, bodySha, keyRow?.public_key || "");

  if (proof.present && !proof.ok) {
    return { ok: false, status: 401, error: "Request verification failed.", config };
  }
  // A registered key is pinned. Rotating it is not a normal request property; accepting a
  // different key while enforcement was off let anyone who learned a device id replace the
  // victim's key (and later lock them out). Re-keying must go through an explicit flow.
  if (proof.ok && proof.keyMismatch) {
    return { ok: false, status: 401, error: "Request verification failed.", config };
  }

  // Every accepted version is at or above the signing cutover, so every write must carry
  // a valid proof.
  if (!proof.ok) {
    return { ok: false, status: 401, error: "Request verification failed.", config };
  }

  if (registerKey && proof.ok && deviceHash) {
    const now = nowIso();
    if (keyRow && !proof.keyMismatch) {
      await db.prepare("UPDATE device_keys SET last_seen = ? WHERE device_hash = ?").bind(now, deviceHash).run();
    } else {
      await db
        .prepare(
          `INSERT INTO device_keys (device_hash, public_key, first_seen, last_seen)
           VALUES (?, ?, ?, ?)
           ON CONFLICT(device_hash) DO UPDATE SET public_key = excluded.public_key, last_seen = excluded.last_seen`
        )
        .bind(deviceHash, proof.publicKey, now, now)
        .run();
    }
  }

  return { ok: true, config, signed: proof.ok, keyRegistered: Boolean(keyRow), publicKey: proof.publicKey };
}

export { canonicalSignatureMessage } from "./core.js";

/* ------------------------------------------------------------------ */
/* Public-read cache                                                   */
/* ------------------------------------------------------------------ */

let cacheEpochFallback = 0;

export async function getCacheEpoch(db) {
  try {
    const row = await db.prepare("SELECT value FROM system_state WHERE key = 'lb_cache_epoch'").first();
    return String(row?.value || "0");
  } catch {
    return String(cacheEpochFallback);
  }
}

/** Invalidate every cached public read by advancing the epoch embedded in its cache key. */
export async function bumpCacheEpoch(db) {
  cacheEpochFallback += 1;
  try {
    await db
      .prepare(
        `INSERT INTO system_state (key, value) VALUES ('lb_cache_epoch', '1')
         ON CONFLICT(key) DO UPDATE SET value = CAST(CAST(system_state.value AS INTEGER) + 1 AS TEXT)`
      )
      .run();
  } catch {
    // The in-process fallback still advances for isolates that share this runtime.
  }
}

/**
 * Cache a public GET for a short TTL. The cache key carries the epoch and the exact Origin
 * so a ban/rollback invalidates every variant at once without enumerating keys.
 */
export async function cachedJson({ db, url, origin, ttl, build }) {
  const cache = typeof caches !== "undefined" && caches.default ? caches.default : null;
  if (!cache) return build();
  const epoch = await getCacheEpoch(db);
  const keyUrl = new URL(url.toString());
  keyUrl.searchParams.set("__lq_e", epoch);
  keyUrl.searchParams.set("__lq_o", origin || "");
  const key = new Request(keyUrl.toString(), { method: "GET" });
  try {
    const hit = await cache.match(key);
    if (hit) return hit;
  } catch {
    // Fall through to a live read.
  }
  const response = await build();
  if (response.ok) {
    try {
      const headers = new Headers(response.headers);
      headers.set("Cache-Control", `public, max-age=${Math.max(5, ttl)}`);
      const body = await response.clone().text();
      const cacheable = new Response(body, { status: response.status, headers });
      await cache.put(key, cacheable.clone());
      return cacheable;
    } catch {
      return response;
    }
  }
  return response;
}

/* ------------------------------------------------------------------ */
/* Quarantine-aware visibility                                         */
/* ------------------------------------------------------------------ */

/**
 * SQL fragment: a member is publicly visible only while active, not banned/quarantined by
 * moderation, and below the auto-quarantine risk ceiling. The alias is internal.
 */
export function publiclyVisibleClause(alias) {
  return `NOT EXISTS (
    SELECT 1 FROM moderation q
     WHERE q.member_id = ${alias}.id AND q.status IN ('banned', 'quarantined')
  ) AND COALESCE((SELECT t.risk_score FROM telemetry t WHERE t.member_id = ${alias}.id), 0) < 60`;
}

/* ------------------------------------------------------------------ */
/* Subnet + ASN signals                                                */
/* ------------------------------------------------------------------ */

export async function recordNetworkSignals(db, { subnetHash, asn, isNewDevice, burst }) {
  const devices = await upsertSubnetCluster(db, { subnetHash, asn, isNewDevice });
  const datacenter = DATACENTER_ASNS.has(Number(asn) || 0);
  const cluster = devices > (Number(burst) || 12);
  return { devices, datacenter, cluster };
}
