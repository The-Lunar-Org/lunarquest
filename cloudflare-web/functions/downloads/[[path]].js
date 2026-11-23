/**
 * Legacy installer URLs lived under /downloads/. They must behave exactly like /releases/:
 * a missing binary returns 404, never the 3 KB index.html SPA shell with HTTP 200.
 *
 * Content-Type can be overridden by _headers, so the body is also inspected. A real installer
 * is multi-megabyte and never begins with `<`; the SPA fallback is a small HTML document.
 */
import { withInstallerHeaders } from "../lib/release-media.js";

const BINARY = /\.(dmg|exe|msi|deb|rpm|appimage|zip|tar\.gz)$/i;
const MIN_INSTALLER_BYTES = 100_000;

function notFound() {
  return new Response("Installer not found. Use /releases/ for the current artifacts.\n", {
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
  const response = await context.next();
  if (response.status !== 200 || !BINARY.test(url.pathname)) return response;

  const length = Number(response.headers.get("Content-Length") || 0);
  if (length > 0 && length < MIN_INSTALLER_BYTES) return notFound();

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
