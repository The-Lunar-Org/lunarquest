import React, { useState } from "react";
import { Terminal, Copy, Check, Layers, Monitor, HardDrive } from "lucide-react";

export const RunnersHub: React.FC = () => {
  const [copiedId, setCopiedId] = useState<string | null>(null);

  const copyText = (id: string, text: string) => {
    navigator.clipboard.writeText(text);
    setCopiedId(id);
    setTimeout(() => setCopiedId(null), 2000);
  };

  return (
    <div className="max-w-4xl mx-auto space-y-5">
      {/* Sleek Minimal Header */}
      <div className="flex items-center justify-between pb-3 border-b border-white/[0.06]">
        <div>
          <h2 className="text-base font-semibold text-white tracking-tight flex items-center gap-2">
            <Layers className="w-4 h-4 text-sky-400" />
            <span>Cross-Platform Game Runner Binaries</span>
          </h2>
          <p className="text-xs text-zinc-400 mt-0.5">
            Native compiled companion binaries for Windows (.exe), macOS, and Linux. Run standalone or orchestrated via LunarQuest.
          </p>
        </div>
      </div>

      {/* 3 Platform Binary Cards */}
      <div className="grid grid-cols-1 md:grid-cols-3 gap-3.5">
        {/* Windows Card */}
        <div className="rounded-xl p-4 bg-white/[0.02] border border-white/[0.07] flex flex-col justify-between">
          <div>
            <div className="flex items-center justify-between mb-2">
              <span className="text-[11px] font-semibold uppercase tracking-wider text-sky-400 font-mono">
                Windows
              </span>
              <span className="text-[10px] px-1.5 py-0.5 rounded bg-sky-500/10 text-sky-300 border border-sky-500/20 font-mono">
                PE32+ .exe
              </span>
            </div>
            <h3 className="text-sm font-semibold text-white mb-1">
              lunarquest-runner.exe
            </h3>
            <p className="text-xs text-zinc-400 mb-3 leading-relaxed">
              Native Win32 GUI executable for Windows 10/11, Wine, and Parallels VMs. Registers window class and tray icon.
            </p>
            <div className="p-2 rounded-lg bg-black/40 border border-white/[0.04] font-mono text-[11px] text-zinc-300 mb-3 truncate">
              lunarquest-runner.exe --title "Warhammer 40,000: Space Marine 2"
            </div>
          </div>
          <button
            onClick={() =>
              copyText("win", 'lunarquest-runner.exe --title "Warhammer 40,000: Space Marine 2"')
            }
            className="w-full flex items-center justify-center space-x-1.5 py-1.5 rounded-lg text-xs font-medium bg-white/[0.04] hover:bg-white/[0.08] text-zinc-200 border border-white/[0.06] transition-all"
          >
            {copiedId === "win" ? (
              <>
                <Check className="w-3.5 h-3.5 text-emerald-400" />
                <span className="text-emerald-400">Copied</span>
              </>
            ) : (
              <>
                <Copy className="w-3.5 h-3.5 text-zinc-400" />
                <span>Copy Command</span>
              </>
            )}
          </button>
        </div>

        {/* macOS Card */}
        <div className="rounded-xl p-4 bg-white/[0.02] border border-white/[0.07] flex flex-col justify-between">
          <div>
            <div className="flex items-center justify-between mb-2">
              <span className="text-[11px] font-semibold uppercase tracking-wider text-indigo-400 font-mono">
                macOS
              </span>
              <span className="text-[10px] px-1.5 py-0.5 rounded bg-indigo-500/10 text-indigo-300 border border-indigo-500/20 font-mono">
                ARM64 Mach-O
              </span>
            </div>
            <h3 className="text-sm font-semibold text-white mb-1">
              lunarquest-runner-darwin
            </h3>
            <p className="text-xs text-zinc-400 mb-3 leading-relaxed">
              Native Apple Silicon executable. Embedded into dynamically created macOS application bundles (`.app`) with custom `Info.plist`.
            </p>
            <div className="p-2 rounded-lg bg-black/40 border border-white/[0.04] font-mono text-[11px] text-zinc-300 mb-3 truncate">
              ./lunarquest-runner-darwin --title "Space Marine 2"
            </div>
          </div>
          <button
            onClick={() =>
              copyText("mac", './lunarquest-runner-darwin --title "Space Marine 2"')
            }
            className="w-full flex items-center justify-center space-x-1.5 py-1.5 rounded-lg text-xs font-medium bg-white/[0.04] hover:bg-white/[0.08] text-zinc-200 border border-white/[0.06] transition-all"
          >
            {copiedId === "mac" ? (
              <>
                <Check className="w-3.5 h-3.5 text-emerald-400" />
                <span className="text-emerald-400">Copied</span>
              </>
            ) : (
              <>
                <Copy className="w-3.5 h-3.5 text-zinc-400" />
                <span>Copy Command</span>
              </>
            )}
          </button>
        </div>

        {/* Linux Card */}
        <div className="rounded-xl p-4 bg-white/[0.02] border border-white/[0.07] flex flex-col justify-between">
          <div>
            <div className="flex items-center justify-between mb-2">
              <span className="text-[11px] font-semibold uppercase tracking-wider text-emerald-400 font-mono">
                Linux
              </span>
              <span className="text-[10px] px-1.5 py-0.5 rounded bg-emerald-500/10 text-emerald-300 border border-emerald-500/20 font-mono">
                Static ELF
              </span>
            </div>
            <h3 className="text-sm font-semibold text-white mb-1">
              lunarquest-runner-linux
            </h3>
            <p className="text-xs text-zinc-400 mb-3 leading-relaxed">
              Statically compiled Musl-libc binary for all Linux distributions. Zero dynamic glibc library dependencies.
            </p>
            <div className="p-2 rounded-lg bg-black/40 border border-white/[0.04] font-mono text-[11px] text-zinc-300 mb-3 truncate">
              ./lunarquest-runner-linux --title "Space Marine 2"
            </div>
          </div>
          <button
            onClick={() =>
              copyText("linux", './lunarquest-runner-linux --title "Space Marine 2"')
            }
            className="w-full flex items-center justify-center space-x-1.5 py-1.5 rounded-lg text-xs font-medium bg-white/[0.04] hover:bg-white/[0.08] text-zinc-200 border border-white/[0.06] transition-all"
          >
            {copiedId === "linux" ? (
              <>
                <Check className="w-3.5 h-3.5 text-emerald-400" />
                <span className="text-emerald-400">Copied</span>
              </>
            ) : (
              <>
                <Copy className="w-3.5 h-3.5 text-zinc-400" />
                <span>Copy Command</span>
              </>
            )}
          </button>
        </div>
      </div>

      {/* Runner Architecture Note */}
      <div className="rounded-xl p-4 bg-white/[0.02] border border-white/[0.06] text-xs text-zinc-400 space-y-2">
        <h4 className="font-semibold text-zinc-200">How Runner Binaries Work</h4>
        <p className="leading-relaxed text-[11px]">
          Discord detects running games by scanning the operating system's active process table for matching executable names and window titles. The LunarQuest runners create lightweight native windows with matching process names and titles, allowing Discord to register gameplay activity without executing proprietary game code or third-party game anti-cheat software.
        </p>
      </div>
    </div>
  );
};
