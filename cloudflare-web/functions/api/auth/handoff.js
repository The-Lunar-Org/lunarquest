/**
 * Unified Desktop Handoff, Account Re-Binding, Ban Inheritance, and Inactive Reclamation.
 * Transport handoff codes strictly via `X-LQ-Handoff` header.
 */

import {
  jsonResponse,
  readReleaseConfig,
  sha256Hex,
  nowIso,
  checkRateLimit,
  evaluateSignatureHeaders,
  getAllowedOrigin,
} from "../../lib/core.js";

/** Prune expired or consumed challenges automatically. */
export async function pruneExpiredChallenges(db) {
  try {
    const nowSec = Math.floor(Date.now() / 1000);
    await db.prepare("DELETE FROM auth_challenges WHERE expires_at < ? OR consumed = 1").bind(nowSec).run();
  } catch {}
}

/** 60-day handle reclamation for abandoned, unlinked accounts. */
export async function reclaimInactiveHandles(db) {
  try {
    const sixtyDaysAgo = new Date(Date.now() - 60 * 86400 * 1000).toISOString();
    const query = `
      SELECT m.id, m.handle, m.device_hash
      FROM members m
      WHERE m.handle <> ''
        AND m.handle NOT LIKE 'reclaimed_%'
        AND m.status <> 'protected'
        AND (
          (m.last_active_at <> '' AND m.last_active_at < ?)
          OR (m.last_active_at = '' AND m.created_at <> '' AND m.created_at < ?)
        )
        AND NOT EXISTS (
          SELECT 1 FROM identity_links l WHERE l.device_hash = m.device_hash
        )
        AND NOT EXISTS (
          SELECT 1 FROM bans b WHERE b.active = 1 AND (b.member_id = m.id OR b.device_hash = m.device_hash)
        )
        AND NOT EXISTS (
          SELECT 1 FROM events e WHERE e.member_id = m.id AND e.completed_at >= ?
        )
    `;
    const candidates = await db.prepare(query).bind(sixtyDaysAgo, sixtyDaysAgo, sixtyDaysAgo).all();
    let reclaimedCount = 0;
    for (const row of candidates.results || []) {
      const shortHash = (await sha256Hex(`${row.id}:${row.handle}`)).slice(0, 8);
      let reclaimedHandle = `reclaimed_${shortHash}`;
      // Prevent unique constraint collision on members.handle
      let collision = await db.prepare("SELECT 1 FROM members WHERE handle = ? COLLATE NOCASE AND id <> ?").bind(reclaimedHandle, row.id).first();
      let attempt = 0;
      while (collision && attempt < 5) {
        attempt++;
        const altHash = (await sha256Hex(`${row.id}:${row.handle}:${attempt}`)).slice(0, 8);
        reclaimedHandle = `reclaimed_${altHash}`;
        collision = await db.prepare("SELECT 1 FROM members WHERE handle = ? COLLATE NOCASE AND id <> ?").bind(reclaimedHandle, row.id).first();
      }
      await db.prepare("UPDATE members SET handle = ?, display_name = ? WHERE id = ?")
        .bind(reclaimedHandle, reclaimedHandle, row.id)
        .run();
      reclaimedCount++;
    }
    return reclaimedCount;
  } catch {
    return 0;
  }
}

