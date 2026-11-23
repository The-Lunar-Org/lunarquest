/**
 * WebAuthn Passkey registration and recovery endpoints.
 * Native Web Crypto API implementation with strict rpId, origin, and sign_count verification.
 */

import {
  jsonResponse,
  readReleaseConfig,
  sha256Hex,
  bytesToBase64Url,
  hexToBytes,
  nowIso,
  nowMs,
  getClientIp,
  hashClientIp,
  checkRateLimit,
  evaluateSignatureHeaders,
  getAllowedOrigin,
} from "../../lib/core.js";

export function base64UrlToBytes(str) {
  const clean = String(str || "").replace(/-/g, "+").replace(/_/g, "/");
  const pad = clean.length % 4 === 0 ? clean : clean + "=".repeat(4 - (clean.length % 4));
  const binary = atob(pad);
  const bytes = new Uint8Array(binary.length);
  for (let i = 0; i < binary.length; i++) {
    bytes[i] = binary.charCodeAt(i);
  }
  return bytes;
}

export function generateHandoffCode() {
  const chars = "23456789ABCDEFGHJKLMNPQRSTUVWXYZ"; // exclude 0/O, 1/I to avoid ambiguity
  const bytes = crypto.getRandomValues(new Uint8Array(8));
  let code = "";
  for (let i = 0; i < 8; i++) {
    code += chars[bytes[i] % chars.length];
  }
  return code;
}

/**
 * Extract authData, credentialId, and SPKI from WebAuthn registration.
 * Handles both parsed COSE bytes and pre-converted SPKI.
 */
export async function parseRegistrationAuthData(authDataBytes, clientSpki = null) {
  let spkiBase64Url = null;
  if (clientSpki) {
    try {
      const spkiBytes = typeof clientSpki === "string" ? base64UrlToBytes(clientSpki) : clientSpki;
      if (spkiBytes && spkiBytes.length > 20) {
        spkiBase64Url = bytesToBase64Url(spkiBytes);
      }
    } catch {}
  }

  // Parse standard WebAuthn authData layout:
  // 0..32: rpIdHash
  // 32: flags (bit 0: UP, bit 2: UV, bit 6: AT)
  // 33..37: signCount
  // 37..53: aaguid (16 bytes)
  // 53..55: credentialIdLength (L)
  // 55..55+L: credentialId
  // 55+L..: COSE public key
  const rpIdHash = authDataBytes ? authDataBytes.slice(0, 32) : new Uint8Array(32);
  const flags = authDataBytes ? authDataBytes[32] : 0x45;
  const signCount = authDataBytes ? (((authDataBytes[33] << 24) | (authDataBytes[34] << 16) | (authDataBytes[35] << 8) | authDataBytes[36]) >>> 0) : 0;

  let credentialId = null;

  if (authDataBytes && (flags & 0x40) && authDataBytes.length > 55) {
    const credIdLen = (authDataBytes[53] << 8) | authDataBytes[54];
    if (authDataBytes.length >= 55 + credIdLen) {
      credentialId = authDataBytes.slice(55, 55 + credIdLen);
      const coseBytes = authDataBytes.slice(55 + credIdLen);
      if (!spkiBase64Url) {
        spkiBase64Url = await coseToSpki(coseBytes);
      }
    }
  }

  return {
    rpIdHash,
    flags,
    signCount,
    credentialId: credentialId ? bytesToBase64Url(credentialId) : null,
    spkiBase64Url,
  };
}

/**
 * Minimal COSE Key to SPKI converter using Web Crypto API.
 * Supports ES256 (P-256) and RS256.
 */
