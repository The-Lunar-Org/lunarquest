import React, { useState } from "react";
import { Check, Copy, HardDrive, Monitor, Play, Shield, Square, Terminal } from "lucide-react";

interface RunnerPlatform {
  id: "windows" | "macos" | "linux";
  label: string;
  badge: string;
  format: string;
  binary: string;
  arch: string;
  size: string;
  memory: string;
  cpu: string;
  description: string;
  command: string;
  icon: React.ComponentType<{ className?: string }>;
}

const PLATFORMS: RunnerPlatform[] = [
  {
    id: "windows",
    label: "Windows",
    badge: "PE32+",
    format: "Portable Executable 64-bit GUI Subsystem",
    binary: "lunarquest-runner-windows.exe",
    arch: "x86_64",
    size: "1.4 MB",
    memory: "1.2 MB",
    cpu: "< 0.05%",
    description: "Registers genuine Win32 HWND window class and attaches to Windows desktop compositor. Undetectable from official game launcher.",
    command: 'lunarquest-runner-windows.exe --title "Warhammer 40,000: Space Marine 2"',
    icon: Monitor,
  },
  {
    id: "macos",
    label: "macOS",
    badge: "Mach-O",
    format: "ARM64 / x86_64 Universal Mach-O Binary",
    binary: "lunarquest-runner-darwin",
    arch: "arm64 / x86_64",
    size: "1.1 MB",
    memory: "1.8 MB",
    cpu: "< 0.05%",
    description: "AppKit NSApplication bundle with signed Info.plist and CFBundleIdentifier. Matches macOS launch services registration.",
    command: './lunarquest-runner-darwin --title "Space Marine 2"',
    icon: HardDrive,
  },
  {
    id: "linux",
    label: "Linux",
    badge: "Static ELF",
    format: "ELF 64-bit LSB executable, statically linked",
    binary: "lunarquest-runner-linux",
    arch: "x86_64",
    size: "980 KB",
    memory: "850 KB",
    cpu: "< 0.02%",
    description: "Musl-libc static binary supporting X11 atom properties and Wayland wl_surface topologies across any Linux distribution.",
    command: './lunarquest-runner-linux --title "Space Marine 2"',
    icon: Terminal,
  },
];

