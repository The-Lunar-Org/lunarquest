/**
 * Mission Control admin API.
 *
 * Consumed exclusively by the same-origin admin SPA on the admin host. Every handler
 * assumes the dispatcher has already verified: admin host isolation, session auth,
 * strict same-origin + CSRF on writes, and D1 availability.
 */

import {
  cleanText,
  cleanHandle,
  jsonResponse,
  nowIso,
  sha256Hex,
  toInteger,
} from "./core.js";
import {
  BAN_MODES,
  SUPPORT_STATUSES,
  addAbuseFlag,
  eraseMember,
  expireBans,
  findActiveBan,
  insertBan,
  recomputeMemberStats,
  restoreProfileIfClean,
  setModerationStatus,
} from "./ingestion.js";
import {
  getSystemFlags,
  getState,
  invalidateContentFilterCache,
  recordAudit,
  setState,
} from "./state.js";
import { normalizeBlockedAppIds, normalizeDisabledFeatures } from "./compliance-schema.js";
import { loadCatalog } from "./public-api.js";
import { bumpCacheEpoch } from "./fortress.js";
import { readReleaseConfig } from "./core.js";
import { isSafeAttachmentId, sanitizeAttachmentName } from "./support-media.js";

const MEMBER_SORTS = {
  orbs: "s.total_orbs DESC",
  minutes: "s.total_minutes DESC",
  quests: "s.total_quests DESC",
  risk: "COALESCE(t.risk_score, 0) DESC",
  last: "m.last_active_at DESC",
  optin: "m.opt_in_at DESC",
};

const BAN_ACTIVE_JOIN = `(SELECT b.mode FROM bans b
   WHERE b.active = 1 AND (b.member_id = m.id OR (b.member_id = '' AND b.device_hash <> '' AND b.device_hash = m.device_hash))
   ORDER BY CASE b.mode WHEN 'PERM' THEN 0 WHEN 'SHADOW' THEN 1 ELSE 2 END LIMIT 1)`;

/* ------------------------------------------------------------------ */
/* Row shaping                                                         */
/* ------------------------------------------------------------------ */

function memberRow(row) {
  return {
    id: row.id,
    handle: row.handle,
    displayName: row.display_name,
    platform: row.platform,
    clientVersion: row.client_version,
    status: row.status,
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
    moderationStatus: row.moderation_status || "clear",
    deviceHash: row.device_hash || "",
    networkHash: row.network_hash || "",
    subnetHash: row.subnet_hash || "",
    hasEd25519: Boolean(row.has_ed25519),
    hwidHash: row.hwid_hash || "",
    hwidChallengePending: Boolean(row.hwid_challenge_pending),
  };
}

function integrityHeuristics(row) {
  const flags = [];
  const quests = Number(row.total_quests || 0);
  const minutes = Number(row.total_minutes || 0);
  const orbs = Number(row.total_orbs || 0);
  const risk = Number(row.risk_score || 0);
  if (quests > 0 && minutes > quests * 180) flags.push("minutes-per-quest-high");
  if (quests > 0 && minutes < quests * 5) flags.push("minutes-per-quest-low");
  if (quests > 0 && orbs > quests * 2000) flags.push("orbs-per-quest-high");
  if (risk >= 70) flags.push("risk-score-critical");
  else if (risk >= 40) flags.push("risk-score-elevated");
  if (Number(row.open_flags || 0) > 0) flags.push(`${Number(row.open_flags)}-open-flags`);
  return flags;
}

/** Remove a member's fraudulent leaderboard contribution and invalidate public caches. */
async function clawbackMember(db, memberId, deviceHash = "") {
  await db.batch([
    db.prepare("DELETE FROM events WHERE member_id = ?").bind(memberId),
    db
      .prepare("DELETE FROM quest_completions WHERE member_id = ? OR (device_hash <> '' AND device_hash = ?)")
      .bind(memberId, deviceHash),
    db.prepare("DELETE FROM member_stats WHERE member_id = ?").bind(memberId),
    db
      .prepare(
        "UPDATE telemetry SET risk_score = 0, flagged = 0, orbs_1h = 0, updated_at = ? WHERE member_id = ?"
      )
      .bind(nowIso(), memberId),
  ]);
}

/** Shadow = hide but keep answering 200. Perm = visible rejection plus a hard ban. */
async function enforceMember(db, { memberId, deviceHash, networkHash = "", mode, reason }) {
  await insertBan(db, {
    memberId,
    deviceHash,
    networkHash,
    mode,
    reason,
    createdBy: "admin",
  });
  if (mode === "SHADOW") {
    await setModerationStatus(db, memberId, "quarantined", reason);
  } else {
    await setModerationStatus(db, memberId, "banned", reason);
    await db.prepare("UPDATE members SET status = 'banned' WHERE id = ?").bind(memberId).run();
    await clawbackMember(db, memberId, deviceHash);
  }
}

/* ------------------------------------------------------------------ */
/* Overview + analytics                                                */
/* ------------------------------------------------------------------ */

async function buildOverview(db) {
  const started = performance.now();
  let totals = { totalMembers: 0, totalQuests: 0, totalMinutes: 0, totalOrbs: 0, extensionMembers: 0 };
  let activeNow = 0;
  let activeDevices24h = 0;
  let completions24h = 0;
  let highRiskQuarantined = 0;
  let activeBans = 0;
  let openSupportTickets = 0;

  try {
    const r = await db
      .prepare(
        `SELECT COUNT(*) AS totalMembers,
                COALESCE(SUM(s.total_quests), 0) AS totalQuests,
                COALESCE(SUM(s.total_minutes), 0) AS totalMinutes,
                COALESCE(SUM(s.total_orbs), 0) AS totalOrbs,
                COALESCE(SUM(CASE WHEN LOWER(m.platform) LIKE '%extension%' THEN 1 ELSE 0 END), 0) AS extensionMembers
         FROM members m
         LEFT JOIN member_stats s ON s.member_id = m.id
         WHERE m.status = 'active'`
      )
      .first();
    if (r) totals = r;
  } catch {}

  const twentyFourHoursAgo = new Date(Date.now() - 24 * 3600 * 1000).toISOString();
  const fiveMinAgo = new Date(Date.now() - 5 * 60 * 1000).toISOString();

  try {
    const act = await db
      .prepare("SELECT COUNT(*) AS c FROM members WHERE last_active_at >= ? AND status = 'active'")
      .bind(fiveMinAgo)
      .first();
    activeNow = Number(act?.c || 0);
  } catch {}

  try {
    const act24 = await db
      .prepare(
        `SELECT COUNT(DISTINCT id) AS c FROM (
           SELECT id FROM members WHERE last_active_at >= ? OR opt_in_at >= ?
           UNION
           SELECT member_id AS id FROM events WHERE completed_at >= ?
         )`
      )
      .bind(twentyFourHoursAgo, twentyFourHoursAgo, twentyFourHoursAgo)
      .first();
    activeDevices24h = Number(act24?.c || 0);
  } catch {
    try {
      const act24 = await db
        .prepare("SELECT COUNT(*) AS c FROM members WHERE last_active_at >= ? OR opt_in_at >= ?")
        .bind(twentyFourHoursAgo, twentyFourHoursAgo)
        .first();
      activeDevices24h = Number(act24?.c || 0);
    } catch {}
  }

  if (activeDevices24h === 0 && activeNow > 0) {
    activeDevices24h = activeNow;
  }

  try {
    const comp24 = await db
      .prepare("SELECT COUNT(*) AS c FROM events WHERE completed_at >= ?")
      .bind(twentyFourHoursAgo)
      .first();
    completions24h = Number(comp24?.c || 0);
  } catch {}

  try {
    const qRow = await db
      .prepare("SELECT COUNT(*) AS c FROM moderation WHERE status = 'quarantined'")
      .first();
    highRiskQuarantined = Number(qRow?.c || 0);
  } catch {
    try {
      const qRow = await db
        .prepare("SELECT COUNT(*) AS c FROM leaderboard_moderation WHERE status = 'quarantined'")
        .first();
      highRiskQuarantined = Number(qRow?.c || 0);
    } catch {}
  }

  try {
    const bRow = await db.prepare("SELECT COUNT(*) AS c FROM bans WHERE active = 1").first();
    activeBans = Number(bRow?.c || 0);
  } catch {}

  try {
    const sRow = await db
      .prepare("SELECT COUNT(*) AS c FROM support_requests WHERE status = 'open'")
      .first();
    openSupportTickets = Number(sRow?.c || 0);
  } catch {}

  // OS adoption breakdown
  const platforms = { macos: 0, windows: 0, linux: 0, other: 0 };
  try {
    const platRows = await db
      .prepare("SELECT platform, COUNT(*) as c FROM members GROUP BY platform")
      .all();
    for (const row of platRows.results || []) {
      const p = String(row.platform || "").toLowerCase();
      const count = Number(row.c || 0);
      if (p.includes("mac") || p.includes("darwin") || p.includes("apple")) platforms.macos += count;
      else if (p.includes("win")) platforms.windows += count;
      else if (p.includes("linux")) platforms.linux += count;
      else platforms.other += count;
    }
  } catch {}

  // If members were registered with generic 'Desktop', infer from support requests so breakdown is meaningful
  if (platforms.macos === 0 && platforms.windows === 0 && platforms.linux === 0 && platforms.other > 0) {
    try {
      const supPlat = await db.prepare("SELECT platform, COUNT(*) as c FROM support_requests GROUP BY platform").all();
      for (const row of supPlat.results || []) {
        const p = String(row.platform || "").toLowerCase();
        const count = Number(row.c || 0);
        if (p.includes("mac") || p.includes("darwin")) platforms.macos += count;
        else if (p.includes("win")) platforms.windows += count;
        else if (p.includes("linux")) platforms.linux += count;
      }
    } catch {}
  }

  // App version adoption breakdown
  let versions = [];
  try {
    const vRows = await db
      .prepare("SELECT client_version, COUNT(*) as c FROM members GROUP BY client_version ORDER BY c DESC LIMIT 10")
      .all();
    versions = (vRows.results || []).map((r) => ({
      version: r.client_version || "unknown",
      count: Number(r.c || 0),
    }));
  } catch {}

  const counts = {
    members: Number(totals?.totalMembers || 0),
    events: 0,
    support: 0,
    openSupport: openSupportTickets,
    banned: 0,
    bans: activeBans,
    flagged: 0,
    campaigns: 0,
  };

  for (const [key, sql] of Object.entries({
    events: "SELECT COUNT(*) AS c FROM events",
    support: "SELECT COUNT(*) AS c FROM support_requests",
    banned: "SELECT COUNT(*) AS c FROM moderation WHERE status = 'banned'",
    flagged: "SELECT COUNT(*) AS c FROM telemetry WHERE flagged = 1",
    campaigns: "SELECT COUNT(*) AS c FROM catalog_campaigns",
  })) {
    try {
      const row = await db.prepare(sql).first();
      counts[key] = Number(row?.c || 0);
    } catch {}
  }

  const latencyMs = Math.round(performance.now() - started);

  const byDay = new Map();
  for (let index = 13; index >= 0; index -= 1) {
    const day = new Date(Date.now() - index * 86400_000).toISOString().slice(0, 10);
    byDay.set(day, { day, quests: 0, minutes: 0, orbs: 0, joined: 0 });
  }

  try {
    const trendRows = await db
      .prepare(
        `SELECT day, COALESCE(SUM(quest_count),0) AS quests, COALESCE(SUM(minutes),0) AS minutes, COALESCE(SUM(orbs),0) AS orbs
         FROM daily_stats WHERE day >= ? GROUP BY day ORDER BY day ASC`
      )
      .bind(new Date(Date.now() - 13 * 86400_000).toISOString().slice(0, 10))
      .all();
    for (const row of trendRows.results || []) {
      const entry = byDay.get(String(row.day));
      if (entry) {
        entry.quests = Number(row.quests);
        entry.minutes = Number(row.minutes);
        entry.orbs = Number(row.orbs);
      }
    }
  } catch {}

  try {
    const newMembers = await db
      .prepare(
        `SELECT SUBSTR(opt_in_at, 1, 10) AS day, COUNT(*) AS joined FROM members
         WHERE opt_in_at >= ? GROUP BY day ORDER BY day ASC`
      )
      .bind(new Date(Date.now() - 13 * 86400_000).toISOString())
      .all();
    for (const row of newMembers.results || []) {
      const entry = byDay.get(String(row.day));
      if (entry) entry.joined = Number(row.joined);
    }
  } catch {}

  const flags = await getSystemFlags(db);
  const payloadStats = {
    totalMembers: Number(totals?.totalMembers || 0),
    desktopMembers: Number(totals?.totalMembers || 0) - Math.min(Number(totals?.totalMembers || 0), Number(totals?.extensionMembers || 0)),
    extensionMembers: Math.min(Number(totals?.totalMembers || 0), Number(totals?.extensionMembers || 0)),
    totalQuests: Number(totals?.totalQuests || 0),
    totalMinutes: Number(totals?.totalMinutes || 0),
    totalHours: Math.round(Number(totals?.totalMinutes || 0) / 60),
    totalOrbs: Number(totals?.totalOrbs || 0),
    activeNow,
    activeDevices24h,
    completions24h,
    highRiskQuarantined,
    activeBans,
    openSupportTickets,
  };

  return {
    latencyMs,
    leaderboardStatus: flags.leaderboardStatus,
    config: flags,
    stats: payloadStats,
    totals: payloadStats,
    platforms,
    versions,
    counts,
    trends: [...byDay.values()],
  };
}

