/**
 * Leaderboard v2 edge API.
 *
 * Reads are served from the canonical lb_* tables. Writes are transactional: the canonical lb_*
 * row and the legacy community_users/quest_events mirror are updated together so the existing
 * admin console and moderation records remain authoritative during the transition.
 */
import {
  addAbuseFlag,
  commitTelemetry,
  evaluateIngestion,
  findActiveBan,
  getSystemFlags,
  matchContentFilter,
  recordRiskAttempt,
} from "./admin_suite.js";

const LEADERBOARD_ALIASES = new Set(["all", "7d", "30d"]);
const PLATFORM_FILTERS = new Set(["all", "desktop", "extension"]);
const SORT_MODES = new Set(["orbs", "quests", "minutes"]);
const MAX_JSON_DEPTH = 16;
const FORBIDDEN_KEYS = new Set(["__proto__", "constructor", "prototype"]);

function json(payload, status, origin, extraHeaders = {}) {
  const headers = new Headers({
    "Content-Type": "application/json; charset=utf-8",
    "Cache-Control": "no-store, max-age=0",
    "X-Content-Type-Options": "nosniff",
    "X-Robots-Tag": "noindex, nofollow",
    ...extraHeaders,
  });
  if (origin) {
    headers.set("Access-Control-Allow-Origin", origin);
    headers.set("Vary", "Origin");
  }
  return new Response(JSON.stringify(payload), { status, headers });
}

function nowIso() {
  return new Date().toISOString();
}

function cleanText(value, maxLength) {
  return String(value || "")
    .replace(/[\u0000-\u001f\u007f\u202a-\u202e\u2066-\u2069]/gi, "")
    .trim()
    .slice(0, maxLength);
}

function cleanHandle(value) {
  return cleanText(value, 24)
    .toLowerCase()
    .replace(/[^a-z0-9_-]/g, "");
}

function toInteger(value, min, max, fallback) {
  if (value === null || value === undefined || value === "") return fallback;
  const parsed = Number(value);
  if (!Number.isFinite(parsed)) return fallback;
  return Math.min(max, Math.max(min, Math.round(parsed)));
}

async function sha256Hex(value) {
  const digest = await crypto.subtle.digest("SHA-256", new TextEncoder().encode(value));
  return [...new Uint8Array(digest)].map((byte) => byte.toString(16).padStart(2, "0")).join("");
}

function jsonTooDeep(value) {
  const stack = [[value, 0]];
  while (stack.length) {
    const [node, depth] = stack.pop();
    if (depth > MAX_JSON_DEPTH) return true;
    if (node && typeof node === "object") {
      for (const key of Object.keys(node)) stack.push([node[key], depth + 1]);
    }
  }
  return false;
}

function jsonHasForbiddenKey(value) {
  const stack = [value];
  while (stack.length) {
    const node = stack.pop();
    if (!node || typeof node !== "object") continue;
    for (const key of Object.keys(node)) {
      if (FORBIDDEN_KEYS.has(key)) return true;
      stack.push(node[key]);
    }
  }
  return false;
}

async function readJson(request, maxLength = 8192) {
  const type = request.headers.get("content-type") || "";
  const length = Number(request.headers.get("content-length") || 0);
  if (!type.includes("application/json") || length > maxLength) return null;
  let text;
  try {
    text = await request.text();
  } catch {
    return null;
  }
  if (text.length > maxLength) return null;
  try {
    const parsed = JSON.parse(text);
    if (jsonTooDeep(parsed) || jsonHasForbiddenKey(parsed)) return null;
    return parsed;
  } catch {
    return null;
  }
}

function getClientIp(request) {
  return (request.headers.get("cf-connecting-ip") || "").trim();
}

async function hashClientIp(request, env) {
  const day = new Date().toISOString().slice(0, 10);
  return sha256Hex(`${getClientIp(request)}:${day}:${env.HASH_PEPPER}`);
}

async function hashClientNetwork(request, env) {
  return sha256Hex(`net:${getClientIp(request)}:${env.HASH_PEPPER}`);
}

async function checkRateLimit(db, rateKey, scope, amount, limit, windowSeconds) {
  const now = Math.floor(Date.now() / 1000);
  const bucket = now - (now % windowSeconds);
  const key = `${scope}:${rateKey}:${bucket}`;
  await db
    .prepare(
      `INSERT INTO lb_rate_limits (rate_key, window_start, count)
       VALUES (?, ?, ?)
       ON CONFLICT(rate_key) DO UPDATE SET count = lb_rate_limits.count + excluded.count`
    )
    .bind(key, bucket, amount)
    .run();
  const row = await db.prepare("SELECT count FROM lb_rate_limits WHERE rate_key = ?").bind(key).first();
  return Number(row?.count || 0) <= limit;
}

function platformKind(value) {
  return String(value || "").toLowerCase().includes("extension") ? "extension" : "desktop";
}

function platformLabel(value) {
  return platformKind(value) === "extension" ? "Extension" : "Desktop";
}

function normalizeWindow(value) {
  const clean = String(value || "all").toLowerCase();
  return LEADERBOARD_ALIASES.has(clean) ? clean : "all";
}

function windowCutoff(windowValue) {
  if (windowValue === "7d") return new Date(Date.now() - 7 * 86400_000).toISOString();
  if (windowValue === "30d") return new Date(Date.now() - 30 * 86400_000).toISOString();
  return "";
}

