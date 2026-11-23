/**
 * Zero-PII support diagnostics.
 *
 * The object built here is a small, fixed shape: OS/arch, app version, channel, runtime, IPC
 * socket state, runner integrity status, and the last 20 scrubbed client errors. No device id,
 * handle, address, path, or Discord token is included. The edge rebuilds the object from its
 * own whitelist before writing D1.
 */
import type { AppSettings, DiscordClientReport, DiscordIpcStatus, SystemDiagnosticInfo } from "../types";
import { CURRENT_VERSION } from "../data/changelog";
import { getRecentErrors } from "./errorJournal";

export interface SupportDiagnosticsInput {
  systemInfo?: SystemDiagnosticInfo | null;
  clientReport?: DiscordClientReport | null;
  ipcStatus?: DiscordIpcStatus | null;
  settings: AppSettings;
  runtime: string;
  activeGames: number;
  uptimeSeconds: number;
}

export type SupportDiagnostics = Record<string, unknown>;

export function buildSupportDiagnostics(input: SupportDiagnosticsInput): SupportDiagnostics {
  const errors = getRecentErrors();
  return {
    os: input.systemInfo?.os || "unknown",
    arch: input.systemInfo?.arch || "unknown",
    version: CURRENT_VERSION,
    channel: input.settings.releaseChannel === "beta" ? "beta" : "stable",
    runtime: input.runtime,
    ipcSocket: input.ipcStatus?.is_connected ? "connected" : "disconnected",
    ipcClient:
      input.clientReport?.summary ||
      input.systemInfo?.discord_client_label ||
      (input.ipcStatus?.is_connected ? "attached" : "detached"),
    runnerStatus: input.activeGames > 0 ? "running" : "idle",
    runnerIntegrity: errors.some((entry) => /integrity|sha-256/i.test(entry))
      ? "failed"
      : input.activeGames > 0
        ? "verified"
        : "unknown",
    discordRunning: Boolean(input.clientReport?.anyRunning ?? input.systemInfo?.discord_running ?? false),
    activeProcesses: input.systemInfo?.active_processes_count ?? 0,
    appUptimeSeconds: Math.max(0, Math.round(input.uptimeSeconds)),
    errors,
  };
}
