import React, { useState } from "react";
import {
  Film,
  ShieldCheck,
  Bookmark,
  Copy,
  Check,
  Globe,
  AlertTriangle,
  Clock,
  Layers,
  Laptop,
} from "lucide-react";

export const VideoQuestHub: React.FC = () => {
  const [copiedAction, setCopiedAction] = useState<string | null>(null);
  const [selectedOs, setSelectedOs] = useState<"darwin" | "win32" | "linux">(() => {
    if (typeof navigator !== "undefined") {
      const p = navigator.platform.toLowerCase();
      if (p.includes("win")) return "win32";
      if (p.includes("linux")) return "linux";
    }
    return "darwin";
  });

  // Safe Real-Time Background Bookmarklet (Guaranteed ZERO 400 Bad Request errors & Anti-Away Pause)
  const safeBookmarklet = `javascript:(function(){try{Object.defineProperty(document,'hidden',{get:()=>false,configurable:true});Object.defineProperty(document,'visibilityState',{get:()=>'visible',configurable:true});Document.prototype.hasFocus=()=>true;window.addEventListener('visibilitychange',e=>e.stopImmediatePropagation(),true);window.addEventListener('blur',e=>e.stopImmediatePropagation(),true);HTMLMediaElement.prototype.pause=function(){return Promise.resolve();};}catch(e){}function m(){document.querySelectorAll('video').forEach(v=>{v.muted=true;v.playbackRate=1.0;if(v.paused)v.play().catch(()=>{});});document.querySelectorAll('div,p,span').forEach(el=>{if(el.textContent&&el.textContent.includes('We paused the video while you are away')){el.style.display='none';}});}m();setInterval(m,500);alert('🌙 LunarQuest Away-Shield Active!\\n\\n• Away-Pause Blocked\\n• Audio Muted\\n• Tab-Focus Spoofed\\n\\nYou can switch tabs or minimize; progress will never pause!');})();`;

  const copyToClipboard = async (text: string, label: string) => {
    try {
      await navigator.clipboard.writeText(text);
      setCopiedAction(label);
      setTimeout(() => setCopiedAction(null), 2500);
    } catch (e) {
      console.error("Clipboard copy failed:", e);
    }
  };

  const bookmarkShortcut = selectedOs === "darwin" ? "Cmd + Shift + B" : "Ctrl + Shift + B";

  return (
    <div className="space-y-6">
      {/* Header Banner - Sleek Monochrome */}
      <div className="bg-[#09090b] border border-white/10 rounded-2xl p-6 shadow-2xl backdrop-blur-md">
        <div className="flex flex-col md:flex-row md:items-center justify-between gap-4">
          <div>
            <div className="flex items-center gap-2 mb-2">
              <span className="inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full text-xs font-mono font-medium bg-white/10 text-white border border-white/15">
                <Film className="w-3.5 h-3.5" />
                Discord Video Quests
              </span>
              <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-xs font-mono font-medium bg-emerald-500/10 text-emerald-400 border border-emerald-500/20">
                <ShieldCheck className="w-3 h-3" />
                Zero-Ban Safe &bull; Muted Audio
              </span>
            </div>
            <h2 className="text-xl font-bold text-white tracking-tight">
              Automate Discord Video Quests in Background
            </h2>
            <p className="text-sm text-zinc-400 mt-1 max-w-2xl leading-relaxed">
              Discord video quests enforce ~2 minutes of watching and pause whenever you minimize or switch tabs. LunarQuest lets you complete them in the background with muted sound and zero console commands.
            </p>
          </div>

          <div className="flex items-center gap-3 self-start md:self-auto shrink-0 bg-black/60 px-4 py-3 rounded-xl border border-white/10">
            <Clock className="w-5 h-5 text-white" />
            <div>
              <div className="text-[10px] text-zinc-500 font-mono uppercase tracking-wider">Campaign Pacing</div>
              <div className="text-sm font-bold text-white font-mono">~2m 15s (1.0x Authentic)</div>
            </div>
          </div>
        </div>
      </div>

      {/* OS Selector Tabs */}
      <div className="flex items-center space-x-1 border-b border-white/10 pb-3">
        <span className="text-xs text-zinc-500 font-mono mr-2">Target OS:</span>
        {[
          { key: "darwin", label: "macOS (Apple Silicon & Intel)" },
          { key: "win32", label: "Windows 10 / 11" },
          { key: "linux", label: "Linux (Debian / Arch / Fedora)" },
        ].map((tab) => (
          <button
            key={tab.key}
            onClick={() => setSelectedOs(tab.key as any)}
            className={`px-3 py-1.5 rounded-lg text-xs font-medium transition-all ${
              selectedOs === tab.key
                ? "bg-white text-black font-semibold"
                : "text-zinc-400 hover:text-white hover:bg-white/5"
            }`}
          >
            {tab.label}
          </button>
        ))}
      </div>

      {/* Technical Note on Clock Delta Validation */}
      <div className="bg-black/40 border border-white/10 rounded-xl p-4 flex items-start gap-3">
        <AlertTriangle className="w-4 h-4 text-zinc-400 shrink-0 mt-0.5" />
        <div className="text-xs text-zinc-400 leading-relaxed">
          <strong className="text-white">Why Fast-Forwarding (4x/16x) Triggers HTTP 400:</strong> Discord's backend clock validation verifies that video timestamps match wall-clock elapsed seconds. LunarQuest plays at authentic 1.0x speed with <strong>audio muted</strong> and <strong>visibility spoofed</strong>, so you can switch windows or watch YouTube in peace.
        </div>
      </div>

      {/* Method 1: 1-Click Browser Bookmarklet */}
      <div className="bg-[#0c0c0e] border border-white/10 rounded-2xl p-6 shadow-xl">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 pb-4 border-b border-white/10">
          <div className="flex items-center gap-3">
            <div className="w-10 h-10 rounded-xl bg-white/5 border border-white/10 flex items-center justify-center text-white shrink-0">
              <Bookmark className="w-5 h-5" />
            </div>
            <div>
              <div className="flex items-center gap-2">
                <h3 className="text-base font-semibold text-white">
                  Method 1: 1-Click Bookmarklet
                </h3>
                <span className="text-[10px] font-bold uppercase tracking-wider px-2 py-0.5 bg-white/10 text-white rounded-md border border-white/20">
                  Instant &bull; No Installation
                </span>
              </div>
              <p className="text-xs text-zinc-400 mt-0.5">
                Add to your browser bookmarks bar. Click once on any Discord video quest to enable background playback.
              </p>
            </div>
          </div>

          <button
            onClick={() => copyToClipboard(safeBookmarklet, "bookmarklet")}
            className="inline-flex items-center justify-center gap-2 px-4 py-2.5 rounded-xl text-xs font-bold bg-white hover:bg-zinc-200 text-black shadow-md transition-all shrink-0 active:scale-98"
          >
            {copiedAction === "bookmarklet" ? (
              <>
                <Check className="w-3.5 h-3.5" />
                <span>Bookmarklet Code Copied!</span>
              </>
            ) : (
              <>
                <Copy className="w-3.5 h-3.5" />
                <span>Copy Bookmarklet Code</span>
              </>
            )}
          </button>
        </div>

        <div className="mt-4 bg-black/60 border border-white/5 rounded-xl p-4 text-xs text-zinc-400 leading-relaxed">
          <strong className="text-white font-mono uppercase tracking-wider block mb-1">
            Setup on {selectedOs === "darwin" ? "macOS" : selectedOs === "win32" ? "Windows" : "Linux"}:
          </strong>
          <ol className="list-decimal list-inside space-y-1.5 mt-2 text-zinc-300 font-sans">
            <li>Press <kbd className="px-1.5 py-0.5 bg-zinc-800 border border-white/10 rounded text-[11px] font-mono text-white">{bookmarkShortcut}</kbd> in your browser to show the Bookmarks Bar.</li>
            <li>Right click the Bookmarks Bar &rarr; select <strong>Add Page...</strong> (or <strong>Add Bookmark...</strong>).</li>
            <li>Name it <strong className="text-white font-mono">LunarQuest Video Skip</strong> and paste the copied snippet into the <strong>URL</strong> field.</li>
            <li>When you open any Discord video quest, click this bookmark once. Audio mutes immediately and playback continues even if minimized.</li>
          </ol>
        </div>
      </div>

      {/* Method 2: LunarQuest Extension */}
      <div className="bg-[#0c0c0e] border border-white/10 rounded-2xl p-6 shadow-xl">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 pb-4 border-b border-white/10">
          <div className="flex items-center gap-3">
            <div className="w-10 h-10 rounded-xl bg-white/5 border border-white/10 flex items-center justify-center text-white shrink-0">
              <Globe className="w-5 h-5" />
            </div>
            <div>
              <div className="flex items-center gap-2">
                <h3 className="text-base font-semibold text-white">
                  Method 2: Persistent Extension
                </h3>
                <span className="text-[10px] font-bold uppercase tracking-wider px-2 py-0.5 bg-emerald-500/10 text-emerald-400 rounded-md border border-emerald-500/20">
                  Automatic &bull; Set & Forget
                </span>
              </div>
              <p className="text-xs text-zinc-400 mt-0.5">
                Runs automatically on <code className="text-zinc-200">discord.com/quest-home</code> in Chrome, Brave, Edge, or Arc.
              </p>
            </div>
          </div>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-3 gap-4 my-5">
          <div className="bg-black/60 border border-white/5 rounded-xl p-4">
            <div className="text-[10px] font-mono font-bold text-zinc-500 mb-1">01 &bull; EXTENSIONS</div>
            <div className="text-xs font-semibold text-white mb-1">Open Extensions Manager</div>
            <div className="text-xs text-zinc-400 leading-relaxed">
              Navigate to <code className="text-white font-mono">chrome://extensions</code> (or <code className="text-white font-mono">edge://extensions</code>) and enable <strong>Developer mode</strong>.
            </div>
          </div>

          <div className="bg-black/60 border border-white/5 rounded-xl p-4">
            <div className="text-[10px] font-mono font-bold text-zinc-500 mb-1">02 &bull; LOAD UNPACKED</div>
            <div className="text-xs font-semibold text-white mb-1">Select Extension Folder</div>
            <div className="text-xs text-zinc-400 leading-relaxed">
              Click <strong>Load unpacked</strong> and choose the <code className="text-white font-mono">lunarquest-extension</code> folder packaged with LunarQuest.
            </div>
          </div>

          <div className="bg-black/60 border border-white/5 rounded-xl p-4">
            <div className="text-[10px] font-mono font-bold text-zinc-500 mb-1">03 &bull; BACKGROUND PLAY</div>
            <div className="text-xs font-semibold text-white mb-1">Zero-Click Automation</div>
            <div className="text-xs text-zinc-400 leading-relaxed">
              Whenever a quest video plays on Discord, it automatically stays focused and muted without opening developer tools.
            </div>
          </div>
        </div>
      </div>
    </div>
  );
};