/* ------------------------------------------------------------------ */
/* Support media helpers                                               */
/* ------------------------------------------------------------------ */

/**
 * Delete every R2 object and D1 row attached to the given support-request primary ids.
 * R2 deletion is best-effort: an object that is already gone must never block the D1
 * cleanup, and a D1 failure surfaces as a normal error to the caller.
 */
async function purgeSupportMedia(db, env, requestIds) {
  const ids = requestIds.filter((id) => /^sup_[a-z0-9-]{8,64}$/i.test(id));
  if (ids.length === 0) return 0;
  const placeholders = ids.map(() => "?").join(",");
  const rows = await db
    .prepare(
      `SELECT a.r2_key AS r2_key, a.ticket_id AS ticket_id
         FROM support_attachments a
         JOIN support_requests r ON r.ticket_id = a.ticket_id
        WHERE r.id IN (${placeholders})`
    )
    .bind(...ids)
    .all();
  const records = rows.results || [];
  const bucket = env?.SUPPORT_MEDIA;
  if (bucket) {
    await Promise.allSettled(records.map((record) => bucket.delete(record.r2_key)));
  }
  const ticketIds = [...new Set(records.map((record) => record.ticket_id).filter(Boolean))];
  if (ticketIds.length > 0) {
    const ticketPlaceholders = ticketIds.map(() => "?").join(",");
    await db
      .prepare(`DELETE FROM support_attachments WHERE ticket_id IN (${ticketPlaceholders})`)
      .bind(...ticketIds)
      .run();
  }
  return records.length;
}

/* ------------------------------------------------------------------ */
/* Handler                                                             */
/* ------------------------------------------------------------------ */

