import React, { useState } from "react";
import { ArrowRight, ArrowUpRight, Check, CheckCircle2, Copy, Radio, ShieldCheck, Terminal } from "lucide-react";
import { SectionHeading } from "./SectionHeading";
import { Reveal } from "./Reveal";
import { Crosshair } from "./Crosshair";
import { CAMPAIGNS } from "../content";

interface BentoCellProps {
  label: string;
  index: string;
  className?: string;
  contentClassName?: string;
  children: React.ReactNode;
}

const BentoCell: React.FC<BentoCellProps> = ({
  label,
  index,
  className = "",
  contentClassName = "",
  children,
}) => (
  <Reveal className={`group/cell relative border-b border-r border-white/[0.08] bg-black ${className}`}>
    <Crosshair className="-left-[6px] -top-[6px]" size={11} />
    <div className="flex items-center justify-between border-b border-white/[0.06] px-4 py-3 font-mono text-[8px] uppercase tracking-[0.14em] text-zinc-500">
      <span>{label}</span>
      <span className="text-zinc-500 transition-colors group-hover/cell:text-zinc-500">{index}</span>
    </div>
    <div className={`p-4 sm:p-5 ${contentClassName}`}>{children}</div>
  </Reveal>
);

const LedgerRow: React.FC<{ label: string; value: string; muted?: boolean }> = ({ label, value, muted }) => (
  <div className="flex items-center justify-between gap-4 border-b border-white/[0.06] py-3 last:border-b-0">
    <span className="font-mono text-[8px] uppercase tracking-[0.1em] text-zinc-500">{label}</span>
    <span className={`flex items-center gap-1.5 font-mono text-[9px] ${muted ? "text-zinc-500" : "text-white"}`}>
      {!muted && <Check className="h-3 w-3" strokeWidth={1.5} />}
      {value}
    </span>
  </div>
);

const CommandCard: React.FC = () => {
  const [copied, setCopied] = useState(false);
  const command = './lunarquest-runner-darwin --title "Space Marine 2"';

  const copyCommand = async () => {
    try {
      await navigator.clipboard.writeText(command);
      setCopied(true);
    } catch {
      const textarea = document.createElement("textarea");
      textarea.value = command;
      textarea.style.position = "fixed";
      textarea.style.opacity = "0";
      document.body.appendChild(textarea);
      textarea.select();
      document.execCommand("copy");
      document.body.removeChild(textarea);
      setCopied(true);
    }
    window.setTimeout(() => setCopied(false), 2200);
  };

  return (
    <div className="flex h-full flex-col justify-between gap-5">
      <div className="border border-white/[0.08] bg-[#080808]">
        <div className="flex items-center justify-between border-b border-white/[0.06] px-2.5 py-2">
          <span className="flex items-center gap-1.5 font-mono text-[7px] uppercase tracking-[0.1em] text-zinc-500">
            <Terminal className="h-2.5 w-2.5" strokeWidth={1.5} />
            Runner invocation
          </span>
          <div className="flex items-center gap-1">
            <kbd className="border border-white/10 bg-white/[0.03] px-1 py-0.5 font-mono text-[6px] text-zinc-500">CMD</kbd>
            <kbd className="border border-white/10 bg-white/[0.03] px-1 py-0.5 font-mono text-[6px] text-zinc-500">C</kbd>
          </div>
        </div>
        <div className="overflow-x-auto p-2.5 font-mono text-[8px] leading-5 text-zinc-400 scene-scroll">
          <span className="text-zinc-500">$ </span>
          {command}
        </div>
      </div>

      <button
        type="button"
        onClick={copyCommand}
        className="relative flex min-h-11 w-full items-center justify-between overflow-hidden border border-white/15 bg-transparent px-3 text-left transition-colors hover:border-white/40 hover:bg-white/[0.04]"
      >
        <span className="flex items-center gap-2 font-mono text-[8px] uppercase tracking-[0.1em] text-zinc-300">
          {copied ? <Check className="h-3 w-3" strokeWidth={1.5} /> : <Copy className="h-3 w-3" strokeWidth={1.5} />}
          {copied ? "Copied" : "Copy command"}
        </span>
        <ArrowUpRight className="h-3.5 w-3.5 text-zinc-500" strokeWidth={1.5} />
      </button>
      <span aria-live="polite" className="sr-only">
        {copied ? "Runner command copied to clipboard" : ""}
      </span>
    </div>
  );
};

