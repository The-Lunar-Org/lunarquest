import React from "react";
import { ArrowRight, CheckCircle2, HardDrive, Laptop, Monitor, Terminal } from "lucide-react";

const BINARIES = [
  {
    platform: "macOS",
    icon: Laptop,
    binary: "lunarquest-runner-darwin",
    format: "ARM64 MACH-O",
    detail: "Dynamic .app bundle / Info.plist",
    lines: [
      ["BUNDLE", "APP / DYNAMIC"],
      ["WINDOW", "COCOA / WINIT"],
      ["LINKAGE", "SYSTEM FRAMEWORKS"],
    ],
  },
  {
    platform: "Windows",
    icon: Monitor,
    binary: "lunarquest-runner.exe",
    format: "X86-64 PE32+",
    detail: "Win32 window class / tray icon",
    lines: [
      ["SUBSYSTEM", "WIN32 / GUI"],
      ["TRANSPORT", "NAMED PIPE"],
      ["LINKAGE", "NO RUNTIME"],
    ],
  },
  {
    platform: "Linux",
    icon: Terminal,
    binary: "lunarquest-runner-linux",
    format: "STATIC MUSL ELF",
    detail: "No dynamic glibc dependency",
    lines: [
      ["BUILD", "STATIC-PIE"],
      ["WINDOW", "X11 / WAYLAND"],
      ["LINKAGE", "NO GLIBC"],
    ],
  },
];

export const RunnersScene: React.FC = () => (
  <div className="flex h-full flex-col bg-[#070707] text-zinc-200">
    <div className="flex h-9 shrink-0 items-center justify-between border-b border-white/[0.07] px-3">
      <div className="flex items-center gap-2">
        <HardDrive className="h-3 w-3 text-white" strokeWidth={1.5} />
        <span className="text-[8px] font-medium text-white sm:text-[9px]">Cross-platform runner binaries</span>
      </div>
      <span className="font-mono text-[6px] uppercase tracking-[0.1em] text-zinc-500">3 BUILDS / VERIFIED</span>
    </div>

    <div className="flex min-h-0 flex-1 flex-col gap-2 p-2.5 sm:gap-3 sm:p-3">
      <div className="grid min-h-0 flex-1 grid-cols-1 gap-1.5 sm:grid-cols-3">
        {BINARIES.map((item) => {
          const Icon = item.icon;
          return (
            <div
              key={item.platform}
              className="flex min-h-0 flex-col justify-between border border-white/[0.08] bg-white/[0.015] p-2.5 transition-colors hover:border-white/20"
            >
              <div>
                <div className="mb-2 flex items-center justify-between">
                  <span className="font-mono text-[6px] uppercase tracking-[0.12em] text-zinc-400">
                    {item.platform}
                  </span>
                  <Icon className="h-2.5 w-2.5 text-zinc-500" strokeWidth={1.5} />
                </div>
                <div className="font-mono text-[7px] leading-relaxed text-white">{item.binary}</div>
                <div className="mt-1 border border-white/10 px-1.5 py-1 font-mono text-[6px] text-zinc-500">
                  {item.format}
                </div>

                <div className="mt-3 space-y-1.5 border-t border-white/[0.06] pt-2">
                  {item.lines.map(([label, value]) => (
                    <div key={label} className="flex items-center justify-between gap-2 font-mono text-[6px]">
                      <span className="text-zinc-500">{label}</span>
                      <span className="text-zinc-300">{value}</span>
                    </div>
                  ))}
                </div>

                <div className="mt-3 border border-white/[0.07] bg-black p-1.5 font-mono text-[6px] leading-4 text-zinc-500">
                  <span className="text-zinc-500">$ </span>
                  {item.binary.split("/").pop()} --title
                  <br />
                  <span className="text-zinc-300">"Space Marine 2"</span>
                </div>

                <div className="mt-2 border border-white/[0.08] bg-white/[0.02] p-1.5">
                  <div className="flex items-center justify-between border-b border-white/[0.06] pb-1.5 font-mono text-[6px]">
                    <span className="text-zinc-500">PROCESS</span>
                    <span className="flex items-center gap-1 text-zinc-300">
                      <span className="h-1 w-1 rounded-full bg-white" />
                      RUNNING
                    </span>
                  </div>
                  <div className="mt-1.5 flex items-center justify-between font-mono text-[6px]">
                    <span className="text-zinc-500">WINDOW</span>
                    <span className="truncate text-zinc-300">Warhammer 40,000</span>
                  </div>
                  <div className="mt-1 flex items-center justify-between font-mono text-[6px]">
                    <span className="text-zinc-500">MATCH</span>
                    <span className="text-zinc-300">EXACT / TITLE</span>
                  </div>
                </div>
              </div>
              <div className="mt-2 flex items-end justify-between gap-1 border-t border-white/[0.06] pt-2">
                <span className="text-[6px] leading-relaxed text-zinc-500">{item.detail}</span>
                <CheckCircle2 className="h-2.5 w-2.5 shrink-0 text-zinc-400" strokeWidth={1.5} />
              </div>
            </div>
          );
        })}
      </div>

      <div className="hidden shrink-0 border border-white/[0.08] bg-black p-2.5 sm:block">
        <div className="mb-2 flex items-center justify-between">
          <span className="font-mono text-[6px] uppercase tracking-[0.12em] text-zinc-500">PROCESS DETECTION PATH</span>
          <span className="font-mono text-[6px] text-zinc-500">OS TABLE / READ ONLY</span>
        </div>
        <div className="flex items-center gap-1.5">
          <div className="flex-1 border border-white/15 bg-white/[0.03] px-2 py-1.5">
            <div className="font-mono text-[6px] text-zinc-500">RUNNER</div>
            <div className="mt-0.5 font-mono text-[7px] text-white">game-name.exe</div>
          </div>
          <ArrowRight className="h-2.5 w-2.5 shrink-0 text-zinc-500" strokeWidth={1.5} />
          <div className="flex-1 border border-white/15 bg-white/[0.03] px-2 py-1.5">
            <div className="font-mono text-[6px] text-zinc-500">WINDOW TITLE</div>
            <div className="mt-0.5 truncate font-mono text-[7px] text-white">Warhammer 40,000</div>
          </div>
          <ArrowRight className="h-2.5 w-2.5 shrink-0 text-zinc-500" strokeWidth={1.5} />
          <div className="flex-1 border border-white/20 bg-white px-2 py-1.5 text-black">
            <div className="font-mono text-[6px] opacity-60">DISCORD</div>
            <div className="mt-0.5 font-mono text-[7px] font-semibold">DETECTED</div>
          </div>
        </div>
      </div>
    </div>
  </div>
);
