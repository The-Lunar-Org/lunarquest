/**
 * Missing release artifacts must never SPA-fallback to index.html with HTTP 200.
 * A real installer is multi-megabyte and never begins with `<`; the SPA fallback is a small
 * HTML document. The manifest is a legitimate small text file and is allowed through.
 */
const INSTALLER = /\.(dmg|exe|msi|deb|rpm|appimage|zip)$/i;
const MIN_INSTALLER_BYTES = 100_000;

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
  const response = await context.next();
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