function encodeCursor(offset) {
  return btoa(`lq:${Math.max(0, offset)}`).replace(/=+$/, "");
}

function decodeCursor(value) {
  if (!value) return 0;
  try {
    const decoded = atob(String(value).replace(/-/g, "+").replace(/_/g, "/"));
    const match = decoded.match(/^lq:(\d+)$/);
    return match ? Number(match[1]) : 0;
  } catch {
    return 0;
  }
}

function orderBy(sort) {
  if (sort === "quests") return "total_quests DESC, total_orbs DESC, last_active_at DESC";
  if (sort === "minutes") return "total_minutes DESC, total_quests DESC, last_active_at DESC";
  return "total_orbs DESC, total_quests DESC, last_active_at DESC";
}

function campaignKey(gameId, gameName) {
  const numeric = String(gameId || "").replace(/[^0-9]/g, "");
  if (numeric) return numeric;
  return String(gameName || "quest")
    .toLowerCase()
    .replace(/[^a-z0-9]/g, "")
    .slice(0, 48);
}

async function activeBan(db, deviceHash, networkHash) {
  return findActiveBan(db, { deviceHash, networkHash });
}

async function getStatus(db) {
  const flags = await getSystemFlags(db);
  return flags.leaderboardStatus;
}

async function getStats(db) {
  const totals = await db
    .prepare(
      `SELECT COUNT(*) AS totalUsers,
              COALESCE(SUM(s.total_quests), 0) AS totalQuests,
              COALESCE(SUM(s.total_minutes), 0) AS totalMinutes,
              COALESCE(SUM(s.total_orbs), 0) AS totalOrbs,
              COALESCE(SUM(CASE WHEN LOWER(p.platform) LIKE '%extension%' THEN 1 ELSE 0 END), 0) AS extensionUsers
       FROM lb_profiles p
       LEFT JOIN lb_profile_stats s ON s.profile_id = p.public_id
       WHERE p.status = 'active'
         AND NOT EXISTS (
           SELECT 1 FROM leaderboard_moderation m WHERE m.user_id = p.public_id AND m.status = 'banned'
         )`
    )
    .first();
  const active = await db
    .prepare(
      `SELECT COUNT(*) AS activeNow FROM lb_profiles p
       WHERE p.status = 'active' AND p.last_active_at >= ?
         AND NOT EXISTS (
           SELECT 1 FROM leaderboard_moderation m WHERE m.user_id = p.public_id AND m.status = 'banned'
         )`
    )
    .bind(new Date(Date.now() - 5 * 60 * 1000).toISOString())
    .first();
  const methods = await db
    .prepare(
      `SELECT
         COALESCE(SUM(CASE WHEN method = 'desktop' THEN 1 ELSE 0 END), 0) AS desktopQuests,
         COALESCE(SUM(CASE WHEN method = 'video' THEN 1 ELSE 0 END), 0) AS videoQuests
       FROM lb_events`
    )
    .first();
  const totalUsers = Number(totals?.totalUsers) || 0;
  const extensionUsers = Math.min(totalUsers, Number(totals?.extensionUsers) || 0);
  const totalMinutes = Number(totals?.totalMinutes) || 0;
  return {
    totalUsers,
    desktopRunners: totalUsers - extensionUsers,
    extensionUsers,
    totalQuests: Number(totals?.totalQuests) || 0,
    totalMinutes,
    totalHours: Math.round(totalMinutes / 60),
    totalOrbs: Number(totals?.totalOrbs) || 0,
    activeNow: Number(active?.activeNow) || 0,
    desktopQuests: Number(methods?.desktopQuests) || 0,
    videoQuests: Number(methods?.videoQuests) || 0,
  };
}

