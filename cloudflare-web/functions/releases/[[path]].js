/**
 * Missing release artifacts must never SPA-fallback to index.html with HTTP 200.
 * A real installer is multi-megabyte and never begins with `<`; the SPA fallback is a small
 * HTML document. The manifest is a legitimate small text file and is allowed through.
 */
const INSTALLER = /\.(dmg|exe|msi|deb|rpm|appimage|zip)$/i;
const MIN_INSTALLER_BYTES = 100_000;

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

function findAssetPattern(filenames, patterns) {
  for (const pattern of patterns) {
    const found = filenames.find(
      (name) => name.includes(pattern) && !name.endsWith(".sig") && !name.endsWith(".txt")
    );
    if (found) return found;
  }
  return null;
}

async function synthesizeManifest(origin) {
  let latestVersion = "1.6.0";
  const notes = "LunarQuest desktop companion updates and security enhancements.";
  const pubDate = new Date().toISOString();
  const platforms = {};

  try {
    const res = await fetch(`${origin}/releases/SHA256SUMS.txt`);
    if (res.ok) {
      const text = await res.text();
      const files = [];
      for (const line of text.split("\n")) {
        const parts = line.trim().split(/\s+/);
        if (parts.length >= 2) files.push(parts[1]);
      }
      for (const file of files) {
        const match = file.match(/LunarQuest[_-](\d+\.\d+\.\d+)/);
        if (match && semverGt(match[1], latestVersion)) {
          latestVersion = `v${match[1]}`;
        }
      }
      for (const [target, patterns] of Object.entries(TARGET_ASSET_PATTERNS)) {
        const matched = findAssetPattern(files, patterns);
        if (matched) {
          platforms[target] = {
            signature: "",
            url: `${origin}/releases/${matched}`,
          };
        }
      }
    }
  } catch {
    /* fallback to empty platforms */
  }

  return {
    version: latestVersion.startsWith("v") ? latestVersion : `v${latestVersion}`,
    notes,
    pub_date: pubDate,
    platforms,
  };
}

function notFound() {
  return new Response("Release artifact not found.\n", {
    status: 404,
    headers: {
      "Content-Type": "text/plain; charset=utf-8",
      "Cache-Control": "no-store",
      "X-Content-Type-Options": "nosniff",
      "X-Robots-Tag": "noindex, nofollow",
    },
  });
}

export async function onRequest(context) {
  const url = new URL(context.request.url);
  const isManifest = url.pathname.endsWith("/latest.json") || url.pathname.endsWith("/manifest.json");

  const response = await context.next();

  if (isManifest) {
    const contentType = (response.headers.get("Content-Type") || "").toLowerCase();
    const isHtml = contentType.includes("text/html");
    if (response.status === 200 && !isHtml) {
      return new Response(response.body, {
        status: 200,
        headers: {
          "Content-Type": "application/json; charset=utf-8",
          "Cache-Control": "public, max-age=60, stale-while-revalidate=30",
          "Access-Control-Allow-Origin": "*",
        },
      });
    }

    // Synthesize fallback manifest from hosted SHA256SUMS.txt
    const manifest = await synthesizeManifest(url.origin);
    return new Response(JSON.stringify(manifest), {
      status: 200,
      headers: {
        "Content-Type": "application/json; charset=utf-8",
        "Cache-Control": "public, max-age=60, stale-while-revalidate=30",
        "Access-Control-Allow-Origin": "*",
      },
    });
  }

  if (response.status !== 200) return response;

  const installer = INSTALLER.test(url.pathname);
  if (installer) {
    const length = Number(response.headers.get("Content-Length") || 0);
    if (length > 0 && length < MIN_INSTALLER_BYTES) return notFound();
  }

  const contentType = (response.headers.get("Content-Type") || "").toLowerCase();
  if (contentType.includes("text/html")) return notFound();

  try {
    const reader = response.clone().body?.getReader();
    if (reader) {
      const { value } = await reader.read();
      reader.cancel().catch(() => undefined);
      const head = new TextDecoder()
        .decode((value || new Uint8Array()).slice(0, 64))
        .trim()
        .toLowerCase();
      if (head.startsWith("<")) return notFound();
    }
  } catch {
    // If the body cannot be inspected, let the static response through.
  }

  return response;
}
