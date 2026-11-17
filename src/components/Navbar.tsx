import React, { useState, useEffect } from "react";
import {
  Shield,
  Radio,
  Terminal,
  Laptop,
  Activity,
  Film,
  MessageSquarePlus,
  ArrowUpRight,
  Heart,
  Volume2,
  VolumeX,
  HelpCircle,
  RefreshCw,
} from "lucide-react";
import { openUrl } from "@tauri-apps/plugin-opener";
import { SystemDiagnosticInfo, DiscordIpcStatus } from "../types";
import { LunarLogo } from "./LunarLogo";
import { questAudio } from "../utils/audioChime";

interface NavbarProps {
  activeTab: "catalog" | "video" | "ipc" | "runners" | "diagnostics";
  setActiveTab: (tab: "catalog" | "video" | "ipc" | "runners" | "diagnostics") => void;
  openLegalModal: () => void;
  openUpdateModal: () => void;
  openDiscordModal: () => void;
  openOnboardingModal: () => void;
  systemInfo: SystemDiagnosticInfo | null;
  ipcStatus: DiscordIpcStatus | null;
  activeCount: number;
}

export const Navbar: React.FC<NavbarProps> = ({
  activeTab,
  setActiveTab,
  openLegalModal,
  openUpdateModal,
  openDiscordModal,
  openOnboardingModal,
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
    <header className="border-b border-white/10 bg-black/90 backdrop-blur-xl sticky top-0 z-30 transition-all">
      <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 h-14 flex items-center justify-between">
        {/* Brand identity: Clean Minimal Logo in Code */}
        <button
          onClick={() => setActiveTab("catalog")}
          className="flex items-center space-x-2.5 group text-left focus:outline-none"
        >
          <div className="flex items-center justify-center w-7.5 h-7.5 rounded-lg bg-white/5 border border-white/10 group-hover:border-white/30 transition-all duration-200">
            <LunarLogo size={20} glow={false} />
          </div>
          <div className="flex items-baseline space-x-1.5">
            <span className="text-sm font-bold tracking-tight text-white font-sans">
              LunarQuest
            </span>
            <span className="hidden sm:inline-block text-[9px] font-mono text-zinc-400 uppercase tracking-widest border border-white/10 px-1 py-0.5 rounded">
              v1.1.0
            </span>
          </div>
        </button>

        {/* Minimal Center Navigation Tabs */}
        <nav className="flex items-center p-0.5 rounded-xl bg-white/[0.04] border border-white/10 overflow-x-auto scrollbar-none">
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
                className={`px-3 py-1.5 rounded-lg text-xs font-medium whitespace-nowrap shrink-0 transition-all duration-150 flex items-center space-x-1.5 ${
                  isCurrent
                    ? "bg-white text-black font-semibold shadow-sm"
                    : "text-zinc-400 hover:text-white hover:bg-white/[0.05]"
                }`}
              >
                <Icon className={`w-3.5 h-3.5 shrink-0 ${isCurrent ? "text-black" : "text-zinc-400"}`} />
                <span className="whitespace-nowrap">{item.label}</span>
              </button>
            );
          })}
        </nav>

        {/* Minimal Right Controls */}
        <div className="flex items-center space-x-2">
          {activeCount > 0 ? (
            <div className="flex items-center space-x-1.5 px-2.5 py-1 rounded-lg bg-white/10 border border-white/20 text-white text-xs font-mono">
              <span className="w-1.5 h-1.5 rounded-full bg-emerald-400 animate-pulse" />
              <span>{activeCount} Active</span>
            </div>
          ) : (
            <div className="hidden sm:flex items-center space-x-1.5 px-2.5 py-1 rounded-lg bg-white/[0.02] border border-white/5 text-zinc-500 text-xs font-mono">
              <span className="w-1.5 h-1.5 rounded-full bg-zinc-600" />
              <span>Idle</span>
            </div>
          )}

          {/* Sound Alert Toggle */}
          <button
            onClick={handleToggleAudio}
            className={`p-1.5 rounded-lg border text-xs transition-all ${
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
            className="flex items-center space-x-1 px-2.5 py-1.5 rounded-lg text-xs font-medium bg-white/[0.04] hover:bg-white/10 border border-white/10 text-zinc-300 hover:text-white transition-all shrink-0"
            title="Support Project Lunar on Ko-fi (ko-fi.com/1tslunar)"
          >
            <Heart className="w-3.5 h-3.5 text-red-400 fill-red-400/20" />
            <span className="hidden md:inline">Support</span>
          </button>

          {/* In-App Report / Request Button */}
          <button
            onClick={openDiscordModal}
            className="flex items-center space-x-1.5 px-2.5 py-1.5 rounded-lg text-xs font-medium bg-white/10 hover:bg-white/20 border border-white/15 text-white transition-all shrink-0"
            title="Submit Bug Report or Game Request directly to server"
          >
            <MessageSquarePlus className="w-3.5 h-3.5 text-white" />
            <span className="hidden sm:inline">Report / Request</span>
          </button>

          {/* Setup / Onboarding Guide */}
          <button
            onClick={openOnboardingModal}
            className="p-1.5 rounded-lg bg-white/[0.03] hover:bg-white/[0.08] border border-white/10 text-zinc-400 hover:text-white transition-all"
            title="Open Setup Guide & OS Instructions"
          >
            <HelpCircle className="w-3.5 h-3.5" />
          </button>

          {/* Auto-Updater */}
          <button
            onClick={openUpdateModal}
            className="hidden lg:flex items-center space-x-1 px-2.5 py-1.5 rounded-lg text-xs font-medium bg-white/[0.03] hover:bg-white/[0.08] border border-white/10 text-zinc-400 hover:text-white transition-all"
            title="Check latest releases"
          >
            <RefreshCw className="w-3 h-3" />
            <span>Update</span>
          </button>
        </div>
      </div>
    </header>
  );
};
