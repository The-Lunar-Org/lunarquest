const ALLOWED_ORIGINS = [
  "https://lunar.pages.dev",
  "https://lunarquest-leaderboard.pages.dev",
  "http://localhost:1420",
  "http://localhost:8787",
  "http://localhost:8788",
  "tauri://localhost",
  "https://tauri.localhost",
];

const ACTIVE_QUESTS = [
  {
    id: "1314682894106497096",
    name: "Delta Force",
    category: "Tactical Shooter / Team Jade",
    questTitle: "NEW SEASON AURORA QUEST",
    questDurationMinutes: 15,
    isPopular: true,
    isLiveQuest: true,
    questReward: "700 Orbs",
    iconUrl: "https://cdn.discordapp.com/app-icons/1314682894106497096/4bdf24b519467ca45422f7337d093ea1.png",
    icon_hash: "4bdf24b519467ca45422f7337d093ea1",
    executables: [
      { name: "deltaforceclient.exe", os: "win32", is_launcher: false },
      { name: "DeltaForce.app", os: "darwin", is_launcher: false },
      { name: "deltaforceclient", os: "linux", is_launcher: false },
    ],
  },
  {
    id: "1124351901702570034",
    name: "Asphalt Legends Unite",
    category: "Racing / Gameloft",
    questTitle: "ASPHALT LEGENDS QUEST",
    questDurationMinutes: 15,
    isPopular: true,
    isLiveQuest: true,
    questReward: "700 Orbs",
    iconUrl: "https://cdn.discordapp.com/app-icons/1124351901702570034/5ef6801f10b038424d2541b89463df2f.png",
    icon_hash: "5ef6801f10b038424d2541b89463df2f",
    executables: [
      { name: "asphalt9_steam_x64_rtl.exe", os: "win32", is_launcher: false },
      { name: "asphalt9_steam_x64_rtl", os: "linux", is_launcher: false },
    ],
  },
  {
    id: "363445589247131668",
    name: "Roblox",
    category: "Metaverse / Roblox Corp",
    questTitle: "ILLEGAL SOCCER QUEST",
    questDurationMinutes: 15,
    isPopular: true,
    isLiveQuest: true,
    questReward: "700 Orbs",
    iconUrl: "https://cdn.discordapp.com/app-icons/363445589247131668/f2b60e350a2097289b3b0b877495e55f.png",
    icon_hash: "f2b60e350a2097289b3b0b877495e55f",
    executables: [
      { name: "Roblox.app", os: "darwin", is_launcher: false },
      { name: "RobloxPlayerBeta.exe", os: "win32", is_launcher: false },
      { name: "robloxplayerbeta", os: "linux", is_launcher: false },
    ],
  },
  {
    id: "1461154307171811401",
    name: "ARKNIGHTS: ENDFIELD",
    category: "3D RPG / Gryphline",
    questTitle: "NEW OPERATOR: ARGENT FLOW QUEST",
    questDurationMinutes: 15,
    isPopular: true,
    isLiveQuest: true,
    questReward: "700 Orbs",
    iconUrl: "https://cdn.discordapp.com/app-icons/1461154307171811401/a1c43f46f274856e6fb9edc8afda149d.png",
    icon_hash: "a1c43f46f274856e6fb9edc8afda149d",
    executables: [{ name: "endfield.exe", os: "win32", is_launcher: false }],
  },
  {
    id: "1565580212664795249",
    name: "MapleStory Classic World",
    category: "Action / Fantasy / Nexon",
    questTitle: "MAPLESTORY CLASSIC WORLD QUEST",
    questDurationMinutes: 15,
    isPopular: true,
    isLiveQuest: true,
    questReward: "700 Orbs",
    iconUrl: "https://cdn.discordapp.com/app-icons/1565580212664795249/fe17ff11b4cb337c3d03185ac8cdd997.png",
    icon_hash: "fe17ff11b4cb337c3d03185ac8cdd997",
    executables: [
      { name: "MapleStory Classic World.app", os: "darwin", is_launcher: false },
      { name: "mscw/MapleStory.exe", os: "win32", is_launcher: false },
    ],
  },
  {
    id: "1437509662303059998",
    name: "Where Winds Meet",
    category: "Open World Wuxia / NetEase",
    questTitle: "ANNIVERSARY | CLAIM OVER $150 IN REWARDS QUEST",
    questDurationMinutes: 15,
    isPopular: true,
    isLiveQuest: true,
    questReward: "700 Orbs",
    iconUrl: "https://cdn.discordapp.com/app-icons/1437509662303059998/54b48542501564ce5e9837f7fa3171a5.png",
    icon_hash: "54b48542501564ce5e9837f7fa3171a5",
    executables: [
      { name: "Where Winds Meet.exe", os: "win32", is_launcher: false },
      { name: "Where Winds Meet.app", os: "darwin", is_launcher: false },
      { name: "wherewindsmeet", os: "linux", is_launcher: false },
    ],
  },
];