async function readLeaderboard(db, url) {
  const windowValue = normalizeWindow(url.searchParams.get("window"));
  const platform = String(url.searchParams.get("platform") || "all").toLowerCase();
  const sort = String(url.searchParams.get("sort") || "orbs").toLowerCase();
  const query = cleanText(url.searchParams.get("q"), 64).toLowerCase();
  const limit = toInteger(url.searchParams.get("limit"), 1, 100, 50);
  const offset = decodeCursor(url.searchParams.get("cursor"));
  const cutoff = windowCutoff(windowValue);
  const platformFilter = PLATFORM_FILTERS.has(platform) ? platform : "all";
  const safeSort = SORT_MODES.has(sort) ? sort : "orbs";

  const platformSql =
    platformFilter === "extension"
      ? "AND LOWER(p.platform) LIKE '%extension%'"
      : platformFilter === "desktop"
        ? "AND LOWER(p.platform) NOT LIKE '%extension%'"
        : "";
  const searchSql = query ? "AND (LOWER(p.handle) LIKE ? OR LOWER(COALESCE(s.favorite_game,'')) LIKE ?)" : "";
  const searchBinds = query ? [`%${query}%`, `%${query}%`] : [];

  let rows;
  if (!cutoff) {
    rows = await db
      .prepare(
        `SELECT p.public_id AS id, p.handle AS username, p.handle AS display_name, p.platform,
                COALESCE(s.total_quests,0) AS total_quests,
                COALESCE(s.total_minutes,0) AS total_minutes,
                COALESCE(s.total_orbs,0) AS total_orbs,
                COALESCE(s.favorite_game,'General Quests') AS favorite_game,
                p.last_active_at,
                COALESCE(s.active_days,0) AS active_days
         FROM lb_profiles p
         LEFT JOIN lb_profile_stats s ON s.profile_id = p.public_id
         WHERE p.status = 'active'
           AND NOT EXISTS (
             SELECT 1 FROM leaderboard_moderation m WHERE m.user_id = p.public_id AND m.status = 'banned'
           )
           ${platformSql}
           ${searchSql}
         ORDER BY ${orderBy(safeSort)}
         LIMIT ? OFFSET ?`
      )
      .bind(...searchBinds, limit + 1, offset)
      .all();
  } else {
    rows = await db
      .prepare(
        `SELECT p.public_id AS id, p.handle AS username, p.handle AS display_name, p.platform,
                COUNT(e.id) AS total_quests,
                COALESCE(SUM(e.duration_minutes),0) AS total_minutes,
                COALESCE(SUM(e.orbs),0) AS total_orbs,
                COALESCE(s.favorite_game,'General Quests') AS favorite_game,
                MAX(e.completed_at) AS last_active_at,
                COUNT(DISTINCT SUBSTR(e.completed_at,1,10)) AS active_days
         FROM lb_profiles p
         JOIN lb_events e ON e.profile_id = p.public_id
         LEFT JOIN lb_profile_stats s ON s.profile_id = p.public_id
         WHERE e.completed_at >= ? AND p.status = 'active'
           AND NOT EXISTS (
             SELECT 1 FROM leaderboard_moderation m WHERE m.user_id = p.public_id AND m.status = 'banned'
           )
           ${platformSql}
           ${searchSql}
         GROUP BY p.public_id
         ORDER BY ${orderBy(safeSort)}
         LIMIT ? OFFSET ?`
      )
      .bind(cutoff, ...searchBinds, limit + 1, offset)
      .all();
  }

  const results = rows.results || [];
  const hasMore = results.length > limit;
  const users = results.slice(0, limit).map((row) => ({
    id: row.id,
    username: row.username,
    display_name: row.display_name,
    platform: platformLabel(row.platform),
    total_quests: Number(row.total_quests) || 0,
    total_minutes: Number(row.total_minutes) || 0,
    total_orbs: Number(row.total_orbs) || 0,
    favorite_game: row.favorite_game || "General Quests",
    last_active_at: row.last_active_at || "",
    active_days: Number(row.active_days) || 0,
  }));
  return {
    success: true,
    leaderboardStatus: await getStatus(db),
    window: windowValue,
    platform: platformFilter,
    sort: safeSort,
    count: users.length,
    users,
    nextCursor: hasMore ? encodeCursor(offset + limit) : null,
  };
}

