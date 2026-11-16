import React from "react";
import { Shield, Radio, Terminal, Laptop, Cpu } from "lucide-react";
import { SystemDiagnosticInfo, DiscordIpcStatus } from "../types";
import { LunarLogo } from "./LunarLogo";

interface NavbarProps {
  activeTab: "catalog" | "ipc" | "runners" | "diagnostics";
  setActiveTab: (tab: "catalog" | "ipc" | "runners" | "diagnostics") => void;
  openLegalModal: () => void;
  systemInfo: SystemDiagnosticInfo | null;
  ipcStatus: DiscordIpcStatus | null;
  activeCount: number;
}

export const Navbar: React.FC<NavbarProps> = ({
  activeTab,
  setActiveTab,
  openLegalModal,
  systemInfo,
  ipcStatus,
  activeCount,
}) => {
  return (
    <header className="border-b border-white/[0.06] bg-[#090d16]/80 backdrop-blur-xl sticky top-0 z-30">
      <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 h-16 flex items-center justify-between">
        {/* Brand identity: Minimal logo in code */}
        <div
          className="flex items-center space-x-3.5 cursor-pointer group"
          onClick={() => setActiveTab("catalog")}
        >
          <div className="flex items-center justify-center w-9 h-9 rounded-xl bg-white/[0.03] border border-white/[0.08] group-hover:border-sky-400/40 transition-all duration-300">
            <LunarLogo size={24} />
          </div>
          <div>
            <div className="flex items-center space-x-2">
              <span className="text-base font-bold tracking-tight text-white font-sans">
                Lunar<span className="text-sky-400">Quest</span>
              </span>
              <span className="text-[10px] font-medium tracking-wider px-1.5 py-0.5 rounded-md bg-white/[0.05] text-slate-300 border border-white/[0.08]">
                v1.0
              </span>
            </div>
            <p className="text-[11px] text-slate-400 tracking-wide font-sans">
              Game Bridge & Presence Companion
            </p>
          </div>
        </div>

        {/* Minimal Center Navigation Tabs */}
        <nav className="flex items-center p-1 rounded-xl bg-white/[0.03] border border-white/[0.06]">
          {[
            { id: "catalog", label: "Quests", icon: Laptop },
            { id: "ipc", label: "Direct IPC", icon: Radio },
            { id: "runners", label: "Runners", icon: Terminal },
            { id: "diagnostics", label: "Status", icon: Cpu },
          ].map((item) => {
            const Icon = item.icon;
            const isCurrent = activeTab === item.id;
            return (
              <button
                key={item.id}
                onClick={() => setActiveTab(item.id as any)}
                className={`px-3.5 py-1.5 rounded-lg text-xs font-medium transition-all duration-200 flex items-center space-x-1.5 ${
                  isCurrent
                    ? "bg-white/[0.08] text-white shadow-sm border border-white/[0.08]"
                    : "text-slate-400 hover:text-slate-200 hover:bg-white/[0.02]"
                }`}
              >
                <Icon className={`w-3.5 h-3.5 ${isCurrent ? "text-sky-400" : "text-slate-400"}`} />
                <span>{item.label}</span>
              </button>
            );
          })}
        </nav>

        {/* Minimal Right Controls */}
        <div className="flex items-center space-x-3">
          {activeCount > 0 ? (
            <div className="flex items-center space-x-1.5 px-2.5 py-1 rounded-lg bg-emerald-500/10 border border-emerald-500/25 text-emerald-400 text-xs font-mono">
              <span className="w-1.5 h-1.5 rounded-full bg-emerald-400 animate-pulse" />
              <span>{activeCount} Active</span>
            </div>
          ) : (
            <div className="hidden sm:flex items-center space-x-1.5 px-2.5 py-1 rounded-lg bg-white/[0.02] border border-white/[0.05] text-slate-400 text-xs font-mono">
              <span className="w-1.5 h-1.5 rounded-full bg-slate-600" />
              <span>Idle</span>
            </div>
          )}

          {/* Legal Center Pill */}
          <button
            onClick={openLegalModal}
            className="flex items-center space-x-1.5 px-3 py-1.5 rounded-lg text-xs font-medium bg-white/[0.03] hover:bg-white/[0.07] border border-white/[0.08] text-slate-300 hover:text-white transition-all"
            title="Open Legal Center (TOS, Privacy Policy, EULA, Disclaimer, License)"
          >
            <Shield className="w-3.5 h-3.5 text-sky-400" />
            <span className="hidden sm:inline">Legal</span>
          </button>
        </div>
      </div>
    </header>
  );
};
