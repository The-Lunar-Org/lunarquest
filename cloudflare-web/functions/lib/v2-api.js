/**
 * Leaderboard v2 edge API.
 *
 * Consumed by the shipped desktop app (telemetry.ts / leaderboardApi.ts) and the public
 * leaderboard site. The wire contracts are locked: identity, dedup, cursor pagination,
 * and abuse-gate semantics must remain byte-compatible even though every read and write
 * now targets the canonical tables (members / events / member_stats / telemetry).
 */

import {
  checkWeightedLimit,
  cleanHandle,
  cleanText,
  hashClientIp,
  hashClientNetwork,
  hashSubnetPrefix,
  getAsn,
  jsonResponse,
  nowIso,
  sha256Hex,
  toInteger,
} from "./core.js";
import { getLeaderboardStatus, getSystemFlags, matchContentFilter, recordUserAudit } from "./state.js";
import { buildComplianceManifest } from "./compliance.js";
import {
  addAbuseFlag,
  cleanupStaleRows,
  commitTelemetry,
  eraseMember,
  evaluateIngestion,
  findActiveBan,
  findActiveHwidBan,
  incrementSubnetEvent,
  recordRiskAttempt,
} from "./ingestion.js";
import {
  abandonSession,
  authorizeSignedRequest,
  cachedJson,
  consumeSession,
  publiclyVisibleClause,
  recordNetworkSignals,
  resolveCatalogEntry,
  startSession,
} from "./fortress.js";
import { bumpDailyStats, insertMember, refreshMemberStats, upsertTelemetryRow } from "./public-api.js";

const LEADERBOARD_ALIASES = new Set(["all", "7d", "30d"]);
const PLATFORM_FILTERS = new Set(["all", "desktop", "extension"]);
const SORT_MODES = new Set(["orbs", "quests", "minutes"]);

function platformKind(value) {
  return String(value || "").toLowerCase().includes("extension") ? "extension" : "desktop";
}