async function consent(db, request, env, origin) {
  const ipHash = await hashClientIp(request, env);
  if (!(await checkRateLimit(db, ipHash, "v2_consent", 1, 30, 300))) {
    return json({ success: false, error: "Rate limit exceeded." }, 429, origin);
  }
  const payload = await readJson(request, 4096);
  if (!payload) return json({ success: false, error: "Invalid request body." }, 400, origin);
  if (payload.hasOptedIn !== true) {
    return json({ success: false, error: "Explicit consent is required." }, 400, origin);
  }

  const deviceId = cleanText(payload.deviceId, 128);
  const erasureToken = cleanText(payload.erasureToken, 128);
  const requested = cleanHandle(payload.username || payload.displayName || "");
  const platform = platformLabel(payload.platform || "Desktop");
  const clientVersion = cleanText(payload.clientVersion, 24) || "unknown";
  if (deviceId.length < 16 || erasureToken.length < 16) {
    return json({ success: false, error: "Required fields are missing or invalid." }, 400, origin);
  }

  const flags = await getSystemFlags(db);
  if (flags.pauseIngestion) return json({ success: false, error: "Leaderboard ingestion is paused." }, 503, origin);

  const deviceHash = await sha256Hex(`${deviceId}:${env.HASH_PEPPER}`);
  const erasureHash = await sha256Hex(`${erasureToken}:${env.HASH_PEPPER}`);
  const networkHash = await hashClientNetwork(request, env);
  const publicId = `usr_${deviceHash.slice(0, 24)}`;
  const now = nowIso();

  const telemetry = await db
    .prepare("SELECT hwid_challenge_pending, hwid_hash FROM member_telemetry WHERE user_id = ?")
    .bind(publicId)
    .first();
  if (telemetry?.hwid_challenge_pending === 1) {
    return json(
      {
        success: false,
        hwidChallenge: true,
        nonce: crypto.randomUUID(),
        error: "Security verification challenge required.",
      },
      403,
      origin
    );
  }
  if (telemetry?.hwid_hash) {
    const hwidBan = await db
      .prepare("SELECT id FROM bans WHERE hwid_hash = ? AND active = 1")
      .bind(telemetry.hwid_hash)
      .first();
    if (hwidBan) {
      return json({ success: false, error: "Hardware ban active. Machine access suspended." }, 403, origin);
    }
  }

  const ban = await activeBan(db, deviceHash, networkHash);
  if (ban) {
    if (ban.mode === "SHADOW") {
      return json({ success: true, message: "Heartbeat recorded.", userId: publicId }, 200, origin);
    }
    return json({ success: false, error: "Device is banned." }, 403, origin);
  }

  const existing = await db
    .prepare("SELECT public_id, handle FROM lb_profiles WHERE device_hash = ?")
    .bind(deviceHash)
    .first();
  let finalHandle = existing?.handle || `lunar-${deviceHash.slice(0, 4)}`;
  if (requested && requested.length >= 3 && !(await matchContentFilter(db, requested))) {
    const collision = await db
      .prepare("SELECT public_id FROM lb_profiles WHERE handle = ? COLLATE NOCASE")
      .bind(requested)
      .first();
    if (!collision || collision.public_id === (existing?.public_id || publicId)) finalHandle = requested;
  }

  await db.batch([
    db
      .prepare(
        `INSERT INTO lb_profiles
          (public_id, device_hash, erasure_hash, handle, platform, client_version, opt_in_at, last_active_at, status, created_at)
         VALUES (?, ?, ?, ?, ?, ?, ?, ?, 'active', ?)
         ON CONFLICT(device_hash) DO UPDATE SET
           erasure_hash = CASE WHEN lb_profiles.erasure_hash = '' THEN excluded.erasure_hash ELSE lb_profiles.erasure_hash END,
           handle = excluded.handle,
           platform = excluded.platform,
           client_version = excluded.client_version,
           last_active_at = excluded.last_active_at`
      )
      .bind(publicId, deviceHash, erasureHash, finalHandle, platform, clientVersion, now, now, now),
    db
      .prepare(
        `INSERT OR IGNORE INTO lb_profile_stats
          (profile_id, total_quests, total_minutes, total_orbs, active_days, last_completed_at, favorite_game, updated_at)
         VALUES (?, 0, 0, 0, 0, '', 'General Quests', ?)`
      )
      .bind(publicId, now),
    db
      .prepare(
        `INSERT INTO community_users
          (id, device_hash, erasure_hash, username, display_name, platform, client_version, total_quests, total_minutes, total_orbs, favorite_game, opt_in_at, last_active_at)
         VALUES (?, ?, ?, ?, ?, ?, ?, 0, 0, 0, 'General Quests', ?, ?)
         ON CONFLICT(device_hash) DO UPDATE SET
           erasure_hash = CASE WHEN community_users.erasure_hash = '' THEN excluded.erasure_hash ELSE community_users.erasure_hash END,
           username = excluded.username,
           display_name = excluded.display_name,
           platform = excluded.platform,
           client_version = excluded.client_version,
           last_active_at = excluded.last_active_at`
      )
      .bind(publicId, deviceHash, erasureHash, finalHandle, finalHandle, platform, clientVersion, now, now),
    db
      .prepare(
        `INSERT INTO member_telemetry
          (user_id, device_hash, network_hash, risk_score, flagged, last_event_at, last_event_ts, orbs_1h, orbs_window_start, updated_at)
         VALUES (?, ?, ?, 0, 0, ?, 0, 0, 0, ?)
         ON CONFLICT(user_id) DO UPDATE SET
           device_hash = excluded.device_hash,
           network_hash = excluded.network_hash,
           last_event_at = excluded.last_event_at,
           updated_at = excluded.updated_at`
      )
      .bind(publicId, deviceHash, networkHash, now, now),
  ]);

  return json({ success: true, message: "Heartbeat recorded.", userId: publicId, username: finalHandle }, 200, origin);
}