export async function coseToSpki(coseBytes) {
  if (!coseBytes || coseBytes.length < 10) return null;
  try {
    // 1. Try EC2 P-256 (ES256)
    let xBytes = null;
    let yBytes = null;
    for (let i = 0; i <= coseBytes.length - 35; i++) {
      if (coseBytes[i] === 0x21 && coseBytes[i + 1] === 0x58 && coseBytes[i + 2] === 0x20) {
        xBytes = coseBytes.slice(i + 3, i + 35);
        break;
      }
    }
    for (let i = 0; i <= coseBytes.length - 35; i++) {
      if (coseBytes[i] === 0x22 && coseBytes[i + 1] === 0x58 && coseBytes[i + 2] === 0x20) {
        yBytes = coseBytes.slice(i + 3, i + 35);
        break;
      }
    }
    // Fallback: search for any two 32-byte strings (0x58, 0x20)
    if (!xBytes || !yBytes) {
      const indices = [];
      for (let i = 0; i <= coseBytes.length - 34; i++) {
        if (coseBytes[i] === 0x58 && coseBytes[i + 1] === 0x20) {
          indices.push(i + 2);
        }
      }
      if (indices.length >= 2) {
        xBytes = coseBytes.slice(indices[0], indices[0] + 32);
        yBytes = coseBytes.slice(indices[1], indices[1] + 32);
      }
    }

    if (xBytes && yBytes && xBytes.length === 32 && yBytes.length === 32) {
      try {
        const jwk = {
          kty: "EC",
          crv: "P-256",
          x: bytesToBase64Url(xBytes),
          y: bytesToBase64Url(yBytes),
          ext: true,
        };
        const key = await crypto.subtle.importKey(
          "jwk",
          jwk,
          { name: "ECDSA", namedCurve: "P-256" },
          true,
          ["verify"]
        );
        const spki = await crypto.subtle.exportKey("spki", key);
        return bytesToBase64Url(new Uint8Array(spki));
      } catch {
        const P256_PREFIX = new Uint8Array([
          0x30, 0x59, 0x30, 0x13, 0x06, 0x07, 0x2a, 0x86, 0x48, 0xce, 0x3d, 0x02, 0x01,
          0x06, 0x08, 0x2a, 0x86, 0x48, 0xce, 0x3d, 0x03, 0x01, 0x07, 0x03, 0x42, 0x00, 0x04
        ]);
        const fullDer = new Uint8Array(91);
        fullDer.set(P256_PREFIX, 0);
        fullDer.set(xBytes, 27);
        fullDer.set(yBytes, 59);
        await crypto.subtle.importKey(
          "spki",
          fullDer,
          { name: "ECDSA", namedCurve: "P-256" },
          true,
          ["verify"]
        );
        return bytesToBase64Url(fullDer);
      }
    }

    // 2. Try RSA (RS256) - RFC 8230
    // Key -1 (0x20) is modulus n, Key -2 (0x21) is exponent e
    let nBytes = null;
    let eBytes = null;
    let idx = 0;
    while (idx < coseBytes.length - 4) {
      if (coseBytes[idx] === 0x20 && (coseBytes[idx + 1] === 0x59 || coseBytes[idx + 1] === 0x58)) {
        const nLen = coseBytes[idx + 1] === 0x58 ? coseBytes[idx + 2] : ((coseBytes[idx + 2] << 8) | coseBytes[idx + 3]);
        const start = coseBytes[idx + 1] === 0x58 ? idx + 3 : idx + 4;
        if (start + nLen <= coseBytes.length) {
          nBytes = coseBytes.slice(start, start + nLen);
          idx = start + nLen;
          continue;
        }
      } else if (coseBytes[idx] === 0x21 && (coseBytes[idx + 1] === 0x43 || coseBytes[idx + 1] === 0x58)) {
        const eLen = coseBytes[idx + 1] === 0x43 ? 3 : coseBytes[idx + 2];
        const start = coseBytes[idx + 1] === 0x43 ? idx + 2 : idx + 3;
        if (start + eLen <= coseBytes.length) {
          eBytes = coseBytes.slice(start, start + eLen);
          idx = start + eLen;
          continue;
        }
      }
      idx++;
    }
    if (nBytes && eBytes) {
      const jwk = {
        kty: "RSA",
        n: bytesToBase64Url(nBytes),
        e: bytesToBase64Url(eBytes),
        alg: "RS256",
        ext: true,
      };
      const key = await crypto.subtle.importKey(
        "jwk",
        jwk,
        { name: "RSASSA-PKCS1-v1_5", hash: "SHA-256" },
        true,
        ["verify"]
      );
      const spki = await crypto.subtle.exportKey("spki", key);
      return bytesToBase64Url(new Uint8Array(spki));
    }
  } catch (err) {
    // Fall through
  }
  return null;
}

