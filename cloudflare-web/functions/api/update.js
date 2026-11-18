/**
 * GET /api/update?platform=<tauri_target>&version=<current_version>
 *
 * Translates the GitHub releases API into the Tauri updater manifest format.
 * Tauri plugin-updater calls this endpoint; it must return a JSON manifest or
 * HTTP 204 (no update available).
 *
 * Tauri target strings:
 *   darwin-aarch64, darwin-x86_64,
 *   linux-x86_64,
 *   windows-x86_64
 *
 * Response (update available):
 *   { version, notes, pub_date, platforms: { [target]: { signature, url } } }
 * Response (no update):
 *   HTTP 204 No Content
 */

const GITHUB_REPO = "The-Lunar-Org/lunarquest";
const GITHUB_API = `https://api.github.com/repos/${GITHUB_REPO}/releases/latest`;

/** Map Tauri target → asset filename pattern search strings (in priority order) */
const TARGET_ASSET_PATTERNS = {
  "darwin-aarch64": ["aarch64.dmg", "arm64.dmg", "macos.dmg"],
  "darwin-x86_64": ["x64.dmg", "x86_64.dmg", "macos.dmg"],
  "linux-x86_64": ["amd64.AppImage", "x86_64.AppImage", ".AppImage", "amd64.deb"],
  "windows-x86_64": ["x64-setup.exe", "x86_64-setup.exe", ".exe"],
};

/** Sig asset shares the same basename with an extra .sig extension */
function findAsset(assets, patterns) {
  for (const pattern of patterns) {
    const asset = assets.find(
      (a) => a.name.includes(pattern) && !a.name.endsWith(".sig") && !a.name.endsWith(".json")
    );
    if (asset) return asset;
  }
  return null;
}

function findSigAsset(assets, binaryName) {
  return assets.find((a) => a.name === binaryName + ".sig");
}

function semverGt(a, b) {
  const parse = (v) => v.replace(/^v/, "").split(".").map(Number);
  const [aMaj, aMin, aPatch] = parse(a);
  const [bMaj, bMin, bPatch] = parse(b);
  if (aMaj !== bMaj) return aMaj > bMaj;
  if (aMin !== bMin) return aMin > bMin;
  return aPatch > bPatch;
}

export async function onRequestGet(context) {
  const { searchParams } = new URL(context.request.url);
  const targetParam = searchParams.get("platform") ?? "";
  const currentVersion = searchParams.get("version") ?? "0.0.0";

  // Fetch the latest release from GitHub
  let release;
  try {
    const ghToken = context.env?.GITHUB_TOKEN ?? "";
    const headers = { "User-Agent": "lunarquest-updater/1.0" };
    if (ghToken) headers["Authorization"] = `Bearer ${ghToken}`;

    const res = await fetch(GITHUB_API, { headers });
    if (!res.ok) {
      return new Response(JSON.stringify({ error: "GitHub API unavailable" }), {
        status: 502,
        headers: corsHeaders(context.request),
      });
    }
    release = await res.json();
  } catch {
    return new Response(JSON.stringify({ error: "Upstream fetch failed" }), {
      status: 502,
      headers: corsHeaders(context.request),
    });
  }

  const latestVersion = release.tag_name ?? "0.0.0";

  // No update available
  if (!semverGt(latestVersion, currentVersion)) {
    return new Response(null, {
      status: 204,
      headers: corsHeaders(context.request),
    });
  }

  const assets = release.assets ?? [];

  // Build platforms object — include every target we can find assets for
  const platforms = {};
  for (const [target, patterns] of Object.entries(TARGET_ASSET_PATTERNS)) {
    const binary = findAsset(assets, patterns);
    if (!binary) continue;
    const sigAsset = findSigAsset(assets, binary.name);
    if (!sigAsset) continue; // signature required for verified installs

    // Read the .sig file content
    let signature = "";
    try {
      const sigRes = await fetch(sigAsset.browser_download_url, {
        headers: { "User-Agent": "lunarquest-updater/1.0" },
      });
      if (sigRes.ok) signature = (await sigRes.text()).trim();
    } catch {
      /* skip this target if sig fetch fails */
      continue;
    }

    platforms[target] = {
      signature,
      url: binary.browser_download_url,
    };
  }

  // If we specifically know the requesting platform and have no data for it,
  // respond 204 rather than serve an unusable manifest.
  if (targetParam && Object.keys(platforms).length === 0) {
    return new Response(null, { status: 204, headers: corsHeaders(context.request) });
  }

  const manifest = {
    version: latestVersion,
    notes: release.body ?? "",
    pub_date: release.published_at ?? new Date().toISOString(),
    platforms,
  };

  return new Response(JSON.stringify(manifest), {
    status: 200,
    headers: {
      ...corsHeaders(context.request),
      "Content-Type": "application/json; charset=utf-8",
      "Cache-Control": "public, max-age=300, stale-while-revalidate=60",
    },
  });
}

function corsHeaders(request) {
  const origin = request.headers.get("Origin") ?? "";
  const allowed = [
    "tauri://localhost",
    "https://tauri.localhost",
    "http://localhost:1420",
  ];
  return {
    "Access-Control-Allow-Origin": allowed.includes(origin) ? origin : "tauri://localhost",
    "Vary": "Origin",
  };
}
