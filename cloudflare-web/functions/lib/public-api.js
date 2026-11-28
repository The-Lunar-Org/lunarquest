/**
 * Public edge API (v1 surface).
 *
 * These endpoints are consumed by the shipped LunarQuest desktop app, the landing site,
 * and the leaderboard site. The wire contracts are locked: request and response shapes
 * must remain byte-compatible with the previous deployment even though every read and
 * write now targets the canonical tables (members / events / telemetry).
 */

import {
  checkRateLimit,
  checkWeightedLimit,
  cleanText,
  getClientIp,
  hashClientIp,
  hashClientNetwork,
  hashSubnetPrefix,
  jsonResponse,
  nowIso,
  sha256Hex,
  timingSafeEqual,
  toInteger,
} from "./core.js";
import { getSystemFlags, recordAudit } from "./state.js";
import {
  addAbuseFlag,
  commitTelemetry,
  eraseMember,
  evaluateIngestion,
  findActiveBan,
  findActiveHwidBan,
  recordRiskAttempt,
} from "./ingestion.js";
import {
  admitDevice,
  authorizeSignedRequest,
  consumeSession,
  publiclyVisibleClause,
  registerDeviceKey,
  resolveCatalogEntry,
} from "./fortress.js";
import {
  ATTACHMENT_UPLOAD_LIMIT_PER_HOUR,
  GLOBAL_ATTACHMENT_BYTES_PER_DAY,
  GLOBAL_ATTACHMENT_UPLOADS_PER_DAY,
  GLOBAL_SUPPORT_POW_PER_DAY,
  GLOBAL_SUPPORT_TICKETS_PER_DAY,
  MAX_ATTACHMENTS_PER_TICKET,
  MAX_ATTACHMENT_BYTES,
  MAX_TOTAL_ATTACHMENT_BYTES,
  attachmentStorageKey,
  decodeBase64Strict,
  sanitizeAttachmentName,
  sanitizeDiagnostics,
  sniffImageType,
} from "./support-media.js";
import { issuePowChallenge, verifyPow, verifyTurnstile } from "./support-pow.js";

async function sha256Bytes(bytes) {
  const digest = await crypto.subtle.digest("SHA-256", bytes);
  return [...new Uint8Array(digest)].map((byte) => byte.toString(16).padStart(2, "0")).join("");
}

const SUPPORT_STATUSES = new Set(["open", "triaged", "resolved", "spam"]);

/**
 * Consume a support proof-of-work challenge exactly once. Returns false when the challenge
 * was already used or the D1 write could not be made, so the caller fails closed.
 */
async function consumePowChallenge(db, challenge, ipHash) {
  if (typeof challenge !== "string" || challenge.length === 0) return false;
  const challengeHash = await sha256Hex(challenge);
  try {
    const row = await db
      .prepare(
        `INSERT INTO support_pow_used (challenge_hash, ip_hash, used_at)
         VALUES (?, ?, ?)
         ON CONFLICT(challenge_hash) DO NOTHING
         RETURNING challenge_hash`
      )
      .bind(challengeHash, ipHash || "", nowIso())
      .first();
    if (crypto.getRandomValues(new Uint8Array(1))[0] < 4) {
      const cutoff = new Date(Date.now() - 2 * 86400_000).toISOString();
      db.prepare("DELETE FROM support_pow_used WHERE used_at < ?")
        .bind(cutoff)
        .run()
        .catch(() => undefined);
    }
    return Boolean(row?.challenge_hash);
  } catch {
    // Fail closed: an unavailable replay table must not turn into unlimited reuse.
    return false;
  }
}

/** Return the live HWID challenge nonce, creating one exactly once per pending challenge. */
export async function getOrCreateHwidChallenge(db, memberId) {
  const nonce = crypto.randomUUID();
  try {
    const inserted = await db
      .prepare(
        `INSERT INTO hwid_challenges (member_id, nonce, created_at)
         VALUES (?, ?, ?)
         ON CONFLICT(member_id) DO NOTHING
         RETURNING nonce`
      )
      .bind(memberId, nonce, nowIso())
      .first();
    if (inserted?.nonce) return inserted.nonce;
    const existing = await db
      .prepare("SELECT nonce FROM hwid_challenges WHERE member_id = ?")
      .bind(memberId)
      .first();
    return String(existing?.nonce || "");
  } catch {
    return "";
  }
}

/* ------------------------------------------------------------------ */
/* Detectable catalog                                                  */
/* ------------------------------------------------------------------ */

const FALLBACK_CAMPAIGNS = [
  { id: "1428186199440228452", name: "Arkheron", category: "Action / Fantasy · Early Access", questTitle: "ARKHERON Early Access Quest", executables: [{ name: "arkheron.exe", os: "win32", is_launcher: false }], icon_hash: "59527077456c488199fddc75294895d5", endsAt: "2026-11-30T07:59:00Z" },
  { id: "1553234742529364018", name: "World of Warcraft: Forever", category: "MMORPG / Blizzard", questTitle: "World of Warcraft: Forever Play", executables: [{ name: "_forever_/world of warcraft.app", os: "darwin", is_launcher: false }, { name: "wowb.exe", os: "win32", is_launcher: false }, { name: "_forever_/wow.exe", os: "win32", is_launcher: false }], icon_hash: "2545836bb433906f74f1fa5785a1342e", endsAt: "2026-11-19T01:00:00Z" },
  { id: "1314682894106497096", name: "Delta Force", category: "Tactical Shooter / Team Jade", questTitle: "New Season Aurora", executables: [{ name: "deltaforceclient.exe", os: "win32", is_launcher: false }, { name: "df_garena/deltaforceclient.exe", os: "win32", is_launcher: false }, { name: "win64/deltaforceclient-win64-shipping.exe", os: "win32", is_launcher: false }, { name: "launcher/df_launcher_global.exe", os: "win32", is_launcher: true }, { name: "launcher/df_launcher.exe", os: "win32", is_launcher: true }], icon_hash: "4bdf24b519467ca45422f7337d093ea1", endsAt: "2026-11-20T01:00:00Z" },
  { id: "1124351901702570034", name: "Asphalt Legends", category: "Racing / Gameloft", questTitle: "Asphalt Legends", executables: [{ name: "asphalt 9 legends/asphalt9_steam_x64_rtl.exe", os: "win32", is_launcher: false }], icon_hash: "5ef6801f10b038424d2541b89463df2f", endsAt: "2026-11-19T07:59:00Z" },
  { id: "363445589247131668", name: "Illegal Soccer on Roblox", category: "Metaverse / Roblox Corp", questTitle: "Illegal Soccer", executables: [{ name: "roblox.app", os: "darwin", is_launcher: false }, { name: "robloxplayerbeta.exe", os: "win32", is_launcher: false }, { name: "roblox.exe", os: "win32", is_launcher: false }], icon_hash: "f2b60e350a2097289b3b0b877495e55f", endsAt: "2026-11-26T01:00:00Z" },
  { id: "1461154307171811401", name: "ARKNIGHTS: ENDFIELD", category: "3D RPG / Gryphline", questTitle: "New Operator: Argent Flow", executables: [{ name: "endfield.exe", os: "win32", is_launcher: false }], icon_hash: "a1c43f46f274856e6fb9edc8afda149d", endsAt: "2026-11-25T04:00:00Z" },
  { id: "1565580212664795249", name: "MapleStory Classic World", category: "MMORPG / Nexon America", questTitle: "MapleStory Classic World", executables: [{ name: "maplestory classic world.app", os: "darwin", is_launcher: false }, { name: "maplestorycw/appdata/maplestory.exe", os: "win32", is_launcher: false }, { name: "mscw/maplestory.exe", os: "win32", is_launcher: false }], icon_hash: "fe17ff11b4cb337c3d03185ac8cdd997", endsAt: "2026-11-19T07:59:00Z" },
  { id: "1437509662303059998", name: "Where Winds Meet", category: "Open World Wuxia / NetEase", questTitle: "Anniversary | Claim over $150 in rewards", executables: [{ name: "wwm.exe", os: "win32", is_launcher: false }, { name: "where winds meet.exe", os: "win32", is_launcher: false }], icon_hash: "54b48542501564ce5e9837f7fa3171a5", endsAt: "2026-11-23T07:59:00Z" },
];

