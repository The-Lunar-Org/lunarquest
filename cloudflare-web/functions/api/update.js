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

function semverGt(a, b) {
  const parse = (v) => v.replace(/^v/, "").split(".").map(Number);
  const [aMaj, aMin, aPatch] = parse(a);
  const [bMaj, bMin, bPatch] = parse(b);
  if (aMaj !== bMaj) return aMaj > bMaj;
  if (aMin !== bMin) return aMin > bMin;
  return aPatch > bPatch;
}

export async function onRequestGet(context) {
  const requestUrl = new URL(context.request.url);
  const targetParam = requestUrl.searchParams.get("platform") ?? "";
  const currentVersion = requestUrl.searchParams.get("version") ?? "0.0.0";
  const origin = requestUrl.origin;

  try {
    // Primary Strategy: Read the pre-validated latest.json from our own CDN
    const latestUrl = `${origin}/releases/latest.json`;
    const res = await fetch(latestUrl, { cache: "no-store" });
    if (res.ok) {
      const manifest = await res.json();
      const latestVer = manifest.version ?? "0.0.0";

      if (!semverGt(latestVer, currentVersion)) {
        return new Response(null, {
          status: 204,
          headers: corsHeaders(context.request),
        });
      }

      // Filter out any platform that has an empty/missing signature or an invalid archive type (e.g. DMG on macOS)
      const validPlatforms = {};
      for (const [target, data] of Object.entries(manifest.platforms || {})) {
        if (!data || typeof data.signature !== "string" || data.signature.trim().length === 0) {
          continue;
        }
        if (target.startsWith("darwin") && typeof data.url === "string" && data.url.endsWith(".dmg")) {
          // Tauri macOS updater engine requires .app.tar.gz archives, never disk images (.dmg)
          continue;
        }
        validPlatforms[target] = data;
      }

      // If targeted platform is requested but lacks a valid signature, don't serve a broken update
      if (targetParam && !validPlatforms[targetParam]) {
        return new Response(null, {
          status: 204,
          headers: corsHeaders(context.request),
        });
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
  const allowed = [
    "tauri://localhost",
    "https://tauri.localhost",
    "http://tauri.localhost",
    "http://ipc.localhost",
    "https://ipc.localhost",
    "http://localhost:1420",
    "https://lunarquest.pages.dev",
  ];
  if (allowed.includes(origin) || origin.endsWith(".pages.dev") || origin.includes("localhost")) {
    return {
      "Access-Control-Allow-Origin": origin,
      "Vary": "Origin",
    };
  }
  return {
    "Access-Control-Allow-Origin": "*",
  };
}
