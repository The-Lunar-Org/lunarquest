import React, { useState } from "react";
import { Terminal, Copy, Check, Download, Layers, ShieldCheck, Folder, Monitor, Cpu } from "lucide-react";

export const RunnersHub: React.FC = () => {
  const [copiedId, setCopiedId] = useState<string | null>(null);

  const copyText = (id: string, text: string) => {
    navigator.clipboard.writeText(text);
    setCopiedId(id);
    setTimeout(() => setCopiedId(null), 2000);
  };

  return (
    <div className="max-w-4xl mx-auto space-y-6">
      {/* Intro Header */}
      <div className="rounded-2xl p-6 bg-gradient-to-r from-indigo-950/60 via-slate-900/80 to-purple-950/60 border border-white/10 shadow-xl backdrop-blur-md">
        <div className="flex items-center space-x-3 mb-2">
          <div className="p-3 rounded-xl bg-indigo-500/20 border border-indigo-400/30 text-cyan-400">
            <Layers className="w-6 h-6" />
          </div>
          <div>
            <h2 className="text-xl font-bold text-white tracking-tight">
              Cross-Platform Game Runner Binaries
            </h2>
            <p className="text-xs sm:text-sm text-slate-400">
              Native compiled companion executables for macOS, Windows (.exe), and Linux. Use standalone or allow LunarQuest to automatically orchestrate them in the background.
            </p>
          </div>
        </div>
      </div>

      {/* 3 Platform Binary Cards */}
      <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
        {/* Windows Card */}
        <div className="rounded-2xl p-5 bg-slate-900/80 border border-white/10 shadow-lg flex flex-col justify-between">
          <div>
            <div className="flex items-center justify-between mb-3">
              <span className="text-xs font-bold uppercase tracking-wider text-cyan-400 font-mono">
                Microsoft Windows
              </span>
              <span className="text-[10px] px-2 py-0.5 rounded bg-cyan-500/10 text-cyan-300 border border-cyan-500/20 font-mono">
                PE32+ .exe
              </span>
            </div>
            <h3 className="text-base font-bold text-white mb-1">
              lunarquest-runner.exe
            </h3>
            <p className="text-xs text-slate-400 mb-4">
              Native x86_64 GUI executable for Windows 10/11, Wine, CrossOver, and Parallels VMs. Registers Win32 window and tray icon.
            </p>
            <div className="p-2.5 rounded-xl bg-slate-950 border border-white/5 font-mono text-xs text-slate-300 mb-3 overflow-x-auto">
              lunarquest-runner.exe --title "Warhammer 40,000: Space Marine 2"
            </div>
          </div>
          <button
            onClick={() =>
              copyText("win", 'lunarquest-runner.exe --title "Warhammer 40,000: Space Marine 2"')
            }
            className="w-full flex items-center justify-center space-x-1.5 py-2 rounded-xl text-xs font-semibold bg-slate-800 hover:bg-slate-700 text-slate-200 transition-all border border-white/10"
          >
            {copiedId === "win" ? (
              <>
                <Check className="w-3.5 h-3.5 text-emerald-400" />
                <span className="text-emerald-400">Copied Command</span>
              </>
            ) : (
              <>
                <Copy className="w-3.5 h-3.5 text-slate-400" />
                <span>Copy Command</span>
              </>
            )}
          </button>
        </div>

        {/* macOS Card */}
        <div className="rounded-2xl p-5 bg-slate-900/80 border border-white/10 shadow-lg flex flex-col justify-between">
          <div>
            <div className="flex items-center justify-between mb-3">
              <span className="text-xs font-bold uppercase tracking-wider text-indigo-400 font-mono">
                Apple macOS
              </span>
              <span className="text-[10px] px-2 py-0.5 rounded bg-indigo-500/10 text-indigo-300 border border-indigo-500/20 font-mono">
                ARM64 Mach-O
              </span>
            </div>
            <h3 className="text-base font-bold text-white mb-1">
              lunarquest-runner-darwin
            </h3>
            <p className="text-xs text-slate-400 mb-4">
              Native Apple Silicon binary. Embedded into dynamically created macOS application bundles (`.app`) with custom `Info.plist`.
            </p>
            <div className="p-2.5 rounded-xl bg-slate-950 border border-white/5 font-mono text-xs text-slate-300 mb-3 overflow-x-auto">
              ./lunarquest-runner-darwin --title "Space Marine 2"
            </div>
          </div>
          <button
            onClick={() =>
              copyText("mac", './lunarquest-runner-darwin --title "Space Marine 2"')
            }
            className="w-full flex items-center justify-center space-x-1.5 py-2 rounded-xl text-xs font-semibold bg-slate-800 hover:bg-slate-700 text-slate-200 transition-all border border-white/10"
          >
            {copiedId === "mac" ? (
              <>
                <Check className="w-3.5 h-3.5 text-emerald-400" />
                <span className="text-emerald-400">Copied Command</span>
              </>
            ) : (
              <>
                <Copy className="w-3.5 h-3.5 text-slate-400" />
                <span>Copy Command</span>
              </>
            )}
          </button>
        </div>

        {/* Linux Card */}
        <div className="rounded-2xl p-5 bg-slate-900/80 border border-white/10 shadow-lg flex flex-col justify-between">
          <div>
            <div className="flex items-center justify-between mb-3">
              <span className="text-xs font-bold uppercase tracking-wider text-purple-400 font-mono">
                GNU / Linux
              </span>
              <span className="text-[10px] px-2 py-0.5 rounded bg-purple-500/10 text-purple-300 border border-purple-500/20 font-mono">
                x86_64 Static ELF
              </span>
            </div>
            <h3 className="text-base font-bold text-white mb-1">
              lunarquest-runner-linux
            </h3>
            <p className="text-xs text-slate-400 mb-4">
              Statically compiled Musl ELF executable. Runs out-of-the-box on Ubuntu, Debian, Arch, Fedora without external dependencies.
            </p>
            <div className="p-2.5 rounded-xl bg-slate-950 border border-white/5 font-mono text-xs text-slate-300 mb-3 overflow-x-auto">
              ./lunarquest-runner-linux --title "Space Marine 2"
            </div>
          </div>
          <button
            onClick={() =>
              copyText("linux", './lunarquest-runner-linux --title "Space Marine 2"')
            }
            className="w-full flex items-center justify-center space-x-1.5 py-2 rounded-xl text-xs font-semibold bg-slate-800 hover:bg-slate-700 text-slate-200 transition-all border border-white/10"
          >
            {copiedId === "linux" ? (
              <>
                <Check className="w-3.5 h-3.5 text-emerald-400" />
                <span className="text-emerald-400">Copied Command</span>
              </>
            ) : (
              <>
                <Copy className="w-3.5 h-3.5 text-slate-400" />
                <span>Copy Command</span>
              </>
            )}
          </button>
        </div>
      </div>

      {/* Packaging & Directory Information */}
      <div className="rounded-2xl p-6 bg-slate-900/80 border border-white/10 shadow-xl space-y-4">
        <h3 className="text-sm font-bold text-white uppercase tracking-wider font-mono flex items-center gap-2">
          <Folder className="w-4 h-4 text-cyan-400" /> Local Staging & Output Directories
        </h3>
        <p className="text-xs text-slate-400 leading-relaxed">
          All standalone runner binaries are staged inside <code className="text-indigo-300 bg-slate-950 px-2 py-0.5 rounded">dist-runners/</code> and embedded within the application bundle resources:
        </p>

        <div className="space-y-2 text-xs font-mono">
          <div className="p-3 rounded-xl bg-slate-950 border border-white/5 flex items-center justify-between">
            <span className="text-slate-300">/dist-runners/lunarquest-runner.exe</span>
            <span className="text-cyan-400">Windows Portable Runner</span>
          </div>
          <div className="p-3 rounded-xl bg-slate-950 border border-white/5 flex items-center justify-between">
            <span className="text-slate-300">/dist-runners/lunarquest-runner-darwin</span>
            <span className="text-indigo-400">macOS Native Runner</span>
          </div>
          <div className="p-3 rounded-xl bg-slate-950 border border-white/5 flex items-center justify-between">
            <span className="text-slate-300">/dist-runners/lunarquest-runner-linux</span>
            <span className="text-purple-400">Linux Static Musl Runner</span>
          </div>
        </div>
      </div>
    </div>
  );
};
