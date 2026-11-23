/**
 * useUpdater — Tauri v2 plugin-updater state machine hook.
 *
 * Lifecycle: idle → checking → available | not-available → downloading → downloaded → idle
 *            any state → error (recoverable via retry)
 *
 * Safe in dev: checks are skipped when running in local dev / unpackaged mode.
 * Includes dev-only debug controls to preview and simulate all update states.
 */

import { useCallback, useEffect, useRef, useState } from "react";
import { invoke } from "@tauri-apps/api/core";
import { check as tauriCheck, type Update } from "@tauri-apps/plugin-updater";
import { relaunch } from "@tauri-apps/plugin-process";
import { isTauriRuntime } from "../platform/detect";
import { CURRENT_VERSION } from "../data/changelog";

// Types

export type UpdatePhase =
  | { phase: "idle" }
  | { phase: "checking" }
  | { phase: "available"; version: string; notes: string; pubDate: string }
  | { phase: "not-available"; currentVersion: string }
  | { phase: "downloading"; percent: number; bytesDownloaded: number; totalBytes: number; bytesPerSec: number }
  | { phase: "downloaded"; version: string }
  | { phase: "install-mismatch"; version: string; currentVersion: string }
  | { phase: "error"; message: string; retryable: boolean };

export type ReleaseChannel = "stable" | "beta";

export interface UseUpdaterOptions {
  /** Update feed selected in Settings → About. Defaults to stable. */
  channel?: ReleaseChannel;
  /** Local device id. Only a SHA-256 prefix ever leaves the machine, for rollout bucketing. */
  deviceId?: string | null;
}

export interface UseUpdaterReturn {
  state: UpdatePhase;
  channel: ReleaseChannel;
  checkForUpdates: () => Promise<void>;
  downloadAndInstall: () => Promise<void>;
  relaunchApp: () => Promise<void>;
  retryUpdate: () => Promise<void>;
  dismissError: () => void;
  dismissUpdate: () => void;
  isDev: boolean;
  setDevState: (phase: UpdatePhase) => void;
}

// Constants

const STARTUP_DELAY_MS = 5_000;
const PERIODIC_INTERVAL_MS = 4 * 60 * 60 * 1_000; // 4 hours

// Helpers

/** Parse "vX.Y.Z(-prerelease)" into [major, minor, patch]. Returns null on garbage. */
function parseSemver(version: string): [number, number, number] | null {
  const match = version
    .trim()
    .replace(/^v/i, "")
    .match(/^(\d+)\.(\d+)\.(\d+)/);
  if (!match) return null;
  return [Number(match[1]), Number(match[2]), Number(match[3])];
}

/** True when a is strictly greater than b. Unparseable versions never compare greater. */
export function isSemverGreater(a: string, b: string): boolean {
  const left = parseSemver(a);
  const right = parseSemver(b);
  if (!left || !right) return false;
  for (let i = 0; i < 3; i += 1) {
    if (left[i] !== right[i]) return left[i] > right[i];
  }
  return false;
}

/**
 * Non-reversible rollout key for the edge. The raw device id never leaves the machine:
 * we send a truncated SHA-256 of a namespaced value, which is only useful for stable
 * bucketing, never for identification.
 */
async function rolloutDeviceKey(deviceId: string | null | undefined): Promise<string> {
  const raw = String(deviceId || "").trim();
  if (!raw) return "";
  try {
    const digest = await crypto.subtle.digest(
      "SHA-256",
      new TextEncoder().encode(`lunarquest-rollout:${raw}`)
    );
    return [...new Uint8Array(digest)]
      .map((byte) => byte.toString(16).padStart(2, "0"))
      .join("")
      .slice(0, 32);
  } catch {
    return "";
  }
}

/** True when a >= b numerically. Unparseable versions fall back to string equality. */
function isSemverAtLeast(a: string, b: string): boolean {
  const left = parseSemver(a);
  const right = parseSemver(b);
  if (!left || !right) return a === b;
  for (let i = 0; i < 3; i += 1) {
    if (left[i] !== right[i]) return left[i] > right[i];
  }
  return true;
}

// Update-attempt persistence (anti-loop safeguard)
//
// When the updater finishes staging an install we record the target version.
// If the app relaunches and the running binary is STILL older than that target,
// the installer wrote to a different path or the payload was stale — prompting
// again would loop forever, so we surface a diagnostic instead.

const ATTEMPT_STORAGE_KEY = "lunarquest:update-attempt";

interface UpdateAttempt {
  version: string;
  attempts: number;
  attemptedAt: number;
}

