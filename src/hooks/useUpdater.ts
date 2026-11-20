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
import { check as tauriCheck, type Update } from "@tauri-apps/plugin-updater";
import { relaunch } from "@tauri-apps/plugin-process";
import { isTauriRuntime } from "../platform/detect";
import { CURRENT_VERSION } from "../data/changelog";

// ---------------------------------------------------------------------------
// Types
// ---------------------------------------------------------------------------

export type UpdatePhase =
  | { phase: "idle" }
  | { phase: "checking" }
  | { phase: "available"; version: string; notes: string; pubDate: string }
  | { phase: "not-available"; currentVersion: string }
  | { phase: "downloading"; percent: number; bytesDownloaded: number; totalBytes: number; bytesPerSec: number }
  | { phase: "downloaded"; version: string }
  | { phase: "error"; message: string; retryable: boolean };

export interface UseUpdaterReturn {
  state: UpdatePhase;
  checkForUpdates: () => Promise<void>;
  downloadAndInstall: () => Promise<void>;
  relaunchApp: () => Promise<void>;
  dismissError: () => void;
  dismissUpdate: () => void;
  isDev: boolean;
  setDevState: (phase: UpdatePhase) => void;
}

// ---------------------------------------------------------------------------
// Constants
// ---------------------------------------------------------------------------

const STARTUP_DELAY_MS = 5_000;
const PERIODIC_INTERVAL_MS = 4 * 60 * 60 * 1_000; // 4 hours

// ---------------------------------------------------------------------------
// Helpers
// ---------------------------------------------------------------------------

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

// ---------------------------------------------------------------------------
// Hook
// ---------------------------------------------------------------------------

export function useUpdater(): UseUpdaterReturn {
  const [state, setState] = useState<UpdatePhase>({ phase: "idle" });

  const pendingUpdate = useRef<Update | null>(null);
  const downloadingRef = useRef(false);
  const isDev = !isPackaged();

  // -------------------------------------------------------------------------
  // checkForUpdates
  // -------------------------------------------------------------------------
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
      const update = await tauriCheck();

      if (!update?.available) {
        pendingUpdate.current = null;
        setState({ phase: "not-available", currentVersion: update?.currentVersion ?? "" });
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
  }, []);

  // -------------------------------------------------------------------------
  // downloadAndInstall
  // -------------------------------------------------------------------------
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
      setState({ phase: "downloaded", version: "1.6.0" });
      return;
    }

    const update = pendingUpdate.current;
    if (!update || downloadingRef.current) return;

    downloadingRef.current = true;
    const downloadedVersion = update.version;
    let downloadStartTime = Date.now();
    let lastBytes = 0;

    setState({
      phase: "downloading",
      percent: 0,
      bytesDownloaded: 0,
      totalBytes: 0,
      bytesPerSec: 0,
    });

    try {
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
            setState({ phase: "downloaded", version: downloadedVersion });
            break;
          }
        }
      });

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

  // -------------------------------------------------------------------------
  // relaunchApp
  // -------------------------------------------------------------------------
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

  // -------------------------------------------------------------------------
  // dismissError / dismissUpdate
  // -------------------------------------------------------------------------
  const dismissError = useCallback(() => {
    setState({ phase: "idle" });
  }, []);

  const dismissUpdate = useCallback(() => {
    setState({ phase: "idle" });
  }, []);

  // -------------------------------------------------------------------------
  // Dev state override
  // -------------------------------------------------------------------------
  const setDevState = useCallback((phase: UpdatePhase) => {
    setState(phase);
  }, []);

  // -------------------------------------------------------------------------
  // Startup auto-check (5s delay) + periodic 4-hour check
  // -------------------------------------------------------------------------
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
    checkForUpdates,
    downloadAndInstall,
    relaunchApp,
    dismissError,
    dismissUpdate,
    isDev,
    setDevState,
  };
}