async function ingestEvent(db, request, env, origin) {
  const ipHash = await hashClientIp(request, env);
  if (!(await checkRateLimit(db, ipHash, "v2_events", 1, 8, 600))) {
    return json({ success: false, error: "Rate limit exceeded." }, 429, origin);
  }
  const payload = await readJson(request, 8192);
  if (!payload) return json({ success: false, error: "Invalid request body." }, 400, origin);
  if (payload.hasOptedIn !== true) {
    return json({ success: false, error: "Explicit consent is required." }, 400, origin);
  }

  const deviceId = cleanText(payload.deviceId, 128);
  const erasureToken = cleanText(payload.erasureToken, 128);
  const handle = cleanHandle(payload.username);
  const gameName = cleanText(payload.gameName, 64);
  const gameId = cleanText(payload.gameId, 24).replace(/[^0-9]/g, "");
  const questTitle = cleanText(payload.questTitle, 80) || "Discord Quest";
  const platform = platformLabel(payload.platform || "Desktop");
  const clientVersion = cleanText(payload.clientVersion, 24) || "unknown";
  const durationMinutes = toInteger(payload.durationMinutes, 1, 180, 15);
  const claimOrbs = Number(payload.orbsEarned) || 700;
  const orbs = toInteger(payload.orbsEarned, 0, 2000, 700);
  const method = String(payload.method || payload.taskType || "desktop").toLowerCase() === "video" ? "video" : "desktop";

  if (deviceId.length < 16 || erasureToken.length < 16 || handle.length < 2 || !gameName) {
    return json({ success: false, error: "Required public fields are missing." }, 400, origin);
  }

  const deviceHash = await sha256Hex(`${deviceId}:${env.HASH_PEPPER}`);
  const erasureHash = await sha256Hex(`${erasureToken}:${env.HASH_PEPPER}`);
  const networkHash = await hashClientNetwork(request, env);
  const publicId = `usr_${deviceHash.slice(0, 24)}`;
  const now = nowIso();
  const day = now.slice(0, 10);
  const campaign = campaignKey(gameId, gameName);
  const dedupKey = await sha256Hex(`${deviceHash}:${campaign}:${day}`);
  const eventId = `evt_${crypto.randomUUID()}`;

  const gate = await evaluateIngestion(db, {
    userId: publicId,
    deviceHash,
    networkHash,
    handle,
    orbsEarned: claimOrbs,
    durationMinutes,
    dedupKey,
  });
  if (gate.action === "pause") return json({ success: false, error: "Leaderboard ingestion is paused." }, 503, origin);
  if (gate.action === "shadow") {
    await recordRiskAttempt(db, { userId: publicId, deviceHash, networkHash, risk: 100 });
    return json({ success: true, message: "Quest recorded." }, 200, origin);
  }
  if (gate.action === "reject") {
    await recordRiskAttempt(db, { userId: publicId, deviceHash, networkHash, risk: gate.risk });
    return json({ success: false, error: "Submission blocked by integrity policy." }, 403, origin);
  }

  const moderated = await db
    .prepare("SELECT status FROM leaderboard_moderation WHERE user_id = ?")
    .bind(publicId)
    .first();
  if (moderated?.status === "banned") {
    return json({ success: false, error: "This runner is not eligible for submission." }, 403, origin);
  }

  const deviceBudget =
    (await checkRateLimit(db, deviceHash, "v2_dev_events_1h", 1, 10, 3600)) &&
    (await checkRateLimit(db, deviceHash, "v2_dev_events_24h", 1, 48, 86400)) &&
    (await checkRateLimit(db, deviceHash, "v2_dev_minutes_1h", durationMinutes, 120, 3600)) &&
    (await checkRateLimit(db, deviceHash, "v2_dev_minutes_24h", durationMinutes, 1440, 86400)) &&
    (await checkRateLimit(db, deviceHash, "v2_dev_orbs_24h", orbs, 50000, 86400));
  if (!deviceBudget) {
    await addAbuseFlag(db, {
      userId: publicId,
      deviceHash,
      networkHash,
      kind: "economy-cap",
      detail: `device ceiling reached (orbs=${orbs} minutes=${durationMinutes})`,
      risk: 90,
    });
    return json({ success: false, error: "Submission exceeds daily integrity limits." }, 429, origin);
  }

  const networkBudget =
    (await checkRateLimit(db, networkHash, "v2_net_events_1h", 1, 24, 3600)) &&
    (await checkRateLimit(db, networkHash, "v2_net_events_24h", 1, 240, 86400)) &&
    (await checkRateLimit(db, networkHash, "v2_net_orbs_24h", orbs, 120000, 86400)) &&
    (await checkRateLimit(db, networkHash, "v2_net_minutes_24h", durationMinutes, 3600, 86400));
  if (!networkBudget) {
    await addAbuseFlag(db, {
      userId: publicId,
      deviceHash,
      networkHash,
      kind: "network-cap",
      detail: `network ceiling reached (orbs=${orbs} minutes=${durationMinutes})`,
      risk: 90,
    });
    return json({ success: false, error: "Submission exceeds network integrity limits." }, 429, origin);
  }

  try {
    await db.batch([
      db
        .prepare(
          `INSERT INTO lb_profiles
            (public_id, device_hash, erasure_hash, handle, platform, client_version, opt_in_at, last_active_at, status, created_at)
           VALUES (?, ?, ?, ?, ?, ?, ?, ?, 'active', ?)
           ON CONFLICT(device_hash) DO UPDATE SET
             erasure_hash = CASE WHEN lb_profiles.erasure_hash = '' THEN excluded.erasure_hash ELSE lb_profiles.erasure_hash END,
             handle = CASE WHEN excluded.handle <> '' THEN excluded.handle ELSE lb_profiles.handle END,
             platform = excluded.platform,
             client_version = excluded.client_version,
             last_active_at = excluded.last_active_at`
        )
        .bind(publicId, deviceHash, erasureHash, handle || `lunar-${deviceHash.slice(0, 4)}`, platform, clientVersion, now, now, now),
      db
        .prepare(
          `INSERT INTO lb_events
            (id, profile_id, campaign_id, game_id, game_name, quest_title, method, duration_minutes, orbs, completed_at, dedup_key)
           VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`
        )
        .bind(eventId, publicId, campaign, gameId || "0", gameName, questTitle, method, durationMinutes, orbs, now, dedupKey),
      db
        .prepare(
          `INSERT INTO community_users
            (id, device_hash, erasure_hash, display_name, platform, client_version, total_quests, total_minutes, total_orbs, favorite_game, opt_in_at, last_active_at)
           VALUES (?, ?, ?, ?, ?, ?, 1, ?, ?, ?, ?, ?)
           ON CONFLICT(device_hash) DO UPDATE SET
             erasure_hash = CASE WHEN community_users.erasure_hash = '' THEN excluded.erasure_hash ELSE community_users.erasure_hash END,
             display_name = excluded.display_name,
             platform = excluded.platform,
             client_version = excluded.client_version,
             total_quests = community_users.total_quests + 1,
             total_minutes = community_users.total_minutes + excluded.total_minutes,
             total_orbs = community_users.total_orbs + excluded.total_orbs,
             favorite_game = excluded.favorite_game,
             last_active_at = excluded.last_active_at`
        )
        .bind(publicId, deviceHash, erasureHash, handle, platform, clientVersion, durationMinutes, orbs, gameName, now, now),
      db
        .prepare(
          `INSERT INTO quest_events
            (id, user_id, game_id, game_name, quest_title, duration_minutes, orbs_earned, completed_at, dedup_key)
           VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)`
        )
        .bind(eventId, publicId, gameId || "0", gameName, questTitle, durationMinutes, orbs, now, dedupKey),
    ]);
  } catch {
    return json({ success: false, error: "Duplicate completion already recorded." }, 409, origin);
  }

  await db
    .prepare(
      `INSERT INTO lb_profile_stats
        (profile_id, total_quests, total_minutes, total_orbs, active_days, last_completed_at, favorite_game, updated_at)
       SELECT ?, COUNT(*), COALESCE(SUM(duration_minutes),0), COALESCE(SUM(orbs),0),
              COUNT(DISTINCT SUBSTR(completed_at,1,10)), MAX(completed_at), ?, ?
       FROM lb_events WHERE profile_id = ?
       ON CONFLICT(profile_id) DO UPDATE SET
         total_quests = excluded.total_quests,
         total_minutes = excluded.total_minutes,
         total_orbs = excluded.total_orbs,
         active_days = excluded.active_days,
         last_completed_at = excluded.last_completed_at,
         favorite_game = excluded.favorite_game,
         updated_at = excluded.updated_at`
    )
    .bind(publicId, gameName, now, publicId)
    .run();

  await db
    .prepare(
      `INSERT INTO lb_daily_stats (day, platform, quest_count, minutes, orbs)
       VALUES (?, ?, 1, ?, ?)
       ON CONFLICT(day, platform) DO UPDATE SET
         quest_count = lb_daily_stats.quest_count + 1,
         minutes = lb_daily_stats.minutes + excluded.minutes,
         orbs = lb_daily_stats.orbs + excluded.orbs`
    )
    .bind(day, platform, durationMinutes, orbs)
    .run();

  await commitTelemetry(db, {
    userId: publicId,
    deviceHash,
    networkHash,
    risk: gate.risk,
    telemetry: gate.telemetry,
  });

  return json({ success: true, message: "Quest recorded." }, 201, origin);
}

