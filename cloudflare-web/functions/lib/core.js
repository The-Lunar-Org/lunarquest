/**
 * Mission Control core primitives.
 *
 * Shared, security-hardened helpers used by every API module: sanitisation, hashing,
 * cookies, CORS, the credential shield, and the D1 rate limiter. Everything here is
 * allocation-light and dependency-free so it runs identically in local dev and at the edge.
 */

export const ALLOWED_ORIGINS = [
  "https://lunarquest.pages.dev",
  "https://lunarquest-admin.pages.dev",
  "http://localhost:1420",
  "http://localhost:8787",
  "http://localhost:8788",
  "tauri://localhost",
  "https://tauri.localhost",
  "http://tauri.localhost",
  "http://ipc.localhost",
  "https://ipc.localhost",
  "app://localhost",
];

export const MAX_JSON_DEPTH = 16;
export const FORBIDDEN_KEYS = new Set(["__proto__", "constructor", "prototype"]);

/* ------------------------------------------------------------------ */
/* Text sanitisation                                                   */
/* ------------------------------------------------------------------ */

/** Strip control characters and Unicode bidi overrides, trim, and cap length. */
export function cleanText(value, maxLength) {
  return String(value || "")
    .replace(/[\u0000-\u001f\u007f\u202a-\u202e\u2066-\u2069]/gi, "")
    .trim()
    .slice(0, maxLength);
}