function readUpdateAttempt(): UpdateAttempt | null {
  try {
    const raw = localStorage.getItem(ATTEMPT_STORAGE_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw) as Partial<UpdateAttempt>;
    if (typeof parsed.version !== "string" || typeof parsed.attempts !== "number") {
      return null;
    }
    return {
      version: parsed.version,
      attempts: parsed.attempts,
      attemptedAt: typeof parsed.attemptedAt === "number" ? parsed.attemptedAt : 0,
    };
  } catch {
    return null;
  }
}

function writeUpdateAttempt(version: string): void {
  try {
    const previous = readUpdateAttempt();
    const attempt: UpdateAttempt = {
      version,
      attempts: previous?.version === version ? previous.attempts + 1 : 1,
      attemptedAt: Date.now(),
    };
    localStorage.setItem(ATTEMPT_STORAGE_KEY, JSON.stringify(attempt));
  } catch {
    // Storage unavailable — the safeguard degrades to a single-session check.
  }
}

function clearUpdateAttempt(): void {
  try {
    localStorage.removeItem(ATTEMPT_STORAGE_KEY);
  } catch {
    // ignore
  }
}

export function isPackaged(): boolean {
  if (import.meta.env.DEV) return false;
  return isTauriRuntime();
}

function formatError(err: unknown): string {
  if (err instanceof Error) {
    const msg = err.message;
    if (/signature|minisign|crypto/i.test(msg)) {
      return "Signature verification failed: update signature does not match publisher public key.";
    }
    if (/gzip|tar|archive|decoder|extract/i.test(msg)) {
      return "Update archive format incompatible. Please download the standalone installer.";
    }
    if (/permission|access denied|operation not permitted|eacces/i.test(msg)) {
      return "Installation blocked by OS permissions or security software. Try running as administrator.";
    }
    return msg;
  }
  if (typeof err === "string") return err;
  return "Unable to complete update check. Check network connectivity or download directly.";
}

// Hook

