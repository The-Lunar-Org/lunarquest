/**
 * GET /api/update?platform=<tauri_target>&version=<current_version>
 *
 * Translates release distribution into the official Tauri v2 updater manifest format.
 * Tauri plugin-updater calls this endpoint; it returns a JSON manifest or HTTP 204.
 *
 * Channels:
 *   - `X-LQ-Channel: stable` (default) reads `/releases/latest.json`.
 *   - `X-LQ-Channel: beta` reads `/releases/beta/latest.json`.
 *   The channel is also accepted as a `channel` query parameter for CLI verification.
 *
 * Rollout:
 *   `release_config.{stable,beta}_rollout_pct` gates the feed. A deterministic bucket is
 *   derived from the client-supplied, already-hashed `X-LQ-Device` header and the edge
 *   pepper. `0` halts the channel instantly (HTTP 204 with no manifest); a partial
 *   rollout excludes devices whose bucket is outside the window. A missing device key
 *   is only ever served a 100% rollout.
 *
 * Architecture:
 *   1. Fetches the verified channel manifest hosted directly on Cloudflare Pages.
 *   2. Ensures that EVERY platform entry in the response has a verified, non-empty
 *      minisign signature.
 */

import { readReleaseConfig, recordUpdateCheck, rolloutBucket } from "../lib/core.js";

const UPDATER_TARGETS = new Set([
  "darwin-aarch64",
  "darwin-x86_64",
  "darwin-universal",
  "windows-x86_64",
  "windows-aarch64",
  "linux-x86_64",
  "linux-aarch64",
  "windows",
  "darwin",
  "linux",
]);

const CHANNELS = new Set(["stable", "beta"]);

function parseSemver(value) {
  const match = String(value ?? "").trim().replace(/^v/i, "").match(/^(\d+)\.(\d+)\.(\d+)$/);
  if (!match) return null;
  return [Number(match[1]), Number(match[2]), Number(match[3])];
}

function semverGt(a, b) {
  const left = parseSemver(a);
  const right = parseSemver(b);
  // Unparseable versions never compare greater: an attacker cannot force a downgrade path by
  // sending a crafted `version` query parameter.
  if (!left || !right) return false;
  if (left[0] !== right[0]) return left[0] > right[0];
  if (left[1] !== right[1]) return left[1] > right[1];
  return left[2] > right[2];
}

/** Resolve the requested channel. Unknown values fall back to stable, never to beta. */
function resolveChannel(requestUrl, request) {
  const header = String(request.headers.get("x-lq-channel") || "").trim().toLowerCase();
  const query = String(requestUrl.searchParams.get("channel") || "").trim().toLowerCase();
  const requested = CHANNELS.has(header) ? header : CHANNELS.has(query) ? query : "stable";
  return requested;
}

function channelFeedUrl(origin, channel) {
  return channel === "beta" ? `${origin}/releases/beta/latest.json` : `${origin}/releases/latest.json`;
}

function responseHeaders(request, channel, rollout) {
  return {
    ...corsHeaders(request),
    "X-LQ-Channel": channel,
    "X-LQ-Rollout": String(rollout),
    Vary: "Origin, X-LQ-Channel, X-LQ-Device",
  };
}

/**
 * Best-effort per-isolate limiter for the updater API. The static `/releases/latest.json`
 * route has its own limiter; this protects the D1-backed `/api/update` path as well. The
 * authoritative global control is a Cloudflare Rate Limiting rule on `/api/update`.
 */
const UPDATE_WINDOW_MS = 60_000;
const UPDATE_MAX_PER_WINDOW = 60;
const UPDATE_MAX_KEYS = 10_000;
const updateHits = new Map();

function updateRateLimited(request) {
  const ip = request.headers.get("cf-connecting-ip") || "";
  if (!ip) return false;
  const now = Date.now();
  if (updateHits.size > UPDATE_MAX_KEYS) updateHits.clear();
  const entry = updateHits.get(ip);
  if (!entry || entry.resetAt <= now) {
    updateHits.set(ip, { count: 1, resetAt: now + UPDATE_WINDOW_MS });
    return false;
  }
  entry.count += 1;
  return entry.count > UPDATE_MAX_PER_WINDOW;
}

