/**
 * Legacy installer URLs lived under /downloads/. They must behave exactly like /releases/:
 * a missing binary returns 404, never the 3 KB index.html SPA shell with HTTP 200.
 */
const BINARY = /\.(dmg|exe|msi|deb|rpm|appimage|zip|tar\.gz)$/i;

export async function onRequest(context) {
  const url = new URL(context.request.url);
  const response = await context.next();
  const contentType = response.headers.get("Content-Type") || "";
  if (response.status === 200 && BINARY.test(url.pathname) && contentType.toLowerCase().includes("text/html")) {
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
  return response;
}
