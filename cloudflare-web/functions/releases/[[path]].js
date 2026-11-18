/**
 * Missing release artifacts must never SPA-fallback to index.html with HTTP 200.
 * If Pages returns HTML for a file-shaped /releases/* request, convert it to a real 404.
 */
export async function onRequest(context) {
  const url = new URL(context.request.url);
  const response = await context.next();
  const contentType = response.headers.get("Content-Type") || "";
  const fileRequest = /\.[a-z0-9]{2,8}$/i.test(url.pathname);
  if (response.status === 200 && fileRequest && contentType.toLowerCase().includes("text/html")) {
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
  return response;
}
