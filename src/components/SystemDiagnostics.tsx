import React from "react";
import { Activity, CheckCircle2, AlertCircle, RefreshCw, HardDrive, Shield, Terminal } from "lucide-react";
import { SystemDiagnosticInfo, DiscordIpcStatus } from "../types";
import { usePlatform } from "../platform/PlatformProvider";
import { Button } from "./ui/Button";

interface SystemDiagnosticsProps {
  systemInfo: SystemDiagnosticInfo | null;
  ipcStatus: DiscordIpcStatus | null;
  onRefresh: () => void;
  isRefreshing: boolean;
}

function platformLabel(os?: string): string {
  const value = (os ?? "").toLowerCase();
  if (value.includes("mac") || value.includes("darwin")) return "macOS";
  if (value.includes("win")) return "Windows";
  if (value.includes("linux")) return "Linux";
  return "Unknown";
}

function architectureLabel(os: string | undefined, arch: string | undefined): string {
  const platform = (os ?? "").toLowerCase();
  const value = arch || "unknown";
  if (platform.includes("mac") || platform.includes("darwin")) {
    return `Apple ${value === "aarch64" ? "Silicon" : value} / Mach-O`;
  }
  if (platform.includes("win")) return `${value} / PE32+`;
  return `${value} / ELF`;
}

function sandboxPath(os: string | undefined): string {
  const platform = (os ?? "").toLowerCase();
  if (platform.includes("mac") || platform.includes("darwin")) {
    return "~/Library/Application Support/com.projectlunar.lunarquest";
  }
  if (platform.includes("win")) return "%APPDATA%\\com.projectlunar.lunarquest";
  return "~/.local/share/com.projectlunar.lunarquest";
}

export const SystemDiagnostics: React.FC<SystemDiagnosticsProps> = ({
  systemInfo,
  ipcStatus,
  onRefresh,
  isRefreshing,
}) => {
  const { actualOs } = usePlatform();
  const osLabel = platformLabel(systemInfo?.os ?? actualOs);
  const discordRunning = systemInfo?.discord_running ?? false;
  const ipcReady = ipcStatus?.is_connected ?? false;
  const activeCount = systemInfo?.active_processes_count ?? 0;

  return (
    <div className="space-y-4">
      <header className="flex items-start justify-between gap-4 border-b border-[var(--border-subtle)] pb-3">
        <div>
          <h1 className="flex items-center gap-2 text-[18px] font-semibold tracking-tight text-[var(--text-primary)]">
            <Activity className="h-4 w-4 text-[var(--text-tertiary)]" />
            Diagnostics
          </h1>
          <p className="mt-0.5 max-w-2xl text-[11px] leading-5 text-[var(--text-secondary)]">
            Local host, Discord client, IPC socket, and runner process inspection.
          </p>
        </div>
        <Button
          icon={<RefreshCw className={`h-3.5 w-3.5 ${isRefreshing ? "animate-spin" : ""}`} />}
          disabled={isRefreshing}
          onClick={onRefresh}
        >
          Refresh
        </Button>
      </header>

      <div className="grid grid-cols-2 gap-px overflow-hidden rounded-[var(--window-radius)] border border-[var(--border-subtle)] bg-[var(--border-subtle)] lg:grid-cols-4">
        <div className="bg-[var(--surface-raised)] p-3.5">
          <div className="section-label flex items-center justify-between">
            Host
            <HardDrive className="h-3.5 w-3.5" />
          </div>
          <div className="mt-2 text-[13px] font-semibold text-[var(--text-primary)]">
            {osLabel} · {systemInfo?.arch || "native"}
          </div>
          <div className="mt-1 truncate font-mono text-[9.5px] text-[var(--text-tertiary)]">
            {architectureLabel(systemInfo?.os ?? actualOs, systemInfo?.arch)}
          </div>
        </div>

        <div className="bg-[var(--surface-raised)] p-3.5">
          <div className="section-label flex items-center justify-between">
            Discord
            {discordRunning ? (
              <CheckCircle2 className="h-3.5 w-3.5 text-[var(--success)]" />
            ) : (
              <AlertCircle className="h-3.5 w-3.5 text-[var(--warning)]" />
            )}
          </div>
          <div className="mt-2 text-[13px] font-semibold text-[var(--text-primary)]">
            {discordRunning ? "Running" : "Not detected"}
          </div>
          <div className="mt-1 font-mono text-[9.5px] text-[var(--text-tertiary)]">
            {discordRunning ? "desktop process active" : "open the desktop client"}
          </div>
        </div>

        <div className="bg-[var(--surface-raised)] p-3.5">
          <div className="section-label flex items-center justify-between">
            IPC socket
            <Terminal className="h-3.5 w-3.5" />
          </div>
          <div className="mt-2 text-[13px] font-semibold text-[var(--text-primary)]">
            {ipcReady ? "Connected" : "Ready"}
          </div>
          <div className="mt-1 truncate font-mono text-[9.5px] text-[var(--text-tertiary)]">
            {ipcReady ? ipcStatus?.socket_path || "active transport" : "scanning local sockets"}
          </div>
        </div>

        <div className="bg-[var(--surface-raised)] p-3.5">
          <div className="section-label flex items-center justify-between">
            Sessions
            <Shield className="h-3.5 w-3.5" />
          </div>
          <div className="mt-2 text-[13px] font-semibold text-[var(--text-primary)]">
            {activeCount} running
          </div>
          <div className="mt-1 font-mono text-[9.5px] text-[var(--text-tertiary)]">
            {activeCount > 0 ? "runner process in OS table" : "idle"}
          </div>
        </div>
      </div>

      <section className="overflow-hidden rounded-[var(--window-radius)] border border-[var(--border-subtle)] bg-[var(--surface-raised)]">
        <div className="border-b border-[var(--border-subtle)] px-4 py-3">
          <h2 className="text-[11px] font-semibold text-[var(--text-primary)]">Environment details</h2>
        </div>
        <div className="divide-y divide-[var(--border-subtle)]">
          {[
            ["Socket scan range", "discord-ipc-0 through discord-ipc-9"],
            ["Sandbox directory", sandboxPath(systemInfo?.os ?? actualOs)],
            ["Host architecture", architectureLabel(systemInfo?.os ?? actualOs, systemInfo?.arch)],
            ["Application version", systemInfo?.app_version ?? "unknown"],
            ["Network telemetry", "None unless leaderboard consent is enabled"],
            ["Credential access", "None; tokens and sessions are never read"],
          ].map(([label, value]) => (
            <div key={label} className="flex flex-col gap-1 px-4 py-2.5 sm:flex-row sm:items-center sm:justify-between">
              <span className="text-[10.5px] text-[var(--text-tertiary)]">{label}</span>
              <span className="min-w-0 truncate font-mono text-[10px] text-[var(--text-secondary)] select-text sm:max-w-[55%] sm:text-right">
                {value}
              </span>
            </div>
          ))}
        </div>
      </section>
    </div>
  );
};
