import React from "react";
import { ArrowRight, CheckCircle2, Radio, Terminal } from "lucide-react";

const PRESETS = ["Space Marine 2", "Genshin", "Star Rail", "VALORANT"];

const FIELDS = [
  { label: "CLIENT ID", value: "1261405904797044819" },
  { label: "DETAILS", value: "Campaign - Chapter 4" },
  { label: "STATE", value: "In battle against Tyranids" },
  { label: "IMAGE KEY", value: "space_marine_2" },
];

export const IpcScene: React.FC = () => (
  <div className="flex h-full flex-col bg-[#070707] text-zinc-200">
    <div className="flex h-9 shrink-0 items-center justify-between border-b border-white/[0.07] px-3">
      <div className="flex items-center gap-2">
        <Radio className="h-3 w-3 text-white" strokeWidth={1.5} />
        <span className="text-[8px] font-medium text-white sm:text-[9px]">Direct Discord IPC Bridge</span>
      </div>
      <div className="flex items-center gap-1.5 border border-white/10 px-1.5 py-1 font-mono text-[6px] uppercase tracking-[0.1em] text-zinc-400">
        <span className="h-1 w-1 rounded-full bg-white" />
        Socket connected
      </div>
    </div>

    <div className="grid min-h-0 flex-1 gap-2 p-2.5 sm:grid-cols-[1.08fr_0.92fr] sm:gap-3 sm:p-3">
      <div className="flex min-h-0 flex-col gap-2">
        <div className="flex flex-wrap items-center gap-1">
          <span className="mr-1 font-mono text-[6px] uppercase tracking-[0.1em] text-zinc-500">PRESETS</span>
          {PRESETS.map((preset, index) => (
            <span
              key={preset}
              className={`border px-1.5 py-1 text-[6px] ${
                index === 0
                  ? "border-white/30 bg-white text-black"
                  : "border-white/[0.08] bg-white/[0.02] text-zinc-500"
              }`}
            >
              {preset}
            </span>
          ))}
        </div>

        <div className="border border-white/[0.08] bg-white/[0.015] p-2.5">
          <div className="mb-2 flex items-center justify-between border-b border-white/[0.06] pb-1.5">
            <span className="font-mono text-[6px] uppercase tracking-[0.12em] text-zinc-500">ACTIVITY PARAMETERS</span>
            <span className="font-mono text-[6px] text-zinc-500">LOCAL / NO TOKEN</span>
          </div>
          <div className="grid gap-1.5 sm:grid-cols-2">
            {FIELDS.map((field) => (
              <div key={field.label} className={field.label === "CLIENT ID" ? "sm:col-span-2" : ""}>
                <div className="mb-1 font-mono text-[6px] text-zinc-500">{field.label}</div>
                <div className="flex h-6 items-center border border-white/[0.09] bg-black px-1.5 font-mono text-[6px] text-zinc-300">
                  {field.value}
                </div>
              </div>
            ))}
          </div>
          <div className="mt-2 flex items-center justify-between border-t border-white/[0.06] pt-2">
            <span className="flex items-center gap-1 font-mono text-[6px] text-zinc-500">
              <span className="h-1.5 w-1.5 border border-white/40" />
              INCLUDE ELAPSED TIMESTAMP
            </span>
            <span className="flex items-center gap-1 bg-white px-2 py-1 text-[6px] font-semibold text-black">
              <Radio className="h-2 w-2" strokeWidth={1.5} />
              CONNECT
            </span>
          </div>
        </div>

        <div className="flex flex-1 flex-col border border-white/[0.08] bg-white/[0.015] p-2.5">
          <div className="flex items-center justify-between border-b border-white/[0.06] pb-1.5">
            <span className="font-mono text-[6px] uppercase tracking-[0.12em] text-zinc-500">RICH PRESENCE PREVIEW</span>
            <span className="flex items-center gap-1 font-mono text-[6px] text-zinc-400">
              <span className="h-1 w-1 rounded-full bg-white" />
              LIVE
            </span>
          </div>
          <div className="flex flex-1 items-center gap-2.5 py-3">
            <div className="flex h-12 w-12 shrink-0 items-center justify-center border border-white/20 bg-[radial-gradient(circle_at_50%_35%,rgba(255,255,255,0.18),transparent_62%)] font-mono text-[9px] font-semibold text-white">
              SM2
            </div>
            <div className="min-w-0">
              <div className="text-[10px] font-medium text-white">Space Marine 2</div>
              <div className="mt-1 font-mono text-[6px] text-zinc-400">Campaign - Chapter 4</div>
              <div className="mt-0.5 font-mono text-[6px] text-zinc-500">In battle against Tyranids</div>
              <div className="mt-1 font-mono text-[6px] text-zinc-500">00:11:42 elapsed</div>
            </div>
          </div>
          <div className="flex items-center justify-between border-t border-white/[0.06] pt-1.5 font-mono text-[6px] text-zinc-500">
            <span>OPCODE 1 / SET_ACTIVITY</span>
            <span className="text-zinc-400">128 BYTES</span>
          </div>
        </div>
      </div>

      <div className="hidden min-h-0 flex-col gap-2 sm:flex">
        <div className="flex flex-1 flex-col border border-white/[0.08] bg-black p-2.5">
          <div className="mb-3 flex items-center justify-between">
            <span className="font-mono text-[6px] uppercase tracking-[0.12em] text-zinc-500">TRANSPORT</span>
            <Terminal className="h-2.5 w-2.5 text-zinc-500" strokeWidth={1.5} />
          </div>

          <div className="flex flex-1 flex-col justify-center space-y-0">
            <div className="flex items-center justify-between border border-white/15 bg-white/[0.04] p-1.5">
              <span className="font-mono text-[6px] text-zinc-300">LUNARQUEST</span>
              <span className="font-mono text-[6px] text-zinc-500">HOST</span>
            </div>
            <div className="flex h-5 items-center justify-center">
              <span className="h-full w-px border-l border-dashed border-white/20" />
            </div>
            <div className="flex items-center justify-between border border-white/20 bg-white p-1.5 text-black">
              <span className="font-mono text-[6px] font-semibold">discord-ipc-0</span>
              <CheckCircle2 className="h-2.5 w-2.5" strokeWidth={1.5} />
            </div>
            <div className="flex h-5 items-center justify-center">
              <span className="h-full w-px border-l border-dashed border-white/20" />
            </div>
            <div className="flex items-center justify-between border border-white/[0.1] bg-white/[0.02] p-1.5">
              <span className="font-mono text-[6px] text-zinc-300">DISCORD DESKTOP</span>
              <span className="h-1 w-1 rounded-full bg-white" />
            </div>
          </div>

          <div className="mt-2.5 space-y-1 border-t border-white/[0.06] pt-1.5 font-mono text-[6px]">
            <div className="flex items-center justify-between text-zinc-500">
              <span>OP 0</span>
              <span className="text-zinc-400">HANDSHAKE</span>
              <span>OK</span>
            </div>
            <div className="flex items-center justify-between text-zinc-500">
              <span>OP 1</span>
              <span className="text-zinc-400">SET_ACTIVITY</span>
              <span className="text-white">SENT</span>
            </div>
          </div>

          <div className="mt-auto space-y-1 border-t border-white/[0.06] pt-2 font-mono text-[6px]">
            <div className="flex items-center justify-between">
              <span className="text-zinc-500">PACKET</span>
              <span className="text-zinc-300">128 B / FRAME</span>
            </div>
            <div className="flex items-center justify-between">
              <span className="text-zinc-500">SOCKET</span>
              <span className="text-zinc-300">discord-ipc-0</span>
            </div>
            <div className="flex items-center justify-between">
              <span className="text-zinc-500">PID</span>
              <span className="text-zinc-300">48921</span>
            </div>
            <div className="flex items-center justify-between">
              <span className="text-zinc-500">TIMESTAMP</span>
              <span className="text-zinc-300">11:42</span>
            </div>
          </div>
        </div>

        <div className="grid grid-cols-2 border border-white/[0.08] bg-white/[0.015]">
          <div className="border-r border-white/[0.06] p-1.5">
            <div className="font-mono text-[6px] text-zinc-500">SOCKET</div>
            <div className="mt-1 font-mono text-[7px] text-zinc-300">UNIX / UDS</div>
          </div>
          <div className="p-1.5">
            <div className="font-mono text-[6px] text-zinc-500">TOKEN</div>
            <div className="mt-1 flex items-center gap-1 font-mono text-[7px] text-white">
              NONE <ArrowRight className="h-2 w-2" strokeWidth={1.5} />
            </div>
          </div>
        </div>
      </div>
    </div>
  </div>
);