async function identity(db, request, env, origin, url) {
  const method = request.method;
  if (method === "GET") {
    const ipHash = await hashClientIp(request, env);
    if (!(await checkRateLimit(db, ipHash, "v2_handle_check", 1, 30, 60))) {
      return json({ available: false, reason: "Too many checks. Please wait a moment." }, 429, origin);
    }
    const candidate = cleanHandle(url.searchParams.get("name") || "");
    const currentId = cleanText(url.searchParams.get("userId"), 64);
    if (!candidate || candidate.length < 3 || candidate.length > 24) {
      return json({ available: false, reason: "Username must be between 3 and 24 characters." }, 200, origin);
    }
    if (await matchContentFilter(db, candidate)) {
      return json({ available: false, reason: "That handle is reserved or filtered." }, 200, origin);
    }
    const row = await db
      .prepare("SELECT public_id FROM lb_profiles WHERE handle = ? COLLATE NOCASE")
      .bind(candidate)
      .first();
    return json({ available: !row || row.public_id === currentId, reason: row ? "Username is already taken." : "" }, 200, origin);
  }

  const payload = await readJson(request, 4096);
  if (!payload) return json({ success: false, error: "Invalid request body." }, 400, origin);
  const deviceId = cleanText(payload.deviceId, 128);
  const erasureToken = cleanText(payload.erasureToken, 128);
  const candidate = cleanHandle(payload.username);
  if (deviceId.length < 16 || erasureToken.length < 16 || candidate.length < 3) {
    return json({ success: false, error: "Required fields are missing or invalid." }, 400, origin);
  }
  if (await matchContentFilter(db, candidate)) {
    return json({ success: false, error: "That handle is reserved or filtered." }, 400, origin);
  }
  const deviceHash = await sha256Hex(`${deviceId}:${env.HASH_PEPPER}`);
  const erasureHash = await sha256Hex(`${erasureToken}:${env.HASH_PEPPER}`);
  const profile = await db
    .prepare("SELECT public_id FROM lb_profiles WHERE device_hash = ? AND erasure_hash = ?")
    .bind(deviceHash, erasureHash)
    .first();
  if (!profile) return json({ success: false, error: "Identity could not be verified." }, 403, origin);
  const collision = await db
    .prepare("SELECT public_id FROM lb_profiles WHERE handle = ? COLLATE NOCASE")
    .bind(candidate)
    .first();
  if (collision && collision.public_id !== profile.public_id) {
    return json({ success: false, error: "Username is already taken by another runner." }, 409, origin);
  }
  await db.batch([
    db.prepare("UPDATE lb_profiles SET handle = ? WHERE public_id = ?").bind(candidate, profile.public_id),
    db.prepare("UPDATE community_users SET username = ?, display_name = ? WHERE id = ?").bind(candidate, candidate, profile.public_id),
  ]);
  return json({ success: true, username: candidate }, 200, origin);
}

