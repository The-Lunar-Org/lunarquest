/**
 * /api router — Mission Control rebuild.
 *
 * Thin dispatcher: request hardening lives in lib/core.js, domain logic lives in
 * lib/{public-api,v2-api,admin-auth,admin-api}.js. Routing order matters:
 *   1. CORS preflight + exact-match origin allowlist
 *   2. pepper / D1 availability gates
 *   3. admin-host isolation (the admin host serves ONLY admin/*)
 *   4. v2 public surface, admin auth, admin API (session + CSRF guarded), public API
 */

import {
  ALLOWED_ORIGINS,
  getAllowedOrigin,
  jsonTooDeep,
  jsonHasForbiddenKey,
  readShieldedJson,
  hashClientIp,
  isStrictSameOriginRequest,
  jsonResponse,
  timingSafeEqual,
  cleanText,
  cleanUsername,
  normalizeRateLimitAddress,
  getClientIp,
  sha256Hex,
  toInteger,
  parseRewardOrbs,
  versionAtLeast,
  evaluateSignatureHeaders,
  hashSubnetPrefix,
} from "../lib/core.js";
import { getLeaderboardStatus, matchesHandleFilter, matchContentFilter } from "../lib/state.js";
import {
  evaluateIngestion,
  findActiveBan,
  insertBan,
  addAbuseFlag,
  recordRiskAttempt,
  commitTelemetry,
  recomputeMemberStats,
} from "../lib/ingestion.js";
import {
  adminConfigReady,
  createAdminSession,
  handleAdminAuth,
  readAdminCookie,
  requireCsrf,
  verifyAdminSession,
  verifyAdminSessionForRequest,
} from "../lib/admin-auth.js";
import { handleAdminApi } from "../lib/admin-api.js";
import { handlePublicApi, publicLeaderboardRow, projectLeaderboard, resolveCampaignKey } from "../lib/public-api.js";
import { handleLeaderboardV2 } from "../lib/v2-api.js";
import { handlePasskeyAuth } from "./auth/passkey.js";
import { handleSteamAuth } from "./auth/steam.js";
import { handleGoogleAuth } from "./auth/google.js";
import { handleHandoffAuth, reclaimInactiveHandles, pruneExpiredChallenges } from "./auth/handoff.js";
import { resolveCatalogEntry, publiclyVisibleClause, verifySessionToken, cachedJson } from "../lib/fortress.js";
import { isSupabaseConfigured, syncToSupabase } from "./supabase.js";

function getCookie(request, name) {
  const cookieHeader = request.headers.get("Cookie") || "";
  for (const part of cookieHeader.split(";")) {
    const [key, ...value] = part.trim().split("=");
    if (key === name) return value.join("=");
  }
  return "";
}

