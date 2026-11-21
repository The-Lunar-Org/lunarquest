#!/usr/bin/env node
/**
 * Minisign payload verification for the LunarQuest release pipeline.
 *
 * The existing pre-publish guards only validated that a `.sig` file *looks* like a minisign
 * signature and that its trusted comment mentions the right version. None of them proved that
 * the signature actually covers the bytes being published, so an artifact regenerated after
 * signing (or copied over an older, signed payload) could still ship. This module performs the
 * real cryptographic check the Tauri updater performs at install time:
 *
 *   1. Ed25519 over BLAKE2b-512(payload)        — the data signature
 *   2. Ed25519 over (dataSignature || comment)  — the trusted-comment signature
 *
 * Only Node built-ins are used, so the check works in CI with no extra tooling.
 */
import crypto from "node:crypto";
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

const moduleRoot = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");

/** Decode a minisign public key given either a two-line key file or a raw 42-byte base64 blob. */
export function decodeUpdaterPublicKey(encoded) {
  if (typeof encoded !== "string" || !encoded.trim()) {
    throw new Error("empty updater public key");
  }
  const raw = Buffer.from(encoded.trim(), "base64");
  const asText = raw.toString("utf8");
  let bytes = raw;
  if (asText.trimStart().startsWith("untrusted comment:")) {
    const lines = asText.trim().split(/\r?\n/);
    if (lines.length < 2) {
      throw new Error("updater public key file has no key line");
    }
    bytes = Buffer.from(lines[1].trim(), "base64");
  }
  if (bytes.length !== 42) {
    throw new Error(`updater public key has ${bytes.length} bytes, expected 42`);
  }
  const algorithm = bytes.subarray(0, 2).toString("ascii");
  if (algorithm !== "Ed" && algorithm !== "ED") {
    throw new Error(`unsupported minisign public key algorithm: ${algorithm}`);
  }
  const keyId = Buffer.from(bytes.subarray(2, 10));
  const key = crypto.createPublicKey({
    key: {
      kty: "OKP",
      crv: "Ed25519",
      x: bytes.subarray(10, 42).toString("base64url"),
    },
    format: "jwk",
  });
  return { encoded: encoded.trim(), key, keyId };
}

/** Decode the updater public key embedded in `src-tauri/tauri.conf.json`. */
export function loadUpdaterPublicKey(configPath = path.join(moduleRoot, "src-tauri/tauri.conf.json")) {
  const config = JSON.parse(fs.readFileSync(configPath, "utf8"));
  const encoded = config?.plugins?.updater?.pubkey;
  if (typeof encoded !== "string" || !encoded.trim()) {
    throw new Error("tauri.conf.json has no updater public key");
  }
  return decodeUpdaterPublicKey(encoded);
}

/**
 * Verify a base64-encoded minisign signature string against a payload file.
 * Returns `{ ok: true, trustedComment }` or `{ ok: false, error }`. Never throws.
 */
export function verifyMinisignSignatureText(payloadPath, signatureText, publicKey) {
  try {
    if (!publicKey || !publicKey.key) {
      return { ok: false, error: "no updater public key supplied" };
    }
    const rawSignature = String(signatureText || "").trim();
    // `.sig` files are base64 of the four-line minisign document, but accepting the raw document
    // too keeps the verifier usable with published minisign vectors and future formats.
    const decoded = rawSignature.startsWith("untrusted comment:")
      ? rawSignature
      : Buffer.from(rawSignature, "base64").toString("utf8");
    const lines = decoded.trim().split(/\r?\n/);
    if (lines.length !== 4) {
      return { ok: false, error: `malformed signature: ${lines.length} lines, expected 4` };
    }
    if (!lines[0].startsWith("untrusted comment:")) {
      return { ok: false, error: "malformed signature: missing untrusted comment" };
    }
    if (!lines[2].startsWith("trusted comment: ")) {
      return { ok: false, error: "malformed signature: missing trusted comment" };
    }

    const blob = Buffer.from(lines[1].trim(), "base64");
    if (blob.length !== 74) {
      return { ok: false, error: `malformed signature body: ${blob.length} bytes, expected 74` };
    }
    const algorithm = blob.subarray(0, 2).toString("ascii");
    if (algorithm !== "ED" && algorithm !== "Ed") {
      return { ok: false, error: `unsupported signature algorithm: ${algorithm}` };
    }
    if (!blob.subarray(2, 10).equals(publicKey.keyId)) {
      return { ok: false, error: "signature key id does not match the updater public key" };
    }
    const signature = blob.subarray(10, 74);

    const payload = fs.readFileSync(payloadPath);
    const message =
      algorithm === "ED" ? crypto.createHash("blake2b512").update(payload).digest() : payload;
    if (!crypto.verify(null, message, publicKey.key, signature)) {
      return { ok: false, error: "payload does not match the signature (tampered or stale build)" };
    }

    const globalSignature = Buffer.from(lines[3].trim(), "base64");
    if (globalSignature.length !== 64) {
      return {
        ok: false,
        error: `malformed global signature: ${globalSignature.length} bytes, expected 64`,
      };
    }
    const trustedComment = lines[2].slice("trusted comment: ".length);
    const globalMessage = Buffer.concat([signature, Buffer.from(trustedComment, "utf8")]);
    if (!crypto.verify(null, globalMessage, publicKey.key, globalSignature)) {
      return { ok: false, error: "trusted comment is not bound to the signature" };
    }

    return { ok: true, trustedComment };
  } catch (error) {
    return { ok: false, error: `signature verification failed: ${error?.message || error}` };
  }
}

/** Verify `<payload>.sig` against `<payload>` using the configured updater public key. */
export function verifyMinisignPayload(payloadPath, signaturePath, publicKey = loadUpdaterPublicKey()) {
  if (!fs.existsSync(payloadPath)) {
    return { ok: false, error: `payload not found: ${payloadPath}` };
  }
  if (!fs.existsSync(signaturePath)) {
    return { ok: false, error: `signature not found: ${signaturePath}` };
  }
  return verifyMinisignSignatureText(
    payloadPath,
    fs.readFileSync(signaturePath, "utf8"),
    publicKey
  );
}

/** True when a trusted comment binds the exact release version. */
export function trustedCommentBindsVersion(trustedComment, version) {
  const match = String(trustedComment || "").match(/version:([^\s]+)/);
  if (!match) return false;
  return match[1].replace(/^v/, "") === String(version).replace(/^v/, "");
}
