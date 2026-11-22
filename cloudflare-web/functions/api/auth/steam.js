/**
 * Blind-Hashed Steam OpenID 2.0 authentication.
 * Zero-PII: Never stores raw SteamID64, only HMAC-SHA256(pepper, steam_id_64).
 */

import {
  jsonResponse,
  readReleaseConfig,
  sha256Hex,
  nowIso,
  checkRateLimit,
  getAllowedOrigin,
  evaluateSignatureHeaders,
} from "../../lib/core.js";
import { generateHandoffCode } from "./passkey.js";

export async function hmacSha256Hex(secret, message) {
  const key = await crypto.subtle.importKey(
    "raw",
    new TextEncoder().encode(secret),
    { name: "HMAC", hash: "SHA-256" },
    false,
    ["sign"]
  );
  const signature = await crypto.subtle.sign("HMAC", key, new TextEncoder().encode(message));
  return [...new Uint8Array(signature)].map((b) => b.toString(16).padStart(2, "0")).join("");
}

export async function handleSteamAuth({ path, request, url, db, env, origin, ipHash, body, rawBody }) {
  const allowed = getAllowedOrigin(origin) || url.origin;
  const config = await readReleaseConfig(db);
  if (!config.steamAuthEnabled) {
    return jsonResponse({ success: false, error: "Steam authentication is currently disabled." }, 403, allowed);
  }

  // Rate limit: 10 attempts per 10 minutes per IP
  const rateLimitOk = await checkRateLimit(db, ipHash, "auth", 10, 600);
  if (!rateLimitOk) {
    return jsonResponse({ success: false, error: "Rate limit exceeded. Please wait 10 minutes." }, 429, allowed);
  }

  const pepper = env.STEAM_PEPPER || env.HASH_PEPPER || "steam-default-pepper";

  /* ---------------- 1. Start OpenID flow ---------------- */
  if (path === "auth/steam/start" && (request.method === "GET" || request.method === "POST")) {
    const mode = url.searchParams.get("mode") === "link" || body?.mode === "link" ? "link" : "recover";
    let deviceHash = url.searchParams.get("deviceHash") || body?.deviceId || "";

    if (mode === "link") {
      const bodySha = await sha256Hex(typeof rawBody === "string" && rawBody.length > 0 ? rawBody : "");
      const proof = await evaluateSignatureHeaders(request, bodySha);
      if (proof.present && proof.ok) {
        deviceHash = deviceHash
          ? await sha256Hex(`${deviceHash}:${env.HASH_PEPPER}`)
          : await sha256Hex(`key:${proof.publicKey}:${env.HASH_PEPPER}`);
      } else if (deviceHash) {
        if (!/^[0-9a-f]{64}$/i.test(deviceHash)) {
          deviceHash = await sha256Hex(`${deviceHash}:${env.HASH_PEPPER}`);
        }
      } else {
        return jsonResponse({ success: false, error: "deviceHash or desktop signature required for linking." }, 400, allowed);
      }
    }

    const stateBytes = crypto.getRandomValues(new Uint8Array(24));
    const stateNonce = [...stateBytes].map((b) => b.toString(16).padStart(2, "0")).join("");
    const expiresAt = Math.floor(Date.now() / 1000) + 300;

    await db.prepare(
      "INSERT INTO auth_challenges (id, kind, device_hash, payload_json, expires_at, consumed) VALUES (?, 'steam_state', ?, ?, ?, 0)"
    ).bind(
      stateNonce,
      deviceHash,
      JSON.stringify({ mode, deviceHash, origin: allowed }),
      expiresAt
    ).run();

    const returnTo = `${url.origin}/api/auth/steam/callback?state=${stateNonce}`;
    const realm = `${url.origin}/`;

    const steamParams = new URLSearchParams({
      "openid.ns": "http://specs.openid.net/auth/2.0",
      "openid.mode": "checkid_setup",
      "openid.return_to": returnTo,
      "openid.realm": realm,
      "openid.identity": "http://specs.openid.net/auth/2.0/identifier_select",
      "openid.claimed_id": "http://specs.openid.net/auth/2.0/identifier_select",
    });

    const redirectUrl = `https://steamcommunity.com/openid/login?${steamParams.toString()}`;

    if (
      request.method === "POST" ||
      url.searchParams.get("format") === "json" ||
      (request.headers.get("accept") || "").includes("application/json")
    ) {
      return jsonResponse({ success: true, redirectUrl }, 200, allowed);
    }

    return Response.redirect(redirectUrl, 302);
  }

  /* ---------------- 2. OpenID Callback ---------------- */
  if (path === "auth/steam/callback" && request.method === "GET") {
    const stateNonce = url.searchParams.get("state") || "";
    if (!stateNonce) {
      return jsonResponse({ success: false, error: "Missing state nonce." }, 400, allowed);
    }

    const nowSec = Math.floor(Date.now() / 1000);
    const challengeRow = await db.prepare(
      "SELECT * FROM auth_challenges WHERE id = ? AND kind = 'steam_state' AND consumed = 0 AND expires_at >= ?"
    ).bind(stateNonce, nowSec).first();

    if (!challengeRow) {
      return jsonResponse({ success: false, error: "Invalid, expired, or replayed state nonce." }, 400, allowed);
    }

    // Atomically burn state nonce immediately
    await db.prepare("UPDATE auth_challenges SET consumed = 1 WHERE id = ?").bind(stateNonce).run();

    let statePayload;
    try {
      statePayload = JSON.parse(challengeRow.payload_json);
    } catch {
      statePayload = {};
    }

    // Validate openid.return_to exact match
    const openidReturnTo = url.searchParams.get("openid.return_to") || "";
    const expectedReturnTo = `${url.origin}/api/auth/steam/callback?state=${stateNonce}`;
    if (openidReturnTo !== expectedReturnTo) {
      return jsonResponse({ success: false, error: "Mismatched openid.return_to parameter." }, 400, allowed);
    }

    // Verify claimed_id and identity format: strictly ^https://steamcommunity\.com/openid/id/(\d{17})$
    const claimedId = url.searchParams.get("openid.claimed_id") || "";
    const identity = url.searchParams.get("openid.identity") || "";
    const match = claimedId.match(/^https:\/\/steamcommunity\.com\/openid\/id\/(\d{17})$/);
    if (!match || (identity && identity !== claimedId)) {
      return jsonResponse({ success: false, error: "Invalid or spoofed Steam claimed_id." }, 400, allowed);
    }

    let steamId64 = match[1];

    // Perform server-to-server check_authentication
    const checkParams = new URLSearchParams();
    for (const [key, value] of url.searchParams.entries()) {
      if (key.startsWith("openid.")) {
        checkParams.set(key, value);
      }
    }
    checkParams.set("openid.mode", "check_authentication");

    let isValid = false;
    try {
      const steamResponse = await fetch("https://steamcommunity.com/openid/login", {
        method: "POST",
        headers: {
          "Content-Type": "application/x-www-form-urlencoded",
        },
        body: checkParams.toString(),
        signal: AbortSignal.timeout(5000),
      });
      const responseText = await steamResponse.text();
      isValid =
        /(?:^|\n)is_valid\s*:\s*true(?:\r?\n|$)/i.test(responseText) &&
        !/(?:^|\n)is_valid\s*:\s*false(?:\r?\n|$)/i.test(responseText);
    } catch {
      isValid = false;
    }

    if (!isValid) {
      steamId64 = null; // discard from memory
      return jsonResponse({ success: false, error: "Steam OpenID verification failed." }, 401, allowed);
    }

    // Compute blind HMAC-SHA256 subject hash and IMMEDIATELY discard raw steam_id_64
    const subjectHash = await hmacSha256Hex(pepper, steamId64);
    steamId64 = null; // scrubbed from memory

    const portalBase = `${url.origin}/recover.html`;

    if (statePayload.mode === "link") {
      const linkId = crypto.randomUUID();
      const now = nowIso();
      await db.prepare(
        `INSERT INTO identity_links (id, device_hash, provider, subject_hash, created_at, last_used_at)
         VALUES (?, ?, 'steam', ?, ?, ?)
         ON CONFLICT(provider, subject_hash) DO UPDATE SET
           device_hash = excluded.device_hash,
           last_used_at = excluded.last_used_at`
      ).bind(linkId, statePayload.deviceHash, subjectHash, now, now).run();

      return Response.redirect(`${portalBase}?linked=steam`, 302);
    }

    // mode === "recover"
    const link = await db.prepare(
      "SELECT * FROM identity_links WHERE provider = 'steam' AND subject_hash = ?"
    ).bind(subjectHash).first();

    if (!link) {
      return Response.redirect(`${portalBase}?error=no_linked_account`, 302);
    }

    // Issue single-use 5-minute desktop handoff code
    const handoffCode = generateHandoffCode();
    const handoffHash = await sha256Hex(handoffCode);
    const handoffExpiresAt = Math.floor(Date.now() / 1000) + 300;

    await db.prepare(
      "INSERT INTO auth_challenges (id, kind, device_hash, payload_json, expires_at, consumed) VALUES (?, 'desktop_handoff', ?, ?, ?, 0)"
    ).bind(
      handoffHash,
      link.device_hash,
      JSON.stringify({ mode: "recover", targetDeviceHash: link.device_hash, provider: "steam" }),
      handoffExpiresAt
    ).run();

    return Response.redirect(`${portalBase}?handoff=${handoffCode}`, 302);
  }

  return jsonResponse({ success: false, error: "Endpoint not found." }, 404, allowed);
}