function campaignToQuest(row) {
  if (!row) return null;
  let executables = row.executables;
  try {
    executables = typeof row.executables === "string" ? JSON.parse(row.executables) : row.executables;
  } catch {
    executables = [];
  }
  return {
    id: row.id,
    name: row.name,
    category: row.category,
    questTitle: row.quest_title,
    questDurationMinutes: Number(row.quest_duration_minutes) || 15,
    isPopular: Number(row.is_popular) === 1,
    isLiveQuest: Number(row.is_live) === 1,
    questReward: row.quest_reward || "700 Orbs",
    executables: Array.isArray(executables) ? executables : [],
    campaignId: row.id,
    taskType: row.task_type || "desktop",
    source: "edge",
    startsAt: row.starts_at || null,
    endsAt: row.ends_at || null,
    icon_hash: row.icon_hash || "",
    iconUrl: row.icon_url || "",
  };
}

export async function loadCatalog(db) {
  try {
    // Explicit columns and a hard row cap: the public catalog must never let a compromised or
    // runaway table force an unbounded result set through the edge.
    const rows = await db
      .prepare(
        `SELECT id, name, category, quest_title, quest_duration_minutes, quest_reward,
                executables_json AS executables, icon_url, icon_hash, is_popular, is_live,
                task_type, starts_at, ends_at
         FROM catalog_campaigns WHERE is_live = 1 ORDER BY name LIMIT 500`
      )
      .all();
    if ((rows.results || []).length > 0) {
      return rows.results.map(campaignToQuest).filter(Boolean);
    }
  } catch {
    // Fall through to the embedded snapshot.
  }
  return FALLBACK_CAMPAIGNS.map((campaign) =>
    campaignToQuest({
      id: campaign.id,
      name: campaign.name,
      category: campaign.category,
      quest_title: campaign.questTitle,
      quest_duration_minutes: 15,
      quest_reward: "700 Orbs",
      executables: JSON.stringify(campaign.executables),
      icon_url: `https://cdn.discordapp.com/app-icons/${campaign.id}/${campaign.icon_hash}.webp?size=128`,
      icon_hash: campaign.icon_hash,
      is_popular: 1,
      is_live: 1,
      task_type: "desktop",
      starts_at: "",
      ends_at: campaign.endsAt,
    })
  );
}

/**
 * Bind a completion to the server-known campaign rather than the client-supplied game id.
 * A client can vary `gameId` freely, which used to mint a fresh dedup key per request; known
 * live campaigns now collapse to their campaign snowflake, so the daily dedup holds.
 */
export async function resolveCampaignKey(db, gameId) {
  const clean = String(gameId || "").replace(/[^0-9]/g, "");
  try {
    const row = await db.prepare("SELECT id FROM catalog_campaigns WHERE id = ?").bind(clean).first();
    if (row?.id) return row.id;
  } catch {
    // Table read failure falls through to the raw id.
  }
  return clean || "0";
}

/* ------------------------------------------------------------------ */
/* Identity helpers                                                    */
/* ------------------------------------------------------------------ */

export function extractReportFields(payload) {
  const text = `${payload?.title || ""} ${payload?.description || ""}`;
  const applicationId = text.match(/\b\d{17,20}\b/)?.[0] || "";
  const executableName = text.match(/\b[A-Za-z0-9_. -]+\.(?:exe|app)\b/i)?.[0]?.trim() || "";
  return { applicationId, executableName };
}

