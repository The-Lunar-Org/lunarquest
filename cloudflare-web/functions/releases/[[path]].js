/**
 * Missing release artifacts must never SPA-fallback to index.html with HTTP 200.
 * A real installer is multi-megabyte and never begins with `<`; the SPA fallback is a small
 * HTML document. The manifest is a legitimate small text file and is allowed through.
 */
import { withInstallerHeaders } from "../lib/release-media.js";

const INSTALLER = /\.(dmg|exe|msi|deb|rpm|appimage|zip)$/i;
const MIN_INSTALLER_BYTES = 100_000;

/**
 * Best-effort per-isolate rate limit for the updater manifest. Every desktop client checks the
 * feed, so this is deliberately generous (30 checks/minute/IP) while still stopping a scripted
 * loop from turning the manifest into a bandwidth amplifier. The authoritative global limit is a
 * Cloudflare Rate Limiting rule on /releases/<channel>/latest.json; this keeps a single isolate
 * honest when that rule is not yet provisioned.
 */
const MANIFEST_WINDOW_MS = 60_000;
const MANIFEST_MAX_PER_WINDOW = 30;
const MANIFEST_MAX_KEYS = 10_000;
const manifestHits = new Map();

function manifestRateLimited(request) {
  const ip = request.headers.get("cf-connecting-ip") || "";
  if (!ip) return false;
  const now = Date.now();
  if (manifestHits.size > MANIFEST_MAX_KEYS) manifestHits.clear();
  const entry = manifestHits.get(ip);
  if (!entry || entry.resetAt <= now) {
    manifestHits.set(ip, { count: 1, resetAt: now + MANIFEST_WINDOW_MS });
    return false;
  }
  entry.count += 1;
  return entry.count > MANIFEST_MAX_PER_WINDOW;
}

function manifestHeaders() {
  return {
    "Content-Type": "application/json; charset=utf-8",
    "Cache-Control": "no-store, max-age=0, must-revalidate",
    "X-Content-Type-Options": "nosniff",
    "Referrer-Policy": "no-referrer",
  };
}

function semverGt(a, b) {
  const parse = (value) => {
    const match = String(value ?? "").trim().replace(/^v/i, "").match(/^(\d+)\.(\d+)\.(\d+)$/);
    return match ? [Number(match[1]), Number(match[2]), Number(match[3])] : null;
  };
  const left = parse(a);
  const right = parse(b);
  if (!left || !right) return false;
  if (left[0] !== right[0]) return left[0] > right[0];
  if (left[1] !== right[1]) return left[1] > right[1];
  return left[2] > right[2];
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
    }
  } catch {
    /* fallback to empty platforms */
  }

  // Fail closed. A synthesized entry can never carry a minisign signature, and advertising an
  // unsigned target would either be rejected by the updater or, worse, normalise accepting
  // unsigned manifests. With no platforms the client reports "no update" and stays on its
  // verified build.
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

  if (isManifest && manifestRateLimited(context.request)) {
    return new Response("Too many update checks.\n", {
      status: 429,
      headers: {
        "Content-Type": "text/plain; charset=utf-8",
        "Cache-Control": "no-store, max-age=0, must-revalidate",
        "Retry-After": "60",
        "X-Content-Type-Options": "nosniff",
        "Referrer-Policy": "no-referrer",
      },
    });
  }

  const response = await context.next();

  if (isManifest) {
    const contentType = (response.headers.get("Content-Type") || "").toLowerCase();
    const isHtml = contentType.includes("text/html");
    if (response.status === 200 && !isHtml) {
      return new Response(response.body, {
        status: 200,
        headers: manifestHeaders(),
      });
    }

    // Synthesize fallback manifest from hosted SHA256SUMS.txt
    const manifest = await synthesizeManifest(url.origin);
    return new Response(JSON.stringify(manifest), {
      status: 200,
      headers: manifestHeaders(),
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

  return withInstallerHeaders(response, url.pathname);
}
