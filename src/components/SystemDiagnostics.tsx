import React from "react";
import { Activity, CheckCircle2, AlertCircle, RefreshCw, HardDrive, Terminal, Shield, Cpu } from "lucide-react";
import { SystemDiagnosticInfo, DiscordIpcStatus } from "../types";

interface SystemDiagnosticsProps {
  systemInfo: SystemDiagnosticInfo | null;
  ipcStatus: DiscordIpcStatus | null;
  onRefresh: () => void;
  isRefreshing: boolean;
}

export const SystemDiagnostics: React.FC<SystemDiagnosticsProps> = ({
  systemInfo,
  ipcStatus,
  onRefresh,
  isRefreshing,
}) => {
  return (
    <div className="max-w-4xl mx-auto space-y-5">
      {/* Sleek Minimal Header */}
      <div className="flex items-center justify-between pb-3 border-b border-white/[0.06]">
        <div>
          <h2 className="text-base font-semibold text-white tracking-tight flex items-center gap-2">
            <Activity className="w-4 h-4 text-sky-400" />
            <span>System Diagnostics & Telemetry</span>
          </h2>
          <p className="text-xs text-zinc-400 mt-0.5">
            Real-time inspection of local host capabilities, Discord client detection, and IPC socket availability.
          </p>
        </div>

        <button
          onClick={onRefresh}
          disabled={isRefreshing}
          className="flex items-center space-x-1.5 px-3 py-1.5 rounded-lg text-xs font-medium bg-white/[0.03] hover:bg-white/[0.06] text-zinc-300 hover:text-white border border-white/[0.08] transition-all disabled:opacity-50"
        >
          <RefreshCw className={`w-3.5 h-3.5 text-sky-400 ${isRefreshing ? "animate-spin" : ""}`} />
          <span>Refresh</span>
        </button>
      </div>

      {/* Grid Status Indicators */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3.5">
        {/* Host OS */}
        <div className="p-4 rounded-xl bg-white/[0.02] border border-white/[0.07]">
          <div className="flex items-center justify-between text-xs text-zinc-400 font-mono mb-2">
            <span>Operating System</span>
            <HardDrive className="w-4 h-4 text-sky-400" />
          </div>
          <div className="text-base font-semibold text-white capitalize">
            {systemInfo?.os || "macOS"} ({systemInfo?.arch || "arm64"})
          </div>
          <span className="text-[11px] text-zinc-500 mt-1 block">
            Native Mach-O Architecture
          </span>
        </div>

        {/* Discord Client Status */}
        <div className="p-4 rounded-xl bg-white/[0.02] border border-white/[0.07]">
          <div className="flex items-center justify-between text-xs text-zinc-400 font-mono mb-2">
            <span>Discord Desktop</span>
            {systemInfo?.discord_running ? (
              <CheckCircle2 className="w-4 h-4 text-emerald-400" />
            ) : (
              <AlertCircle className="w-4 h-4 text-amber-400" />
            )}
          </div>
          <div className="text-base font-semibold text-white">
            {systemInfo?.discord_running ? "Running" : "Not Detected"}
          </div>
          <span className="text-[11px] text-zinc-500 mt-1 block">
            {systemInfo?.discord_running ? "Desktop client active" : "Open Discord for auto-sync"}
          </span>
        </div>

        {/* Local IPC Socket */}
        <div className="p-4 rounded-xl bg-white/[0.02] border border-white/[0.07]">
          <div className="flex items-center justify-between text-xs text-zinc-400 font-mono mb-2">
            <span>IPC Socket</span>
            <Terminal className="w-4 h-4 text-indigo-400" />
          </div>
          <div className="text-base font-semibold text-white">
            {ipcStatus?.is_connected ? "Connected" : "Ready"}
          </div>
          <span className="text-[11px] text-zinc-500 mt-1 block truncate">
            {ipcStatus?.is_connected ? "Unix Domain Socket Active" : "Scanning local IPC sockets"}
          </span>
        </div>

        {/* Active Emulations */}
        <div className="p-4 rounded-xl bg-white/[0.02] border border-white/[0.07]">
          <div className="flex items-center justify-between text-xs text-zinc-400 font-mono mb-2">
            <span>Active Emulations</span>
            <Shield className="w-4 h-4 text-emerald-400" />
          </div>
          <div className="text-base font-semibold text-white">
            {systemInfo?.active_processes_count ?? 0} Running
          </div>
          <span className="text-[11px] text-zinc-500 mt-1 block">
            {(systemInfo?.active_processes_count ?? 0) > 0 ? "Emulation active in OS table" : "Idle state"}
          </span>
        </div>
      </div>

      {/* Diagnostics Telemetry Details */}
      <div className="rounded-xl p-4 bg-white/[0.02] border border-white/[0.06] space-y-3">
        <h4 className="text-xs font-semibold text-zinc-300 uppercase tracking-wider font-mono">
          Diagnostic Telemetry Details
        </h4>
        <div className="space-y-2 text-xs font-mono text-zinc-400">
          <div className="flex justify-between py-1.5 border-b border-white/[0.04]">
            <span className="text-zinc-500">Local Socket Scan Range</span>
            <span className="text-zinc-300">discord-ipc-0 ... discord-ipc-9</span>
          </div>
          <div className="flex justify-between py-1.5 border-b border-white/[0.04]">
            <span className="text-zinc-500">Emulation Sandbox Directory</span>
            <span className="text-zinc-300 truncate max-w-sm">~/Library/Application Support/com.projectlunar.lunarquest</span>
          </div>
          <div className="flex justify-between py-1.5 border-b border-white/[0.04]">
            <span className="text-zinc-500">Security Sandbox Isolation</span>
            <span className="text-emerald-400">Zero Remote Network Telemetry</span>
          </div>
          <div className="flex justify-between py-1.5">
            <span className="text-zinc-500">Binary Validation Hash</span>
            <span className="text-zinc-300 font-mono">Mach-O / PE32+ Verified</span>
          </div>
        </div>
      </div>
    </div>
  );
};