function escapeDiscordMarkdown(value) {
  return String(value || "").replace(/([\\`*_~|>\[\]()])/g, "\\$1");
}

async function forwardReport(env, payload) {
  const webhook = env.DISCORD_REPORTS_WEBHOOK;
  if (!webhook) return false;

  const title = escapeDiscordMarkdown(cleanText(payload.title, 90) || "Untitled report");
  const description = escapeDiscordMarkdown(cleanText(payload.description, 1500) || "No description provided.");
  const ticket = escapeDiscordMarkdown(cleanText(payload.ticket_id, 40) || "TICKET");
  const contact = escapeDiscordMarkdown(cleanText(payload.contact, 80) || "Anonymous");
  const type = escapeDiscordMarkdown(cleanText(payload.type, 24).toUpperCase() || "REPORT");
  const platform = escapeDiscordMarkdown(`${cleanText(payload.os, 24)}/${cleanText(payload.arch, 24)}`);
  const attachments = Math.max(0, Math.min(3, Number(payload.attachment_count) || 0));

  const response = await fetch(webhook, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    signal: AbortSignal.timeout(5000),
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
            { name: "Screenshots", value: String(attachments), inline: true },
          ],
          footer: { text: "Lunar Core / Cloudflare Edge" },
          timestamp: new Date().toISOString(),
        },
      ],
    }),
  });

  return response.ok;
}

/** Delete any R2 attachment bytes linked to a device before the D1 erasure batch. */
export async function purgeSupportMediaForDevice(db, env, deviceHash) {
  if (!deviceHash) return;
  const bucket = env?.SUPPORT_MEDIA;
  if (!bucket) return;
  try {
    const rows = await db
      .prepare(
        `SELECT a.r2_key FROM support_attachments a
         JOIN support_requests r ON r.ticket_id = a.ticket_id
         WHERE r.device_hash = ? LIMIT 1000`
      )
      .bind(deviceHash)
      .all();
    for (const row of rows.results || []) {
      if (row?.r2_key) await bucket.delete(row.r2_key).catch(() => undefined);
    }
  } catch {
    // The D1 erasure below is authoritative; an orphaned object is handled by the admin purge.
  }
}

export async function insertMember(db, { userId, deviceHash, erasureHash, handle, platform, clientVersion, now }) {
  await db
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
    .bind(userId, deviceHash, erasureHash, handle, handle, platform, clientVersion, now, now, now)
    .run();
}

export async function upsertTelemetryRow(db, { userId, deviceHash, networkHash, subnetHash = "", asn = 0, now }) {
  await db
    .prepare(
      `INSERT INTO telemetry
        (member_id, device_hash, network_hash, subnet_hash, asn, risk_score, flagged, last_event_at, last_event_ts, orbs_1h, orbs_window_start, updated_at)
       VALUES (?, ?, ?, ?, ?, 0, 0, ?, 0, 0, 0, ?)
       ON CONFLICT(member_id) DO UPDATE SET
         device_hash = excluded.device_hash,
         network_hash = excluded.network_hash,
         subnet_hash = CASE WHEN excluded.subnet_hash <> '' THEN excluded.subnet_hash ELSE telemetry.subnet_hash END,
         asn = CASE WHEN excluded.asn > 0 THEN excluded.asn ELSE telemetry.asn END,
         last_event_at = excluded.last_event_at,
         updated_at = excluded.updated_at`
    )
    .bind(userId, deviceHash, networkHash, subnetHash || "", Math.max(0, Math.trunc(Number(asn) || 0)), now, now)
    .run();
}

export async function refreshMemberStats(db, memberId, now) {
  await db
    .prepare(
      `INSERT INTO member_stats
        (member_id, total_quests, total_minutes, total_orbs, active_days, last_completed_at, favorite_game, updated_at)
       SELECT ?, COUNT(*), COALESCE(SUM(duration_minutes),0), COALESCE(SUM(orbs),0),
              COUNT(DISTINCT SUBSTR(completed_at,1,10)), MAX(completed_at),
              COALESCE((SELECT e2.game_name FROM events e2 WHERE e2.member_id = ? GROUP BY e2.game_name ORDER BY COUNT(*) DESC LIMIT 1), 'General Quests'), ?
       FROM events WHERE member_id = ?
       ON CONFLICT(member_id) DO UPDATE SET
         total_quests = excluded.total_quests,
         total_minutes = excluded.total_minutes,
         total_orbs = excluded.total_orbs,
         active_days = excluded.active_days,
         last_completed_at = excluded.last_completed_at,
         favorite_game = excluded.favorite_game,
         updated_at = excluded.updated_at`
    )
    .bind(memberId, memberId, now, memberId)
    .run();
}

export async function bumpDailyStats(db, day, platform, minutes, orbs) {
  await db
    .prepare(
      `INSERT INTO daily_stats (day, platform, quest_count, minutes, orbs)
       VALUES (?, ?, 1, ?, ?)
       ON CONFLICT(day, platform) DO UPDATE SET
         quest_count = daily_stats.quest_count + 1,
         minutes = daily_stats.minutes + excluded.minutes,
         orbs = daily_stats.orbs + excluded.orbs`
    )
    .bind(day, platform, minutes, orbs)
    .run();
}

/* ------------------------------------------------------------------ */
/* Handler                                                             */
/* ------------------------------------------------------------------ */

export async function handlePublicApi(ctx) {
  const { path, request, url, db, env, origin } = ctx;
  const method = request.method;
  const pepper = env.HASH_PEPPER;

  /* ---------------- telemetry: heartbeat / register ---------------- */

  if ((path === "telemetry/heartbeat" || path === "telemetry/register") && method === "POST") {
    const ipHash = ctx.ipHash;
    if (!(await checkRateLimit(db, ipHash, "telemetry_heartbeat", 30, 300))) {
      return jsonResponse({ success: false, error: "Rate limit exceeded." }, 429, origin);
    }
    const payload = ctx.body;
    if (payload?.hasOptedIn !== true) {
      return jsonResponse({ success: false, error: "Explicit consent is required." }, 400, origin);
    }

    const deviceId = cleanText(payload?.deviceId, 128);
    const erasureToken = cleanText(payload?.erasureToken, 128);
    const platform = cleanText(payload?.platform, 32) || "Desktop";
    const clientVersion = cleanText(payload?.clientVersion, 24) || "unknown";

    if (deviceId.length < 16 || erasureToken.length < 16) {
      return jsonResponse({ success: false, error: "Required fields are missing or invalid." }, 400, origin);
    }

    const flags = await getSystemFlags(db);
    if (flags.pauseIngestion) {
      return jsonResponse({ success: false, error: "Telemetry ingestion is paused." }, 503, origin);
    }

    const deviceHash = await sha256Hex(`${deviceId}:${pepper}`);
    const subnetHash = await hashSubnetPrefix(request, env);
    const auth = await authorizeSignedRequest({
      db,
      request,
      env,
      deviceHash,
      clientVersion,
      body: payload,
      rawBody: ctx.rawBody || "",
      registerKey: false,
    });
    if (!auth.ok) {
      return jsonResponse({ success: false, error: auth.error }, auth.status, origin);
    }
    const admission = await admitDevice(db, { ipHash, subnetHash, deviceHash, config: auth.config });
    if (!admission.ok) {
      return jsonResponse({ success: false, error: "Registration temporarily unavailable." }, 429, origin);
    }
    await registerDeviceKey(db, deviceHash, auth.publicKey);
    const erasureHash = await sha256Hex(`${erasureToken}:${pepper}`);
    const networkHash = await hashClientNetwork(request, env);
    const userId = `usr_${deviceHash.slice(0, 24)}`;
    const now = nowIso();

    const telemetryRow = await db.prepare("SELECT hwid_challenge_pending, hwid_hash FROM telemetry WHERE member_id = ?").bind(userId).first();
    if (telemetryRow?.hwid_challenge_pending === 1) {
      const nonce = await getOrCreateHwidChallenge(db, userId);
      return jsonResponse(
        { success: false, hwidChallenge: true, nonce, error: "Security verification challenge required." },
        403,
        origin
      );
    }
    if (telemetryRow?.hwid_hash) {
      const hwidBan = await findActiveHwidBan(db, telemetryRow.hwid_hash);
      if (hwidBan) {
        return jsonResponse({ success: false, error: "Hardware ban active. Machine access suspended." }, 403, origin);
      }
    }

    const ban = await findActiveBan(db, { deviceHash, networkHash });
    if (ban) {
      if (ban.mode === "SHADOW") {
        return jsonResponse({ success: true, message: "Heartbeat recorded.", userId }, 200, origin);
      }
      return jsonResponse({ success: false, error: "Device is banned." }, 403, origin);
    }

    const moderated = await db.prepare("SELECT status FROM moderation WHERE member_id = ?").bind(userId).first();
    if (moderated?.status === "banned") {
      return jsonResponse({ success: false, error: "Runner is suspended." }, 403, origin);
    }

    // Usernames and machine handles are retired. Older clients may still send `username`,
    // `displayName`, `leaderboardOptIn`, or `orbsEarned`; they are accepted and ignored. The
    // stored label is a stable anonymous identifier derived from the salted device hash.
    const anonymousHandle = `runner-${deviceHash.slice(0, 8)}`;
    const existingMember = await db.prepare("SELECT id, handle FROM members WHERE device_hash = ?").bind(deviceHash).first();
    const storedHandle = existingMember?.handle || anonymousHandle;

    await insertMember(db, { userId, deviceHash, erasureHash, handle: storedHandle, platform, clientVersion, now });
    await upsertTelemetryRow(db, { userId, deviceHash, networkHash, now });
    await db
      .prepare(
        `INSERT INTO member_stats (member_id, total_quests, total_minutes, total_orbs, active_days, last_completed_at, favorite_game, updated_at)
         VALUES (?, 0, 0, 0, 0, '', 'General Quests', ?)
         ON CONFLICT(member_id) DO NOTHING`
      )
      .bind(userId, now)
      .run();

    return jsonResponse({ success: true, message: "Heartbeat recorded.", userId, username: storedHandle }, 200, origin);
  }

  /* ---------------- telemetry: quest completion ---------------- */

  if (path === "telemetry/quest-complete" && method === "POST") {
    const ipHash = ctx.ipHash;
    if (!(await checkRateLimit(db, ipHash, "telemetry", 8, 600))) {
      return jsonResponse({ success: false, error: "Rate limit exceeded." }, 429, origin);
    }
    const payload = ctx.body;
    if (payload?.hasOptedIn !== true) {
      return jsonResponse({ success: false, error: "Explicit consent is required." }, 400, origin);
    }

    const deviceId = cleanText(payload?.deviceId, 128);
    const erasureToken = cleanText(payload?.erasureToken, 128);
    const gameName = cleanText(payload?.gameName, 64);
    const gameId = cleanText(payload?.gameId, 24).replace(/[^0-9]/g, "");
    const platform = cleanText(payload?.platform, 32) || "Desktop";
    const clientVersion = cleanText(payload?.clientVersion, 24) || "unknown";
    const requestedMinutes = toInteger(payload?.durationMinutes, 1, 180, 15);

    // Legacy `username` / `orbsEarned` fields are accepted and deliberately ignored.
    if (deviceId.length < 16 || erasureToken.length < 16 || !gameName) {
      return jsonResponse({ success: false, error: "Required public fields are missing." }, 400, origin);
    }

    // Authoritative catalog: the client-supplied reward is never stored.
    const catalog = await resolveCatalogEntry(db, gameId, gameName);
    const questTitle = catalog.questTitle;
    const durationMinutes = catalog.active ? catalog.durationMinutes : requestedMinutes;
    const orbsEarned = catalog.active ? catalog.rewardOrbs : 0;
    const riskCodes = catalog.active ? [] : ["CATALOG_MISMATCH"];

    const deviceHash = await sha256Hex(`${deviceId}:${pepper}`);
    const networkHash = await hashClientNetwork(request, env); // persistent non-rotating ban hash; never plaintext IP
    const subnetHash = await hashSubnetPrefix(request, env);

    // This legacy URL is still reachable, so it must carry the same proof as the canonical
    // v2 route: a signed request and a server-issued, single-use quest session. Without
    // these, it minted an event immediately with no wall-clock and no device key.
    const auth = await authorizeSignedRequest({
      db,
      request,
      env,
      deviceHash,
      clientVersion,
      body: payload,
      rawBody: ctx.rawBody || "",
      registerKey: false,
    });
    if (!auth.ok) {
      return jsonResponse({ success: false, error: auth.error }, auth.status, origin);
    }

    const session = await consumeSession(db, {
      env,
      token: (request.headers.get("x-lq-session") || "").trim(),
      deviceHash,
      questId: catalog.questId,
      campaignKey: catalog.campaignKey,
      config: auth.config,
    });
    if (!session.ok) {
      if (session.code) {
        await recordRiskAttempt(db, {
          userId: `usr_${deviceHash.slice(0, 24)}`,
          deviceHash,
          networkHash,
          risk: session.code === "SESSION_TOO_FAST" ? 80 : 90,
        });
      }
      return jsonResponse(
        {
          success: false,
          error:
            session.status === 428
              ? "A valid quest session is required."
              : "Quest session verification failed.",
        },
        session.status || 400,
        origin
      );
    }

    const admission = await admitDevice(db, { ipHash, subnetHash, deviceHash, config: auth.config });
    if (!admission.ok) {
      return jsonResponse({ success: false, error: "Registration temporarily unavailable." }, 429, origin);
    }
    await registerDeviceKey(db, deviceHash, auth.publicKey);

    const erasureHash = await sha256Hex(`${erasureToken}:${pepper}`);
    const anonymousHandle = `runner-${deviceHash.slice(0, 8)}`;
    const day = nowIso().slice(0, 10);
    const dedupKey = await sha256Hex(`${deviceHash}:${catalog.campaignKey}:${day}`);
    const userId = `usr_${deviceHash.slice(0, 24)}`;
    const now = nowIso();
    const gate = await evaluateIngestion(db, {
      userId,
      deviceHash,
      networkHash,
      handle: anonymousHandle,
      orbsEarned,
      durationMinutes,
      dedupKey,
      campaignKey: catalog.campaignKey,
      riskCodes,
    });
    if (gate.action === "pause") {
      return jsonResponse({ success: false, error: "Telemetry ingestion is paused." }, 503, origin);
    }
    if (gate.action === "shadow" || gate.action === "quarantine") {
      await recordRiskAttempt(db, { userId, deviceHash, networkHash, risk: gate.risk || 100 });
      // Silent success so automated abusers cannot detect enforcement.
      return jsonResponse({ success: true, message: "Quest recorded." }, 200, origin);
    }
    if (gate.action === "reject") {
      await recordRiskAttempt(db, { userId, deviceHash, networkHash, risk: gate.risk });
      return jsonResponse({ success: false, error: "Submission blocked by integrity policy." }, 403, origin);
    }
    const moderated = await db.prepare("SELECT status FROM moderation WHERE member_id = ?").bind(userId).first();
    if (moderated?.status === "banned" || moderated?.status === "quarantined") {
      return jsonResponse({ success: true, message: "Quest recorded." }, 200, origin);
    }

    // Economy integrity: atomic rolling counters keyed by the salted device hash.
    // 1440 min/day, 120 min/hour, 48 events/day, and 50000 orbs/day are hard physical ceilings.
    const deviceWithinBudget =
      (await checkWeightedLimit(db, deviceHash, "dev_events_1h", 1, 10, 3600)) &&
      (await checkWeightedLimit(db, deviceHash, "dev_events_24h", 1, 48, 86400)) &&
      (await checkWeightedLimit(db, deviceHash, "dev_minutes_1h", durationMinutes, 120, 3600)) &&
      (await checkWeightedLimit(db, deviceHash, "dev_minutes_24h", durationMinutes, 1440, 86400)) &&
      (await checkWeightedLimit(db, deviceHash, "dev_orbs_24h", orbsEarned, 50000, 86400));
    if (!deviceWithinBudget) {
      await addAbuseFlag(db, {
        userId,
        deviceHash,
        networkHash,
        kind: "economy-cap",
        detail: `device ceiling reached (orbs=${orbsEarned} minutes=${durationMinutes})`,
        risk: 90,
      });
      await recordRiskAttempt(db, { userId, deviceHash, networkHash, risk: 90 });
      return jsonResponse({ success: false, error: "Submission exceeds daily integrity limits." }, 429, origin);
    }

    // Per-network ceilings shared by every identity behind the same host.
    const networkWithinBudget =
      (await checkWeightedLimit(db, networkHash, "net_events_1h", 1, 24, 3600)) &&
      (await checkWeightedLimit(db, networkHash, "net_events_24h", 1, 240, 86400)) &&
      (await checkWeightedLimit(db, networkHash, "net_orbs_24h", orbsEarned, 120_000, 86400)) &&
      (await checkWeightedLimit(db, networkHash, "net_minutes_24h", durationMinutes, 3600, 86400));
    if (!networkWithinBudget) {
      await addAbuseFlag(db, {
        userId,
        deviceHash,
        networkHash,
        kind: "network-cap",
        detail: `network ceiling reached (orbs=${orbsEarned} minutes=${durationMinutes})`,
        risk: 90,
      });
      await recordRiskAttempt(db, { userId, deviceHash, networkHash, risk: 90 });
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
               display_name = excluded.display_name,
               platform = excluded.platform,
               client_version = excluded.client_version,
               last_active_at = excluded.last_active_at`
          )
          .bind(userId, deviceHash, erasureHash, anonymousHandle, anonymousHandle, platform, clientVersion, now, now, now),
        db
          .prepare(
            `INSERT INTO events
              (id, member_id, campaign_id, game_id, game_name, quest_title, method, duration_minutes, orbs, completed_at, dedup_key)
             VALUES (?, ?, ?, ?, ?, ?, 'desktop', ?, ?, ?, ?)`
          )
          .bind(`evt_${crypto.randomUUID()}`, userId, catalog.campaignKey, gameId || "0", gameName, questTitle, durationMinutes, orbsEarned, now, dedupKey),
        db
          .prepare(
            `INSERT INTO quest_completions (device_hash, campaign_key, member_id, quest_id, completed_at)
             VALUES (?, ?, ?, ?, ?)`
          )
          .bind(deviceHash, catalog.campaignKey, userId, catalog.questId, now),
      ]);
    } catch {
      return jsonResponse({ success: false, error: "Duplicate completion already recorded." }, 409, origin);
    }

    await refreshMemberStats(db, userId, now);
    await bumpDailyStats(db, day, platform, durationMinutes, orbsEarned);
    await commitTelemetry(db, { userId, deviceHash, networkHash, risk: gate.risk, telemetry: gate.telemetry });

    // Internal risk scoring is an enforcement signal. Returning it to the caller lets an
    // attacker binary-search the thresholds, so the public response stays neutral.
    return jsonResponse({ success: true, message: "Quest recorded." }, 201, origin);
  }

  /* ---------------- telemetry: HWID challenge acknowledgment ---------------- */

  if (path === "telemetry/hwid-ack" && method === "POST") {
    const ipHash = ctx.ipHash;
    if (!(await checkRateLimit(db, ipHash, "hwid_ack", 10, 600))) {
      return jsonResponse({ success: false, error: "Rate limit exceeded." }, 429, origin);
    }
    const payload = ctx.body;
    const deviceId = cleanText(payload?.deviceId, 128);
    const hwidHash = cleanText(payload?.hwidHash, 128);
    const challengeNonce = cleanText(payload?.nonce, 64);
    const clientVersion = cleanText(payload?.clientVersion, 24);

    // A hardware hash is always lowercase SHA-256 hex. Anything else is junk that would
    // pollute the ban table and could never match a real machine.
    if (deviceId.length < 16 || !/^[a-f0-9]{64}$/.test(hwidHash) || !challengeNonce) {
      return jsonResponse({ success: false, error: "Invalid challenge acknowledgment." }, 400, origin);
    }

    const deviceHash = await sha256Hex(`${deviceId}:${pepper}`);
    const userId = `usr_${deviceHash.slice(0, 24)}`;
    const now = nowIso();

    // The ack is only honored while an administrator-issued HWID challenge is pending for
    // this member. Without this gate the endpoint was an unauthenticated ban oracle: anyone
    // who learned a deviceId could lock that member's hardware and leaderboard record.
    const challenge = await db.prepare("SELECT hwid_challenge_pending FROM telemetry WHERE member_id = ?").bind(userId).first();
    if (challenge?.hwid_challenge_pending !== 1) {
      return jsonResponse({ success: false, error: "No hardware verification is pending." }, 403, origin);
    }

    // The caller must own the registered device key and echo the server-issued, single-use
    // nonce. Knowing a device id is no longer enough to burn someone else's hardware.
    const auth = await authorizeSignedRequest({
      db,
      request,
      env,
      deviceHash,
      clientVersion,
      body: payload,
      rawBody: ctx.rawBody || "",
      registerKey: false,
    });
    if (!auth.ok) {
      return jsonResponse({ success: false, error: auth.error }, auth.status, origin);
    }

    const issued = await db
      .prepare("SELECT nonce FROM hwid_challenges WHERE member_id = ?")
      .bind(userId)
      .first();
    if (!issued?.nonce || !timingSafeEqual(String(issued.nonce), challengeNonce)) {
      return jsonResponse({ success: false, error: "Hardware verification challenge is invalid." }, 403, origin);
    }
    const consumed = await db
      .prepare("DELETE FROM hwid_challenges WHERE member_id = ? AND nonce = ? RETURNING nonce")
      .bind(userId, challengeNonce)
      .first();
    if (!consumed) {
      return jsonResponse({ success: false, error: "Hardware verification challenge was already used." }, 403, origin);
    }

    await db
      .prepare("UPDATE telemetry SET hwid_hash = ?, hwid_challenge_pending = 0, updated_at = ? WHERE member_id = ?")
      .bind(hwidHash, now, userId)
      .run();

    await db
      .prepare(
        `INSERT INTO bans (id, member_id, device_hash, network_hash, hwid_hash, mode, reason, expires_at, active, created_by, created_at)
         VALUES (?, ?, ?, '', ?, 'HWID_ACTIVE', 'Hardware ban enforced', '', 1, 'system', ?)`
      )
      .bind(`ban_${crypto.randomUUID().slice(0, 16)}`, userId, deviceHash, hwidHash, now)
      .run();

    await db
      .prepare(
        `INSERT INTO moderation (member_id, status, reason, updated_at) VALUES (?, 'banned', 'Hardware banned', ?)
         ON CONFLICT(member_id) DO UPDATE SET status = 'banned', reason = 'Hardware banned', updated_at = excluded.updated_at`
      )
      .bind(userId, now)
      .run();

    return jsonResponse({ success: true, banned: true, message: "Hardware ban locked." }, 200, origin);
  }

  /* ---------------- telemetry: ban oracle (rate-limited) ---------------- */

  if (path === "telemetry/check-ban" && method === "POST") {
    const ipHash = ctx.ipHash;
    if (!(await checkRateLimit(db, ipHash, "check_ban", 30, 60))) {
      return jsonResponse({ success: false, error: "Too many checks." }, 429, origin);
    }
    const payload = ctx.body;
    const deviceId = cleanText(payload?.deviceId, 128);
    const hwidHash = cleanText(payload?.hwidHash, 128);
    const deviceHash = deviceId ? await sha256Hex(`${deviceId}:${pepper}`) : "";

    if (hwidHash) {
      const hwidBan = await findActiveHwidBan(db, hwidHash);
      if (hwidBan) return jsonResponse({ banned: true, reason: "Hardware ban active." }, 200, origin);
    }
    if (deviceHash) {
      const deviceBan = await db.prepare("SELECT id, mode FROM bans WHERE device_hash = ? AND active = 1").bind(deviceHash).first();
      if (deviceBan && deviceBan.mode !== "SHADOW") {
        return jsonResponse({ banned: true, reason: "Device ban active." }, 200, origin);
      }
    }
    return jsonResponse({ banned: false }, 200, origin);
  }

  /* ---------------- GDPR erasure + access ---------------- */

  if (path === "user/delete" && method === "POST") {
    const ipHash = ctx.ipHash;
    if (!(await checkRateLimit(db, ipHash, "user_delete", 5, 3600))) {
      return jsonResponse({ success: false, error: "Too many erasure attempts. Try again later." }, 429, origin);
    }
    const payload = ctx.body;
    const deviceId = cleanText(payload?.deviceId, 128);
    const erasureToken = cleanText(payload?.erasureToken, 128);
    if (deviceId.length < 16) {
      return jsonResponse({ success: false, error: "Device identifier required." }, 400, origin);
    }

    const deviceHash = await sha256Hex(`${deviceId}:${pepper}`);
    const member = await db.prepare("SELECT id, erasure_hash FROM members WHERE device_hash = ?").bind(deviceHash).first();

    if (!member?.id) {
      return jsonResponse({ ok: false, success: false, error: "No public record found matching that identifier." }, 404, origin);
    }

    // Grief shield: a record that stored an erasure hash can only be purged by presenting the
    // matching token. Legacy rows without a hash fall back to the device identifier.
    if (member.erasure_hash) {
      const provided = erasureToken ? await sha256Hex(`${erasureToken}:${pepper}`) : "";
      if (!provided || !timingSafeEqual(provided, String(member.erasure_hash))) {
        return jsonResponse({ ok: false, success: false, error: "Erasure token invalid." }, 403, origin);
      }
    }

    await purgeSupportMediaForDevice(db, env, deviceHash);
    await eraseMember(db, member.id, deviceHash);
    await recordAudit(db, request, { action: "member.self_erase", target: member.id, detail: "user-initiated erasure", ipHash });

    return jsonResponse({ ok: true, success: true, deleted: true, deletedRows: 1, message: "Public record erased." }, 200, origin);
  }

  if (path === "user/logs" && method === "GET") {
    return jsonResponse(
      { success: false, error: "Use POST for access requests. Credentials are never accepted in a URL." },
      405,
      origin,
      { Allow: "POST" }
    );
  }

  if (path === "user/logs" && method === "POST") {
    const ipHash = ctx.ipHash;
    if (!(await checkRateLimit(db, ipHash, "user_logs", 20, 3600))) {
      return jsonResponse({ success: false, error: "Too many access requests. Try again later." }, 429, origin);
    }

    const payload = ctx.body;
    const deviceId = cleanText(payload?.deviceId, 128);
    const erasureToken = cleanText(payload?.token || payload?.erasureToken, 128);
    if (deviceId.length < 16 || erasureToken.length < 16) {
      return jsonResponse({ success: false, error: "Device identifier and erasure token required." }, 400, origin);
    }

    const deviceHash = await sha256Hex(`${deviceId}:${pepper}`);
    const provided = await sha256Hex(`${erasureToken}:${pepper}`);
    const member = await db
      .prepare(
        `SELECT m.id, m.erasure_hash, m.display_name, m.platform, m.client_version, m.opt_in_at, m.last_active_at,
                COALESCE(s.total_quests,0) AS total_quests, COALESCE(s.total_minutes,0) AS total_minutes,
                COALESCE(s.total_orbs,0) AS total_orbs, COALESCE(s.favorite_game,'General Quests') AS favorite_game
         FROM members m LEFT JOIN member_stats s ON s.member_id = m.id WHERE m.device_hash = ?`
      )
      .bind(deviceHash)
      .first();

    if (!member?.id) {
      return jsonResponse({ success: false, error: "Record not found." }, 404, origin);
    }
    if (!member.erasure_hash || !timingSafeEqual(provided, String(member.erasure_hash))) {
      return jsonResponse({ success: false, error: "Erasure token invalid." }, 403, origin);
    }

    const events = await db
      .prepare(
        `SELECT game_id, game_name, quest_title, duration_minutes, orbs AS orbs_earned, completed_at
         FROM events WHERE member_id = ? ORDER BY completed_at DESC LIMIT 500`
      )
      .bind(member.id)
      .all();

    return jsonResponse(
      {
        success: true,
        profile: {
          deviceLabel: `device-${String(member.id).replace(/^usr_/, "").slice(0, 8)}`,
          platform: member.platform,
          clientVersion: member.client_version,
          totalQuests: member.total_quests,
          totalMinutes: member.total_minutes,
          totalOrbs: member.total_orbs,
          favoriteGame: member.favorite_game,
          lastActiveAt: member.last_active_at,
        },
        events: events.results || [],
      },
      200,
      origin,
      { "Cache-Control": "no-store" }
    );
  }

  /* ---------------- catalog + legal + reports ---------------- */

  if (path === "active-quests" && method === "GET") {
    const quests = await loadCatalog(db);
    return jsonResponse(quests, 200, origin, { "Cache-Control": "public, max-age=300" });
  }

  if (path === "legal" && method === "GET") {
    return jsonResponse(
      {
        success: true,
        service: "LunarQuest anonymous quest telemetry",
        lawfulBasis: "Anonymized operational metrics; no username, handle, or identity is stored",
        defaultState: "Anonymous device hash only; no account identity is collected",
        dataStored: ["salted device hash", "platform category", "quest name", "duration", "orbs", "timestamps"],
        dataRejected: ["Discord tokens", "passwords", "email addresses", "raw IP addresses", "Discord snowflake IDs"],
        erasure: "POST /api/user/delete with the original device identifier and erasure token",
        access: "POST /api/user/logs with deviceId and token in the JSON body",
        transparency: "No usernames, handles, Discord tokens, or raw addresses are collected",
      },
      200,
      origin
    );
  }

  if (path === "support/challenge" && method === "GET") {
    const ipHash = ctx.ipHash;
    if (!(await checkRateLimit(db, ipHash, "support_challenge", 30, 3600))) {
      return jsonResponse({ success: false, error: "Rate limit exceeded." }, 429, origin);
    }
    const challenge = await issuePowChallenge(env.HASH_PEPPER);
    return jsonResponse({ success: true, ...challenge }, 200, origin);
  }

  if (path === "reports" && method === "POST") {
    const ipHash = ctx.ipHash;
    if (!(await checkRateLimit(db, ipHash, "reports", 5, 3600))) {
      return jsonResponse({ success: false, error: "Rate limit exceeded." }, 429, origin);
    }
    const supportFlags = await getSystemFlags(db);
    if (supportFlags.pauseSupport) {
      return jsonResponse({ success: false, error: "Support submissions are paused." }, 503, origin);
    }
    const networkBanHash = await hashClientNetwork(request, env);
    const supportBan = await findActiveBan(db, { deviceHash: "", networkHash: networkBanHash });
    if (supportBan) {
      if (supportBan.mode === "SHADOW") {
        return jsonResponse({ success: true, ticketId: "LQ-SHADOW", delivered: false, message: "Report queued." }, 202, origin);
      }
      return jsonResponse({ success: false, error: "Submission blocked." }, 403, origin);
    }

    const payload = ctx.body;
    const requestedAttachments = Array.isArray(payload?.attachments) ? payload.attachments : [];
    const uploadsRequested = requestedAttachments.length > 0;

    // Independent breaker: text tickets keep flowing while screenshot storage is halted.
    if (uploadsRequested && supportFlags.disableSupportUploads) {
      return jsonResponse(
        { success: false, error: "Screenshot uploads are temporarily disabled. Submit the report without images." },
        503,
        origin
      );
    }

    // Unauthenticated write gate. Every support ticket — text or with screenshots — must carry
    // either a Turnstile token (when the deployment configures a secret) or a solved SHA-256
    // proof-of-work challenge. This is what stops a distributed flood from turning the report
    // queue into a D1/R2 bill; it fails closed when neither proof is present.
    let verified = false;
    if (env.TURNSTILE_SECRET) {
      verified = await verifyTurnstile(env.TURNSTILE_SECRET, payload?.turnstileToken, getClientIp(request));
    } else if (payload?.pow && typeof payload.pow === "object") {
      verified = await verifyPow(env.HASH_PEPPER, payload.pow.challenge, payload.pow.solution);
      if (verified) {
        const withinGlobalPow = await checkWeightedLimit(
          db,
          "global",
          "support_pow",
          1,
          GLOBAL_SUPPORT_POW_PER_DAY,
          86400
        );
        if (!withinGlobalPow) {
          return jsonResponse(
            { success: false, error: "Support verification capacity is temporarily exhausted." },
            503,
            origin
          );
        }
        verified = await consumePowChallenge(db, payload.pow.challenge, ipHash);
      }
    }
    if (!verified) {
      return jsonResponse(
        { success: false, error: "Proof-of-work verification failed. Refresh and try again." },
        403,
        origin
      );
    }

    const withinGlobalTicket = await checkWeightedLimit(
      db,
      "global",
      "support_tickets",
      1,
      GLOBAL_SUPPORT_TICKETS_PER_DAY,
      86400
    );
    if (!withinGlobalTicket) {
      return jsonResponse(
        { success: false, error: "Support queue is at capacity. Try again later." },
        503,
        origin
      );
    }

    const now = nowIso();
    const id = `sup_${crypto.randomUUID()}`;
    const ticketId = `LQ-${Date.now().toString(36).toUpperCase()}-${crypto.randomUUID().slice(0, 4).toUpperCase()}`;
    const type = payload?.type === "game_request" ? "game_request" : "bug_report";
    const title = cleanText(payload?.title, 90) || "Untitled report";
    const description = cleanText(payload?.description, 1500) || "No description provided.";
    const contact = cleanText(payload?.contact, 80);
    const platform = cleanText(payload?.os, 24) || "unknown";
    const arch = cleanText(payload?.arch, 24) || "unknown";
    const clientVersion = cleanText(payload?.version, 24) || "";
    const releaseChannel = cleanText(payload?.channel, 16) === "beta" ? "beta" : "stable";
    const diagnosticsJson = sanitizeDiagnostics(payload?.diagnostics);
    const reportDeviceId = cleanText(payload?.deviceId, 128);
    const supportDeviceHash =
      reportDeviceId.length >= 16 ? await sha256Hex(`${reportDeviceId}:${pepper}`) : "";
    const { applicationId, executableName } = extractReportFields(payload);

    // Anti-flood: one report per reporter address per target per 24h. The target is bound
    // into the rate key, never interpolated into SQL. Run before attachment validation so a
    // duplicate never burns the hourly screenshot budget.
    const target = cleanText(applicationId || executableName || title, 64) || "general";
    if (!(await checkRateLimit(db, ipHash, `report_target:${target}`, 1, 86400))) {
      return jsonResponse(
        { success: true, ticketId: "LQ-DUPLICATE", delivered: false, message: "Report already queued." },
        202,
        origin
      );
    }

    // ---- zero-trust attachment validation (before any write) ----
    const rawAttachments = requestedAttachments;
    if (rawAttachments.length > MAX_ATTACHMENTS_PER_TICKET) {
      return jsonResponse(
        { success: false, error: `At most ${MAX_ATTACHMENTS_PER_TICKET} screenshots per ticket.` },
        400,
        origin
      );
    }
    const prepared = [];
    let totalBytes = 0;
    for (const item of rawAttachments) {
      if (!item || typeof item !== "object") {
        return jsonResponse({ success: false, error: "Invalid attachment payload." }, 400, origin);
      }
      const decoded = decodeBase64Strict(item.data, MAX_ATTACHMENT_BYTES);
      if (decoded.error) {
        return jsonResponse({ success: false, error: `Attachment rejected: ${decoded.error}.` }, 400, origin);
      }
      const mime = sniffImageType(decoded.bytes);
      if (!mime) {
        return jsonResponse(
          { success: false, error: "Only PNG, JPEG, or WebP screenshots are accepted." },
          400,
          origin
        );
      }
      totalBytes += decoded.length;
      if (totalBytes > MAX_TOTAL_ATTACHMENT_BYTES) {
        return jsonResponse({ success: false, error: "Screenshots exceed the 4.5 MB total limit." }, 413, origin);
      }
      prepared.push({
        bytes: decoded.bytes,
        mime,
        name: sanitizeAttachmentName(item.name, mime),
        width: toInteger(item.width, 0, 20000, 0),
        height: toInteger(item.height, 0, 20000, 0),
        sha256: await sha256Bytes(decoded.bytes),
      });
    }
    if (prepared.length > 0) {
      // Deployment-wide breakers run first: a distributed flood must be stopped before any
      // R2 object or attachment row exists, not after the bill has already been incurred.
      const withinGlobalCount = await checkWeightedLimit(
        db,
        "global",
        "support_media_uploads",
        prepared.length,
        GLOBAL_ATTACHMENT_UPLOADS_PER_DAY,
        86400
      );
      const withinGlobalBytes = await checkWeightedLimit(
        db,
        "global",
        "support_media_bytes",
        totalBytes,
        GLOBAL_ATTACHMENT_BYTES_PER_DAY,
        86400
      );
      if (!withinGlobalCount || !withinGlobalBytes) {
        return jsonResponse(
          { success: false, error: "Screenshot storage is at capacity. Submit the report without images." },
          503,
          origin
        );
      }
      const withinUploadBudget = await checkWeightedLimit(
        db,
        ipHash,
        "support_attachments",
        prepared.length,
        ATTACHMENT_UPLOAD_LIMIT_PER_HOUR,
        3600
      );
      if (!withinUploadBudget) {
        return jsonResponse(
          { success: false, error: `Screenshot upload limit reached (${ATTACHMENT_UPLOAD_LIMIT_PER_HOUR} per hour).` },
          429,
          origin
        );
      }
    }

    try {
      await db
        .prepare(
          `INSERT INTO support_requests
            (id, ticket_id, type, title, description, contact, platform, arch, application_id, executable_name,
             diagnostics_json, client_version, release_channel, device_hash, status, created_at, updated_at)
           VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 'open', ?, ?)`
        )
        .bind(
          id,
          ticketId,
          type,
          title,
          description,
          contact,
          platform,
          arch,
          applicationId,
          executableName,
          diagnosticsJson,
          clientVersion,
          releaseChannel,
          supportDeviceHash,
          now,
          now
        )
        .run();
    } catch {
      return jsonResponse({ success: false, error: "Support queue is temporarily unavailable." }, 503, origin);
    }

    // ---- store media (best-effort, bounded failure) ----
    let storedAttachments = 0;
    const mediaProblems = [];
    if (prepared.length > 0) {
      const bucket = env.SUPPORT_MEDIA;
      if (!bucket) {
        mediaProblems.push("storage_unconfigured");
      } else {
        for (const attachment of prepared) {
          const attachmentId = `att_${crypto.randomUUID()}`;
          const key = attachmentStorageKey(ticketId, attachmentId, attachment.mime);
          try {
            await bucket.put(key, attachment.bytes, {
              httpMetadata: { contentType: attachment.mime, cacheControl: "private, max-age=300" },
            });
            await db
              .prepare(
                `INSERT INTO support_attachments
                   (id, ticket_id, r2_key, file_name, mime_type, byte_size, width, height, sha256, created_at)
                 VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`
              )
              .bind(
                attachmentId,
                ticketId,
                key,
                attachment.name,
                attachment.mime,
                attachment.bytes.length,
                attachment.width,
                attachment.height,
                attachment.sha256,
                now
              )
              .run();
            storedAttachments += 1;
          } catch {
            mediaProblems.push("store_failed");
            await bucket.delete(key).catch(() => undefined);
          }
        }
      }
    }

    const delivered = await forwardReport(env, { ...payload, attachment_count: storedAttachments }).catch(() => false);
    return jsonResponse(
      {
        success: true,
        ticketId,
        delivered,
        attachments: storedAttachments,
        attachmentWarning:
          prepared.length > 0 && storedAttachments < prepared.length
            ? "Some screenshots could not be stored, but the report was saved."
            : undefined,
        message: "Report queued.",
      },
      202,
      origin
    );
  }

  return null;
}

export { SUPPORT_STATUSES };
export const __publicClientIp = getClientIp;
