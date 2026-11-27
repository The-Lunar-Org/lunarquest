/**
 * Mission Control authentication.
 *
 * HttpOnly `__Host-` session cookie bound to a User-Agent hash and a D1 session epoch,
 * double-submit CSRF for every write, per-network brute-force lockout, and a panic
 * revoke that increments the epoch to invalidate every issued session at once.
 */

import {
  bytesToBase64Url,
  constantTimeEqualBytes,
  delay,
  getCookie,
  hexToBytes,
  hashUa,
  isStrictSameOriginRequest,
  makeCookie,
  nowIso,
  timingSafeEqual,
} from "./core.js";
import { recordAudit } from "./state.js";

export const ADMIN_SESSION_COOKIE = "__Host-lq_admin_sess";
export const ADMIN_CSRF_COOKIE = "__Host-lq_admin_csrf";
const ADMIN_SESSION_VERSION = 2;
const ADMIN_SESSION_TTL_SECONDS = 4 * 60 * 60;
const ADMIN_IDLE_TIMEOUT_SECONDS = 30 * 60;
const ADMIN_LOGIN_LOCK_SECONDS = 30 * 60;
const ADMIN_LOGIN_WINDOW_SECONDS = 15 * 60;
const ADMIN_LOGIN_MAX_FAILURES = 5;
const ADMIN_LOGIN_FAILURE_DELAY_MS = 400;
const ADMIN_PBKDF2_ITERATIONS = 100000;


/**
 * `__Host-` cookies require a secure context. Local HTTP development (wrangler pages dev)
 * falls back to unprefixed names without the Secure flag; production keeps the hardened pair.
 */
function cookieNames(secure) {
  return secure
    ? { session: ADMIN_SESSION_COOKIE, csrf: ADMIN_CSRF_COOKIE }
    : { session: "lq_admin_sess", csrf: "lq_admin_csrf" };
}

/** Read the admin session/CSRF cookie regardless of secure-context naming. */
export function readAdminCookie(request, kind) {
  const names = kind === "session" ? [ADMIN_SESSION_COOKIE, "lq_admin_sess"] : [ADMIN_CSRF_COOKIE, "lq_admin_csrf"];
  for (const name of names) {
    const value = getCookie(request, name);
    if (value) return value;
  }
  return "";
}

/* ------------------------------------------------------------------ */
/* Password verification                                               */
/* ------------------------------------------------------------------ */

export function adminConfigReady(env) {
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

export async function verifyAdminPassword(password, encodedHash, saltHex) {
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
      { name: "PBKDF2", salt, iterations: ADMIN_PBKDF2_ITERATIONS, hash: "SHA-256" },
      key,
      256
    )
  );
  return constantTimeEqualBytes(derived, expectedHash);
}

/* ------------------------------------------------------------------ */
/* Session tokens                                                      */
/* ------------------------------------------------------------------ */

export async function getSessionEpoch(db) {
  const row = await db.prepare("SELECT epoch FROM admin_session_state WHERE id = 1").first();
  return Number(row?.epoch || 1);
}