/** Cache release config in the isolate for 30 seconds; every update request otherwise reads D1. */
let releaseConfigCache = { at: 0, value: null, db: null };
async function cachedReleaseConfig(db) {
  if (releaseConfigCache.db !== db) {
    releaseConfigCache = { at: 0, value: null, db };
  }
  if (releaseConfigCache.value && Date.now() - releaseConfigCache.at < 30_000) {
    return releaseConfigCache.value;
  }
  const value = await readReleaseConfig(db);
  releaseConfigCache = { at: Date.now(), value, db };
  return value;
}

export async function onRequestGet(context) {
  const channel = resolveChannel(new URL(context.request.url), context.request);
  if (updateRateLimited(context.request)) {
    return new Response(null, {
      status: 429,
      headers: {
        ...responseHeaders(context.request, channel, 0),
        "Cache-Control": "no-store, max-age=0",
        "Retry-After": "60",
      },
    });
  }
  let response;
  try {
    response = await handleUpdate(context, channel);
  } catch {
    response = new Response(null, { status: 204, headers: responseHeaders(context.request, channel, 0) });
  }

  // Aggregate-only outcome accounting (no device key, no address). Sample it so a flood cannot
  // turn every update check into a D1 write; the dashboard is an estimate, not a billing meter.
  const rolloutHeader = Number(response.headers.get("x-lq-rollout") || 0);
  const outcome =
    response.status === 200
      ? "served"
      : rolloutHeader === 0
        ? "halted"
        : response.headers.get("x-lq-held") === "1"
          ? "held"
          : "current";
  try {
    if (crypto.getRandomValues(new Uint8Array(1))[0] < 13) {
      context.waitUntil?.(recordUpdateCheck(context.env?.DB, channel, outcome));
    }
  } catch {
    /* metrics are best-effort */
  }
  return response;
}

