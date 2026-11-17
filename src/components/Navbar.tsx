import React, { useState } from "react";
import {
  Radio,
  Terminal,
  Laptop,
  Activity,
  Film,
  Trophy,
  MessageSquarePlus,
  Heart,
  Volume2,
  VolumeX,
  HelpCircle,
  RefreshCw,
  History,
} from "lucide-react";
import { openUrl } from "@tauri-apps/plugin-opener";
import { SystemDiagnosticInfo, DiscordIpcStatus } from "../types";
import { LunarLogo } from "./LunarLogo";
import { questAudio } from "../utils/audioChime";
import { CURRENT_VERSION } from "../data/changelog";

interface NavbarProps {
  activeTab: "catalog" | "video" | "leaderboard" | "ipc" | "runners" | "diagnostics";
  setActiveTab: (tab: "catalog" | "video" | "leaderboard" | "ipc" | "runners" | "diagnostics") => void;
  openLegalModal: () => void;
  openUpdateModal: () => void;
  openDiscordModal: () => void;
  openOnboardingModal: () => void;
  openChangelogModal: () => void;
  systemInfo: SystemDiagnosticInfo | null;
  ipcStatus: DiscordIpcStatus | null;
  activeCount: number;
}

export const Navbar: React.FC<NavbarProps> = ({
  activeTab,
  setActiveTab,
  openUpdateModal,
  openDiscordModal,
  openOnboardingModal,
  openChangelogModal,
  systemInfo: _systemInfo,
  ipcStatus: _ipcStatus,
  activeCount,
}) => {
  const [isAudioEnabled, setIsAudioEnabled] = useState(questAudio.isEnabled());

  const handleToggleAudio = () => {
    const nextState = questAudio.toggle();
    setIsAudioEnabled(nextState);
  };

  const handleOpenKofi = () => {
    const url = "https://ko-fi.com/1tslunar";
    openUrl(url).catch(() => window.open(url, "_blank"));
  };

  return (
    <header className="border-b border-white/10 bg-black/90 backdrop-blur-xl sticky top-0 z-30 transition-all select-none">
      <div className="max-w-7xl mx-auto px-3 sm:px-5 lg:px-8 h-14 flex items-center justify-between gap-2">
        {/* Brand identity: Clean Minimal Logo in Code */}
        <div className="flex items-center space-x-2 shrink-0">
          <button
            onClick={() => setActiveTab("catalog")}
            className="flex items-center space-x-2 group text-left focus:outline-none"
          >
            <div className="flex items-center justify-center w-7 h-7 rounded-lg bg-white/5 border border-white/10 group-hover:border-white/30 transition-all duration-200">
              <LunarLogo size={18} glow={false} />
            </div>
            <span className="text-sm font-bold tracking-tight text-white font-sans hidden sm:inline">
              LunarQuest
            </span>
          </button>

          {/* Clickable Version Pill -> Opens Changelog */}
          <button
            onClick={openChangelogModal}
            className="text-[9px] font-mono text-zinc-400 hover:text-white bg-white/[0.03] hover:bg-white/10 border border-white/10 hover:border-white/25 px-1.5 py-0.5 rounded transition-all flex items-center space-x-1"
            title="View full Changelog & Version History (v1.0.0 → v1.2.1)"
          >
            <span>v{CURRENT_VERSION}</span>
          </button>
        </div>

        {/* Minimal Center Navigation Tabs - Fully Responsive */}
        <nav className="flex items-center p-0.5 rounded-xl bg-white/[0.04] border border-white/10 shrink-0">
          {[
            { id: "catalog", label: "Quests", shortLabel: "Quests", icon: Laptop },
            { id: "video", label: "Video Quests", shortLabel: "Videos", icon: Film },
            { id: "leaderboard", label: "Leaderboard", shortLabel: "Board", icon: Trophy },
            { id: "ipc", label: "Direct IPC", shortLabel: "IPC", icon: Radio },
            { id: "runners", label: "Runners", shortLabel: "Runners", icon: Terminal },
            { id: "diagnostics", label: "Diagnostics", shortLabel: "Stats", icon: Activity },
          ].map((item) => {
            const Icon = item.icon;
            const isCurrent = activeTab === item.id;
            return (
              <button
                key={item.id}
                onClick={() => setActiveTab(item.id as any)}
                className={`px-2 sm:px-2.5 md:px-3 py-1.5 rounded-lg text-xs font-medium whitespace-nowrap transition-all duration-150 flex items-center space-x-1.5 ${
                  isCurrent
                    ? "bg-white text-black font-semibold shadow-sm"
                    : "text-zinc-400 hover:text-white hover:bg-white/[0.05]"
                }`}
                title={item.label}
              >
                <Icon className={`w-3.5 h-3.5 shrink-0 ${isCurrent ? "text-black" : "text-zinc-400"}`} />
                <span className="hidden md:inline">{item.label}</span>
                <span className="inline md:hidden">{item.shortLabel}</span>
              </button>
            );
          })}
        </nav>

        {/* Minimal Right Controls - Zero Overflow Grid */}
        <div className="flex items-center space-x-1.5 shrink-0">
          {/* Active Session Indicator */}
          {activeCount > 0 && (
            <div className="flex items-center space-x-1.5 px-2 py-1 rounded-lg bg-white/10 border border-white/20 text-white text-[11px] font-mono shrink-0">
              <span className="w-1.5 h-1.5 rounded-full bg-emerald-400 animate-pulse" />
              <span>{activeCount} Active</span>
            </div>
          )}

          {/* Sound Alert Toggle */}
          <button
            onClick={handleToggleAudio}
            className={`p-1.5 rounded-lg border text-xs transition-all shrink-0 ${
              isAudioEnabled
                ? "bg-white/10 border-white/20 text-white"
                : "bg-white/[0.02] border-white/5 text-zinc-500 hover:text-zinc-300"
            }`}
            title={isAudioEnabled ? "Claim chime enabled (Click to mute)" : "Claim chime muted (Click to enable)"}
          >
            {isAudioEnabled ? <Volume2 className="w-3.5 h-3.5" /> : <VolumeX className="w-3.5 h-3.5" />}
          </button>

          {/* Support Lunar on Ko-fi */}
          <button
            onClick={handleOpenKofi}
            className="flex items-center space-x-1 px-2 py-1.5 rounded-lg text-xs font-medium bg-white/[0.04] hover:bg-white/10 border border-white/10 text-zinc-300 hover:text-white transition-all shrink-0"
            title="Support Project Lunar on Ko-fi (ko-fi.com/1tslunar)"
          >
            <Heart className="w-3.5 h-3.5 text-red-400 fill-red-400/20" />
            <span className="hidden xl:inline">Support</span>
          </button>

          {/* In-App Report / Request Button */}
          <button
            onClick={openDiscordModal}
            className="flex items-center space-x-1.5 px-2.5 py-1.5 rounded-lg text-xs font-medium bg-white/10 hover:bg-white/20 border border-white/15 text-white transition-all shrink-0"
            title="Submit Bug Report or Game Request directly to server"
          >
            <MessageSquarePlus className="w-3.5 h-3.5 text-white" />
            <span className="hidden lg:inline">Report / Request</span>
          </button>

          {/* Changelog & Version History */}
          <button
            onClick={openChangelogModal}
            className="p-1.5 lg:px-2.5 lg:py-1.5 rounded-lg text-xs font-medium bg-white/[0.03] hover:bg-white/[0.08] border border-white/10 text-zinc-400 hover:text-white transition-all shrink-0 flex items-center space-x-1"
            title="View Changelog & Version History"
          >
            <History className="w-3.5 h-3.5" />
            <span className="hidden xl:inline">Changelog</span>
          </button>

          {/* Setup / Onboarding Guide */}
          <button
            onClick={openOnboardingModal}
            className="p-1.5 rounded-lg bg-white/[0.03] hover:bg-white/[0.08] border border-white/10 text-zinc-400 hover:text-white transition-all shrink-0"
            title="Open Setup Guide & OS Instructions"
          >
            <HelpCircle className="w-3.5 h-3.5" />
          </button>

          {/* Auto-Updater */}
          <button
            onClick={openUpdateModal}
            className="p-1.5 lg:px-2.5 lg:py-1.5 rounded-lg text-xs font-medium bg-white/[0.03] hover:bg-white/[0.08] border border-white/10 text-zinc-400 hover:text-white transition-all shrink-0"
            title="Check latest releases"
          >
            <RefreshCw className="w-3.5 h-3.5" />
            <span className="hidden xl:inline ml-1">Update</span>
          </button>
        </div>
      </div>
    </header>
  );
};