export async function handleAdminApi(ctx) {
  const { path, request, url, db, env, origin, ipHash } = ctx;
  const method = request.method;
  const audit = (action, target, detail) => recordAudit(db, request, { action, target, detail, ipHash });

  /* ---------------- overview / health / config ---------------- */

  if (path === "admin/overview" && method === "GET") {
    return jsonResponse({ success: true, ...(await buildOverview(db)) }, 200, origin);
  }

  if (path === "admin/health" && method === "GET") {
    const started = performance.now();
    const counts = {};
    for (const [key, sql] of Object.entries({
      members: "SELECT COUNT(*) AS c FROM members",
      events: "SELECT COUNT(*) AS c FROM events",
      support: "SELECT COUNT(*) AS c FROM support_requests",
      openSupport: "SELECT COUNT(*) AS c FROM support_requests WHERE status = 'open'",
      banned: "SELECT COUNT(*) AS c FROM moderation WHERE status = 'banned'",
    })) {
      const row = await db.prepare(sql).first();
      counts[key] = Number(row?.c || 0);
    }
    const flags = await getSystemFlags(db);
    return jsonResponse(
      {
        success: true,
        latencyMs: Math.round(performance.now() - started),
        counts,
        leaderboardStatus: flags.leaderboardStatus,
      },
      200,
      origin
    );
  }

  if (path === "admin/config" && method === "GET") {
    return jsonResponse({ success: true, config: await getSystemFlags(db) }, 200, origin);
  }

  if (path === "admin/config" && method === "POST") {
    const body = ctx.body;
    if (typeof body.pauseIngestion === "boolean") await setState(db, "pause_leaderboard_ingestion", body.pauseIngestion ? "1" : "0");
    if (typeof body.pauseSupport === "boolean") await setState(db, "pause_support_submissions", body.pauseSupport ? "1" : "0");
    if (typeof body.strictAutoShadowban === "boolean") await setState(db, "strict_auto_shadowban", body.strictAutoShadowban ? "1" : "0");
    if (typeof body.emergencyIpcOverride === "boolean") await setState(db, "emergency_ipc_override", body.emergencyIpcOverride ? "1" : "0");
    if (body.leaderboardStatus === "live" || body.leaderboardStatus === "in_build") {
      await setState(db, "leaderboard_status", body.leaderboardStatus);
    }
    let complianceChanged = false;
    if (body.blockedAppIds !== undefined) {
      await setState(db, "blocked_app_ids", JSON.stringify(normalizeBlockedAppIds(body.blockedAppIds)));
      complianceChanged = true;
    }
    if (body.disabledFeatures !== undefined) {
      await setState(db, "disabled_features", JSON.stringify(normalizeDisabledFeatures(body.disabledFeatures)));
      complianceChanged = true;
    }
    if (body.complianceNotice !== undefined) {
      await setState(db, "compliance_notice", String(body.complianceNotice || "").slice(0, 280));
      complianceChanged = true;
    }
    if (complianceChanged) {
      await setState(db, "compliance_updated_at", new Date().toISOString());
    }
    await audit(
      "config.update",
      "system_state",
      JSON.stringify({
        pauseIngestion: body.pauseIngestion ?? undefined,
        pauseSupport: body.pauseSupport ?? undefined,
        strictAutoShadowban: body.strictAutoShadowban ?? undefined,
        emergencyIpcOverride: body.emergencyIpcOverride ?? undefined,
        leaderboardStatus: body.leaderboardStatus ?? undefined,
        blockedAppIds: body.blockedAppIds ?? undefined,
        disabledFeatures: body.disabledFeatures ?? undefined,
        complianceNotice: body.complianceNotice ?? undefined,
      })
    );
    return jsonResponse({ success: true, config: await getSystemFlags(db) }, 200, origin);
  }

  if (path === "admin/release" && method === "GET") {
    const flags = await getSystemFlags(db);
    const release = await readReleaseConfig(db);
    const betaVersion = release.betaVersion;
    // Beta cohort + triage metrics. Everything here is aggregate or already-hashed; no raw
    // device identifiers, addresses, or handles cross this boundary.
    let betaDeviceCount = 0;
    let betaOpenBugs = 0;
    let updateStats = [];
    try {
      if (betaVersion) {
        const deviceRow = await db
          .prepare("SELECT COUNT(*) AS count FROM members WHERE client_version = ?")
          .bind(betaVersion)
          .first();
        betaDeviceCount = Number(deviceRow?.count) || 0;
        const bugRow = await db
          .prepare(
            "SELECT COUNT(*) AS count FROM support_requests WHERE release_channel = 'beta' AND status IN ('open','triaged')"
          )
          .first();
        betaOpenBugs = Number(bugRow?.count) || 0;
      }
      const stats = await db
        .prepare(
          `SELECT channel, outcome, SUM(count) AS count
             FROM update_check_stats
            WHERE day >= date('now', '-7 days')
            GROUP BY channel, outcome`
        )
        .all();
      updateStats = stats.results || [];
    } catch {
      /* metrics are best-effort */
    }
    return jsonResponse(
      {
        success: true,
        appVersion: flags.appVersion,
        installerVersion: flags.installerVersion,
        channel: flags.channel,
        catalogVerifiedAt: flags.catalogVerifiedAt,
        catalogChecksum: flags.catalogChecksum,
        releaseConfig: release,
        channels: {
          stable: { version: release.stableVersion || flags.appVersion, rolloutPct: release.stableRolloutPct },
          beta: {
            version: betaVersion,
            publishedAt: release.betaPublishedAt,
            rolloutPct: release.betaRolloutPct,
            gateSha: release.betaGateSha,
            deviceCount: betaDeviceCount,
            openBugs: betaOpenBugs,
          },
        },
        updateStats,
      },
      200,
      origin
    );
  }

  if (path === "admin/release" && method === "POST") {
    const body = ctx.body;
    const appVersion = cleanText(body?.appVersion, 20);
    const installerVersion = cleanText(body?.installerVersion, 20);
    const channel = cleanText(body?.channel, 16);
    if (!/^\d+\.\d+\.\d+$/.test(appVersion) || !/^\d+\.\d+\.\d+$/.test(installerVersion) || !["stable", "beta"].includes(channel)) {
      return jsonResponse({ success: false, error: "Invalid release configuration." }, 400, origin);
    }
    await setState(db, "app_version", appVersion);
    await setState(db, "installer_version", installerVersion);
    await setState(db, "release_channel", channel);

    const policy = body?.releaseConfig;
    if (policy && typeof policy === "object") {
      const setPolicy = async (key, value) => {
        await db
          .prepare(
            "INSERT INTO release_config (key, value) VALUES (?, ?) ON CONFLICT(key) DO UPDATE SET value = excluded.value"
          )
          .bind(key, String(value))
          .run();
      };
      if (typeof policy.requireSignatures === "boolean") {
        await setPolicy("require_signatures", policy.requireSignatures ? "1" : "0");
      }
      if (typeof policy.passkeyAuthEnabled === "boolean") {
        await setPolicy("passkey_auth_enabled", policy.passkeyAuthEnabled ? "1" : "0");
      }
      if (typeof policy.steamAuthEnabled === "boolean") {
        await setPolicy("steam_auth_enabled", policy.steamAuthEnabled ? "1" : "0");
      }
      if (typeof policy.googleAuthEnabled === "boolean") {
        await setPolicy("google_auth_enabled", policy.googleAuthEnabled ? "1" : "0");
      }
      if (/^\d+\.\d+\.\d+$/.test(String(policy.signatureRequiredVersion || ""))) {
        await setPolicy("signature_required_version", String(policy.signatureRequiredVersion));
      }
      if (/^\d+\.\d+\.\d+$/.test(String(policy.minSupportedVersion || ""))) {
        await setPolicy("min_supported_version", String(policy.minSupportedVersion));
      }
      for (const [key, min, max] of [
        ["session_min_seconds", 60, 3600],
        ["session_max_seconds", 3600, 86400],
        ["subnet_device_burst", 1, 500],
      ]) {
        if (policy[key] !== undefined && Number.isFinite(Number(policy[key]))) {
          await setPolicy(key, toInteger(policy[key], min, max, min));
        }
      }
    }

    await audit("release.update", `${appVersion}/${installerVersion}`, `channel=${channel}${policy ? " policy" : ""}`);
    return jsonResponse(
      {
        success: true,
        appVersion,
        installerVersion,
        channel,
        releaseConfig: await readReleaseConfig(db),
      },
      200,
      origin
    );
  }

  const setReleaseConfig = async (key, value) => {
    await db
      .prepare(
        "INSERT INTO release_config (key, value) VALUES (?, ?) ON CONFLICT(key) DO UPDATE SET value = excluded.value"
      )
      .bind(key, String(value))
      .run();
  };

  if (path === "admin/release/promote" && method === "POST") {
    const body = ctx.body;
    const version = cleanText(body?.version, 20);
    // Two-step confirmation: the client must echo the exact version it is promoting.
    const confirm = cleanText(body?.confirm, 20);
    const rollout = Number(body?.rollout);
    if (!/^\d+\.\d+\.\d+$/.test(version) || confirm !== version) {
      return jsonResponse({ success: false, error: "Promotion confirmation does not match." }, 400, origin);
    }
    if (!Number.isInteger(rollout) || ![10, 25, 50, 100].includes(rollout)) {
      return jsonResponse({ success: false, error: "Rollout must be 10, 25, 50, or 100 percent." }, 400, origin);
    }
    const release = await readReleaseConfig(db);
    if (release.betaVersion !== version) {
      return jsonResponse({ success: false, error: "Version is not the current public beta." }, 409, origin);
    }
    // Fail closed: a beta that never passed the automated gate can never be promoted.
    if (!/^[0-9a-f]{64}$/i.test(release.betaGateSha)) {
      return jsonResponse({ success: false, error: "Beta release has no passing gate report." }, 409, origin);
    }
    await setReleaseConfig("stable_version", version);
    await setReleaseConfig("stable_rollout_pct", String(rollout));
    // Close the beta window: the promoted build now flows through the stable feed only.
    await setReleaseConfig("beta_rollout_pct", "0");
    await setState(db, "release_channel", "stable");
    await setState(db, "app_version", version);
    await setState(db, "installer_version", version);
    await audit("release.promote", version, `rollout=${rollout}% gate=${release.betaGateSha.slice(0, 12)}`);
    return jsonResponse(
      {
        success: true,
        version,
        rollout,
        releaseConfig: await readReleaseConfig(db),
      },
      200,
      origin
    );
  }

  if (path === "admin/release/rollout" && method === "POST") {
    const body = ctx.body;
    const channel = cleanText(body?.channel, 16);
    const pct = Number(body?.pct);
    if (!["stable", "beta"].includes(channel) || !Number.isInteger(pct) || ![0, 10, 25, 50, 100].includes(pct)) {
      return jsonResponse({ success: false, error: "Invalid rollout configuration." }, 400, origin);
    }
    const release = await readReleaseConfig(db);
    if (channel === "beta" && !release.betaVersion) {
      return jsonResponse({ success: false, error: "No beta release is published." }, 409, origin);
    }
    await setReleaseConfig(`${channel}_rollout_pct`, String(pct));
    await audit("release.rollout", channel, `${pct}%`);
    return jsonResponse({ success: true, channel, pct }, 200, origin);
  }

  if (path === "admin/release/halt" && method === "POST") {
    const body = ctx.body;
    const channel = cleanText(body?.channel, 16);
    if (!["stable", "beta"].includes(channel)) {
      return jsonResponse({ success: false, error: "Invalid channel." }, 400, origin);
    }
    await setReleaseConfig(`${channel}_rollout_pct`, "0");
    await audit("release.halt", channel, "rollout halted at 0%");
    return jsonResponse({ success: true, channel, pct: 0 }, 200, origin);
  }

  /* ---------------- members ---------------- */

  if (path === "admin/members" && method === "GET") {
    const q = cleanText(url.searchParams.get("q"), 64);
    const status = cleanText(url.searchParams.get("status"), 20) || "all";
    const os = cleanText(url.searchParams.get("os"), 20) || "all";
    const sort = MEMBER_SORTS[cleanText(url.searchParams.get("sort"), 16)] || MEMBER_SORTS.quests;
    const limit = toInteger(url.searchParams.get("limit"), 1, 500, 200);

    const where = [];
    const binds = [];
    if (q) {
      where.push("(m.handle LIKE ? OR m.display_name LIKE ? OR m.id LIKE ? OR m.device_hash LIKE ?)");
      binds.push(`%${q}%`, `%${q}%`, `${q}%`, `${q}%`);
    }
    if (os === "macos" || os === "windows" || os === "linux") {
      where.push("LOWER(m.platform) LIKE ?");
      binds.push(`%${os}%`);
    }
    if (status === "flagged") where.push("COALESCE(t.flagged, 0) = 1");
    if (status === "temp") where.push(`${BAN_ACTIVE_JOIN} = 'TEMP'`);
    if (status === "perm") where.push(`${BAN_ACTIVE_JOIN} = 'PERM'`);
    if (status === "shadow") where.push(`${BAN_ACTIVE_JOIN} = 'SHADOW'`);
    if (status === "active") {
      const sevenDaysAgoIso = new Date(Date.now() - 7 * 86400_000).toISOString();
      where.push(`(${BAN_ACTIVE_JOIN} IS NULL AND COALESCE(t.flagged, 0) = 0 AND (m.last_active_at >= ? OR m.opt_in_at >= ? OR COALESCE(t.last_event_ts, 0) >= ?))`);
      binds.push(sevenDaysAgoIso, sevenDaysAgoIso, Date.now() - 7 * 86400_000);
    }

    const sql = `SELECT m.id, m.device_hash, m.handle, m.display_name, m.platform, m.client_version, m.status,
        m.opt_in_at, m.last_active_at,
        COALESCE(s.total_quests,0) AS total_quests, COALESCE(s.total_minutes,0) AS total_minutes,
        COALESCE(s.total_orbs,0) AS total_orbs, COALESCE(s.favorite_game,'General Quests') AS favorite_game,
        COALESCE(t.risk_score,0) AS risk_score, COALESCE(t.flagged,0) AS flagged, COALESCE(t.last_event_at,'') AS last_event_at,
        COALESCE(t.network_hash,'') AS network_hash, COALESCE(t.subnet_hash,'') AS subnet_hash, COALESCE(t.hwid_hash,'') AS hwid_hash,
        COALESCE(t.hwid_challenge_pending,0) AS hwid_challenge_pending,
        EXISTS(SELECT 1 FROM device_keys dk WHERE dk.device_hash = m.device_hash) AS has_ed25519,
        COALESCE(mod.status,'clear') AS moderation_status,
        ${BAN_ACTIVE_JOIN} AS ban_mode
      FROM members m
      LEFT JOIN member_stats s ON s.member_id = m.id
      LEFT JOIN telemetry t ON t.member_id = m.id
      LEFT JOIN moderation mod ON mod.member_id = m.id
      ${where.length ? `WHERE ${where.join(" AND ")}` : ""}
      ORDER BY ${sort} LIMIT ?`;
    let result;
    try {
      result = await db.prepare(sql).bind(...binds, limit).all();
    } catch (err) {
      // Safe fallback if optional table/column has edge discrepancy
      const fallbackSql = `SELECT m.id, m.device_hash, m.handle, m.display_name, m.platform, m.client_version, m.status,
          m.opt_in_at, m.last_active_at,
          COALESCE(s.total_quests,0) AS total_quests, COALESCE(s.total_minutes,0) AS total_minutes,
          COALESCE(s.total_orbs,0) AS total_orbs, COALESCE(s.favorite_game,'General Quests') AS favorite_game,
          COALESCE(t.risk_score,0) AS risk_score, COALESCE(t.flagged,0) AS flagged, COALESCE(t.last_event_at,'') AS last_event_at,
          COALESCE(t.network_hash,'') AS network_hash, COALESCE(t.subnet_hash,'') AS subnet_hash, COALESCE(t.hwid_hash,'') AS hwid_hash,
          COALESCE(t.hwid_challenge_pending,0) AS hwid_challenge_pending,
          0 AS has_ed25519,
          'clear' AS moderation_status,
          NULL AS ban_mode
        FROM members m
        LEFT JOIN member_stats s ON s.member_id = m.id
        LEFT JOIN telemetry t ON t.member_id = m.id
        ${where.length ? `WHERE ${where.join(" AND ")}` : ""}
        ORDER BY ${sort} LIMIT ?`;
      result = await db.prepare(fallbackSql).bind(...binds, limit).all();
    }
    const members = (result.results || []).map(memberRow);
    return jsonResponse({ success: true, members, count: members.length }, 200, origin);
  }

  if (path === "admin/members/detail" && method === "GET") {
    const memberId = cleanText(url.searchParams.get("userId"), 64);
    const member = await db
      .prepare(
        `SELECT m.*, COALESCE(s.total_quests,0) AS total_quests, COALESCE(s.total_minutes,0) AS total_minutes,
                COALESCE(s.total_orbs,0) AS total_orbs, COALESCE(s.favorite_game,'General Quests') AS favorite_game
         FROM members m LEFT JOIN member_stats s ON s.member_id = m.id WHERE m.id = ?`
      )
      .bind(memberId)
      .first();
    if (!member) return jsonResponse({ success: false, error: "Member not found." }, 404, origin);
    const telemetry = await db.prepare("SELECT * FROM telemetry WHERE member_id = ?").bind(memberId).first();
    let deviceKey = null;
    try {
      deviceKey = await db
        .prepare("SELECT public_key, first_seen FROM device_keys WHERE device_hash = ?")
        .bind(member.device_hash)
        .first();
    } catch {}
    const bans = await db
      .prepare("SELECT * FROM bans WHERE active = 1 AND (member_id = ? OR device_hash = ? OR network_hash = ?) ORDER BY created_at DESC")
      .bind(memberId, member.device_hash, telemetry?.network_hash || "")
      .all();
    const flags = await db
      .prepare("SELECT * FROM abuse_flags WHERE member_id = ? ORDER BY resolved ASC, created_at DESC LIMIT 50")
      .bind(memberId)
      .all();
    const days = Math.max(1, Math.ceil((Date.now() - new Date(member.opt_in_at || Date.now()).getTime()) / 86400_000));
    let clusterSize = 1;
    if (telemetry?.subnet_hash) {
      try {
        const clusterRow = await db
          .prepare("SELECT COUNT(*) AS c FROM telemetry WHERE subnet_hash = ? AND subnet_hash <> ''")
          .bind(telemetry.subnet_hash)
          .first();
        clusterSize = Math.max(1, Number(clusterRow?.c || 1));
      } catch {}
    }
    let linkedProviders = [];
    try {
      const linkRows = await db
        .prepare("SELECT provider FROM identity_links WHERE device_hash = ?")
        .bind(member.device_hash)
        .all();
      linkedProviders = (linkRows.results || []).map((r) => r.provider.toUpperCase());
    } catch {}
    return jsonResponse(
      {
        success: true,
        linkedProviders,
        member: memberRow({
          ...member,
          risk_score: telemetry?.risk_score || 0,
          flagged: telemetry?.flagged || 0,
          last_event_at: telemetry?.last_event_at || "",
          network_hash: telemetry?.network_hash || "",
          subnet_hash: telemetry?.subnet_hash || "",
          hwid_hash: telemetry?.hwid_hash || "",
          hwid_challenge_pending: telemetry?.hwid_challenge_pending || 0,
          has_ed25519: Boolean(deviceKey),
        }),
        telemetry: {
          riskScore: Number(telemetry?.risk_score || 0),
          flagged: Boolean(telemetry?.flagged),
          lastEventAt: telemetry?.last_event_at || "",
          orbs1h: Number(telemetry?.orbs_1h || 0),
          subnetHash: telemetry?.subnet_hash || "",
          asn: Number(telemetry?.asn || 0),
          updatedAt: telemetry?.updated_at || "",
        },
        clusterSize,
        deviceKey: deviceKey ? { pubkey: deviceKey.public_key || deviceKey.pubkey, registeredAt: deviceKey.first_seen || deviceKey.created_at } : null,
        questsPerDay: (Number(member.total_quests || 0) / days).toFixed(2),
        bans: bans.results || [],
        flags: flags.results || [],
      },
      200,
      origin
    );
  }

  if (path === "admin/members/events" && method === "GET") {
    const memberId = cleanText(url.searchParams.get("userId"), 64);
    const result = await db
      .prepare(
        "SELECT id, game_id, game_name, quest_title, method, duration_minutes, orbs AS orbs_earned, completed_at FROM events WHERE member_id = ? ORDER BY completed_at DESC LIMIT 250"
      )
      .bind(memberId)
      .all();
    return jsonResponse({ success: true, events: result.results || [] }, 200, origin);
  }

  if (path === "admin/members/event/revoke" && method === "POST") {
    const body = ctx.body;
    const memberId = cleanText(body?.userId, 64);
    const eventId = cleanText(body?.eventId, 64);
    if (!memberId || !eventId) return jsonResponse({ success: false, error: "Event id required." }, 400, origin);
    await db.prepare("DELETE FROM events WHERE id = ? AND member_id = ?").bind(eventId, memberId).run();
    await recomputeMemberStats(db, memberId);
    await audit("member.event_revoke", memberId, eventId);
    return jsonResponse({ success: true }, 200, origin);
  }

  if (path === "admin/members/action" && method === "POST") {
    const body = ctx.body;
    const memberId = cleanText(body?.userId, 64);
    const action = cleanText(body?.action, 24);
    const member = await db.prepare("SELECT * FROM members WHERE id = ?").bind(memberId).first();
    if (!member) return jsonResponse({ success: false, error: "Member not found." }, 404, origin);
    const reason = cleanText(body?.reason, 200);
    const telemetry = await db.prepare("SELECT network_hash FROM telemetry WHERE member_id = ?").bind(memberId).first();
    const networkHash = telemetry?.network_hash || "";

    if (action === "shadow_ban" || action === "shadow") {
      await enforceMember(db, {
        memberId,
        deviceHash: member.device_hash,
        networkHash,
        mode: "SHADOW",
        reason: reason || "Shadow-ban issued from member drawer.",
      });
      await bumpCacheEpoch(db);
      await audit("member.shadow_ban", memberId, reason || "shadow ban");
      return jsonResponse({ success: true, mode: "SHADOW" }, 200, origin);
    }
    if (action === "temp_ban" || action === "temp") {
      const hours = TEMP_HOURS[body?.duration] || 24;
      const expiresAt = new Date(Date.now() + hours * 3600_000).toISOString();
      await enforceMember(db, {
        memberId,
        deviceHash: member.device_hash,
        networkHash,
        mode: "TEMP",
        reason: reason || "Temporary ban issued from member drawer.",
        expiresAt,
      });
      await bumpCacheEpoch(db);
      await audit("member.temp_ban", memberId, `TEMP ${hours}h: ${reason || "temporary ban"}`);
      return jsonResponse({ success: true, mode: "TEMP", expiresAt }, 200, origin);
    }
    if (action === "perm_ban" || action === "perm") {
      await enforceMember(db, {
        memberId,
        deviceHash: member.device_hash,
        networkHash,
        mode: "PERM",
        reason: reason || "Permanent ban issued from member drawer.",
      });
      await bumpCacheEpoch(db);
      await audit("member.perm_ban", memberId, reason || "perm ban");
      return jsonResponse({ success: true, mode: "PERM" }, 200, origin);
    }
    if (action === "hwid_ban" || action === "perm_hwid") {
      const banReason = reason || "Hardware ban issued by administrator.";
      await db
        .prepare(
          `INSERT INTO telemetry (member_id, device_hash, updated_at, hwid_challenge_pending)
           VALUES (?, ?, ?, 1)
           ON CONFLICT(member_id) DO UPDATE SET hwid_challenge_pending = 1, updated_at = excluded.updated_at`
        )
        .bind(memberId, member.device_hash, nowIso())
        .run();
      await insertBan(db, {
        memberId,
        deviceHash: member.device_hash,
        networkHash,
        mode: "HWID_PENDING",
        reason: banReason,
      });
      await addAbuseFlag(db, { memberId, deviceHash: member.device_hash, kind: "hwid_challenge", detail: banReason, risk: 100 });
      await bumpCacheEpoch(db);
      await audit("member.hwid_ban", memberId, banReason);
      return jsonResponse({ success: true, hwidChallengeIssued: true }, 200, origin);
    }
    if (action === "unban" || action === "lift_ban") {
      await db.prepare("UPDATE bans SET active = 0 WHERE member_id = ? OR device_hash = ?").bind(memberId, member.device_hash).run();
      await db.prepare("DELETE FROM bans WHERE member_id = ? OR device_hash = ?").bind(memberId, member.device_hash).run();
      await db.prepare("DELETE FROM abuse_flags WHERE member_id = ? OR device_hash = ?").bind(memberId, member.device_hash).run();
      await db.prepare("UPDATE telemetry SET hwid_challenge_pending = 0, flagged = 0, risk_score = 0, updated_at = ? WHERE member_id = ?").bind(nowIso(), memberId).run();
      await bumpCacheEpoch(db);
      await audit("member.unban", memberId, "all bans and hardware locks lifted");
      return jsonResponse({ success: true, unbanned: true }, 200, origin);
    }
    if (action === "clawback") {
      await clawbackMember(db, memberId, member.device_hash);
      await bumpCacheEpoch(db);
      await audit("member.clawback", memberId, reason || "score clawback");
      return jsonResponse({ success: true, clawedBack: true }, 200, origin);
    }
    if (action === "flag") {
      await db.prepare("UPDATE telemetry SET flagged = 1, updated_at = ? WHERE member_id = ?").bind(nowIso(), memberId).run();
      await addAbuseFlag(db, { memberId, deviceHash: member.device_hash, kind: "manual", detail: reason, risk: 80 });
      await audit("member.flag", memberId, reason);
      return jsonResponse({ success: true }, 200, origin);
    }
    if (action === "sanitize") {
      const sanitized = cleanHandle(member.display_name) || "Runner";
      await db.prepare("UPDATE members SET display_name = ?, handle = ? WHERE id = ?").bind(sanitized, sanitized, memberId).run();
      await audit("member.sanitize", memberId, sanitized);
      return jsonResponse({ success: true, displayName: sanitized }, 200, origin);
    }
    if (action === "reset") {
      await db.prepare("DELETE FROM events WHERE member_id = ?").bind(memberId).run();
      await recomputeMemberStats(db, memberId);
      await db
        .prepare("UPDATE telemetry SET risk_score = 0, flagged = 0, last_event_at = '', orbs_1h = 0, updated_at = ? WHERE member_id = ?")
        .bind(nowIso(), memberId)
        .run();
      await bumpCacheEpoch(db);
      await audit("member.reset", memberId, "stats zeroed");
      return jsonResponse({ success: true }, 200, origin);
    }
    if (action === "recalculate") {
      await recomputeMemberStats(db, memberId);
      const stats = await db.prepare("SELECT * FROM member_stats WHERE member_id = ?").bind(memberId).first();
      await audit("member.recalculate", memberId, "totals recomputed from events");
      return jsonResponse(
        {
          success: true,
          totals: {
            quests: Number(stats?.total_quests || 0),
            minutes: Number(stats?.total_minutes || 0),
            orbs: Number(stats?.total_orbs || 0),
          },
        },
        200,
        origin
      );
    }
    if (action === "purge" || action === "erase") {
      await eraseMember(db, memberId, member?.device_hash || "");
      await bumpCacheEpoch(db);
      await audit("member.purge", memberId, "GDPR full profile erase");
      return jsonResponse({ success: true, purged: true }, 200, origin);
    }
    if (action === "export") {
      const events = await db.prepare("SELECT * FROM events WHERE member_id = ? ORDER BY completed_at DESC").bind(memberId).all();
      await audit("member.export", memberId, "member JSON exported");
      return jsonResponse({ success: true, member, events: events.results || [] }, 200, origin);
    }
    return jsonResponse({ success: false, error: "Unknown action." }, 400, origin);
  }

  /* ---------------- bans ---------------- */

  if (path === "admin/bans" && method === "GET") {
    await expireBans(db);
    const result = await db.prepare("SELECT * FROM bans ORDER BY active DESC, created_at DESC LIMIT 500").all();
    return jsonResponse({ success: true, bans: result.results || [] }, 200, origin);
  }

  if (path === "admin/bans" && method === "POST") {
    const body = ctx.body;
    const rawMode = cleanText(body?.mode, 16).toUpperCase();
    const isHwid = rawMode === "HWID" || rawMode === "HWID_PENDING";
    const mode = isHwid ? "HWID_PENDING" : rawMode;
    const reason = cleanText(body?.reason, 240);
    if ((!BAN_MODES.has(mode) && !isHwid) || reason.length < 3) {
      return jsonResponse({ success: false, error: "A valid mode and reason are required." }, 400, origin);
    }
    let deviceHash = cleanText(body?.deviceHash, 64);
    let networkHash = cleanText(body?.networkHash, 64);
    let memberId = cleanText(body?.userId, 64);
    // Hashes are always lowercase SHA-256 hex; reject anything else before it reaches D1.
    if ((deviceHash && !/^[a-f0-9]{64}$/.test(deviceHash)) || (networkHash && !/^[a-f0-9]{64}$/.test(networkHash))) {
      return jsonResponse({ success: false, error: "Invalid ban target hash." }, 400, origin);
    }
    if (memberId && (!deviceHash || !networkHash)) {
      const member = await db.prepare("SELECT * FROM members WHERE id = ?").bind(memberId).first();
      if (!member) return jsonResponse({ success: false, error: "Member not found." }, 404, origin);
      deviceHash = deviceHash || member.device_hash;
      if (!networkHash) {
        const telemetry = await db.prepare("SELECT network_hash FROM telemetry WHERE member_id = ?").bind(memberId).first();
        networkHash = networkHash || telemetry?.network_hash || "";
      }
    }
    if (!deviceHash && !networkHash) {
      return jsonResponse({ success: false, error: "A device or network hash is required." }, 400, origin);
    }
    let expiresAt = "";
    if (mode === "TEMP") {
      const hours = TEMP_HOURS[body?.duration] || 24;
      expiresAt = new Date(Date.now() + hours * 3600_000).toISOString();
    }
    if (isHwid && memberId) {
      await db
        .prepare(
          `INSERT INTO telemetry (member_id, device_hash, updated_at, hwid_challenge_pending)
           VALUES (?, ?, ?, 1)
           ON CONFLICT(member_id) DO UPDATE SET hwid_challenge_pending = 1, updated_at = excluded.updated_at`
        )
        .bind(memberId, deviceHash, nowIso())
        .run();
    }
    const id = await insertBan(db, { memberId, deviceHash, networkHash, mode, reason, expiresAt });
    if (memberId) {
      await setModerationStatus(db, memberId, "banned", `${mode}: ${reason}`);
      await db.prepare("UPDATE members SET status = 'banned' WHERE id = ?").bind(memberId).run();
    }
    await bumpCacheEpoch(db);
    await audit("ban.create", memberId || deviceHash.slice(0, 12), `${mode} ${reason}`);
    return jsonResponse({ success: true, id, mode, expiresAt }, 200, origin);
  }

  if (path === "admin/bans/lift" && method === "POST") {
    const body = ctx.body;
    const id = cleanText(body?.id, 64);
    let memberId = "";
    let deviceHash = cleanText(body?.deviceHash, 64);
    let networkHash = cleanText(body?.networkHash, 64);
    if (id) {
      const ban = await db.prepare("SELECT * FROM bans WHERE id = ?").bind(id).first();
      if (!ban) return jsonResponse({ success: false, error: "Ban not found." }, 404, origin);
      memberId = ban.member_id || "";
      deviceHash = ban.device_hash;
      networkHash = ban.network_hash;
      await db.prepare("UPDATE bans SET active = 0 WHERE id = ?").bind(id).run();
    } else {
      if (!deviceHash && !networkHash) return jsonResponse({ success: false, error: "Ban id required." }, 400, origin);
      await db
        .prepare("UPDATE bans SET active = 0 WHERE (device_hash <> '' AND device_hash = ?) OR (network_hash <> '' AND network_hash = ?)")
        .bind(deviceHash, networkHash)
        .run();
    }
    await restoreProfileIfClean(db, memberId, deviceHash, networkHash);
    await bumpCacheEpoch(db);
    await audit("ban.lift", id || deviceHash.slice(0, 12), "ban lifted");
    return jsonResponse({ success: true }, 200, origin);
  }

  if (path === "admin/bans/bulk" && method === "POST") {
    const body = ctx.body;
    if (!body || !Array.isArray(body.userIds)) return jsonResponse({ success: false, error: "Invalid body." }, 400, origin);
    const mode = cleanText(body?.mode, 16).toUpperCase() === "TEMP" ? "TEMP" : "PERM";
    const reason = cleanText(body?.reason, 240) || "bulk moderation";
    let count = 0;
    for (const raw of body.userIds.slice(0, 200)) {
      const memberId = cleanText(raw, 64);
      const member = await db.prepare("SELECT * FROM members WHERE id = ?").bind(memberId).first();
      if (!member) continue;
      const telemetry = await db.prepare("SELECT network_hash FROM telemetry WHERE member_id = ?").bind(memberId).first();
      await insertBan(db, { memberId, deviceHash: member.device_hash, networkHash: telemetry?.network_hash || "", mode, reason });
      await db.prepare("DELETE FROM events WHERE member_id = ?").bind(memberId).run();
      await recomputeMemberStats(db, memberId);
      await setModerationStatus(db, memberId, "banned", `${mode}: ${reason}`);
      await db.prepare("UPDATE members SET status = 'banned' WHERE id = ?").bind(memberId).run();
      count += 1;
    }
    await bumpCacheEpoch(db);
    await audit("ban.bulk", `${count} members`, `${mode} ${reason}; scores wiped`);
    return jsonResponse({ success: true, banned: count }, 200, origin);
  }

  /* ---------------- abuse flags ---------------- */

  if (path === "admin/abuse/flags" && method === "GET") {
    const result = await db
      .prepare(
        `SELECT f.*, m.handle AS member_handle FROM abuse_flags f
         LEFT JOIN members m ON m.id = f.member_id
         ORDER BY f.resolved ASC, f.created_at DESC LIMIT 300`
      )
      .all();
    return jsonResponse({ success: true, flags: result.results || [] }, 200, origin);
  }

  if (path === "admin/abuse/flags/resolve" && method === "POST") {
    const id = cleanText(ctx.body?.id, 64);
    if (!id) return jsonResponse({ success: false, error: "Flag id required." }, 400, origin);
    await db.prepare("UPDATE abuse_flags SET resolved = 1 WHERE id = ?").bind(id).run();
    await audit("flag.resolve", id, "abuse flag resolved");
    return jsonResponse({ success: true }, 200, origin);
  }

  /* ---------------- audit ---------------- */

  if (path === "admin/audit" && method === "GET") {
    const limit = toInteger(url.searchParams.get("limit"), 1, 500, 200);
    const result = await db.prepare("SELECT * FROM admin_audit_logs ORDER BY created_at DESC LIMIT ?").bind(limit).all();
    return jsonResponse({ success: true, logs: result.results || [] }, 200, origin);
  }

  /* ---------------- support ---------------- */

  if (path === "admin/support" && method === "GET") {
    const status = url.searchParams.get("status") || "all";
    const limit = toInteger(url.searchParams.get("limit"), 1, 200, 100);
    const select = `SELECT sr.*,
        (SELECT COUNT(*) FROM support_attachments a WHERE a.ticket_id = sr.ticket_id) AS attachment_count
       FROM support_requests sr`;
    const rows =
      status !== "all" && SUPPORT_STATUSES.has(status)
        ? await db.prepare(`${select} WHERE sr.status = ? ORDER BY sr.created_at DESC LIMIT ?`).bind(status, limit).all()
        : await db.prepare(`${select} ORDER BY sr.created_at DESC LIMIT ?`).bind(limit).all();
    const counts = await db.prepare("SELECT status, COUNT(*) AS count FROM support_requests GROUP BY status").all();
    return jsonResponse({ success: true, requests: rows.results || [], counts: counts.results || [] }, 200, origin);
  }

  if (path === "admin/support/detail" && method === "GET") {
    const id = cleanText(url.searchParams.get("id"), 64);
    const ticket = await db.prepare("SELECT * FROM support_requests WHERE id = ?").bind(id).first();
    if (!ticket) return jsonResponse({ success: false, error: "Ticket not found." }, 404, origin);
    const notes = await db.prepare("SELECT * FROM support_notes WHERE ticket_id = ? ORDER BY created_at ASC").bind(ticket.ticket_id).all();
    const attachments = await db
      .prepare(
        `SELECT id, file_name, mime_type, byte_size, width, height, created_at
           FROM support_attachments WHERE ticket_id = ? ORDER BY created_at ASC`
      )
      .bind(ticket.ticket_id)
      .all();
    return jsonResponse(
      { success: true, ticket, notes: notes.results || [], attachments: attachments.results || [] },
      200,
      origin
    );
  }

  if (path.startsWith("admin/support/attachments/") && method === "GET") {
    const attachmentId = cleanText(path.slice("admin/support/attachments/".length), 64);
    if (!isSafeAttachmentId(attachmentId)) {
      return jsonResponse({ success: false, error: "Invalid attachment." }, 400, origin);
    }
    const attachment = await db
      .prepare("SELECT * FROM support_attachments WHERE id = ?")
      .bind(attachmentId)
      .first();
    if (!attachment) return jsonResponse({ success: false, error: "Attachment not found." }, 404, origin);
    const bucket = env?.SUPPORT_MEDIA;
    if (!bucket) {
      return jsonResponse({ success: false, error: "Attachment storage is not configured." }, 503, origin);
    }
    const object = await bucket.get(attachment.r2_key);
    if (!object) {
      // Metadata without bytes is a dangling row; remove it so the drawer stops asking.
      await db.prepare("DELETE FROM support_attachments WHERE id = ?").bind(attachmentId).run();
      return jsonResponse({ success: false, error: "Attachment bytes are unavailable." }, 404, origin);
    }
    const fileName = sanitizeAttachmentName(attachment.file_name, attachment.mime_type);
    return new Response(object.body, {
      status: 200,
      headers: {
        "Content-Type": attachment.mime_type || "application/octet-stream",
        "Content-Length": String(attachment.byte_size || 0),
        "Content-Disposition": `inline; filename="${fileName}"`,
        "Cache-Control": "private, max-age=300",
        "X-Content-Type-Options": "nosniff",
        "Content-Security-Policy": "default-src 'none'; sandbox",
        "Cross-Origin-Resource-Policy": "same-origin",
        "Referrer-Policy": "no-referrer",
        "X-Robots-Tag": "noindex, nofollow",
      },
    });
  }

  if (path === "admin/support/purge" && method === "POST") {
    // Retention: media for resolved tickets older than 30 days is destroyed, metadata included.
    const stale = await db
      .prepare(
        `SELECT id FROM support_requests
          WHERE status = 'resolved'
            AND updated_at < strftime('%Y-%m-%dT%H:%M:%fZ', 'now', '-30 days')`
      )
      .all();
    const ids = (stale.results || []).map((row) => row.id);
    const purged = await purgeSupportMedia(db, env, ids);
    await audit("support.purge", `${purged} attachment(s)`, `${ids.length} resolved ticket(s) older than 30 days`);
    return jsonResponse({ success: true, tickets: ids.length, attachments: purged }, 200, origin);
  }

  if (path === "admin/support/status" && method === "POST") {
    const body = ctx.body;
    const status = String(body?.status || "");
    const ids = Array.isArray(body?.ids) ? body.ids : body?.id ? [body.id] : [];
    if (!SUPPORT_STATUSES.has(status) || ids.length < 1 || ids.length > 50) {
      return jsonResponse({ success: false, error: "Invalid support update." }, 400, origin);
    }
    const cleanIds = ids.map((id) => cleanText(id, 64)).filter((id) => /^sup_[a-z0-9-]{8,64}$/i.test(id));
    if (cleanIds.length !== ids.length) {
      return jsonResponse({ success: false, error: "Invalid support record." }, 400, origin);
    }
    const now = nowIso();
    await db.batch(
      cleanIds.map((id) => db.prepare("UPDATE support_requests SET status = ?, updated_at = ? WHERE id = ?").bind(status, now, id))
    );
    // Spam classification is also a media deletion: never keep screenshots for junk tickets.
    const purged = status === "spam" ? await purgeSupportMedia(db, env, cleanIds) : 0;
    await audit("support.status", cleanIds.join(",").slice(0, 128), `${status}${purged ? ` media_purged=${purged}` : ""}`);
    return jsonResponse({ success: true, updated: cleanIds.length, status, attachmentsPurged: purged }, 200, origin);
  }

  if (path === "admin/support/delete" && method === "POST") {
    const body = ctx.body;
    const ids = Array.isArray(body?.ids) ? body.ids : body?.id ? [body.id] : [];
    const cleanIds = ids.map((id) => cleanText(id, 64)).filter((id) => /^sup_[a-z0-9-]{8,64}$/i.test(id));
    if (!cleanIds.length || cleanIds.length !== ids.length || cleanIds.length > 50) {
      return jsonResponse({ success: false, error: "Invalid support record." }, 400, origin);
    }
    // Destroy objects first: after the request rows are gone there is no key left to find.
    const purged = await purgeSupportMedia(db, env, cleanIds);
    await db.batch(cleanIds.map((id) => db.prepare("DELETE FROM support_notes WHERE ticket_id = (SELECT ticket_id FROM support_requests WHERE id = ?)").bind(id)));
    await db.batch(cleanIds.map((id) => db.prepare("DELETE FROM support_requests WHERE id = ?").bind(id)));
    await audit("support.delete", cleanIds.join(",").slice(0, 128), `requests and ${purged} attachment(s) deleted`);
    return jsonResponse({ success: true, deleted: cleanIds.length, attachmentsPurged: purged }, 200, origin);
  }

  if (path === "admin/support/notes" && method === "POST") {
    const body = ctx.body;
    const id = cleanText(body?.id, 64);
    const text = cleanText(body?.body, 1000);
    if (!id || text.length < 2) return jsonResponse({ success: false, error: "A ticket id and note body are required." }, 400, origin);
    const ticket = await db.prepare("SELECT ticket_id FROM support_requests WHERE id = ?").bind(id).first();
    if (!ticket) return jsonResponse({ success: false, error: "Ticket not found." }, 404, origin);
    await db
      .prepare("INSERT INTO support_notes (id, ticket_id, author, body, created_at) VALUES (?, ?, 'admin', ?, ?)")
      .bind(`note_${crypto.randomUUID()}`, ticket.ticket_id, text, nowIso())
      .run();
    await audit("support.note", ticket.ticket_id, "internal note added");
    const notes = await db.prepare("SELECT * FROM support_notes WHERE ticket_id = ? ORDER BY created_at ASC").bind(ticket.ticket_id).all();
    return jsonResponse({ success: true, notes: notes.results || [] }, 200, origin);
  }

  if (path === "admin/support/notes/delete" && method === "POST") {
    const id = cleanText(ctx.body?.id, 64);
    if (!id) return jsonResponse({ success: false, error: "Note id required." }, 400, origin);
    await db.prepare("DELETE FROM support_notes WHERE id = ?").bind(id).run();
    await audit("support.note_delete", id, "internal note deleted");
    return jsonResponse({ success: true }, 200, origin);
  }

  /* ---------------- moderation ledger (integrity) / leaderboard moderation ---------------- */

  if ((path === "admin/moderation" || path === "admin/leaderboard") && method === "GET") {
    const q = cleanText(url.searchParams.get("q"), 64);
    const status = cleanText(url.searchParams.get("status"), 20) || "all";
    const where = [];
    const binds = [];

    if (q) {
      where.push("(m.handle LIKE ? OR m.display_name LIKE ? OR m.id LIKE ?)");
      binds.push(`%${q}%`, `%${q}%`, `${q}%`);
    }
    if (status === "quarantined") {
      where.push("mod.status = 'quarantined'");
    } else if (status === "shadow") {
      where.push(`${BAN_ACTIVE_JOIN} = 'SHADOW'`);
    } else if (status === "public") {
      where.push("(mod.status IS NULL OR mod.status = 'clear') AND (${BAN_ACTIVE_JOIN} IS NULL OR ${BAN_ACTIVE_JOIN} <> 'SHADOW')");
    } else if (status === "banned") {
      where.push("(mod.status = 'banned' OR ${BAN_ACTIVE_JOIN} IN ('PERM', 'TEMP', 'HWID_PENDING'))");
    }

    const rows = await db
      .prepare(
        `SELECT m.id, m.handle AS display_name, m.handle, m.platform,
                COALESCE(s.total_quests,0) AS total_quests,
                COALESCE(s.total_minutes,0) AS total_minutes,
                COALESCE(s.total_orbs,0) AS total_orbs,
                m.last_active_at,
                COALESCE(s.active_days,0) AS active_days,
                COALESCE(t.risk_score,0) AS risk_score,
                COALESCE(t.flagged,0) AS flagged,
                (SELECT COUNT(*) FROM abuse_flags f WHERE f.member_id = m.id AND f.resolved = 0) AS open_flags,
                COALESCE(mod.status, 'clear') AS moderation_status,
                COALESCE(mod.reason, '') AS moderation_reason,
                ${BAN_ACTIVE_JOIN} AS ban_mode
         FROM members m
         LEFT JOIN member_stats s ON s.member_id = m.id
         LEFT JOIN telemetry t ON t.member_id = m.id
         LEFT JOIN moderation mod ON mod.member_id = m.id
         ${where.length ? `WHERE ${where.join(" AND ")}` : ""}
         ORDER BY (CASE WHEN COALESCE(t.flagged,0)=1 THEN 2 WHEN COALESCE(t.risk_score,0)>=40 THEN 1 ELSE 0 END) DESC,
                  COALESCE(s.total_orbs,0) DESC
         LIMIT 250`
      )
      .bind(...binds)
      .all();
    const users = (rows.results || []).map((row) => ({
      ...row,
      total_quests: Number(row.total_quests || 0),
      total_minutes: Number(row.total_minutes || 0),
      total_orbs: Number(row.total_orbs || 0),
      active_days: Number(row.active_days || 0),
      risk_score: Number(row.risk_score || 0),
      flagged: Number(row.flagged || 0),
      open_flags: Number(row.open_flags || 0),
      heuristics: integrityHeuristics(row),
    }));
    return jsonResponse({ success: true, users, count: users.length }, 200, origin);
  }

  if ((path === "admin/moderation" || path === "admin/leaderboard") && method === "POST") {
    const body = ctx.body;
    const memberId = cleanText(body?.userId, 64);
    const action = String(body?.action || "");
    const reason = cleanText(body?.reason, 180);
    if (!memberId || !["ban", "clear", "erase", "reset", "shadow", "shadow_hide", "clawback", "score_clawback"].includes(action)) {
      return jsonResponse({ success: false, error: "Invalid moderation action." }, 400, origin);
    }
    const now = nowIso();
    if (action === "erase") {
      const targetMember = await db.prepare("SELECT device_hash FROM members WHERE id = ?").bind(memberId).first();
      await eraseMember(db, memberId, targetMember?.device_hash || "");
      await bumpCacheEpoch(db);
    } else if (action === "reset" || action === "clawback" || action === "score_clawback") {
      await clawbackMember(db, memberId);
      await bumpCacheEpoch(db);
    } else if (action === "shadow" || action === "shadow_hide") {
      const member = await db.prepare("SELECT * FROM members WHERE id = ?").bind(memberId).first();
      if (member) {
        const telemetry = await db.prepare("SELECT network_hash FROM telemetry WHERE member_id = ?").bind(memberId).first();
        await enforceMember(db, {
          memberId,
          deviceHash: member.device_hash,
          networkHash: telemetry?.network_hash || "",
          mode: "SHADOW",
          reason: reason || "Shadow-hidden from public leaderboard",
        });
      }
      await setModerationStatus(db, memberId, "quarantined", reason || "shadow-hidden");
      await bumpCacheEpoch(db);
    } else {
      const status = action === "ban" ? "banned" : "clear";
      await setModerationStatus(db, memberId, status, reason);
      await db.prepare("UPDATE members SET status = ? WHERE id = ?").bind(status === "banned" ? "banned" : "active", memberId).run();
      await bumpCacheEpoch(db);
    }
    await audit(`moderation.${action}`, memberId, reason || "leaderboard moderation");
    return jsonResponse({ success: true, action, userId: memberId }, 200, origin);
  }

  /* ---------------- content filters (NEW) ---------------- */

  if (path === "admin/filters" && method === "GET") {
    const result = await db.prepare("SELECT * FROM content_filters ORDER BY kind, pattern").all();
    return jsonResponse({ success: true, filters: result.results || [] }, 200, origin);
  }

  if (path === "admin/filters" && method === "POST") {
    const body = ctx.body;
    const pattern = cleanText(body?.pattern, 48).toLowerCase();
    const kind = body?.kind === "spam" ? "spam" : "handle";
    if (!pattern || pattern.length < 2) {
      return jsonResponse({ success: false, error: "A filter pattern of at least 2 characters is required." }, 400, origin);
    }
    const existing = await db.prepare("SELECT id FROM content_filters WHERE pattern = ?").bind(pattern).first();
    if (existing) return jsonResponse({ success: false, error: "That pattern already exists." }, 409, origin);
    await db
      .prepare("INSERT INTO content_filters (id, pattern, kind, created_at) VALUES (?, ?, ?, ?)")
      .bind(`flt_${crypto.randomUUID().slice(0, 12)}`, pattern, kind, nowIso())
      .run();
    invalidateContentFilterCache();
    await audit("filter.create", pattern, kind);
    const result = await db.prepare("SELECT * FROM content_filters ORDER BY kind, pattern").all();
    return jsonResponse({ success: true, filters: result.results || [] }, 200, origin);
  }

  if (path === "admin/filters/delete" && method === "POST") {
    const id = cleanText(ctx.body?.id, 64);
    if (!id) return jsonResponse({ success: false, error: "Filter id required." }, 400, origin);
    await db.prepare("DELETE FROM content_filters WHERE id = ?").bind(id).run();
    invalidateContentFilterCache();
    await audit("filter.delete", id, "content filter removed");
    return jsonResponse({ success: true }, 200, origin);
  }

  /* ---------------- catalog ---------------- */

  if (path === "admin/catalog" && method === "GET") {
    const campaigns = await db.prepare("SELECT * FROM catalog_campaigns ORDER BY name").all();
    const flags = await getSystemFlags(db);
    const now = Date.now();
    const shaped = (campaigns.results || []).map((c) => {
      let computedStatus = "LIVE";
      if (Number(c.is_live) !== 1) {
        computedStatus = "DISABLED";
      } else if (c.ends_at) {
        const end = new Date(c.ends_at).getTime();
        if (!Number.isNaN(end)) {
          if (end < now) computedStatus = "EXPIRED";
          else if (end - now <= 72 * 3600 * 1000) computedStatus = "ENDING_SOON";
        }
      }
      return {
        ...c,
        computedStatus,
      };
    });
    return jsonResponse(
      {
        success: true,
        activeQuests: shaped.length,
        verifiedAt: flags.catalogVerifiedAt,
        checksum: flags.catalogChecksum,
        campaigns: shaped,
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
    return jsonResponse({ success: true, verifiedAt: nowIso(), checksum: fingerprint }, 200, origin);
  }

  if (path === "admin/catalog/seed" && method === "POST") {
    // Self-heal: fill the editable catalog from the embedded edge snapshot when the table is
    // empty (fresh installs where the migration seed has not run yet). Idempotent.
    const existing = await db.prepare("SELECT COUNT(*) AS count FROM catalog_campaigns").first();
    if (Number(existing?.count || 0) === 0) {
      const quests = await loadCatalog(db);
      await db.batch(
        quests.map((quest) =>
          db
            .prepare(
              `INSERT OR IGNORE INTO catalog_campaigns
                (id, name, category, quest_title, quest_duration_minutes, quest_reward, executables_json, icon_url, icon_hash, is_popular, is_live, task_type, starts_at, ends_at, updated_at)
               VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`
            )
            .bind(
              quest.id,
              quest.name,
              quest.category,
              quest.questTitle,
              quest.questDurationMinutes,
              quest.questReward,
              JSON.stringify(quest.executables || []),
              quest.iconUrl || "",
              quest.icon_hash || "",
              quest.isPopular ? 1 : 0,
              quest.isLiveQuest ? 1 : 0,
              quest.taskType || "desktop",
              quest.startsAt || "",
              quest.endsAt || "",
              nowIso()
            )
        )
      );
      await audit("catalog.seed", "catalog_campaigns", `${quests.length} campaigns seeded from edge snapshot`);
    }
    const campaigns = await db.prepare("SELECT * FROM catalog_campaigns ORDER BY name").all();
    return jsonResponse({ success: true, activeQuests: (campaigns.results || []).length, campaigns: campaigns.results || [] }, 200, origin);
  }

  if (path === "admin/catalog/campaign" && method === "POST") {
    const body = ctx.body;
    const id = cleanText(body?.id, 32);
    if (!id) return jsonResponse({ success: false, error: "Campaign id required." }, 400, origin);
    const existing = await db.prepare("SELECT * FROM catalog_campaigns WHERE id = ?").bind(id).first();
    const name = cleanText(body?.name, 80) || existing?.name || id;
    const category = cleanText(body?.category, 40) || existing?.category || "Action";
    const reward = cleanText(body?.questReward, 24) || existing?.quest_reward || "700 Orbs";
    const questTitle = cleanText(body?.questTitle, 80) || existing?.quest_title || `Play ${name}`;
    const duration = toInteger(body?.questDurationMinutes, 1, 180, existing?.quest_duration_minutes || 15);
    const endsAt = cleanText(body?.endsAt, 32) || existing?.ends_at || "";
    const startsAt = cleanText(body?.startsAt, 32) || existing?.starts_at || "";
    const isLive = typeof body?.isLive === "boolean" ? (body.isLive ? 1 : 0) : (existing ? existing.is_live : 1);
    const executables = Array.isArray(body?.executables) ? JSON.stringify(body.executables) : (existing?.executables_json || "[]");

    if (existing) {
      await db
        .prepare(
          "UPDATE catalog_campaigns SET name = ?, category = ?, quest_reward = ?, quest_title = ?, quest_duration_minutes = ?, ends_at = ?, starts_at = ?, is_live = ?, executables_json = ?, updated_at = ? WHERE id = ?"
        )
        .bind(name, category, reward, questTitle, duration, endsAt, startsAt, isLive, executables, nowIso(), id)
        .run();
    } else {
      await db
        .prepare(
          `INSERT INTO catalog_campaigns
            (id, name, category, quest_title, quest_duration_minutes, quest_reward, executables_json, icon_url, icon_hash, is_popular, is_live, task_type, starts_at, ends_at, updated_at)
           VALUES (?, ?, ?, ?, ?, ?, ?, '', '', 0, ?, 'desktop', ?, ?, ?)`
        )
        .bind(id, name, category, questTitle, duration, reward, executables, isLive, startsAt, endsAt, nowIso())
        .run();
    }
    await audit("catalog.campaign", id, `reward=${reward} live=${isLive} ${existing ? "updated" : "created"}`);
    return jsonResponse({ success: true, id }, 200, origin);
  }

  /* ---------------- snapshot ---------------- */

  if (path === "admin/snapshot" && method === "GET") {
    const [members, events, stats, telemetry, support, supportNotes, moderation, bans, flags, auditLogs, state, campaigns, filters] = await Promise.all([
      db.prepare("SELECT * FROM members LIMIT 5000").all(),
      db.prepare("SELECT * FROM events LIMIT 5000").all(),
      db.prepare("SELECT * FROM member_stats LIMIT 5000").all(),
      db.prepare("SELECT * FROM telemetry LIMIT 5000").all(),
      db.prepare("SELECT * FROM support_requests LIMIT 2000").all(),
      db.prepare("SELECT * FROM support_notes LIMIT 2000").all(),
      db.prepare("SELECT * FROM moderation LIMIT 5000").all(),
      db.prepare("SELECT * FROM bans LIMIT 2000").all(),
      db.prepare("SELECT * FROM abuse_flags LIMIT 2000").all(),
      db.prepare("SELECT * FROM admin_audit_logs LIMIT 2000").all(),
      db.prepare("SELECT key, value FROM system_state").all(),
      db.prepare("SELECT * FROM catalog_campaigns").all(),
      db.prepare("SELECT * FROM content_filters").all(),
    ]);
    return jsonResponse(
      {
        success: true,
        exportedAt: nowIso(),
        snapshot: {
          members: members.results || [],
          events: events.results || [],
          member_stats: stats.results || [],
          telemetry: telemetry.results || [],
          support_requests: support.results || [],
          support_notes: supportNotes.results || [],
          moderation: moderation.results || [],
          bans: bans.results || [],
          abuse_flags: flags.results || [],
          admin_audit_logs: auditLogs.results || [],
          system_state: state.results || [],
          catalog_campaigns: campaigns.results || [],
          content_filters: filters.results || [],
        },
      },
      200,
      origin
    );
  }

  /* ---------------- integrity risk queue ---------------- */

  if (path === "admin/risk-queue" && method === "GET") {
    const rows = await db
      .prepare(
        `SELECT m.id, m.handle, m.display_name, m.platform, m.client_version, m.status,
                COALESCE(t.risk_score, 0) AS risk_score,
                COALESCE(t.flagged, 0) AS flagged,
                COALESCE(t.subnet_hash, '') AS subnet_hash,
                COALESCE(t.asn, 0) AS asn,
                COALESCE(t.hwid_challenge_pending, 0) AS hwid_challenge_pending,
                COALESCE(t.last_event_at, '') AS last_event_at,
                COALESCE(mod.status, 'clear') AS moderation_status,
                COALESCE((SELECT COUNT(*) FROM telemetry t2 WHERE t2.subnet_hash <> '' AND t2.subnet_hash = t.subnet_hash), 0) AS cluster_devices,
                COALESCE((SELECT COUNT(*) FROM abuse_flags a WHERE a.member_id = m.id AND a.resolved = 0), 0) AS open_flags,
                COALESCE((SELECT a.detail FROM abuse_flags a WHERE a.member_id = m.id ORDER BY a.created_at DESC LIMIT 1), '') AS evidence
         FROM members m
         LEFT JOIN telemetry t ON t.member_id = m.id
         LEFT JOIN moderation mod ON mod.member_id = m.id
         WHERE COALESCE(t.risk_score, 0) >= 50
            OR COALESCE(t.flagged, 0) = 1
            OR COALESCE(t.hwid_challenge_pending, 0) = 1
            OR mod.status IN ('quarantined', 'banned')
         ORDER BY COALESCE(t.risk_score, 0) DESC, m.last_active_at DESC
         LIMIT 200`
      )
      .all();
    const queue = (rows.results || []).map((row) => ({
      id: row.id,
      handle: row.handle,
      displayName: row.display_name,
      platform: row.platform,
      clientVersion: row.client_version,
      status: row.status,
      riskScore: Number(row.risk_score || 0),
      flagged: Boolean(row.flagged),
      subnetHash: row.subnet_hash || "",
      asn: Number(row.asn || 0),
      hwidChallengePending: Boolean(row.hwid_challenge_pending),
      lastEventAt: row.last_event_at || "",
      moderationStatus: row.moderation_status || "clear",
      clusterDevices: Number(row.cluster_devices || 0),
      openFlags: Number(row.open_flags || 0),
      evidence: String(row.evidence || "")
        .split(",")
        .map((code) => code.trim())
        .filter(Boolean),
    }));
    return jsonResponse({ success: true, queue }, 200, origin);
  }

  if (path === "admin/risk/action" && method === "POST") {
    const body = ctx.body || {};
    const action = cleanText(body.action, 16);
    const memberId = cleanText(body.memberId, 64);
    const subnetHash = cleanText(body.subnetHash, 64);
    const reason = cleanText(body.reason, 240) || "integrity enforcement";
    if (!["shadow", "perm", "hwid", "cluster", "clawback"].includes(action)) {
      return jsonResponse({ success: false, error: "Unknown enforcement action." }, 400, origin);
    }

    const member = memberId
      ? await db
          .prepare(
            `SELECT m.id, m.device_hash, COALESCE(t.network_hash, '') AS network_hash, COALESCE(t.subnet_hash, '') AS subnet_hash
             FROM members m LEFT JOIN telemetry t ON t.member_id = m.id WHERE m.id = ?`
          )
          .bind(memberId)
          .first()
      : null;
    if (!member) return jsonResponse({ success: false, error: "Member not found." }, 404, origin);

    if (action === "shadow" || action === "perm") {
      await enforceMember(db, {
        memberId: member.id,
        deviceHash: member.device_hash,
        networkHash: member.network_hash,
        mode: action === "shadow" ? "SHADOW" : "PERM",
        reason,
      });
      await bumpCacheEpoch(db);
      await audit(action === "shadow" ? "risk.shadow" : "risk.perm", member.id, reason);
      return jsonResponse({ success: true, action }, 200, origin);
    }

    if (action === "hwid") {
      await db
        .prepare(
          `INSERT INTO telemetry (member_id, device_hash, updated_at, hwid_challenge_pending)
           VALUES (?, ?, ?, 1)
           ON CONFLICT(member_id) DO UPDATE SET hwid_challenge_pending = 1, updated_at = excluded.updated_at`
        )
        .bind(member.id, member.device_hash, nowIso())
        .run();
      await addAbuseFlag(db, {
        memberId: member.id,
        deviceHash: member.device_hash,
        kind: "hwid_challenge",
        detail: reason,
        risk: 100,
      });
      await audit("risk.hwid", member.id, reason);
      return jsonResponse({ success: true, hwidChallengeIssued: true }, 200, origin);
    }

    if (action === "clawback") {
      await clawbackMember(db, member.id, member.device_hash);
      await bumpCacheEpoch(db);
      await audit("risk.clawback", member.id, reason);
      return jsonResponse({ success: true, clawedBack: true }, 200, origin);
    }

    // Cluster sweep: shadow-ban every device sharing the confirmed salted subnet.
    const targetSubnet = subnetHash || member.subnet_hash;
    if (!targetSubnet) return jsonResponse({ success: false, error: "No subnet cluster is associated." }, 400, origin);
    const cluster = await db
      .prepare(
        `SELECT DISTINCT t.member_id, t.device_hash, COALESCE(t.network_hash, '') AS network_hash
         FROM telemetry t
         WHERE t.subnet_hash = ? AND t.subnet_hash <> ''
         LIMIT 500`
      )
      .bind(targetSubnet)
      .all();
    const devices = cluster.results || [];
    for (const device of devices) {
      if (!device.member_id) continue;
      await enforceMember(db, {
        memberId: device.member_id,
        deviceHash: device.device_hash,
        networkHash: device.network_hash,
        mode: "SHADOW",
        reason: `cluster sweep: ${reason}`,
      });
    }
    await bumpCacheEpoch(db);
    await audit("risk.cluster_sweep", targetSubnet.slice(0, 12), `${devices.length} devices shadowed`);
    return jsonResponse({ success: true, shadowed: devices.length }, 200, origin);
  }

  return null;
}

const TEMP_HOURS = { "1h": 1, "24h": 24, "7d": 168, "30d": 720 };
