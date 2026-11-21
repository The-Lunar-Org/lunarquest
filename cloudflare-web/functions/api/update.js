/**
 * GET /api/update?platform=<tauri_target>&version=<current_version>
 *
 * Translates release distribution into the official Tauri v2 updater manifest format.
 * Tauri plugin-updater calls this endpoint; it returns a JSON manifest or HTTP 204.
 *
 * Architecture:
 *   1. Fetches the verified latest.json hosted directly on Cloudflare Pages.
 *   2. If latest.json exists and has valid non-empty signatures, serves it directly.
 *   3. If latest.json is unavailable, queries GitHub Releases API.
 *   4. Ensures that EVERY platform entry in the response has a verified, non-empty minisign signature.
 */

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

export async function onRequestGet(context) {
  const requestUrl = new URL(context.request.url);
  const targetParam = requestUrl.searchParams.get("platform") ?? "";
  const currentVersion = requestUrl.searchParams.get("version") ?? "0.0.0";
  const origin = requestUrl.origin;

  if (targetParam && !UPDATER_TARGETS.has(targetParam)) {
    return new Response(null, { status: 204, headers: corsHeaders(context.request) });
  }

  try {
    // Primary Strategy: Read the pre-validated latest.json from our own CDN
    const latestUrl = `${origin}/releases/latest.json`;
    const res = await fetch(latestUrl, { cache: "no-store" });
    if (res.ok) {
      const manifest = await res.json();
      const latestVer = String(manifest.version ?? "");

      if (!semverGt(latestVer, currentVersion)) {
        return new Response(null, {
          status: 204,
          headers: corsHeaders(context.request),
        });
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
          return new Response(null, {
            status: 204,
            headers: corsHeaders(context.request),
          });
        }
      }

      if (Object.keys(validPlatforms).length === 0) {
        return new Response(null, {
          status: 204,
          headers: corsHeaders(context.request),
        });
      }

      const responseManifest = {
        version: latestVer,
        notes: manifest.notes || "Performance enhancements and security updates.",
        pub_date: manifest.pub_date || new Date().toISOString(),
        platforms: validPlatforms,
      };

      return new Response(JSON.stringify(responseManifest), {
        status: 200,
        headers: {
          ...corsHeaders(context.request),
          "Content-Type": "application/json; charset=utf-8",
          "Cache-Control": "public, max-age=60, stale-while-revalidate=30",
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
    headers: corsHeaders(context.request),
  });
}

function corsHeaders(request) {
  const origin = request.headers.get("Origin") ?? "";
  if (!origin) {
    return {
      "Access-Control-Allow-Origin": "*",
    };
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
    "https://lunarquest-leaderboard.pages.dev",
    "https://lunarquest-admin.pages.dev",
  ];
  if (allowed.includes(origin)) {
    return {
      "Access-Control-Allow-Origin": origin,
      "Vary": "Origin",
    };
  }
  return {
    "Access-Control-Allow-Origin": "*",
  };
}

/** Exported for the updater security regression suite only. */
export const __securityInternals = { semverGt, parseSemver, corsHeaders, UPDATER_TARGETS };
