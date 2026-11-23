/**
 * Blind-Hashed Google Sign-In (OAuth2 / OpenID Connect).
 * Zero-PII: Requests ONLY `openid` scope, validates JWKS RS256 signature,
 * stores ONLY HMAC-SHA256(pepper, sub), revokes access tokens immediately,
 * and never stores email, name, tokens, or raw sub.
 */

import {
  jsonResponse,
  readReleaseConfig,
  sha256Hex,
  bytesToBase64Url,
  nowIso,
  checkRateLimit,
  getAllowedOrigin,
  evaluateSignatureHeaders,
} from "../../lib/core.js";
import { generateHandoffCode } from "./passkey.js";
import { hmacSha256Hex } from "./steam.js";

const GOOGLE_CERTS_URL = "https://www.googleapis.com/oauth2/v3/certs";
const GOOGLE_TOKEN_URL = "https://oauth2.googleapis.com/token";
const GOOGLE_REVOKE_URL = "https://oauth2.googleapis.com/revoke";

function base64UrlDecode(str) {
  const clean = String(str || "").replace(/-/g, "+").replace(/_/g, "/");
  const pad = clean.length % 4 === 0 ? clean : clean + "=".repeat(4 - (clean.length % 4));
  return atob(pad);
}

function base64UrlToUint8(str) {
  const binary = base64UrlDecode(str);
  const bytes = new Uint8Array(binary.length);
  for (let i = 0; i < binary.length; i++) {
    bytes[i] = binary.charCodeAt(i);
  }
  return bytes;
}

export async function fetchGoogleJwks() {
  const cacheKey = new Request(GOOGLE_CERTS_URL);
  let cache = null;
  try {
    cache = caches?.default;
  } catch {}

  if (cache) {
    const cachedResponse = await cache.match(cacheKey);
    if (cachedResponse) {
      return cachedResponse.json();
    }
  }

  const res = await fetch(GOOGLE_CERTS_URL, { signal: AbortSignal.timeout(5000) });
  if (!res.ok) {
    throw new Error("Failed to fetch Google JWKS");
  }

  const cloned = res.clone();
  const jwks = await res.json();
  if (cache) {
    // Cache for 1 hour
    const responseToCache = new Response(JSON.stringify(jwks), {
      headers: { "Cache-Control": "public, max-age=3600", "Content-Type": "application/json" },
    });
    cache.put(cacheKey, responseToCache).catch(() => {});
  }
  return jwks;
}

export async function verifyGoogleIdToken(idToken, clientId, expectedNonce, jwksOverride = null) {
  const parts = String(idToken || "").split(".");
  if (parts.length !== 3) {
    throw new Error("Malformed JWT");
  }

  const header = JSON.parse(base64UrlDecode(parts[0]));
  const payload = JSON.parse(base64UrlDecode(parts[1]));
  const signatureBytes = base64UrlToUint8(parts[2]);

  if (header.alg !== "RS256") {
    throw new Error("Invalid token algorithm: must be RS256");
  }

  // Claims check
  const now = Math.floor(Date.now() / 1000);
  if (payload.iss !== "https://accounts.google.com" && payload.iss !== "accounts.google.com") {
    throw new Error("Invalid issuer");
  }
  if (payload.aud !== clientId) {
    throw new Error("Invalid audience");
  }
  if (!payload.exp || payload.exp < now) {
    throw new Error("Token expired");
  }
  if (expectedNonce && payload.nonce !== expectedNonce) {
    throw new Error("Nonce mismatch");
  }
  if (!payload.sub) {
    throw new Error("Missing sub claim");
  }

  // Cryptographic signature check via JWKS
  const jwks = jwksOverride || (await fetchGoogleJwks());
  const jwk = jwks.keys.find((k) => k.kid === header.kid);
  if (!jwk) {
    throw new Error("Public key not found in JWKS");
  }
  if (jwk.kty !== "RSA") {
    throw new Error("Invalid JWK key type: expected RSA");
  }

  const cryptoKey = await crypto.subtle.importKey(
    "jwk",
    {
      kty: jwk.kty,
      n: jwk.n,
      e: jwk.e,
      alg: "RS256",
      ext: true,
    },
    { name: "RSASSA-PKCS1-v1_5", hash: "SHA-256" },
    false,
    ["verify"]
  );

  const signedContent = new TextEncoder().encode(`${parts[0]}.${parts[1]}`);
  const valid = await crypto.subtle.verify("RSASSA-PKCS1-v1_5", cryptoKey, signatureBytes, signedContent);
  if (!valid) {
    throw new Error("Invalid cryptographic JWT signature");
  }

  return payload;
}

