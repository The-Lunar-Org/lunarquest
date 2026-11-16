import React from "react";
import { Cpu, CheckCircle2, AlertCircle, RefreshCw, Shield, Terminal, HardDrive } from "lucide-react";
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
    <div className="max-w-4xl mx-auto space-y-6">
      {/* Header */}
      <div className="rounded-2xl p-6 bg-gradient-to-r from-indigo-950/60 via-slate-900/80 to-purple-950/60 border border-white/10 shadow-xl backdrop-blur-md">
        <div className="flex items-center justify-between">
          <div className="flex items-center space-x-3">
            <div className="p-3 rounded-xl bg-indigo-500/20 border border-indigo-400/30 text-cyan-400">
              <Cpu className="w-6 h-6" />
            </div>
            <div>
              <h2 className="text-xl font-bold text-white tracking-tight">
                System Diagnostics & Environment Telemetry
              </h2>
              <p className="text-xs sm:text-sm text-slate-400">
                Real-time inspection of local host capabilities, Discord client detection, and IPC socket availability.
              </p>
            </div>
          </div>

          <button
            onClick={onRefresh}
            disabled={isRefreshing}
            className="flex items-center space-x-2 px-3.5 py-2 rounded-xl text-xs font-semibold bg-slate-800 hover:bg-slate-700 text-slate-200 border border-white/10 transition-all disabled:opacity-50"
          >
            <RefreshCw className={`w-3.5 h-3.5 ${isRefreshing ? "animate-spin text-cyan-400" : ""}`} />
            <span>Refresh Diagnostics</span>
          </button>
        </div>
      </div>

      {/* Grid Status Indicators */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
        {/* Host OS */}
        <div className="p-4 rounded-2xl bg-slate-900/80 border border-white/10 shadow-lg">
          <div className="flex items-center justify-between text-xs text-slate-400 font-mono mb-2">
            <span>Operating System</span>
            <HardDrive className="w-4 h-4 text-indigo-400" />
          </div>
          <div className="text-lg font-bold text-white capitalize">
            {systemInfo?.os || "macOS"} ({systemInfo?.arch || "arm64"})
          </div>
          <span className="text-[11px] text-slate-500 mt-1 block">
            Native Mach-O / POSIX Stack
          </span>
        </div>

        {/* Discord Client Status */}
        <div className="p-4 rounded-2xl bg-slate-900/80 border border-white/10 shadow-lg">
          <div className="flex items-center justify-between text-xs text-slate-400 font-mono mb-2">
            <span>Discord Client</span>
            {systemInfo?.discord_running ? (
              <CheckCircle2 className="w-4 h-4 text-emerald-400" />
            ) : (
              <AlertCircle className="w-4 h-4 text-amber-400" />
            )}
          </div>
          <div className="text-lg font-bold text-white">
            {systemInfo?.discord_running ? "Running" : "Not Detected"}
          </div>
          <span className="text-[11px] text-slate-500 mt-1 block">
            {systemInfo?.discord_running ? "Desktop client active" : "Launch Discord for auto-sync"}
          </span>
        </div>

        {/* Local IPC Socket */}
        <div className="p-4 rounded-2xl bg-slate-900/80 border border-white/10 shadow-lg">
          <div className="flex items-center justify-between text-xs text-slate-400 font-mono mb-2">
            <span>IPC Domain Socket</span>
            <Terminal className="w-4 h-4 text-cyan-400" />
          </div>
          <div className="text-lg font-bold text-white">
            {ipcStatus?.is_connected ? "Connected" : "Ready"}
          </div>
          <span className="text-[11px] text-slate-500 mt-1 block truncate">
            {ipcStatus?.socket_path || "Scanning $TMPDIR/discord-ipc-0"}
          </span>
        </div>

        {/* Active Emulations */}
        <div className="p-4 rounded-2xl bg-slate-900/80 border border-white/10 shadow-lg">
          <div className="flex items-center justify-between text-xs text-slate-400 font-mono mb-2">
            <span>Active Emulations</span>
            <Shield className="w-4 h-4 text-purple-400" />
          </div>
          <div className="text-lg font-bold text-white">
            {systemInfo?.active_processes_count || 0} Processes
          </div>
          <span className="text-[11px] text-slate-500 mt-1 block">
            Sandboxed local runner sessions
          </span>
        </div>
      </div>

      {/* Security & Isolation Summary */}
      <div className="rounded-2xl p-6 bg-slate-900/80 border border-white/10 shadow-xl space-y-3">
        <h3 className="text-sm font-bold text-white uppercase tracking-wider font-mono flex items-center gap-2">
          <Shield className="w-4 h-4 text-emerald-400" /> Privacy & Local Isolation Guarantees
        </h3>
        <div className="grid grid-cols-1 md:grid-cols-2 gap-4 text-xs text-slate-400 leading-relaxed pt-2">
          <div className="p-3.5 rounded-xl bg-slate-950 border border-white/5 space-y-1">
            <span className="font-semibold text-slate-200 block">Zero Telemetry Collection</span>
            <p>
              No analytical endpoints, remote telemetry beacons, or tracking daemons exist within LunarQuest. Execution occurs purely within local user RAM.
            </p>
          </div>
          <div className="p-3.5 rounded-xl bg-slate-950 border border-white/5 space-y-1">
            <span className="font-semibold text-slate-200 block">Zero Credential Ingestion</span>
            <p>
              The application never requests or reads Discord tokens, passwords, MFA seeds, or session cookies. All interactions use the local IPC socket.
            </p>
          </div>
        </div>
      </div>
    </div>
  );
};
