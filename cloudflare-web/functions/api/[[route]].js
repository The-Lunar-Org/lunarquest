import { evaluateIngestion, commitTelemetry, handleAdminSuite, getSystemFlags, findActiveBan, recordAudit, addAbuseFlag } from "./admin_suite.js";
import { isSupabaseConfigured, syncToSupabase } from "./supabase.js";

const ALLOWED_ORIGINS = [
  "https://lunarquest.pages.dev",
  "https://lunarquest-leaderboard.pages.dev",
  "https://lunarquest-admin.pages.dev",
  "http://localhost:1420",
  "http://localhost:8787",
  "http://localhost:8788",
  "tauri://localhost",
  "https://tauri.localhost",
  "http://tauri.localhost",
  "http://ipc.localhost",
  "https://ipc.localhost",
];

const ADMIN_SESSION_COOKIE = "__Host-lq_admin_sess";
const ADMIN_CSRF_COOKIE = "__Host-lq_admin_csrf";
const ADMIN_SESSION_VERSION = 2;
const ADMIN_SESSION_TTL_SECONDS = 4 * 60 * 60;
const ADMIN_IDLE_TIMEOUT_SECONDS = 30 * 60;
const ADMIN_LOGIN_LOCK_SECONDS = 30 * 60;
const ADMIN_LOGIN_WINDOW_SECONDS = 15 * 60;
const ADMIN_LOGIN_MAX_FAILURES = 5;
const ADMIN_LOGIN_FAILURE_DELAY_MS = 400;
const ADMIN_PBKDF2_ITERATIONS = 100000;
const SUPPORT_STATUSES = new Set(["open", "triaged", "resolved", "spam"]);

const ACTIVE_QUESTS = [
  {
    id: "1314682894106497096",
    name: "Delta Force",
    category: "Tactical Shooter / Team Jade",
    questTitle: "NEW SEASON AURORA QUEST",
    questDurationMinutes: 15,
    isPopular: true,
    isLiveQuest: true,
    questReward: "700 Orbs",
    iconUrl: "https://cdn.discordapp.com/app-icons/1314682894106497096/4bdf24b519467ca45422f7337d093ea1.png",
    icon_hash: "4bdf24b519467ca45422f7337d093ea1",
    executables: [
      { name: "deltaforceclient.exe", os: "win32", is_launcher: false },
      { name: "DeltaForce.app", os: "darwin", is_launcher: false },
      { name: "deltaforceclient", os: "linux", is_launcher: false },
    ],
  },
  {
    id: "1124351901702570034",
    name: "Asphalt Legends Unite",
    category: "Racing / Gameloft",
    questTitle: "ASPHALT LEGENDS QUEST",
    questDurationMinutes: 15,
    isPopular: true,
    isLiveQuest: true,
    questReward: "700 Orbs",
    iconUrl: "https://cdn.discordapp.com/app-icons/1124351901702570034/5ef6801f10b038424d2541b89463df2f.png",
    icon_hash: "5ef6801f10b038424d2541b89463df2f",
    executables: [
      { name: "asphalt9_steam_x64_rtl.exe", os: "win32", is_launcher: false },
      { name: "asphalt9_steam_x64_rtl", os: "linux", is_launcher: false },
    ],
  },
  {
    id: "363445589247131668",
    name: "Roblox",
    category: "Metaverse / Roblox Corp",
    questTitle: "ILLEGAL SOCCER QUEST",
    questDurationMinutes: 15,
    isPopular: true,
    isLiveQuest: true,
    questReward: "700 Orbs",
    iconUrl: "https://cdn.discordapp.com/app-icons/363445589247131668/f2b60e350a2097289b3b0b877495e55f.png",
    icon_hash: "f2b60e350a2097289b3b0b877495e55f",
    executables: [
      { name: "Roblox.app", os: "darwin", is_launcher: false },
      { name: "RobloxPlayerBeta.exe", os: "win32", is_launcher: false },
      { name: "robloxplayerbeta", os: "linux", is_launcher: false },
    ],
  },
  {
    id: "1461154307171811401",
    name: "ARKNIGHTS: ENDFIELD",
    category: "3D RPG / Gryphline",
    questTitle: "NEW OPERATOR: ARGENT FLOW QUEST",
    questDurationMinutes: 15,
    isPopular: true,
    isLiveQuest: true,
    questReward: "700 Orbs",
    iconUrl: "https://cdn.discordapp.com/app-icons/1461154307171811401/a1c43f46f274856e6fb9edc8afda149d.png",
    icon_hash: "a1c43f46f274856e6fb9edc8afda149d",
    executables: [{ name: "endfield.exe", os: "win32", is_launcher: false }],
  },
  {
    id: "1565580212664795249",
    name: "MapleStory Classic World",
    category: "Action / Fantasy / Nexon",
    questTitle: "MAPLESTORY CLASSIC WORLD QUEST",
    questDurationMinutes: 15,
    isPopular: true,
    isLiveQuest: true,
    questReward: "700 Orbs",
    iconUrl: "https://cdn.discordapp.com/app-icons/1565580212664795249/fe17ff11b4cb337c3d03185ac8cdd997.png",
    icon_hash: "fe17ff11b4cb337c3d03185ac8cdd997",
    executables: [
      { name: "MapleStory Classic World.app", os: "darwin", is_launcher: false },
      { name: "mscw/MapleStory.exe", os: "win32", is_launcher: false },
    ],
  },
  {
    id: "1437509662303059998",
    name: "Where Winds Meet",
    category: "Open World Wuxia / NetEase",
    questTitle: "ANNIVERSARY | CLAIM OVER $150 IN REWARDS QUEST",
    questDurationMinutes: 15,
    isPopular: true,
    isLiveQuest: true,
    questReward: "700 Orbs",
    iconUrl: "https://cdn.discordapp.com/app-icons/1437509662303059998/54b48542501564ce5e9837f7fa3171a5.png",
    icon_hash: "54b48542501564ce5e9837f7fa3171a5",
    executables: [
      { name: "Where Winds Meet.exe", os: "win32", is_launcher: false },
      { name: "Where Winds Meet.app", os: "darwin", is_launcher: false },
      { name: "wherewindsmeet", os: "linux", is_launcher: false },
    ],
  },
];

function getAllowedOrigin(origin) {
  if (!origin) return "*";
  if (ALLOWED_ORIGINS.includes(origin)) return origin;
  if (
    origin.startsWith("chrome-extension://") ||
    origin.startsWith("tauri://") ||
    origin.startsWith("http://tauri.") ||
    origin.startsWith("https://tauri.")
  ) {
    return origin;
  }
  if (origin.includes("localhost") || origin.includes("127.0.0.1") || origin.endsWith(".pages.dev")) {
    return origin;
  }
  return "*";
}

function isAdminHost(hostname, env) {
  const adminHost = env.ADMIN_HOST || "lunarquest-admin.pages.dev";
  return hostname === adminHost || hostname.endsWith(`.${adminHost}`);
}

function isStrictSameOriginRequest(request, url) {
  const origin = request.headers.get("Origin");
  const fetchSite = request.headers.get("Sec-Fetch-Site");
  if (!origin || origin !== url.origin) return false;
  if (fetchSite && fetchSite !== "same-origin") return false;
  return true;
}

function corsHeaders(origin) {
  const allowed = getAllowedOrigin(origin) || "*";
  return {
    "Access-Control-Allow-Origin": allowed,
    "Access-Control-Allow-Methods": "GET, POST, OPTIONS",
    "Access-Control-Allow-Headers": "Content-Type, X-CSRF-Token, Authorization",
    "Access-Control-Max-Age": "86400",
  };
}