export const BentoGrid: React.FC = () => (
  <section id="system" className="relative border-t border-white/[0.06] py-20 lg:py-28">
    <div
      aria-hidden="true"
      className="pointer-events-none absolute inset-0 bg-[radial-gradient(ellipse_44%_36%_at_68%_45%,rgba(255,255,255,0.035),transparent_75%)]"
    />
    <div className="relative mx-auto max-w-[1520px] px-4 sm:px-6 lg:px-10">
      <SectionHeading
        index="02"
        eyebrow="System"
        title="Local by construction."
        description="Every moving part is visible: the session clock, the transport, the binary, and the privacy boundary. Nothing is routed through a remote account."
      />

      <div className="mt-12 grid grid-cols-1 border-l border-t border-white/[0.08] md:grid-cols-12 lg:mt-16">
        <BentoCell
          label="Live session / 01"
          index="02.1"
          className="md:col-span-7"
          contentClassName="min-h-[286px]"
        >
          <div className="flex h-full flex-col justify-between gap-8">
            <div className="flex items-start justify-between gap-4">
              <div className="flex items-center gap-3">
                <div className="flex h-12 w-12 shrink-0 items-center justify-center border border-white/15 bg-white/[0.05] font-mono text-xs font-semibold text-white">
                  DF
                </div>
                <div>
                  <div className="font-mono text-[8px] uppercase tracking-[0.12em] text-zinc-500">Active session</div>
                  <div className="mt-1 text-lg font-medium tracking-[-0.03em] text-white">Delta Force</div>
                  <div className="mt-1 font-mono text-[8px] text-zinc-500">PID 48921 / DARWIN ARM64</div>
                </div>
              </div>
              <div className="flex items-center gap-1.5 border border-white/15 bg-white/[0.03] px-2 py-1.5 font-mono text-[7px] uppercase tracking-[0.1em] text-zinc-300">
                <span className="pulse-dot relative h-1 w-1 rounded-full bg-white" />
                Running
              </div>
            </div>

            <div>
              <div className="flex items-end justify-between gap-4">
                <div className="font-mono text-[clamp(2.4rem,5.2vw,4.6rem)] leading-none tracking-[-0.07em] text-white">
                  11:42
                </div>
                <div className="pb-1 font-mono text-[10px] text-zinc-500">/ 15:00</div>
              </div>
              <div className="mt-4 h-[3px] w-full bg-white/10">
                <div className="h-full w-[78%] bg-white" />
              </div>
              <div className="mt-3 flex items-center justify-between font-mono text-[8px] uppercase tracking-[0.1em] text-zinc-500">
                <span>78% elapsed</span>
                <span>Claim at 15:00</span>
              </div>
            </div>

            <div className="grid grid-cols-3 border-t border-white/[0.07] pt-3 font-mono text-[8px] uppercase tracking-[0.08em]">
              <div>
                <div className="text-zinc-500">Executable</div>
                <div className="mt-1 truncate text-zinc-300">deltaforceclient.exe</div>
              </div>
              <div className="border-l border-white/[0.07] pl-3">
                <div className="text-zinc-500">Reward</div>
                <div className="mt-1 text-zinc-300">700 Orbs</div>
              </div>
              <div className="border-l border-white/[0.07] pl-3">
                <div className="text-zinc-500">IPC</div>
                <div className="mt-1 flex items-center gap-1 text-white">
                  Connected <Radio className="h-2.5 w-2.5" strokeWidth={1.5} />
                </div>
              </div>
            </div>
          </div>
        </BentoCell>

        <BentoCell label="Privacy ledger" index="02.2" className="md:col-span-5" contentClassName="min-h-[286px]">
          <div className="flex h-full flex-col justify-between gap-6">
            <div className="flex items-start justify-between gap-5">
              <div>
                <div className="text-lg font-medium tracking-[-0.03em] text-white">No account handoff.</div>
                <p className="mt-2 max-w-xs text-[12px] leading-6 text-zinc-500">
                  LunarQuest writes activity packets locally. It never asks for your Discord password or token.
                </p>
              </div>
              <ShieldCheck className="h-6 w-6 shrink-0 text-zinc-500" strokeWidth={1.5} />
            </div>

            <div>
              <LedgerRow label="Token access" value="Not requested" />
              <LedgerRow label="Network" value="Local socket only" />
              <LedgerRow label="Telemetry" value="Opt-in" />
              <LedgerRow label="Crash reporting" value="None" muted />
            </div>

            <div className="flex items-center gap-2 border-t border-white/[0.07] pt-3 font-mono text-[8px] uppercase tracking-[0.1em] text-zinc-500">
              <CheckCircle2 className="h-3 w-3 text-zinc-400" strokeWidth={1.5} />
              Privacy boundary verified
            </div>
          </div>
        </BentoCell>

        <BentoCell label="Catalog crop" index="02.3" className="md:col-span-5" contentClassName="min-h-[268px]">
          <div className="flex h-full flex-col">
            <div className="flex items-center justify-between gap-3">
              <div>
                <div className="text-lg font-medium tracking-[-0.03em] text-white">25,296 entries</div>
                <div className="mt-1 font-mono text-[8px] uppercase tracking-[0.1em] text-zinc-500">
                  Search / cache / inspect
                </div>
              </div>
              <div className="border border-white/10 bg-white/[0.03] p-2">
                <Terminal className="h-3.5 w-3.5 text-zinc-500" strokeWidth={1.5} />
              </div>
            </div>

            <div className="mt-4 flex flex-1 flex-col divide-y divide-white/[0.05] border-y border-white/[0.07]">
              {CAMPAIGNS.slice(0, 3).map((campaign, index) => (
                <div key={campaign.name} className="group/row flex items-center gap-2.5 py-2.5">
                  <div className="flex h-7 w-7 shrink-0 items-center justify-center border border-white/10 bg-white/[0.035] font-mono text-[7px] text-zinc-300">
                    {campaign.code}
                  </div>
                  <div className="min-w-0 flex-1">
                    <div className="truncate text-[11px] font-medium text-zinc-200">{campaign.name}</div>
                    <div className="mt-0.5 font-mono text-[7px] uppercase tracking-[0.08em] text-zinc-500">
                      {campaign.category}
                    </div>
                  </div>
                  <span className="hidden font-mono text-[7px] text-zinc-500 sm:inline">700 ORBS</span>
                  <ArrowUpRight
                    className="h-3 w-3 text-zinc-500 transition-colors group-hover/row:text-white"
                    strokeWidth={1.5}
                  />
                </div>
              ))}
            </div>

            <a
              href="#interface"
              className="mt-3 flex items-center justify-between font-mono text-[8px] uppercase tracking-[0.1em] text-zinc-500 transition-colors hover:text-white"
            >
              Open catalog feature
              <ArrowRight className="h-3 w-3" strokeWidth={1.5} />
            </a>
          </div>
        </BentoCell>

        <BentoCell label="Transport diagram" index="02.4" className="md:col-span-4" contentClassName="min-h-[268px]">
          <div className="flex h-full flex-col justify-between gap-4">
            <div>
              <div className="text-lg font-medium tracking-[-0.03em] text-white">Two hops. No cloud.</div>
              <p className="mt-2 text-[11px] leading-5 text-zinc-500">
                A Unix domain socket or Windows named pipe carries the activity packet.
              </p>
            </div>

            <svg viewBox="0 0 340 112" className="w-full" fill="none" aria-hidden="true">
              <rect x="2" y="30" width="92" height="48" stroke="rgba(255,255,255,0.18)" strokeWidth="1" />
              <rect x="124" y="30" width="92" height="48" stroke="rgba(255,255,255,0.34)" strokeWidth="1" />
              <rect x="246" y="30" width="92" height="48" stroke="rgba(255,255,255,0.18)" strokeWidth="1" />
              <path d="M94 54h30M216 54h30" stroke="rgba(255,255,255,0.3)" strokeWidth="1" strokeDasharray="3 3" />
              <circle cx="109" cy="54" r="2.5" fill="white" />
              <circle cx="231" cy="54" r="2.5" fill="white" />
              <path d="M170 16v14M170 78v14" stroke="rgba(255,255,255,0.14)" strokeWidth="1" />
              <circle cx="170" cy="16" r="2" fill="rgba(255,255,255,0.4)" />
              <circle cx="170" cy="92" r="2" fill="rgba(255,255,255,0.4)" />
              <text x="48" y="50" textAnchor="middle" fill="#737373" fontSize="7" fontFamily="JetBrains Mono Variable, monospace">
                LUNAR
              </text>
              <text x="48" y="63" textAnchor="middle" fill="#A3A3A3" fontSize="7" fontFamily="JetBrains Mono Variable, monospace">
                QUEST
              </text>
              <text x="170" y="50" textAnchor="middle" fill="#FFFFFF" fontSize="7" fontFamily="JetBrains Mono Variable, monospace">
                IPC 0
              </text>
              <text x="170" y="63" textAnchor="middle" fill="#737373" fontSize="6" fontFamily="JetBrains Mono Variable, monospace">
                LOCAL
              </text>
              <text x="292" y="50" textAnchor="middle" fill="#737373" fontSize="7" fontFamily="JetBrains Mono Variable, monospace">
                DISCORD
              </text>
              <text x="292" y="63" textAnchor="middle" fill="#A3A3A3" fontSize="7" fontFamily="JetBrains Mono Variable, monospace">
                DESKTOP
              </text>
            </svg>

            <div className="space-y-1.5 border-t border-white/[0.07] pt-3 font-mono text-[7px] uppercase tracking-[0.08em]">
              <div className="flex justify-between text-zinc-500">
                <span>Opcode 0</span>
                <span className="text-zinc-400">Handshake</span>
              </div>
              <div className="flex justify-between text-zinc-500">
                <span>Opcode 1</span>
                <span className="text-white">Set activity</span>
              </div>
            </div>
          </div>
        </BentoCell>

        <BentoCell label="Runner command" index="02.5" className="md:col-span-3" contentClassName="min-h-[268px]">
          <CommandCard />
        </BentoCell>

        <BentoCell label="Platform matrix" index="02.6" className="md:col-span-8" contentClassName="min-h-[290px]">
          <div className="flex h-full flex-col justify-between gap-6">
            <div className="flex items-start justify-between gap-4">
              <div>
                <div className="text-lg font-medium tracking-[-0.03em] text-white">Compiled, not wrapped.</div>
                <p className="mt-2 max-w-md text-[11px] leading-5 text-zinc-500">
                  Native runner binaries create a lightweight window with the process name Discord already detects.
                </p>
              </div>
              <div className="hidden border border-white/10 px-2 py-1 font-mono text-[7px] uppercase tracking-[0.1em] text-zinc-500 sm:block">
                3 / 3 verified
              </div>
            </div>

            <div className="grid gap-px border border-white/[0.08] bg-white/[0.07] sm:grid-cols-3">
              {[
                { os: "macOS", binary: "lunarquest-runner-darwin", format: "ARM64 / Mach-O" },
                { os: "Windows", binary: "lunarquest-runner.exe", format: "x86-64 / PE32+" },
                { os: "Linux", binary: "lunarquest-runner-linux", format: "MUSL / static ELF" },
              ].map((platform) => (
                <div key={platform.os} className="bg-black p-3">
                  <div className="flex items-center justify-between font-mono text-[7px] uppercase tracking-[0.1em] text-zinc-500">
                    <span>{platform.os}</span>
                    <CheckCircle2 className="h-2.5 w-2.5 text-zinc-500" strokeWidth={1.5} />
                  </div>
                  <div className="mt-3 truncate font-mono text-[8px] text-zinc-200">{platform.binary}</div>
                  <div className="mt-1.5 font-mono text-[7px] uppercase tracking-[0.08em] text-zinc-500">
                    {platform.format}
                  </div>
                </div>
              ))}
            </div>

            <div className="flex flex-wrap items-center gap-2 font-mono text-[8px] uppercase tracking-[0.08em] text-zinc-500">
              <span>Process name</span>
              <ArrowRight className="h-3 w-3" strokeWidth={1.5} />
              <span>Window title</span>
              <ArrowRight className="h-3 w-3" strokeWidth={1.5} />
              <span className="border border-white/20 bg-white px-1.5 py-1 text-black">Detected</span>
              <span className="ml-auto hidden text-zinc-500 sm:inline">OS TABLE / READ ONLY</span>
            </div>
          </div>
        </BentoCell>

        <BentoCell label="Campaign queue" index="02.7" className="md:col-span-4" contentClassName="min-h-[290px]">
          <div className="flex h-full flex-col justify-between gap-5">
            <div className="flex items-start justify-between gap-3">
              <div>
                <div className="text-lg font-medium tracking-[-0.03em] text-white">Active queue</div>
                <div className="mt-1 font-mono text-[8px] uppercase tracking-[0.1em] text-zinc-500">
                  Cloud feed / 4 detected
                </div>
              </div>
              <span className="flex items-center gap-1 border border-white/15 px-1.5 py-1 font-mono text-[7px] uppercase tracking-[0.08em] text-zinc-400">
                <span className="h-1 w-1 rounded-full bg-white" />
                Synced
              </span>
            </div>

            <div className="divide-y divide-white/[0.05] border-y border-white/[0.07]">
              {CAMPAIGNS.map((campaign, index) => (
                <div key={campaign.name} className="flex items-center gap-2.5 py-2.5">
                  <span className="w-4 font-mono text-[7px] text-zinc-500">0{index + 1}</span>
                  <div className="min-w-0 flex-1">
                    <div className="truncate text-[10px] text-zinc-200">{campaign.name}</div>
                    <div className="mt-1 h-px w-full bg-white/[0.07]">
                      <div className="h-full bg-white/40" style={{ width: `${Math.max(12, 70 - index * 13)}%` }} />
                    </div>
                  </div>
                  <span className="font-mono text-[7px] text-zinc-500">700</span>
                </div>
              ))}
            </div>

            <div className="flex items-center justify-between font-mono text-[8px] uppercase tracking-[0.1em] text-zinc-500">
              <span>Parallel sessions</span>
              <span className="text-zinc-300">Enabled</span>
            </div>
          </div>
        </BentoCell>
      </div>
    </div>
  </section>
);
