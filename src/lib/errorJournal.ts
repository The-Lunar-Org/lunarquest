/**
 * Small, bounded error journal for support diagnostics.
 *
 * Only the last 20 messages are retained, with paths, IPs, emails, and token-shaped strings
 * redacted before they ever reach a ticket. Nothing is persisted or transmitted unless the
 * user explicitly enables "Attach diagnostics" in the support modal.
 */

const MAX_ENTRIES = 20;
const MAX_MESSAGE_LENGTH = 240;

const REDACTIONS: Array<[RegExp, string]> = [
  [/[A-Za-z]:\\Users\\[^\\\s]+/gi, "C:\\Users\\<user>"],
  [/\/Users\/[^/\s]+/g, "/Users/<user>"],
  [/\/(?:home|root)\/[^/\s]+/g, "/home/<user>"],
  [/\b\d{1,3}(?:\.\d{1,3}){3}\b/g, "<ip>"],
  [/\b(?:[0-9a-f]{0,4}:){2,7}[0-9a-f]{1,4}\b/gi, "<ip>"],
  [/[A-Za-z0-9._%+-]+@[A-Za-z0-9.-]+\.[A-Za-z]{2,}/g, "<email>"],
  [/\b(?:Bearer|Basic)\s+[A-Za-z0-9._~+/-]+=*/gi, "<redacted>"],
  [/\b[A-Za-z0-9_-]{32,}\b/g, "<token>"],
  [/\b(password|authorization|token|secret)\b/gi, "<redacted>"],
];

function scrub(value: string): string {
  let text = value;
  for (const [pattern, replacement] of REDACTIONS) {
    text = text.replace(pattern, replacement);
  }
  return text
    .replace(/[\u0000-\u001f\u007f\u202a-\u202e\u2066-\u2069]/g, " ")
    .replace(/\s+/g, " ")
    .trim()
    .slice(0, MAX_MESSAGE_LENGTH);
}

const entries: string[] = [];

export function recordError(error: unknown): void {
  const raw =
    error instanceof Error
      ? `${error.name}: ${error.message}`
      : typeof error === "string"
        ? error
        : (() => {
            try {
              return JSON.stringify(error);
            } catch {
              return "Unknown error";
            }
          })();
  const cleaned = scrub(raw || "");
  if (!cleaned) return;
  entries.push(`${new Date().toISOString()} ${cleaned}`);
  if (entries.length > MAX_ENTRIES) entries.splice(0, entries.length - MAX_ENTRIES);
}

export function getRecentErrors(): string[] {
  return [...entries];
}

export function clearErrorJournal(): void {
  entries.length = 0;
}