export function useUpdater(options: UseUpdaterOptions = {}): UseUpdaterReturn {
  const [state, setState] = useState<UpdatePhase>({ phase: "idle" });
  const channel: ReleaseChannel = options.channel === "beta" ? "beta" : "stable";
  const deviceId = options.deviceId ?? null;

  const pendingUpdate = useRef<Update | null>(null);
  const downloadingRef = useRef(false);
  const headersRef = useRef<Record<string, string>>({ "X-LQ-Channel": channel });
  const isDev = !isPackaged();

  // checkForUpdates
  const checkForUpdates = useCallback(async (): Promise<void> => {
    if (!isPackaged()) {
      setState({ phase: "checking" });
      await new Promise((r) => setTimeout(r, 600));
      setState({
        phase: "not-available",
        currentVersion: `${CURRENT_VERSION} (dev mode)`,
      });
      return;
    }

    setState({ phase: "checking" });

    try {
      // The edge selects the feed from this header and buckets a partial rollout from the
      // hashed device key. Both are stable for the lifetime of the hook.
      const headers: Record<string, string> = { "X-LQ-Channel": channel };
      const deviceKey = await rolloutDeviceKey(deviceId);
      if (deviceKey) headers["X-LQ-Device"] = deviceKey;
      headersRef.current = headers;

      const update = await tauriCheck({ headers });
      const currentVersion = update?.currentVersion || CURRENT_VERSION;

      if (!update?.available) {
        pendingUpdate.current = null;
        // A previously attempted install that never materialised is now moot —
        // either the channel moved on or the user is already current.
        const attempt = readUpdateAttempt();
        if (attempt && isSemverAtLeast(currentVersion, attempt.version)) {
          clearUpdateAttempt();
        }
        setState({ phase: "not-available", currentVersion });
        return;
      }

      // Strict semver gate: only prompt when the remote build is genuinely newer.
      // String inequality ("1.8.10" !== "1.8.9") would misfire on equal or older builds.
      if (!isSemverGreater(update.version, currentVersion)) {
        pendingUpdate.current = null;
        setState({ phase: "not-available", currentVersion });
        return;
      }

      // Anti-loop guard: only surface mismatch if at least 3 attempts failed to prevent endless loops.
      const attempt = readUpdateAttempt();
      if (attempt && attempt.attempts >= 3 && attempt.version === update.version && !isSemverAtLeast(currentVersion, attempt.version)) {
        pendingUpdate.current = null;
        setState({
          phase: "install-mismatch",
          version: update.version,
          currentVersion,
        });
        return;
      }

      pendingUpdate.current = update;
      setState({
        phase: "available",
        version: update.version,
        notes: update.body ?? "",
        pubDate: update.date ?? new Date().toISOString(),
      });
    } catch (err) {
      setState({
        phase: "error",
        message: formatError(err),
        retryable: true,
      });
    }
  }, [channel, deviceId]);

  // downloadAndInstall
  const downloadAndInstall = useCallback(async (): Promise<void> => {
    // In dev mode, simulate realistic download ticks if triggered
    if (!isPackaged() && !pendingUpdate.current) {
      if (downloadingRef.current) return;
      downloadingRef.current = true;
      const total = 42 * 1024 * 1024;
      for (let p = 5; p <= 100; p += 15) {
        setState({
          phase: "downloading",
          percent: p,
          bytesDownloaded: Math.round((p / 100) * total),
          totalBytes: total,
          bytesPerSec: 3.5 * 1024 * 1024,
        });
        await new Promise((r) => setTimeout(r, 350));
      }
      downloadingRef.current = false;
      setState({ phase: "downloaded", version: CURRENT_VERSION });
      return;
    }

    const update = pendingUpdate.current;
    if (!update || downloadingRef.current) return;

    downloadingRef.current = true;
    const downloadedVersion = update.version;
    let downloadStartTime = Date.now();
    let lastBytes = 0;
    let attemptRecorded = false;

    setState({
      phase: "downloading",
      percent: 0,
      bytesDownloaded: 0,
      totalBytes: 0,
      bytesPerSec: 0,
    });

    try {
      // Kill emulated runner children BEFORE install: on Windows the updater
      // exits via process::exit and NSIS overwrites LunarQuest.exe — any
      // surviving child process or locked file makes the update silently fail.
      await invoke("prepare_for_update").catch(() => undefined);
      await update.downloadAndInstall((event) => {
        switch (event.event) {
          case "Started": {
            downloadStartTime = Date.now();
            lastBytes = 0;
            setState({
              phase: "downloading",
              percent: 0,
              bytesDownloaded: 0,
              totalBytes: event.data.contentLength ?? 0,
              bytesPerSec: 0,
            });
            break;
          }
          case "Progress": {
            const downloaded = event.data.chunkLength;
            const now = Date.now();
            const elapsed = Math.max((now - downloadStartTime) / 1_000, 0.001);
            setState((prev) => {
              if (prev.phase !== "downloading") return prev;
              const nextBytes = prev.bytesDownloaded + downloaded;
              const percent =
                prev.totalBytes > 0
                  ? Math.min(100, Math.round((nextBytes / prev.totalBytes) * 100))
                  : 0;
              const bytesPerSec = Math.round((nextBytes - lastBytes) / elapsed);
              lastBytes = nextBytes;
              return { ...prev, bytesDownloaded: nextBytes, percent, bytesPerSec };
            });
            break;
          }
          case "Finished": {
            // Record the install attempt BEFORE relaunch so a post-relaunch
            // version check can detect a silent install failure.
            attemptRecorded = true;
            writeUpdateAttempt(downloadedVersion);
            setState({ phase: "downloaded", version: downloadedVersion });
            break;
          }
        }
      }, { headers: headersRef.current });

      if (!attemptRecorded) {
        writeUpdateAttempt(downloadedVersion);
      }
      setState({ phase: "downloaded", version: downloadedVersion });
    } catch (err) {
      setState({
        phase: "error",
        message: formatError(err),
        retryable: true,
      });
    } finally {
      downloadingRef.current = false;
    }
  }, []);

  // relaunchApp
  const relaunchApp = useCallback(async (): Promise<void> => {
    if (!isPackaged()) {
      setState({ phase: "idle" });
      return;
    }
    try {
      await relaunch();
    } catch (err) {
      setState({
        phase: "error",
        message: `Failed to relaunch: ${formatError(err)}`,
        retryable: false,
      });
    }
  }, []);

  const retryUpdate = useCallback(async (): Promise<void> => {
    clearUpdateAttempt();
    await checkForUpdates();
  }, [checkForUpdates]);

  // dismissError / dismissUpdate
  const dismissError = useCallback(() => {
    setState({ phase: "idle" });
  }, []);

  const dismissUpdate = useCallback(() => {
    setState({ phase: "idle" });
  }, []);

  // Dev state override
  const setDevState = useCallback((phase: UpdatePhase) => {
    setState(phase);
  }, []);

  // A channel switch invalidates any manifest from the other feed.
  useEffect(() => {
    pendingUpdate.current = null;
    setState({ phase: "idle" });
  }, [channel]);

  // Startup auto-check (5s delay) + periodic 4-hour check
  useEffect(() => {
    if (!isPackaged()) return;

    const startupTimer = setTimeout(() => {
      void checkForUpdates();
    }, STARTUP_DELAY_MS);

    const intervalTimer = setInterval(() => {
      void checkForUpdates();
    }, PERIODIC_INTERVAL_MS);

    return () => {
      clearTimeout(startupTimer);
      clearInterval(intervalTimer);
    };
  }, [checkForUpdates]);

  return {
    state,
    channel,
    checkForUpdates,
    downloadAndInstall,
    relaunchApp,
    retryUpdate,
    dismissError,
    dismissUpdate,
    isDev,
    setDevState,
  };
}