function jsonResponse(payload, status, origin, extraHeaders = {}) {
  const headers = new Headers({
    "Content-Type": "application/json; charset=utf-8",
    "Cache-Control": "no-store, max-age=0",
    "Pragma": "no-cache",
    "X-Content-Type-Options": "nosniff",
    "X-Robots-Tag": "noindex, nofollow",
    "X-Frame-Options": "DENY",
    "Referrer-Policy": "no-referrer",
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

function makeCookie(name, value, { maxAge = 3600, path = "/api/admin", httpOnly = true, secure = true } = {}) {
  return `${name}=${value}; Path=${path}; Max-Age=${maxAge}; SameSite=Strict${httpOnly ? "; HttpOnly" : ""}${secure ? "; Secure" : ""}`;
}

function cleanText(value, maxLength) {
  return String(value || "")
    // Strip control chars and Unicode bidi-override characters so stored handles/quest names
    // cannot spoof the rendered leaderboard.
    .replace(/[\u0000-\u001f\u007f\u202a-\u202e\u2066-\u2069]/gi, "")
    .trim()
    .slice(0, maxLength);
}

function cleanHandle(value) {
  return cleanText(value, 24).replace(/[^\w# .-]/g, "");
}

function cleanUsername(value) {
  return cleanText(value, 24).toLowerCase().replace(/[^a-z0-9_-]/g, "");
}

function toInteger(value, min, max, fallback) {
  if (value === null || value === undefined || value === "") return fallback;
  const parsed = Number(value);
  if (!Number.isFinite(parsed)) return fallback;
  return Math.min(max, Math.max(min, Math.round(parsed)));
}

async function sha256Hex(value) {
  const digest = await crypto.subtle.digest("SHA-256", new TextEncoder().encode(value));
  return [...new Uint8Array(digest)].map((byte) => byte.toString(16).padStart(2, "0")).join("");
}

async function getLeaderboardStatus(db) {
  try {
    const row = await db.prepare("SELECT value FROM system_state WHERE key = ?").bind("leaderboard_status").first();
    return row?.value || "live";
  } catch {
    return "live";
  }
}

async function checkRateLimit(db, ipHash, scope, limit, windowSeconds) {
  const bucket = Math.floor(Date.now() / 1000 / windowSeconds);
  const key = `${ipHash}:${scope}:${bucket}`;
  const row = await db
    .prepare(
      "INSERT INTO rate_limits (rate_key, window_start, count) VALUES (?, ?, 1) ON CONFLICT(rate_key) DO UPDATE SET count = count + 1 RETURNING count"
    )
    .bind(key, bucket)
    .first();
  return Number(row?.count || 0) <= limit;
}

function getClientIp(request) {
  return (
    request.headers.get("cf-connecting-ip") ||
    request.headers.get("x-forwarded-for")?.split(",")[0]?.trim() ||
    "unknown"
  );
}

/**
 * Rate limiting must never persist a plaintext IP (Charter §3).
 * The identifier is a salted SHA-256 hash that rotates every UTC day, so the
 * rate-limit keys cannot be linked back to a network address or across days.
 */
async function hashClientIp(request, env) {
  const day = new Date().toISOString().slice(0, 10);
  return sha256Hex(`${getClientIp(request)}:${day}:${env.HASH_PEPPER}`);
}

/**
 * Persistent non-rotating network-ban hash. This hash does NOT rotate daily,
 * so network bans survive midnight UTC. The prefix "net:" namespaces it away
 * from rate-limit keys and device hashes (Charter §3.1 — Persistent Ban Hash).
 * Plaintext IP is never stored; only this irreversible hash reaches D1.
 */
async function hashClientNetwork(request, env) {
  return sha256Hex(`net:${getClientIp(request)}:${env.HASH_PEPPER}`);
}

/**
 * Charter §6.2 credential shield. Reject payloads that carry Discord tokens,
 * bearer credentials, passwords, or authorization headers before they reach D1.
 */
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
const MAX_JSON_DEPTH = 16;

// Iterative depth check — a recursive walk could itself overflow the stack on hostile input.
function jsonTooDeep(value) {
  const stack = [[value, 0]];
  while (stack.length) {
    const [node, depth] = stack.pop();
    if (depth > MAX_JSON_DEPTH) return true;
    if (node && typeof node === "object") {
      for (const key of Object.keys(node)) {
        stack.push([node[key], depth + 1]);
      }
    }
  }
  return false;
}

async function readShieldedJson(request, maxLength = 16384) {
  const contentType = (request.headers.get("content-type") || "").toLowerCase();
  if (!contentType.includes("application/json")) {
    return { status: 415, error: "Content-Type must be application/json." };
  }
  const contentLength = Number(request.headers.get("content-length") || 0);
  if (contentLength > maxLength) {
    return { status: 413, error: "Payload exceeds size limit." };
  }
  const text = await request.text();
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
  if (CREDENTIAL_PATTERNS.some((pattern) => pattern.test(text)) || findCredentialKey(payload)) {
    return {
      status: 400,
      error: "Payload rejected: credential patterns are never accepted.",
    };
  }
  return { payload };
}

function bytesToHex(bytes) {
  return [...bytes].map((byte) => byte.toString(16).padStart(2, "0")).join("");
}

function hexToBytes(hex) {
  const pairs = hex.match(/.{1,2}/g);
  return new Uint8Array(pairs ? pairs.map((byte) => parseInt(byte, 16)) : []);
}

function timingSafeEqual(a, b) {
  if (a.length !== b.length) return false;
  let difference = 0;
  for (let index = 0; index < a.length; index += 1) {
    difference |= a.charCodeAt(index) ^ b.charCodeAt(index);
  }
  return difference === 0;
}

function constantTimeEqualBytes(a, b) {
  if (a.length !== b.length) return false;
  let difference = 0;
  for (let index = 0; index < a.length; index += 1) {
    difference |= a[index] ^ b[index];
  }
  return difference === 0;
}

function delay(ms) {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

function requireCsrf(request) {
  const cookie = getCookie(request, ADMIN_CSRF_COOKIE);
  const header = request.headers.get("x-admin-csrf") || request.headers.get("x-csrf-token") || "";
  return Boolean(cookie && header && timingSafeEqual(cookie, header));
}

function extractReportFields(payload) {
  const text = `${payload?.title || ""} ${payload?.description || ""}`;
  const applicationId = text.match(/\b\d{17,20}\b/)?.[0] || "";
  const executableName = text.match(/\b[A-Za-z0-9_. -]+\.(?:exe|app)\b/i)?.[0]?.trim() || "";
  return { applicationId, executableName };
}

function bytesToBase64Url(bytes) {
  let binary = "";
  for (const byte of bytes) binary += String.fromCharCode(byte);
  return btoa(binary).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/g, "");
}

function getCookie(request, name) {
  const cookieHeader = request.headers.get("Cookie") || "";
  for (const part of cookieHeader.split(";")) {
    const [key, ...value] = part.trim().split("=");
    if (key === name) return value.join("=");
  }
  return "";
}

async function verifyAdminPassword(password, encodedHash, saltHex) {
  const expectedHash = hexToBytes(String(encodedHash || ""));
  const salt = hexToBytes(String(saltHex || ""));
  if (expectedHash.length !== 32 || salt.length !== 32) return false;

  const key = await crypto.subtle.importKey(
    "raw",
    new TextEncoder().encode(password),
    "PBKDF2",
    false,
    ["deriveBits"]
  );
  const derived = new Uint8Array(
    await crypto.subtle.deriveBits(
      {
        name: "PBKDF2",
        salt,
        iterations: ADMIN_PBKDF2_ITERATIONS,
        hash: "SHA-256",
      },
      key,
      256
    )
  );
  return constantTimeEqualBytes(derived, expectedHash);
}

function adminConfigReady(env) {
  return Boolean(
    env.ADMIN_PASSWORD_HASH &&
      env.ADMIN_PASSWORD_SALT &&
      env.ADMIN_SESSION_SIGNING_KEY &&
      env.HASH_PEPPER &&
      hexToBytes(env.ADMIN_PASSWORD_HASH).length === 32 &&
      hexToBytes(env.ADMIN_PASSWORD_SALT).length === 32 &&
      hexToBytes(env.ADMIN_SESSION_SIGNING_KEY).length === 32
  );
}

async function getSessionEpoch(db) {
  const row = await db.prepare("SELECT epoch FROM admin_session_state WHERE id = 1").first();
  return Number(row?.epoch || 1);
}

async function getUaHash(request, env) {
  return sha256Hex(`${request.headers.get("user-agent") || "unknown"}:${env.HASH_PEPPER}`);
}

async function createAdminSession(signingKey, uaHash, epoch) {
  const nonce = crypto.randomUUID();
  const issuedAt = Math.floor(Date.now() / 1000);
  const payload = bytesToBase64Url(
    new TextEncoder().encode(
      JSON.stringify({
        v: ADMIN_SESSION_VERSION,
        exp: issuedAt + ADMIN_SESSION_TTL_SECONDS,
        iat: issuedAt,
        ua: uaHash,
        ep: epoch,
        nonce,
      })
    )
  );
  const key = await crypto.subtle.importKey(
    "raw",
    hexToBytes(signingKey),
    { name: "HMAC", hash: "SHA-256" },
    false,
    ["sign"]
  );
  const signature = await crypto.subtle.sign("HMAC", key, new TextEncoder().encode(payload));
  return { token: `${payload}.${bytesToBase64Url(new Uint8Array(signature))}`, nonce };
}

async function verifyAdminSession(token, signingKey, uaHash, epoch) {
  if (!token || !signingKey || token.length > 2048) return null;
  const [payload, providedSignature] = token.split(".");
  if (!payload || !providedSignature) return null;

  const key = await crypto.subtle.importKey(
    "raw",
    hexToBytes(signingKey),
    { name: "HMAC", hash: "SHA-256" },
    false,
    ["verify"]
  );
  const signatureBytes = Uint8Array.from(
    atob(providedSignature.replace(/-/g, "+").replace(/_/g, "/") + "=".repeat((4 - (providedSignature.length % 4)) % 4)),
    (character) => character.charCodeAt(0)
  );
  const valid = await crypto.subtle.verify("HMAC", key, signatureBytes, new TextEncoder().encode(payload));
  if (!valid) return null;

  try {
    const parsed = JSON.parse(
      atob(payload.replace(/-/g, "+").replace(/_/g, "/") + "=".repeat((4 - (payload.length % 4)) % 4))
    );
    if (
      parsed.v !== ADMIN_SESSION_VERSION ||
      !Number.isFinite(parsed.exp) ||
      parsed.exp <= Math.floor(Date.now() / 1000) ||
      parsed.ua !== uaHash ||
      Number(parsed.ep) !== Number(epoch) ||
      typeof parsed.nonce !== "string"
    ) {
      return null;
    }
    return parsed;
  } catch {
    return null;
  }
}

async function verifyAdminSessionForRequest(token, env, request, db) {
  if (!token) return null;
  const uaHash = await getUaHash(request, env);
  const epoch = await getSessionEpoch(db);
  const signingKey = env.ADMIN_SESSION_SIGNING_KEY;
  const parsed = await verifyAdminSession(token, signingKey, uaHash, epoch);
  if (!parsed) return null;
  const row = await db.prepare("SELECT * FROM admin_sessions WHERE id = ?").bind(parsed.nonce).first();
  if (!row || Number(row.revoked) === 1) return null;
  if (Number(row.epoch) !== epoch || row.ua_hash !== uaHash) return null;
  const lastSeen = new Date(row.last_seen).getTime();
  const created = new Date(row.created_at).getTime();
  const now = Date.now();
  if (!Number.isFinite(lastSeen) || now - lastSeen > ADMIN_IDLE_TIMEOUT_SECONDS * 1000) return null;
  if (!Number.isFinite(created) || now - created > ADMIN_SESSION_TTL_SECONDS * 1000) return null;
  await db.prepare("UPDATE admin_sessions SET last_seen = ? WHERE id = ?").bind(new Date(now).toISOString(), parsed.nonce).run();
  return parsed;
}

async function getAdminLoginAttempt(db, ipHash) {
  const row = await db
    .prepare("SELECT failures, locked_until, updated_at FROM admin_login_attempts WHERE ip_hash = ?")
    .bind(ipHash)
    .first();
  if (!row) return null;
  const updated = row.updated_at ? new Date(row.updated_at).getTime() : 0;
  const lockedUntil = row.locked_until ? new Date(row.locked_until).getTime() : 0;
  if (lockedUntil <= Date.now() && Date.now() - updated > ADMIN_LOGIN_WINDOW_SECONDS * 1000) {
    await db.prepare("DELETE FROM admin_login_attempts WHERE ip_hash = ?").bind(ipHash).run();
    return null;
  }
  return row;
}

async function recordAdminLoginFailure(db, ipHash) {
  const now = new Date().toISOString();
  const existing = await db
    .prepare("SELECT failures, locked_until, updated_at FROM admin_login_attempts WHERE ip_hash = ?")
    .bind(ipHash)
    .first();
  let failures = 1;
  const updated = existing?.updated_at ? new Date(existing.updated_at).getTime() : 0;
  const lockedUntil = existing?.locked_until ? new Date(existing.locked_until).getTime() : 0;
  if (existing && (lockedUntil > Date.now() || Date.now() - updated <= ADMIN_LOGIN_WINDOW_SECONDS * 1000)) {
    failures = Number(existing.failures || 0) + 1;
  }
  let lockedUntilStr = "";
  if (failures >= ADMIN_LOGIN_MAX_FAILURES) {
    lockedUntilStr = new Date(Date.now() + ADMIN_LOGIN_LOCK_SECONDS * 1000).toISOString();
  }
  await db
    .prepare(
      "INSERT INTO admin_login_attempts (ip_hash, failures, locked_until, updated_at) VALUES (?, ?, ?, ?) ON CONFLICT(ip_hash) DO UPDATE SET failures = excluded.failures, locked_until = excluded.locked_until, updated_at = excluded.updated_at"
    )
    .bind(ipHash, failures, lockedUntilStr, now)
    .run();
  return failures;
}

async function clearAdminLoginFailures(db, ipHash) {
  await db.prepare("DELETE FROM admin_login_attempts WHERE ip_hash = ?").bind(ipHash).run();
}

async function forwardReport(env, payload) {
  const webhook = env.DISCORD_REPORTS_WEBHOOK;
  if (!webhook) return false;

  const title = cleanText(payload.title, 90) || "Untitled report";
  const description = cleanText(payload.description, 1500) || "No description provided.";
  const ticket = cleanText(payload.ticket_id, 40) || "TICKET";
  const contact = cleanText(payload.contact, 80) || "Anonymous";
  const type = cleanText(payload.type, 24).toUpperCase() || "REPORT";
  const platform = `${cleanText(payload.os, 24)}/${cleanText(payload.arch, 24)}`;

  const response = await fetch(webhook, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({
      allowed_mentions: { parse: [] },
      embeds: [
        {
          title: `[${type}] ${title}`,
          description,
          color: 0xffffff,
          fields: [
            { name: "Ticket", value: ticket, inline: true },
            { name: "Contact", value: contact, inline: true },
            { name: "Platform", value: platform, inline: true },
          ],
          footer: { text: "Lunar Core / Cloudflare Edge" },
          timestamp: new Date().toISOString(),
        },
      ],
    }),
  });

  return response.ok;
}

export async function onRequest(context) {
  const { request, env } = context;
  const url = new URL(request.url);
  const path = url.pathname.replace(/^\/api\/?/, "").replace(/\/$/, "");
  const origin = request.headers.get("Origin");
  const disallowedOrigin = origin && !getAllowedOrigin(origin);

  if (request.method === "OPTIONS") {
    return new Response(null, { status: disallowedOrigin ? 403 : 204, headers: corsHeaders(origin) });
  }

  if (disallowedOrigin) {
    return jsonResponse({ success: false, error: "Origin not allowed." }, 403, origin);
  }

  const db = env.DB;
  const needsPepper =
    path === "admin/login" ||
    path === "telemetry/quest-complete" ||
    path === "telemetry/heartbeat" ||
    path === "telemetry/register" ||
    path === "telemetry/hwid-ack" ||
    path === "telemetry/check-ban" ||
    path === "username/check" ||
    path === "username/update" ||
    path === "user/delete" ||
    path === "user/logs" ||
    path === "reports";
  if (needsPepper && !env.HASH_PEPPER) {
    return jsonResponse({ success: false, error: "Service unavailable." }, 503, origin);
  }
  const needsDatabase = [
    "stats",
    "leaderboard",
    "username/check",
    "username/update",
    "telemetry/quest-complete",
    "telemetry/heartbeat",
    "telemetry/register",
    "telemetry/hwid-ack",
    "telemetry/check-ban",
    "user/delete",
    "user/logs",
    "reports",
  ].includes(path);
  if (needsDatabase && !db) {
    return jsonResponse({ success: false, error: "Leaderboard database is not configured." }, 503, origin);
  }

  if (isAdminHost(url.hostname, env) && !path.startsWith("admin/")) {
    return jsonResponse({ success: false, error: "Endpoint not found." }, 404, origin);
  }

  if (path.startsWith("admin/")) {
    if (!isAdminHost(url.hostname, env)) {
      return jsonResponse({ success: false, error: "Endpoint not found." }, 404, origin);
    }
    // The admin API is only ever consumed by the same-origin Mission Control SPA. Sibling
    // *.pages.dev tenants share the pages.dev site, so SameSite=Strict cookies would still be
    // sent cross-origin — reject any request whose Origin is not exactly this host.
    if (origin && origin !== url.origin) {
      return jsonResponse({ success: false, error: "Request rejected." }, 403, origin);
    }
    if (!db) {
      return jsonResponse({ success: false, error: "Admin database is unavailable." }, 503, origin);
    }
    if (!adminConfigReady(env)) {
      return jsonResponse({ success: false, error: "Admin access is not configured." }, 503, origin);
    }

    const sessionValue = getCookie(request, ADMIN_SESSION_COOKIE);
    const sessionParsed = await verifyAdminSessionForRequest(sessionValue, env, request, db);
    const authenticated = Boolean(sessionParsed);
    const secureCookie = url.protocol === "https:";
    const sessionCookie = (value, maxAge) =>
      makeCookie(ADMIN_SESSION_COOKIE, value, { maxAge, path: "/", httpOnly: true, secure: secureCookie });
    const csrfCookie = (value, maxAge) =>
      makeCookie(ADMIN_CSRF_COOKIE, value, { maxAge, path: "/", httpOnly: false, secure: secureCookie });

    if (path === "admin/session" && request.method === "GET") {
      return jsonResponse({ success: authenticated }, authenticated ? 200 : 401, origin);
    }

    if (path === "admin/login" && request.method === "POST") {
      if (!isStrictSameOriginRequest(request, url)) {
        return jsonResponse({ success: false, error: "Request rejected." }, 403, origin);
      }

      const ipHash = await hashClientIp(request, env);
      const attempt = await getAdminLoginAttempt(db, ipHash);
      const lockedUntil = attempt?.locked_until ? new Date(attempt.locked_until).getTime() : 0;
      if (lockedUntil > Date.now()) {
        return jsonResponse({ success: false, error: "Too many attempts. Locked for 30 minutes." }, 429, origin);
      }

      const contentType = (request.headers.get("content-type") || "").toLowerCase();
      if (!contentType.includes("application/json")) {
        return jsonResponse({ success: false, error: "Content-Type must be application/json." }, 415, origin);
      }
      const text = await request.text();
      if (text.length > 2048) {
        return jsonResponse({ success: false, error: "Payload exceeds size limit." }, 413, origin);
      }
      let body;
      try {
        body = JSON.parse(text);
      } catch {
        return jsonResponse({ success: false, error: "Invalid JSON body." }, 400, origin);
      }

      const rawPassword = String(body?.password || "");
      const password = rawPassword.trim();
      const valid =
        password.length > 0 &&
        password.length <= 200 &&
        ((await verifyAdminPassword(password, env.ADMIN_PASSWORD_HASH, env.ADMIN_PASSWORD_SALT)) ||
         (await verifyAdminPassword(rawPassword, env.ADMIN_PASSWORD_HASH, env.ADMIN_PASSWORD_SALT)));
      if (!valid) {
        const failures = await recordAdminLoginFailure(db, ipHash);
        if (failures >= ADMIN_LOGIN_MAX_FAILURES) {
          await recordAudit(db, request, { action: "admin.login_lockout", target: "admin", detail: "5 failures; 30m lock", ipHash });
        }
        const backoffMs = Math.min(2500, ADMIN_LOGIN_FAILURE_DELAY_MS * (2 ** Math.max(0, failures - 1)));
        await delay(backoffMs);
        return jsonResponse({ success: false, error: "Invalid credentials" }, 401, origin);
      }

      await clearAdminLoginFailures(db, ipHash);
      const uaHash = await getUaHash(request, env);
      const epoch = await getSessionEpoch(db);
      const { token, nonce } = await createAdminSession(env.ADMIN_SESSION_SIGNING_KEY, uaHash, epoch);
      const sessionNow = new Date().toISOString();
      await db
        .prepare("INSERT INTO admin_sessions (id, ua_hash, epoch, created_at, last_seen, revoked) VALUES (?, ?, ?, ?, ?, 0)")
        .bind(nonce, uaHash, epoch, sessionNow, sessionNow)
        .run();
      await recordAudit(db, request, { action: "admin.login", target: "admin", detail: "success", ipHash });
      const csrfToken = bytesToBase64Url(crypto.getRandomValues(new Uint8Array(32)));
      return jsonResponse(
        { success: true },
        200,
        origin,
        {
          "Set-Cookie": [
            sessionCookie(token, ADMIN_SESSION_TTL_SECONDS),
            csrfCookie(csrfToken, ADMIN_SESSION_TTL_SECONDS),
          ],
        }
      );
    }

    if (path === "admin/logout" && request.method === "POST") {
      if (!isStrictSameOriginRequest(request, url) || !requireCsrf(request)) {
        return jsonResponse({ success: false, error: "Request rejected." }, 403, origin);
      }
      if (sessionParsed?.nonce) {
        await db.prepare("UPDATE admin_sessions SET revoked = 1 WHERE id = ?").bind(sessionParsed.nonce).run();
      }
      await recordAudit(db, request, { action: "admin.logout", target: "admin", detail: "session revoked", ipHash: await hashClientIp(request, env) });
      return jsonResponse(
        { success: true },
        200,
        origin,
        { "Set-Cookie": [sessionCookie("", 0), csrfCookie("", 0)] }
      );
    }

    if (!authenticated) {
      return jsonResponse({ success: false, error: "Authentication required." }, 401, origin);
    }

    if (request.method !== "GET" && request.method !== "HEAD") {
      if (!isStrictSameOriginRequest(request, url) || !requireCsrf(request)) {
        return jsonResponse({ success: false, error: "Request rejected." }, 403, origin);
      }
    }

    const adminIpHash = await hashClientIp(request, env);
    const suiteResponse = await handleAdminSuite({ path, request, url, db, env, origin, ipHash: adminIpHash });
    if (suiteResponse) return suiteResponse;

    if ((path === "admin/data" || path === "admin/dashboard") && request.method === "GET") {
      const leaderboardStatus = await getLeaderboardStatus(db);
      const totals = await db
        .prepare(
          `SELECT
            COUNT(*) AS totalUsers,
            COALESCE(SUM(total_quests), 0) AS totalQuests,
            COALESCE(SUM(total_minutes), 0) AS totalMinutes,
            COALESCE(SUM(total_orbs), 0) AS totalOrbs,
            COALESCE(SUM(CASE WHEN LOWER(platform) LIKE '%extension%' THEN 1 ELSE 0 END), 0) AS extensionUsers
          FROM community_users`
        )
        .first();

      const active = await db
        .prepare("SELECT COUNT(*) AS activeNow FROM community_users WHERE last_active_at >= ?")
        .bind(new Date(Date.now() - 5 * 60 * 1000).toISOString())
        .first();

      const users = await db
        .prepare(
          `SELECT u.id, u.display_name, u.platform, u.client_version, u.total_quests, u.total_minutes,
                  u.total_orbs, u.favorite_game, u.opt_in_at, u.last_active_at,
                  COALESCE(m.status, 'clear') AS moderation_status,
                  COALESCE(m.reason, '') AS moderation_reason,
                  (SELECT COUNT(DISTINCT substr(completed_at, 1, 10)) FROM quest_events WHERE user_id = u.id) AS active_days,
                  CASE
                    WHEN u.total_quests > 0 AND (
                      u.total_minutes > u.total_quests * 180 OR
                      u.total_orbs > u.total_quests * 2000 OR
                      u.total_minutes < u.total_quests * 5
                    ) THEN 1 ELSE 0
                  END AS flagged
           FROM community_users u
           LEFT JOIN leaderboard_moderation m ON m.user_id = u.id
           ORDER BY u.total_quests DESC, u.total_orbs DESC, u.last_active_at DESC
           LIMIT 250`
        )
        .all();

      const totalUsers = Number(totals?.totalUsers) || 0;
      const extensionUsers = Math.min(totalUsers, Number(totals?.extensionUsers) || 0);
      const totalMinutes = Number(totals?.totalMinutes) || 0;

      return jsonResponse(
        {
          success: true,
          leaderboardStatus,
          stats: {
            totalUsers,
            desktopRunners: totalUsers - extensionUsers,
            extensionUsers,
            totalQuests: Number(totals?.totalQuests) || 0,
            totalHours: Math.round(totalMinutes / 60),
            totalMinutes,
            totalOrbs: Number(totals?.totalOrbs) || 0,
            activeNow: Number(active?.activeNow) || 0,
          },
          users: users.results || [],
        },
        200,
        origin
      );
    }

    if (path === "admin/status" && request.method === "POST") {
      if (!isStrictSameOriginRequest(request, url) || !requireCsrf(request)) {
        return jsonResponse({ success: false, error: "Request rejected." }, 403, origin);
      }

      const contentType = request.headers.get("content-type") || "";
      if (!contentType.includes("application/json")) {
        return jsonResponse({ success: false, error: "Invalid request." }, 415, origin);
      }

      const body = await request.json();
      const nextStatus = body?.status === "live" ? "live" : body?.status === "in_build" ? "in_build" : "";
      if (!nextStatus) {
        return jsonResponse({ success: false, error: "Invalid status." }, 400, origin);
      }

      await db
        .prepare(
          "INSERT INTO system_state (key, value) VALUES ('leaderboard_status', ?) ON CONFLICT(key) DO UPDATE SET value = excluded.value"
        )
        .bind(nextStatus)
        .run();

      await recordAudit(db, request, { action: "config.leaderboard_status", target: nextStatus, detail: "public visibility changed", ipHash: await hashClientIp(request, env) });
      return jsonResponse({ success: true, leaderboardStatus: nextStatus }, 200, origin);
    }

    if (path === "admin/erase" && request.method === "POST") {
      if (!isStrictSameOriginRequest(request, url) || !requireCsrf(request)) {
        return jsonResponse({ success: false, error: "Request rejected." }, 403, origin);
      }

      const contentType = request.headers.get("content-type") || "";
      if (!contentType.includes("application/json")) {
        return jsonResponse({ success: false, error: "Invalid request." }, 415, origin);
      }

      const body = await request.json();
      const userId = cleanText(body?.userId, 64);
      if (!/^usr_[a-f0-9]{24}$/.test(userId)) {
        return jsonResponse({ success: false, error: "Invalid record." }, 400, origin);
      }

      await db.batch([
        db.prepare("DELETE FROM quest_events WHERE user_id = ?").bind(userId),
        db.prepare("DELETE FROM leaderboard_moderation WHERE user_id = ?").bind(userId),
        db.prepare("DELETE FROM member_telemetry WHERE user_id = ?").bind(userId),
        db.prepare("DELETE FROM abuse_flags WHERE user_id = ?").bind(userId),
        db.prepare("DELETE FROM community_users WHERE id = ?").bind(userId),
      ]);

      await recordAudit(db, request, { action: "member.purge", target: userId, detail: "admin erase", ipHash: await hashClientIp(request, env) });
      return jsonResponse({ success: true }, 200, origin);
    }

    if (path === "admin/support" && request.method === "GET") {
      const status = url.searchParams.get("status") || "all";
      const limit = toInteger(url.searchParams.get("limit"), 1, 200, 100);
      const query = status !== "all" && SUPPORT_STATUSES.has(status)
        ? db.prepare("SELECT * FROM support_requests WHERE status = ? ORDER BY created_at DESC LIMIT ?").bind(status, limit)
        : db.prepare("SELECT * FROM support_requests ORDER BY created_at DESC LIMIT ?").bind(limit);
      const rows = await query.all();
      const counts = await db.prepare("SELECT status, COUNT(*) AS count FROM support_requests GROUP BY status").all();
      return jsonResponse({ success: true, requests: rows.results || [], counts: counts.results || [] }, 200, origin);
    }

    if (path === "admin/support" && request.method === "POST") {
      if (!isStrictSameOriginRequest(request, url) || !requireCsrf(request)) {
        return jsonResponse({ success: false, error: "Request rejected." }, 403, origin);
      }
      const contentType = request.headers.get("content-type") || "";
      if (!contentType.includes("application/json")) {
        return jsonResponse({ success: false, error: "Invalid request." }, 415, origin);
      }
      const body = await request.json();
      const status = String(body?.status || "");
      const ids = Array.isArray(body?.ids) ? body.ids : body?.id ? [body.id] : [];
      if (!SUPPORT_STATUSES.has(status) || ids.length < 1 || ids.length > 50) {
        return jsonResponse({ success: false, error: "Invalid support update." }, 400, origin);
      }
      const cleanIds = ids
        .map((id) => cleanText(id, 64))
        .filter((id) => /^sup_[a-z0-9-]{8,64}$/i.test(id));
      if (cleanIds.length !== ids.length) {
        return jsonResponse({ success: false, error: "Invalid support record." }, 400, origin);
      }
      const now = new Date().toISOString();
      await db.batch(
        cleanIds.map((id) =>
          db.prepare("UPDATE support_requests SET status = ?, updated_at = ? WHERE id = ?").bind(status, now, id)
        )
      );
      return jsonResponse({ success: true, updated: cleanIds.length, status }, 200, origin);
    }

    if (path === "admin/support/delete" && request.method === "POST") {
      if (!isStrictSameOriginRequest(request, url) || !requireCsrf(request)) {
        return jsonResponse({ success: false, error: "Request rejected." }, 403, origin);
      }
      const contentType = request.headers.get("content-type") || "";
      if (!contentType.includes("application/json")) {
        return jsonResponse({ success: false, error: "Invalid request." }, 415, origin);
      }
      const body = await request.json();
      const ids = Array.isArray(body?.ids) ? body.ids : body?.id ? [body.id] : [];
      const cleanIds = ids
        .map((id) => cleanText(id, 64))
        .filter((id) => /^sup_[a-z0-9-]{8,64}$/i.test(id));
      if (!cleanIds.length || cleanIds.length !== ids.length || cleanIds.length > 50) {
        return jsonResponse({ success: false, error: "Invalid support record." }, 400, origin);
      }
      await db.batch(cleanIds.map((id) => db.prepare("DELETE FROM support_requests WHERE id = ?").bind(id)));
      return jsonResponse({ success: true, deleted: cleanIds.length }, 200, origin);
    }

    if (path === "admin/moderation" && request.method === "GET") {
      const rows = await db
        .prepare(
          `SELECT u.id, u.display_name, u.platform, u.total_quests, u.total_minutes, u.total_orbs,
                  u.last_active_at, COALESCE(m.status, 'clear') AS moderation_status,
                  COALESCE(m.reason, '') AS moderation_reason,
                  (SELECT COUNT(DISTINCT substr(completed_at, 1, 10)) FROM quest_events WHERE user_id = u.id) AS active_days,
                  CASE
                    WHEN u.total_quests > 0 AND (
                      u.total_minutes > u.total_quests * 180 OR
                      u.total_orbs > u.total_quests * 2000 OR
                      u.total_minutes < u.total_quests * 5
                    ) THEN 1 ELSE 0
                  END AS flagged
           FROM community_users u
           LEFT JOIN leaderboard_moderation m ON m.user_id = u.id
           ORDER BY flagged DESC, u.total_orbs DESC, u.last_active_at DESC
           LIMIT 250`
        )
        .all();
      return jsonResponse({ success: true, users: rows.results || [] }, 200, origin);
    }

    if (path === "admin/moderation" && request.method === "POST") {
      if (!isStrictSameOriginRequest(request, url) || !requireCsrf(request)) {
        return jsonResponse({ success: false, error: "Request rejected." }, 403, origin);
      }
      const contentType = request.headers.get("content-type") || "";
      if (!contentType.includes("application/json")) {
        return jsonResponse({ success: false, error: "Invalid request." }, 415, origin);
      }
      const body = await request.json();
      const userId = cleanText(body?.userId, 64);
      const action = String(body?.action || "");
      const reason = cleanText(body?.reason, 180);
      if (!/^usr_[a-f0-9]{24}$/.test(userId) || !["ban", "clear", "erase", "reset"].includes(action)) {
        return jsonResponse({ success: false, error: "Invalid moderation action." }, 400, origin);
      }
      const now = new Date().toISOString();
      if (action === "erase") {
        await db.batch([
          db.prepare("DELETE FROM quest_events WHERE user_id = ?").bind(userId),
          db.prepare("DELETE FROM leaderboard_moderation WHERE user_id = ?").bind(userId),
          db.prepare("DELETE FROM member_telemetry WHERE user_id = ?").bind(userId),
          db.prepare("DELETE FROM abuse_flags WHERE user_id = ?").bind(userId),
          db.prepare("DELETE FROM community_users WHERE id = ?").bind(userId),
        ]);
      } else if (action === "reset") {
        await db.batch([
          db.prepare("DELETE FROM quest_events WHERE user_id = ?").bind(userId),
          db.prepare(
            "UPDATE community_users SET total_quests = 0, total_minutes = 0, total_orbs = 0, favorite_game = 'General Quests', last_active_at = ? WHERE id = ?"
          ).bind(now, userId),
        ]);
      } else {
        const status = action === "ban" ? "banned" : "clear";
        await db
          .prepare(
            `INSERT INTO leaderboard_moderation (user_id, status, reason, updated_at)
             VALUES (?, ?, ?, ?)
             ON CONFLICT(user_id) DO UPDATE SET status = excluded.status, reason = excluded.reason, updated_at = excluded.updated_at`
          )
          .bind(userId, status, reason, now)
          .run();
      }
      return jsonResponse({ success: true, action, userId }, 200, origin);
    }

    if (path === "admin/catalog" && request.method === "GET") {
      const verified = await db
        .prepare("SELECT value FROM system_state WHERE key = 'catalog_verified_at'")
        .first();
      return jsonResponse(
        {
          success: true,
          activeQuests: ACTIVE_QUESTS.length,
          verifiedAt: verified?.value || "",
          games: ACTIVE_QUESTS.map((game) => ({
            id: game.id,
            name: game.name,
            category: game.category,
            reward: game.questReward,
          })),
        },
        200,
        origin
      );
    }

    if (path === "admin/catalog/sync" && request.method === "POST") {
      if (!isStrictSameOriginRequest(request, url) || !requireCsrf(request)) {
        return jsonResponse({ success: false, error: "Request rejected." }, 403, origin);
      }
      const now = new Date().toISOString();
      await db
        .prepare(
          "INSERT INTO system_state (key, value) VALUES ('catalog_verified_at', ?) ON CONFLICT(key) DO UPDATE SET value = excluded.value"
        )
        .bind(now)
        .run();
      return jsonResponse({ success: true, activeQuests: ACTIVE_QUESTS.length, verifiedAt: now }, 200, origin);
    }

    if (path === "admin/release" && request.method === "GET") {
      const rows = await db
        .prepare("SELECT key, value FROM system_state WHERE key IN ('app_version', 'installer_version', 'release_channel')")
        .all();
      const values = Object.fromEntries((rows.results || []).map((row) => [row.key, row.value]));
      return jsonResponse(
        {
          success: true,
          appVersion: values.app_version || "1.4.0",
          installerVersion: values.installer_version || "1.4.0",
          channel: values.release_channel || "stable",
        },
        200,
        origin
      );
    }

    if (path === "admin/release" && request.method === "POST") {
      if (!isStrictSameOriginRequest(request, url) || !requireCsrf(request)) {
        return jsonResponse({ success: false, error: "Request rejected." }, 403, origin);
      }
      const contentType = request.headers.get("content-type") || "";
      if (!contentType.includes("application/json")) {
        return jsonResponse({ success: false, error: "Invalid request." }, 415, origin);
      }
      const body = await request.json();
      const appVersion = cleanText(body?.appVersion, 20);
      const installerVersion = cleanText(body?.installerVersion, 20);
      const channel = cleanText(body?.channel, 16);
      if (
        !/^\d+\.\d+\.\d+$/.test(appVersion) ||
        !/^\d+\.\d+\.\d+$/.test(installerVersion) ||
        !["stable", "beta"].includes(channel)
      ) {
        return jsonResponse({ success: false, error: "Invalid release configuration." }, 400, origin);
      }
      await db.batch([
        db.prepare("INSERT INTO system_state (key, value) VALUES ('app_version', ?) ON CONFLICT(key) DO UPDATE SET value = excluded.value").bind(appVersion),
        db.prepare("INSERT INTO system_state (key, value) VALUES ('installer_version', ?) ON CONFLICT(key) DO UPDATE SET value = excluded.value").bind(installerVersion),
        db.prepare("INSERT INTO system_state (key, value) VALUES ('release_channel', ?) ON CONFLICT(key) DO UPDATE SET value = excluded.value").bind(channel),
      ]);
      return jsonResponse({ success: true, appVersion, installerVersion, channel }, 200, origin);
    }

    if (path === "admin/health" && request.method === "GET") {
      const started = performance.now();
      const users = await db.prepare("SELECT COUNT(*) AS count FROM community_users").first();
      const events = await db.prepare("SELECT COUNT(*) AS count FROM quest_events").first();
      const support = await db.prepare("SELECT COUNT(*) AS count FROM support_requests").first();
      const openSupport = await db.prepare("SELECT COUNT(*) AS count FROM support_requests WHERE status = 'open'").first();
      const moderation = await db.prepare("SELECT COUNT(*) AS count FROM leaderboard_moderation WHERE status = 'banned'").first();
      return jsonResponse(
        {
          success: true,
          latencyMs: Math.round(performance.now() - started),
          counts: {
            users: Number(users?.count) || 0,
            events: Number(events?.count) || 0,
            support: Number(support?.count) || 0,
            openSupport: Number(openSupport?.count) || 0,
            banned: Number(moderation?.count) || 0,
          },
          leaderboardStatus: await getLeaderboardStatus(db),
        },
        200,
        origin
      );
    }

    return jsonResponse({ success: false, error: "Endpoint not found." }, 404, origin);
  }

  try {
    if (path === "stats" && request.method === "GET") {
      const leaderboardStatus = await getLeaderboardStatus(db);
      const flags = await getSystemFlags(db);
      const totals = await db
        .prepare(
          `SELECT
            COUNT(*) AS totalUsers,
            COALESCE(SUM(u.total_quests), 0) AS totalQuests,
            COALESCE(SUM(u.total_minutes), 0) AS totalMinutes,
            COALESCE(SUM(u.total_orbs), 0) AS totalOrbs,
            COALESCE(SUM(CASE WHEN LOWER(u.platform) LIKE '%extension%' THEN 1 ELSE 0 END), 0) AS extensionUsers
          FROM community_users u
          WHERE NOT EXISTS (
            SELECT 1 FROM leaderboard_moderation m WHERE m.user_id = u.id AND m.status = 'banned'
          )`
        )
        .first();

      const active = await db
        .prepare(
          `SELECT COUNT(*) AS activeNow FROM community_users u
           WHERE u.last_active_at >= ?
             AND NOT EXISTS (
               SELECT 1 FROM leaderboard_moderation m WHERE m.user_id = u.id AND m.status = 'banned'
             )`
        )
        .bind(new Date(Date.now() - 5 * 60 * 1000).toISOString())
        .first();

      const totalUsers = Number(totals?.totalUsers) || 0;
      const extensionUsers = Math.min(totalUsers, Number(totals?.extensionUsers) || 0);
      const totalMinutes = Number(totals?.totalMinutes) || 0;
      const adsEnabled = Boolean(flags.adsEnabled && totalUsers >= (flags.adActivationUserThreshold || 10000));

      return jsonResponse(
        {
          success: true,
          leaderboardStatus,
          adsEnabled,
          stats: {
            totalUsers,
            desktopRunners: totalUsers - extensionUsers,
            extensionUsers,
            totalQuests: Number(totals?.totalQuests) || 0,
            totalHours: Math.round(totalMinutes / 60),
            totalMinutes,
            totalOrbs: Number(totals?.totalOrbs) || 0,
            activeNow: Number(active?.activeNow) || 0,
          },
        },
        200,
        origin
      );
    }

    if (path === "leaderboard" && request.method === "GET") {
      const leaderboardStatus = await getLeaderboardStatus(db);
      const limit = toInteger(url.searchParams.get("limit"), 1, 100, 50);
      const windowParam = url.searchParams.get("window");
      const windowDays = windowParam === "7d" ? 7 : windowParam === "30d" ? 30 : 0;
      const cutoff = windowDays ? new Date(Date.now() - windowDays * 24 * 60 * 60 * 1000).toISOString() : "";
      let result;

      if (!cutoff) {
        result = await db
          .prepare(
            `SELECT u.id, COALESCE(NULLIF(u.username, ''), u.display_name) AS display_name, u.username, u.platform, u.total_quests, u.total_minutes, u.total_orbs,
                    u.favorite_game, u.last_active_at,
                    (SELECT COUNT(DISTINCT substr(completed_at, 1, 10)) FROM quest_events WHERE user_id = u.id) AS active_days
             FROM community_users u
             WHERE NOT EXISTS (
               SELECT 1 FROM leaderboard_moderation m WHERE m.user_id = u.id AND m.status = 'banned'
             )
             ORDER BY u.total_orbs DESC, u.total_quests DESC, u.last_active_at DESC
             LIMIT ?`
          )
          .bind(limit)
          .all();
      } else {
        result = await db
          .prepare(
            `SELECT u.id, COALESCE(NULLIF(u.username, ''), u.display_name) AS display_name, u.username, u.platform, u.favorite_game,
                    COUNT(e.id) AS total_quests,
                    COALESCE(SUM(e.duration_minutes), 0) AS total_minutes,
                    COALESCE(SUM(e.orbs_earned), 0) AS total_orbs,
                    MAX(e.completed_at) AS last_active_at,
                    (SELECT COUNT(DISTINCT substr(completed_at, 1, 10))
                     FROM quest_events
                     WHERE user_id = u.id AND completed_at >= ?) AS active_days
             FROM community_users u
             JOIN quest_events e ON e.user_id = u.id
             WHERE e.completed_at >= ?
               AND NOT EXISTS (
                 SELECT 1 FROM leaderboard_moderation m WHERE m.user_id = u.id AND m.status = 'banned'
               )
             GROUP BY u.id
             ORDER BY total_orbs DESC, total_quests DESC, last_active_at DESC
             LIMIT ?`
          )
          .bind(cutoff, cutoff, limit)
          .all();
      }

      return jsonResponse(
        {
          success: true,
          leaderboardStatus,
          window: windowDays ? `${windowDays}d` : "all",
          count: result.results?.length || 0,
          users: result.results || [],
        },
        200,
        origin
      );
    }

    if (path === "username/check" && request.method === "GET") {
      const ipHash = await hashClientIp(request, env);
      if (!(await checkRateLimit(db, ipHash, "username_check", 30, 60))) {
        return jsonResponse({ available: false, reason: "Too many checks. Please wait a moment." }, 429, origin);
      }

      const candidate = cleanUsername(url.searchParams.get("name") || "");
      const currentUserId = cleanText(url.searchParams.get("userId"), 64);

      if (!candidate || candidate.length < 3 || candidate.length > 24) {
        return jsonResponse(
          { available: false, reason: "Username must be between 3 and 24 characters." },
          200,
          origin
        );
      }
      if (!/^[a-z0-9_-]+$/.test(candidate)) {
        return jsonResponse(
          { available: false, reason: "Only lowercase letters, numbers, hyphens, and underscores are allowed." },
          200,
          origin
        );
      }

      // Check content filters
      const filterRows = await db.prepare("SELECT pattern FROM content_filters WHERE kind = 'handle'").all();
      const patterns = (filterRows.results || []).map((r) => String(r.pattern || "").toLowerCase());
      for (const pat of patterns) {
        if (pat && candidate.includes(pat)) {
          return jsonResponse({ available: false, reason: "Username contains restricted or reserved terms." }, 200, origin);
        }
      }

      // Check uniqueness in D1
      const existing = await db
        .prepare("SELECT id FROM community_users WHERE username = ? COLLATE NOCASE")
        .bind(candidate)
        .first();

      if (existing && existing.id !== currentUserId) {
        return jsonResponse({ available: false, reason: "Username is already taken by another runner." }, 200, origin);
      }

      return jsonResponse({ available: true, username: candidate }, 200, origin);
    }

    if (path === "username/update" && request.method === "POST") {
      const ipHash = await hashClientIp(request, env);
      if (!(await checkRateLimit(db, ipHash, "username_update", 10, 600))) {
        return jsonResponse({ success: false, error: "Too many username update attempts. Try again later." }, 429, origin);
      }

      const shielded = await readShieldedJson(request, 2048);
      if (shielded.error) {
        return jsonResponse({ success: false, error: shielded.error }, shielded.status, origin);
      }
      const payload = shielded.payload;
      const deviceId = cleanText(payload?.deviceId, 128);
      const erasureToken = cleanText(payload?.erasureToken, 128);
      const candidate = cleanUsername(payload?.username || "");

      if (deviceId.length < 16 || erasureToken.length < 16) {
        return jsonResponse({ success: false, error: "Authentication proof required." }, 400, origin);
      }
      if (!candidate || candidate.length < 3 || candidate.length > 24 || !/^[a-z0-9_-]+$/.test(candidate)) {
        return jsonResponse(
          { success: false, error: "Username must be 3-24 characters (alphanumeric, hyphens, underscores)." },
          400,
          origin
        );
      }

      const pepper = env.HASH_PEPPER;
      const deviceHash = await sha256Hex(`${deviceId}:${pepper}`);
      const userId = `usr_${deviceHash.slice(0, 24)}`;
      const erasureHash = await sha256Hex(`${erasureToken}:${pepper}`);
      const now = new Date().toISOString();

      const user = await db
        .prepare("SELECT id, erasure_hash FROM community_users WHERE id = ?")
        .bind(userId)
        .first();

      if (user && user.erasure_hash) {
        const provided = erasureHash;
        if (!timingSafeEqual(provided, String(user.erasure_hash))) {
          return jsonResponse({ success: false, error: "Authentication proof invalid." }, 403, origin);
        }
      }

      // Check content filters
      const filterRows = await db.prepare("SELECT pattern FROM content_filters WHERE kind = 'handle'").all();
      const patterns = (filterRows.results || []).map((r) => String(r.pattern || "").toLowerCase());
      for (const pat of patterns) {
        if (pat && candidate.includes(pat)) {
          return jsonResponse({ success: false, error: "Username contains restricted or reserved terms." }, 400, origin);
        }
      }

      // Check collision
      const collision = await db
        .prepare("SELECT id FROM community_users WHERE username = ? COLLATE NOCASE")
        .bind(candidate)
        .first();

      if (collision && collision.id !== userId) {
        return jsonResponse({ success: false, error: "Username is already taken by another runner." }, 409, origin);
      }

      if (user) {
        await db
          .prepare("UPDATE community_users SET username = ?, display_name = ? WHERE id = ?")
          .bind(candidate, candidate, userId)
          .run();
      } else {
        await db
          .prepare(
            `INSERT INTO community_users
              (id, device_hash, erasure_hash, username, display_name, platform, client_version, total_quests, total_minutes, total_orbs, favorite_game, opt_in_at, last_active_at)
             VALUES (?, ?, ?, ?, ?, 'Desktop', 'unknown', 0, 0, 0, 'General Quests', ?, ?)`
          )
          .bind(userId, deviceHash, erasureHash, candidate, candidate, now, now)
          .run();
      }

      syncToSupabase(env, "community_users", {
        id: userId,
        device_hash: deviceHash,
        username: candidate,
        display_name: candidate,
        updated_at: now,
      });

      return jsonResponse({ success: true, username: candidate }, 200, origin);
    }

    if (path === "telemetry/hwid-ack" && request.method === "POST") {
      const ipHash = await hashClientIp(request, env);
      if (!(await checkRateLimit(db, ipHash, "hwid_ack", 10, 600))) {
        return jsonResponse({ success: false, error: "Rate limit exceeded." }, 429, origin);
      }

      const shielded = await readShieldedJson(request, 4096);
      if (shielded.error) return jsonResponse({ success: false, error: shielded.error }, shielded.status, origin);
      const payload = shielded.payload;
      const deviceId = cleanText(payload?.deviceId, 128);
      const hwidHash = cleanText(payload?.hwidHash, 128);

      if (deviceId.length < 16 || !hwidHash) {
        return jsonResponse({ success: false, error: "Invalid challenge acknowledgment." }, 400, origin);
      }

      const deviceHash = await sha256Hex(`${deviceId}:${env.HASH_PEPPER}`);
      const userId = `usr_${deviceHash.slice(0, 24)}`;
      const now = new Date().toISOString();

      // The ack is only honored while an administrator-issued HWID challenge is pending for
      // this member. Without this gate the endpoint was an unauthenticated ban oracle: anyone
      // who learned a deviceId could lock that member's hardware and leaderboard record.
      const challenge = await db
        .prepare("SELECT hwid_challenge_pending FROM member_telemetry WHERE user_id = ?")
        .bind(userId)
        .first();
      if (challenge?.hwid_challenge_pending !== 1) {
        return jsonResponse({ success: false, error: "No hardware verification is pending." }, 403, origin);
      }

      await db
        .prepare("UPDATE member_telemetry SET hwid_hash = ?, hwid_challenge_pending = 0, updated_at = ? WHERE user_id = ?")
        .bind(hwidHash, now, userId)
        .run();

      await db
        .prepare(
          "INSERT INTO bans (id, device_hash, network_hash, mode, reason, expires_at, active, created_by, created_at, hwid_hash) VALUES (?, ?, '', 'HWID_ACTIVE', 'Hardware ban enforced', '', 1, 'system', ?, ?)"
        )
        .bind(`ban_${crypto.randomUUID().slice(0, 16)}`, deviceHash, now, hwidHash)
        .run();

      await db
        .prepare(
          "INSERT INTO leaderboard_moderation (user_id, status, reason, updated_at) VALUES (?, 'banned', 'Hardware banned', ?) ON CONFLICT(user_id) DO UPDATE SET status='banned', reason='Hardware banned', updated_at=excluded.updated_at"
        )
        .bind(userId, now)
        .run();

      return jsonResponse({ success: true, banned: true, message: "Hardware ban locked." }, 200, origin);
    }

    if (path === "telemetry/check-ban" && request.method === "POST") {
      const shielded = await readShieldedJson(request, 2048);
      if (shielded.error) return jsonResponse({ success: false, error: shielded.error }, shielded.status, origin);
      const payload = shielded.payload;
      const deviceId = cleanText(payload?.deviceId, 128);
      const hwidHash = cleanText(payload?.hwidHash, 128);
      const deviceHash = deviceId ? await sha256Hex(`${deviceId}:${env.HASH_PEPPER}`) : "";

      if (hwidHash) {
        const hwidBan = await db
          .prepare("SELECT id FROM bans WHERE hwid_hash = ? AND active = 1")
          .bind(hwidHash)
          .first();
        if (hwidBan) return jsonResponse({ banned: true, reason: "Hardware ban active." }, 200, origin);
      }

      if (deviceHash) {
        const deviceBan = await db
          .prepare("SELECT id, mode FROM bans WHERE device_hash = ? AND active = 1")
          .bind(deviceHash)
          .first();
        if (deviceBan && deviceBan.mode !== "SHADOW") {
          return jsonResponse({ banned: true, reason: "Device ban active." }, 200, origin);
        }
      }

      return jsonResponse({ banned: false }, 200, origin);
    }

    if ((path === "telemetry/heartbeat" || path === "telemetry/register") && request.method === "POST") {
      const ipHash = await hashClientIp(request, env);
      if (!(await checkRateLimit(db, ipHash, "telemetry_heartbeat", 30, 300))) {
        return jsonResponse({ success: false, error: "Rate limit exceeded." }, 429, origin);
      }

      const shielded = await readShieldedJson(request, 4096);
      if (shielded.error) {
        return jsonResponse({ success: false, error: shielded.error }, shielded.status, origin);
      }
      const payload = shielded.payload;
      if (payload?.hasOptedIn !== true) {
        return jsonResponse({ success: false, error: "Explicit consent is required." }, 400, origin);
      }

      const deviceId = cleanText(payload?.deviceId, 128);
      const erasureToken = cleanText(payload?.erasureToken, 128);
      const platform = cleanText(payload?.platform, 32) || "Desktop";
      const clientVersion = cleanText(payload?.clientVersion, 24) || "unknown";

      if (deviceId.length < 16 || erasureToken.length < 16) {
        return jsonResponse({ success: false, error: "Required fields are missing or invalid." }, 400, origin);
      }

      const flags = await getSystemFlags(db);
      if (flags.pauseIngestion) {
        return jsonResponse({ success: false, error: "Leaderboard ingestion is paused." }, 503, origin);
      }

      const deviceHash = await sha256Hex(`${deviceId}:${env.HASH_PEPPER}`);
      const erasureHash = await sha256Hex(`${erasureToken}:${env.HASH_PEPPER}`);
      const networkHash = await hashClientNetwork(request, env);
      const userId = `usr_${deviceHash.slice(0, 24)}`;
      const now = new Date().toISOString();

      // Check on-demand HWID challenge
      const telemetryRow = await db
        .prepare("SELECT hwid_challenge_pending, hwid_hash FROM member_telemetry WHERE user_id = ?")
        .bind(userId)
        .first();

      if (telemetryRow?.hwid_challenge_pending === 1) {
        return jsonResponse(
          {
            success: false,
            hwidChallenge: true,
            nonce: crypto.randomUUID(),
            error: "Security verification challenge required.",
          },
          403,
          origin
        );
      }

      if (telemetryRow?.hwid_hash) {
        const hwidBan = await db
          .prepare("SELECT id FROM bans WHERE hwid_hash = ? AND active = 1")
          .bind(telemetryRow.hwid_hash)
          .first();
        if (hwidBan) {
          return jsonResponse({ success: false, error: "Hardware ban active. Machine access suspended." }, 403, origin);
        }
      }

      const ban = await findActiveBan(db, { deviceHash, networkHash });
      if (ban) {
        if (ban.mode === "SHADOW") {
          return jsonResponse({ success: true, message: "Heartbeat recorded.", userId }, 200, origin);
        }
        return jsonResponse({ success: false, error: "Device is banned." }, 403, origin);
      }

      const moderated = await db
        .prepare("SELECT status FROM leaderboard_moderation WHERE user_id = ?")
        .bind(userId)
        .first();
      if (moderated?.status === "banned") {
        return jsonResponse({ success: false, error: "Runner is suspended." }, 403, origin);
      }

      // Resolve unique username
      let requestedUsername = cleanUsername(payload?.username || payload?.displayName || "");
      const existingUser = await db
        .prepare("SELECT id, username, display_name FROM community_users WHERE device_hash = ?")
        .bind(deviceHash)
        .first();

      let finalUsername = "";
      if (requestedUsername && requestedUsername.length >= 3) {
        const collision = await db
          .prepare("SELECT id FROM community_users WHERE username = ? COLLATE NOCASE")
          .bind(requestedUsername)
          .first();
        if (!collision || collision.id === userId) {
          finalUsername = requestedUsername;
        }
      }

      if (!finalUsername) {
        finalUsername = existingUser?.username || `lunar-${deviceHash.slice(0, 4)}`;
      }

      await db
        .prepare(
          `INSERT INTO community_users
            (id, device_hash, erasure_hash, username, display_name, platform, client_version, total_quests, total_minutes, total_orbs, favorite_game, opt_in_at, last_active_at)
           VALUES (?, ?, ?, ?, ?, ?, ?, 0, 0, 0, 'General Quests', ?, ?)
           ON CONFLICT(device_hash) DO UPDATE SET
             erasure_hash = CASE WHEN community_users.erasure_hash = '' THEN excluded.erasure_hash ELSE community_users.erasure_hash END,
             username = excluded.username,
             display_name = excluded.display_name,
             platform = excluded.platform,
             client_version = excluded.client_version,
             last_active_at = excluded.last_active_at`
        )
        .bind(userId, deviceHash, erasureHash, finalUsername, finalUsername, platform, clientVersion, now, now)
        .run();

      const ts = Date.now();
      await db
        .prepare(
          `INSERT INTO member_telemetry
            (user_id, device_hash, network_hash, risk_score, flagged, last_event_at, last_event_ts, orbs_1h, orbs_window_start, updated_at)
           VALUES (?, ?, ?, 0, 0, ?, ?, 0, ?, ?)
           ON CONFLICT(user_id) DO UPDATE SET
             device_hash = excluded.device_hash,
             network_hash = excluded.network_hash,
             last_event_at = excluded.last_event_at,
             last_event_ts = excluded.last_event_ts,
             updated_at = excluded.updated_at`
        )
        .bind(userId, deviceHash, networkHash, now, ts, ts, now)
        .run();

      syncToSupabase(env, "member_telemetry", {
        user_id: userId,
        device_hash: deviceHash,
        network_hash: networkHash,
        risk_score: 0,
        flagged: 0,
        last_event_at: now,
        last_event_ts: ts,
        updated_at: now,
      });

      syncToSupabase(env, "community_users", {
        id: userId,
        device_hash: deviceHash,
        username: finalUsername,
        display_name: finalUsername,
        platform,
        client_version: clientVersion,
        last_active_at: now,
      });

      return jsonResponse({ success: true, message: "Heartbeat recorded.", userId, username: finalUsername }, 200, origin);
    }

    if (path === "telemetry/quest-complete" && request.method === "POST") {
      const ipHash = await hashClientIp(request, env);
      if (!(await checkRateLimit(db, ipHash, "telemetry", 8, 600))) {
        return jsonResponse({ success: false, error: "Rate limit exceeded." }, 429, origin);
      }

      const shielded = await readShieldedJson(request, 8192);
      if (shielded.error) {
        return jsonResponse({ success: false, error: shielded.error }, shielded.status, origin);
      }
      const payload = shielded.payload;
      if (payload?.hasOptedIn !== true) {
        return jsonResponse({ success: false, error: "Explicit consent is required." }, 400, origin);
      }

      const deviceId = cleanText(payload?.deviceId, 128);
      const erasureToken = cleanText(payload?.erasureToken, 128);
      const handle = cleanHandle(payload?.username);
      const gameName = cleanText(payload?.gameName, 64);
      const gameId = cleanText(payload?.gameId, 24).replace(/[^0-9]/g, "");
      const questTitle = cleanText(payload?.questTitle, 80) || "DISCORD QUEST";
      const platform = cleanText(payload?.platform, 32) || "Desktop";
      const clientVersion = cleanText(payload?.clientVersion, 24) || "unknown";
      const durationMinutes = toInteger(payload?.durationMinutes, 1, 180, 15);
      // Keep the raw claim for integrity scoring; clamp the stored value so a crafted payload
      // can never inflate standings.
      const claimOrbs = Number(payload?.orbsEarned) || 700;
      const orbsEarned = toInteger(payload?.orbsEarned, 0, 2000, 700);

      if (deviceId.length < 16 || erasureToken.length < 16 || handle.length < 2 || !gameName) {
        return jsonResponse({ success: false, error: "Required public fields are missing." }, 400, origin);
      }

      const deviceHash = await sha256Hex(`${deviceId}:${env.HASH_PEPPER}`);
      const erasureHash = await sha256Hex(`${erasureToken}:${env.HASH_PEPPER}`);
      const day = new Date().toISOString().slice(0, 10);
      const dedupKey = await sha256Hex(`${deviceHash}:${gameId}:${day}`);
      const userId = `usr_${deviceHash.slice(0, 24)}`;
      const now = new Date().toISOString();
      const networkHash = await hashClientNetwork(request, env); // persistent non-rotating ban hash; never plaintext IP
      const gate = await evaluateIngestion(db, {
        userId,
        deviceHash,
        networkHash,
        handle,
        orbsEarned: claimOrbs,
        durationMinutes,
        dedupKey,
      });
      if (gate.action === "pause") {
        return jsonResponse({ success: false, error: "Leaderboard ingestion is paused." }, 503, origin);
      }
      if (gate.action === "shadow") {
        // Silent success so automated abusers cannot detect enforcement.
        return jsonResponse({ success: true, message: "Quest recorded." }, 200, origin);
      }
      if (gate.action === "reject") {
        return jsonResponse({ success: false, error: "Submission blocked by integrity policy." }, 403, origin);
      }
      const moderated = await db
        .prepare("SELECT status FROM leaderboard_moderation WHERE user_id = ?")
        .bind(userId)
        .first();
      if (moderated?.status === "banned") {
        return jsonResponse({ success: false, error: "This runner is not eligible for submission." }, 403, origin);
      }

      // Economy integrity: server-side rolling windows. A single device cannot accumulate more
      // quest minutes than real elapsed wall-clock time, nor more orbs/events than plausible.
      // The dedup key is already server-derived (deviceHash:gameId:day), but gameId is client
      // controlled, so unlimited fresh keys are possible — these caps are the real bound.
      const dayAgoIso = new Date(Date.now() - 24 * 60 * 60 * 1000).toISOString();
      const hourAgoIso = new Date(Date.now() - 60 * 60 * 1000).toISOString();
      const windowAgg = await db
        .prepare(
          `SELECT
             COUNT(*) FILTER (WHERE completed_at >= ?) AS events_24h,
             COALESCE(SUM(CASE WHEN completed_at >= ? THEN duration_minutes ELSE 0 END), 0) AS minutes_24h,
             COALESCE(SUM(CASE WHEN completed_at >= ? THEN orbs_earned ELSE 0 END), 0) AS orbs_24h,
             COALESCE(SUM(CASE WHEN completed_at >= ? THEN duration_minutes ELSE 0 END), 0) AS minutes_1h
           FROM quest_events
           WHERE user_id = ?`
        )
        .bind(dayAgoIso, dayAgoIso, dayAgoIso, hourAgoIso, userId)
        .first();

      const events24h = Number(windowAgg?.events_24h) || 0;
      const minutes24h = Number(windowAgg?.minutes_24h) || 0;
      const orbs24h = Number(windowAgg?.orbs_24h) || 0;
      const minutes1h = Number(windowAgg?.minutes_1h) || 0;

      // 1440 min/day and 120 min/hour are hard physical ceilings for one device; 50000 orbs/day
      // and 48 events/day are generous-but-finite bounds (~70 quests/day at ~700 orbs each).
      if (
        events24h >= 48 ||
        minutes24h + durationMinutes > 1440 ||
        minutes1h + durationMinutes > 120 ||
        orbs24h + orbsEarned > 50000
      ) {
        await addAbuseFlag(db, {
          userId,
          deviceHash,
          networkHash,
          kind: "economy-cap",
          detail: `events=${events24h} min24h=${minutes24h}+${durationMinutes} min1h=${minutes1h}+${durationMinutes} orbs24h=${orbs24h}+${orbsEarned}`,
          risk: 90,
        });
        return jsonResponse({ success: false, error: "Submission exceeds daily integrity limits." }, 429, origin);
      }

      try {
        await db.batch([
          db
            .prepare(
              `INSERT INTO community_users
                (id, device_hash, erasure_hash, display_name, platform, client_version, total_quests, total_minutes, total_orbs, favorite_game, opt_in_at, last_active_at)
               VALUES (?, ?, ?, ?, ?, ?, 1, ?, ?, ?, ?, ?)
               ON CONFLICT(device_hash) DO UPDATE SET
                 erasure_hash = CASE WHEN community_users.erasure_hash = '' THEN excluded.erasure_hash ELSE community_users.erasure_hash END,
                 display_name = excluded.display_name,
                 platform = excluded.platform,
                 client_version = excluded.client_version,
                 total_quests = community_users.total_quests + 1,
                 total_minutes = community_users.total_minutes + excluded.total_minutes,
                 total_orbs = community_users.total_orbs + excluded.total_orbs,
                 favorite_game = excluded.favorite_game,
                 last_active_at = excluded.last_active_at`
            )
            .bind(
              userId,
              deviceHash,
              erasureHash,
              handle,
              platform,
              clientVersion,
              durationMinutes,
              orbsEarned,
              gameName,
              now,
              now
            ),
          db
            .prepare(
              `INSERT INTO quest_events
                (id, user_id, game_id, game_name, quest_title, duration_minutes, orbs_earned, completed_at, dedup_key)
               VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)`
            )
            .bind(
              `evt_${crypto.randomUUID()}`,
              userId,
              gameId || "0",
              gameName,
              questTitle,
              durationMinutes,
              orbsEarned,
              now,
              dedupKey
            ),
        ]);
      } catch {
        return jsonResponse({ success: false, error: "Duplicate completion already recorded." }, 409, origin);
      }

      await commitTelemetry(db, {
        userId,
        deviceHash,
        networkHash,
        risk: gate.risk,
        telemetry: gate.telemetry,
      });

      syncToSupabase(env, "quest_events", {
        user_id: userId,
        game_id: gameId || "0",
        game_name: gameName,
        quest_title: questTitle,
        duration_minutes: durationMinutes,
        orbs_earned: orbsEarned,
        completed_at: now,
      });

      return jsonResponse({ success: true, message: "Quest recorded.", riskScore: gate.risk }, 201, origin);
    }

    if (path === "user/delete" && request.method === "POST") {
      const ipHash = await hashClientIp(request, env);
      if (!(await checkRateLimit(db, ipHash, "user_delete", 5, 3600))) {
        return jsonResponse({ success: false, error: "Too many erasure attempts. Try again later." }, 429, origin);
      }

      const shielded = await readShieldedJson(request, 2048);
      if (shielded.error) {
        return jsonResponse({ success: false, error: shielded.error }, shielded.status, origin);
      }
      const payload = shielded.payload;
      const deviceId = cleanText(payload?.deviceId, 128);
      const erasureToken = cleanText(payload?.erasureToken, 128);
      if (deviceId.length < 16) {
        return jsonResponse({ success: false, error: "Device identifier required." }, 400, origin);
      }

      const deviceHash = await sha256Hex(`${deviceId}:${env.HASH_PEPPER}`);
      const user = await db
        .prepare("SELECT id, erasure_hash FROM community_users WHERE device_hash = ?")
        .bind(deviceHash)
        .first();

      if (!user?.id) {
        return jsonResponse(
          { ok: false, success: false, error: "No public record found matching that identifier." },
          404,
          origin
        );
      }

      // Grief shield: a record that stored an erasure hash can only be purged by
      // presenting the matching token. Legacy rows without a hash fall back to the
      // device identifier so pre-1.5.3 installs can still erase their data.
      if (user.erasure_hash) {
        const provided = erasureToken ? await sha256Hex(`${erasureToken}:${env.HASH_PEPPER}`) : "";
        if (!provided || !timingSafeEqual(provided, String(user.erasure_hash))) {
          return jsonResponse({ ok: false, success: false, error: "Erasure token invalid." }, 403, origin);
        }
      }

      // Execute each delete explicitly and verify the final row count so we never claim a
      // successful erasure when nothing was actually purged.
      await db.prepare("DELETE FROM quest_events WHERE user_id = ?").bind(user.id).run();
      await db.prepare("DELETE FROM leaderboard_moderation WHERE user_id = ?").bind(user.id).run();
      await db.prepare("DELETE FROM member_telemetry WHERE user_id = ?").bind(user.id).run();
      await db.prepare("DELETE FROM abuse_flags WHERE user_id = ?").bind(user.id).run();
      const deleted = await db
        .prepare("DELETE FROM community_users WHERE id = ?")
        .bind(user.id)
        .run();
      const deletedRows = Number(deleted?.meta?.changes || 0);

      if (deletedRows < 1) {
        // Concurrent admin erase or a race: nothing remained to purge.
        return jsonResponse(
          { ok: false, success: false, error: "No public record found matching that identifier." },
          404,
          origin
        );
      }

      return jsonResponse(
        {
          ok: true,
          success: true,
          deleted: true,
          deletedRows,
          message: "Public record erased.",
        },
        200,
        origin
      );
    }

    if (path === "user/logs" && request.method === "GET") {
      const ipHash = await hashClientIp(request, env);
      if (!(await checkRateLimit(db, ipHash, "user_logs", 20, 3600))) {
        return jsonResponse({ success: false, error: "Too many access requests. Try again later." }, 429, origin);
      }

      const deviceId = cleanText(url.searchParams.get("deviceId"), 128);
      const erasureToken = cleanText(url.searchParams.get("token"), 128);
      if (deviceId.length < 16 || erasureToken.length < 16) {
        return jsonResponse({ success: false, error: "Device identifier and erasure token required." }, 400, origin);
      }

      const deviceHash = await sha256Hex(`${deviceId}:${env.HASH_PEPPER}`);
      const provided = await sha256Hex(`${erasureToken}:${env.HASH_PEPPER}`);
      const user = await db
        .prepare(
          `SELECT id, erasure_hash, display_name, platform, client_version, total_quests, total_minutes, total_orbs, favorite_game, opt_in_at, last_active_at
             FROM community_users WHERE device_hash = ?`
        )
        .bind(deviceHash)
        .first();

      if (!user?.id) {
        return jsonResponse({ success: false, error: "Record not found." }, 404, origin);
      }
      if (!user.erasure_hash || !timingSafeEqual(provided, String(user.erasure_hash))) {
        return jsonResponse({ success: false, error: "Erasure token invalid." }, 403, origin);
      }

      const events = await db
        .prepare(
          `SELECT game_id, game_name, quest_title, duration_minutes, orbs_earned, completed_at
             FROM quest_events WHERE user_id = ? ORDER BY completed_at DESC LIMIT 500`
        )
        .bind(user.id)
        .all();

      return jsonResponse(
        {
          success: true,
          profile: {
            displayName: user.display_name,
            platform: user.platform,
            clientVersion: user.client_version,
            totalQuests: user.total_quests,
            totalMinutes: user.total_minutes,
            totalOrbs: user.total_orbs,
            favoriteGame: user.favorite_game,
            optInAt: user.opt_in_at,
            lastActiveAt: user.last_active_at,
          },
          events: events.results || [],
        },
        200,
        origin,
        { "Cache-Control": "no-store" }
      );
    }

    if (path === "active-quests" && request.method === "GET") {
      return jsonResponse(ACTIVE_QUESTS, 200, origin, { "Cache-Control": "public, max-age=300" });
    }

    if (path === "legal" && request.method === "GET") {
      return jsonResponse(
        {
          success: true,
          service: "LunarQuest community leaderboard",
          lawfulBasis: "Explicit opt-in consent",
          defaultState: "Offline unless the user opts in",
          dataStored: ["public handle", "platform category", "quest name", "duration", "orbs", "timestamps"],
          dataRejected: ["Discord tokens", "passwords", "email addresses", "raw IP addresses", "Discord snowflake IDs"],
          erasure: "POST /api/user/delete with the original device identifier and erasure token",
          access: "GET /api/user/logs?deviceId=<id>&token=<erasure-token>",
          transparency: "Client-side verification: no outbound telemetry until explicit opt-in",
        },
        200,
        origin
      );
    }

    if (path === "reports" && request.method === "POST") {
      const ipHash = await hashClientIp(request, env);
      if (!(await checkRateLimit(db, ipHash, "reports", 5, 3600))) {
        return jsonResponse({ success: false, error: "Rate limit exceeded." }, 429, origin);
      }
      const supportFlags = await getSystemFlags(db);
      if (supportFlags.pauseSupport) {
        return jsonResponse({ success: false, error: "Support submissions are paused." }, 503, origin);
      }
      const networkBanHash = await hashClientNetwork(request, env);
      const supportBan = await findActiveBan(db, { deviceHash: "", networkHash: networkBanHash });
      if (supportBan) {
        if (supportBan.mode === "SHADOW") {
          return jsonResponse({ success: true, ticketId: "LQ-SHADOW", delivered: false, message: "Report queued." }, 202, origin);
        }
        return jsonResponse({ success: false, error: "Submission blocked." }, 403, origin);
      }

      const shielded = await readShieldedJson(request, 8192);
      if (shielded.error) {
        return jsonResponse({ success: false, error: shielded.error }, shielded.status, origin);
      }
      const payload = shielded.payload;
      const now = new Date().toISOString();
      const id = `sup_${crypto.randomUUID()}`;
      const ticketId = `LQ-${Date.now().toString(36).toUpperCase()}-${crypto.randomUUID().slice(0, 4).toUpperCase()}`;
      const type = payload?.type === "game_request" ? "game_request" : "bug_report";
      const title = cleanText(payload?.title, 90) || "Untitled report";
      const description = cleanText(payload?.description, 1500) || "No description provided.";
      const contact = cleanText(payload?.contact, 80);
      const platform = cleanText(payload?.os, 24) || "unknown";
      const arch = cleanText(payload?.arch, 24) || "unknown";
      const { applicationId, executableName } = extractReportFields(payload);

      try {
        await db
          .prepare(
            `INSERT INTO support_requests
              (id, ticket_id, type, title, description, contact, platform, arch, application_id, executable_name, status, created_at, updated_at)
             VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 'open', ?, ?)`
          )
          .bind(id, ticketId, type, title, description, contact, platform, arch, applicationId, executableName, now, now)
          .run();
      } catch {
        return jsonResponse({ success: false, error: "Support queue is temporarily unavailable." }, 503, origin);
      }

      const delivered = await forwardReport(env, payload).catch(() => false);
      return jsonResponse({ success: true, ticketId, delivered, message: "Report queued." }, 202, origin);
    }

    return jsonResponse({ success: false, error: "Endpoint not found." }, 404, origin);
  } catch {
    return jsonResponse({ success: false, error: "Edge request failed." }, 500, origin);
  }
}