export async function handleGoogleAuth({ path, request, url, db, env, origin, ipHash, body, rawBody, jwksOverride = null }) {
  const allowed = getAllowedOrigin(origin) || url.origin;
  const config = await readReleaseConfig(db);
  if (!config.googleAuthEnabled) {
    return jsonResponse({ success: false, error: "Google authentication is currently disabled." }, 403, allowed);
  }

  // Rate limit: 10 attempts per 10 minutes per IP
  const rateLimitOk = await checkRateLimit(db, ipHash, "auth", 10, 600);
  if (!rateLimitOk) {
    return jsonResponse({ success: false, error: "Rate limit exceeded. Please wait 10 minutes." }, 429, allowed);
  }

  const clientId = env.GOOGLE_CLIENT_ID || "test-google-client-id";
  const clientSecret = env.GOOGLE_CLIENT_SECRET || "";
  const pepper = env.GOOGLE_PEPPER || env.HASH_PEPPER || "google-default-pepper";

  /* ---------------- 1. Start Google OAuth2 Flow ---------------- */
  if (path === "auth/google/start" && (request.method === "GET" || request.method === "POST")) {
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

    // Generate PKCE code_verifier and code_challenge
    const verifierBytes = crypto.getRandomValues(new Uint8Array(32));
    const codeVerifier = bytesToBase64Url(verifierBytes);
    const verifierHash = new Uint8Array(await crypto.subtle.digest("SHA-256", new TextEncoder().encode(codeVerifier)));
    const codeChallenge = bytesToBase64Url(verifierHash);

    // Cryptographic state and nonce
    const state = bytesToBase64Url(crypto.getRandomValues(new Uint8Array(24)));
    const nonce = bytesToBase64Url(crypto.getRandomValues(new Uint8Array(24)));
    const expiresAt = Math.floor(Date.now() / 1000) + 300;

    await db.prepare(
      "INSERT INTO auth_challenges (id, kind, device_hash, payload_json, expires_at, consumed) VALUES (?, 'google_state', ?, ?, ?, 0)"
    ).bind(
      state,
      deviceHash,
      JSON.stringify({ mode, deviceHash, codeVerifier, nonce, origin: allowed }),
      expiresAt
    ).run();

    const redirectUri = `${url.origin}/api/auth/google/callback`;
    const googleParams = new URLSearchParams({
      client_id: clientId,
      response_type: "code",
      redirect_uri: redirectUri,
      scope: "openid", // STRICTLY openid ONLY! NO email, NO profile!
      state,
      nonce,
      code_challenge: codeChallenge,
      code_challenge_method: "S256",
      prompt: "select_account",
    });

    const redirectUrl = `https://accounts.google.com/o/oauth2/v2/auth?${googleParams.toString()}`;

    if (
      request.method === "POST" ||
      url.searchParams.get("format") === "json" ||
      (request.headers.get("accept") || "").includes("application/json")
    ) {
      return jsonResponse({ success: true, redirectUrl }, 200, allowed);
    }

    return Response.redirect(redirectUrl, 302);
  }

  /* ---------------- 2. Google OAuth2 Callback ---------------- */
  if (path === "auth/google/callback" && request.method === "GET") {
    const state = url.searchParams.get("state") || "";
    const code = url.searchParams.get("code") || "";

    if (!state || !code) {
      return jsonResponse({ success: false, error: "Missing state or code." }, 400, allowed);
    }

    const nowSec = Math.floor(Date.now() / 1000);
    const challengeRow = await db.prepare(
      "SELECT * FROM auth_challenges WHERE id = ? AND kind = 'google_state' AND consumed = 0 AND expires_at >= ?"
    ).bind(state, nowSec).first();

    if (!challengeRow) {
      return jsonResponse({ success: false, error: "Invalid, expired, or replayed state." }, 400, allowed);
    }

    // Atomically burn state nonce
    await db.prepare("UPDATE auth_challenges SET consumed = 1 WHERE id = ?").bind(state).run();

    let statePayload;
    try {
      statePayload = JSON.parse(challengeRow.payload_json);
    } catch {
      statePayload = {};
    }

    const redirectUri = `${url.origin}/api/auth/google/callback`;

    // Code exchange with PKCE
    let tokenData = null;
    try {
      const tokenRes = await fetch(GOOGLE_TOKEN_URL, {
        method: "POST",
        headers: { "Content-Type": "application/x-www-form-urlencoded" },
        body: new URLSearchParams({
          code,
          client_id: clientId,
          client_secret: clientSecret,
          code_verifier: statePayload.codeVerifier,
          grant_type: "authorization_code",
          redirect_uri: redirectUri,
        }).toString(),
        signal: AbortSignal.timeout(5000),
      });
      if (tokenRes.ok) {
        tokenData = await tokenRes.json();
      }
    } catch {}

    if (!tokenData || !tokenData.id_token) {
      return jsonResponse({ success: false, error: "Token exchange with Google failed." }, 401, allowed);
    }

    // Immediately revoke access_token if present (Charter zero-token guarantee)
    if (tokenData.access_token) {
      fetch(`${GOOGLE_REVOKE_URL}?token=${encodeURIComponent(tokenData.access_token)}`, {
        method: "POST",
        signal: AbortSignal.timeout(3000),
      }).catch(() => {});
    }

    // Cryptographic ID token verification via Google's JWKS
    let payload;
    try {
      payload = await verifyGoogleIdToken(tokenData.id_token, clientId, statePayload.nonce, jwksOverride);
    } catch (err) {
      return jsonResponse({ success: false, error: `Invalid ID token: ${err.message}` }, 401, allowed);
    }

    // Extract ONLY sub and immediately hash with pepper
    let rawSub = payload.sub;
    const subjectHash = await hmacSha256Hex(pepper, rawSub);
    rawSub = null; // scrubbed from memory
    tokenData = null; // scrubbed from memory

    const portalBase = `${url.origin}/recover.html`;

    if (statePayload.mode === "link") {
      let linkedRows = [];
      const allRes = await db.prepare(
        "SELECT * FROM identity_links WHERE provider = 'google' AND subject_hash = ?"
      ).bind(subjectHash).all();
      if (Array.isArray(allRes?.results) && allRes.results.length > 0) {
        linkedRows = allRes.results;
      } else if (Array.isArray(allRes) && allRes.length > 0) {
        linkedRows = allRes;
      } else {
        const firstRow = await db.prepare(
          "SELECT * FROM identity_links WHERE provider = 'google' AND subject_hash = ?"
        ).bind(subjectHash).first();
        if (firstRow) linkedRows = [firstRow];
      }

      const alreadyLinkedThisDevice = linkedRows.some((r) => r.device_hash === statePayload.deviceHash);
      if (!alreadyLinkedThisDevice && linkedRows.length >= 3) {
        const errorMsg = "Device limit reached (maximum 3 devices per account). Please unlink an existing device before adding a new one.";
        return Response.redirect(`${portalBase}?error=${encodeURIComponent(errorMsg)}`, 302);
      }

      // Check if any previously linked device has an established username
      let establishedHandle = "";
      let establishedDisplayName = "";
      for (const row of linkedRows) {
        const m = await db.prepare(
          "SELECT handle, display_name FROM members WHERE device_hash = ?"
        ).bind(row.device_hash).first();
        if (m?.handle && !m.handle.startsWith("lunar-")) {
          establishedHandle = m.handle;
          establishedDisplayName = m.display_name || m.handle;
          break;
        }
      }

      const currentMember = await db.prepare(
        "SELECT id, handle, display_name FROM members WHERE device_hash = ?"
      ).bind(statePayload.deviceHash).first();

      if (!establishedHandle && currentMember?.handle && !currentMember.handle.startsWith("lunar-")) {
        establishedHandle = currentMember.handle;
        establishedDisplayName = currentMember.display_name || currentMember.handle;
      }

      const now = nowIso();

      // If an established username exists, replace the current machine's username on the edge ledger
      // only if the current machine has a default/temporary username or no username
      if (establishedHandle) {
        if (currentMember) {
          if (!currentMember.handle || currentMember.handle.startsWith("lunar-")) {
            await db.prepare(
              "UPDATE members SET handle = ?, display_name = ?, last_active_at = ? WHERE device_hash = ?"
            ).bind(establishedHandle, establishedDisplayName || establishedHandle, now, statePayload.deviceHash).run();
          }
        } else {
          const publicId = `usr_${statePayload.deviceHash.slice(0, 24)}`;
          await db.prepare(
            `INSERT INTO members (id, device_hash, erasure_hash, handle, display_name, platform, client_version, status, opt_in_at, last_active_at, created_at)
             VALUES (?, ?, '', ?, ?, 'Desktop', 'unknown', 'active', ?, ?, ?)
             ON CONFLICT(device_hash) DO UPDATE SET
               handle = excluded.handle,
               display_name = excluded.display_name,
               last_active_at = excluded.last_active_at`
          ).bind(publicId, statePayload.deviceHash, establishedHandle, establishedDisplayName || establishedHandle, now, now, now).run();
          await db.prepare(
            `INSERT INTO member_stats (member_id, total_quests, total_minutes, total_orbs, active_days, last_completed_at, favorite_game, updated_at)
             VALUES (?, 0, 0, 0, 0, '', 'General Quests', ?)
             ON CONFLICT(member_id) DO NOTHING`
          ).bind(publicId, now).run();
        }
      }

      const linkId = crypto.randomUUID();
      await db.prepare(
        `INSERT INTO identity_links (id, device_hash, provider, subject_hash, created_at, last_used_at)
         VALUES (?, ?, 'google', ?, ?, ?)
         ON CONFLICT(device_hash, provider) DO UPDATE SET
           subject_hash = excluded.subject_hash,
           last_used_at = excluded.last_used_at`
      ).bind(linkId, statePayload.deviceHash, subjectHash, now, now).run();

      // Issue single-use 5-minute desktop handoff code for fallback / multi-OS linking
      const handoffCode = generateHandoffCode();
      const handoffHash = await sha256Hex(handoffCode);
      const handoffExpiresAt = Math.floor(Date.now() / 1000) + 300;

      await db.prepare(
        "INSERT INTO auth_challenges (id, kind, device_hash, payload_json, expires_at, consumed) VALUES (?, 'desktop_handoff', ?, ?, ?, 0)"
      ).bind(
        handoffHash,
        statePayload.deviceHash,
        JSON.stringify({
          mode: "link",
          targetDeviceHash: statePayload.deviceHash,
          provider: "google",
          subjectHash,
          handle: establishedHandle || undefined,
          displayName: establishedDisplayName || undefined,
        }),
        handoffExpiresAt
      ).run();

      const redirectParams = new URLSearchParams({
        linked: "google",
        handoff: handoffCode,
      });
      if (establishedHandle) {
        redirectParams.set("handle", establishedHandle);
      }
      return Response.redirect(`${portalBase}?${redirectParams.toString()}`, 302);
    }

    // mode === "recover"
    let linkedRows = [];
    const allRes = await db.prepare(
      "SELECT * FROM identity_links WHERE provider = 'google' AND subject_hash = ?"
    ).bind(subjectHash).all();
    if (Array.isArray(allRes?.results) && allRes.results.length > 0) {
      linkedRows = allRes.results;
    } else if (Array.isArray(allRes) && allRes.length > 0) {
      linkedRows = allRes;
    } else {
      const firstRow = await db.prepare(
        "SELECT * FROM identity_links WHERE provider = 'google' AND subject_hash = ?"
      ).bind(subjectHash).first();
      if (firstRow) linkedRows = [firstRow];
    }

    if (linkedRows.length === 0) {
      return Response.redirect(`${portalBase}?error=no_linked_account`, 302);
    }

    const primaryLink = linkedRows[0];
    let establishedHandle = "";
    let establishedDisplayName = "";
    for (const r of linkedRows) {
      const m = await db.prepare(
        "SELECT handle, display_name FROM members WHERE device_hash = ?"
      ).bind(r.device_hash).first();
      if (m?.handle && !m.handle.startsWith("lunar-")) {
        establishedHandle = m.handle;
        establishedDisplayName = m.display_name || m.handle;
        break;
      }
    }

    // Issue single-use 5-minute desktop handoff code
    const handoffCode = generateHandoffCode();
    const handoffHash = await sha256Hex(handoffCode);
    const handoffExpiresAt = Math.floor(Date.now() / 1000) + 300;

    await db.prepare(
      "INSERT INTO auth_challenges (id, kind, device_hash, payload_json, expires_at, consumed) VALUES (?, 'desktop_handoff', ?, ?, ?, 0)"
    ).bind(
      handoffHash,
      primaryLink.device_hash,
      JSON.stringify({
        mode: "recover",
        targetDeviceHash: primaryLink.device_hash,
        provider: "google",
        subjectHash,
        handle: establishedHandle || undefined,
        displayName: establishedDisplayName || undefined,
      }),
      handoffExpiresAt
    ).run();

    const redirectParams = new URLSearchParams({
      handoff: handoffCode,
    });
    if (establishedHandle) {
      redirectParams.set("handle", establishedHandle);
    }
    return Response.redirect(`${portalBase}?${redirectParams.toString()}`, 302);
  }

  return jsonResponse({ success: false, error: "Endpoint not found." }, 404, allowed);
}
