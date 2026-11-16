import React, { useState, useEffect } from "react";
import { Radio, Power, CheckCircle2, AlertCircle, Info, Sparkles } from "lucide-react";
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

const PRESET_QUESTS = [
  {
    name: "Space Marine 2",
    id: "1261405904797044819",
    details: "Campaign - Chapter 4",
    state: "In Battle against Tyranids",
    imageKey: "space_marine_2",
  },
  {
    name: "Genshin Impact",
    id: "367827983903490050",
    details: "Exploring Fontaine",
    state: "In Party (4/4)",
    imageKey: "genshin",
  },
  {
    name: "Star Rail",
    id: "1098196659600539659",
    details: "Penacony Express",
    state: "Simulated Universe",
    imageKey: "star_rail",
  },
  {
    name: "VALORANT",
    id: "700136079562375258",
    details: "Competitive - Ascent",
    state: "In Match (11 - 9)",
    imageKey: "valorant",
  },
  {
    name: "THE FINALS",
    id: "1172605886619889694",
    details: "Quick Cash - Monaco",
    state: "Squad Round 2",
    imageKey: "the_finals",
  },
];

export const DirectIpcController: React.FC<DirectIpcControllerProps> = ({
  ipcStatus,
  onConnectIpc,
  onDisconnectIpc,
  isConnecting,
  prefillClientId,
  prefillGameName,
}) => {
  const [clientId, setClientId] = useState(prefillClientId || "1261405904797044819");
  const [details, setDetails] = useState("Playing Quest Session");
  const [state, setState] = useState("In-Game");
  const [largeImageKey, setLargeImageKey] = useState("game_icon");
  const [largeImageText, setLargeImageText] = useState(prefillGameName || "Quest Companion");
  const [includeTimestamp, setIncludeTimestamp] = useState(true);

  useEffect(() => {
    if (prefillClientId) {
      setClientId(prefillClientId);
    }
    if (prefillGameName) {
      setLargeImageText(prefillGameName);
      setDetails(`Playing ${prefillGameName}`);
    }
  }, [prefillClientId, prefillGameName]);

  const isConnected = ipcStatus?.is_connected ?? false;

  const handleApplyPreset = (preset: typeof PRESET_QUESTS[0]) => {
    setClientId(preset.id);
    setDetails(preset.details);
    setState(preset.state);
    setLargeImageKey(preset.imageKey);
    setLargeImageText(preset.name);
  };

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
    <div className="max-w-3xl mx-auto space-y-5">
      {/* Sleek Minimal Header */}
      <div className="flex items-center justify-between pb-3 border-b border-white/[0.06]">
        <div>
          <h2 className="text-base font-semibold text-white tracking-tight flex items-center gap-2">
            <Radio className="w-4 h-4 text-sky-400" />
            <span>Direct Discord IPC Bridge</span>
          </h2>
          <p className="text-xs text-zinc-400 mt-0.5">
            Set real-time Rich Presence via your local Discord client socket without running external windows.
          </p>
        </div>

        {/* Live Status Badge */}
        <div className="flex items-center space-x-1.5 px-2.5 py-1 rounded-lg bg-white/[0.03] border border-white/[0.08] text-xs font-mono">
          <span
            className={`w-2 h-2 rounded-full ${
              isConnected ? "bg-emerald-400 animate-pulse" : "bg-zinc-600"
            }`}
          />
          <span className={isConnected ? "text-emerald-300 font-semibold" : "text-zinc-400"}>
            {isConnected ? "Connected" : "Disconnected"}
          </span>
        </div>
      </div>

      {/* Preset Quick-Fill Pills */}
      <div>
        <div className="text-[11px] font-mono text-zinc-400 mb-2 flex items-center gap-1.5">
          <Sparkles className="w-3 h-3 text-sky-400" />
          <span>Quick Quest Presets:</span>
        </div>
        <div className="flex flex-wrap gap-1.5">
          {PRESET_QUESTS.map((preset) => (
            <button
              key={preset.id}
              onClick={() => handleApplyPreset(preset)}
              disabled={isConnected}
              className={`px-2.5 py-1 rounded-lg text-xs font-medium border transition-all ${
                clientId === preset.id
                  ? "bg-sky-500/15 text-sky-300 border-sky-500/30"
                  : "bg-white/[0.02] hover:bg-white/[0.05] text-zinc-400 hover:text-zinc-200 border-white/[0.06]"
              } disabled:opacity-50`}
            >
              {preset.name}
            </button>
          ))}
        </div>
      </div>

      {/* Parameters Form Card */}
      <div className="rounded-xl p-5 bg-white/[0.02] border border-white/[0.07] space-y-4">
        <div>
          <label className="block text-xs font-medium text-zinc-300 mb-1">
            Discord Application ID (Client ID) <span className="text-rose-400">*</span>
          </label>
          <input
            type="text"
            disabled={isConnected}
            value={clientId}
            onChange={(e) => setClientId(e.target.value)}
            placeholder="e.g., 1261405904797044819"
            className="w-full px-3 py-2 rounded-lg bg-black/40 border border-white/[0.08] font-mono text-xs text-white focus:outline-none focus:border-sky-500/50 disabled:opacity-60"
          />
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
          <div>
            <label className="block text-xs font-medium text-zinc-300 mb-1">
              Details (State Line 1)
            </label>
            <input
              type="text"
              disabled={isConnected}
              value={details}
              onChange={(e) => setDetails(e.target.value)}
              placeholder="e.g., Campaign Mode"
              className="w-full px-3 py-2 rounded-lg bg-black/40 border border-white/[0.08] text-xs text-white focus:outline-none focus:border-sky-500/50 disabled:opacity-60"
            />
          </div>

          <div>
            <label className="block text-xs font-medium text-zinc-300 mb-1">
              State (State Line 2)
            </label>
            <input
              type="text"
              disabled={isConnected}
              value={state}
              onChange={(e) => setState(e.target.value)}
              placeholder="e.g., In Battle"
              className="w-full px-3 py-2 rounded-lg bg-black/40 border border-white/[0.08] text-xs text-white focus:outline-none focus:border-sky-500/50 disabled:opacity-60"
            />
          </div>

          <div>
            <label className="block text-xs font-medium text-zinc-300 mb-1">
              Large Image Asset Key
            </label>
            <input
              type="text"
              disabled={isConnected}
              value={largeImageKey}
              onChange={(e) => setLargeImageKey(e.target.value)}
              placeholder="e.g., space_marine_2"
              className="w-full px-3 py-2 rounded-lg bg-black/40 border border-white/[0.08] font-mono text-xs text-white focus:outline-none focus:border-sky-500/50 disabled:opacity-60"
            />
          </div>

          <div>
            <label className="block text-xs font-medium text-zinc-300 mb-1">
              Hover Tooltip Text
            </label>
            <input
              type="text"
              disabled={isConnected}
              value={largeImageText}
              onChange={(e) => setLargeImageText(e.target.value)}
              placeholder="e.g., Space Marine 2"
              className="w-full px-3 py-2 rounded-lg bg-black/40 border border-white/[0.08] text-xs text-white focus:outline-none focus:border-sky-500/50 disabled:opacity-60"
            />
          </div>
        </div>

        {/* Timestamp Option */}
        <label className="flex items-center space-x-2 text-xs text-zinc-400 cursor-pointer pt-1">
          <input
            type="checkbox"
            disabled={isConnected}
            checked={includeTimestamp}
            onChange={(e) => setIncludeTimestamp(e.target.checked)}
            className="rounded border-white/20 bg-black/40 text-sky-500 focus:ring-0"
          />
          <span>Include live elapsed timer in Presence status (recommended for quest tracking)</span>
        </label>

        {/* Action Controls */}
        <div className="flex items-center justify-end space-x-2 pt-3 border-t border-white/[0.06]">
          {isConnected ? (
            <button
              onClick={onDisconnectIpc}
              className="flex items-center space-x-1.5 px-4 py-2 rounded-lg text-xs font-semibold bg-rose-500/10 hover:bg-rose-500/20 text-rose-300 border border-rose-500/25 transition-all"
            >
              <Power className="w-3.5 h-3.5" />
              <span>Disconnect IPC Session</span>
            </button>
          ) : (
            <button
              onClick={handleConnect}
              disabled={isConnecting || !clientId.trim()}
              className="flex items-center space-x-1.5 px-4 py-2 rounded-lg text-xs font-semibold bg-sky-500 hover:bg-sky-400 text-black transition-all disabled:opacity-50 active:scale-98"
            >
              <Radio className="w-3.5 h-3.5" />
              <span>{isConnecting ? "Connecting to Discord..." : "Connect Discord IPC"}</span>
            </button>
          )}
        </div>
      </div>

      {/* IPC Socket Discovery Note */}
      <div className="flex items-start space-x-2.5 p-3 rounded-xl bg-white/[0.02] border border-white/[0.05] text-xs text-zinc-400">
        <Info className="w-4 h-4 text-sky-400 shrink-0 mt-0.5" />
        <p className="leading-relaxed text-[11px]">
          Direct IPC writes packet frames (Opcode 0 handshake & Opcode 1 SET_ACTIVITY) directly to Discord's local Unix Domain Socket or Windows Named Pipe. Ensure the official Discord desktop client is open on your machine.
        </p>
      </div>
    </div>
  );
};
