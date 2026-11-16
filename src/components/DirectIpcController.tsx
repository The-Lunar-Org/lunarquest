import React, { useState } from "react";
import { Radio, Power, CheckCircle2, AlertTriangle, Play, Square, Info, ShieldCheck } from "lucide-react";
import { DiscordIpcStatus } from "../types";

interface DirectIpcControllerProps {
  ipcStatus: DiscordIpcStatus | null;
  onConnectIpc: (
    clientId: string,
    details?: string,
    state?: string,
    largeImageKey?: string,
    largeImageText?: string,
    startTimestamp?: number
  ) => Promise<void>;
  onDisconnectIpc: () => Promise<void>;
  isConnecting: boolean;
  prefillClientId?: string;
  prefillGameName?: string;
}

export const DirectIpcController: React.FC<DirectIpcControllerProps> = ({
  ipcStatus,
  onConnectIpc,
  onDisconnectIpc,
  isConnecting,
  prefillClientId = "1261405904797044819",
  prefillGameName = "Warhammer 40,000: Space Marine 2",
}) => {
  const [clientId, setClientId] = useState(prefillClientId);
  const [details, setDetails] = useState("Campaign - Chapter 4");
  const [state, setState] = useState("In Battle against Tyranids");
  const [largeImageKey, setLargeImageKey] = useState("space_marine_2");
  const [largeImageText, setLargeImageText] = useState(prefillGameName);
  const [includeTimestamp, setIncludeTimestamp] = useState(true);

  const isConnected = ipcStatus?.is_connected ?? false;

  const handleConnect = () => {
    if (!clientId.trim()) return;
    const now = Math.floor(Date.now() / 1000);
    onConnectIpc(
      clientId.trim(),
      details.trim() || undefined,
      state.trim() || undefined,
      largeImageKey.trim() || undefined,
      largeImageText.trim() || undefined,
      includeTimestamp ? now : undefined
    );
  };

  return (
    <div className="max-w-4xl mx-auto space-y-6">
      {/* Intro Header */}
      <div className="rounded-2xl p-6 bg-gradient-to-r from-indigo-950/60 via-slate-900/80 to-purple-950/60 border border-white/10 shadow-xl backdrop-blur-md">
        <div className="flex items-start justify-between gap-4">
          <div className="flex items-center space-x-3">
            <div className="p-3 rounded-xl bg-indigo-500/20 border border-indigo-400/30 text-cyan-400">
              <Radio className="w-6 h-6" />
            </div>
            <div>
              <h2 className="text-xl font-bold text-white tracking-tight">
                Native Discord IPC Bridge
              </h2>
              <p className="text-xs sm:text-sm text-slate-400">
                Connect directly to your local Discord desktop client through intra-device IPC sockets to set live Rich Presence without spawning external processes.
              </p>
            </div>
          </div>

          {/* Connection Status Pill */}
          <div className="flex items-center space-x-2 px-3 py-1.5 rounded-full bg-slate-950/80 border border-white/10 shrink-0">
            <span
              className={`w-2.5 h-2.5 rounded-full ${
                isConnected ? "bg-emerald-400 animate-ping" : "bg-slate-500"
              }`}
            />
            <span className="text-xs font-mono font-medium text-slate-300">
              {isConnected ? "Connected to Discord" : "IPC Disconnected"}
            </span>
          </div>
        </div>
      </div>

      {/* Main Configuration Card */}
      <div className="rounded-2xl p-6 bg-slate-900/80 border border-white/10 shadow-xl space-y-5">
        <h3 className="text-base font-semibold text-white flex items-center space-x-2">
          <span>Rich Presence Parameters</span>
        </h3>

        <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
          {/* Discord App ID */}
          <div className="sm:col-span-2">
            <label className="block text-xs font-medium text-slate-300 mb-1.5">
              Discord Application ID (Client ID) <span className="text-rose-400">*</span>
            </label>
            <input
              type="text"
              disabled={isConnected}
              value={clientId}
              onChange={(e) => setClientId(e.target.value)}
              placeholder="e.g. 1261405904797044819"
              className="w-full px-3.5 py-2.5 rounded-xl bg-slate-950 border border-white/10 text-sm font-mono text-cyan-300 focus:outline-none focus:border-indigo-500 disabled:opacity-60"
            />
            <p className="text-[11px] text-slate-500 mt-1">
              The official Discord Application ID for the game. Discord verifies this against active quest campaigns.
            </p>
          </div>

          {/* Activity Details */}
          <div>
            <label className="block text-xs font-medium text-slate-300 mb-1.5">
              Activity Details
            </label>
            <input
              type="text"
              disabled={isConnected}
              value={details}
              onChange={(e) => setDetails(e.target.value)}
              placeholder="e.g. Campaign - Main Story"
              className="w-full px-3.5 py-2.5 rounded-xl bg-slate-950 border border-white/10 text-sm text-white focus:outline-none focus:border-indigo-500 disabled:opacity-60"
            />
          </div>

          {/* Activity State */}
          <div>
            <label className="block text-xs font-medium text-slate-300 mb-1.5">
              Activity State
            </label>
            <input
              type="text"
              disabled={isConnected}
              value={state}
              onChange={(e) => setState(e.target.value)}
              placeholder="e.g. In Match / Level 12"
              className="w-full px-3.5 py-2.5 rounded-xl bg-slate-950 border border-white/10 text-sm text-white focus:outline-none focus:border-indigo-500 disabled:opacity-60"
            />
          </div>

          {/* Large Image Key */}
          <div>
            <label className="block text-xs font-medium text-slate-300 mb-1.5">
              Large Image Asset Key (Optional)
            </label>
            <input
              type="text"
              disabled={isConnected}
              value={largeImageKey}
              onChange={(e) => setLargeImageKey(e.target.value)}
              placeholder="e.g. logo or cover"
              className="w-full px-3.5 py-2.5 rounded-xl bg-slate-950 border border-white/10 text-sm font-mono text-slate-200 focus:outline-none focus:border-indigo-500 disabled:opacity-60"
            />
          </div>

          {/* Large Image Tooltip */}
          <div>
            <label className="block text-xs font-medium text-slate-300 mb-1.5">
              Large Image Tooltip Text
            </label>
            <input
              type="text"
              disabled={isConnected}
              value={largeImageText}
              onChange={(e) => setLargeImageText(e.target.value)}
              placeholder="e.g. Space Marine 2"
              className="w-full px-3.5 py-2.5 rounded-xl bg-slate-950 border border-white/10 text-sm text-slate-200 focus:outline-none focus:border-indigo-500 disabled:opacity-60"
            />
          </div>
        </div>

        {/* Checkbox: Timestamp */}
        <div className="flex items-center space-x-2 pt-2">
          <input
            type="checkbox"
            id="includeTimestamp"
            disabled={isConnected}
            checked={includeTimestamp}
            onChange={(e) => setIncludeTimestamp(e.target.checked)}
            className="w-4 h-4 rounded text-indigo-600 bg-slate-950 border-white/10 focus:ring-indigo-500"
          />
          <label htmlFor="includeTimestamp" className="text-xs text-slate-300 cursor-pointer">
            Include elapsed start timestamp (required for Discord quest 15-minute tracking)
          </label>
        </div>

        {/* Connection Action Buttons */}
        <div className="flex items-center justify-between pt-4 border-t border-white/10">
          <div className="text-xs text-slate-400 flex items-center gap-1.5">
            <ShieldCheck className="w-4 h-4 text-emerald-400" />
            <span>Local loopback socket only. Zero network transmission outside this machine.</span>
          </div>

          <div className="flex items-center space-x-3">
            {isConnected ? (
              <button
                onClick={onDisconnectIpc}
                disabled={isConnecting}
                className="flex items-center space-x-2 px-5 py-2.5 rounded-xl text-xs sm:text-sm font-semibold bg-rose-600 hover:bg-rose-500 text-white transition-all shadow-md shadow-rose-600/30"
              >
                <Power className="w-4 h-4" />
                <span>Disconnect IPC</span>
              </button>
            ) : (
              <button
                onClick={handleConnect}
                disabled={isConnecting}
                className="flex items-center space-x-2 px-6 py-2.5 rounded-xl text-xs sm:text-sm font-semibold bg-gradient-to-r from-indigo-600 to-cyan-600 hover:from-indigo-500 hover:to-cyan-500 text-white transition-all shadow-lg shadow-indigo-600/30 active:scale-95 disabled:opacity-50"
              >
                <Radio className={`w-4 h-4 ${isConnecting ? "animate-spin" : ""}`} />
                <span>{isConnecting ? "Handshaking..." : "Connect & Publish Presence"}</span>
              </button>
            )}
          </div>
        </div>
      </div>

      {/* IPC Protocol Diagnostic Panel */}
      <div className="rounded-2xl p-4 bg-slate-950/60 border border-white/5 font-mono text-xs text-slate-400 space-y-2">
        <div className="flex items-center justify-between text-slate-300 text-[11px] font-semibold uppercase tracking-wider">
          <span className="flex items-center gap-1">
            <Info className="w-3.5 h-3.5 text-indigo-400" /> Discord Socket Diagnostics
          </span>
          <span>Opcode: {isConnected ? "FRAME (1)" : "DISCONNECTED"}</span>
        </div>
        <div className="text-[11px] text-slate-400 space-y-1">
          <div>Socket Path: <span className="text-cyan-400">{ipcStatus?.socket_path || "Scanning $TMPDIR/discord-ipc-* or named pipe..."}</span></div>
          <div>Active Client ID: <span className="text-indigo-400">{ipcStatus?.active_client_id || "None"}</span></div>
        </div>
      </div>
    </div>
  );
};
