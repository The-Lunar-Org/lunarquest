const RETIRED_NOTICE = `<!doctype html>
<html lang="en">
<head>
<meta charset="utf-8" />
<meta name="viewport" content="width=device-width, initial-scale=1" />
<meta name="robots" content="noindex,nofollow,noarchive" />
<title>Feature retired — LunarQuest</title>
<style>
  :root { color-scheme: dark; }
  html, body { margin: 0; min-height: 100%; background: #050507; }
  body {
    display: grid;
    place-items: center;
    padding: 32px;
    color: #FAFAFA;
    font: 13px/1.6 ui-monospace, SFMono-Regular, Menlo, Consolas, monospace;
    letter-spacing: 0.01em;
  }
  main {
    width: min(440px, 100%);
    border: 1px solid rgba(255, 255, 255, 0.10);
    border-radius: 10px;
    background: #0C0D10;
    padding: 24px;
  }
  h1 { margin: 0 0 8px; font-size: 14px; font-weight: 600; letter-spacing: -0.01em; }
  p { margin: 0; color: #A1A1AA; font-size: 11px; line-height: 1.7; }
  .mark { display: flex; align-items: center; gap: 8px; margin-bottom: 16px; }
  .dot { width: 7px; height: 7px; border-radius: 999px; background: #FAFAFA; }
  .meta { margin-top: 18px; padding-top: 12px; border-top: 1px solid rgba(255,255,255,0.10); color: #71717A; font-size: 10px; }
</style>
</head>
<body>
<main>
  <div class="mark"><span class="dot"></span><span>LUNARQUEST</span></div>
  <h1>This feature has been disabled.</h1>
  <p>The leaderboard, machine handles, and external account recovery are retired. Live quests, video quests, LARP Studio, runners, diagnostics, and support remain available in the desktop app.</p>
  <div class="meta">HTTP 410 · Gone</div>
</main>
</body>
</html>`;

const RETIRED_PATHS = [
  "/leaderboard",
  "/recover",
];

function isRetiredPage(pathname) {
  return RETIRED_PATHS.some(
    (path) => pathname === path || pathname.startsWith(`${path}/`)
  );
}

function retiredResponse() {
  return new Response(RETIRED_NOTICE, {
    status: 410,
    headers: {
      "Content-Type": "text/html; charset=utf-8",
      "Cache-Control": "no-store, max-age=0",
      Pragma: "no-cache",
      "X-Content-Type-Options": "nosniff",
      "X-Robots-Tag": "noindex, nofollow",
      "X-Frame-Options": "DENY",
      "Referrer-Policy": "no-referrer",
    },
  });
}

export async function onRequest(context) {
  const { request, next } = context;
  const url = new URL(request.url);

  if (isRetiredPage(url.pathname)) {
    if (typeof caches !== "undefined" && caches.default) {
      try {
        await caches.default.delete(new Request(url.toString(), { method: "GET" }));
      } catch {
        // Cache purge is best-effort; the response is already uncacheable.
      }
    }
    return retiredResponse();
  }

  return next();
}