function getAllowedOrigin(origin) {
  if (!origin) return null;
  return ALLOWED_ORIGINS.includes(origin) ? origin : null;
}

function corsHeaders(origin) {
  const allowed = getAllowedOrigin(origin);
  if (!allowed) return {};
  return {
    "Access-Control-Allow-Origin": allowed,
    "Access-Control-Allow-Methods": "GET, POST, OPTIONS",
    "Access-Control-Allow-Headers": "Content-Type",
    "Access-Control-Max-Age": "86400",
    Vary: "Origin",
  };
}

function jsonResponse(payload, status, origin, extraHeaders = {}) {
  return new Response(JSON.stringify(payload), {
    status,
    headers: {
      "Content-Type": "application/json; charset=utf-8",
      "Cache-Control": "no-store",
      "X-Content-Type-Options": "nosniff",
      ...corsHeaders(origin),
      ...extraHeaders,
    },
  });
}

function cleanText(value, maxLength) {
  return String(value || "")
    .replace(/[\u0000-\u001f\u007f]/g, "")
    .trim()
    .slice(0, maxLength);
}

function cleanHandle(value) {
  return cleanText(value, 24).replace(/[^\w# .-]/g, "");
}

function toInteger(value, min, max, fallback) {
  const parsed = Number(value);
  if (!Number.isFinite(parsed)) return fallback;
  return Math.min(max, Math.max(min, Math.round(parsed)));
}

async function sha256Hex(value) {
  const digest = await crypto.subtle.digest("SHA-256", new TextEncoder().encode(value));
  return [...new Uint8Array(digest)].map((byte) => byte.toString(16).padStart(2, "0")).join("");
}

async function getLeaderboardStatus(db) {
  const row = await db.prepare("SELECT value FROM system_state WHERE key = ?").bind("leaderboard_status").first();
  return row?.value === "live" ? "live" : "in_build";
}

async function checkRateLimit(db, ipHash, scope, limit, windowSeconds) {
  const bucket = Math.floor(Date.now() / 1000 / windowSeconds);
  const key = `${ipHash}:${scope}:${bucket}`;
  const row = await db
    .prepare(
      "INSERT INTO rate_limits (rate_key, window_start, count) VALUES (?, ?, 1) ON CONFLICT(rate_key) DO UPDATE SET count = count + 1 RETURNING count"
    )
    .bind(key, bucket)
    .first();
  return Number(row?.count || 0) <= limit;
}

function getClientIp(request) {
  return (
    request.headers.get("cf-connecting-ip") ||
    request.headers.get("x-forwarded-for")?.split(",")[0]?.trim() ||
    "unknown"
  );
}

async function forwardReport(env, payload) {
  const webhook = env.DISCORD_REPORTS_WEBHOOK;
  if (!webhook) return false;

  const title = cleanText(payload.title, 90) || "Untitled report";
  const description = cleanText(payload.description, 1500) || "No description provided.";
  const ticket = cleanText(payload.ticket_id, 40) || "TICKET";
  const contact = cleanText(payload.contact, 80) || "Anonymous";
  const type = cleanText(payload.type, 24).toUpperCase() || "REPORT";
  const platform = `${cleanText(payload.os, 24)}/${cleanText(payload.arch, 24)}`;

  const response = await fetch(webhook, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({
      allowed_mentions: { parse: [] },
      embeds: [
        {
          title: `[${type}] ${title}`,
          description,
          color: 0xffffff,
          fields: [
            { name: "Ticket", value: ticket, inline: true },
            { name: "Contact", value: contact, inline: true },
            { name: "Platform", value: platform, inline: true },
          ],
          footer: { text: "Lunar Core / Cloudflare Edge" },
          timestamp: new Date().toISOString(),
        },
      ],
    }),
  });

  return response.ok;
}

export async function onRequest(context) {
  const { request, env } = context;
  const url = new URL(request.url);
  const path = url.pathname.replace(/^\/api\/?/, "").replace(/\/$/, "");
  const origin = request.headers.get("Origin");
  const disallowedOrigin = origin && !getAllowedOrigin(origin);

  if (request.method === "OPTIONS") {
    return new Response(null, { status: disallowedOrigin ? 403 : 204, headers: corsHeaders(origin) });
  }

  if (disallowedOrigin) {
    return jsonResponse({ success: false, error: "Origin not allowed." }, 403, origin);
  }

  const db = env.DB;
  const needsDatabase = ["stats", "leaderboard", "telemetry/quest-complete", "user/delete"].includes(path);
  if (needsDatabase && !db) {
    return jsonResponse({ success: false, error: "Leaderboard database is not configured." }, 503, origin);
  }

  try {
    if (path === "stats" && request.method === "GET") {
      const leaderboardStatus = await getLeaderboardStatus(db);
      const totals = await db
        .prepare(
          `SELECT
            COUNT(*) AS totalUsers,
            COALESCE(SUM(total_quests), 0) AS totalQuests,
            COALESCE(SUM(total_minutes), 0) AS totalMinutes,
            COALESCE(SUM(total_orbs), 0) AS totalOrbs,
            COALESCE(SUM(CASE WHEN LOWER(platform) LIKE '%extension%' THEN 1 ELSE 0 END), 0) AS extensionUsers
          FROM community_users`
        )
        .first();

      const active = await db
        .prepare("SELECT COUNT(*) AS activeNow FROM community_users WHERE last_active_at >= ?")
        .bind(new Date(Date.now() - 5 * 60 * 1000).toISOString())
        .first();

      const totalUsers = Number(totals?.totalUsers) || 0;
      const extensionUsers = Math.min(totalUsers, Number(totals?.extensionUsers) || 0);
      const totalMinutes = Number(totals?.totalMinutes) || 0;

      return jsonResponse(
        {
          success: true,
          leaderboardStatus,
          stats: {
            totalUsers,
            desktopRunners: totalUsers - extensionUsers,
            extensionUsers,
            totalQuests: Number(totals?.totalQuests) || 0,
            totalHours: Math.round(totalMinutes / 60),
            totalMinutes,
            totalOrbs: Number(totals?.totalOrbs) || 0,
            activeNow: Number(active?.activeNow) || 0,
          },
        },
        200,
        origin
      );
    }

    if (path === "leaderboard" && request.method === "GET") {
      const leaderboardStatus = await getLeaderboardStatus(db);
      const limit = toInteger(url.searchParams.get("limit"), 1, 100, 50);
      const result = await db
        .prepare(
          `SELECT id, display_name, platform, total_quests, total_minutes, total_orbs, favorite_game, last_active_at
           FROM community_users
           ORDER BY total_quests DESC, total_orbs DESC, last_active_at DESC
           LIMIT ?`
        )
        .bind(limit)
        .all();

      return jsonResponse(
        {
          success: true,
          leaderboardStatus,
          count: result.results?.length || 0,
          users: result.results || [],
        },
        200,
        origin
      );
    }

    if (path === "telemetry/quest-complete" && request.method === "POST") {
      const contentType = request.headers.get("content-type") || "";
      const contentLength = Number(request.headers.get("content-length") || 0);
      if (!contentType.includes("application/json") || contentLength > 8192) {
        return jsonResponse({ success: false, error: "Invalid request body." }, 413, origin);
      }

      const ipHash = await sha256Hex(`${getClientIp(request)}:${env.HASH_PEPPER || "lunar-edge"}`);
      if (!(await checkRateLimit(db, ipHash, "telemetry", 8, 600))) {
        return jsonResponse({ success: false, error: "Rate limit exceeded." }, 429, origin);
      }

      const payload = await request.json();
      if (payload?.hasOptedIn !== true) {
        return jsonResponse({ success: false, error: "Explicit consent is required." }, 400, origin);
      }

      const deviceId = cleanText(payload?.deviceId, 128);
      const handle = cleanHandle(payload?.username);
      const gameName = cleanText(payload?.gameName, 64);
      const gameId = cleanText(payload?.gameId, 24);
      const questTitle = cleanText(payload?.questTitle, 80) || "DISCORD QUEST";
      const platform = cleanText(payload?.platform, 32) || "Desktop";
      const clientVersion = cleanText(payload?.clientVersion, 24) || "unknown";
      const durationMinutes = toInteger(payload?.durationMinutes, 1, 180, 15);
      const orbsEarned = toInteger(payload?.orbsEarned, 0, 10000, 700);

      if (deviceId.length < 16 || handle.length < 2 || !gameName) {
        return jsonResponse({ success: false, error: "Required public fields are missing." }, 400, origin);
      }

      const deviceHash = await sha256Hex(`${deviceId}:${env.HASH_PEPPER || "lunar-edge"}`);
      const day = new Date().toISOString().slice(0, 10);
      const dedupKey = await sha256Hex(`${deviceHash}:${gameId}:${day}`);
      const userId = `usr_${deviceHash.slice(0, 24)}`;
      const now = new Date().toISOString();

      try {
        await db.batch([
          db
            .prepare(
              `INSERT INTO quest_events
                (id, user_id, game_id, game_name, quest_title, duration_minutes, orbs_earned, completed_at, dedup_key)
               VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)`
            )
            .bind(
              `evt_${crypto.randomUUID()}`,
              userId,
              gameId || "0",
              gameName,
              questTitle,
              durationMinutes,
              orbsEarned,
              now,
              dedupKey
            ),
          db
            .prepare(
              `INSERT INTO community_users
                (id, device_hash, display_name, platform, client_version, total_quests, total_minutes, total_orbs, favorite_game, opt_in_at, last_active_at)
               VALUES (?, ?, ?, ?, ?, 1, ?, ?, ?, ?, ?)
               ON CONFLICT(device_hash) DO UPDATE SET
                 display_name = excluded.display_name,
                 platform = excluded.platform,
                 client_version = excluded.client_version,
                 total_quests = community_users.total_quests + 1,
                 total_minutes = community_users.total_minutes + excluded.total_minutes,
                 total_orbs = community_users.total_orbs + excluded.total_orbs,
                 favorite_game = excluded.favorite_game,
                 last_active_at = excluded.last_active_at`
            )
            .bind(
              userId,
              deviceHash,
              handle,
              platform,
              clientVersion,
              durationMinutes,
              orbsEarned,
              gameName,
              now,
              now
            ),
        ]);
      } catch {
        return jsonResponse({ success: false, error: "Duplicate completion already recorded." }, 409, origin);
      }

      return jsonResponse({ success: true, message: "Quest recorded." }, 201, origin);
    }

    if (path === "user/delete" && request.method === "POST") {
      const contentType = request.headers.get("content-type") || "";
      if (!contentType.includes("application/json")) {
        return jsonResponse({ success: false, error: "Invalid request body." }, 415, origin);
      }

      const payload = await request.json();
      const deviceId = cleanText(payload?.deviceId, 128);
      if (deviceId.length < 16) {
        return jsonResponse({ success: false, error: "Device identifier required." }, 400, origin);
      }

      const deviceHash = await sha256Hex(`${deviceId}:${env.HASH_PEPPER || "lunar-edge"}`);
      const user = await db
        .prepare("SELECT id FROM community_users WHERE device_hash = ?")
        .bind(deviceHash)
        .first();

      if (!user?.id) {
        return jsonResponse({ success: false, error: "Record not found." }, 404, origin);
      }

      await db.batch([
        db.prepare("DELETE FROM quest_events WHERE user_id = ?").bind(user.id),
        db.prepare("DELETE FROM community_users WHERE id = ?").bind(user.id),
      ]);

      return jsonResponse({ success: true, message: "All records erased." }, 200, origin);
    }

    if (path === "active-quests" && request.method === "GET") {
      return jsonResponse(ACTIVE_QUESTS, 200, origin, { "Cache-Control": "public, max-age=300" });
    }

    if (path === "legal" && request.method === "GET") {
      return jsonResponse(
        {
          success: true,
          service: "LunarQuest community leaderboard",
          lawfulBasis: "Explicit opt-in consent",
          defaultState: "Offline unless the user opts in",
          dataStored: ["public handle", "platform category", "quest name", "duration", "orbs", "timestamps"],
          dataRejected: ["Discord tokens", "passwords", "email addresses", "raw IP addresses", "Discord snowflake IDs"],
          erasure: "POST /api/user/delete with the original device identifier",
        },
        200,
        origin
      );
    }

    if (path === "reports" && request.method === "POST") {
      const contentType = request.headers.get("content-type") || "";
      const contentLength = Number(request.headers.get("content-length") || 0);
      if (!contentType.includes("application/json") || contentLength > 8192) {
        return jsonResponse({ success: false, error: "Invalid request body." }, 413, origin);
      }

      const ipHash = await sha256Hex(`${getClientIp(request)}:${env.HASH_PEPPER || "lunar-edge"}`);
      if (!(await checkRateLimit(db, ipHash, "reports", 5, 3600))) {
        return jsonResponse({ success: false, error: "Rate limit exceeded." }, 429, origin);
      }

      const payload = await request.json();
      const delivered = await forwardReport(env, payload);
      if (!delivered) {
        return jsonResponse({ success: false, error: "Report delivery is not configured." }, 503, origin);
      }

      return jsonResponse({ success: true, message: "Report queued." }, 202, origin);
    }

    return jsonResponse({ success: false, error: "Endpoint not found." }, 404, origin);
  } catch {
    return jsonResponse({ success: false, error: "Edge request failed." }, 500, origin);
  }
}