export function cleanHandle(value) {
  return cleanText(value, 24).replace(/[^\w# .-]/g, "");
}

export function cleanUsername(value) {
  return cleanText(value, 24).toLowerCase().replace(/[^a-z0-9_-]/g, "");
}

export function toInteger(value, min, max, fallback) {
  if (value === null || value === undefined || value === "") return fallback;
  const parsed = Number(value);
  if (!Number.isFinite(parsed)) return fallback;
  return Math.min(max, Math.max(min, Math.round(parsed)));
}

/* ------------------------------------------------------------------ */
/* Crypto                                                              */
/* ------------------------------------------------------------------ */

export async function sha256Hex(value) {
  const digest = await crypto.subtle.digest("SHA-256", new TextEncoder().encode(value));
  return [...new Uint8Array(digest)].map((byte) => byte.toString(16).padStart(2, "0")).join("");
}

export function hexToBytes(hex) {
  const pairs = String(hex || "").match(/.{1,2}/g);
  return new Uint8Array(pairs ? pairs.map((byte) => parseInt(byte, 16)) : []);
}

export function bytesToBase64Url(bytes) {
  let binary = "";
  for (const byte of bytes) binary += String.fromCharCode(byte);
  return btoa(binary).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/g, "");
}

export function timingSafeEqual(a, b) {
  if (a.length !== b.length) return false;
  let difference = 0;
  for (let index = 0; index < a.length; index += 1) {
    difference |= a.charCodeAt(index) ^ b.charCodeAt(index);
  }
  return difference === 0;
}

export function constantTimeEqualBytes(a, b) {
  if (a.length !== b.length) return false;
  let difference = 0;
  for (let index = 0; index < a.length; index += 1) {
    difference |= a[index] ^ b[index];
  }
  return difference === 0;
}

export function delay(ms) {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

export function nowIso() {
  return new Date().toISOString();
}

export function nowMs() {
  return Date.now();
}

/* ------------------------------------------------------------------ */
/* Client identity (never persists a plaintext IP)                     */
/* ------------------------------------------------------------------ */

/**
 * The only trusted client address is Cloudflare's `CF-Connecting-IP`. `X-Forwarded-For`
 * and `X-Real-IP` are attacker-controlled request headers: trusting them would let a client
 * rotate a forged address per request to defeat rate limits and the admin login lockout.
 */
export function getClientIp(request) {
  const candidate = (request.headers.get("cf-connecting-ip") || "").trim();
  if (candidate && candidate.length <= 64 && /^[0-9a-fA-F:.]+$/.test(candidate)) {
    return candidate;
  }
  return "unknown";
}

/** Collapse IPv6 to its /64 prefix so host-bit rotation cannot reset per-network limits. */
export function normalizeRateLimitAddress(ip) {
  const value = String(ip || "");
  const mapped = value.match(/^::ffff:(\d{1,3}(?:\.\d{1,3}){3})$/i);
  if (mapped) return mapped[1];
  if (!value.includes(":")) return value;
  const [head, tail] = value.split("::");
  const headGroups = head ? head.split(":") : [];
  let groups = headGroups;
  if (tail !== undefined) {
    const tailGroups = tail ? tail.split(":") : [];
    const fill = Math.max(0, 8 - headGroups.length - tailGroups.length);
    groups = [...headGroups, ...Array(fill).fill("0"), ...tailGroups];
  }
  if (groups.length < 4 || groups.some((group) => !/^[0-9a-f]{1,4}$/i.test(group))) {
    return value;
  }
  return `${groups
    .slice(0, 4)
    .map((group) => group.toLowerCase().replace(/^0+/, "") || "0")
    .join(":")}::/64`;
}

/** Daily-rotating salted hash for rate-limit identity — unlinkable across days. */
export async function hashClientIp(request, env) {
  const day = new Date().toISOString().slice(0, 10);
  const address = normalizeRateLimitAddress(getClientIp(request));
  return sha256Hex(`${address}:${day}:${env.HASH_PEPPER}`);
}

/**
 * Salted /24 (IPv4) or /48 (IPv6) prefix hash for sybil clustering.
 *
 * The raw address never leaves this function, the prefix is never persisted, and the
 * hash is salted with the deployment pepper. IPv4-mapped IPv6 collapses to IPv4 first.
 */
export async function hashSubnetPrefix(request, env) {
  const address = getClientIp(request);
  if (!address || address === "unknown") return "";
  const mapped = address.match(/^::ffff:(\d{1,3}(?:\.\d{1,3}){3})$/i);
  const value = mapped ? mapped[1] : address;
  let prefix = "";
  if (!value.includes(":")) {
    const octets = value.split(".");
    if (octets.length !== 4 || octets.some((part) => !/^\d{1,3}$/.test(part) || Number(part) > 255)) {
      return "";
    }
    prefix = `${octets[0]}.${octets[1]}.${octets[2]}.0/24`;
  } else {
    const [head, tail] = value.split("::");
    const headGroups = head ? head.split(":") : [];
    const tailGroups = tail !== undefined && tail ? tail.split(":") : [];
    const fill = tail !== undefined ? Math.max(0, 8 - headGroups.length - tailGroups.length) : 0;
    const groups = [...headGroups, ...Array(fill).fill("0"), ...tailGroups];
    if (groups.length < 3 || groups.some((group) => !/^[0-9a-f]{1,4}$/i.test(group))) return "";
    prefix = `${groups
      .slice(0, 3)
      .map((group) => group.toLowerCase().replace(/^0+/, "") || "0")
      .join(":")}::/48`;
  }
  return sha256Hex(`subnet:${prefix}:${env.HASH_PEPPER}`);
}

/** Cloudflare-resolved ASN, read only in memory. Never persisted as a raw value. */
export function getAsn(request) {
  const value = request?.cf?.asn;
  const parsed = Number(value);
  return Number.isFinite(parsed) && parsed > 0 ? Math.trunc(parsed) : 0;
}

/** Datacenter/cloud ASNs where consumer quest traffic is implausible. */
export const DATACENTER_ASNS = new Set([
  13335, 16509, 14618, 15169, 396982, 8075, 14061, 63949, 16276, 24940, 20473, 31898,
  45102, 132203, 54113, 9009, 136907, 210644, 60781, 200130,
]);

/** Parse the authoritative Orb amount from a catalog reward label. Non-Orb rewards are 0. */
export function parseRewardOrbs(reward) {
  const match = String(reward || "").match(/([0-9][0-9,]*)\s*orb/i);
  if (!match) return 0;
  const parsed = Number(match[1].replace(/,/g, ""));
  if (!Number.isFinite(parsed)) return 0;
  return Math.min(5000, Math.max(0, Math.trunc(parsed)));
}

/** Strict numeric SemVer comparison: returns true when `version >= minimum`. */
export function versionAtLeast(version, minimum) {
  const parse = (value) => {
    const match = String(value || "").trim().match(/^v?(\d+)\.(\d+)\.(\d+)$/);
    return match ? match.slice(1).map(Number) : null;
  };
  const left = parse(version);
  const right = parse(minimum);
  if (!left || !right) return false;
  for (let index = 0; index < 3; index += 1) {
    if (left[index] > right[index]) return true;
    if (left[index] < right[index]) return false;
  }
  return true;
}

/** Canonical byte string the desktop signs. Keep in lockstep with `device_identity.rs`. */
export function canonicalSignatureMessage(timestamp, nonce, bodySha256) {
  return `lq1\n${timestamp}\n${nonce}\n${bodySha256}`;
}

export function hexBytes(hex) {
  const clean = String(hex || "").trim();
  if (!/^[0-9a-f]*$/i.test(clean) || clean.length % 2 !== 0) return null;
  return hexToBytes(clean);
}

/** Verify a raw Ed25519 signature. Returns false on any malformed input. */
export async function verifyEd25519(publicKeyHex, message, signatureHex) {
  try {
    const keyBytes = hexBytes(publicKeyHex);
    const signature = hexBytes(signatureHex);
    if (!keyBytes || keyBytes.length !== 32 || !signature || signature.length !== 64) return false;
    const key = await crypto.subtle.importKey("raw", keyBytes, { name: "Ed25519" }, false, ["verify"]);
    return await crypto.subtle.verify(
      { name: "Ed25519" },
      key,
      signature,
      new TextEncoder().encode(message)
    );
  } catch {
    return false;
  }
}

/**
 * Read the live release policy table, falling back to conservative defaults.
 *
 * Dual-channel model: `stable` and `beta` are rollout channels over one signed binary
 * stream. A beta build is a *higher* plain-SemVer patch that the beta feed advertises
 * first; promotion moves that same, already-signature-verified manifest into the
 * stable feed. Beta is never encoded as `x.y.z-beta.N` because the Tauri updater and
 * `check-version.mjs` both require strict `x.y.z`.
 */
export async function readReleaseConfig(db) {
  const defaults = {
    requireSignatures: false,
    signatureRequiredVersion: "1.9.12",
    minSupportedVersion: "1.8.0",
    sessionMinSeconds: 840,
    sessionMaxSeconds: 21600,
    subnetDeviceBurst: 12,
    betaVersion: "",
    betaPublishedAt: "",
    betaRolloutPct: 0,
    betaGateSha: "",
    stableVersion: "",
    stableRolloutPct: 100,
  };
  if (!db) return defaults;
  try {
    const rows = await db.prepare("SELECT key, value FROM release_config").all();
    const map = Object.fromEntries((rows.results || []).map((row) => [row.key, row.value]));
    const pct = (value, fallback) => {
      const parsed = Number(value);
      return Number.isInteger(parsed) && parsed >= 0 && parsed <= 100 ? parsed : fallback;
    };
    return {
      requireSignatures: map.require_signatures === "1",
      signatureRequiredVersion: map.signature_required_version || defaults.signatureRequiredVersion,
      minSupportedVersion: map.min_supported_version || defaults.minSupportedVersion,
      sessionMinSeconds: Number(map.session_min_seconds) || defaults.sessionMinSeconds,
      sessionMaxSeconds: Number(map.session_max_seconds) || defaults.sessionMaxSeconds,
      subnetDeviceBurst: Number(map.subnet_device_burst) || defaults.subnetDeviceBurst,
      betaVersion: /^\d+\.\d+\.\d+$/.test(map.beta_version || "") ? map.beta_version : "",
      betaPublishedAt: map.beta_published_at || "",
      betaRolloutPct: pct(map.beta_rollout_pct, defaults.betaRolloutPct),
      betaGateSha: /^[0-9a-f]{64}$/i.test(map.beta_gate_sha || "") ? map.beta_gate_sha.toLowerCase() : "",
      stableVersion: /^\d+\.\d+\.\d+$/.test(map.stable_version || "") ? map.stable_version : "",
      stableRolloutPct: pct(map.stable_rollout_pct, defaults.stableRolloutPct),
    };
  } catch {
    return defaults;
  }
}

/**
 * Deterministic per-device rollout bucket in `[0, 100)`.
 *
 * The device key is already a client-side SHA-256 prefix (never a raw id). Peppering it
 * server-side keeps the bucket unguessable and keeps a single device stable across
 * deploys. A missing key yields `100` so an unidentified caller only ever receives a
 * 100% rollout — never a partial one.
 */
export async function rolloutBucket(deviceKey, pepper) {
  const key = String(deviceKey || "").trim().toLowerCase();
  if (!/^[0-9a-f]{8,64}$/.test(key)) return 100;
  const digest = await sha256Hex(`rollout:${key}:${pepper || ""}`);
  return parseInt(digest.slice(0, 8), 16) % 100;
}

/**
 * Aggregate updater check counter. One upsert per call, no identifiers: the row only says
 * "this channel produced this outcome today". Failures are swallowed so telemetry can never
 * break update delivery.
 */
export async function recordUpdateCheck(db, channel, outcome) {
  if (!db) return;
  const safeChannel = channel === "beta" ? "beta" : "stable";
  const safeOutcome = ["served", "current", "held", "halted"].includes(outcome) ? outcome : "current";
  const day = new Date().toISOString().slice(0, 10);
  try {
    await db
      .prepare(
        `INSERT INTO update_check_stats (day, channel, outcome, count) VALUES (?, ?, ?, 1)
         ON CONFLICT(day, channel, outcome) DO UPDATE SET count = count + 1`
      )
      .bind(day, safeChannel, safeOutcome)
      .run();
  } catch {
    /* metrics are best-effort */
  }
}

/* ------------------------------------------------------------------ */
/* Ed25519 request proof                                               */
/* ------------------------------------------------------------------ */

export const SIGNATURE_HEADERS = [
  "x-lq-pubkey",
  "x-lq-timestamp",
  "x-lq-nonce",
  "x-lq-signature",
];

/**
 * Evaluate the optional Ed25519 proof carried in `X-LQ-*` headers.
 *
 * - absent headers: `{ present: false }` (caller decides whether that is acceptable)
 * - partial or malformed headers: `{ present: true, ok: false }` — always fail closed
 * - bad timestamp/nonce/signature: `{ present: true, ok: false }`
 */
export async function evaluateSignatureHeaders(request, bodySha256, registeredKey = "") {
  const values = SIGNATURE_HEADERS.map((name) => (request.headers.get(name) || "").trim());
  const present = values.some(Boolean);
  if (!present) return { present: false, ok: false };
  const [publicKey, timestampRaw, nonce, signature] = values;
  if (!publicKey || !timestampRaw || !nonce || !signature) {
    return { present: true, ok: false, reason: "incomplete" };
  }
  if (!/^[0-9a-f]{64}$/i.test(publicKey) || !/^[0-9a-f]{128}$/i.test(signature)) {
    return { present: true, ok: false, reason: "malformed" };
  }
  if (!/^[A-Za-z0-9_-]{8,128}$/.test(nonce)) {
    return { present: true, ok: false, reason: "nonce" };
  }
  const timestamp = Number(timestampRaw);
  if (!Number.isFinite(timestamp) || Math.abs(Date.now() - timestamp) > 5 * 60 * 1000) {
    return { present: true, ok: false, reason: "clock" };
  }
  const keyMismatch = Boolean(registeredKey && registeredKey.toLowerCase() !== publicKey.toLowerCase());
  const message = canonicalSignatureMessage(timestampRaw, nonce, bodySha256);
  const valid = await verifyEd25519(publicKey, message, signature);
  if (!valid) return { present: true, ok: false, reason: "signature" };
  return { present: true, ok: true, publicKey: publicKey.toLowerCase(), timestamp, nonce, keyMismatch };
}

/** Harmless token used to advertise enforcement without leaking risk internals. */
export function signatureFailureResponse(origin) {
  return jsonResponse({ success: false, error: "Request verification failed." }, 401, origin);
}


/** Persistent non-rotating network-ban hash; namespaces the normalized address. */
export async function hashClientNetwork(request, env) {
  // Normalize IPv6 host bits first. Hashing the raw address let a single /64 rotate its
  // way out of network bans and per-network economy ceilings.
  const address = normalizeRateLimitAddress(getClientIp(request));
  return sha256Hex(`net:${address}:${env.HASH_PEPPER}`);
}

export async function hashUa(request, env) {
  return sha256Hex(`${request.headers.get("user-agent") || "unknown"}:${env.HASH_PEPPER}`);
}

/* ------------------------------------------------------------------ */
/* HTTP helpers                                                        */
/* ------------------------------------------------------------------ */

function corsHeaders(origin) {
  const allowed = getAllowedOrigin(origin);
  if (!allowed) return {};
  return {
    "Access-Control-Allow-Origin": allowed,
    "Access-Control-Allow-Methods": "GET, POST, OPTIONS",
    "Access-Control-Allow-Headers":
      "Content-Type, X-CSRF-Token, X-Admin-CSRF, X-LQ-Pubkey, X-LQ-Timestamp, X-LQ-Nonce, X-LQ-Signature, X-LQ-Session, X-LQ-Handoff, X-LQ-Channel, X-LQ-Device",
    "Access-Control-Expose-Headers": "X-LQ-Handoff, X-Admin-CSRF, X-CSRF-Token",
    "Access-Control-Max-Age": "86400",
    "Cross-Origin-Resource-Policy": "cross-origin",
    Vary: "Origin",
  };
}

export function getAllowedOrigin(origin) {
  if (!origin) return null;
  if (ALLOWED_ORIGINS.includes(origin)) return origin;
  try {
    const url = new URL(origin);
    if (
      (url.protocol === "http:" || url.protocol === "https:" || url.protocol === "tauri:" || url.protocol === "app:") &&
      (url.hostname === "tauri.localhost" || url.hostname === "ipc.localhost" || url.hostname === "localhost")
    ) {
      return origin;
    }
  } catch {}
  return null;
}

export function jsonResponse(payload, status, origin, extraHeaders = {}) {
  const isAllowedCors = Boolean(getAllowedOrigin(origin));
  const headers = new Headers({
    "Content-Type": "application/json; charset=utf-8",
    "Cache-Control": "no-store, max-age=0",
    Pragma: "no-cache",
    "X-Content-Type-Options": "nosniff",
    "X-Robots-Tag": "noindex, nofollow",
    "X-Frame-Options": "DENY",
    "Referrer-Policy": "no-referrer",
    "Permissions-Policy": "camera=(), microphone=(), geolocation=(), payment=(), usb=()",
    "Cross-Origin-Resource-Policy": isAllowedCors ? "cross-origin" : "same-origin",
    ...corsHeaders(origin),
  });
  for (const [key, value] of Object.entries(extraHeaders)) {
    if (key.toLowerCase() === "set-cookie" && Array.isArray(value)) {
      for (const cookie of value) headers.append("Set-Cookie", cookie);
    } else {
      headers.set(key, value);
    }
  }
  return new Response(JSON.stringify(payload), { status, headers });
}

export function makeCookie(name, value, { maxAge = 3600, path = "/", httpOnly = true, secure = true } = {}) {
  return `${name}=${value}; Path=${path}; Max-Age=${maxAge}; SameSite=Strict${httpOnly ? "; HttpOnly" : ""}${secure ? "; Secure" : ""}`;
}

export function getCookie(request, name) {
  const cookieHeader = request.headers.get("Cookie") || "";
  for (const part of cookieHeader.split(";")) {
    const [key, ...value] = part.trim().split("=");
    if (key === name) return value.join("=");
  }
  return "";
}

/** A write is only trusted when Origin is exactly this host and Sec-Fetch-Site agrees. */
export function isStrictSameOriginRequest(request, url) {
  const origin = request.headers.get("Origin");
  const fetchSite = request.headers.get("Sec-Fetch-Site");
  if (!origin || origin !== url.origin) return false;
  if (fetchSite && fetchSite !== "same-origin") return false;
  return true;
}

/* ------------------------------------------------------------------ */
/* Payload shield                                                      */
/* ------------------------------------------------------------------ */

export function jsonTooDeep(value) {
  const stack = [[value, 0]];
  while (stack.length) {
    const [node, depth] = stack.pop();
    if (depth > MAX_JSON_DEPTH) return true;
    if (node && typeof node === "object") {
      for (const key of Object.keys(node)) stack.push([node[key], depth + 1]);
    }
  }
  return false;
}

export function jsonHasForbiddenKey(value) {
  const stack = [value];
  while (stack.length) {
    const node = stack.pop();
    if (!node || typeof node !== "object") continue;
    for (const key of Object.keys(node)) {
      if (FORBIDDEN_KEYS.has(key)) return true;
      stack.push(node[key]);
    }
  }
  return false;
}

/** Charter §6.2 credential shield — reject tokens/bearer credentials before they reach D1. */
const CREDENTIAL_PATTERNS = [
  /[\w-]{24}\.[\w-]{6}\.[\w-]{27,}/,
  /mfa\.[\w-]{84}/,
  /\bBearer\s+[A-Za-z0-9._~+/-]+=*/i,
  /\bpassword\b/i,
  /\bauthorization\b/i,
];

const CREDENTIAL_KEYS = new Set([
  "token",
  "accesstoken",
  "access_token",
  "authtoken",
  "discordtoken",
  "sessiontoken",
  "bearer",
  "password",
  "authorization",
  "cookie",
  "cookies",
]);

function findCredentialKey(value, depth = 0) {
  if (!value || typeof value !== "object" || depth > 4) return null;
  for (const [key, nested] of Object.entries(value)) {
    const normalized = String(key).toLowerCase().replace(/[^a-z_]/g, "");
    if (CREDENTIAL_KEYS.has(normalized)) return key;
    const nestedHit = findCredentialKey(nested, depth + 1);
    if (nestedHit) return nestedHit;
  }
  return null;
}

/** Returns { payload } or { status, error }. */
export async function readShieldedJson(request, maxLength = 16384) {
  const contentType = (request.headers.get("content-type") || "").toLowerCase();
  if (!contentType.includes("application/json")) {
    return { status: 415, error: "Content-Type must be application/json." };
  }
  const contentLength = Number(request.headers.get("content-length") || 0);
  if (contentLength > maxLength) {
    return { status: 413, error: "Payload exceeds size limit." };
  }
  let text;
  try {
    // Content-Length is optional (chunked bodies), so enforce the ceiling while streaming
    // instead of buffering an unbounded body into memory first.
    if (request.body && typeof request.body.getReader === "function") {
      const reader = request.body.getReader();
      const decoder = new TextDecoder();
      let total = 0;
      let out = "";
      try {
        for (;;) {
          const { done, value } = await reader.read();
          if (done) break;
          total += value.byteLength;
          if (total > maxLength) {
            await reader.cancel().catch(() => undefined);
            return { status: 413, error: "Payload exceeds size limit." };
          }
          out += decoder.decode(value, { stream: true });
        }
        out += decoder.decode();
      } catch {
        return { status: 400, error: "Request body could not be read." };
      }
      text = out;
    } else {
      text = await request.text();
    }
  } catch {
    return { status: 400, error: "Request body could not be read." };
  }
  if (text.length > maxLength) {
    return { status: 413, error: "Payload exceeds size limit." };
  }
  let payload;
  try {
    payload = JSON.parse(text);
  } catch {
    return { status: 400, error: "Invalid JSON body." };
  }
  if (jsonTooDeep(payload)) {
    return { status: 400, error: "JSON nesting exceeds limit." };
  }
  if (jsonHasForbiddenKey(payload)) {
    return { status: 400, error: "Payload rejected: reserved object keys." };
  }
  if (CREDENTIAL_PATTERNS.some((pattern) => pattern.test(text)) || findCredentialKey(payload)) {
    return { status: 400, error: "Payload rejected: credential patterns are never accepted." };
  }
  return { payload, text };
}

/* ------------------------------------------------------------------ */
/* D1 rate limiter (weighted, fixed window)                            */
/* ------------------------------------------------------------------ */

export async function consumeRateLimit(db, key, amount, limit, windowSeconds, bucket) {
  // Opportunistic GC: one in every 64 buckets clears rows that can no longer influence
  // any decision, so `rate_limits` cannot grow without bound.
  if (bucket % 64 === 0) {
    try {
      await db.prepare("DELETE FROM rate_limits WHERE window_start < ?").bind(bucket - 2).run();
    } catch {
      // Cleanup is best-effort; never fail an ingestion because of it.
    }
  }
  const row = await db
    .prepare(
      "INSERT INTO rate_limits (rate_key, window_start, count) VALUES (?, ?, ?) ON CONFLICT(rate_key) DO UPDATE SET count = count + ? RETURNING count"
    )
    .bind(key, bucket, amount, amount)
    .first();
  return Number(row?.count || 0) <= limit;
}

export async function checkRateLimit(db, ipHash, scope, limit, windowSeconds) {
  const bucket = Math.floor(Date.now() / 1000 / windowSeconds);
  return consumeRateLimit(db, `${ipHash}:${scope}:${bucket}`, 1, limit, windowSeconds, bucket);
}

/** Weighted rolling cap — `amount` is a unit of work (events, orbs, minutes). */
export async function checkWeightedLimit(db, identity, scope, amount, limit, windowSeconds) {
  const safeAmount = Math.max(0, Math.round(Number(amount) || 0));
  if (safeAmount === 0) return true;
  const bucket = Math.floor(Date.now() / 1000 / windowSeconds);
  return consumeRateLimit(db, `${identity}:${scope}:${bucket}`, safeAmount, limit, windowSeconds, bucket);
}
