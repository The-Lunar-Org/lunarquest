/**
 * Support-media validation, scrubbing, and storage keys.
 *
 * Zero-trust rules enforced at the edge, never in the client:
 *   - magic-byte sniffing only: PNG, JPEG, WebP. A declared Content-Type is a hint, not proof.
 *   - 1.5 MB per image, 3 per ticket, 4.5 MB total.
 *   - 5 attachment uploads per hour per `CF-Connecting-IP` (hashed, never stored raw).
 *   - diagnostics are rebuilt from a whitelist and scrubbed of paths, IPs, and emails.
 *
 * Every helper here is pure so the regression suite can pin the behaviour without a Worker.
 */

export const MAX_ATTACHMENT_BYTES = 1_500_000;
export const MAX_ATTACHMENTS_PER_TICKET = 3;
export const MAX_TOTAL_ATTACHMENT_BYTES = 4_500_000;
export const ATTACHMENT_UPLOAD_LIMIT_PER_HOUR = 5;
export const MAX_DIAGNOSTICS_BYTES = 8192;

/**
 * Deployment-wide R2 circuit breakers. Per-IP limits stop one caller; these stop a distributed
 * flood that would otherwise turn support screenshots into an unbounded storage bill.
 * Both counters live in the D1 `rate_limits` table under a fixed `global:` key, so they are
 * shared by every isolate and need no new table.
 */
export const GLOBAL_ATTACHMENT_BYTES_PER_DAY = 250_000_000;
export const GLOBAL_ATTACHMENT_UPLOADS_PER_DAY = 200;
/** Global daily ceilings for text support tickets and single-use PoW challenge rows. */
export const GLOBAL_SUPPORT_TICKETS_PER_DAY = 1_000;
export const GLOBAL_SUPPORT_POW_PER_DAY = 2_000;

const ALLOWED_MIME = new Set(["image/png", "image/jpeg", "image/webp"]);

function startsWith(bytes, signature, offset = 0) {
  if (bytes.length < offset + signature.length) return false;
  for (let i = 0; i < signature.length; i += 1) {
    if (bytes[offset + i] !== signature[i]) return false;
  }
  return true;
}

/** Return the sniffed image MIME type, or null when the bytes are not PNG/JPEG/WebP. */
export function sniffImageType(bytes) {
  if (!(bytes instanceof Uint8Array) || bytes.length < 12) return null;
  if (startsWith(bytes, [0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a])) return "image/png";
  if (startsWith(bytes, [0xff, 0xd8, 0xff])) return "image/jpeg";
  if (
    startsWith(bytes, [0x52, 0x49, 0x46, 0x46]) && // RIFF
    startsWith(bytes, [0x57, 0x45, 0x42, 0x50], 8) // WEBP
  ) {
    return "image/webp";
  }
  return null;
}

export function extensionForMime(mime) {
  switch (mime) {
    case "image/png":
      return "png";
    case "image/jpeg":
      return "jpg";
    case "image/webp":
      return "webp";
    default:
      return "bin";
  }
}

/**
 * Strict base64 decode with a hard byte ceiling. Rejects whitespace, URL-safe alphabets,
 * and anything that inflates past `maxBytes` — the ceiling is checked before allocation.
 */
export function decodeBase64Strict(value, maxBytes = MAX_ATTACHMENT_BYTES) {
  if (typeof value !== "string" || value.length === 0) return { error: "missing data" };
  if (!/^[A-Za-z0-9+/]+={0,2}$/.test(value)) return { error: "invalid base64" };
  const padding = value.endsWith("==") ? 2 : value.endsWith("=") ? 1 : 0;
  const decodedLength = Math.floor((value.length * 3) / 4) - padding;
  if (decodedLength <= 0) return { error: "empty payload" };
  if (decodedLength > maxBytes) return { error: "attachment too large" };
  let binary;
  try {
    binary = atob(value);
  } catch {
    return { error: "invalid base64" };
  }
  const bytes = new Uint8Array(binary.length);
  for (let i = 0; i < binary.length; i += 1) bytes[i] = binary.charCodeAt(i);
  return { bytes, length: bytes.length };
}