function platformLabel(value) {
  const norm = String(value || "").toLowerCase();
  if (norm.includes("extension")) return "Extension";
  if (norm.includes("mac") || norm.includes("darwin") || norm.includes("apple")) return "macOS";
  if (norm.includes("win")) return "Windows";
  if (norm.includes("linux")) return "Linux";
  return "Desktop";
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

const notBanned = (alias) => publiclyVisibleClause(alias);

async function getStatus(db) {
  return getLeaderboardStatus(db);
}

async function getStats(db) {
  const totals = await db
    .prepare(
      `SELECT COUNT(*) AS totalUsers,
              COALESCE(SUM(s.total_quests), 0) AS totalQuests,
              COALESCE(SUM(s.total_minutes), 0) AS totalMinutes,
              COALESCE(SUM(s.total_orbs), 0) AS totalOrbs,
              COALESCE(SUM(CASE WHEN LOWER(m.platform) LIKE '%extension%' THEN 1 ELSE 0 END), 0) AS extensionUsers
       FROM members m
       LEFT JOIN member_stats s ON s.member_id = m.id
       WHERE m.status = 'active' AND ${notBanned('m')}`
    )
    .first();
  const active = await db
    .prepare(
      `SELECT COUNT(*) AS activeNow FROM members
       WHERE status = 'active' AND last_active_at >= ? AND ${notBanned('members')}`
    )
    .bind(new Date(Date.now() - 5 * 60 * 1000).toISOString())
    .first();
  const methods = await db
    .prepare(
      `SELECT
         COALESCE(SUM(CASE WHEN method = 'desktop' THEN 1 ELSE 0 END), 0) AS desktopQuests,
         COALESCE(SUM(CASE WHEN method = 'video' THEN 1 ELSE 0 END), 0) AS videoQuests
       FROM events`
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
      ? "AND LOWER(m.platform) LIKE '%extension%'"
      : platformFilter === "desktop"
        ? "AND LOWER(m.platform) NOT LIKE '%extension%'"
        : "";
  const searchSql = query ? "AND (LOWER(m.handle) LIKE ? OR LOWER(COALESCE(s.favorite_game,'')) LIKE ?)" : "";
  const searchBinds = query ? [`%${query}%`, `%${query}%`] : [];

  let rows;
  if (!cutoff) {
    rows = await db
      .prepare(
        `SELECT m.id, m.handle AS username, m.handle AS display_name, m.platform,
                COALESCE(s.total_quests,0) AS total_quests,
                COALESCE(s.total_minutes,0) AS total_minutes,
                COALESCE(s.total_orbs,0) AS total_orbs,
                COALESCE(s.favorite_game,'General Quests') AS favorite_game,
                m.last_active_at,
                COALESCE(s.active_days,0) AS active_days
         FROM members m
         LEFT JOIN member_stats s ON s.member_id = m.id
         WHERE m.status = 'active' AND ${notBanned('m')}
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
        `SELECT m.id, m.handle AS username, m.handle AS display_name, m.platform,
                COUNT(e.id) AS total_quests,
                COALESCE(SUM(e.duration_minutes),0) AS total_minutes,
                COALESCE(SUM(e.orbs),0) AS total_orbs,
                COALESCE(s.favorite_game,'General Quests') AS favorite_game,
                MAX(e.completed_at) AS last_active_at,
                COUNT(DISTINCT SUBSTR(e.completed_at,1,10)) AS active_days
         FROM members m
         JOIN events e ON e.member_id = m.id
         LEFT JOIN member_stats s ON s.member_id = m.id
         WHERE e.completed_at >= ? AND m.status = 'active' AND ${notBanned('m')}
           ${platformSql}
           ${searchSql}
         GROUP BY m.id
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

async function consent(db, body, request, env, origin, rawBody = "") {
  const ipHash = await hashClientIp(request, env);
  if (!(await checkWeightedLimit(db, ipHash, "v2_consent", 1, 5, 300))) {
    return jsonResponse({ success: false, error: "Rate limit exceeded." }, 429, origin);
  }
  const payload = body;
  if (!payload) return jsonResponse({ success: false, error: "Invalid request body." }, 400, origin);
  if (payload.hasOptedIn !== true) {
    return jsonResponse({ success: false, error: "Explicit consent is required." }, 400, origin);
  }

  const deviceId = cleanText(payload.deviceId, 128);
  const erasureToken = cleanText(payload.erasureToken, 128);
  const requested = cleanHandle(payload.username || payload.displayName || "");
  const platform = platformLabel(payload.platform || "Desktop");
  const clientVersion = cleanText(payload.clientVersion, 24) || "unknown";
  if (deviceId.length < 16 || erasureToken.length < 16) {
    return jsonResponse({ success: false, error: "Required fields are missing or invalid." }, 400, origin);
  }

  const flags = await getSystemFlags(db);
  if (flags.pauseIngestion) return jsonResponse({ success: false, error: "Leaderboard ingestion is paused." }, 503, origin);

  const deviceHash = await sha256Hex(`${deviceId}:${env.HASH_PEPPER}`);
  const erasureHash = await sha256Hex(`${erasureToken}:${env.HASH_PEPPER}`);
  const networkHash = await hashClientNetwork(request, env);
  const subnetHash = await hashSubnetPrefix(request, env);
  const asn = getAsn(request);
  const publicId = `usr_${deviceHash.slice(0, 24)}`;
  const now = nowIso();

  const auth = await authorizeSignedRequest({ db, request, env, deviceHash, clientVersion, body: payload, rawBody });
  if (!auth.ok) return jsonResponse({ success: false, error: auth.error }, auth.status, origin);
  const config = auth.config;

  const existing = await db.prepare("SELECT id, handle FROM members WHERE device_hash = ?").bind(deviceHash).first();

  // Ghost-row defense: brand-new device rows are capped per address and per salted subnet.
  if (!existing) {
    const ipAllowed = await checkWeightedLimit(db, ipHash, "v2_register_ip", 1, 3, 86400);
    const subnetAllowed =
      !subnetHash || (await checkWeightedLimit(db, subnetHash, "v2_register_subnet", 1, config.subnetDeviceBurst, 86400));
    if (!ipAllowed || !subnetAllowed) {
      return jsonResponse({ success: false, error: "Registration temporarily unavailable." }, 429, origin);
    }
  }

  const signals = await recordNetworkSignals(db, {
    subnetHash,
    asn,
    isNewDevice: !existing,
    burst: config.subnetDeviceBurst,
  });
  if (signals.datacenter || signals.cluster) {
    await recordRiskAttempt(db, {
      userId: publicId,
      deviceHash,
      networkHash,
      risk: signals.cluster ? 70 : 45,
    });
  }

  const telemetry = await db.prepare("SELECT hwid_challenge_pending, hwid_hash FROM telemetry WHERE member_id = ?").bind(publicId).first();
  if (telemetry?.hwid_challenge_pending === 1) {
    return jsonResponse(
      { success: false, hwidChallenge: true, nonce: crypto.randomUUID(), error: "Security verification challenge required." },
      403,
      origin
    );
  }
  if (telemetry?.hwid_hash) {
    const hwidBan = await findActiveHwidBan(db, telemetry.hwid_hash);
    if (hwidBan) {
      return jsonResponse({ success: false, error: "Hardware ban active. Machine access suspended." }, 403, origin);
    }
  }

  const ban = await findActiveBan(db, { deviceHash, networkHash });
  if (ban) {
    if (ban.mode === "SHADOW") {
      return jsonResponse({ success: true, message: "Heartbeat recorded.", userId: publicId }, 200, origin);
    }
    return jsonResponse({ success: false, error: "Device is banned." }, 403, origin);
  }

  let finalHandle = existing?.handle || `lunar-${deviceHash.slice(0, 4)}`;
  if (requested && requested.length >= 3 && !(await matchContentFilter(db, requested))) {
    const collision = await db.prepare("SELECT id, device_hash FROM members WHERE handle = ? COLLATE NOCASE").bind(requested).first();
    if (!collision || collision.id === (existing?.id || publicId)) {
      finalHandle = requested;
    } else {
      const sharedLink = await db.prepare(
        `SELECT 1 FROM identity_links l1
         JOIN identity_links l2 ON l1.provider = l2.provider AND l1.subject_hash = l2.subject_hash
         WHERE l1.device_hash = ? AND l2.device_hash = ?`
      ).bind(deviceHash, collision.device_hash).first();
      if (sharedLink) {
        finalHandle = requested;
      }
    }
  }

  await insertMember(db, { userId: publicId, deviceHash, erasureHash, handle: finalHandle, platform, clientVersion, now });
  await upsertTelemetryRow(db, { userId: publicId, deviceHash, networkHash, subnetHash, asn, now });
  await db
    .prepare(
      `INSERT INTO member_stats (member_id, total_quests, total_minutes, total_orbs, active_days, last_completed_at, favorite_game, updated_at)
       VALUES (?, 0, 0, 0, 0, '', 'General Quests', ?)
       ON CONFLICT(member_id) DO NOTHING`
    )
    .bind(publicId, now)
    .run();

  return jsonResponse({ success: true, message: "Heartbeat recorded.", userId: publicId, username: finalHandle }, 200, origin);
}


async function ingestEvent(db, body, request, env, origin, rawBody = "") {
  const ipHash = await hashClientIp(request, env);
  if (!(await checkWeightedLimit(db, ipHash, "v2_events", 1, 8, 600))) {
    return jsonResponse({ success: false, error: "Rate limit exceeded." }, 429, origin);
  }
  const payload = body;
  if (!payload) return jsonResponse({ success: false, error: "Invalid request body." }, 400, origin);
  if (payload.hasOptedIn !== true) {
    return jsonResponse({ success: false, error: "Explicit consent is required." }, 400, origin);
  }

  const deviceId = cleanText(payload.deviceId, 128);
  const erasureToken = cleanText(payload.erasureToken, 128);
  const handle = cleanHandle(payload.username);
  const gameName = cleanText(payload.gameName, 64);
  const gameId = cleanText(payload.gameId, 24).replace(/[^0-9]/g, "");
  const platform = platformLabel(payload.platform || "Desktop");
  const clientVersion = cleanText(payload.clientVersion, 24) || "unknown";
  const method = String(payload.method || payload.taskType || "desktop").toLowerCase() === "video" ? "video" : "desktop";

  if (deviceId.length < 16 || erasureToken.length < 16 || handle.length < 2 || !gameName) {
    return jsonResponse({ success: false, error: "Required public fields are missing." }, 400, origin);
  }

  const deviceHash = await sha256Hex(`${deviceId}:${env.HASH_PEPPER}`);
  const erasureHash = await sha256Hex(`${erasureToken}:${env.HASH_PEPPER}`);
  const networkHash = await hashClientNetwork(request, env);
  const subnetHash = await hashSubnetPrefix(request, env);
  const asn = getAsn(request);
  const publicId = `usr_${deviceHash.slice(0, 24)}`;

  const auth = await authorizeSignedRequest({ db, request, env, deviceHash, clientVersion, body: payload, rawBody });
  if (!auth.ok) return jsonResponse({ success: false, error: auth.error }, auth.status, origin);
  const config = auth.config;

  // Server-owned quest definition. The client-supplied `orbsEarned` is never read.
  const catalog = await resolveCatalogEntry(db, gameId, gameName);
  const session = await consumeSession(db, {
    env,
    token: (request.headers.get("x-lq-session") || "").trim(),
    deviceHash,
    questId: catalog.questId,
    campaignKey: catalog.campaignKey,
    config,
  });
  if (!session.ok) {
    if (session.code) {
      await recordRiskAttempt(db, {
        userId: publicId,
        deviceHash,
        networkHash,
        risk: session.code === "SESSION_TOO_FAST" ? 80 : 90,
      });
    }
    return jsonResponse(
      {
        success: false,
        error: session.status === 428 ? "A valid quest session is required." : "Quest session verification failed.",
      },
      session.status || 400,
      origin
    );
  }

  const now = nowIso();
  const day = now.slice(0, 10);
  const dedupKey = await sha256Hex(`${deviceHash}:${catalog.campaignKey}:${day}`);
  const eventId = `evt_${crypto.randomUUID()}`;
  const durationMinutes = catalog.active
    ? catalog.durationMinutes
    : toInteger(payload.durationMinutes, 1, 180, 15);
  const orbs = catalog.active ? catalog.rewardOrbs : 0;
  const riskCodes = [];
  if (!catalog.active) riskCodes.push("CATALOG_MISMATCH");

  const signals = await recordNetworkSignals(db, {
    subnetHash,
    asn,
    isNewDevice: false,
    burst: config.subnetDeviceBurst,
  });
  if (signals.datacenter) riskCodes.push("DATACENTER_ASN");
  if (signals.cluster) riskCodes.push("SUBNET_CLUSTER");

  const gate = await evaluateIngestion(db, {
    userId: publicId,
    deviceHash,
    networkHash,
    subnetHash,
    asn,
    handle,
    orbsEarned: orbs,
    durationMinutes,
    dedupKey,
    campaignKey: catalog.campaignKey,
    riskCodes,
    subnetDevices: signals.devices,
    datacenter: signals.datacenter,
  });
  if (gate.action === "pause") return jsonResponse({ success: false, error: "Leaderboard ingestion is paused." }, 503, origin);
  if (gate.action === "shadow" || gate.action === "quarantine") {
    await recordRiskAttempt(db, { userId: publicId, deviceHash, networkHash, risk: gate.risk });
    // Silent success: quarantined actors keep receiving 200 while their writes stop counting.
    return jsonResponse({ success: true, message: "Quest recorded." }, 200, origin);
  }
  if (gate.action === "reject") {
    await recordRiskAttempt(db, { userId: publicId, deviceHash, networkHash, risk: gate.risk });
    return jsonResponse({ success: false, error: "Submission blocked by integrity policy." }, 403, origin);
  }

  const moderated = await db.prepare("SELECT status FROM moderation WHERE member_id = ?").bind(publicId).first();
  if (moderated?.status === "banned" || moderated?.status === "quarantined") {
    return jsonResponse({ success: true, message: "Quest recorded." }, 200, origin);
  }

  const deviceBudget =
    (await checkWeightedLimit(db, deviceHash, "v2_dev_events_1h", 1, 10, 3600)) &&
    (await checkWeightedLimit(db, deviceHash, "v2_dev_events_24h", 1, 48, 86400)) &&
    (await checkWeightedLimit(db, deviceHash, "v2_dev_minutes_1h", durationMinutes, 120, 3600)) &&
    (await checkWeightedLimit(db, deviceHash, "v2_dev_minutes_24h", durationMinutes, 1440, 86400)) &&
    (await checkWeightedLimit(db, deviceHash, "v2_dev_orbs_24h", orbs, 50000, 86400));
  if (!deviceBudget) {
    await addAbuseFlag(db, {
      userId: publicId,
      deviceHash,
      networkHash,
      kind: "economy-cap",
      detail: `device ceiling reached (orbs=${orbs} minutes=${durationMinutes})`,
      risk: 90,
    });
    await recordRiskAttempt(db, { userId: publicId, deviceHash, networkHash, risk: 90 });
    return jsonResponse({ success: false, error: "Submission exceeds daily integrity limits." }, 429, origin);
  }

  const networkBudget =
    (await checkWeightedLimit(db, networkHash, "v2_net_events_1h", 1, 24, 3600)) &&
    (await checkWeightedLimit(db, networkHash, "v2_net_events_24h", 1, 240, 86400)) &&
    (await checkWeightedLimit(db, networkHash, "v2_net_orbs_24h", orbs, 120000, 86400)) &&
    (await checkWeightedLimit(db, networkHash, "v2_net_minutes_24h", durationMinutes, 3600, 86400));
  if (!networkBudget) {
    await addAbuseFlag(db, {
      userId: publicId,
      deviceHash,
      networkHash,
      kind: "network-cap",
      detail: `network ceiling reached (orbs=${orbs} minutes=${durationMinutes})`,
      risk: 90,
    });
    await recordRiskAttempt(db, { userId: publicId, deviceHash, networkHash, risk: 90 });
    return jsonResponse({ success: false, error: "Submission exceeds network integrity limits." }, 429, origin);
  }

  try {
    await db.batch([
      db
        .prepare(
          `INSERT INTO members
            (id, device_hash, erasure_hash, handle, display_name, platform, client_version, status, opt_in_at, last_active_at, created_at)
           VALUES (?, ?, ?, ?, ?, ?, ?, 'active', ?, ?, ?)
           ON CONFLICT(device_hash) DO UPDATE SET
             erasure_hash = CASE WHEN members.erasure_hash = '' THEN excluded.erasure_hash ELSE members.erasure_hash END,
             handle = CASE
               WHEN excluded.handle <> '' AND excluded.handle NOT LIKE 'lunar-%' THEN excluded.handle
               WHEN members.handle <> '' THEN members.handle
               ELSE excluded.handle
             END,
             display_name = CASE
               WHEN excluded.display_name <> '' AND excluded.display_name NOT LIKE 'lunar-%' THEN excluded.display_name
               WHEN members.display_name <> '' THEN members.display_name
               ELSE excluded.display_name
             END,
             platform = excluded.platform,
             client_version = excluded.client_version,
             last_active_at = excluded.last_active_at`
        )
        .bind(publicId, deviceHash, erasureHash, handle || `lunar-${deviceHash.slice(0, 4)}`, handle || `lunar-${deviceHash.slice(0, 4)}`, platform, clientVersion, now, now, now),
      db
        .prepare(
          `INSERT INTO events
            (id, member_id, campaign_id, game_id, game_name, quest_title, method, duration_minutes, orbs, completed_at, dedup_key)
           VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`
        )
        .bind(eventId, publicId, catalog.campaignKey, catalog.questId, gameName, catalog.questTitle, method, durationMinutes, orbs, now, dedupKey),
      db
        .prepare(
          `INSERT INTO quest_completions (device_hash, campaign_key, member_id, quest_id, completed_at)
           VALUES (?, ?, ?, ?, ?)`
        )
        .bind(deviceHash, catalog.campaignKey, publicId, catalog.questId, now),
    ]);
  } catch {
    await recordRiskAttempt(db, { userId: publicId, deviceHash, networkHash, risk: 90 });
    return jsonResponse({ success: false, error: "Duplicate completion already recorded." }, 409, origin);
  }

  await refreshMemberStats(db, publicId, now);
  await bumpDailyStats(db, day, platform, durationMinutes, orbs);
  await commitTelemetry(db, { userId: publicId, deviceHash, networkHash, subnetHash, asn, risk: gate.risk, telemetry: gate.telemetry });
  await incrementSubnetEvent(db, subnetHash);

  return jsonResponse({ success: true, message: "Quest recorded." }, 201, origin);
}

/** Open a single-use, HMAC-signed quest session. */
async function sessionStart(db, body, request, env, origin, rawBody = "") {
  const ipHash = await hashClientIp(request, env);
  if (!(await checkWeightedLimit(db, ipHash, "v2_session_start", 1, 30, 3600))) {
    return jsonResponse({ success: false, error: "Rate limit exceeded." }, 429, origin);
  }
  // Opportunistic TTL pruning so session and ghost rows cannot accumulate.
  if (crypto.getRandomValues(new Uint8Array(1))[0] < 8) {
    await cleanupStaleRows(db);
  }
  const payload = body;
  if (!payload) return jsonResponse({ success: false, error: "Invalid request body." }, 400, origin);
  if (payload.hasOptedIn !== true) {
    return jsonResponse({ success: false, error: "Explicit consent is required." }, 400, origin);
  }
  const deviceId = cleanText(payload.deviceId, 128);
  const gameId = cleanText(payload.gameId, 24).replace(/[^0-9]/g, "");
  const gameName = cleanText(payload.gameName, 64);
  const clientVersion = cleanText(payload.clientVersion, 24) || "unknown";
  if (deviceId.length < 16 || !gameName) {
    return jsonResponse({ success: false, error: "Required fields are missing or invalid." }, 400, origin);
  }

  const deviceHash = await sha256Hex(`${deviceId}:${env.HASH_PEPPER}`);
  const auth = await authorizeSignedRequest({ db, request, env, deviceHash, clientVersion, body: payload, rawBody });
  if (!auth.ok) return jsonResponse({ success: false, error: auth.error }, auth.status, origin);

  const catalog = await resolveCatalogEntry(db, gameId, gameName);
  const session = await startSession(db, {
    env,
    deviceHash,
    questId: catalog.questId,
    campaignKey: catalog.campaignKey,
    config: auth.config,
  });
  if (!session.ok) {
    if (session.status === 409) {
      const networkHash = await hashClientNetwork(request, env);
      await addAbuseFlag(db, {
        userId: `usr_${deviceHash.slice(0, 24)}`,
        deviceHash,
        networkHash,
        kind: "overlap",
        detail: "OVERLAPPING_SESSION",
        risk: 70,
      });
      await recordRiskAttempt(db, { userId: `usr_${deviceHash.slice(0, 24)}`, deviceHash, networkHash, risk: 70 });
    }
    return jsonResponse({ success: false, error: session.error }, session.status || 409, origin);
  }
  return jsonResponse(
    {
      success: true,
      sessionToken: session.token,
      startedAt: session.startedAt,
      expiresAt: session.expiresAt,
      durationMinutes: catalog.durationMinutes,
      rewardOrbs: catalog.rewardOrbs,
    },
    201,
    origin
  );
}

/** Explicitly release an open session when a quest is stopped before completion. */
async function sessionAbandon(db, body, request, env, origin, rawBody = "") {
  const payload = body;
  if (!payload) return jsonResponse({ success: false, error: "Invalid request body." }, 400, origin);
  const deviceId = cleanText(payload.deviceId, 128);
  const clientVersion = cleanText(payload.clientVersion, 24) || "unknown";
  if (deviceId.length < 16) {
    return jsonResponse({ success: false, error: "Required fields are missing or invalid." }, 400, origin);
  }
  const deviceHash = await sha256Hex(`${deviceId}:${env.HASH_PEPPER}`);
  const auth = await authorizeSignedRequest({ db, request, env, deviceHash, clientVersion, body: payload, rawBody });
  if (!auth.ok) return jsonResponse({ success: false, error: auth.error }, auth.status, origin);
  await abandonSession(db, { deviceHash });
  return jsonResponse({ success: true }, 200, origin);
}


async function identity(db, body, request, env, origin, url, rawBody = "") {
  const method = request.method;
  if (method === "GET") {
    const ipHash = await hashClientIp(request, env);
    if (!(await checkWeightedLimit(db, ipHash, "v2_handle_check", 1, 30, 60))) {
      return jsonResponse({ available: false, reason: "Too many checks. Please wait a moment." }, 429, origin);
    }
    const candidate = cleanHandle(url.searchParams.get("name") || "");
    const currentId = cleanText(url.searchParams.get("userId"), 64);
    if (!candidate || candidate.length < 3 || candidate.length > 24) {
      return jsonResponse({ available: false, reason: "Username must be between 3 and 24 characters." }, 200, origin);
    }
    if (await matchContentFilter(db, candidate)) {
      return jsonResponse({ available: false, reason: "That handle is reserved or filtered." }, 200, origin);
    }
    const row = await db.prepare("SELECT id FROM members WHERE handle = ? COLLATE NOCASE").bind(candidate).first();
    return jsonResponse({ available: !row || row.id === currentId, reason: row ? "Username is already taken." : "" }, 200, origin);
  }

  const payload = body;
  if (!payload) return jsonResponse({ success: false, error: "Invalid request body." }, 400, origin);
  const deviceId = cleanText(payload.deviceId, 128);
  const erasureToken = cleanText(payload.erasureToken, 128);
  const candidate = cleanHandle(payload.username);
  if (deviceId.length < 16 || erasureToken.length < 16 || candidate.length < 3) {
    return jsonResponse({ success: false, error: "Required fields are missing or invalid." }, 400, origin);
  }
  if (await matchContentFilter(db, candidate)) {
    return jsonResponse({ success: false, error: "That handle is reserved or filtered." }, 400, origin);
  }
  const deviceHash = await sha256Hex(`${deviceId}:${env.HASH_PEPPER}`);
  const auth = await authorizeSignedRequest({
    db,
    request,
    env,
    deviceHash,
    clientVersion: cleanText(payload.clientVersion, 24) || "unknown",
    body: payload,
    rawBody,
  });
  if (!auth.ok) return jsonResponse({ success: false, error: auth.error }, auth.status, origin);
  const erasureHash = await sha256Hex(`${erasureToken}:${env.HASH_PEPPER}`);
  let profile = await db
    .prepare("SELECT id FROM members WHERE device_hash = ? AND erasure_hash = ?")
    .bind(deviceHash, erasureHash)
    .first();

  if (!profile) {
    const existingDevice = await db.prepare("SELECT id, erasure_hash FROM members WHERE device_hash = ?").bind(deviceHash).first();
    if (existingDevice && existingDevice.erasure_hash) {
      return jsonResponse({ success: false, error: "Identity could not be verified." }, 403, origin);
    }

    const collision = await db.prepare("SELECT id, device_hash FROM members WHERE handle = ? COLLATE NOCASE").bind(candidate).first();
    if (collision && (!existingDevice || collision.id !== existingDevice.id)) {
      const sharedLink = await db.prepare(
        `SELECT 1 FROM identity_links l1
         JOIN identity_links l2 ON l1.provider = l2.provider AND l1.subject_hash = l2.subject_hash
         WHERE l1.device_hash = ? AND l2.device_hash = ?`
      ).bind(deviceHash, collision.device_hash).first();
      if (!sharedLink) {
        return jsonResponse({ success: false, error: "Username is already taken by another runner." }, 409, origin);
      }
    }

    const now = nowIso();
    const publicId = existingDevice ? existingDevice.id : `usr_${deviceHash.slice(0, 24)}`;
    const platform = cleanText(payload.platform, 24) || "Desktop";
    const clientVersion = cleanText(payload.clientVersion, 24) || "unknown";

    if (existingDevice) {
      await db.prepare("UPDATE members SET erasure_hash = ?, handle = ?, display_name = ? WHERE id = ?").bind(erasureHash, candidate, candidate, existingDevice.id).run();
    } else {
      await db
        .prepare(
          `INSERT INTO members
            (id, device_hash, erasure_hash, handle, display_name, platform, client_version, status, opt_in_at, last_active_at, created_at)
           VALUES (?, ?, ?, ?, ?, ?, ?, 'active', ?, ?, ?)`
        )
        .bind(publicId, deviceHash, erasureHash, candidate, candidate, platform, clientVersion, now, now, now)
        .run();
      await db
        .prepare(
          `INSERT INTO member_stats (member_id, total_quests, total_minutes, total_orbs, active_days, last_completed_at, favorite_game, updated_at)
           VALUES (?, 0, 0, 0, 0, '', 'General Quests', ?)
           ON CONFLICT(member_id) DO NOTHING`
        )
        .bind(publicId, now)
        .run();
    }
    return jsonResponse({ success: true, username: candidate }, 200, origin);
  }

  const collision = await db.prepare("SELECT id, device_hash FROM members WHERE handle = ? COLLATE NOCASE").bind(candidate).first();
  if (collision && collision.id !== profile.id) {
    const sharedLink = await db.prepare(
      `SELECT 1 FROM identity_links l1
       JOIN identity_links l2 ON l1.provider = l2.provider AND l1.subject_hash = l2.subject_hash
       WHERE l1.device_hash = ? AND l2.device_hash = ?`
    ).bind(profile.device_hash, collision.device_hash).first();
    if (!sharedLink) {
      return jsonResponse({ success: false, error: "Username is already taken by another runner." }, 409, origin);
    }
  }
  await db.prepare("UPDATE members SET handle = ?, display_name = ? WHERE id = ?").bind(candidate, candidate, profile.id).run();
  return jsonResponse({ success: true, username: candidate }, 200, origin);
}

async function recoverIdentity(db, body, request, env, origin, rawBody = "") {
  const ipHash = await hashClientIp(request, env);
  if (!(await checkWeightedLimit(db, ipHash, "v2_recover", 1, 5, 3600))) {
    return jsonResponse({ success: false, error: "Too many recovery attempts. Try again later." }, 429, origin);
  }
  const payload = body;
  if (!payload) return jsonResponse({ success: false, error: "Invalid request body." }, 400, origin);
  const deviceId = cleanText(payload.deviceId, 128);
  const erasureToken = cleanText(payload.erasureToken, 128);
  const recoveryToken = cleanText(payload.recoveryToken, 128);
  const candidate = cleanHandle(payload.handle);
  if (deviceId.length < 16 || erasureToken.length < 16 || recoveryToken.length < 16 || candidate.length < 3) {
    return jsonResponse({ success: false, error: "Handle and recovery key are required." }, 400, origin);
  }

  const newDeviceHash = await sha256Hex(`${deviceId}:${env.HASH_PEPPER}`);
  const auth = await authorizeSignedRequest({
    db,
    request,
    env,
    deviceHash: newDeviceHash,
    clientVersion: cleanText(payload.clientVersion, 24) || "unknown",
    body: payload,
    rawBody,
  });
  if (!auth.ok) return jsonResponse({ success: false, error: auth.error }, auth.status, origin);
  const newErasureHash = await sha256Hex(`${erasureToken}:${env.HASH_PEPPER}`);
  const recoveryHash = await sha256Hex(`${recoveryToken}:${env.HASH_PEPPER}`);
  const now = nowIso();

  const existing = await db
    .prepare("SELECT id FROM members WHERE handle = ? COLLATE NOCASE AND erasure_hash = ?")
    .bind(candidate, recoveryHash)
    .first();
  if (!existing) {
    return jsonResponse({ success: false, error: "No profile matched that handle and recovery key." }, 404, origin);
  }

  const replacement = await db.prepare("SELECT id FROM members WHERE device_hash = ?").bind(newDeviceHash).first();
  if (replacement && replacement.id !== existing.id) {
    const count = await db.prepare("SELECT COUNT(*) AS count FROM events WHERE member_id = ?").bind(replacement.id).first();
    if (Number(count?.count || 0) > 0) {
      return jsonResponse(
        { success: false, error: "This device already has quest history. Recover from a fresh install instead." },
        409,
        origin
      );
    }
    await db.batch([
      db.prepare("DELETE FROM member_stats WHERE member_id = ?").bind(replacement.id),
      db.prepare("DELETE FROM telemetry WHERE member_id = ?").bind(replacement.id),
      db.prepare("DELETE FROM members WHERE id = ?").bind(replacement.id),
    ]);
  }

  const ban = await findActiveBan(db, { deviceHash: newDeviceHash, networkHash: "" });
  if (ban && ban.mode !== "SHADOW") {
    return jsonResponse({ success: false, error: "Device is banned." }, 403, origin);
  }

  const oldDeviceHash = (await db.prepare("SELECT device_hash FROM members WHERE id = ?").bind(existing.id).first())?.device_hash;

  await db
    .prepare("UPDATE members SET device_hash = ?, erasure_hash = ?, last_active_at = ?, status = 'active' WHERE id = ?")
    .bind(newDeviceHash, newErasureHash, now, existing.id)
    .run();

  if (oldDeviceHash && oldDeviceHash !== newDeviceHash) {
    await db.prepare("UPDATE identity_links SET device_hash = ?, last_used_at = ? WHERE device_hash = ?").bind(newDeviceHash, now, oldDeviceHash).run();
  }
  await recordUserAudit(db, { actor: "user", action: "identity.recover", target: existing.id, detail: "device rebound by recovery key" });

  return jsonResponse({ success: true, userId: existing.id, username: candidate }, 200, origin);
}

async function erase(db, body, request, env, origin, rawBody = "") {
  const payload = body;
  if (!payload) return jsonResponse({ success: false, error: "Invalid request body." }, 400, origin);
  const deviceId = cleanText(payload.deviceId, 128);
  const erasureToken = cleanText(payload.erasureToken, 128);
  if (deviceId.length < 16 || erasureToken.length < 16) {
    return jsonResponse({ success: false, error: "Erase identifiers are required." }, 400, origin);
  }
  const deviceHash = await sha256Hex(`${deviceId}:${env.HASH_PEPPER}`);
  const auth = await authorizeSignedRequest({
    db,
    request,
    env,
    deviceHash,
    clientVersion: cleanText(payload.clientVersion, 24) || "unknown",
    body: payload,
    rawBody,
  });
  if (!auth.ok) return jsonResponse({ success: false, error: auth.error }, auth.status, origin);
  const erasureHash = await sha256Hex(`${erasureToken}:${env.HASH_PEPPER}`);
  const member = await db
    .prepare("SELECT id FROM members WHERE device_hash = ? AND erasure_hash = ?")
    .bind(deviceHash, erasureHash)
    .first();

  const linksCount = (await db.prepare("SELECT COUNT(*) AS count FROM identity_links WHERE device_hash = ?").bind(deviceHash).first())?.count || 0;

  if (!member && linksCount === 0) {
    return jsonResponse({ success: false, error: "No public record found matching that identifier." }, 404, origin);
  }

  if (member) {
    await eraseMember(db, member.id, deviceHash);
    await recordUserAudit(db, { actor: "user", action: "erase", target: member.id, detail: "v2 self-service erasure" });
  } else {
    await db.batch([
      db.prepare("DELETE FROM identity_links WHERE device_hash = ?").bind(deviceHash),
      db.prepare("DELETE FROM device_keys WHERE device_hash = ?").bind(deviceHash),
    ]);
  }
  return jsonResponse({ success: true, deleted: true, message: "Public record erased." }, 200, origin);
}

async function events(db, url, origin) {
  const limit = toInteger(url.searchParams.get("limit"), 1, 50, 20);
  const rows = await db
    .prepare(
      `SELECT e.id, m.handle AS runner, m.platform, e.game_name, e.quest_title, e.method,
              e.duration_minutes, e.orbs, e.completed_at
       FROM events e
       JOIN members m ON m.id = e.member_id
       WHERE m.status = 'active' AND ${notBanned('m')}
       ORDER BY e.completed_at DESC
       LIMIT ?`
    )
    .bind(limit)
    .all();
  return jsonResponse(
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
  if (!publicId) return jsonResponse({ success: false, error: "Profile id required." }, 400, origin);
  const row = await db
    .prepare(
      `SELECT m.id, m.handle AS username, m.handle AS display_name, m.platform,
              COALESCE(s.total_quests,0) AS total_quests,
              COALESCE(s.total_minutes,0) AS total_minutes,
              COALESCE(s.total_orbs,0) AS total_orbs,
              COALESCE(s.active_days,0) AS active_days,
              COALESCE(s.favorite_game,'General Quests') AS favorite_game,
              m.last_active_at, m.client_version
       FROM members m
       LEFT JOIN member_stats s ON s.member_id = m.id
       WHERE m.id = ? AND m.status = 'active'`
    )
    .bind(publicId)
    .first();
  if (!row) return jsonResponse({ success: false, error: "Profile not found." }, 404, origin);
  const recent = await db
    .prepare("SELECT id, game_name, quest_title, method, duration_minutes, orbs, completed_at FROM events WHERE member_id = ? ORDER BY completed_at DESC LIMIT 20")
    .bind(publicId)
    .all();
  return jsonResponse(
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
  if (path === "v2/compliance" && request.method === "GET") {
    const manifest = await buildComplianceManifest(db, env);
    return jsonResponse(
      { success: true, ...manifest },
      200,
      origin,
      { "Cache-Control": "public, max-age=60, stale-while-revalidate=300" }
    );
  }
  if (path === "v2/stats" && request.method === "GET") {
    return cachedJson({
      db,
      url,
      origin,
      ttl: 30,
      build: async () => jsonResponse({ success: true, leaderboardStatus: await getStatus(db), stats: await getStats(db) }, 200, origin),
    });
  }
  if (path === "v2/leaderboard" && request.method === "GET") {
    return cachedJson({
      db,
      url,
      origin,
      ttl: 30,
      build: async () => jsonResponse(await readLeaderboard(db, url), 200, origin),
    });
  }
  if (path === "v2/events" && request.method === "GET") {
    return cachedJson({ db, url, origin, ttl: 30, build: () => events(db, url, origin) });
  }
  if (path === "v2/profile" && request.method === "GET") {
    return cachedJson({ db, url, origin, ttl: 60, build: () => profile(db, url, origin) });
  }
  if (path === "v2/session/start" && request.method === "POST") return sessionStart(db, ctx.body, request, env, origin, ctx.rawBody);
  if (path === "v2/session/abandon" && request.method === "POST") return sessionAbandon(db, ctx.body, request, env, origin, ctx.rawBody);
  if (path === "v2/consent" && request.method === "POST") return consent(db, ctx.body, request, env, origin, ctx.rawBody);
  if (path === "v2/quest-events" && request.method === "POST") return ingestEvent(db, ctx.body, request, env, origin, ctx.rawBody);
  if (path === "v2/identity" && (request.method === "GET" || request.method === "POST")) {
    return identity(db, ctx.body, request, env, origin, url, ctx.rawBody);
  }
  if (path === "v2/identity/recover" && request.method === "POST") return recoverIdentity(db, ctx.body, request, env, origin, ctx.rawBody);
  if (path === "v2/erase" && request.method === "POST") return erase(db, ctx.body, request, env, origin, ctx.rawBody);
  return null;
}

/** Test-only surface for the integrity regression suite. Not used by the request path. */
export const __v2Internals = {
  consent,
  ingestEvent,
  sessionStart,
  readLeaderboard,
  getStats,
};