async function recoverIdentity(db, request, env, origin) {
  const ipHash = await hashClientIp(request, env);
  if (!(await checkRateLimit(db, ipHash, "v2_recover", 1, 5, 3600))) {
    return json({ success: false, error: "Too many recovery attempts. Try again later." }, 429, origin);
  }
  const payload = await readJson(request, 4096);
  if (!payload) return json({ success: false, error: "Invalid request body." }, 400, origin);
  const deviceId = cleanText(payload.deviceId, 128);
  const erasureToken = cleanText(payload.erasureToken, 128);
  const recoveryToken = cleanText(payload.recoveryToken, 128);
  const candidate = cleanHandle(payload.handle);
  if (deviceId.length < 16 || erasureToken.length < 16 || recoveryToken.length < 16 || candidate.length < 3) {
    return json({ success: false, error: "Handle and recovery key are required." }, 400, origin);
  }

  const newDeviceHash = await sha256Hex(`${deviceId}:${env.HASH_PEPPER}`);
  const newErasureHash = await sha256Hex(`${erasureToken}:${env.HASH_PEPPER}`);
  const recoveryHash = await sha256Hex(`${recoveryToken}:${env.HASH_PEPPER}`);
  const now = nowIso();

  const existing = await db
    .prepare(
      `SELECT public_id FROM lb_profiles
       WHERE handle = ? COLLATE NOCASE AND erasure_hash = ?`
    )
    .bind(candidate, recoveryHash)
    .first();
  if (!existing) {
    return json({ success: false, error: "No profile matched that handle and recovery key." }, 404, origin);
  }

  const replacement = await db
    .prepare("SELECT public_id FROM lb_profiles WHERE device_hash = ?")
    .bind(newDeviceHash)
    .first();
  if (replacement && replacement.public_id !== existing.public_id) {
    const count = await db
      .prepare("SELECT COUNT(*) AS count FROM lb_events WHERE profile_id = ?")
      .bind(replacement.public_id)
      .first();
    if (Number(count?.count || 0) > 0) {
      return json(
        { success: false, error: "This device already has quest history. Recover from a fresh install instead." },
        409,
        origin
      );
    }
    await db.batch([
      db.prepare("DELETE FROM lb_profile_stats WHERE profile_id = ?").bind(replacement.public_id),
      db.prepare("DELETE FROM lb_profiles WHERE public_id = ?").bind(replacement.public_id),
      db.prepare("DELETE FROM member_telemetry WHERE user_id = ?").bind(replacement.public_id),
      db.prepare("DELETE FROM community_users WHERE id = ?").bind(replacement.public_id),
    ]);
  }

  const ban = await activeBan(db, newDeviceHash, "");
  if (ban && ban.mode !== "SHADOW") {
    return json({ success: false, error: "Device is banned." }, 403, origin);
  }

  await db.batch([
    db
      .prepare(
        `UPDATE lb_profiles
         SET device_hash = ?, erasure_hash = ?, last_active_at = ?, status = 'active'
         WHERE public_id = ?`
      )
      .bind(newDeviceHash, newErasureHash, now, existing.public_id),
    db
      .prepare(
        `UPDATE community_users
         SET device_hash = ?, erasure_hash = ?, last_active_at = ?
         WHERE id = ?`
      )
      .bind(newDeviceHash, newErasureHash, now, existing.public_id),
    db
      .prepare(
        `INSERT INTO lb_audit_log (id, actor, action, target, detail, created_at)
         VALUES (?, 'user', 'identity.recover', ?, 'device rebound by recovery key', ?)`
      )
      .bind(`aud_${crypto.randomUUID()}`, existing.public_id, now),
  ]);

  return json({ success: true, userId: existing.public_id, username: candidate }, 200, origin);
}

async function erase(db, request, env, origin) {
  const payload = await readJson(request, 4096);
  if (!payload) return json({ success: false, error: "Invalid request body." }, 400, origin);
  const deviceId = cleanText(payload.deviceId, 128);
  const erasureToken = cleanText(payload.erasureToken, 128);
  if (deviceId.length < 16 || erasureToken.length < 16) {
    return json({ success: false, error: "Erase identifiers are required." }, 400, origin);
  }
  const deviceHash = await sha256Hex(`${deviceId}:${env.HASH_PEPPER}`);
  const erasureHash = await sha256Hex(`${erasureToken}:${env.HASH_PEPPER}`);
  const profile = await db
    .prepare("SELECT public_id FROM lb_profiles WHERE device_hash = ? AND erasure_hash = ?")
    .bind(deviceHash, erasureHash)
    .first();
  if (!profile) {
    const legacy = await db
      .prepare("SELECT id AS public_id FROM community_users WHERE device_hash = ? AND erasure_hash = ?")
      .bind(deviceHash, erasureHash)
      .first();
    if (!legacy) return json({ success: false, error: "No public record found matching that identifier." }, 404, origin);
    await eraseLegacy(db, legacy.public_id);
    return json({ success: true, deleted: true, message: "Public record erased." }, 200, origin);
  }
  await db.batch([
    db.prepare("DELETE FROM lb_events WHERE profile_id = ?").bind(profile.public_id),
    db.prepare("DELETE FROM lb_profile_stats WHERE profile_id = ?").bind(profile.public_id),
    db.prepare("DELETE FROM lb_profiles WHERE public_id = ?").bind(profile.public_id),
    db.prepare("DELETE FROM quest_events WHERE user_id = ?").bind(profile.public_id),
    db.prepare("DELETE FROM member_telemetry WHERE user_id = ?").bind(profile.public_id),
    db.prepare("DELETE FROM leaderboard_moderation WHERE user_id = ?").bind(profile.public_id),
    db.prepare("DELETE FROM community_users WHERE id = ?").bind(profile.public_id),
  ]);
  await db
    .prepare("INSERT INTO lb_audit_log (id, actor, action, target, detail, created_at) VALUES (?, 'user', 'erase', ?, '', ?)")
    .bind(`aud_${crypto.randomUUID()}`, profile.public_id, nowIso())
    .run();
  return json({ success: true, deleted: true, message: "Public record erased." }, 200, origin);
}