/** Basename-only, printable, length-bounded file name for Content-Disposition. */
export function sanitizeAttachmentName(value, mime = "image/webp") {
  const extension = extensionForMime(mime);
  let base = String(value || "")
    .replace(/[\u0000-\u001f\u007f\u202a-\u202e\u2066-\u2069]/g, "")
    .split(/[\\/]/)
    .pop()
    .replace(/[^\w .-]/g, "")
    .trim()
    .replace(/^\.+/, "")
    .slice(0, 70);
  if (!base) return `screenshot.${extension}`;
  if (!/\.[A-Za-z0-9]{1,5}$/.test(base)) base = `${base}.${extension}`;
  return base;
}

export function isSafeAttachmentId(value) {
  return /^att_[0-9a-f-]{36}$/i.test(String(value || ""));
}

export function isSafeTicketId(value) {
  return /^[A-Za-z0-9-]{6,64}$/.test(String(value || ""));
}

export function attachmentStorageKey(ticketId, attachmentId, mime) {
  return `support/${ticketId}/${attachmentId}.${extensionForMime(mime)}`;
}

/** Redact the PII we never want in a support ticket. */
export function scrubDiagnosticText(value, maxLength = 240) {
  return String(value ?? "")
    .replace(/[\u0000-\u001f\u007f\u202a-\u202e\u2066-\u2069]/g, "")
    .replace(/[A-Za-z]:\\Users\\[^\\\s]+/gi, "C:\\Users\\<user>")
    .replace(/\/Users\/[^/\s]+/g, "/Users/<user>")
    .replace(/\/(?:home|root)\/[^/\s]+/g, "/home/<user>")
    .replace(/\b\d{1,3}(?:\.\d{1,3}){3}\b/g, "<ip>")
    .replace(/\b(?:[0-9a-f]{0,4}:){2,7}[0-9a-f]{1,4}\b/gi, "<ip>")
    .replace(/[A-Za-z0-9._%+-]+@[A-Za-z0-9.-]+\.[A-Za-z]{2,}/g, "<email>")
    // Diagnostic text must never trip the charter credential shield downstream.
    .replace(/\b(?:password|passwd|token|secret|authorization|api[_-]?key)\s*[=:]\s*["']?[^\s"']+["']?/gi, "<redacted>")
    .replace(/\b(password|authorization|bearer)\b/gi, "<redacted>")
    .replace(/\s+/g, " ")
    .trim()
    .slice(0, maxLength);
}

const DIAGNOSTIC_SCALARS = [
  "os",
  "arch",
  "version",
  "channel",
  "runtime",
  "ipcSocket",
  "ipcClient",
  "runnerStatus",
  "runnerIntegrity",
  "discordRunning",
  "activeProcesses",
  "appUptimeSeconds",
  "extensionInstalled",
];

/**
 * Rebuild diagnostics from a strict whitelist. Unknown keys are dropped rather than
 * sanitized: an attacker must not be able to park arbitrary blobs in the support table.
 */
export function sanitizeDiagnostics(input) {
  if (!input || typeof input !== "object" || Array.isArray(input)) return "{}";
  const out = {};
  for (const key of DIAGNOSTIC_SCALARS) {
    const value = input[key];
    if (value === undefined || value === null) continue;
    if (typeof value === "boolean") out[key] = value;
    else if (typeof value === "number" && Number.isFinite(value)) out[key] = value;
    else if (typeof value === "string") out[key] = scrubDiagnosticText(value, 160);
  }
  if (Array.isArray(input.errors)) {
    out.errors = input.errors
      .slice(0, 20)
      .map((entry) => scrubDiagnosticText(entry, 240))
      .filter((entry) => entry.length > 0);
  }
  const serialized = JSON.stringify(out);
  if (serialized.length <= MAX_DIAGNOSTICS_BYTES) return serialized;

  // Never slice serialized JSON (that yields invalid JSON). Drop detail until it fits.
  const trimmed = { ...out, errors: (out.errors || []).slice(0, 5), truncated: true };
  const trimmedSerialized = JSON.stringify(trimmed);
  if (trimmedSerialized.length <= MAX_DIAGNOSTICS_BYTES) return trimmedSerialized;
  return JSON.stringify({
    os: out.os,
    arch: out.arch,
    version: out.version,
    channel: out.channel,
    truncated: true,
  });
}

export const __securityInternals = {
  ALLOWED_MIME,
  DIAGNOSTIC_SCALARS,
  startsWith,
};
