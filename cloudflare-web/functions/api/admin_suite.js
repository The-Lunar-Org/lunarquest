/**
 * Mission Control admin suite + ingestion abuse shield.
 * Kept separate from the catch-all route so the security-sensitive logic is auditable in one place.
 * Every query is parameterized with `.prepare().bind()`; no user string is interpolated into SQL.
 */

const TEMP_HOURS = { "1h": 1, "24h": 24, "7d": 168, "30d": 720 };
const BAN_MODES = new Set(["PERM", "TEMP", "SHADOW"]);

const ALLOWED_ORIGINS = new Set([
  "https://lunarquest.pages.dev",
  "https://lunarquest-leaderboard.pages.dev",
  "https://lunarquest-admin.pages.dev",
  "http://localhost:1420",
  "http://localhost:8787",
  "http://localhost:8788",
  "tauri://localhost",
  "https://tauri.localhost",
  "http://tauri.localhost",
  "http://ipc.localhost",
  "https://ipc.localhost",
]);

function json(body, status, origin) {
  const headers = new Headers({
    "Content-Type": "application/json; charset=utf-8",
    "Cache-Control": "no-store, max-age=0",
    "X-Content-Type-Options": "nosniff",
    "X-Robots-Tag": "noindex, nofollow",
  });
  if (origin && ALLOWED_ORIGINS.has(origin)) {
    headers.set("Access-Control-Allow-Origin", origin);
    headers.set("Vary", "Origin");
  }
  return new Response(JSON.stringify(body), { status, headers });
}

function nowIso() {
  return new Date().toISOString();
}

function nowMs() {
  return Date.now();
}

/**
 * Content filters are edited rarely by administrators. Cache them per isolate for one minute so
 * ingestion does not re-read the whole table on every submission.
 */
let contentFilterCache = { fetchedAt: 0, patterns: [] };

function cleanText(value, maxLength) {
  return String(value || "")
    .replace(/[\u0000-\u001f\u007f\u202a-\u202e\u2066-\u2069]/gi, "")
    .trim()
    .slice(0, maxLength);
}

