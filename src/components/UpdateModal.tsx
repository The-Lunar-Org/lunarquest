import React, { useState, useEffect } from "react";
import { invoke } from "@tauri-apps/api/core";
import { X, RefreshCw, Download, CheckCircle2, AlertCircle, Sparkles, ExternalLink, History } from "lucide-react";

interface ReleaseInfo {
  tag_name: string;
  name: string;
  body: string;
  html_url: string;
  published_at: string;
  assets: Array<{
    name: string;
    browser_download_url: string;
    size: number;
  }>;
}

interface UpdateModalProps {
  isOpen: boolean;
  onClose: () => void;
  currentVersion: string;
  openChangelog?: () => void;
}

export const UpdateModal: React.FC<UpdateModalProps> = ({
  isOpen,
  onClose,
  currentVersion,
  openChangelog,
}) => {
  const [loading, setLoading] = useState(false);
  const [release, setRelease] = useState<ReleaseInfo | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [hasUpdate, setHasUpdate] = useState(false);

  const checkForUpdates = async () => {
    setLoading(true);
    setError(null);
    try {
      let rawJson = "";
      try {
        rawJson = await invoke<string>("fetch_latest_github_release");
      } catch (backendErr) {
        // Fallback to direct fetch if running in browser dev
        const response = await fetch(
          "https://api.github.com/repos/The-Lunar-Org/lunarquest/releases/latest",
          {
            headers: {
              Accept: "application/vnd.github.v3+json",
            },
          }
        );
        if (!response.ok) {
          throw new Error(`GitHub API responded with status ${response.status}`);
        }
        rawJson = await response.text();
      }

      const data: ReleaseInfo = JSON.parse(rawJson);
      setRelease(data);

      const latestVer = data.tag_name.replace(/^v/, "").trim();
      const currentVer = currentVersion.replace(/^v/, "").trim();
      setHasUpdate(latestVer !== currentVer);
    } catch (err: any) {
      console.error("Update check failed:", err);
      setError(err?.message || "Failed to check for updates");
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    if (isOpen) {
      checkForUpdates();
    }
  }, [isOpen]);

  if (!isOpen) return null;

  const dmgAsset = release?.assets.find((a) => a.name.endsWith(".dmg"));
  const exeAsset = release?.assets.find((a) => a.name.endsWith(".exe"));
  const linuxAsset = release?.assets.find((a) => a.name.includes("linux"));

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/80 backdrop-blur-md p-4 animate-in fade-in duration-200">
      <div className="bg-[#0a0d16] border border-white/[0.08] rounded-2xl max-w-lg w-full flex flex-col shadow-2xl overflow-hidden">
        {/* Header */}
        <div className="px-5 py-4 border-b border-white/[0.06] flex items-center justify-between bg-black/40">
          <div className="flex items-center space-x-2.5">
            <div className="p-2 rounded-xl bg-sky-500/10 border border-sky-400/20 text-sky-400">
              <Sparkles className="w-4 h-4" />
            </div>
            <div>
              <h3 className="text-sm font-semibold text-white tracking-tight">
                LunarQuest Auto-Updater
              </h3>
              <p className="text-[11px] text-zinc-400 font-mono">
                Current installed build: v{currentVersion.replace(/^v/, "")}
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
        <div className="p-6 space-y-4">
          {loading && (
            <div className="py-8 flex flex-col items-center justify-center space-y-3">
              <RefreshCw className="w-6 h-6 text-sky-400 animate-spin" />
              <p className="text-xs text-zinc-400 font-mono">Querying GitHub release channel...</p>
            </div>
          )}

          {error && (
            <div className="p-3.5 rounded-xl bg-rose-500/10 border border-rose-500/20 text-rose-300 text-xs flex items-start space-x-2.5">
              <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" />
              <div>
                <p className="font-semibold">Unable to fetch latest release</p>
                <p className="text-[11px] text-rose-400 mt-0.5">{error}</p>
              </div>
            </div>
          )}

          {!loading && release && !hasUpdate && (
            <div className="py-6 flex flex-col items-center justify-center text-center space-y-3">
              <div className="w-12 h-12 rounded-2xl bg-emerald-500/10 border border-emerald-500/20 flex items-center justify-center text-emerald-400 shadow-inner">
                <CheckCircle2 className="w-6 h-6" />
              </div>
              <div>
                <h4 className="text-sm font-semibold text-white">You're on the latest version!</h4>
                <p className="text-xs text-zinc-400 mt-1">
                  LunarQuest {release.tag_name} is the most recent release. No updates required.
                </p>
              </div>
            </div>
          )}

          {!loading && release && hasUpdate && (
            <div className="space-y-4">
              <div className="p-3.5 rounded-xl bg-sky-500/10 border border-sky-400/20 flex items-center justify-between">
                <div>
                  <span className="text-[10px] font-mono uppercase text-sky-400 font-bold tracking-wider">
                    New Version Available
                  </span>
                  <h4 className="text-sm font-bold text-white mt-0.5">
                    LunarQuest {release.tag_name}
                  </h4>
                </div>
                <a
                  href={release.html_url}
                  target="_blank"
                  rel="noreferrer"
                  className="px-3 py-1.5 rounded-lg bg-sky-500 hover:bg-sky-400 text-black text-xs font-semibold flex items-center space-x-1.5 shadow-md shadow-sky-500/20"
                >
                  <span>View Release</span>
                  <ExternalLink className="w-3 h-3" />
                </a>
              </div>

              {/* Release Notes */}
              <div className="rounded-xl bg-white/[0.02] border border-white/[0.06] p-3.5 max-h-48 overflow-y-auto">
                <span className="text-[11px] font-semibold text-zinc-300 block mb-1">
                  Release Highlights:
                </span>
                <p className="text-xs text-zinc-400 whitespace-pre-wrap font-sans leading-relaxed">
                  {release.body || "Performance enhancements, game profiles update, and bug fixes."}
                </p>
              </div>

              {/* Download Assets */}
              <div className="space-y-2">
                <span className="text-[11px] font-semibold text-zinc-300 block">
                  Quick Install Downloads:
                </span>
                <div className="grid grid-cols-2 gap-2 text-xs">
                  {dmgAsset && (
                    <a
                      href={dmgAsset.browser_download_url}
                      className="flex items-center justify-between p-2.5 rounded-lg bg-white/[0.03] hover:bg-white/[0.06] border border-white/[0.06] text-zinc-200"
                    >
                      <span className="truncate">macOS (.dmg)</span>
                      <Download className="w-3.5 h-3.5 text-sky-400 shrink-0 ml-1.5" />
                    </a>
                  )}
                  {exeAsset && (
                    <a
                      href={exeAsset.browser_download_url}
                      className="flex items-center justify-between p-2.5 rounded-lg bg-white/[0.03] hover:bg-white/[0.06] border border-white/[0.06] text-zinc-200"
                    >
                      <span className="truncate">Windows (.exe)</span>
                      <Download className="w-3.5 h-3.5 text-sky-400 shrink-0 ml-1.5" />
                    </a>
                  )}
                  {linuxAsset && (
                    <a
                      href={linuxAsset.browser_download_url}
                      className="flex items-center justify-between p-2.5 rounded-lg bg-white/[0.03] hover:bg-white/[0.06] border border-white/[0.06] text-zinc-200 col-span-2"
                    >
                      <span className="truncate">Linux (x86_64 ELF)</span>
                      <Download className="w-3.5 h-3.5 text-sky-400 shrink-0 ml-1.5" />
                    </a>
                  )}
                </div>
              </div>
            </div>
          )}
        </div>

        {/* Footer */}
        <div className="px-5 py-3 border-t border-white/[0.06] bg-black/40 flex items-center justify-between text-xs">
          <div className="flex items-center space-x-3">
            <button
              onClick={checkForUpdates}
              disabled={loading}
              className="flex items-center space-x-1.5 text-zinc-400 hover:text-white transition-all disabled:opacity-50"
            >
              <RefreshCw className={`w-3.5 h-3.5 ${loading ? "animate-spin text-sky-400" : ""}`} />
              <span>Check Again</span>
            </button>

            {openChangelog && (
              <button
                onClick={() => {
                  onClose();
                  openChangelog();
                }}
                className="flex items-center space-x-1 text-zinc-400 hover:text-white transition-all"
              >
                <History className="w-3.5 h-3.5 text-zinc-400" />
                <span>Full Changelog</span>
              </button>
            )}
          </div>

          <button
            onClick={onClose}
            className="px-4 py-1.5 rounded-lg bg-white/[0.05] hover:bg-white/[0.1] text-zinc-300 hover:text-white border border-white/[0.06] transition-all"
          >
            Close
          </button>
        </div>
      </div>
    </div>
  );
};