export async function createAdminSession(signingKey, uaHash, epoch) {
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

export async function verifyAdminSession(token, signingKey, uaHash, epoch) {
  if (!token || !signingKey || token.length > 2048) return null;
  const parts = token.split(".");
  if (parts.length !== 2) return null;
  const [payload, providedSignature] = parts;
  if (!payload || !providedSignature) return null;

  const key = await crypto.subtle.importKey(
    "raw",
    hexToBytes(signingKey),
    { name: "HMAC", hash: "SHA-256" },
    false,
    ["verify"]
  );
  let valid = false;
  try {
    const signatureBytes = Uint8Array.from(
      atob(providedSignature.replace(/-/g, "+").replace(/_/g, "/") + "=".repeat((4 - (providedSignature.length % 4)) % 4)),
      (character) => character.charCodeAt(0)
    );
    valid = await crypto.subtle.verify("HMAC", key, signatureBytes, new TextEncoder().encode(payload));
  } catch {
    return null;
  }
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

export async function verifyAdminSessionForRequest(token, env, request, db) {
  if (!token) return null;
  const uaHash = await hashUa(request, env);
  const epoch = await getSessionEpoch(db);
  const parsed = await verifyAdminSession(token, env.ADMIN_SESSION_SIGNING_KEY, uaHash, epoch);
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

export function requireCsrf(request) {
  const cookie = readAdminCookie(request, "csrf");
  const header = request.headers.get("x-admin-csrf") || request.headers.get("x-csrf-token") || "";
  return Boolean(cookie && header && timingSafeEqual(cookie, header));
}

/* ------------------------------------------------------------------ */
/* Login lockout (D1-backed, per network)                              */
/* ------------------------------------------------------------------ */

export async function getAdminLoginAttempt(db, ipHash) {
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

export async function recordAdminLoginFailure(db, ipHash) {
  const now = nowIso();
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

/* ------------------------------------------------------------------ */
/* Login / logout handlers                                             */
/* ------------------------------------------------------------------ */

/**
 * Handle admin authentication endpoints. Returns a Response, or null when the path is
 * not an auth path. Callers enforce admin-host-only routing before reaching here.
 */
export async function handleAdminAuth(ctx) {
  const { path, request, url, db, env, origin } = ctx;
  const secureCookie = url.protocol === "https:";
  const names = cookieNames(secureCookie);
  const sessionCookie = (value, maxAge) =>
    makeCookie(names.session, value, { maxAge, path: "/", httpOnly: true, secure: secureCookie });
  const csrfCookie = (value, maxAge) =>
    makeCookie(names.csrf, value, { maxAge, path: "/", httpOnly: false, secure: secureCookie });

  if (path === "admin/session" && request.method === "GET") {
    const session = await verifyAdminSessionForRequest(readAdminCookie(request, "session"), env, request, db);
    const authenticated = Boolean(session);
    return new Response(JSON.stringify({ success: authenticated }), {
      status: authenticated ? 200 : 401,
      headers: { "Content-Type": "application/json; charset=utf-8", "Cache-Control": "no-store" },
    });
  }

  if (path === "admin/login" && request.method === "POST") {
    if (!isStrictSameOriginRequest(request, url)) {
      return new Response(JSON.stringify({ success: false, error: "Request rejected." }), {
        status: 403,
        headers: { "Content-Type": "application/json" },
      });
    }

    const ipHash = ctx.ipHash;
    const attempt = await getAdminLoginAttempt(db, ipHash);
    const lockedUntil = attempt?.locked_until ? new Date(attempt.locked_until).getTime() : 0;
    if (lockedUntil > Date.now()) {
      return new Response(JSON.stringify({ success: false, error: "Too many attempts. Locked for 30 minutes." }), {
        status: 429,
        headers: { "Content-Type": "application/json" },
      });
    }

    let body = null;
    try {
      const text = await request.text();
      if (text.length <= 2048) body = JSON.parse(text);
    } catch {
      body = null;
    }
    if (!body || typeof body !== "object") {
      return new Response(JSON.stringify({ success: false, error: "Invalid JSON body." }), {
        status: 400,
        headers: { "Content-Type": "application/json" },
      });
    }

    const rawPassword = String(body?.password || "");
    const password = rawPassword.trim();
    // Only derive a second PBKDF2 key when trimming actually changed the input; identical
    // inputs would double the CPU cost of every failed login (a cheap amplification vector).
    const valid =
      password.length > 0 &&
      password.length <= 200 &&
      ((await verifyAdminPassword(password, env.ADMIN_PASSWORD_HASH, env.ADMIN_PASSWORD_SALT)) ||
        (password !== rawPassword &&
          (await verifyAdminPassword(rawPassword, env.ADMIN_PASSWORD_HASH, env.ADMIN_PASSWORD_SALT))));
    if (!valid) {
      const failures = await recordAdminLoginFailure(db, ipHash);
      if (failures >= ADMIN_LOGIN_MAX_FAILURES) {
        await recordAudit(db, request, { action: "admin.login_lockout", target: "admin", detail: "5 failures; 30m lock", ipHash });
      }
      await delay(Math.min(2500, ADMIN_LOGIN_FAILURE_DELAY_MS * 2 ** Math.max(0, failures - 1)));
      return new Response(JSON.stringify({ success: false, error: "Invalid credentials" }), {
        status: 401,
        headers: { "Content-Type": "application/json" },
      });
    }

    await clearAdminLoginFailures(db, ipHash);
    const uaHash = await hashUa(request, env);
    const epoch = await getSessionEpoch(db);
    const { token, nonce } = await createAdminSession(env.ADMIN_SESSION_SIGNING_KEY, uaHash, epoch);
    const sessionNow = nowIso();
    await db
      .prepare("INSERT INTO admin_sessions (id, ua_hash, epoch, created_at, last_seen, revoked) VALUES (?, ?, ?, ?, ?, 0)")
      .bind(nonce, uaHash, epoch, sessionNow, sessionNow)
      .run();
    await recordAudit(db, request, { action: "admin.login", target: "admin", detail: "success", ipHash });
    const csrfToken = bytesToBase64Url(crypto.getRandomValues(new Uint8Array(32)));
    const loginHeaders = new Headers({ "Content-Type": "application/json" });
    loginHeaders.append("Set-Cookie", sessionCookie(token, ADMIN_SESSION_TTL_SECONDS));
    loginHeaders.append("Set-Cookie", csrfCookie(csrfToken, ADMIN_SESSION_TTL_SECONDS));
    return new Response(JSON.stringify({ success: true }), { status: 200, headers: loginHeaders });
  }

  if (path === "admin/logout" && request.method === "POST") {
    if (!isStrictSameOriginRequest(request, url) || !requireCsrf(request)) {
      return new Response(JSON.stringify({ success: false, error: "Request rejected." }), {
        status: 403,
        headers: { "Content-Type": "application/json" },
      });
    }
    const session = await verifyAdminSessionForRequest(readAdminCookie(request, "session"), env, request, db);
    if (session?.nonce) {
      await db.prepare("UPDATE admin_sessions SET revoked = 1 WHERE id = ?").bind(session.nonce).run();
    }
    await recordAudit(db, request, {
      action: "admin.logout",
      target: "admin",
      detail: "session revoked",
      ipHash: ctx.ipHash,
    });
    const logoutHeaders = new Headers({ "Content-Type": "application/json" });
    logoutHeaders.append("Set-Cookie", sessionCookie("", 0));
    logoutHeaders.append("Set-Cookie", csrfCookie("", 0));
    return new Response(JSON.stringify({ success: true }), { status: 200, headers: logoutHeaders });
  }

  if (path === "admin/sessions/revoke-all" && request.method === "POST") {
    if (!isStrictSameOriginRequest(request, url) || !requireCsrf(request)) {
      return new Response(JSON.stringify({ success: false, error: "Request rejected." }), {
        status: 403,
        headers: { "Content-Type": "application/json" },
      });
    }
    // A panic revoke is itself a privileged action: the caller must hold a live session.
    // Requiring only a self-asserted CSRF pair would let anyone with two forged cookies
    // revoke every administrator session.
    const revoker = await verifyAdminSessionForRequest(
      readAdminCookie(request, "session"),
      env,
      request,
      db
    );
    if (!revoker) {
      return new Response(JSON.stringify({ success: false, error: "Authentication required." }), {
        status: 401,
        headers: { "Content-Type": "application/json" },
      });
    }
    await db.prepare("UPDATE admin_sessions SET revoked = 1").run();
    await db.prepare("UPDATE admin_session_state SET epoch = epoch + 1, updated_at = ? WHERE id = 1").bind(nowIso()).run();
    await recordAudit(db, request, { action: "session.revoke_all", target: "all sessions", detail: "panic revoke", ipHash: ctx.ipHash });
    const revokeHeaders = new Headers({ "Content-Type": "application/json" });
    revokeHeaders.append("Set-Cookie", sessionCookie("", 0));
    revokeHeaders.append("Set-Cookie", csrfCookie("", 0));
    return new Response(JSON.stringify({ success: true }), { status: 200, headers: revokeHeaders });
  }

  return null;
}