async function eraseLegacy(db, publicId) {
  await db.batch([
    db.prepare("DELETE FROM quest_events WHERE user_id = ?").bind(publicId),
    db.prepare("DELETE FROM member_telemetry WHERE user_id = ?").bind(publicId),
    db.prepare("DELETE FROM leaderboard_moderation WHERE user_id = ?").bind(publicId),
    db.prepare("DELETE FROM community_users WHERE id = ?").bind(publicId),
  ]);
}

async function events(db, url, origin) {
  const limit = toInteger(url.searchParams.get("limit"), 1, 50, 20);
  const rows = await db
    .prepare(
      `SELECT e.id, p.handle AS runner, p.platform, e.game_name, e.quest_title, e.method,
              e.duration_minutes, e.orbs, e.completed_at
       FROM lb_events e
       JOIN lb_profiles p ON p.public_id = e.profile_id
       WHERE p.status = 'active'
         AND NOT EXISTS (
           SELECT 1 FROM leaderboard_moderation m WHERE m.user_id = p.public_id AND m.status = 'banned'
         )
       ORDER BY e.completed_at DESC
       LIMIT ?`
    )
    .bind(limit)
    .all();
  return json(
    {
      success: true,
      count: (rows.results || []).length,
      events: (rows.results || []).map((row) => ({
        id: row.id,
        runner: row.runner,
        platform: platformLabel(row.platform),
        game_name: row.game_name,
        quest_title: row.quest_title,
        method: row.method,
        duration_minutes: Number(row.duration_minutes) || 0,
        orbs: Number(row.orbs) || 0,
        completed_at: row.completed_at,
      })),
    },
    200,
    origin
  );
}

async function profile(db, url, origin) {
  const publicId = cleanText(url.searchParams.get("id"), 64);
  if (!publicId) return json({ success: false, error: "Profile id required." }, 400, origin);
  const row = await db
    .prepare(
      `SELECT p.public_id AS id, p.handle AS username, p.handle AS display_name, p.platform,
              COALESCE(s.total_quests,0) AS total_quests,
              COALESCE(s.total_minutes,0) AS total_minutes,
              COALESCE(s.total_orbs,0) AS total_orbs,
              COALESCE(s.active_days,0) AS active_days,
              COALESCE(s.favorite_game,'General Quests') AS favorite_game,
              p.last_active_at, p.client_version
       FROM lb_profiles p
       LEFT JOIN lb_profile_stats s ON s.profile_id = p.public_id
       WHERE p.public_id = ? AND p.status = 'active'`
    )
    .bind(publicId)
    .first();
  if (!row) return json({ success: false, error: "Profile not found." }, 404, origin);
  const recent = await db
    .prepare(
      `SELECT id, game_name, quest_title, method, duration_minutes, orbs, completed_at
       FROM lb_events WHERE profile_id = ? ORDER BY completed_at DESC LIMIT 20`
    )
    .bind(publicId)
    .all();
  return json(
    {
      success: true,
      profile: {
        id: row.id,
        username: row.username,
        display_name: row.display_name,
        platform: platformLabel(row.platform),
        total_quests: Number(row.total_quests) || 0,
        total_minutes: Number(row.total_minutes) || 0,
        total_orbs: Number(row.total_orbs) || 0,
        active_days: Number(row.active_days) || 0,
        favorite_game: row.favorite_game,
        last_active_at: row.last_active_at,
        client_version: row.client_version,
      },
      events: (recent.results || []).map((event) => ({
        ...event,
        duration_minutes: Number(event.duration_minutes) || 0,
        orbs: Number(event.orbs) || 0,
      })),
    },
    200,
    origin
  );
}

export async function handleLeaderboardV2(ctx) {
  const { path, request, url, db, env, origin } = ctx;
  if (path === "v2/stats" && request.method === "GET") {
    return json(
      { success: true, leaderboardStatus: await getStatus(db), stats: await getStats(db) },
      200,
      origin
    );
  }
  if (path === "v2/leaderboard" && request.method === "GET") return json(await readLeaderboard(db, url), 200, origin);
  if (path === "v2/events" && request.method === "GET") return events(db, url, origin);
  if (path === "v2/profile" && request.method === "GET") return profile(db, url, origin);
  if (path === "v2/consent" && request.method === "POST") return consent(db, request, env, origin);
  if (path === "v2/quest-events" && request.method === "POST") return ingestEvent(db, request, env, origin);
  if (path === "v2/identity" && (request.method === "GET" || request.method === "POST")) {
    return identity(db, request, env, origin, url);
  }
  if (path === "v2/identity/recover" && request.method === "POST") {
    return recoverIdentity(db, request, env, origin);
  }
  if (path === "v2/erase" && request.method === "POST") return erase(db, request, env, origin);
  return null;
}
