import React, { useEffect, useState } from "react";
import { ArrowRight, CheckCircle2, Radio, Terminal } from "lucide-react";

const PRESETS = [
  {
    name: "Space Marine 2",
    code: "SM2",
    id: "1261405904797044819",
    details: "Campaign - Chapter 4",
    state: "In battle against Tyranids",
    image: "space_marine_2",
  },
  {
    name: "Genshin Impact",
    code: "GI",
    id: "367827983903490050",
    details: "Exploring Fontaine",
    state: "In party (4/4)",
    image: "genshin",
  },
  {
    name: "Star Rail",
    code: "HSR",
    id: "1098196659600539659",
    details: "Penacony Express",
    state: "Simulated Universe",
    image: "star_rail",
  },
  {
    name: "VALORANT",
    code: "VA",
    id: "700136079562375258",
    details: "Competitive - Ascent",
    state: "In match (11-9)",
    image: "valorant",
  },
];

function formatElapsed(seconds: number): string {
  const minutes = Math.floor(seconds / 60).toString().padStart(2, "0");
  const rest = (seconds % 60).toString().padStart(2, "0");
  return `${minutes}:${rest}`;
}

export const IpcScene: React.FC = () => {
  const [presetIndex, setPresetIndex] = useState(0);
  const [details, setDetails] = useState(PRESETS[0].details);
  const [state, setState] = useState(PRESETS[0].state);
  const [includeTimestamp, setIncludeTimestamp] = useState(true);
  const [connectedAt, setConnectedAt] = useState<number | null>(null);
  const [now, setNow] = useState(() => Date.now());
  const preset = PRESETS[presetIndex];
  const connected = connectedAt !== null;
  const elapsed = connectedAt ? Math.max(0, Math.floor((now - connectedAt) / 1000)) : 0;

  useEffect(() => {
    if (!connectedAt) return;
    const interval = window.setInterval(() => setNow(Date.now()), 1000);
    return () => window.clearInterval(interval);
  }, [connectedAt]);

  const applyPreset = (index: number) => {
    const next = PRESETS[index];
    setPresetIndex(index);
    setDetails(next.details);
    setState(next.state);
    setConnectedAt(null);
  };

  const toggleConnection = () => {
    setConnectedAt((current) => {
      const next = current ? null : Date.now();
      setNow(Date.now());
      return next;
    });
  };

  return (
    <div className="flex h-full min-h-0 flex-col overflow-y-auto overflow-x-hidden bg-[#070707] text-zinc-200 sm:overflow-hidden">
      <div className="flex h-10 shrink-0 items-center justify-between border-b border-white/[0.08] px-3">
        <div className="flex items-center gap-2">
          <Radio className="h-3.5 w-3.5 text-white" strokeWidth={1.5} />
          <span className="text-[9px] font-medium text-white sm:text-[10px]">Direct Discord IPC</span>
        </div>
        <div
          aria-live="polite"
          className={`flex items-center gap-1.5 rounded border px-2 py-1 font-mono text-[6.5px] uppercase tracking-[0.1em] ${
            connected
              ? "border-emerald-400/25 bg-emerald-400/[0.06] text-emerald-300"
              : "border-white/10 bg-white/[0.03] text-zinc-400"
          }`}
        >
          <span className={`h-1 w-1 rounded-full ${connected ? "bg-emerald-400 pulse-dot relative" : "bg-zinc-500"}`} />
          {connected ? "Socket connected" : "Socket ready"}
        </div>
      </div>

      <div className="grid gap-2 p-2.5 pb-3 sm:min-h-0 sm:flex-1 sm:grid-cols-[1.08fr_0.92fr] sm:gap-3 sm:p-3">
        <div className="flex min-h-0 flex-col gap-2">
          <div className="flex flex-wrap items-center gap-1">
            <span className="mr-1 font-mono text-[6.5px] uppercase tracking-[0.1em] text-zinc-600">Presets</span>
            {PRESETS.map((item, index) => (
              <button
                key={item.name}
                type="button"
                aria-pressed={presetIndex === index}
                onClick={() => applyPreset(index)}
                className={`rounded-[4px] border px-1.5 py-1 text-[7px] transition-colors ${
                  presetIndex === index
                    ? "border-white bg-white text-black"
                    : "border-white/[0.08] bg-white/[0.02] text-zinc-500 hover:border-white/20 hover:text-zinc-200"
                }`}
              >
                {item.name}
              </button>
            ))}
          </div>

          <div className="border border-white/[0.08] bg-white/[0.015] p-2.5">
            <div className="mb-2 flex items-center justify-between border-b border-white/[0.06] pb-1.5">
              <span className="font-mono text-[6.5px] uppercase tracking-[0.12em] text-zinc-500">
                Activity parameters
              </span>
              <span className="font-mono text-[6.5px] text-zinc-600">Local / no token</span>
            </div>
            <div className="grid gap-1.5 sm:grid-cols-2">
              <label className="sm:col-span-2">
                <span className="mb-1 block font-mono text-[6.5px] text-zinc-500">Client ID</span>
                <span className="flex h-7 items-center rounded border border-white/[0.08] bg-black px-2 font-mono text-[7px] text-zinc-400">
                  {preset.id}
                </span>
              </label>
              <label>
                <span className="mb-1 block font-mono text-[6.5px] text-zinc-500">Details</span>
                <input
                  value={details}
                  onChange={(event) => setDetails(event.target.value)}
                  className="h-7 w-full rounded border border-white/[0.09] bg-black px-2 text-[7.5px] text-zinc-200 outline-none transition-colors placeholder:text-zinc-600 focus:border-white/30"
                />
              </label>
              <label>
                <span className="mb-1 block font-mono text-[6.5px] text-zinc-500">State</span>
                <input
                  value={state}
                  onChange={(event) => setState(event.target.value)}
                  className="h-7 w-full rounded border border-white/[0.09] bg-black px-2 text-[7.5px] text-zinc-200 outline-none transition-colors placeholder:text-zinc-600 focus:border-white/30"
                />
              </label>
            </div>
            <div className="mt-2 flex items-center justify-between border-t border-white/[0.06] pt-2">
              <button
                type="button"
                aria-pressed={includeTimestamp}
                onClick={() => setIncludeTimestamp((value) => !value)}
                className="flex items-center gap-1.5 font-mono text-[6.5px] uppercase tracking-[0.06em] text-zinc-500 transition-colors hover:text-zinc-200"
              >
                <span
                  className={`flex h-2.5 w-2.5 items-center justify-center border ${
                    includeTimestamp ? "border-white bg-white text-black" : "border-white/30"
                  }`}
                >
                  {includeTimestamp && <CheckCircle2 className="h-2 w-2" strokeWidth={2} />}
                </span>
                Include elapsed timestamp
              </button>
              <button
                type="button"
                onClick={toggleConnection}
                className={`flex h-6 items-center gap-1 rounded border px-2 text-[6.5px] font-semibold transition-all ${
                  connected
                    ? "border-rose-400/25 bg-rose-400/[0.08] text-rose-300 hover:bg-rose-400/[0.14]"
                    : "border-white bg-white text-black hover:bg-zinc-200"
                }`}
              >
                <Radio className="h-2.5 w-2.5" strokeWidth={1.5} />
                {connected ? "Disconnect" : "Connect"}
              </button>
            </div>
          </div>

          <div className="flex min-h-0 flex-1 flex-col border border-white/[0.08] bg-white/[0.015] p-2.5">
            <div className="flex items-center justify-between border-b border-white/[0.06] pb-1.5">
              <span className="font-mono text-[6.5px] uppercase tracking-[0.12em] text-zinc-500">
                Rich presence preview
              </span>
              <span className="flex items-center gap-1 font-mono text-[6.5px] text-zinc-400">
                <span className={`h-1 w-1 rounded-full ${connected ? "bg-emerald-400" : "bg-zinc-500"}`} />
                {connected ? "Live" : "Preview"}
              </span>
            </div>
            <div className="flex flex-1 items-center gap-3 py-3">
              <div className="flex h-12 w-12 shrink-0 items-center justify-center rounded-[4px] border border-white/20 bg-[radial-gradient(circle_at_50%_35%,rgba(255,255,255,0.18),transparent_62%)] font-mono text-[9px] font-semibold text-white">
                {preset.code}
              </div>
              <div className="min-w-0">
                <div className="truncate text-[11px] font-medium text-white">{preset.name}</div>
                <div className="mt-1 truncate font-mono text-[7px] text-zinc-400">{details || "No details"}</div>
                <div className="mt-0.5 truncate font-mono text-[6.5px] text-zinc-500">{state || "No state"}</div>
                <div className="mt-1 font-mono text-[6.5px] text-zinc-500">
                  {connected
                    ? includeTimestamp
                      ? `${formatElapsed(elapsed)} elapsed`
                      : "elapsed timer disabled"
                    : "waiting for local socket"}
                </div>
              </div>
            </div>
            <div className="flex items-center justify-between border-t border-white/[0.06] pt-1.5 font-mono text-[6.5px] text-zinc-500">
              <span>OPCODE 1 / SET_ACTIVITY</span>
              <span className="text-zinc-400">{connected ? "128 B" : "0 B"}</span>
            </div>
          </div>
        </div>

        <div className="hidden min-h-0 flex-col gap-2 sm:flex">
          <div className="flex flex-1 flex-col border border-white/[0.08] bg-black p-2.5">
            <div className="mb-3 flex items-center justify-between">
              <span className="font-mono text-[6.5px] uppercase tracking-[0.12em] text-zinc-500">Transport</span>
              <Terminal className="h-2.5 w-2.5 text-zinc-500" strokeWidth={1.5} />
            </div>

            <div className="flex flex-1 flex-col justify-center">
              <div className="flex items-center justify-between border border-white/15 bg-white/[0.04] p-1.5">
                <span className="font-mono text-[6.5px] text-zinc-300">LUNARQUEST</span>
                <span className="font-mono text-[6.5px] text-zinc-500">HOST</span>
              </div>
              <div className="flex h-5 items-center justify-center">
                <span className="h-full w-px border-l border-dashed border-white/20" />
              </div>
              <div
                className={`flex items-center justify-between border p-1.5 transition-colors ${
                  connected ? "border-white/20 bg-white text-black" : "border-white/15 bg-white/[0.03] text-zinc-300"
                }`}
              >
                <span className="font-mono text-[6.5px] font-semibold">discord-ipc-0</span>
                <CheckCircle2 className={`h-2.5 w-2.5 ${connected ? "opacity-100" : "opacity-35"}`} strokeWidth={1.5} />
              </div>
              <div className="flex h-5 items-center justify-center">
                <span className="h-full w-px border-l border-dashed border-white/20" />
              </div>
              <div className="flex items-center justify-between border border-white/[0.1] bg-white/[0.02] p-1.5">
                <span className="font-mono text-[6.5px] text-zinc-300">DISCORD DESKTOP</span>
                <span className={`h-1 w-1 rounded-full ${connected ? "bg-emerald-400" : "bg-zinc-600"}`} />
              </div>
            </div>

            <div className="mt-2.5 space-y-1 border-t border-white/[0.06] pt-1.5 font-mono text-[6.5px]">
              <div className="flex items-center justify-between text-zinc-500">
                <span>OP 0</span>
                <span className="text-zinc-400">HANDSHAKE</span>
                <span>{connected ? "OK" : "WAIT"}</span>
              </div>
              <div className="flex items-center justify-between text-zinc-500">
                <span>OP 1</span>
                <span className="text-zinc-400">SET_ACTIVITY</span>
                <span className={connected ? "text-white" : "text-zinc-600"}>
                  {connected ? "SENT" : "IDLE"}
                </span>
              </div>
            </div>

            <div className="mt-auto space-y-1 border-t border-white/[0.06] pt-2 font-mono text-[6.5px]">
              <div className="flex items-center justify-between">
                <span className="text-zinc-500">Packet</span>
                <span className="text-zinc-300">{connected ? "128 B / frame" : "0 B"}</span>
              </div>
              <div className="flex items-center justify-between">
                <span className="text-zinc-500">Socket</span>
                <span className="text-zinc-300">discord-ipc-0</span>
              </div>
              <div className="flex items-center justify-between">
                <span className="text-zinc-500">Elapsed</span>
                <span className="text-zinc-300">{connected ? formatElapsed(elapsed) : "--:--"}</span>
              </div>
            </div>
          </div>

          <div className="grid grid-cols-2 border border-white/[0.08] bg-white/[0.015]">
            <div className="border-r border-white/[0.06] p-1.5">
              <div className="font-mono text-[6px] text-zinc-500">Socket</div>
              <div className="mt-1 font-mono text-[7px] text-zinc-300">Unix / UDS</div>
            </div>
            <div className="p-1.5">
              <div className="font-mono text-[6px] text-zinc-500">Token</div>
              <div className="mt-1 flex items-center gap-1 font-mono text-[7px] text-white">
                None <ArrowRight className="h-2 w-2" strokeWidth={1.5} />
              </div>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
};