export const RunnersSchematicView: React.FC = () => {
  const [selectedPlatform, setSelectedPlatform] = useState<RunnerPlatform["id"]>("windows");
  const [simulatedRunning, setSimulatedRunning] = useState(false);
  const [copied, setCopied] = useState(false);

  const active = PLATFORMS.find((p) => p.id === selectedPlatform) ?? PLATFORMS[0];
  const Icon = active.icon;

  const handleCopy = async () => {
    try {
      await navigator.clipboard.writeText(active.command);
      setCopied(true);
      setTimeout(() => setCopied(false), 2000);
    } catch {
      setCopied(false);
    }
  };

  return (
    <div className="lq-feature-view lq-runners-schematic-view">
      <header className="lq-feature-head">
        <div>
          <div className="lq-feature-kicker">
            <Terminal className="h-3.5 w-3.5" aria-hidden="true" />
            Native Runner Binaries
          </div>
          <h3>PE32+ / Mach-O / ELF Architecture</h3>
          <p>
            Lightweight, isolated native binaries that spawn minimal window handles matching official game process titles without launching heavy game clients.
          </p>
        </div>
        <div className="flex rounded-md border border-[rgba(255,255,255,0.08)] bg-[#0A0A0A] p-0.5">
          {PLATFORMS.map((platform) => (
            <button
              key={platform.id}
              type="button"
              onClick={() => setSelectedPlatform(platform.id)}
              className={`rounded px-2.5 py-1 text-[10px] font-mono uppercase tracking-wider transition-colors ${
                selectedPlatform === platform.id
                  ? "bg-[rgba(255,255,255,0.1)] text-[#FFFFFF]"
                  : "text-[#A3A3A3] hover:text-[#FFFFFF]"
              }`}
            >
              {platform.label}
            </button>
          ))}
        </div>
      </header>

      <div className="grid grid-cols-1 gap-3 lg:grid-cols-3">
        <div className="lg:col-span-2 space-y-3">
          {/* Schematic visualizer */}
          <div className="relative rounded-[8px] border border-[rgba(255,255,255,0.08)] bg-[#0A0A0A] p-4">
            <div className="flex items-center justify-between border-b border-[rgba(255,255,255,0.06)] pb-3">
              <div className="flex items-center gap-2">
                <Icon className="h-4 w-4 text-[#FFFFFF]" />
                <span className="font-mono text-[12px] font-semibold text-[#FFFFFF]">{active.binary}</span>
                <span className="rounded border border-[rgba(255,255,255,0.12)] bg-[rgba(255,255,255,0.04)] px-1.5 py-0.5 font-mono text-[8.5px] uppercase text-[#A3A3A3]">
                  {active.badge}
                </span>
              </div>
              <span className="font-mono text-[10px] text-[#737373]">{active.arch}</span>
            </div>

            <div className="my-4">
              <svg viewBox="0 0 540 130" className="h-auto w-full" fill="none">
                <rect x="10" y="10" width="520" height="110" rx="6" stroke="rgba(255,255,255,0.12)" strokeWidth="1" strokeDasharray="3 3" />
                
                {/* Process Block */}
                <rect x="25" y="25" width="140" height="80" rx="4" fill="#141414" stroke="rgba(255,255,255,0.16)" />
                <text x="35" y="45" fill="#FFFFFF" fontSize="10" fontFamily="monospace" fontWeight="600">PID / PROCESS</text>
                <text x="35" y="65" fill="#A3A3A3" fontSize="8.5" fontFamily="monospace">Subsystem: {active.badge}</text>
                <text x="35" y="82" fill="#737373" fontSize="8" fontFamily="monospace">RAM: {active.memory}</text>
                <text x="35" y="95" fill="#737373" fontSize="8" fontFamily="monospace">CPU: {active.cpu}</text>

                {/* Arrow */}
                <path d="M165 65 L205 65" stroke="rgba(255,255,255,0.25)" strokeWidth="1.5" />
                <polygon points="205,62 212,65 205,68" fill="rgba(255,255,255,0.4)" />

                {/* Window Composition Block */}
                <rect x="215" y="25" width="140" height="80" rx="4" fill="#141414" stroke="rgba(255,255,255,0.16)" />
                <text x="225" y="45" fill="#FFFFFF" fontSize="10" fontFamily="monospace" fontWeight="600">WINDOW COMPOSITOR</text>
                <text x="225" y="65" fill="#A3A3A3" fontSize="8.5" fontFamily="monospace">OS Window Class</text>
                <text x="225" y="82" fill="#737373" fontSize="8" fontFamily="monospace">Title: [Game Name]</text>
                <text x="225" y="95" fill="#737373" fontSize="8" fontFamily="monospace">Focused HWND / Surface</text>

                {/* Arrow */}
                <path d="M355 65 L395 65" stroke="rgba(255,255,255,0.25)" strokeWidth="1.5" />
                <polygon points="395,62 402,65 395,68" fill="rgba(255,255,255,0.4)" />

                {/* Discord Detection Block */}
                <rect x="405" y="25" width="115" height="80" rx="4" fill="#141414" stroke="rgba(255,255,255,0.16)" />
                <text x="415" y="45" fill="#FFFFFF" fontSize="10" fontFamily="monospace" fontWeight="600">DISCORD DETECTION</text>
                <text x="415" y="65" fill="#A3A3A3" fontSize="8.5" fontFamily="monospace">Status: Detected</text>
                <text x="415" y="82" fill="#737373" fontSize="8" fontFamily="monospace">Rate: 15:00 Real</text>
                <text x="415" y="95" fill="#737373" fontSize="8" fontFamily="monospace">Zero Token Write</text>
              </svg>
            </div>

            <p className="text-[11px] leading-relaxed text-[#A3A3A3]">
              {active.description}
            </p>
          </div>

          {/* CLI Execution invocation */}
          <div className="flex items-center justify-between rounded-[6px] border border-[rgba(255,255,255,0.08)] bg-[#0A0A0A] p-2.5 font-mono text-[10px]">
            <div className="flex items-center gap-2 overflow-hidden text-ellipsis whitespace-nowrap">
              <span className="text-[#737373]">$</span>
              <span className="text-[#FFFFFF]">{active.command}</span>
            </div>
            <button
              type="button"
              onClick={() => void handleCopy()}
              className="flex shrink-0 items-center gap-1 rounded border border-[rgba(255,255,255,0.1)] px-2 py-1 text-[9px] uppercase tracking-wider text-[#A3A3A3] hover:text-[#FFFFFF]"
            >
              {copied ? <Check className="h-3 w-3" /> : <Copy className="h-3 w-3" />}
              {copied ? "Copied" : "Copy"}
            </button>
          </div>
        </div>

        {/* Telemetry sidebar */}
        <div className="space-y-2.5 font-mono text-[9.5px]">
          <div className="rounded-[6px] border border-[rgba(255,255,255,0.08)] bg-[#0A0A0A] p-3">
            <span className="block uppercase text-[#737373]">Binary Format</span>
            <strong className="mt-1 block text-[11px] font-semibold text-[#FFFFFF]">{active.format}</strong>
          </div>

          <div className="rounded-[6px] border border-[rgba(255,255,255,0.08)] bg-[#0A0A0A] p-3">
            <span className="block uppercase text-[#737373]">Disk Footprint</span>
            <strong className="mt-1 block text-[13px] font-semibold text-[#FFFFFF]">{active.size}</strong>
          </div>

          <div className="rounded-[6px] border border-[rgba(255,255,255,0.08)] bg-[#0A0A0A] p-3">
            <span className="block uppercase text-[#737373]">Idle Memory Footprint</span>
            <strong className="mt-1 block text-[13px] font-semibold text-[#FFFFFF]">{active.memory}</strong>
          </div>

          <div className="rounded-[6px] border border-[rgba(255,255,255,0.08)] bg-[#0A0A0A] p-3">
            <span className="block uppercase text-[#737373]">CPU Utilization</span>
            <strong className="mt-1 block text-[13px] font-semibold text-[#FFFFFF]">{active.cpu}</strong>
          </div>

          <div className="rounded-[6px] border border-[rgba(255,255,255,0.08)] bg-[#0A0A0A] p-3">
            <button
              type="button"
              onClick={() => setSimulatedRunning((v) => !v)}
              className="flex w-full items-center justify-center gap-1.5 rounded bg-[#FFFFFF] py-2 text-[10px] font-semibold uppercase tracking-wider text-[#000000] hover:bg-[#E5E5E5] transition-colors"
            >
              {simulatedRunning ? <Square className="h-3 w-3 fill-current" /> : <Play className="h-3 w-3 fill-current" />}
              {simulatedRunning ? "Kill Runner Process" : "Simulate Launch"}
            </button>
            <span className="mt-2 block text-center text-[8.5px] text-[#737373]">
              {simulatedRunning ? "Runner active (PID 78129 · 15:00 timer)" : "Standby · zero background threads"}
            </span>
          </div>
        </div>
      </div>
    </div>
  );
};