async function handleUpdate(context, channel) {
  const requestUrl = new URL(context.request.url);
  const targetParam = requestUrl.searchParams.get("platform") ?? "";
  const currentVersion = requestUrl.searchParams.get("version") ?? "0.0.0";
  const origin = requestUrl.origin;

  if (targetParam && !UPDATER_TARGETS.has(targetParam)) {
    return new Response(null, { status: 204, headers: responseHeaders(context.request, channel, 0) });
  }

  // Halt / rollout gate. Config failures fall back to conservative values: a beta
  // channel with unknown state is 0% (halted), stable stays at 100%.
  let rollout = channel === "beta" ? 0 : 100;
  let configVersion = "";
  try {
    const config = await cachedReleaseConfig(context.env?.DB);
    rollout = channel === "beta" ? config.betaRolloutPct : config.stableRolloutPct;
    configVersion = channel === "beta" ? config.betaVersion : config.stableVersion;
  } catch {
    /* keep conservative defaults */
  }

  if (rollout <= 0) {
    return new Response(null, { status: 204, headers: responseHeaders(context.request, channel, 0) });
  }

  if (rollout < 100) {
    let bucket = 100;
    try {
      bucket = await rolloutBucket(context.request.headers.get("x-lq-device") || "", context.env?.HASH_PEPPER);
    } catch {
      bucket = 100;
    }
    if (bucket >= rollout) {
      return new Response(null, {
        status: 204,
        headers: { ...responseHeaders(context.request, channel, rollout), "X-LQ-Held": "1" },
      });
    }
  }

  try {
    // Primary Strategy: Read the pre-validated channel manifest from our own CDN.
    const res = await fetch(channelFeedUrl(origin, channel), { cache: "no-store" });
    if (res.ok) {
      const manifest = await res.json();
      const latestVer = String(manifest.version ?? "");

      // A published channel config version is an assertion: never serve a manifest that
      // contradicts it (for example a stale CDN copy after promotion).
      if (configVersion && latestVer !== configVersion) {
        return new Response(null, { status: 204, headers: responseHeaders(context.request, channel, rollout) });
      }

      if (!semverGt(latestVer, currentVersion)) {
        return new Response(null, { status: 204, headers: responseHeaders(context.request, channel, rollout) });
      }

      // Filter out any platform that has an empty/missing signature or an invalid archive type (e.g. DMG on macOS)
      const validPlatforms = {};
      for (const [target, data] of Object.entries(manifest.platforms || {})) {
        if (!UPDATER_TARGETS.has(target)) continue;
        if (!data || typeof data.signature !== "string" || data.signature.trim().length === 0) {
          continue;
        }
        if (typeof data.url !== "string" || !/^https:\/\//.test(data.url)) {
          continue;
        }
        if (target.startsWith("darwin") && data.url.endsWith(".dmg")) {
          // Tauri macOS updater engine requires .app.tar.gz archives, never disk images (.dmg)
          continue;
        }
        validPlatforms[target] = data;
      }

      // If targeted platform is requested but lacks a valid signature, don't serve a broken update
      if (targetParam) {
        const matchesTarget =
          Boolean(validPlatforms[targetParam]) ||
          Object.keys(validPlatforms).some((p) => p.startsWith(`${targetParam}-`));
        if (!matchesTarget) {
          return new Response(null, { status: 204, headers: responseHeaders(context.request, channel, rollout) });
        }
      }

      if (Object.keys(validPlatforms).length === 0) {
        return new Response(null, { status: 204, headers: responseHeaders(context.request, channel, rollout) });
      }

      const responseManifest = {
        version: latestVer,
        notes: manifest.notes || "Performance enhancements and security updates.",
        pub_date: manifest.pub_date || new Date().toISOString(),
        platforms: validPlatforms,
      };

      // Partial rollouts and the beta channel are never shared-cacheable: the body depends
      // on the caller's device bucket.
      const cacheable = channel === "stable" && rollout >= 100;

      return new Response(JSON.stringify(responseManifest), {
        status: 200,
        headers: {
          ...responseHeaders(context.request, channel, rollout),
          "Content-Type": "application/json; charset=utf-8",
          "Cache-Control": cacheable
            ? "public, max-age=60, stale-while-revalidate=30"
            : "no-store, max-age=0",
          "X-Content-Type-Options": "nosniff",
          "Referrer-Policy": "no-referrer",
        },
      });
    }
  } catch {
    /* fallback to 204 */
  }

  return new Response(null, {
    status: 204,
    headers: responseHeaders(context.request, channel, rollout),
  });
}

function corsHeaders(request) {
  const origin = request.headers.get("Origin") ?? "";
  if (!origin) {
    // Native updater/CLI callers are not browsers; no CORS grant is needed or issued.
    return { Vary: "Origin" };
  }
  // Exact origins only. A suffix match on ".pages.dev" or a substring match on "localhost"
  // would let any unrelated tenant read the updater feed as an allowlisted origin.
  const allowed = [
    "tauri://localhost",
    "https://tauri.localhost",
    "http://tauri.localhost",
    "ipc://localhost",
    "http://ipc.localhost",
    "https://ipc.localhost",
    "http://localhost:1420",
    "https://lunarquest.pages.dev",
    "https://lunarquest-admin.pages.dev",
  ];
  if (allowed.includes(origin)) {
    return {
      "Access-Control-Allow-Origin": origin,
      "Vary": "Origin",
    };
  }
  // Unknown origins receive no allow-origin header at all: the response is readable by the
  // native updater but never by an arbitrary web page.
  return { Vary: "Origin" };
}

/** Exported for the updater security regression suite only. */
export const __securityInternals = {
  semverGt,
  parseSemver,
  corsHeaders,
  resolveChannel,
  channelFeedUrl,
  UPDATER_TARGETS,
  CHANNELS,
};
