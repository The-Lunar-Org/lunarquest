export async function onRequest(context) {
  const { request, next } = context;
  const url = new URL(request.url);

  if (
    url.hostname === "lunarquest.pages.dev" &&
    (url.pathname === "/leaderboard" || url.pathname.startsWith("/leaderboard/"))
  ) {
    const suffix = url.pathname.replace(/^\/leaderboard\/?/, "");
    return Response.redirect(`https://lunarquest-leaderboard.pages.dev/${suffix}${url.search}`, 301);
  }

  return next();
}
