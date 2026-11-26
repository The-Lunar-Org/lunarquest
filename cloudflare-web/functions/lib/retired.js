/**
 * Retired feature surface.
 *
 * Leaderboard, usernames/machine handles, and OAuth/passkey recovery are permanently retired.
 * The routes stay reachable just long enough to tell old clients, caches, and bookmarks that the
 * feature is gone — always with `410 Gone`, never a 404 or 500. No retired table is dropped, so
 * an older installed client can keep sending legacy telemetry without tripping a D1 error.
 */

import { getCacheEpoch } from "./fortress.js";
import { jsonResponse } from "./core.js";

const RETIRED_EXACT = new Set([
  "leaderboard",
  "stats",
  "public/leaderboard",
  "public/stats",
  "v2/leaderboard",
  "v2/stats",
  "v2/events",
  "v2/profile",
  "v2/identity",
]);

const RETIRED_PREFIXES = [
  "username/",
  "auth/",
  "v2/identity/",
  "public/leaderboard/",
];

export function isRetiredApiPath(path) {
  if (RETIRED_EXACT.has(path)) return true;
  return RETIRED_PREFIXES.some((prefix) => path === prefix.slice(0, -1) || path.startsWith(prefix));
}

export function retiredResponse(origin) {
  return jsonResponse(
    { ok: false, retired: true, error: "This feature has been disabled." },
    410,
    origin,
    { "Cache-Control": "no-store, max-age=0", "X-LQ-Retired": "1" }
  );
}

/**
 * Drop any cached leaderboard projection. `cachedJson` keys include the salted cache epoch plus
 * the request origin, so purge both the bare URL and the live key. Failures are best-effort: a
 * cache miss must never turn a 410 into a 500.
 */
export async function purgeRetiredCache(db, url, origin) {
  if (typeof caches === "undefined" || !caches.default) return;
  try {
    const bare = new URL(url.toString());
    bare.search = "";
    await caches.default.delete(new Request(bare.toString(), { method: "GET" }));
  } catch {
    // Cache API unavailable in this runtime.
  }
  if (!db) return;
  try {
    const epoch = await getCacheEpoch(db);
    const keyUrl = new URL(url.toString());
    keyUrl.searchParams.set("__lq_e", epoch);
    keyUrl.searchParams.set("__lq_o", origin || "");
    await caches.default.delete(new Request(keyUrl.toString(), { method: "GET" }));
  } catch {
    // The epoch lookup is best-effort; the response is already uncacheable.
  }
}
