import React from "react";
import { Shield, Radio, Terminal, Laptop, Activity, Mail, Sparkles, Film, MessageSquarePlus } from "lucide-react";
import { openUrl } from "@tauri-apps/plugin-opener";
import { SystemDiagnosticInfo, DiscordIpcStatus } from "../types";
import { LunarLogo } from "./LunarLogo";

interface NavbarProps {
  activeTab: "catalog" | "video" | "ipc" | "runners" | "diagnostics";
  setActiveTab: (tab: "catalog" | "video" | "ipc" | "runners" | "diagnostics") => void;
  openLegalModal: () => void;
  openUpdateModal: () => void;
  systemInfo: SystemDiagnosticInfo | null;
  ipcStatus: DiscordIpcStatus | null;
  activeCount: number;
}

export const Navbar: React.FC<NavbarProps> = ({
  activeTab,
  setActiveTab,
  openLegalModal,
  openUpdateModal,
  systemInfo: _systemInfo,
  ipcStatus: _ipcStatus,
  activeCount,
}) => {
  const handleOpenDiscordSupport = async () => {
    const url = "https://discord.com/channels/1571178119367491625";
    try {
      await openUrl(url);
    } catch {
      window.open(url, "_blank");
    }
  };

  return (
    <header className="border-b border-white/[0.06] bg-[#080a0f]/85 backdrop-blur-xl sticky top-0 z-30 transition-all">
      <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 h-15 flex items-center justify-between">
        {/* Brand identity: Clean Minimal Logo in Code */}
        <button
          onClick={() => setActiveTab("catalog")}
          className="flex items-center space-x-3 group text-left focus:outline-none"
        >
          <div className="flex items-center justify-center w-8.5 h-8.5 rounded-xl bg-white/[0.03] border border-white/[0.08] group-hover:border-sky-400/30 group-hover:bg-white/[0.05] transition-all duration-300">
            <LunarLogo size={22} glow />
          </div>
          <div className="flex items-baseline space-x-2">
            <span className="text-sm font-semibold tracking-tight text-white font-sans">
              Lunar<span className="text-sky-400">Quest</span>
            </span>
            <span className="hidden sm:inline-block text-[10px] font-mono text-zinc-500 uppercase tracking-widest">
              Companion
            </span>
          </div>
        </button>

        {/* Minimal Center Navigation Tabs */}
        <nav className="flex items-center p-0.5 rounded-xl bg-white/[0.03] border border-white/[0.06] overflow-x-auto scrollbar-none">
          {[
            { id: "catalog", label: "Quests", icon: Laptop },
            { id: "video", label: "Video Quests", icon: Film },
            { id: "ipc", label: "Direct IPC", icon: Radio },
            { id: "runners", label: "Runners", icon: Terminal },
            { id: "diagnostics", label: "Diagnostics", icon: Activity },
          ].map((item) => {
            const Icon = item.icon;
            const isCurrent = activeTab === item.id;
            return (
              <button
                key={item.id}
                onClick={() => setActiveTab(item.id as any)}
                className={`px-2.5 sm:px-3 py-1.5 rounded-lg text-xs font-medium whitespace-nowrap shrink-0 transition-all duration-150 flex items-center space-x-1.5 ${
                  isCurrent
                    ? "bg-white/[0.08] text-white shadow-sm border border-white/[0.08]"
                    : "text-zinc-400 hover:text-zinc-200 hover:bg-white/[0.02]"
                }`}
              >
                <Icon className={`w-3.5 h-3.5 shrink-0 ${isCurrent ? "text-sky-400" : "text-zinc-400"}`} />
                <span className="whitespace-nowrap">{item.label}</span>
              </button>
            );
          })}
        </nav>

        {/* Minimal Right Controls */}
        <div className="flex items-center space-x-2.5">
          {activeCount > 0 ? (
            <div className="flex items-center space-x-1.5 px-2.5 py-1 rounded-lg bg-emerald-500/10 border border-emerald-500/20 text-emerald-400 text-xs font-mono">
              <span className="w-1.5 h-1.5 rounded-full bg-emerald-400 animate-pulse" />
              <span>{activeCount} Active</span>
            </div>
          ) : (
            <div className="hidden sm:flex items-center space-x-1.5 px-2.5 py-1 rounded-lg bg-white/[0.02] border border-white/[0.05] text-zinc-400 text-xs font-mono">
              <span className="w-1.5 h-1.5 rounded-full bg-zinc-600" />
              <span>Idle</span>
            </div>
          )}

          {/* Bug / Missing Game Report Pill -> Discord Server 1571178119367491625 */}
          <button
            onClick={handleOpenDiscordSupport}
            className="flex items-center space-x-1.5 px-2.5 py-1.5 rounded-lg text-xs font-medium bg-indigo-500/10 hover:bg-indigo-500/20 border border-indigo-400/20 text-indigo-300 hover:text-indigo-200 transition-all shrink-0"
            title="Report a bug or request a missing game on our Discord Server (ID: 1571178119367491625)"
          >
            <MessageSquarePlus className="w-3.5 h-3.5 text-indigo-400" />
            <span className="hidden sm:inline">Report / Request Game</span>
          </button>

          {/* Auto-Updater Pill */}
          <button
            onClick={openUpdateModal}
            className="flex items-center space-x-1.5 px-2.5 py-1.5 rounded-lg text-xs font-medium bg-sky-500/10 hover:bg-sky-500/20 border border-sky-400/20 text-sky-300 transition-all"
            title="Auto-Updater (Check latest GitHub releases)"
          >
            <Sparkles className="w-3.5 h-3.5 text-sky-400" />
            <span className="hidden sm:inline">Updates</span>
          </button>

          {/* Legal Center Pill */}
          <button
            onClick={openLegalModal}
            className="flex items-center space-x-1.5 px-2.5 py-1.5 rounded-lg text-xs font-medium bg-white/[0.03] hover:bg-white/[0.06] border border-white/[0.07] text-zinc-300 hover:text-white transition-all"
            title="Legal & Compliance Documentation"
          >
            <Shield className="w-3.5 h-3.5 text-zinc-400" />
            <span className="hidden sm:inline">Legal</span>
          </button>

          {/* Contact Pill */}
          <a
            href="mailto:contact.theraj01@gmail.com"
            className="hidden md:flex items-center space-x-1.5 px-2.5 py-1.5 rounded-lg text-xs font-medium bg-white/[0.03] hover:bg-white/[0.06] border border-white/[0.07] text-zinc-300 hover:text-white transition-all"
            title="contact.theraj01@gmail.com"
          >
            <Mail className="w-3.5 h-3.5 text-sky-400" />
            <span>Contact</span>
          </a>
        </div>
      </div>
    </header>
  );
};
