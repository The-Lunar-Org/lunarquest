/**
 * Stateless SHA-256 proof-of-work for unauthenticated support submissions.
 *
 * Support tickets and screenshot uploads are the only unauthenticated write paths that can
 * allocate D1 rows and R2 objects. A Cloudflare Turnstile token is preferred when
 * `TURNSTILE_SECRET` is configured; otherwise the client must solve a short SHA-256 puzzle
 * before the Worker will touch D1 or R2.
 *
 * The challenge is self-contained: `<expires>.<nonce>.<hmac>` where the HMAC is keyed by the
 * deployment pepper. Nothing is stored server-side, so a flood cannot grow the challenge table,
 * and an expired or tampered challenge fails closed.
 */

import { sha256Hex, timingSafeEqual } from "./core.js";

export const POW_DIFFICULTY = 4;
export const POW_TTL_MS = 10 * 60 * 1000;
const POW_MAX_FUTURE_SKEW_MS = 60 * 1000;
const encoder = new TextEncoder();

async function hmacHex(secret, message) {
  const key = await crypto.subtle.importKey(
    "raw",
    encoder.encode(String(secret || "")),
    { name: "HMAC", hash: "SHA-256" },
    false,
    ["sign"]
  );
  const signature = await crypto.subtle.sign("HMAC", key, encoder.encode(message));
  return [...new Uint8Array(signature)].map((byte) => byte.toString(16).padStart(2, "0")).join("");
}

/** Issue a fresh challenge. The client receives only the opaque token and the target difficulty. */
export async function issuePowChallenge(secret, now = Date.now()) {
  const expires = now + POW_TTL_MS;
  const nonce = crypto.randomUUID().replace(/-/g, "");
  const body = `${expires}.${nonce}`;
  const mac = await hmacHex(secret, `pow:${body}`);
  return {
    challenge: `${body}.${mac}`,
    difficulty: POW_DIFFICULTY,
    expiresAt: expires,
  };
}

/**
 * Verify a solved challenge. Returns false for any malformed, expired, re-keyed, or unsolved
 * proof — the caller must fail closed rather than treating an exception as success.
 */
export async function verifyPow(
  secret,
  challenge,
  solution,
  { difficulty = POW_DIFFICULTY, now = Date.now() } = {}
) {
  if (typeof challenge !== "string" || typeof solution !== "string") return false;
  if (!/^[A-Za-z0-9]{1,64}$/.test(solution)) return false;

  const parts = challenge.split(".");
  if (parts.length !== 3) return false;
  const [expiresRaw, nonce, mac] = parts;
  const expires = Number(expiresRaw);
  if (!Number.isInteger(expires)) return false;
  if (expires < now || expires > now + POW_TTL_MS + POW_MAX_FUTURE_SKEW_MS) return false;
  if (!/^[0-9a-f]{16,64}$/.test(nonce) || !/^[0-9a-f]{64}$/.test(mac)) return false;

  const expected = await hmacHex(secret, `pow:${expiresRaw}.${nonce}`);
  if (!timingSafeEqual(expected, mac)) return false;

  const digest = await sha256Hex(`pow:${challenge}:${solution}`);
  return digest.startsWith("0".repeat(Math.max(1, Math.min(8, Number(difficulty) || POW_DIFFICULTY))));
}

/** Verify a Turnstile token when the deployment has a secret configured. */
export async function verifyTurnstile(secret, token, remoteIp) {
  if (!secret || typeof token !== "string" || token.length < 8 || token.length > 4096) return false;
  const form = new URLSearchParams({ secret, response: token });
  if (remoteIp) form.set("remoteip", remoteIp);
  try {
    const response = await fetch("https://challenges.cloudflare.com/turnstile/v0/siteverify", {
      method: "POST",
      body: form,
    });
    if (!response.ok) return false;
    const result = await response.json();
    return result?.success === true;
  } catch {
    return false;
  }
}

export const __securityInternals = { hmacHex };