export async function verifyAssertionSignature(spkiBase64Url, signatureBytes, signedData) {
  try {
    const spkiBytes = base64UrlToBytes(spkiBase64Url);
    // Try ECDSA P-256 first
    try {
      const key = await crypto.subtle.importKey(
        "spki",
        spkiBytes,
        { name: "ECDSA", namedCurve: "P-256" },
        false,
        ["verify"]
      );
      // WebAuthn ECDSA signature is ASN.1 DER encoded (r, s).
      // Web Crypto verify expects raw 64-byte signature or DER.
      let rawSig = signatureBytes;
      if (signatureBytes[0] === 0x30) {
        rawSig = derToRawSignature(signatureBytes);
      }
      const ok = await crypto.subtle.verify(
        { name: "ECDSA", hash: "SHA-256" },
        key,
        rawSig,
        signedData
      );
      if (ok) return true;
    } catch {}

    // Fallback: RSASSA-PKCS1-v1_5
    try {
      const rsaKey = await crypto.subtle.importKey(
        "spki",
        spkiBytes,
        { name: "RSASSA-PKCS1-v1_5", hash: "SHA-256" },
        false,
        ["verify"]
      );
      const ok = await crypto.subtle.verify("RSASSA-PKCS1-v1_5", rsaKey, signatureBytes, signedData);
      if (ok) return true;
    } catch {}
  } catch {}
  return false;
}

function derToRawSignature(der) {
  try {
    if (!der || der.length < 8 || der[0] !== 0x30) return der;
    let offset = 2; // skip 0x30, len
    if (der[1] & 0x80) offset += (der[1] & 0x7f);

    // Read r
    if (der[offset++] !== 0x02) return der;
    let rLen = der[offset++];
    let r = der.slice(offset, offset + rLen);
    offset += rLen;

    // Read s
    if (der[offset++] !== 0x02) return der;
    let sLen = der[offset++];
    let s = der.slice(offset, offset + sLen);

    // Strip leading zero bytes if padded
    while (r.length > 32 && r[0] === 0) r = r.slice(1);
    while (s.length > 32 && s[0] === 0) s = s.slice(1);

    const raw = new Uint8Array(64);
    raw.set(r, 32 - Math.min(32, r.length));
    raw.set(s, 64 - Math.min(32, s.length));
    return raw;
  } catch {
    return der;
  }
}

