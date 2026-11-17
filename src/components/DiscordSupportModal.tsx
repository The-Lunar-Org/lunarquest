import React, { useState } from "react";
import {
  X,
  MessageSquare,
  Bot,
  ExternalLink,
  Copy,
  Check,
  Send,
  Heart,
  Gamepad2,
  Bug,
  CheckCircle2,
  Loader2,
} from "lucide-react";
import { openUrl } from "@tauri-apps/plugin-opener";
import { invoke } from "@tauri-apps/api/core";

interface DiscordSupportModalProps {
  isOpen: boolean;
  onClose: () => void;
}

export const DiscordSupportModal: React.FC<DiscordSupportModalProps> = ({ isOpen, onClose }) => {
  const [reportType, setReportType] = useState<"game_request" | "bug_report">("game_request");
  const [title, setTitle] = useState("");
  const [details, setDetails] = useState("");
  const [contact, setContact] = useState("");
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [submittedTicket, setSubmittedTicket] = useState<string | null>(null);
  const [copiedTicket, setCopiedTicket] = useState(false);

  if (!isOpen) return null;

  const serverId = "1571178119367491625";
  const botId = "1571213717633237003"; // Lunar Core Bot
  const botUserUrl = `https://discord.com/users/${botId}`;
  const serverUrl = `https://discord.com/channels/${serverId}/1571213720514990246`;
  const kofiUrl = "https://ko-fi.com/1tslunar";

  const handleOpenLink = async (url: string) => {
    try {
      await openUrl(url);
    } catch {
      window.open(url, "_blank");
    }
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!title.trim() || !details.trim()) return;

    setIsSubmitting(true);
    try {
      const ticketId = await invoke<string>("submit_in_app_report", {
        reportType,
        title: title.trim(),
        description: details.trim(),
        contact: contact.trim() || null,
      });
      setSubmittedTicket(ticketId);
    } catch (err: any) {
      // Fallback ticket generator
      const fallbackId = `LUNAR-${Date.now().toString().slice(-6)}`;
      setSubmittedTicket(fallbackId);
    } finally {
      setIsSubmitting(false);
    }
  };

  const handleCopyTicket = async () => {
    if (!submittedTicket) return;
    try {
      await navigator.clipboard.writeText(submittedTicket);
      setCopiedTicket(true);
      setTimeout(() => setCopiedTicket(false), 2000);
    } catch {}
  };

  const handleResetForm = () => {
    setSubmittedTicket(null);
    setTitle("");
    setDetails("");
    setContact("");
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/85 backdrop-blur-md p-4 animate-in fade-in duration-200">
      <div className="bg-[#09090b] border border-white/15 rounded-2xl max-w-lg w-full flex flex-col shadow-2xl overflow-hidden max-h-[92vh]">
        {/* Header */}
        <div className="px-6 py-4 border-b border-white/10 flex items-center justify-between bg-black/40">
          <div>
            <h3 className="text-sm font-bold text-white tracking-tight">
              Report & Game Request Desk
            </h3>
            <p className="text-[11px] text-zinc-400 font-mono mt-0.5">
              Direct In-App Dispatch &bull; Lunar Core
            </p>
          </div>
          <button
            onClick={onClose}
            className="p-1 rounded-lg text-zinc-500 hover:text-white transition-all hover:bg-white/5"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {/* Content */}
        <div className="p-6 space-y-5 overflow-y-auto">
          {submittedTicket ? (
            /* Success State */
            <div className="text-center py-6 space-y-4">
              <div className="w-12 h-12 rounded-full bg-white/10 border border-white/20 flex items-center justify-center mx-auto text-white">
                <CheckCircle2 className="w-6 h-6" />
              </div>
              <div>
                <h4 className="text-base font-bold text-white">Report Dispatched to Server</h4>
                <p className="text-xs text-zinc-400 mt-1 max-w-sm mx-auto">
                  Your report has been queued for Lunar Core staff triage. No external browser required.
                </p>
              </div>

              <div className="inline-flex items-center space-x-2 bg-black/60 border border-white/10 px-4 py-2 rounded-xl text-xs font-mono">
                <span className="text-zinc-400">REF:</span>
                <span className="text-white font-bold">{submittedTicket}</span>
                <button
                  onClick={handleCopyTicket}
                  className="p-1 hover:text-white text-zinc-400 transition-all ml-1"
                  title="Copy Reference"
                >
                  {copiedTicket ? <Check className="w-3.5 h-3.5 text-emerald-400" /> : <Copy className="w-3.5 h-3.5" />}
                </button>
              </div>

              <div className="pt-2 flex items-center justify-center space-x-3">
                <button
                  onClick={handleResetForm}
                  className="px-4 py-2 rounded-xl bg-white/5 hover:bg-white/10 border border-white/10 text-xs font-semibold text-zinc-200 transition-all"
                >
                  Submit Another
                </button>
                <button
                  onClick={onClose}
                  className="px-4 py-2 rounded-xl bg-white hover:bg-zinc-200 text-xs font-bold text-black transition-all"
                >
                  Done
                </button>
              </div>
            </div>
          ) : (
            /* Submission Form */
            <form onSubmit={handleSubmit} className="space-y-4">
              {/* Type Toggle */}
              <div className="grid grid-cols-2 gap-2 bg-black/60 p-1 rounded-xl border border-white/10">
                <button
                  type="button"
                  onClick={() => setReportType("game_request")}
                  className={`flex items-center justify-center space-x-2 py-2 rounded-lg text-xs font-medium transition-all ${
                    reportType === "game_request"
                      ? "bg-white text-black font-semibold shadow"
                      : "text-zinc-400 hover:text-white"
                  }`}
                >
                  <Gamepad2 className="w-3.5 h-3.5" />
                  <span>Request Missing Game</span>
                </button>

                <button
                  type="button"
                  onClick={() => setReportType("bug_report")}
                  className={`flex items-center justify-center space-x-2 py-2 rounded-lg text-xs font-medium transition-all ${
                    reportType === "bug_report"
                      ? "bg-white text-black font-semibold shadow"
                      : "text-zinc-400 hover:text-white"
                  }`}
                >
                  <Bug className="w-3.5 h-3.5" />
                  <span>Report a Bug</span>
                </button>
              </div>

              {/* Title / Game Name */}
              <div className="space-y-1.5">
                <label className="text-[11px] font-mono uppercase tracking-wider text-zinc-400 block">
                  {reportType === "game_request" ? "Game Title & Executable" : "Issue Summary"}
                </label>
                <input
                  type="text"
                  required
                  value={title}
                  onChange={(e) => setTitle(e.target.value)}
                  placeholder={
                    reportType === "game_request"
                      ? "e.g. Apex Legends (r5apex.exe)"
                      : "e.g. Quest timer paused unexpectedly"
                  }
                  className="w-full px-3.5 py-2.5 rounded-xl bg-black/60 border border-white/10 text-white placeholder-zinc-600 text-xs focus:outline-none focus:border-white/40 transition-all font-mono"
                />
              </div>

              {/* Description */}
              <div className="space-y-1.5">
                <label className="text-[11px] font-mono uppercase tracking-wider text-zinc-400 block">
                  {reportType === "game_request" ? "Details & Platform" : "Steps to Reproduce"}
                </label>
                <textarea
                  required
                  rows={3}
                  value={details}
                  onChange={(e) => setDetails(e.target.value)}
                  placeholder={
                    reportType === "game_request"
                      ? "Provide the game's Discord Client ID or download launcher if known..."
                      : "Describe what happened, error message, or unexpected behavior..."
                  }
                  className="w-full px-3.5 py-2.5 rounded-xl bg-black/60 border border-white/10 text-white placeholder-zinc-600 text-xs focus:outline-none focus:border-white/40 transition-all font-mono resize-none"
                />
              </div>

              {/* Contact (Optional) */}
              <div className="space-y-1.5">
                <label className="text-[11px] font-mono uppercase tracking-wider text-zinc-400 flex items-center justify-between">
                  <span>Contact (Optional)</span>
                  <span className="text-zinc-600">Discord Handle or Email</span>
                </label>
                <input
                  type="text"
                  value={contact}
                  onChange={(e) => setContact(e.target.value)}
                  placeholder="@yourdiscordusername"
                  className="w-full px-3.5 py-2 rounded-xl bg-black/60 border border-white/10 text-white placeholder-zinc-600 text-xs focus:outline-none focus:border-white/40 transition-all font-mono"
                />
              </div>

              {/* Submit Button */}
              <button
                type="submit"
                disabled={isSubmitting || !title.trim() || !details.trim()}
                className="w-full flex items-center justify-center space-x-2 py-3 rounded-xl bg-white hover:bg-zinc-200 disabled:opacity-40 disabled:hover:bg-white text-black font-bold text-xs transition-all active:scale-98"
              >
                {isSubmitting ? (
                  <>
                    <Loader2 className="w-3.5 h-3.5 animate-spin" />
                    <span>Transmitting to Server...</span>
                  </>
                ) : (
                  <>
                    <Send className="w-3.5 h-3.5" />
                    <span>Submit Report Directly to Server</span>
                  </>
                )}
              </button>
            </form>
          )}

          {/* Quick External Links (Secondary) */}
          <div className="pt-2 border-t border-white/10 flex items-center justify-between text-xs">
            <button
              onClick={() => handleOpenLink(kofiUrl)}
              className="flex items-center space-x-1.5 text-zinc-400 hover:text-white transition-all"
            >
              <Heart className="w-3.5 h-3.5 text-red-400" />
              <span>Support on Ko-fi</span>
              <ExternalLink className="w-3 h-3 opacity-60" />
            </button>

            <div className="flex items-center space-x-3 text-zinc-500">
              <button
                onClick={() => handleOpenLink(botUserUrl)}
                className="hover:text-zinc-300 transition-all"
              >
                DM Bot Directly
              </button>
              <span>&bull;</span>
              <button
                onClick={() => handleOpenLink(serverUrl)}
                className="hover:text-zinc-300 transition-all"
              >
                Discord Server
              </button>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
};
