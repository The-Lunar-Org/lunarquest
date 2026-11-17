import React, { useState } from "react";
import {
  X,
  MessageSquare,
  Bot,
  ExternalLink,
  Copy,
  Check,
  Sparkles,
  Ticket,
  Lightbulb,
  HelpCircle,
  ShieldCheck,
} from "lucide-react";
import { openUrl } from "@tauri-apps/plugin-opener";

interface DiscordSupportModalProps {
  isOpen: boolean;
  onClose: () => void;
}

export const DiscordSupportModal: React.FC<DiscordSupportModalProps> = ({ isOpen, onClose }) => {
  const [copiedField, setCopiedField] = useState<string | null>(null);

  if (!isOpen) return null;

  // Real Discord Server & Channel IDs inspected from The Lunar Org
  const serverId = "1571178119367491625";
  const botId = "1571213717633237003"; // Lunar Core Bot
  const botUserUrl = `https://discord.com/users/${botId}`;
  const supportTicketsUrl = `https://discord.com/channels/${serverId}/1571213720514990246`;
  const feedbackChannelUrl = `https://discord.com/channels/${serverId}/1571213720514990249`;
  const helpChannelUrl = `https://discord.com/channels/${serverId}/1571213720758255740`;

  const requestTemplate = `[GAME REQUEST]
Game Name: <Game Title>
App ID / Client ID: <Discord Client ID if known>
Executable Name: <e.g. game.exe>
Platform: macOS / Windows / Linux`;

  const bugTemplate = `[BUG REPORT]
Issue: <Describe what happened>
App Version: v1.1.0
OS: macOS (Apple Silicon)`;

  const handleOpenLink = async (url: string) => {
    try {
      await openUrl(url);
    } catch {
      window.open(url, "_blank");
    }
  };

  const copyToClipboard = async (text: string, field: string) => {
    try {
      await navigator.clipboard.writeText(text);
      setCopiedField(field);
      setTimeout(() => setCopiedField(null), 2000);
    } catch (e) {
      console.error("Clipboard copy failed:", e);
    }
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/80 backdrop-blur-md p-4 animate-in fade-in duration-200">
      <div className="bg-[#0a0d16] border border-white/[0.08] rounded-2xl max-w-lg w-full flex flex-col shadow-2xl overflow-hidden max-h-[92vh]">
        {/* Header */}
        <div className="px-5 py-4 border-b border-white/[0.06] flex items-center justify-between bg-black/40">
          <div className="flex items-center space-x-2.5">
            <div className="p-2 rounded-xl bg-indigo-500/10 border border-indigo-400/20 text-indigo-400">
              <Bot className="w-5 h-5" />
            </div>
            <div>
              <div className="flex items-center space-x-2">
                <h3 className="text-sm font-semibold text-white tracking-tight">
                  The Lunar Org &bull; Support & Bot Hub
                </h3>
                <span className="px-1.5 py-0.5 rounded text-[10px] font-mono bg-indigo-500/20 text-indigo-300 border border-indigo-400/30">
                  Lunar Core Bot
                </span>
              </div>
              <p className="text-[11px] text-zinc-400 font-mono mt-0.5">
                Bot ID: {botId} &bull; Server: {serverId}
              </p>
            </div>
          </div>
          <button
            onClick={onClose}
            className="p-1.5 rounded-lg bg-white/[0.04] hover:bg-white/[0.08] text-zinc-400 hover:text-white transition-all border border-white/[0.06]"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {/* Content */}
        <div className="p-5 space-y-4 overflow-y-auto">
          {/* How It Works Notice */}
          <div className="bg-gradient-to-r from-indigo-950/40 to-purple-950/20 border border-indigo-500/20 rounded-xl p-3 flex items-start space-x-3">
            <ShieldCheck className="w-4 h-4 text-indigo-400 shrink-0 mt-0.5" />
            <div className="text-xs text-zinc-300 leading-relaxed">
              <span className="font-semibold text-indigo-300">Modmail & Ticket Automation:</span> Sending a DM to{" "}
              <strong className="text-white">@Lunar Core Bot</strong> instantly generates a private support ticket for The Lunar Org staff team in <code className="text-indigo-200 bg-white/5 px-1 py-0.5 rounded">#support-tickets</code>.
            </div>
          </div>

          {/* Primary Action Buttons */}
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
            <button
              onClick={() => handleOpenLink(botUserUrl)}
              className="flex items-center justify-center space-x-2 py-3 px-4 rounded-xl bg-indigo-600 hover:bg-indigo-500 text-white font-semibold text-xs transition-all shadow-lg shadow-indigo-600/25 active:scale-98"
            >
              <Bot className="w-4 h-4" />
              <span>DM Lunar Core Bot</span>
              <ExternalLink className="w-3 h-3 opacity-70" />
            </button>

            <button
              onClick={() => handleOpenLink(supportTicketsUrl)}
              className="flex items-center justify-center space-x-2 py-3 px-4 rounded-xl bg-white/[0.06] hover:bg-white/[0.12] text-zinc-200 font-semibold text-xs border border-white/10 transition-all active:scale-98"
            >
              <Ticket className="w-4 h-4 text-indigo-400" />
              <span>#support-tickets</span>
              <ExternalLink className="w-3 h-3 opacity-70" />
            </button>
          </div>

          {/* Additional Channels */}
          <div className="grid grid-cols-2 gap-2">
            <button
              onClick={() => handleOpenLink(feedbackChannelUrl)}
              className="flex items-center justify-between p-2.5 rounded-xl bg-white/[0.03] hover:bg-white/[0.07] border border-white/[0.05] text-xs text-zinc-300 transition-all text-left"
            >
              <div className="flex items-center space-x-2 truncate">
                <Lightbulb className="w-3.5 h-3.5 text-amber-400 shrink-0" />
                <span className="truncate">#feedback-and-ideas</span>
              </div>
              <ExternalLink className="w-3 h-3 text-zinc-500 shrink-0 ml-1" />
            </button>

            <button
              onClick={() => handleOpenLink(helpChannelUrl)}
              className="flex items-center justify-between p-2.5 rounded-xl bg-white/[0.03] hover:bg-white/[0.07] border border-white/[0.05] text-xs text-zinc-300 transition-all text-left"
            >
              <div className="flex items-center space-x-2 truncate">
                <HelpCircle className="w-3.5 h-3.5 text-sky-400 shrink-0" />
                <span className="truncate">#questions-and-help</span>
              </div>
              <ExternalLink className="w-3 h-3 text-zinc-500 shrink-0 ml-1" />
            </button>
          </div>

          {/* Quick Copy Templates */}
          <div className="space-y-2 pt-1">
            <div className="text-[11px] font-semibold text-zinc-400 uppercase tracking-wider flex items-center gap-1.5">
              <Sparkles className="w-3 h-3 text-indigo-400" />
              Copy Message Template for Lunar Bot DM
            </div>

            {/* Request Game */}
            <div className="bg-black/40 border border-white/[0.05] rounded-xl p-3 flex items-start justify-between text-xs group hover:border-white/10 transition-all">
              <div className="space-y-1 pr-2">
                <div className="text-[11px] font-medium text-zinc-300">Request Missing Game</div>
                <pre className="text-[10px] font-mono text-zinc-400 whitespace-pre-wrap leading-relaxed">
                  {requestTemplate}
                </pre>
              </div>
              <button
                onClick={() => copyToClipboard(requestTemplate, "req")}
                className="shrink-0 p-2 rounded-lg bg-white/[0.05] hover:bg-white/[0.1] text-zinc-300 border border-white/[0.06] transition-all"
                title="Copy template"
              >
                {copiedField === "req" ? (
                  <Check className="w-3.5 h-3.5 text-emerald-400" />
                ) : (
                  <Copy className="w-3.5 h-3.5" />
                )}
              </button>
            </div>

            {/* Bug Report */}
            <div className="bg-black/40 border border-white/[0.05] rounded-xl p-3 flex items-start justify-between text-xs group hover:border-white/10 transition-all">
              <div className="space-y-1 pr-2">
                <div className="text-[11px] font-medium text-zinc-300">Report a Bug</div>
                <pre className="text-[10px] font-mono text-zinc-400 whitespace-pre-wrap leading-relaxed">
                  {bugTemplate}
                </pre>
              </div>
              <button
                onClick={() => copyToClipboard(bugTemplate, "bug")}
                className="shrink-0 p-2 rounded-lg bg-white/[0.05] hover:bg-white/[0.1] text-zinc-300 border border-white/[0.06] transition-all"
                title="Copy template"
              >
                {copiedField === "bug" ? (
                  <Check className="w-3.5 h-3.5 text-emerald-400" />
                ) : (
                  <Copy className="w-3.5 h-3.5" />
                )}
              </button>
            </div>
          </div>
        </div>

        {/* Footer */}
        <div className="px-5 py-3 border-t border-white/[0.06] bg-black/40 flex items-center justify-between text-[11px] text-zinc-500">
          <span>Lunar Core Bot &bull; ID: 1571213717633237003</span>
          <button
            onClick={onClose}
            className="px-3 py-1.5 rounded-lg bg-white/[0.05] hover:bg-white/[0.1] text-zinc-300 font-medium transition-all"
          >
            Close
          </button>
        </div>
      </div>
    </div>
  );
};