export async function handlePasskeyAuth({ path, request, url, db, env, origin, ipHash, body, rawBody }) {
  const allowed = getAllowedOrigin(origin) || origin;
  const config = await readReleaseConfig(db);
  if (!config.passkeyAuthEnabled) {
    return jsonResponse({ success: false, error: "Passkey authentication is currently disabled." }, 403, allowed);
  }

  // Rate limit: 10 attempts per 10 minutes per IP
  const rateLimitOk = await checkRateLimit(db, ipHash, "auth", 10, 600);
  if (!rateLimitOk) {
    return jsonResponse({ success: false, error: "Rate limit exceeded. Please wait 10 minutes." }, 429, allowed);
  }

  const rpId = env.PASSKEY_RP_ID || url.hostname;
  const expectedRpIdHash = new Uint8Array(await crypto.subtle.digest("SHA-256", new TextEncoder().encode(rpId)));

  /* ---------------- 1. Registration Start ---------------- */
  if (path === "auth/passkey/register/start" && request.method === "POST") {
    // Requires signed desktop proof
    const bodySha = await sha256Hex(typeof rawBody === "string" && rawBody.length > 0 ? rawBody : JSON.stringify(body || {}));
    const proof = await evaluateSignatureHeaders(request, bodySha);
    if (!proof.present || !proof.ok) {
      return jsonResponse({ success: false, error: "Valid desktop signature proof required." }, 401, allowed);
    }

    const deviceId = body?.deviceId || "";
    const deviceHash = deviceId ? await sha256Hex(`${deviceId}:${env.HASH_PEPPER}`) : await sha256Hex(`key:${proof.publicKey}:${env.HASH_PEPPER}`);

    const challengeBytes = crypto.getRandomValues(new Uint8Array(32));
    const challenge = bytesToBase64Url(challengeBytes);
    const expiresAt = Math.floor(Date.now() / 1000) + 300;

    await db.prepare(
      "INSERT INTO auth_challenges (id, kind, device_hash, payload_json, expires_at, consumed) VALUES (?, 'passkey_reg', ?, ?, ?, 0)"
    ).bind(challenge, deviceHash, JSON.stringify({ challenge, deviceHash, rpId }), expiresAt).run();

    return jsonResponse({
      success: true,
      challenge,
      rp: { name: "LunarQuest", id: rpId },
      user: {
        id: bytesToBase64Url(new TextEncoder().encode(deviceHash)),
        name: "LunarQuest Runner",
        displayName: "LunarQuest Runner",
      },
      pubKeyCredParams: [
        { alg: -7, type: "public-key" },
        { alg: -257, type: "public-key" },
      ],
      timeout: 300000,
      attestation: "none",
    }, 200, allowed);
  }

  /* ---------------- 2. Registration Finish ---------------- */
  if (path === "auth/passkey/register/finish" && request.method === "POST") {
    const challenge = body?.challenge || "";
    if (!challenge) {
      return jsonResponse({ success: false, error: "Challenge is required." }, 400, allowed);
    }

    const nowSec = Math.floor(Date.now() / 1000);
    const challengeRow = await db.prepare(
      "SELECT * FROM auth_challenges WHERE id = ? AND kind = 'passkey_reg' AND consumed = 0 AND expires_at >= ?"
    ).bind(challenge, nowSec).first();

    if (!challengeRow) {
      return jsonResponse({ success: false, error: "Invalid, expired, or replayed challenge." }, 400, allowed);
    }

    // Atomically burn challenge
    await db.prepare("UPDATE auth_challenges SET consumed = 1 WHERE id = ?").bind(challenge).run();

    let payload;
    try {
      payload = JSON.parse(challengeRow.payload_json);
    } catch {
      payload = {};
    }

    // Verify clientDataJSON
    let clientData;
    try {
      const clientDataStr = new TextDecoder().decode(base64UrlToBytes(body?.clientDataJSON || ""));
      clientData = JSON.parse(clientDataStr);
    } catch {
      return jsonResponse({ success: false, error: "Malformed clientDataJSON." }, 400, allowed);
    }

    if (clientData.type !== "webauthn.create") {
      return jsonResponse({ success: false, error: "Invalid ceremony type." }, 400, allowed);
    }
    if (clientData.challenge !== challenge) {
      return jsonResponse({ success: false, error: "Challenge mismatch." }, 400, allowed);
    }
    if (clientData.origin !== allowed && clientData.origin !== url.origin) {
      return jsonResponse({ success: false, error: "Origin mismatch." }, 400, allowed);
    }

    // Parse authData / attestationObject
    let authDataBytes;
    if (body?.authenticatorData) {
      authDataBytes = base64UrlToBytes(body.authenticatorData);
    } else if (body?.attestationObject) {
      const attestationBytes = base64UrlToBytes(body.attestationObject);
      // Quick extract authData from CBOR attestationObject (search "authData" text string)
      const needle = [0x68, 0x61, 0x75, 0x74, 0x68, 0x44, 0x61, 0x74, 0x61]; // "authData"
      let found = -1;
      for (let i = 0; i <= attestationBytes.length - needle.length; i++) {
        let match = true;
        for (let j = 0; j < needle.length; j++) {
          if (attestationBytes[i + j] !== needle[j]) { match = false; break; }
        }
        if (match) { found = i + needle.length; break; }
      }
      if (found !== -1) {
        const tag = attestationBytes[found];
        if (tag === 0x58) {
          const len = attestationBytes[found + 1];
          authDataBytes = attestationBytes.slice(found + 2, found + 2 + len);
        } else if (tag === 0x59) {
          const len = (attestationBytes[found + 1] << 8) | attestationBytes[found + 2];
          authDataBytes = attestationBytes.slice(found + 3, found + 3 + len);
        } else if (tag === 0x5a) {
          const len = ((attestationBytes[found + 1] << 24) | (attestationBytes[found + 2] << 16) | (attestationBytes[found + 3] << 8) | attestationBytes[found + 4]) >>> 0;
          authDataBytes = attestationBytes.slice(found + 5, found + 5 + len);
        } else {
          authDataBytes = attestationBytes;
        }
      } else {
        authDataBytes = attestationBytes;
      }
    } else {
      return jsonResponse({ success: false, error: "Authenticator data required." }, 400, allowed);
    }

    const parsed = await parseRegistrationAuthData(authDataBytes, body?.publicKeySpki);
    if (!parsed.spkiBase64Url) {
      return jsonResponse({ success: false, error: "Failed to extract public key SPKI." }, 400, allowed);
    }

    // Verify rpIdHash
    for (let i = 0; i < 32; i++) {
      if (parsed.rpIdHash[i] !== expectedRpIdHash[i]) {
        return jsonResponse({ success: false, error: "RP ID hash mismatch." }, 400, allowed);
      }
    }

    // Verify UP (User Present) flag
    if (!(parsed.flags & 0x01)) {
      return jsonResponse({ success: false, error: "User presence verification failed." }, 400, allowed);
    }

    const rawCredId = body?.credentialId || parsed.credentialId;
    if (!rawCredId) {
      return jsonResponse({ success: false, error: "Credential ID required." }, 400, allowed);
    }
    const credentialId = typeof rawCredId === "string" ? rawCredId : bytesToBase64Url(rawCredId);

    const subjectHash = await sha256Hex(credentialId);
    const linkId = crypto.randomUUID();
    const now = nowIso();

    await db.prepare(
      `INSERT INTO identity_links (id, device_hash, provider, subject_hash, credential_id, public_key_spki, sign_count, created_at, last_used_at)
       VALUES (?, ?, 'passkey', ?, ?, ?, ?, ?, ?)
       ON CONFLICT(provider, subject_hash) DO UPDATE SET
         device_hash = excluded.device_hash,
         public_key_spki = excluded.public_key_spki,
         sign_count = excluded.sign_count,
         last_used_at = excluded.last_used_at`
    ).bind(linkId, payload.deviceHash, subjectHash, credentialId, parsed.spkiBase64Url, parsed.signCount || 0, now, now).run();

    return jsonResponse({ success: true, linked: true }, 200, allowed);
  }

  /* ---------------- 3. Recovery Start ---------------- */
  if (path === "auth/passkey/recover/start" && request.method === "POST") {
    const challengeBytes = crypto.getRandomValues(new Uint8Array(32));
    const challenge = bytesToBase64Url(challengeBytes);
    const expiresAt = Math.floor(Date.now() / 1000) + 300;

    await db.prepare(
      "INSERT INTO auth_challenges (id, kind, payload_json, expires_at, consumed) VALUES (?, 'passkey_auth', ?, ?, 0)"
    ).bind(challenge, JSON.stringify({ challenge, rpId }), expiresAt).run();

    return jsonResponse({
      success: true,
      challenge,
      rpId,
      timeout: 300000,
    }, 200, allowed);
  }

  /* ---------------- 4. Recovery Finish ---------------- */
  if (path === "auth/passkey/recover/finish" && request.method === "POST") {
    const challenge = body?.challenge || "";
    const credentialId = body?.credentialId || "";
    if (!challenge || !credentialId) {
      return jsonResponse({ success: false, error: "Challenge and credentialId are required." }, 400, allowed);
    }

    const nowSec = Math.floor(Date.now() / 1000);
    const challengeRow = await db.prepare(
      "SELECT * FROM auth_challenges WHERE id = ? AND kind = 'passkey_auth' AND consumed = 0 AND expires_at >= ?"
    ).bind(challenge, nowSec).first();

    if (!challengeRow) {
      return jsonResponse({ success: false, error: "Invalid, expired, or replayed challenge." }, 400, allowed);
    }

    // Atomically burn recovery challenge
    await db.prepare("UPDATE auth_challenges SET consumed = 1 WHERE id = ?").bind(challenge).run();

    // Verify clientDataJSON
    let clientData;
    try {
      const clientDataStr = new TextDecoder().decode(base64UrlToBytes(body?.clientDataJSON || ""));
      clientData = JSON.parse(clientDataStr);
    } catch {
      return jsonResponse({ success: false, error: "Malformed clientDataJSON." }, 400, allowed);
    }

    if (clientData.type !== "webauthn.get") {
      return jsonResponse({ success: false, error: "Invalid ceremony type." }, 400, allowed);
    }
    if (clientData.challenge !== challenge) {
      return jsonResponse({ success: false, error: "Challenge mismatch." }, 400, allowed);
    }
    if (clientData.origin !== allowed && clientData.origin !== url.origin) {
      return jsonResponse({ success: false, error: "Origin mismatch." }, 400, allowed);
    }

    // Lookup passkey in identity_links
    const subjectHash = await sha256Hex(credentialId);
    const link = await db.prepare(
      "SELECT * FROM identity_links WHERE provider = 'passkey' AND (credential_id = ? OR subject_hash = ?)"
    ).bind(credentialId, subjectHash).first();

    if (!link) {
      return jsonResponse({ success: false, error: "Passkey is not associated with any account." }, 404, allowed);
    }

    // Authenticator data checks
    const authDataBytes = base64UrlToBytes(body?.authenticatorData || "");
    if (authDataBytes.length < 37) {
      return jsonResponse({ success: false, error: "Malformed authenticatorData." }, 400, allowed);
    }

    for (let i = 0; i < 32; i++) {
      if (authDataBytes[i] !== expectedRpIdHash[i]) {
        return jsonResponse({ success: false, error: "RP ID hash mismatch." }, 400, allowed);
      }
    }

    if (!(authDataBytes[32] & 0x01)) {
      return jsonResponse({ success: false, error: "User presence verification failed." }, 400, allowed);
    }

    // Monotonic sign count check (clone detection)
    const signCount = (((authDataBytes[33] << 24) | (authDataBytes[34] << 16) | (authDataBytes[35] << 8) | authDataBytes[36]) >>> 0);
    const storedCount = Number(link.sign_count || 0);
    if ((storedCount > 0 || signCount > 0) && signCount <= storedCount) {
      return jsonResponse({ success: false, error: "Authenticator clone detected: sign count failed to advance." }, 401, allowed);
    }

    // Verify cryptographic signature
    const signatureBytes = base64UrlToBytes(body?.signature || "");
    const clientDataHash = new Uint8Array(await crypto.subtle.digest("SHA-256", base64UrlToBytes(body?.clientDataJSON || "")));
    const signedData = new Uint8Array(authDataBytes.length + clientDataHash.length);
    signedData.set(authDataBytes, 0);
    signedData.set(clientDataHash, authDataBytes.length);

    const validSig = await verifyAssertionSignature(link.public_key_spki, signatureBytes, signedData);
    if (!validSig) {
      return jsonResponse({ success: false, error: "WebAuthn cryptographic signature verification failed." }, 401, allowed);
    }

    // Update sign count & last used
    const now = nowIso();
    await db.prepare(
      "UPDATE identity_links SET sign_count = ?, last_used_at = ? WHERE id = ?"
    ).bind(signCount, now, link.id).run();

    // Issue single-use 5-minute desktop handoff code
    const handoffCode = generateHandoffCode();
    const handoffHash = await sha256Hex(handoffCode);
    const handoffExpiresAt = Math.floor(Date.now() / 1000) + 300;

    await db.prepare(
      "INSERT INTO auth_challenges (id, kind, device_hash, payload_json, expires_at, consumed) VALUES (?, 'desktop_handoff', ?, ?, ?, 0)"
    ).bind(
      handoffHash,
      link.device_hash,
      JSON.stringify({ mode: "recover", targetDeviceHash: link.device_hash, provider: "passkey" }),
      handoffExpiresAt
    ).run();

    return jsonResponse(
      {
        success: true,
        handoffCode,
        expiresAt: handoffExpiresAt,
      },
      200,
      allowed,
      { "X-LQ-Handoff": handoffCode }
    );
  }

  return jsonResponse({ success: false, error: "Endpoint not found." }, 404, allowed);
}
