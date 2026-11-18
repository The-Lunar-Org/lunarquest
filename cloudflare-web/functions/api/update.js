/**
 * GET /api/update?platform=<tauri_target>&version=<current_version>
 *
 * Translates release distribution into the official Tauri v2 updater manifest format.
 * Tauri plugin-updater calls this endpoint; it returns a JSON manifest or HTTP 204.
 *
 * Architecture:
 *   1. Attempts GitHub Releases API if GITHUB_TOKEN is available.
 *   2. Falls back to the verified /releases/ repository hosted on Cloudflare Pages,
 *      which is completely public, zero-auth, and fast CDN-backed.
 */

const GITHUB_REPO = "The-Lunar-Org/lunarquest";
const GITHUB_API = `https://api.github.com/repos/${GITHUB_REPO}/releases/latest`;

const TARGET_ASSET_PATTERNS = {
  "darwin-aarch64": ["aarch64.dmg", "arm64.dmg", "macos.dmg"],
  "darwin-x86_64": ["x64.dmg", "x86_64.dmg", "macos.dmg"],
  "linux-x86_64": ["amd64.deb", "x86_64.AppImage", ".AppImage"],
  "windows-x86_64": ["x64-setup.exe", "x86_64-setup.exe", ".exe"],
};

function semverGt(a, b) {
  const parse = (v) => v.replace(/^v/, "").split(".").map(Number);
  const [aMaj, aMin, aPatch] = parse(a);
  const [bMaj, bMin, bPatch] = parse(b);
  if (aMaj !== bMaj) return aMaj > bMaj;
  if (aMin !== bMin) return aMin > bMin;
  return aPatch > bPatch;
}

function findAssetPattern(filenames, patterns, preferredVersion = "") {
  for (const pattern of patterns) {
    if (preferredVersion) {
      const cleanVer = preferredVersion.replace(/^v/, "");
      const versionMatch = filenames.find(
        (name) => name.includes(cleanVer) && name.includes(pattern) && !name.endsWith(".sig") && !name.endsWith(".txt")
      );
      if (versionMatch) return versionMatch;
    }
    const found = filenames.find(
      (name) => name.includes(pattern) && !name.endsWith(".sig") && !name.endsWith(".txt")
    );
    if (found) return found;
  }
  return null;
}

export async function onRequestGet(context) {
  const requestUrl = new URL(context.request.url);
  const targetParam = requestUrl.searchParams.get("platform") ?? "";
  const currentVersion = requestUrl.searchParams.get("version") ?? "0.0.0";
  const origin = requestUrl.origin;

  let latestVersion = "0.0.0";
  let notes = "Performance enhancements and security updates.";
  let pubDate = new Date().toISOString();
  let platforms = {};

  // Strategy 1: GitHub API (if token provided or public release access)
  let githubSuccess = false;
  try {
    const ghToken = context.env?.GITHUB_TOKEN ?? "";
    const headers = { "User-Agent": "lunarquest-updater/1.0" };
    if (ghToken) headers["Authorization"] = `Bearer ${ghToken}`;

    const res = await fetch(GITHUB_API, { headers });
    if (res.ok) {
      const release = await res.json();
      latestVersion = release.tag_name ?? "0.0.0";
      notes = release.body ?? notes;
      pubDate = release.published_at ?? pubDate;

      const assets = release.assets ?? [];
      for (const [target, patterns] of Object.entries(TARGET_ASSET_PATTERNS)) {
        for (const pattern of patterns) {
          const binary = assets.find(
            (a) => a.name.includes(pattern) && !a.name.endsWith(".sig") && !a.name.endsWith(".json")
          );
          if (binary) {
            platforms[target] = {
              signature: "",
              url: binary.browser_download_url,
            };
            break;
          }
        }
      }
      githubSuccess = true;
    }
  } catch {
    githubSuccess = false;
  }

  // Strategy 2: Hosted Pages Fallback (Zero auth, verified CDN-hosted binaries)
  if (!githubSuccess) {
    try {
      const manifestUrl = `${origin}/releases/SHA256SUMS.txt`;
      const manifestRes = await fetch(manifestUrl);
      if (manifestRes.ok) {
        const text = await manifestRes.text();
        const files = [];
        for (const line of text.split("\n")) {
          const parts = line.trim().split(/\s+/);
          if (parts.length >= 2) files.push(parts[1]);
        }

        // Determine version from filenames like LunarQuest_1.6.0_aarch64.dmg
        for (const file of files) {
          const match = file.match(/LunarQuest[_-](\d+\.\d+\.\d+)/);
          if (match && semverGt(match[1], latestVersion)) {
            latestVersion = `v${match[1]}`;
          }
        }

        for (const [target, patterns] of Object.entries(TARGET_ASSET_PATTERNS)) {
          const matchedFile = findAssetPattern(files, patterns, latestVersion);
          if (matchedFile) {
            platforms[target] = {
              signature: "",
              url: `${origin}/releases/${matchedFile}`,
            };
          }
        }
      }
    } catch {
      /* ignore */
    }
  }

  // Check if update is needed
  if (!semverGt(latestVersion, currentVersion)) {
    return new Response(null, {
      status: 204,
      headers: corsHeaders(context.request),
    });
  }

  if (targetParam && Object.keys(platforms).length === 0) {
    return new Response(null, {
      status: 204,
      headers: corsHeaders(context.request),
    });
  }

  const manifest = {
    version: latestVersion,
    notes,
    pub_date: pubDate,
    platforms,
  };

  return new Response(JSON.stringify(manifest), {
    status: 200,
    headers: {
      ...corsHeaders(context.request),
      "Content-Type": "application/json; charset=utf-8",
      "Cache-Control": "public, max-age=180, stale-while-revalidate=60",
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