export async function handleHandoffAuth({ path, request, url, db, env, origin, ipHash, body, rawBody }) {
  const allowed = getAllowedOrigin(origin) || origin;

  // Prune expired challenges opportunistically
  await pruneExpiredChallenges(db);

  /* ---------------- 1. Status of Linked Providers ---------------- */
  if (path === "auth/status" && request.method === "GET") {
    const rateLimitOk = await checkRateLimit(db, ipHash, "auth_status", 60, 600);
    if (!rateLimitOk) {
      return jsonResponse({ success: false, error: "Rate limit exceeded. Please wait 10 minutes." }, 429, allowed);
    }
    let deviceHash = url.searchParams.get("deviceHash") || "";
    const pubkey = url.searchParams.get("pubkey") || "";
    if (deviceHash && !/^[0-9a-f]{64}$/i.test(deviceHash)) {
      deviceHash = await sha256Hex(`${deviceHash}:${env.HASH_PEPPER}`);
    }
    let keyHash = "";
    if (pubkey) {
      keyHash = await sha256Hex(`key:${pubkey}:${env.HASH_PEPPER}`);
    }
    if (!deviceHash && keyHash) {
      deviceHash = keyHash;
    }
    if (!deviceHash) {
      return jsonResponse({ success: false, error: "deviceHash required." }, 400, allowed);
    }
    const links = await db.prepare(
      "SELECT provider, subject_hash FROM identity_links WHERE device_hash = ? OR (device_hash = ? AND ? <> '')"
    ).bind(deviceHash, keyHash, keyHash).all();
    const providers = (links.results || []).map((r) => r.provider);

    const member = await db.prepare("SELECT handle, display_name FROM members WHERE device_hash = ?").bind(deviceHash).first();
    let accountHandle = member?.handle || "";
    let accountDisplayName = member?.display_name || "";

    // If current machine has a default/temporary handle (e.g. starts with lunar- or empty),
    // check if any linked identity provider has an established handle from another linked device
    if (!accountHandle || accountHandle.startsWith("lunar-")) {
      for (const link of links.results || []) {
        if (link.subject_hash) {
          const siblingLinks = await db.prepare(
            "SELECT device_hash FROM identity_links WHERE provider = ? AND subject_hash = ? AND device_hash <> ?"
          ).bind(link.provider, link.subject_hash, deviceHash).all();
          for (const sib of siblingLinks.results || []) {
            const sibMember = await db.prepare(
              "SELECT handle, display_name FROM members WHERE device_hash = ?"
            ).bind(sib.device_hash).first();
            if (sibMember?.handle && !sibMember.handle.startsWith("lunar-")) {
              accountHandle = sibMember.handle;
              accountDisplayName = sibMember.display_name || sibMember.handle;
              await db.prepare(
                "UPDATE members SET handle = ?, display_name = ? WHERE device_hash = ?"
              ).bind(accountHandle, accountDisplayName, deviceHash).run();
              break;
            }
          }
          if (accountHandle && !accountHandle.startsWith("lunar-")) break;
        }
      }
    }

    return jsonResponse({
      success: true,
      passkey: providers.includes("passkey"),
      steam: providers.includes("steam"),
      google: providers.includes("google"),
      count: providers.length,
      handle: accountHandle || undefined,
      displayName: accountDisplayName || undefined,
    }, 200, allowed);
  }

  /* ---------------- 2. Unlink a Provider ---------------- */
  if (path === "auth/unlink" && request.method === "POST") {
    const rateLimitOk = await checkRateLimit(db, ipHash, "auth", 10, 600);
    if (!rateLimitOk) {
      return jsonResponse({ success: false, error: "Rate limit exceeded. Please wait 10 minutes." }, 429, allowed);
    }
    const bodySha = await sha256Hex(typeof rawBody === "string" && rawBody.length > 0 ? rawBody : JSON.stringify(body || {}));
    const proof = await evaluateSignatureHeaders(request, bodySha);
    if (!proof.present || !proof.ok) {
      return jsonResponse({ success: false, error: "Valid desktop signature proof required." }, 401, allowed);
    }

    const deviceId = body?.deviceId || "";
    const deviceHash = deviceId
      ? await sha256Hex(`${deviceId}:${env.HASH_PEPPER}`)
      : await sha256Hex(`key:${proof.publicKey}:${env.HASH_PEPPER}`);
    const keyHash = proof.publicKey ? await sha256Hex(`key:${proof.publicKey}:${env.HASH_PEPPER}`) : "";

    const provider = body?.provider || "";
    if (!["passkey", "steam", "google"].includes(provider)) {
      return jsonResponse({ success: false, error: "Invalid provider." }, 400, allowed);
    }

    await db.prepare(
      "DELETE FROM identity_links WHERE (device_hash = ? OR (device_hash = ? AND ? <> '')) AND provider = ?"
    ).bind(deviceHash, keyHash, keyHash, provider).run();

    return jsonResponse({ success: true, unlinked: provider }, 200, allowed);
  }

  /* ---------------- 3. Claim Handoff Code & Rebind Account ---------------- */
  if (path === "auth/handoff/claim" && request.method === "POST") {
    const rateLimitOk = await checkRateLimit(db, ipHash, "auth", 10, 600);
    if (!rateLimitOk) {
      return jsonResponse({ success: false, error: "Rate limit exceeded. Please wait 10 minutes." }, 429, allowed);
    }
    // Extract handoff code STRICTLY from X-LQ-Handoff header (protect core credential shield)
    const handoffCode = (request.headers.get("x-lq-handoff") || "").trim().toUpperCase();
    if (!handoffCode || handoffCode.length < 6 || handoffCode.length > 32) {
      return jsonResponse({ success: false, error: "X-LQ-Handoff header required." }, 400, allowed);
    }

    // Authenticated by new desktop install's Ed25519 signature proof
    const bodySha = await sha256Hex(typeof rawBody === "string" && rawBody.length > 0 ? rawBody : JSON.stringify(body || {}));
    const proof = await evaluateSignatureHeaders(request, bodySha);
    if (!proof.present || !proof.ok) {
      return jsonResponse({ success: false, error: "Valid desktop Ed25519 signature required." }, 401, allowed);
    }

    const newDeviceId = body?.deviceId || "";
    if (!newDeviceId) {
      return jsonResponse({ success: false, error: "deviceId required in request payload." }, 400, allowed);
    }
    const newDeviceHash = await sha256Hex(`${newDeviceId}:${env.HASH_PEPPER}`);

    // Verify and atomically burn handoff code
    const handoffHash = await sha256Hex(handoffCode);
    const nowSec = Math.floor(Date.now() / 1000);

    const challenge = await db.prepare(
      "SELECT * FROM auth_challenges WHERE id = ? AND kind = 'desktop_handoff' AND consumed = 0 AND expires_at >= ?"
    ).bind(handoffHash, nowSec).first();

    if (!challenge) {
      return jsonResponse({ success: false, error: "Invalid, expired, or consumed handoff code." }, 401, allowed);
    }

    // Atomically burn handoff challenge
    await db.prepare("UPDATE auth_challenges SET consumed = 1 WHERE id = ?").bind(handoffHash).run();

    let payload;
    try {
      payload = JSON.parse(challenge.payload_json);
    } catch {
      payload = {};
    }

    const targetDeviceHash = payload.targetDeviceHash || challenge.device_hash;
    if (!targetDeviceHash) {
      return jsonResponse({ success: false, error: "Target account identity not found in challenge." }, 400, allowed);
    }

    // Lookup original account profile
    let originalMember = await db.prepare(
      "SELECT * FROM members WHERE device_hash = ?"
    ).bind(targetDeviceHash).first();

    if (!originalMember) {
      // Check if identity_links exist for targetDeviceHash
      const hasLinks = await db.prepare(
        "SELECT id FROM identity_links WHERE device_hash = ?"
      ).bind(targetDeviceHash).first();

      if (!hasLinks) {
        return jsonResponse({ success: false, error: "Account profile associated with identity was not found." }, 404, allowed);
      }

      // Provision member row for the recovered account
      const publicId = `usr_${targetDeviceHash.slice(0, 24)}`;
      const defaultHandle = `lunar-${targetDeviceHash.slice(0, 4)}`;
      const now = nowIso();
      await db.prepare(
        `INSERT INTO members (id, device_hash, erasure_hash, handle, display_name, platform, client_version, status, opt_in_at, last_active_at, created_at)
         VALUES (?, ?, '', ?, ?, 'Desktop', 'unknown', 'active', ?, ?, ?)
         ON CONFLICT(device_hash) DO NOTHING`
      ).bind(publicId, targetDeviceHash, defaultHandle, defaultHandle, now, now, now).run();

      originalMember = await db.prepare("SELECT * FROM members WHERE device_hash = ?").bind(targetDeviceHash).first();
      if (!originalMember) {
        originalMember = { id: publicId, device_hash: targetDeviceHash, handle: defaultHandle, display_name: defaultHandle };
      }
    }

    // BAN INHERITANCE: If recovered account has active PERM, TEMP, HWID, or SHADOW sanction,
    // cascade sanction to new device_hash and record audit entry.
    const activeBan = await db.prepare(
      "SELECT * FROM bans WHERE (member_id = ? OR device_hash = ?) AND active = 1 ORDER BY created_at DESC"
    ).bind(originalMember.id, targetDeviceHash).first();

    if (activeBan) {
      const banId = crypto.randomUUID();
      const auditId = crypto.randomUUID();
      const now = nowIso();
      const reason = `Inherited sanction (${activeBan.mode}) from recovered account ${originalMember.id}`;

      await db.prepare(
        "INSERT INTO bans (id, member_id, device_hash, network_hash, hwid_hash, mode, reason, expires_at, active, created_by, created_at) VALUES (?, ?, ?, ?, ?, ?, ?, ?, 1, 'system:ban_inherited', ?)"
      ).bind(
        banId,
        originalMember.id,
        newDeviceHash,
        activeBan.network_hash || "",
        activeBan.hwid_hash || "",
        activeBan.mode,
        reason,
        activeBan.expires_at || "",
        now
      ).run();

      await db.prepare(
        "INSERT INTO admin_audit_logs (id, actor, action, target, detail, ip_hash, created_at) VALUES (?, 'system', 'auth.ban_inherited', ?, ?, ?, ?)"
      ).bind(
        auditId,
        originalMember.id,
        `mode=${activeBan.mode}; targetDevice=${newDeviceHash}; prevDevice=${targetDeviceHash}`,
        ipHash,
        now
      ).run();

      return jsonResponse({ success: false, error: "Account is sanctioned. Ban cascaded to new installation." }, 403, allowed);
    }

    // Re-bind recovered user's profile, stats, and identity_links to newDeviceHash + new public key
    const now = nowIso();

    // Multi-OS execution with device limit for Google identities
    if (payload.provider === "google") {
      const subjectHash = payload.subjectHash;
      if (subjectHash) {
        const existingLinks = await db.prepare(
          "SELECT device_hash FROM identity_links WHERE provider = 'google' AND subject_hash = ?"
        ).bind(subjectHash).all();
        const linkedList = [];
        if (Array.isArray(existingLinks?.results)) {
          linkedList.push(...existingLinks.results.map((r) => r.device_hash));
        } else if (Array.isArray(existingLinks)) {
          linkedList.push(...existingLinks.map((r) => r.device_hash));
        } else {
          const singleLink = await db.prepare(
            "SELECT device_hash FROM identity_links WHERE provider = 'google' AND subject_hash = ?"
          ).bind(subjectHash).first();
          if (singleLink?.device_hash) linkedList.push(singleLink.device_hash);
        }

        if (!linkedList.includes(newDeviceHash)) {
          if (linkedList.length >= 3) {
            return jsonResponse({
              success: false,
              error: "Device limit reached (maximum 3 devices per account). Please unlink an existing device before adding a new one."
            }, 403, allowed);
          }
          const linkId = crypto.randomUUID();
          await db.prepare(
            `INSERT INTO identity_links (id, device_hash, provider, subject_hash, created_at, last_used_at)
             VALUES (?, ?, 'google', ?, ?, ?)
             ON CONFLICT(device_hash, provider) DO UPDATE SET
               subject_hash = excluded.subject_hash,
               last_used_at = excluded.last_used_at`
          ).bind(linkId, newDeviceHash, subjectHash, now, now).run();
        }
      }

      const finalHandle = payload.handle || originalMember.handle;
      const finalDisplayName = payload.displayName || originalMember.display_name || finalHandle;

      if (newDeviceHash !== targetDeviceHash) {
        const temporaryNew = await db.prepare("SELECT id FROM members WHERE device_hash = ?").bind(newDeviceHash).first();
        if (temporaryNew && temporaryNew.id !== originalMember.id) {
          await db.prepare(
            "UPDATE members SET handle = ?, display_name = ?, last_active_at = ? WHERE id = ?"
          ).bind(finalHandle, finalDisplayName, now, temporaryNew.id).run();
        } else if (!temporaryNew) {
          const publicId = `usr_${newDeviceHash.slice(0, 24)}`;
          await db.prepare(
            `INSERT INTO members (id, device_hash, erasure_hash, handle, display_name, platform, client_version, status, opt_in_at, last_active_at, created_at)
             VALUES (?, ?, '', ?, ?, 'Desktop', 'unknown', 'active', ?, ?, ?)
             ON CONFLICT(device_hash) DO UPDATE SET
               handle = excluded.handle,
               display_name = excluded.display_name,
               last_active_at = excluded.last_active_at`
          ).bind(publicId, newDeviceHash, finalHandle, finalDisplayName, now, now, now).run();
          await db.prepare(
            `INSERT INTO member_stats (member_id, total_quests, total_minutes, total_orbs, active_days, last_completed_at, favorite_game, updated_at)
             VALUES (?, 0, 0, 0, 0, '', 'General Quests', ?)
             ON CONFLICT(member_id) DO NOTHING`
          ).bind(publicId, now).run();
        }
      } else {
        await db.prepare(
          "UPDATE members SET handle = ?, display_name = ?, last_active_at = ? WHERE device_hash = ?"
        ).bind(finalHandle, finalDisplayName, now, targetDeviceHash).run();
      }

      await db.prepare(
        `INSERT INTO device_keys (device_hash, public_key, first_seen, last_seen)
         VALUES (?, ?, ?, ?)
         ON CONFLICT(device_hash) DO UPDATE SET public_key = excluded.public_key, last_seen = excluded.last_seen`
      ).bind(newDeviceHash, proof.publicKey, now, now).run();

      return jsonResponse({
        success: true,
        restored: true,
        handle: finalHandle,
        displayName: finalDisplayName,
        userId: originalMember.id,
      }, 200, allowed);
    }

    // If a fresh empty placeholder row was created for newDeviceHash, cleanly migrate events and remove collision
    if (newDeviceHash !== targetDeviceHash) {
      const temporaryNew = await db.prepare("SELECT id FROM members WHERE device_hash = ?").bind(newDeviceHash).first();
      if (temporaryNew && temporaryNew.id !== originalMember.id) {
        await db.prepare("UPDATE events SET member_id = ? WHERE member_id = ?").bind(originalMember.id, temporaryNew.id).run();
        await db.prepare("DELETE FROM member_stats WHERE member_id = ?").bind(temporaryNew.id).run();
        await db.prepare("DELETE FROM telemetry WHERE member_id = ?").bind(temporaryNew.id).run();
        await db.prepare("DELETE FROM quest_completions WHERE member_id = ?").bind(temporaryNew.id).run();
        await db.prepare("DELETE FROM members WHERE id = ?").bind(temporaryNew.id).run();
      }
    }

    // Re-bind member row to newDeviceHash
    await db.prepare(
      "UPDATE members SET device_hash = ?, last_active_at = ? WHERE id = ?"
    ).bind(newDeviceHash, now, originalMember.id).run();

    // Re-bind telemetry and quest_completions
    await db.prepare(
      "UPDATE telemetry SET device_hash = ?, updated_at = ? WHERE member_id = ?"
    ).bind(newDeviceHash, now, originalMember.id).run();

    await db.prepare(
      "UPDATE OR IGNORE quest_completions SET device_hash = ? WHERE member_id = ?"
    ).bind(newDeviceHash, originalMember.id).run();

    // Re-bind all identity_links for this user
    await db.prepare(
      "UPDATE identity_links SET device_hash = ?, last_used_at = ? WHERE device_hash = ? OR device_hash = ?"
    ).bind(newDeviceHash, now, targetDeviceHash, originalMember.device_hash).run();

    // Register / update new device key
    await db.prepare(
      `INSERT INTO device_keys (device_hash, public_key, first_seen, last_seen)
       VALUES (?, ?, ?, ?)
       ON CONFLICT(device_hash) DO UPDATE SET public_key = excluded.public_key, last_seen = excluded.last_seen`
    ).bind(newDeviceHash, proof.publicKey, now, now).run();

    return jsonResponse({
      success: true,
      restored: true,
      handle: originalMember.handle,
      displayName: originalMember.display_name,
      userId: originalMember.id,
    }, 200, allowed);
  }

  /* ---------------- 4. Handle Inactive Reclamation (Triggered) ---------------- */
  if (path === "auth/reclaim" && request.method === "POST") {
    const rateLimitOk = await checkRateLimit(db, ipHash, "auth_reclaim", 5, 3600);
    if (!rateLimitOk) {
      return jsonResponse({ success: false, error: "Rate limit exceeded. Please wait before retrying." }, 429, allowed);
    }
    const count = await reclaimInactiveHandles(db);
    return jsonResponse({ success: true, reclaimedCount: count }, 200, allowed);
  }

  return jsonResponse({ success: false, error: "Endpoint not found." }, 404, allowed);
}
