/**
 * Ingestion abuse shield and enforcement engine.
 *
 * Every query is parameterized with `.prepare().bind()`; no user string is interpolated
 * into SQL. The shield evaluates a submission BEFORE any write: allow | reject | shadow | pause.
 */

import { cleanText, nowIso, nowMs } from "./core.js";
import { getSystemFlags } from "./state.js";

const TEMP_HOURS = { "1h": 1, "24h": 24, "7d": 168, "30d": 720 };
export const BAN_MODES = new Set(["PERM", "TEMP", "SHADOW"]);
export const SUPPORT_STATUSES = new Set(["open", "triaged", "resolved", "spam"]);

function cleanHandleValue(value) {
  return cleanText(value, 24).replace(/[^\w# .-]/g, "");
}

function toInt(value, min, max, fallback) {
  if (value === null || value === undefined || value === "") return fallback;
  const parsed = Number(value);
  if (!Number.isFinite(parsed)) return fallback;
  return Math.min(max, Math.max(min, Math.round(parsed)));
}

/* ------------------------------------------------------------------ */
/* Bans                                                                */
/* ------------------------------------------------------------------ */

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

export async function findActiveHwidBan(db, hwidHash) {
  if (!hwidHash) return null;
  return db.prepare("SELECT id, mode FROM bans WHERE hwid_hash = ? AND active = 1").bind(hwidHash).first();
}

export async function expireBans(db) {
  const now = nowIso();
  const expired = await db
    .prepare("SELECT id, member_id, device_hash, network_hash FROM bans WHERE mode = 'TEMP' AND active = 1 AND expires_at <> '' AND expires_at <= ?")
    .bind(now)
    .all();
  const rows = expired.results || [];
  if (rows.length === 0) return;
  await db.prepare("UPDATE bans SET active = 0 WHERE mode = 'TEMP' AND active = 1 AND expires_at <> '' AND expires_at <= ?").bind(now).run();
  for (const ban of rows) {
    await restoreProfileIfClean(db, ban.member_id || "", ban.device_hash || "", ban.network_hash || "");
  }
}

export async function insertBan(db, { memberId = "", deviceHash = "", networkHash = "", hwidHash = "", mode, reason, expiresAt = "", createdBy = "admin" }) {
  const id = `ban_${crypto.randomUUID()}`;
  await db
    .prepare(
      "INSERT INTO bans (id, member_id, device_hash, network_hash, hwid_hash, mode, reason, expires_at, active, created_by, created_at) VALUES (?, ?, ?, ?, ?, ?, ?, ?, 1, ?, ?)"
    )
    .bind(id, memberId, deviceHash, networkHash, hwidHash, mode, cleanText(reason, 240), expiresAt, createdBy, nowIso())
    .run();
  return id;
}

/* ------------------------------------------------------------------ */
/* Abuse flags                                                         */
/* ------------------------------------------------------------------ */

export async function addAbuseFlag(db, { memberId = "", userId = "", deviceHash = "", networkHash = "", kind, detail, risk }) {
  try {
    await db
      .prepare(
        "INSERT INTO abuse_flags (id, member_id, user_id, device_hash, network_hash, kind, detail, risk_score, resolved, created_at) VALUES (?, ?, ?, ?, ?, ?, ?, ?, 0, ?)"
      )
      .bind(
        `flg_${crypto.randomUUID()}`,
        memberId || (userId ? userId : ""),
        userId || "",
        deviceHash || "",
        networkHash || "",
        cleanText(kind, 40),
        cleanText(detail, 240),
        toInt(risk, 0, 100, 0),
        nowIso()
      )
      .run();
  } catch {
    // Best-effort observation.
  }
}

/* ------------------------------------------------------------------ */
/* Moderation state                                                    */
/* ------------------------------------------------------------------ */

export async function setModerationStatus(db, memberId, status, reason) {
  await db
    .prepare(
      `INSERT INTO moderation (member_id, status, reason, updated_at)
       VALUES (?, ?, ?, ?)
       ON CONFLICT(member_id) DO UPDATE SET status = excluded.status, reason = excluded.reason, updated_at = excluded.updated_at`
    )
    .bind(memberId, status, cleanText(reason, 200), nowIso())
    .run();
}

export async function getModerationStatus(db, memberId) {
  const row = await db.prepare("SELECT status FROM moderation WHERE member_id = ?").bind(memberId).first();
  return row?.status || "clear";
}

/** Re-link members with no remaining active sanction back to clear standings. */
export async function restoreProfileIfClean(db, memberId, deviceHash, networkHash) {
  if (!memberId && !deviceHash && !networkHash) return;
  const active = await db
    .prepare(
      `SELECT 1 AS hit FROM bans
       WHERE active = 1
         AND ((member_id <> '' AND member_id = ?) OR (device_hash <> '' AND device_hash = ?) OR (network_hash <> '' AND network_hash = ?))
       LIMIT 1`
    )
    .bind(memberId, deviceHash, networkHash)
    .first();
  if (active?.hit) return;
  let id = memberId;
  if (!id) {
    const member = await db
      .prepare("SELECT id FROM members WHERE device_hash = ?")
      .bind(deviceHash)
      .first();
    id = member?.id || "";
  }
  if (!id) return;
  await setModerationStatus(db, id, "clear", "");
  await db.prepare("UPDATE members SET status = 'active' WHERE id = ?").bind(id).run();
}

/* ------------------------------------------------------------------ */
/* Auto-shadowban                                                      */
/* ------------------------------------------------------------------ */

async function autoShadowban(db, { memberId, deviceHash, networkHash, reason }) {
  await insertBan(db, { memberId, deviceHash, networkHash, mode: "SHADOW", reason: `auto-shield: ${reason}`, createdBy: "auto-shield" });
  if (memberId) {
    await setModerationStatus(db, memberId, "banned", "auto-shield");
  }
}

/* ------------------------------------------------------------------ */
/* Structured risk evidence                                            */
/* ------------------------------------------------------------------ */

export const RISK_CODES = Object.freeze({
  SESSION_TOO_FAST: "SESSION_TOO_FAST",
  OVERLAPPING_SESSION: "OVERLAPPING_SESSION",
  CATALOG_MISMATCH: "CATALOG_MISMATCH",
  SUBNET_CLUSTER: "SUBNET_CLUSTER",
  DATACENTER_ASN: "DATACENTER_ASN",
  REPLAY_ATTEMPT: "REPLAY_ATTEMPT",
  ROBOTIC_CADENCE: "ROBOTIC_CADENCE",
  VELOCITY: "VELOCITY",
  SESSION_REQUIRED: "SESSION_REQUIRED",
  CLOCK_SKEW: "CLOCK_SKEW",
});

/** Sanitise a caller-supplied evidence list into the known enum. */
export function normalizeRiskCodes(codes) {
  const allowed = new Set(Object.values(RISK_CODES));
  return [...new Set((Array.isArray(codes) ? codes : []).filter((code) => allowed.has(code)))];
}

/* ------------------------------------------------------------------ */
/* Subnet aggregate counters (salted hash only)                        */
/* ------------------------------------------------------------------ */

/**
 * Upsert a salted subnet aggregate for the current 24h window and return the number of
 * distinct devices seen on that prefix. No raw address ever reaches D1.
 */
export async function upsertSubnetCluster(db, { subnetHash, asn = 0, isNewDevice = false }) {
  if (!subnetHash) return 0;
  const now = nowMs();
  const windowStart = Math.floor(now / 86400_000) * 86400_000;
  try {
    const row = await db
      .prepare(
        `INSERT INTO subnet_clusters (subnet_hash, asn, device_count, event_count, window_start, last_seen, created_at)
         VALUES (?, ?, ?, 0, ?, ?, ?)
         ON CONFLICT(subnet_hash) DO UPDATE SET
           asn = CASE WHEN excluded.asn > 0 THEN excluded.asn ELSE subnet_clusters.asn END,
           device_count = CASE
             WHEN subnet_clusters.window_start < ? THEN ?
             ELSE subnet_clusters.device_count + ?
           END,
           window_start = CASE
             WHEN subnet_clusters.window_start < ? THEN excluded.window_start
             ELSE subnet_clusters.window_start
           END,
           last_seen = excluded.last_seen
         RETURNING device_count`
      )
      .bind(
        subnetHash,
        toInt(asn, 0, 4_000_000, 0),
        isNewDevice ? 1 : 0,
        windowStart,
        new Date(now).toISOString(),
        nowIso(),
        windowStart,
        isNewDevice ? 1 : 0,
        isNewDevice ? 1 : 0,
        windowStart
      )
      .first();
    return Number(row?.device_count || 0);
  } catch {
    return 0;
  }
}

export async function incrementSubnetEvent(db, subnetHash) {
  if (!subnetHash) return;
  try {
    await db
      .prepare("UPDATE subnet_clusters SET event_count = event_count + 1, last_seen = ? WHERE subnet_hash = ?")
      .bind(nowIso(), subnetHash)
      .run();
  } catch {
    // Observation only.
  }
}

/* ------------------------------------------------------------------ */
/* Ghost-row cleanup                                                   */
/* ------------------------------------------------------------------ */

/** Drop expired/burned tickets and zero-completion rows older than seven days. */
export async function cleanupStaleRows(db, { now = nowMs() } = {}) {
  const staleCutoff = new Date(now - 7 * 86400_000).toISOString();
  const keyCutoff = new Date(now - 30 * 86400_000).toISOString();
  const ticketCutoff = now - 86400_000;
  try {
    await db.batch([
      db.prepare("DELETE FROM session_tickets WHERE expires_at < ? OR (burned = 1 AND started_at < ?)").bind(ticketCutoff, ticketCutoff),
      // Drop orphaned signing keys even when no member row was ever created (session/start-only
      // identities). A device that returns later re-registers its key through admission.
      db.prepare("DELETE FROM device_keys WHERE last_seen < ?").bind(keyCutoff),
      db
        .prepare(
          `DELETE FROM device_keys
            WHERE device_hash IN (
              SELECT m.device_hash FROM members m
              WHERE m.created_at <> '' AND m.created_at < ?
                AND NOT EXISTS (SELECT 1 FROM events e WHERE e.member_id = m.id)
            )`
        )
        .bind(staleCutoff),
      db
        .prepare(
          `DELETE FROM telemetry
            WHERE member_id IN (
              SELECT m.id FROM members m
              WHERE m.created_at <> '' AND m.created_at < ?
                AND NOT EXISTS (SELECT 1 FROM events e WHERE e.member_id = m.id)
            )`
        )
        .bind(staleCutoff),
      db
        .prepare(
          `DELETE FROM member_stats
            WHERE member_id IN (
              SELECT m.id FROM members m
              WHERE m.created_at <> '' AND m.created_at < ?
                AND NOT EXISTS (SELECT 1 FROM events e WHERE e.member_id = m.id)
            )`
        )
        .bind(staleCutoff),
      db
        .prepare(
          `DELETE FROM members
            WHERE created_at <> '' AND created_at < ?
              AND NOT EXISTS (SELECT 1 FROM events e WHERE e.member_id = members.id)`
        )
        .bind(staleCutoff),
    ]);
  } catch {
    // Cleanup is opportunistic and must never fail an ingestion.
  }
}

/* ------------------------------------------------------------------ */
/* Ingestion gate                                                      */
/* ------------------------------------------------------------------ */

/**
 * Evaluate an ingestion attempt before any write. Returns an action the route must honor:
 * allow | reject | shadow | pause. `networkHash` and `subnetHash` are salted SHA-256
 * aggregates of the client network — never plaintext addresses.
 */
export async function evaluateIngestion(db, {
  userId,
  deviceHash,
  networkHash,
  subnetHash = "",
  asn = 0,
  handle,
  orbsEarned,
  durationMinutes,
  dedupKey,
  campaignKey = "",
  riskCodes = [],
  riskBase = 0,
  subnetDevices = 0,
  datacenter = false,
}) {
  const flags = await getSystemFlags(db);
  if (flags.pauseIngestion) {
    return { action: "pause", risk: 0, reasons: ["ingestion-paused"], ban: null };
  }

  const ban = await findActiveBan(db, { deviceHash, networkHash });
  if (ban) {
    if (ban.mode === "SHADOW") {
      return { action: "shadow", risk: 100, reasons: ["shadow-ban"], ban };
    }
    return { action: "reject", risk: 100, reasons: [`${String(ban.mode).toLowerCase()}-ban`], ban };
  }

  const reasons = new Set(normalizeRiskCodes(riskCodes));
  let risk = toInt(riskBase, 0, 100, 0);

  if (reasons.has("CATALOG_MISMATCH")) risk = Math.max(risk, 60);
  if (reasons.has("SUBNET_CLUSTER")) risk = Math.max(risk, 70);
  if (reasons.has("DATACENTER_ASN")) risk = Math.max(risk, 45);
  if (reasons.has("SESSION_TOO_FAST")) risk = Math.max(risk, 80);
  if (reasons.has("REPLAY_ATTEMPT")) risk = Math.max(risk, 90);

  if (orbsEarned > 2500) {
    risk = Math.max(risk, 75);
    reasons.add("CATALOG_MISMATCH");
  }
  if (durationMinutes < 10) {
    risk = Math.max(risk, 35);
    reasons.add("ROBOTIC_CADENCE");
  }
  if (datacenter) {
    risk = Math.max(risk, 45);
    reasons.add("DATACENTER_ASN");
  }
  if (subnetDevices > 12) {
    risk = Math.max(risk, 70);
    reasons.add("SUBNET_CLUSTER");
  }

  const telemetry = await db.prepare("SELECT * FROM telemetry WHERE member_id = ?").bind(userId).first();
  const ts = nowMs();
  if (telemetry?.last_event_ts && ts - Number(telemetry.last_event_ts) < 14 * 60 * 1000) {
    risk = Math.max(risk, 65);
    reasons.add("VELOCITY");
  }
  const windowActive = telemetry?.orbs_window_start && ts - Number(telemetry.orbs_window_start) <= 3600 * 1000;
  const orbs1h = (windowActive ? Number(telemetry.orbs_1h || 0) : 0) + Number(orbsEarned || 0);
  if (orbs1h > 10000) {
    risk = Math.max(risk, 85);
    reasons.add("VELOCITY");
  }

  if (dedupKey) {
    const dup = await db.prepare("SELECT 1 AS hit FROM events WHERE dedup_key = ?").bind(dedupKey).first();
    if (dup?.hit) {
      risk = Math.max(risk, 90);
      reasons.add("REPLAY_ATTEMPT");
    }
  }

  // Risk is an enforcement signal with a 24-hour memory. A transient subnet/velocity signal must
  // not permanently quarantine a legitimate device; after the window the score decays.
  const previousRisk =
    telemetry?.last_event_ts && ts - Number(telemetry.last_event_ts) < 86_400_000
      ? Number(telemetry.risk_score || 0)
      : 0;
  const codes = [...reasons];
  const effectiveRisk = Math.max(previousRisk, risk, toInt(riskBase, 0, 100, 0));
  if (effectiveRisk >= 60) {
    await addAbuseFlag(db, {
      userId,
      deviceHash,
      networkHash,
      kind: effectiveRisk >= 85 ? "critical" : "anomaly",
      detail: codes.join(","),
      risk: effectiveRisk,
    });
  }

  if (effectiveRisk >= 70 && flags.strictAutoShadowban) {
    await autoShadowban(db, { memberId: userId, deviceHash, networkHash, reason: codes.join(",") });
    return { action: "shadow", risk: effectiveRisk, reasons: codes, ban: null };
  }

  return {
    action: effectiveRisk >= 60 ? "quarantine" : "allow",
    risk: effectiveRisk,
    reasons: codes,
    ban: null,
    telemetry: {
      windowStart: windowActive ? Number(telemetry.orbs_window_start) : ts,
      orbs1h,
    },
  };
}

export async function commitTelemetry(db, { userId, deviceHash, networkHash, subnetHash = "", asn = 0, risk, telemetry }) {
  const ts = nowMs();
  const flagged = risk >= 60 ? 1 : 0;
  await db
    .prepare(
      `INSERT INTO telemetry
        (member_id, device_hash, network_hash, subnet_hash, asn, risk_score, flagged, last_event_at, last_event_ts, orbs_1h, orbs_window_start, updated_at)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
       ON CONFLICT(member_id) DO UPDATE SET
         device_hash = excluded.device_hash,
         network_hash = excluded.network_hash,
         subnet_hash = excluded.subnet_hash,
         asn = excluded.asn,
         risk_score = excluded.risk_score,
         flagged = excluded.flagged,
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
      subnetHash || "",
      toInt(asn, 0, 4_000_000, 0),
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
 * Rejected and shadowed submissions still leave a durable risk trace, so an attacker
 * cannot probe the thresholds at zero cost.
 */
export async function recordRiskAttempt(db, { userId, deviceHash, networkHash, risk }) {
  if (!userId) return;
  try {
    await db
      .prepare(
        `INSERT INTO telemetry
          (member_id, device_hash, network_hash, risk_score, flagged, updated_at)
         VALUES (?, ?, ?, ?, ?, ?)
         ON CONFLICT(member_id) DO UPDATE SET
           device_hash = excluded.device_hash,
           network_hash = excluded.network_hash,
           risk_score = MAX(telemetry.risk_score, excluded.risk_score),
           flagged = MAX(telemetry.flagged, excluded.flagged),
           updated_at = excluded.updated_at`
      )
      .bind(userId, deviceHash || "", networkHash || "", toInt(risk, 0, 100, 0), risk >= 70 ? 1 : 0, nowIso())
      .run();
  } catch {
    // Best-effort observation.
  }
}

/* ------------------------------------------------------------------ */
/* Member mutation helpers shared by admin + public erasure paths      */
/* ------------------------------------------------------------------ */

export async function recomputeMemberStats(db, memberId) {
  const aggregate = await db
    .prepare(
      `SELECT COUNT(*) AS quests,
              COALESCE(SUM(duration_minutes),0) AS minutes,
              COALESCE(SUM(orbs),0) AS orbs,
              COUNT(DISTINCT SUBSTR(completed_at,1,10)) AS active_days,
              COALESCE(MAX(completed_at),'') AS last_completed_at
       FROM events WHERE member_id = ?`
    )
    .bind(memberId)
    .first();
  const lastGame = await db
    .prepare("SELECT game_name FROM events WHERE member_id = ? GROUP BY game_name ORDER BY COUNT(*) DESC LIMIT 1")
    .bind(memberId)
    .first();
  await db
    .prepare(
      `INSERT INTO member_stats
        (member_id, total_quests, total_minutes, total_orbs, active_days, last_completed_at, favorite_game, updated_at)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?)
       ON CONFLICT(member_id) DO UPDATE SET
         total_quests = excluded.total_quests,
         total_minutes = excluded.total_minutes,
         total_orbs = excluded.total_orbs,
         active_days = excluded.active_days,
         last_completed_at = excluded.last_completed_at,
         favorite_game = excluded.favorite_game,
         updated_at = excluded.updated_at`
    )
    .bind(
      memberId,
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

/** Full GDPR-style purge of one member. Ban hashes are retained only when sanctioned. */
export async function eraseMember(db, memberId, deviceHash = "") {
  if (!deviceHash) {
    const row = await db.prepare("SELECT device_hash FROM members WHERE id = ?").bind(memberId).first();
    if (row?.device_hash) deviceHash = row.device_hash;
  }
  const ops = [
    db.prepare("DELETE FROM events WHERE member_id = ?").bind(memberId),
    db.prepare("DELETE FROM member_stats WHERE member_id = ?").bind(memberId),
    db.prepare("DELETE FROM telemetry WHERE member_id = ?").bind(memberId),
    db.prepare("DELETE FROM moderation WHERE member_id = ?").bind(memberId),
    db.prepare("DELETE FROM abuse_flags WHERE member_id = ? OR user_id = ?").bind(memberId, memberId),
    db.prepare("DELETE FROM hwid_challenges WHERE member_id = ?").bind(memberId),
    db.prepare("DELETE FROM quest_completions WHERE member_id = ?").bind(memberId),
    db.prepare("DELETE FROM members WHERE id = ?").bind(memberId),
  ];
  if (deviceHash) {
    ops.push(db.prepare("DELETE FROM quest_completions WHERE device_hash = ?").bind(deviceHash));
    ops.push(db.prepare("DELETE FROM session_tickets WHERE device_hash = ?").bind(deviceHash));
    ops.push(db.prepare("DELETE FROM auth_challenges WHERE device_hash = ?").bind(deviceHash));
    ops.push(db.prepare("DELETE FROM identity_links WHERE device_hash = ?").bind(deviceHash));
    ops.push(db.prepare("DELETE FROM device_keys WHERE device_hash = ?").bind(deviceHash));
    // Support tickets are linked by the same salted device hash so a self-service erasure also
    // removes the ticket metadata, including any contact field.
    ops.push(
      db
        .prepare(
          "DELETE FROM support_notes WHERE ticket_id IN (SELECT ticket_id FROM support_requests WHERE device_hash = ?)"
        )
        .bind(deviceHash)
    );
    ops.push(
      db
        .prepare(
          "DELETE FROM support_attachments WHERE ticket_id IN (SELECT ticket_id FROM support_requests WHERE device_hash = ?)"
        )
        .bind(deviceHash)
    );
    ops.push(db.prepare("DELETE FROM support_requests WHERE device_hash = ?").bind(deviceHash));
  }
  await db.batch(ops);
}

export { TEMP_HOURS };