export async function onRequest(context) {
  const { request, env } = context;
  const url = new URL(request.url);
  let path = url.pathname.replace(/^\/api\/?/, "").replace(/\/$/, "");
  // Legacy alias: the desktop session opener is canonical under v2/.
  if (path === "telemetry/session/start") path = "v2/session/start";
  const origin = request.headers.get("Origin");
  const disallowedOrigin = origin && !getAllowedOrigin(origin);

  if (request.method === "OPTIONS") {
    const cors = {};
    const allowed = getAllowedOrigin(origin);
    if (allowed) {
      Object.assign(cors, {
        "Access-Control-Allow-Origin": allowed,
        "Access-Control-Allow-Methods": "GET, POST, OPTIONS",
        "Access-Control-Allow-Headers":
          "Content-Type, X-CSRF-Token, X-Admin-CSRF, X-LQ-Pubkey, X-LQ-Timestamp, X-LQ-Nonce, X-LQ-Signature, X-LQ-Session, X-LQ-Handoff, X-LQ-Channel, X-LQ-Device",
        "Access-Control-Expose-Headers": "X-LQ-Handoff, X-Admin-CSRF, X-CSRF-Token",
        "Access-Control-Max-Age": "86400",
        "Cross-Origin-Resource-Policy": "cross-origin",
        Vary: "Origin",
      });
    }
    return new Response(null, { status: disallowedOrigin ? 403 : 204, headers: cors });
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
    path === "reports" ||
    path.startsWith("v2/") ||
    path.startsWith("auth/");
  if (needsPepper && !env.HASH_PEPPER) {
    return jsonResponse({ success: false, error: "Service unavailable." }, 503, origin);
  }
  const needsDatabase =
    ["stats", "leaderboard", "username/check", "username/update", "telemetry/quest-complete", "telemetry/heartbeat", "telemetry/register", "telemetry/hwid-ack", "telemetry/check-ban", "user/delete", "user/logs", "reports"].includes(path) ||
    path.startsWith("v2/") ||
    path.startsWith("auth/") ||
    path.startsWith("admin/");
  if (needsDatabase && !db) {
    return jsonResponse({ success: false, error: "Leaderboard database is not configured." }, 503, origin);
  }

  if (isAdminHost(url.hostname, env) && !path.startsWith("admin/")) {
    return jsonResponse({ success: false, error: "Endpoint not found." }, 404, origin);
  }

  const ipHash = env.HASH_PEPPER ? await hashClientIp(request, env) : "";

  /* ---------------- v2 public surface ---------------- */

  if (path.startsWith("v2/")) {
    const shield = await shieldBody(request, 8192);
    if (shield.error) {
      return jsonResponse({ success: false, error: shield.error }, shield.status, origin);
    }
    const v2Response = await handleLeaderboardV2({ path, request, url, db, env, origin, body: shield.payload, rawBody: shield.text });
    return v2Response || jsonResponse({ success: false, error: "Endpoint not found." }, 404, origin);
  }

  /* ---------------- auth & identity surface ---------------- */

  if (path.startsWith("auth/")) {
    await pruneExpiredChallenges(db);
    const shield = await shieldBody(request, 16384);
    if (shield.error) {
      return jsonResponse({ success: false, error: shield.error }, shield.status, origin);
    }
    const authContext = {
      path,
      request,
      url,
      db,
      env,
      origin,
      ipHash,
      body: shield.payload,
      rawBody: shield.text,
    };
    if (path.startsWith("auth/passkey/")) {
      return handlePasskeyAuth(authContext);
    }
    if (path.startsWith("auth/steam/")) {
      return handleSteamAuth(authContext);
    }
    if (path.startsWith("auth/google/")) {
      return handleGoogleAuth(authContext);
    }
    return handleHandoffAuth(authContext);
  }

  /* ---------------- admin surface (admin host only) ---------------- */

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

    const authResponse = await handleAdminAuth({ path, request, url, db, env, origin, ipHash });
    if (authResponse) return authResponse;

    // Everything below requires a verified session.
    const session = await readAdminCookie(request, "session");
    if (!session) {
      return jsonResponse({ success: false, error: "Authentication required." }, 401, origin);
    }

    // Writes require strict same-origin + double-submit CSRF.
    if (request.method !== "GET" && request.method !== "HEAD") {
      if (!isStrictSameOriginRequest(request, url) || !requireCsrf(request)) {
        return jsonResponse({ success: false, error: "Request rejected." }, 403, origin);
      }
    }

    const shield = await shieldBody(request, 16384);
    if (shield.error) {
      return jsonResponse({ success: false, error: shield.error }, shield.status, origin);
    }

    const apiResponse = await handleAdminApi({
      path,
      request,
      url,
      db,
      env,
      origin,
      ipHash,
      body: shield.payload,
    });
    return apiResponse || jsonResponse({ success: false, error: "Endpoint not found." }, 404, origin);
  }

  /* ---------------- public surface ---------------- */

  try {
    // Support reports may carry up to three base64 screenshots (hard-capped server-side at
    // 4.5 MB decoded). Every other public endpoint stays on the 16 KB shield.
    const shield = await shieldBody(request, path === "reports" ? 7_000_000 : 16384);
    if (shield.error) {
      return jsonResponse({ success: false, error: shield.error }, shield.status, origin);
    }
    const publicContext = { path, request, url, db, env, origin, ipHash, body: shield.payload, rawBody: shield.text };
    const publicResponse =
      (path === "leaderboard" || path === "stats") && request.method === "GET"
        ? await cachedJson({ db, url, origin, ttl: 30, build: () => handlePublicApi(publicContext) })
        : await handlePublicApi(publicContext);
    return publicResponse || jsonResponse({ success: false, error: "Endpoint not found." }, 404, origin);
  } catch {
    return jsonResponse({ success: false, error: "Edge request failed." }, 500, origin);
  }
}

async function shieldBody(request, maxLength) {
  if (request.method !== "GET" && request.method !== "HEAD") {
    const shielded = await readShieldedJson(request, maxLength);
    if (shielded.error) return shielded;
    return { payload: shielded.payload, text: shielded.text || "" };
  }
  return { payload: null, text: "" };
}

function isAdminHost(hostname, env) {
  const adminHost = env.ADMIN_HOST || "lunarquest-admin.pages.dev";
  return hostname === adminHost || hostname.endsWith(`.${adminHost}`);
}

/**
 * Exported strictly for the automated security regression suite
 * (`cloudflare-web/tests/security.test.mjs`). Nothing in the request path reads this object.
 * These are the invariants an attacker would need to break; keeping them callable is what
 * makes the regression suite able to prove they still hold after future refactors.
 */
export const __securityInternals = {
  ALLOWED_ORIGINS,
  getAllowedOrigin,
  jsonTooDeep,
  jsonHasForbiddenKey,
  readShieldedJson,
  isStrictSameOriginRequest,
  isAdminHost,
  jsonShield: readShieldedJson,
  getClientIp,
  normalizeRateLimitAddress,
  hashClientIp,
  sha256Hex,
  cleanText,
  cleanUsername,
  toInteger,
  createAdminSession,
  verifyAdminSession,
  recordRiskAttempt,
  evaluateIngestion,
  findActiveBan,
  insertBan,
  addAbuseFlag,
  commitTelemetry,
  recomputeMemberStats,
  timingSafeEqual,
  getLeaderboardStatus,
  publicLeaderboardRow,
  projectLeaderboard,
  matchesHandleFilter,
  matchContentFilter,
  resolveCampaignKey,
  resolveCatalogEntry,
  publiclyVisibleClause,
  verifySessionToken,
  parseRewardOrbs,
  versionAtLeast,
  evaluateSignatureHeaders,
  hashSubnetPrefix,
  handlePasskeyAuth,
  handleSteamAuth,
  handleGoogleAuth,
  handleHandoffAuth,
  reclaimInactiveHandles,
  pruneExpiredChallenges,
};