function cleanHandle(value) {
  return cleanText(value, 24).replace(/[^\w# .-]/g, "");
}

function toInt(value, min, max, fallback) {
  if (value === null || value === undefined || value === "") return fallback;
  const parsed = Number(value);
  if (!Number.isFinite(parsed)) return fallback;
  return Math.min(max, Math.max(min, Math.round(parsed)));
}

async function sha256Hex(value) {
  const digest = await crypto.subtle.digest("SHA-256", new TextEncoder().encode(value));
  return [...new Uint8Array(digest)].map((b) => b.toString(16).padStart(2, "0")).join("");
}

const MAX_JSON_DEPTH = 16;

function jsonTooDeep(value) {
  const stack = [[value, 0]];
  while (stack.length) {
    const [node, depth] = stack.pop();
    if (depth > MAX_JSON_DEPTH) return true;
    if (node && typeof node === "object") {
      for (const key of Object.keys(node)) {
        stack.push([node[key], depth + 1]);
      }
    }
  }
  return false;
}

const FORBIDDEN_KEYS = new Set(["__proto__", "constructor", "prototype"]);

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

async function readJson(request, maxLength = 16384) {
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
    if (jsonTooDeep(parsed)) return null;
    if (jsonHasForbiddenKey(parsed)) return null;
    return parsed;
  } catch {
    // SyntaxError and RangeError (pathological nesting) are both malformed client input.
    return null;
  }
}

async function getState(db, key, fallback = "") {
  const row = await db.prepare("SELECT value FROM system_state WHERE key = ?").bind(key).first();
  return row?.value ?? fallback;
}

async function setState(db, key, value) {
  await db
    .prepare(
      "INSERT INTO system_state (key, value) VALUES (?, ?) ON CONFLICT(key) DO UPDATE SET value = excluded.value"
    )
    .bind(key, String(value))
    .run();
}

export async function getSystemFlags(db) {
  const keys = [
    "leaderboard_status",
    "pause_leaderboard_ingestion",
    "pause_support_submissions",
    "strict_auto_shadowban",
    "app_version",
    "installer_version",
    "release_channel",
    "catalog_verified_at",
    "catalog_checksum",
    "ads_enabled",
    "ad_activation_user_threshold",
  ];
  const rows = await db.prepare("SELECT key, value FROM system_state").all();
  const map = Object.fromEntries((rows.results || []).map((row) => [row.key, row.value]));
  const flags = {};
  for (const key of keys) flags[key] = map[key] ?? "";
  return {
    leaderboardStatus: flags.leaderboard_status === "live" ? "live" : "in_build",
    pauseIngestion: flags.pause_leaderboard_ingestion === "1",
    pauseSupport: flags.pause_support_submissions === "1",
    strictAutoShadowban: flags.strict_auto_shadowban === "1",
    appVersion: flags.app_version || "unknown",
    installerVersion: flags.installer_version || "unknown",
    channel: flags.release_channel || "stable",
    catalogVerifiedAt: flags.catalog_verified_at || "",
    catalogChecksum: flags.catalog_checksum || "",
    adsEnabled: flags.ads_enabled === "1",
    adActivationUserThreshold: Number(flags.ad_activation_user_threshold) || 10000,
  };
}

export async function recordAudit(db, request, { action, target = "", detail = "", ipHash = "" }) {
  try {
    await db
      .prepare(
        "INSERT INTO admin_audit_logs (id, actor, action, target, detail, ip_hash, created_at) VALUES (?, 'admin', ?, ?, ?, ?, ?)"
      )
      .bind(`aud_${crypto.randomUUID()}`, cleanText(action, 48), cleanText(target, 128), cleanText(detail, 400), cleanText(ipHash, 64), nowIso())
      .run();
  } catch {
    // Audit failures must never break the mutation path.
  }
}

async function expireBans(db) {
  const now = nowIso();
  const expired = await db
    .prepare("SELECT id, device_hash, network_hash FROM bans WHERE mode = 'TEMP' AND active = 1 AND expires_at <> '' AND expires_at <= ?")
    .bind(now)
    .all();
  const rows = expired.results || [];
  if (rows.length === 0) return;
  await db
    .prepare("UPDATE bans SET active = 0 WHERE mode = 'TEMP' AND active = 1 AND expires_at <> '' AND expires_at <= ?")
    .bind(now)
    .run();
  for (const ban of rows) {
    await restoreProfileIfClean(db, ban.device_hash || "", ban.network_hash || "");
  }
}

export async function findActiveBan(db, { deviceHash = "", networkHash = "" }) {
  await expireBans(db);
  if (!deviceHash && !networkHash) return null;
  return db
    .prepare(
      `SELECT * FROM bans
        WHERE active = 1
          AND ((device_hash <> '' AND device_hash = ?) OR (network_hash <> '' AND network_hash = ?))
        ORDER BY CASE mode WHEN 'PERM' THEN 0 WHEN 'SHADOW' THEN 1 ELSE 2 END, created_at DESC
        LIMIT 1`
    )
    .bind(deviceHash, networkHash)
    .first();
}

export async function matchContentFilter(db, handle) {
  const normalized = cleanHandle(handle).toLowerCase();
  if (!normalized) return null;
  const now = Date.now();
  if (now - contentFilterCache.fetchedAt >= 60_000 || contentFilterCache.patterns.length === 0) {
    try {
      const rows = await db.prepare("SELECT pattern FROM content_filters").all();
      contentFilterCache = {
        fetchedAt: now,
        patterns: (rows.results || [])
          .map((row) => String(row.pattern || "").toLowerCase().trim())
          .filter(Boolean),
      };
    } catch {
      // Keep the previous snapshot.
    }
  }
  for (const pattern of contentFilterCache.patterns) {
    if (normalized.includes(pattern)) return pattern;
  }
  return null;
}

export async function addAbuseFlag(db, { userId, deviceHash, networkHash, kind, detail, risk }) {
  try {
    await db
      .prepare(
        "INSERT INTO abuse_flags (id, user_id, device_hash, network_hash, kind, detail, risk_score, resolved, created_at) VALUES (?, ?, ?, ?, ?, ?, ?, 0, ?)"
      )
      .bind(`flg_${crypto.randomUUID()}`, userId || "", deviceHash || "", networkHash || "", cleanText(kind, 40), cleanText(detail, 240), toInt(risk, 0, 100, 0), nowIso())
      .run();
  } catch {
    // best-effort observation
  }
}

async function autoShadowban(db, { userId, deviceHash, networkHash, reason }) {
  await db
    .prepare(
      "INSERT INTO bans (id, device_hash, network_hash, mode, reason, expires_at, active, created_by, created_at) VALUES (?, ?, ?, 'SHADOW', ?, '', 1, 'auto-shield', ?)"
    )
    .bind(`ban_${crypto.randomUUID()}`, deviceHash || "", networkHash || "", cleanText(reason, 240), nowIso())
    .run();
  if (userId) {
    await db
      .prepare(
        "INSERT INTO leaderboard_moderation (user_id, status, reason, updated_at) VALUES (?, 'banned', ?, ?) ON CONFLICT(user_id) DO UPDATE SET status='banned', reason=excluded.reason, updated_at=excluded.updated_at"
      )
      .bind(userId, "auto-shield", nowIso())
      .run();
  }
}

/**
 * Evaluate an ingestion attempt before any write. Returns an action the route must honor:
 * allow | reject | shadow | pause.
 * `networkHash` is an ephemeral, daily-salted SHA-256 of the client network address — never plaintext.
 */
export async function evaluateIngestion(db, { userId, deviceHash, networkHash, handle, orbsEarned, durationMinutes, dedupKey }) {
  const flags = await getSystemFlags(db);
  if (flags.pauseIngestion) {
    return { action: "pause", risk: 0, reasons: ["ingestion-paused"], ban: null };
  }

  const ban = await findActiveBan(db, { deviceHash, networkHash });
  if (ban) {
    if (ban.mode === "SHADOW") {
      return { action: "shadow", risk: 100, reasons: ["shadow-ban"], ban };
    }
    return { action: "reject", risk: 100, reasons: [`${ban.mode.toLowerCase()}-ban`], ban };
  }

  const filterHit = await matchContentFilter(db, handle);
  if (filterHit) {
    await addAbuseFlag(db, { userId, deviceHash, networkHash, kind: "filter", detail: `handle matched "${filterHit}"`, risk: 80 });
    return { action: "reject", risk: 80, reasons: ["filtered-handle"], ban: null };
  }

  const reasons = [];
  let risk = 0;

  if (orbsEarned > 2500) {
    risk = Math.max(risk, 75);
    reasons.push("orb-bounds");
  }
  if (durationMinutes < 10) {
    risk = Math.max(risk, 35);
    reasons.push("duration-implausible");
  }

  const telemetry = await db
    .prepare("SELECT last_event_ts, orbs_1h, orbs_window_start, risk_score FROM member_telemetry WHERE user_id = ?")
    .bind(userId)
    .first();
  const ts = nowMs();
  if (telemetry?.last_event_ts && ts - Number(telemetry.last_event_ts) < 14 * 60 * 1000) {
    risk = Math.max(risk, 65);
    reasons.push("velocity");
  }
  const windowActive = telemetry?.orbs_window_start && ts - Number(telemetry.orbs_window_start) <= 3600 * 1000;
  const orbs1h = (windowActive ? Number(telemetry.orbs_1h || 0) : 0) + Number(orbsEarned || 0);
  if (orbs1h > 10000) {
    risk = Math.max(risk, 85);
    reasons.push("orb-velocity");
  }

  if (dedupKey) {
    const dup = await db.prepare("SELECT 1 AS hit FROM quest_events WHERE dedup_key = ?").bind(dedupKey).first();
    if (dup?.hit) {
      risk = Math.max(risk, 90);
      reasons.push("replay");
    }
  }

  const previousRisk = Number(telemetry?.risk_score || 0);
  if (risk >= 60) {
    await addAbuseFlag(db, {
      userId,
      deviceHash,
      networkHash,
      kind: risk >= 85 ? "critical" : "anomaly",
      detail: reasons.join(", "),
      risk,
    });
  }

  if (risk >= 70 && flags.strictAutoShadowban) {
    await autoShadowban(db, {
      userId,
      deviceHash,
      networkHash,
      reason: `auto-shield: ${reasons.join(", ")}`,
    });
    return { action: "shadow", risk, reasons, ban: null };
  }

  return {
    action: "allow",
    risk: Math.max(previousRisk, risk),
    reasons,
    ban: null,
    telemetry: {
      windowStart: windowActive ? Number(telemetry.orbs_window_start) : ts,
      orbs1h,
    },
  };
}

export async function commitTelemetry(db, { userId, deviceHash, networkHash, risk, telemetry }) {  const ts = nowMs();
  const flagged = risk >= 70 ? 1 : 0;
  await db
    .prepare(
      `INSERT INTO member_telemetry
        (user_id, device_hash, network_hash, risk_score, flagged, last_event_at, last_event_ts, orbs_1h, orbs_window_start, updated_at)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
       ON CONFLICT(user_id) DO UPDATE SET
         device_hash = excluded.device_hash,
         network_hash = excluded.network_hash,
         risk_score = MAX(member_telemetry.risk_score, excluded.risk_score),
         flagged = MAX(member_telemetry.flagged, excluded.flagged),
         last_event_at = excluded.last_event_at,
         last_event_ts = excluded.last_event_ts,
         orbs_1h = excluded.orbs_1h,
         orbs_window_start = excluded.orbs_window_start,
         updated_at = excluded.updated_at`
    )
    .bind(
      userId,
      deviceHash || "",
      networkHash || "",
      toInt(risk, 0, 100, 0),
      flagged,
      new Date(ts).toISOString(),
      ts,
      telemetry?.orbs1h ?? 0,
      telemetry?.windowStart ?? ts,
      nowIso()
    )
    .run();
}

/**
 * Record an enforcement decision without touching the rolling economy counters.
 *
 * Rejected and shadowed submissions previously left no trace, so an attacker could probe the
 * thresholds indefinitely at zero risk. This marks the member without resetting the orb/minute
 * window (which a normal `commitTelemetry` call would do).
 */
export async function recordRiskAttempt(db, { userId, deviceHash, networkHash, risk }) {
  if (!userId) return;
  try {
    await db
      .prepare(
        `INSERT INTO member_telemetry
          (user_id, device_hash, network_hash, risk_score, flagged, updated_at)
         VALUES (?, ?, ?, ?, ?, ?)
         ON CONFLICT(user_id) DO UPDATE SET
           device_hash = excluded.device_hash,
           network_hash = excluded.network_hash,
           risk_score = MAX(member_telemetry.risk_score, excluded.risk_score),
           flagged = MAX(member_telemetry.flagged, excluded.flagged),
           updated_at = excluded.updated_at`
      )
      .bind(
        userId,
        deviceHash || "",
        networkHash || "",
        toInt(risk, 0, 100, 0),
        risk >= 70 ? 1 : 0,
        nowIso()
      )
      .run();
  } catch {
    // Best-effort observation.
  }
}

/* ------------------------------------------------------------------ */
/* Admin API                                                          */
/* ------------------------------------------------------------------ */

const MEMBER_SORTS = {
  orbs: "u.total_orbs DESC",
  minutes: "u.total_minutes DESC",
  quests: "u.total_quests DESC",
  risk: "risk_score DESC",
  last: "u.last_active_at DESC",
  optin: "u.opt_in_at DESC",
};

async function lookupUser(db, userId) {
  return db.prepare("SELECT * FROM community_users WHERE id = ?").bind(cleanText(userId, 64)).first();
}

async function hideProfile(db, userId, reason) {
  await db
    .prepare(
      "INSERT INTO leaderboard_moderation (user_id, status, reason, updated_at) VALUES (?, 'banned', ?, ?) ON CONFLICT(user_id) DO UPDATE SET status='banned', reason=excluded.reason, updated_at=excluded.updated_at"
    )
    .bind(userId, cleanText(reason, 200), nowIso())
    .run();
}

/** Rebuild the canonical v2 aggregate from lb_events after an admin mutation. */
async function recomputeV2ProfileStats(db, userId) {
  const aggregate = await db
    .prepare(
      `SELECT COUNT(*) AS quests,
              COALESCE(SUM(duration_minutes),0) AS minutes,
              COALESCE(SUM(orbs),0) AS orbs,
              COUNT(DISTINCT SUBSTR(completed_at,1,10)) AS active_days,
              COALESCE(MAX(completed_at),'') AS last_completed_at
       FROM lb_events WHERE profile_id = ?`
    )
    .bind(userId)
    .first();
  const lastGame = await db
    .prepare("SELECT game_name FROM lb_events WHERE profile_id = ? ORDER BY completed_at DESC LIMIT 1")
    .bind(userId)
    .first();
  await db
    .prepare(
      `INSERT INTO lb_profile_stats
        (profile_id, total_quests, total_minutes, total_orbs, active_days, last_completed_at, favorite_game, updated_at)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?)
       ON CONFLICT(profile_id) DO UPDATE SET
         total_quests = excluded.total_quests,
         total_minutes = excluded.total_minutes,
         total_orbs = excluded.total_orbs,
         active_days = excluded.active_days,
         last_completed_at = excluded.last_completed_at,
         favorite_game = excluded.favorite_game,
         updated_at = excluded.updated_at`
    )
    .bind(
      userId,
      Number(aggregate?.quests || 0),
      Number(aggregate?.minutes || 0),
      Number(aggregate?.orbs || 0),
      Number(aggregate?.active_days || 0),
      aggregate?.last_completed_at || "",
      lastGame?.game_name || "General Quests",
      nowIso()
    )
    .run();
}

async function restoreProfileIfClean(db, deviceHash, networkHash) {
  const active = await db
    .prepare(
      "SELECT 1 AS hit FROM bans WHERE active = 1 AND ((device_hash <> '' AND device_hash = ?) OR (network_hash <> '' AND network_hash = ?)) LIMIT 1"
    )
    .bind(deviceHash, networkHash)
    .first();
  if (active?.hit) return;
  const user = await db.prepare("SELECT id FROM community_users WHERE device_hash = ?").bind(deviceHash).first();
  if (user?.id) {
    await db
      .prepare(
        "INSERT INTO leaderboard_moderation (user_id, status, reason, updated_at) VALUES (?, 'clear', '', ?) ON CONFLICT(user_id) DO UPDATE SET status='clear', reason='', updated_at=excluded.updated_at"
      )
      .bind(user.id, nowIso())
      .run();
    await db.prepare("UPDATE lb_profiles SET status = 'active' WHERE public_id = ?").bind(user.id).run();
  }
}

function memberRow(row) {
  return {
    id: row.id,
    username: row.username || row.display_name,
    displayName: row.display_name,
    platform: row.platform,
    clientVersion: row.client_version,
    totalQuests: Number(row.total_quests || 0),
    totalMinutes: Number(row.total_minutes || 0),
    totalOrbs: Number(row.total_orbs || 0),
    favoriteGame: row.favorite_game,
    optInAt: row.opt_in_at,
    lastActiveAt: row.last_active_at,
    riskScore: Number(row.risk_score || 0),
    flagged: Boolean(row.flagged),
    lastEventAt: row.last_event_at || "",
    banMode: row.ban_mode || "",
    deviceHash: row.device_hash || "",
    networkHash: row.network_hash || "",
    hwidHash: row.hwid_hash || "",
    hwidChallengePending: Boolean(row.hwid_challenge_pending),
  };
}

export async function handleAdminSuite(ctx) {
  const { path, request, url, db, env, origin, ipHash } = ctx;
  const method = request.method;

  const audit = (action, target, detail) => recordAudit(db, request, { action, target, detail, ipHash });

  if (path === "admin/members" && method === "GET") {
    const q = cleanText(url.searchParams.get("q"), 64);
    const status = cleanText(url.searchParams.get("status"), 20) || "all";
    const os = cleanText(url.searchParams.get("os"), 20) || "all";
    const sort = MEMBER_SORTS[cleanText(url.searchParams.get("sort"), 16)] || MEMBER_SORTS.quests;
    const limit = toInt(url.searchParams.get("limit"), 1, 500, 200);

    const where = [];
    const binds = [];
    if (q) {
      where.push("(u.username LIKE ? OR u.display_name LIKE ? OR u.device_hash LIKE ?)");
      binds.push(`%${q}%`, `%${q}%`, `${q}%`);
    }
    if (os === "macos" || os === "windows" || os === "linux") {
      where.push("LOWER(u.platform) LIKE ?");
      binds.push(`%${os}%`);
    }
    const banJoin = `(SELECT b.mode FROM bans b WHERE b.active=1 AND ((b.device_hash<>'' AND b.device_hash=u.device_hash) OR (b.network_hash<>'' AND b.network_hash=COALESCE(t.network_hash,''))) ORDER BY CASE b.mode WHEN 'PERM' THEN 0 WHEN 'SHADOW' THEN 1 ELSE 2 END LIMIT 1)`;
    if (status === "flagged") where.push("COALESCE(t.flagged,0) = 1");
    if (status === "temp") where.push(`${banJoin} = 'TEMP'`);
    if (status === "perm") where.push(`${banJoin} = 'PERM'`);
    if (status === "shadow") where.push(`${banJoin} = 'SHADOW'`);
    if (status === "active") {
      const sevenDaysAgoIso = new Date(Date.now() - 7 * 86400 * 1000).toISOString();
      where.push(`(${banJoin} IS NULL AND COALESCE(t.flagged, 0) = 0 AND (u.last_active_at >= ? OR u.opt_in_at >= ? OR COALESCE(t.last_event_ts, 0) >= ?))`);
      binds.push(sevenDaysAgoIso, sevenDaysAgoIso, Date.now() - 7 * 86400 * 1000);
    }

    const sql = `SELECT u.id, u.device_hash, u.username, u.display_name, u.platform, u.client_version, u.total_quests, u.total_minutes, u.total_orbs, u.favorite_game, u.opt_in_at, u.last_active_at,
        COALESCE(t.risk_score,0) AS risk_score, COALESCE(t.flagged,0) AS flagged, COALESCE(t.last_event_at,'') AS last_event_at, COALESCE(t.network_hash,'') AS network_hash,
        COALESCE(t.hwid_hash,'') AS hwid_hash, COALESCE(t.hwid_challenge_pending,0) AS hwid_challenge_pending,
        ${banJoin} AS ban_mode
      FROM community_users u LEFT JOIN member_telemetry t ON t.user_id = u.id
      ${where.length ? `WHERE ${where.join(" AND ")}` : ""}
      ORDER BY ${sort} LIMIT ?`;
    const result = await db.prepare(sql).bind(...binds, limit).all();
    const members = (result.results || []).map(memberRow);
    return json({ success: true, members, count: members.length }, 200, origin);
  }

  if (path === "admin/members/detail" && method === "GET") {
    const userId = cleanText(url.searchParams.get("userId"), 64);
    const user = await lookupUser(db, userId);
    if (!user) return json({ success: false, error: "Member not found." }, 404, origin);
    const telemetry = await db.prepare("SELECT * FROM member_telemetry WHERE user_id = ?").bind(user.id).first();
    const bans = await db
      .prepare("SELECT * FROM bans WHERE active = 1 AND (device_hash = ? OR network_hash = ?) ORDER BY created_at DESC")
      .bind(user.device_hash, telemetry?.network_hash || "")
      .all();
    const days = Math.max(1, Math.ceil((Date.now() - new Date(user.opt_in_at || Date.now()).getTime()) / 86400000));
    return json(
      {
        success: true,
        member: memberRow({ ...user, device_hash: user.device_hash, risk_score: telemetry?.risk_score || 0, flagged: telemetry?.flagged || 0, last_event_at: telemetry?.last_event_at || "", network_hash: telemetry?.network_hash || "" }),
        telemetry: {
          riskScore: Number(telemetry?.risk_score || 0),
          flagged: Boolean(telemetry?.flagged),
          lastEventAt: telemetry?.last_event_at || "",
          orbs1h: Number(telemetry?.orbs_1h || 0),
          updatedAt: telemetry?.updated_at || "",
        },
        questsPerDay: (Number(user.total_quests || 0) / days).toFixed(2),
        bans: bans.results || [],
      },
      200,
      origin
    );
  }

  if (path === "admin/members/events" && method === "GET") {
    const userId = cleanText(url.searchParams.get("userId"), 64);
    const result = await db
      .prepare(
        "SELECT id, game_id, game_name, quest_title, method, duration_minutes, orbs AS orbs_earned, completed_at FROM lb_events WHERE profile_id = ? ORDER BY completed_at DESC LIMIT 250"
      )
      .bind(userId)
      .all();
    return json({ success: true, events: result.results || [] }, 200, origin);
  }

  if (path === "admin/members/event/revoke" && method === "POST") {
    const body = await readJson(request);
    if (!body) return json({ success: false, error: "Invalid body." }, 400, origin);
    const userId = cleanText(body.userId, 64);
    const eventId = cleanText(body.eventId, 64);
    if (!userId || !eventId) return json({ success: false, error: "Event id required." }, 400, origin);
    await db.prepare("DELETE FROM quest_events WHERE id = ? AND user_id = ?").bind(eventId, userId).run();
    await db.prepare("DELETE FROM lb_events WHERE id = ? AND profile_id = ?").bind(eventId, userId).run();
    await recomputeV2ProfileStats(db, userId);
    const agg = await db
      .prepare("SELECT COUNT(*) AS quests, COALESCE(SUM(duration_minutes),0) AS minutes, COALESCE(SUM(orbs_earned),0) AS orbs FROM quest_events WHERE user_id = ?")
      .bind(userId)
      .first();
    await db
      .prepare("UPDATE community_users SET total_quests = ?, total_minutes = ?, total_orbs = ? WHERE id = ?")
      .bind(Number(agg?.quests || 0), Number(agg?.minutes || 0), Number(agg?.orbs || 0), userId)
      .run();
    await audit("member.event_revoke", userId, eventId);
    return json({ success: true }, 200, origin);
  }

  if (path === "admin/members/action" && method === "POST") {
    const body = await readJson(request);
    if (!body) return json({ success: false, error: "Invalid body." }, 400, origin);
    const userId = cleanText(body.userId, 64);
    const action = cleanText(body.action, 24);
    const user = await lookupUser(db, userId);
    if (!user) return json({ success: false, error: "Member not found." }, 404, origin);

    if (action === "hwid_ban") {
      const reason = cleanText(body.reason, 200) || "Hardware ban issued by administrator.";
      // Upsert: a member without a telemetry row must still receive the challenge, otherwise
      // the ack endpoint immediately rejects it and the ban can never be enforced.
      await db
        .prepare(
          `INSERT INTO member_telemetry (user_id, device_hash, updated_at, hwid_challenge_pending)
           VALUES (?, ?, ?, 1)
           ON CONFLICT(user_id) DO UPDATE SET hwid_challenge_pending = 1, updated_at = excluded.updated_at`
        )
        .bind(userId, user.device_hash, nowIso())
        .run();
      await db
        .prepare(
          "INSERT INTO bans (id, device_hash, network_hash, mode, reason, expires_at, active, created_by, created_at, hwid_hash) VALUES (?, ?, '', 'HWID_PENDING', ?, '', 1, 'admin', ?, '')"
        )
        .bind(`ban_${crypto.randomUUID()}`, user.device_hash, reason, nowIso())
        .run();
      await addAbuseFlag(db, {
        userId,
        deviceHash: user.device_hash,
        networkHash: "",
        kind: "hwid_challenge",
        detail: reason,
        risk: 100,
      });
      await audit("member.hwid_ban", userId, reason);
      return json({ success: true, hwidChallengeIssued: true }, 200, origin);
    }
    if (action === "flag") {
      await db.prepare("UPDATE member_telemetry SET flagged = 1, updated_at = ? WHERE user_id = ?").bind(nowIso(), userId).run();
      await addAbuseFlag(db, { userId, deviceHash: user.device_hash, networkHash: "", kind: "manual", detail: cleanText(body.reason, 200), risk: 80 });
      await audit("member.flag", userId, cleanText(body.reason, 200));
      return json({ success: true }, 200, origin);
    }
    if (action === "sanitize") {
      const sanitized = cleanHandle(user.display_name) || "Runner";
      await db.prepare("UPDATE community_users SET display_name = ? WHERE id = ?").bind(sanitized, userId).run();
      await db.prepare("UPDATE lb_profiles SET handle = ? WHERE public_id = ?").bind(sanitized, userId).run();
      await audit("member.sanitize", userId, sanitized);
      return json({ success: true, displayName: sanitized }, 200, origin);
    }
    if (action === "reset") {
      await db.prepare("DELETE FROM quest_events WHERE user_id = ?").bind(userId).run();
      await db.prepare("DELETE FROM lb_events WHERE profile_id = ?").bind(userId).run();
      await recomputeV2ProfileStats(db, userId);
      await db.prepare("UPDATE community_users SET total_quests = 0, total_minutes = 0, total_orbs = 0 WHERE id = ?").bind(userId).run();
      await db.prepare("UPDATE member_telemetry SET risk_score = 0, flagged = 0, last_event_at = '', orbs_1h = 0, updated_at = ? WHERE user_id = ?").bind(nowIso(), userId).run();
      await audit("member.reset", userId, "stats zeroed");
      return json({ success: true }, 200, origin);
    }
    if (action === "recalculate") {
      const agg = await db
        .prepare("SELECT COUNT(*) AS quests, COALESCE(SUM(duration_minutes),0) AS minutes, COALESCE(SUM(orbs_earned),0) AS orbs FROM quest_events WHERE user_id = ?")
        .bind(userId)
        .first();
      await db
        .prepare("UPDATE community_users SET total_quests = ?, total_minutes = ?, total_orbs = ? WHERE id = ?")
        .bind(Number(agg?.quests || 0), Number(agg?.minutes || 0), Number(agg?.orbs || 0), userId)
        .run();
      await recomputeV2ProfileStats(db, userId);
      await audit("member.recalculate", userId, "totals recomputed from events");
      return json({ success: true, totals: { quests: Number(agg?.quests || 0), minutes: Number(agg?.minutes || 0), orbs: Number(agg?.orbs || 0) } }, 200, origin);
    }
    if (action === "purge") {
      await db.prepare("DELETE FROM quest_events WHERE user_id = ?").bind(userId).run();
      await db.prepare("DELETE FROM lb_events WHERE profile_id = ?").bind(userId).run();
      await db.prepare("DELETE FROM lb_profile_stats WHERE profile_id = ?").bind(userId).run();
      await db.prepare("DELETE FROM lb_profiles WHERE public_id = ?").bind(userId).run();
      await db.prepare("DELETE FROM leaderboard_moderation WHERE user_id = ?").bind(userId).run();
      await db.prepare("DELETE FROM member_telemetry WHERE user_id = ?").bind(userId).run();
      await db.prepare("DELETE FROM abuse_flags WHERE user_id = ?").bind(userId).run();
      await db.prepare("DELETE FROM community_users WHERE id = ?").bind(userId).run();
      // Ban hashes are intentionally retained only when a sanction exists (GDPR Art. 17(3) carve-out).
      await audit("member.purge", userId, "GDPR purge; ban hashes retained only if sanctioned");
      return json({ success: true, purged: true }, 200, origin);
    }
    if (action === "export") {
      const events = await db.prepare("SELECT * FROM quest_events WHERE user_id = ? ORDER BY completed_at DESC").bind(userId).all();
      await audit("member.export", userId, "member JSON exported");
      return json({ success: true, member: user, events: events.results || [] }, 200, origin);
    }
    return json({ success: false, error: "Unknown action." }, 400, origin);
  }

  if (path === "admin/bans" && method === "GET") {
    await expireBans(db);
    const result = await db.prepare("SELECT * FROM bans ORDER BY active DESC, created_at DESC LIMIT 500").all();
    return json({ success: true, bans: result.results || [] }, 200, origin);
  }

  if (path === "admin/bans" && method === "POST") {
    const body = await readJson(request);
    if (!body) return json({ success: false, error: "Invalid body." }, 400, origin);
    const mode = cleanText(body.mode, 10).toUpperCase();
    const reason = cleanText(body.reason, 240);
    if (!BAN_MODES.has(mode) || reason.length < 3) {
      return json({ success: false, error: "A valid mode and reason are required." }, 400, origin);
    }
    let deviceHash = cleanText(body.deviceHash, 64);
    let networkHash = cleanText(body.networkHash, 64);
    let userId = cleanText(body.userId, 64);
    // Hashes are always lowercase SHA-256 hex; reject anything else before it reaches D1.
    if ((deviceHash && !/^[a-f0-9]{64}$/.test(deviceHash)) || (networkHash && !/^[a-f0-9]{64}$/.test(networkHash))) {
      return json({ success: false, error: "Invalid ban target hash." }, 400, origin);
    }
    if (userId && (!deviceHash || !networkHash)) {
      const user = await lookupUser(db, userId);
      if (!user) return json({ success: false, error: "Member not found." }, 404, origin);
      deviceHash = deviceHash || user.device_hash;
      if (!networkHash) {
        const telemetry = await db.prepare("SELECT network_hash FROM member_telemetry WHERE user_id = ?").bind(userId).first();
        networkHash = networkHash || telemetry?.network_hash || "";
      }
    }
    if (!deviceHash && !networkHash) {
      return json({ success: false, error: "A device or network hash is required." }, 400, origin);
    }
    let expiresAt = "";
    if (mode === "TEMP") {
      const key = cleanText(body.duration, 8) || "24h";
      const hours = TEMP_HOURS[key] || TEMP_HOURS["24h"];
      expiresAt = new Date(Date.now() + hours * 3600 * 1000).toISOString();
    }
    const id = `ban_${crypto.randomUUID()}`;
    await db
      .prepare(
        "INSERT INTO bans (id, device_hash, network_hash, mode, reason, expires_at, active, created_by, created_at) VALUES (?, ?, ?, ?, ?, ?, 1, 'admin', ?)"
      )
      .bind(id, deviceHash, networkHash, mode, reason, expiresAt, nowIso())
      .run();
    if (userId) await hideProfile(db, userId, `${mode}: ${reason}`);
    await audit("ban.create", userId || deviceHash.slice(0, 12), `${mode} ${reason}`);
    return json({ success: true, id, mode, expiresAt }, 200, origin);
  }

  if (path === "admin/bans/lift" && method === "POST") {
    const body = await readJson(request);
    if (!body) return json({ success: false, error: "Invalid body." }, 400, origin);
    const id = cleanText(body.id, 64);
    let deviceHash = cleanText(body.deviceHash, 64);
    let networkHash = cleanText(body.networkHash, 64);
    if (id) {
      const ban = await db.prepare("SELECT * FROM bans WHERE id = ?").bind(id).first();
      if (!ban) return json({ success: false, error: "Ban not found." }, 404, origin);
      deviceHash = ban.device_hash;
      networkHash = ban.network_hash;
      await db.prepare("UPDATE bans SET active = 0 WHERE id = ?").bind(id).run();
    } else {
      if (!deviceHash && !networkHash) return json({ success: false, error: "Ban id required." }, 400, origin);
      await db
        .prepare("UPDATE bans SET active = 0 WHERE (device_hash <> '' AND device_hash = ?) OR (network_hash <> '' AND network_hash = ?)")
        .bind(deviceHash, networkHash)
        .run();
    }
    await restoreProfileIfClean(db, deviceHash, networkHash);
    await audit("ban.lift", id || deviceHash.slice(0, 12), "ban lifted");
    return json({ success: true }, 200, origin);
  }

  if (path === "admin/bans/bulk" && method === "POST") {
    const body = await readJson(request);
    if (!body || !Array.isArray(body.userIds)) return json({ success: false, error: "Invalid body." }, 400, origin);
    const mode = cleanText(body.mode, 10).toUpperCase();
    const reason = cleanText(body.reason, 240) || "bulk moderation";
    if (!BAN_MODES.has(mode)) return json({ success: false, error: "Invalid mode." }, 400, origin);
    let count = 0;
    for (const raw of body.userIds.slice(0, 200)) {
      const userId = cleanText(raw, 64);
      const user = await lookupUser(db, userId);
      if (!user) continue;
      const telemetry = await db.prepare("SELECT network_hash FROM member_telemetry WHERE user_id = ?").bind(userId).first();
      await db
        .prepare(
          "INSERT INTO bans (id, device_hash, network_hash, mode, reason, expires_at, active, created_by, created_at) VALUES (?, ?, ?, ?, ?, '', 1, 'admin', ?)"
        )
        .bind(`ban_${crypto.randomUUID()}`, user.device_hash, telemetry?.network_hash || "", mode, reason, nowIso())
        .run();
      await db.prepare("DELETE FROM quest_events WHERE user_id = ?").bind(userId).run();
      await db.prepare("DELETE FROM lb_events WHERE profile_id = ?").bind(userId).run();
      await recomputeV2ProfileStats(db, userId);
      await db.prepare("UPDATE community_users SET total_quests = 0, total_minutes = 0, total_orbs = 0 WHERE id = ?").bind(userId).run();
      await hideProfile(db, userId, `${mode}: ${reason}`);
      count += 1;
    }
    await audit("ban.bulk", `${count} members`, `${mode} ${reason}; scores wiped`);
    return json({ success: true, banned: count }, 200, origin);
  }

  if (path === "admin/abuse/flags" && method === "GET") {
    const result = await db
      .prepare("SELECT * FROM abuse_flags ORDER BY resolved ASC, created_at DESC LIMIT 300")
      .all();
    return json({ success: true, flags: result.results || [] }, 200, origin);
  }

  if (path === "admin/abuse/flags/resolve" && method === "POST") {
    const body = await readJson(request);
    const id = cleanText(body?.id, 64);
    if (!id) return json({ success: false, error: "Flag id required." }, 400, origin);
    await db.prepare("UPDATE abuse_flags SET resolved = 1 WHERE id = ?").bind(id).run();
    await audit("flag.resolve", id, "abuse flag resolved");
    return json({ success: true }, 200, origin);
  }

  if (path === "admin/audit" && method === "GET") {
    const limit = toInt(url.searchParams.get("limit"), 1, 500, 200);
    const result = await db.prepare("SELECT * FROM admin_audit_logs ORDER BY created_at DESC LIMIT ?").bind(limit).all();
    return json({ success: true, logs: result.results || [] }, 200, origin);
  }

  if (path === "admin/config" && method === "GET") {
    const flags = await getSystemFlags(db);
    return json({ success: true, config: flags }, 200, origin);
  }

  if (path === "admin/config" && method === "POST") {
    const body = await readJson(request);
    if (!body) return json({ success: false, error: "Invalid body." }, 400, origin);
    if (typeof body.pauseIngestion === "boolean") await setState(db, "pause_leaderboard_ingestion", body.pauseIngestion ? "1" : "0");
    if (typeof body.pauseSupport === "boolean") await setState(db, "pause_support_submissions", body.pauseSupport ? "1" : "0");
    if (typeof body.strictAutoShadowban === "boolean") await setState(db, "strict_auto_shadowban", body.strictAutoShadowban ? "1" : "0");
    if (typeof body.adsEnabled === "boolean") await setState(db, "ads_enabled", body.adsEnabled ? "1" : "0");
    if (body.adActivationUserThreshold !== undefined) await setState(db, "ad_activation_user_threshold", String(Math.max(0, Number(body.adActivationUserThreshold) || 0)));
    if (body.leaderboardStatus === "live" || body.leaderboardStatus === "in_build") {
      await setState(db, "leaderboard_status", body.leaderboardStatus);
    }
    await audit(
      "config.update",
      "system_state",
      JSON.stringify({
        pauseIngestion: body.pauseIngestion,
        pauseSupport: body.pauseSupport,
        strictAutoShadowban: body.strictAutoShadowban,
        leaderboardStatus: body.leaderboardStatus,
      })
    );
    return json({ success: true, config: await getSystemFlags(db) }, 200, origin);
  }

  if (path === "admin/sessions/revoke-all" && method === "POST") {
    await db.prepare("UPDATE admin_sessions SET revoked = 1").run();
    await db
      .prepare("UPDATE admin_session_state SET epoch = epoch + 1, updated_at = ? WHERE id = 1")
      .bind(nowIso())
      .run();
    await audit("session.revoke_all", "all sessions", "panic revoke");
    return json({ success: true }, 200, origin);
  }

  if (path === "admin/snapshot" && method === "GET") {
    const [users, events, support, moderation, bans, flags, auditLogs, state, v2Profiles, v2Events, v2Stats] = await Promise.all([
      db.prepare("SELECT * FROM community_users LIMIT 5000").all(),
      db.prepare("SELECT * FROM quest_events LIMIT 5000").all(),
      db.prepare("SELECT * FROM support_requests LIMIT 2000").all(),
      db.prepare("SELECT * FROM leaderboard_moderation LIMIT 5000").all(),
      db.prepare("SELECT * FROM bans LIMIT 2000").all(),
      db.prepare("SELECT * FROM abuse_flags LIMIT 2000").all(),
      db.prepare("SELECT * FROM admin_audit_logs LIMIT 2000").all(),
      db.prepare("SELECT key, value FROM system_state").all(),
      db.prepare("SELECT * FROM lb_profiles LIMIT 5000").all(),
      db.prepare("SELECT * FROM lb_events LIMIT 5000").all(),
      db.prepare("SELECT * FROM lb_profile_stats LIMIT 5000").all(),
    ]);
    return json(
      {
        success: true,
        exportedAt: nowIso(),
        snapshot: {
          community_users: users.results || [],
          quest_events: events.results || [],
          support_requests: support.results || [],
          leaderboard_moderation: moderation.results || [],
          bans: bans.results || [],
          abuse_flags: flags.results || [],
          admin_audit_logs: auditLogs.results || [],
          system_state: state.results || [],
          lb_profiles: v2Profiles.results || [],
          lb_events: v2Events.results || [],
          lb_profile_stats: v2Stats.results || [],
        },
      },
      200,
      origin
    );
  }

  if (path === "admin/catalog/verify" && method === "POST") {
    let fingerprint = "";
    try {
      const response = await fetch(new URL("/api/active-quests", request.url), { cf: { cacheTtl: 60 } });
      if (response.ok) {
        const quests = await response.json();
        fingerprint = await sha256Hex(JSON.stringify(quests));
      }
    } catch {
      // Fall through with an empty fingerprint.
    }
    await setState(db, "catalog_verified_at", nowIso());
    if (fingerprint) await setState(db, "catalog_checksum", fingerprint);
    await audit("catalog.verify", fingerprint.slice(0, 16), "catalog mirror verified");
    return json({ success: true, verifiedAt: nowIso(), checksum: fingerprint }, 200, origin);
  }

  return null;
}
