import React, { useEffect, useState } from "react";
import { ArrowRight, CheckCircle2, Copy, HardDrive, Laptop, Monitor, Play, Square, Terminal } from "lucide-react";

const BINARIES = [
  {
    platform: "macOS",
    icon: Laptop,
    binary: "lunarquest-runner-darwin",
    format: "ARM64 MACH-O",
    detail: "Dynamic .app bundle / Info.plist",
    window: "Space Marine 2",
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
    window: "Space Marine 2",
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
    window: "Space Marine 2",
    lines: [
      ["BUILD", "STATIC-PIE"],
      ["WINDOW", "X11 / WAYLAND"],
      ["LINKAGE", "NO GLIBC"],
    ],
  },
];

function formatElapsed(seconds: number): string {
  const minutes = Math.floor(seconds / 60).toString().padStart(2, "0");
  const rest = (seconds % 60).toString().padStart(2, "0");
  return `${minutes}:${rest}`;
}

export const RunnersScene: React.FC = () => {
  const [selected, setSelected] = useState(0);
  const [running, setRunning] = useState<number | null>(null);
  const [runningAt, setRunningAt] = useState<number | null>(null);
  const [now, setNow] = useState(() => Date.now());
  const [copied, setCopied] = useState(false);
  const active = BINARIES[selected];
  const elapsed = runningAt ? Math.max(0, Math.floor((now - runningAt) / 1000)) : 0;
  const command = `${active.binary} --title "${active.window}"`;

  useEffect(() => {
    if (!runningAt) return;
    const interval = window.setInterval(() => setNow(Date.now()), 1000);
    return () => window.clearInterval(interval);
  }, [runningAt]);

  const selectRunner = (index: number) => {
    setSelected(index);
    setCopied(false);
  };

  const toggleRunner = () => {
    if (running === selected) {
      setRunning(null);
      setRunningAt(null);
      return;
    }
    setRunning(selected);
    setRunningAt(Date.now());
    setNow(Date.now());
  };

  const copyCommand = async () => {
    try {
      await navigator.clipboard.writeText(command);
      setCopied(true);
      window.setTimeout(() => setCopied(false), 1600);
    } catch {
      // Clipboard access can be denied in embedded previews.
    }
  };

  return (
    <div className="flex h-full min-h-0 flex-col bg-[#070707] text-zinc-200">
      <div className="flex h-10 shrink-0 items-center justify-between border-b border-white/[0.08] px-3">
        <div className="flex items-center gap-2">
          <HardDrive className="h-3 w-3 text-white" strokeWidth={1.5} />
          <span className="text-[9px] font-medium text-white">Runner binaries</span>
        </div>
        <span className="font-mono text-[6.5px] uppercase tracking-[0.1em] text-zinc-500">
          3 builds / verified
        </span>
      </div>

      <div className="flex min-h-0 flex-1 flex-col gap-2 p-2.5 sm:gap-2.5 sm:p-3">
        <div className="grid grid-cols-3 gap-px border border-white/[0.08] bg-white/[0.08] sm:hidden">
          {BINARIES.map((item, index) => (
            <button
              key={item.platform}
              type="button"
              aria-pressed={selected === index}
              onClick={() => selectRunner(index)}
              className={`flex items-center justify-center gap-1 px-1 py-2 font-mono text-[6.5px] uppercase tracking-[0.08em] transition-colors ${
                selected === index ? "bg-white text-black" : "bg-[#0a0a0a] text-zinc-500"
              }`}
            >
              <item.icon className="h-2.5 w-2.5" strokeWidth={1.5} />
              {item.platform}
            </button>
          ))}
        </div>

        <div className="grid min-h-0 flex-1 grid-cols-1 gap-1.5 sm:grid-cols-3">
          {BINARIES.map((item, index) => {
            const Icon = item.icon;
            const isSelected = selected === index;
            const isRunning = running === index;
            return (
              <button
                key={item.platform}
                type="button"
                aria-pressed={isSelected}
                onClick={() => selectRunner(index)}
                className={`${isSelected ? "flex" : "hidden"} min-h-0 flex-col justify-between overflow-hidden rounded-[3px] border p-2.5 text-left transition-all sm:flex ${
                  isSelected
                    ? "border-white/30 bg-white/[0.055]"
                    : "border-white/[0.08] bg-white/[0.012] hover:border-white/20 hover:bg-white/[0.025]"
                }`}
              >
                <div className="flex min-h-0 w-full flex-1 flex-col overflow-y-auto sm:overflow-visible">
                  <div className="mb-2 flex items-center justify-between">
                    <span className="font-mono text-[6.5px] uppercase tracking-[0.12em] text-zinc-400">
                      {item.platform}
                    </span>
                    <Icon className="h-2.5 w-2.5 text-zinc-500" strokeWidth={1.5} />
                  </div>
                  <div className="truncate font-mono text-[7.5px] leading-relaxed text-white">{item.binary}</div>
                  <div className="mt-1 border border-white/10 px-1.5 py-1 font-mono text-[6px] text-zinc-500">
                    {item.format}
                  </div>

                  <div className="mt-3 space-y-1.5 border-t border-white/[0.06] pt-2">
                    {item.lines.map(([label, value]) => (
                      <div key={label} className="flex items-center justify-between gap-2 font-mono text-[6px]">
                        <span className="text-zinc-600">{label}</span>
                        <span className="text-zinc-300">{value}</span>
                      </div>
                    ))}
                  </div>

                  <div className="mt-2.5 border border-white/[0.08] bg-black p-1.5">
                    <div className="flex items-center justify-between border-b border-white/[0.06] pb-1.5 font-mono text-[6px]">
                      <span className="text-zinc-600">Process</span>
                      <span
                        className={`flex items-center gap-1 ${
                          isRunning ? "text-emerald-300" : "text-zinc-400"
                        }`}
                      >
                        <span className={`h-1 w-1 rounded-full ${isRunning ? "bg-emerald-400" : "bg-zinc-600"}`} />
                        {isRunning ? "Running" : "Ready"}
                      </span>
                    </div>
                    <div className="mt-1.5 flex items-center justify-between font-mono text-[6px]">
                      <span className="text-zinc-600">Elapsed</span>
                      <span className="text-zinc-300">{isRunning ? formatElapsed(elapsed) : "--:--"}</span>
                    </div>
                  </div>

                  <div className="mt-2 hidden min-h-0 flex-1 flex-col border border-white/[0.06] bg-black p-1.5 font-mono text-[6px] leading-4 sm:flex">
                    <div className="text-zinc-600">Process log</div>
                    <div className={isRunning ? "mt-1 text-zinc-400" : "mt-1 text-zinc-600"}>
                      {isRunning ? (
                        <>
                          <div>spawn / verified</div>
                          <div>window / {item.window}</div>
                          <div className="text-emerald-300">pid active / {formatElapsed(elapsed)}</div>
                        </>
                      ) : (
                        <>
                          <div>idle / waiting</div>
                          <div>target / {item.window}</div>
                          <div>select and launch</div>
                        </>
                      )}
                    </div>
                  </div>
                </div>
                <div className="mt-2 flex items-end justify-between gap-1 border-t border-white/[0.06] pt-2">
                  <span className="text-[6px] leading-relaxed text-zinc-500">{item.detail}</span>
                  <CheckCircle2 className="h-2.5 w-2.5 shrink-0 text-zinc-400" strokeWidth={1.5} />
                </div>
              </button>
            );
          })}
        </div>

        <div className="flex shrink-0 flex-wrap items-center justify-between gap-2 border border-white/[0.08] bg-white/[0.015] p-2">
          <div className="min-w-0">
            <div className="font-mono text-[6px] uppercase tracking-[0.1em] text-zinc-600">Selected command</div>
            <div className="mt-1 truncate font-mono text-[6.5px] text-zinc-300">{command}</div>
          </div>
          <div className="flex items-center gap-1">
            <button
              type="button"
              onClick={() => void copyCommand()}
              className="flex h-6 items-center gap-1 rounded border border-white/10 bg-white/[0.03] px-2 font-mono text-[6.5px] text-zinc-300 transition-colors hover:border-white/25 hover:text-white"
            >
              {copied ? <CheckCircle2 className="h-2.5 w-2.5 text-emerald-300" /> : <Copy className="h-2.5 w-2.5" />}
              {copied ? "Copied" : "Copy"}
            </button>
            <button
              type="button"
              onClick={toggleRunner}
              className={`flex h-6 items-center gap-1 rounded border px-2 text-[6.5px] font-semibold transition-all ${
                running === selected
                  ? "border-rose-400/25 bg-rose-400/[0.08] text-rose-300 hover:bg-rose-400/[0.14]"
                  : "border-white bg-white text-black hover:bg-zinc-200"
              }`}
            >
              {running === selected ? <Square className="h-2 w-2 fill-current" /> : <Play className="h-2 w-2 fill-current" />}
              {running === selected ? "Stop runner" : "Launch selected"}
            </button>
          </div>
        </div>

        <div className="hidden shrink-0 border border-white/[0.08] bg-black p-2.5 sm:block">
          <div className="mb-2 flex items-center justify-between">
            <span className="font-mono text-[6.5px] uppercase tracking-[0.12em] text-zinc-500">
              Process detection path
            </span>
            <span className="font-mono text-[6px] text-zinc-500">OS table / read only</span>
          </div>
          <div className="flex items-center gap-1.5">
            <div className="flex-1 border border-white/15 bg-white/[0.03] px-2 py-1.5">
              <div className="font-mono text-[6px] text-zinc-600">Runner</div>
              <div className="mt-0.5 truncate font-mono text-[7px] text-white">{active.binary}</div>
            </div>
            <ArrowRight className="h-2.5 w-2.5 shrink-0 text-zinc-600" strokeWidth={1.5} />
            <div className="flex-1 border border-white/15 bg-white/[0.03] px-2 py-1.5">
              <div className="font-mono text-[6px] text-zinc-600">Window title</div>
              <div className="mt-0.5 truncate font-mono text-[7px] text-white">{active.window}</div>
            </div>
            <ArrowRight className="h-2.5 w-2.5 shrink-0 text-zinc-600" strokeWidth={1.5} />
            <div
              className={`flex-1 border px-2 py-1.5 transition-colors ${
                running === selected
                  ? "border-emerald-400/25 bg-emerald-400/[0.08] text-emerald-300"
                  : "border-white/20 bg-white text-black"
              }`}
            >
              <div className="font-mono text-[6px] opacity-60">Discord</div>
              <div className="mt-0.5 font-mono text-[7px] font-semibold">
                {running === selected ? "DETECTED" : "READY"}
              </div>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
};
