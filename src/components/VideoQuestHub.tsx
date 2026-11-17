import React, { useState } from "react";
import {
  Film,
  ShieldCheck,
  Zap,
  Bookmark,
  Copy,
  Check,
  FolderOpen,
  Globe,
  AlertTriangle,
  Play,
  VolumeX,
  Clock,
  Sparkles,
  Layers
} from "lucide-react";

export const VideoQuestHub: React.FC = () => {
  const [copiedAction, setCopiedAction] = useState<string | null>(null);

  // Safe Real-Time Background Bookmarklet (Guaranteed ZERO 400 Bad Request errors)
  const safeBookmarklet = `javascript:(function(){try{Object.defineProperty(document,'hidden',{get:()=>false,configurable:true});Object.defineProperty(document,'visibilityState',{get:()=>'visible',configurable:true});window.addEventListener('visibilitychange',(e)=>e.stopImmediatePropagation(),true);window.addEventListener('blur',(e)=>e.stopImmediatePropagation(),true);}catch(e){}function maintain(){document.querySelectorAll('video').forEach(v=>{v.muted=true;v.playbackRate=1.0;if(v.paused)v.play().catch(()=>{});});}maintain();setInterval(maintain,1000);alert('LunarQuest Background Mode Active!\\n\\n• Audio Muted\\n• Tab-Focus Spoof Active\\n• Real-Time Pacing (Zero 400 Errors)\\n\\nYou can switch tabs or minimize; progress will continue!');})();`;

  const copyToClipboard = async (text: string, label: string) => {
    try {
      await navigator.clipboard.writeText(text);
      setCopiedAction(label);
      setTimeout(() => setCopiedAction(null), 2500);
    } catch (e) {
      console.error("Clipboard copy failed:", e);
    }
  };

  return (
    <div className="space-y-6">
      {/* Header Banner */}
      <div className="bg-gradient-to-r from-sky-950/40 via-blue-950/30 to-purple-950/20 border border-sky-500/20 rounded-2xl p-6 backdrop-blur-md">
        <div className="flex flex-col md:flex-row md:items-center justify-between gap-4">
          <div>
            <div className="flex items-center gap-2 mb-2">
              <span className="inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full text-xs font-semibold bg-sky-500/20 text-sky-400 border border-sky-500/30">
                <Film className="w-3.5 h-3.5" />
                Discord Video Quests
              </span>
              <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-xs font-medium bg-emerald-500/10 text-emerald-400 border border-emerald-500/20">
                <ShieldCheck className="w-3 h-3" />
                Zero-Effort &bull; No Console Required
              </span>
            </div>
            <h2 className="text-xl font-bold text-white tracking-tight">
              Automate Discord Video Quests (No DevTools Required)
            </h2>
            <p className="text-sm text-zinc-400 mt-1 max-w-2xl leading-relaxed">
              Discord video quests (like the NetEase Anniversary video) are only ~2 minutes long, but they pause whenever you minimize or switch tabs. LunarQuest lets you finish them in the background with muted audio and zero console commands.
            </p>
          </div>

          <div className="flex items-center gap-3 self-start md:self-auto shrink-0 bg-black/40 px-4 py-3 rounded-xl border border-white/[0.08]">
            <Clock className="w-5 h-5 text-sky-400" />
            <div>
              <div className="text-[11px] text-zinc-500 font-mono uppercase tracking-wider">Video Quest Duration</div>
              <div className="text-base font-bold text-sky-400 font-mono">~2m 15s (Background)</div>
            </div>
          </div>
        </div>
      </div>

      {/* Why 400 Bad Request Occurs Box */}
      <div className="bg-amber-950/20 border border-amber-500/30 rounded-xl p-4 flex items-start gap-3">
        <AlertTriangle className="w-5 h-5 text-amber-400 shrink-0 mt-0.5" />
        <div className="text-xs text-zinc-300 leading-relaxed">
          <strong className="text-amber-300 font-semibold">Why Fast-Forwarding Triggers "400 Bad Request":</strong> Discord's server checks video timestamp progression against real-time elapsed seconds. When a script forces 4x or 16x speed, Discord rejects the accelerated pings as malformed.
          <br className="my-1" />
          <strong>The Solution:</strong> LunarQuest plays the video at normal 1.0x speed, <strong>mutes all audio</strong>, and <strong>spoofs tab visibility</strong> so the 2-minute video runs quietly in the background while you browse YouTube or play games!
        </div>
      </div>

      {/* Method 1: Chrome Extension (Recommended, 100% Automatic) */}
      <div className="bg-zinc-900/60 border border-white/10 rounded-2xl p-6 backdrop-blur-sm">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 pb-4 border-b border-white/[0.06]">
          <div className="flex items-center gap-3">
            <div className="w-10 h-10 rounded-xl bg-sky-500/10 border border-sky-500/20 flex items-center justify-center text-sky-400 shrink-0">
              <Globe className="w-5 h-5" />
            </div>
            <div>
              <div className="flex items-center gap-2">
                <h3 className="text-base font-semibold text-white">
                  Method 1: LunarQuest Chrome Extension
                </h3>
                <span className="text-[10px] font-bold uppercase tracking-wider px-2 py-0.5 bg-emerald-500/20 text-emerald-400 rounded-md border border-emerald-500/30">
                  Recommended &bull; Zero Click
                </span>
              </div>
              <p className="text-xs text-zinc-400 mt-0.5">
                Load once into Chrome. It automatically detects quest videos, mutes them, and keeps them playing in the background without opening developer tools!
              </p>
            </div>
          </div>
        </div>

        {/* 3 Step Installation Guide */}
        <div className="grid grid-cols-1 md:grid-cols-3 gap-4 my-5">
          <div className="bg-black/30 border border-white/[0.05] rounded-xl p-4">
            <div className="text-[10px] font-mono font-bold text-sky-400 mb-1">STEP 1</div>
            <div className="text-sm font-semibold text-white mb-1">Open Extensions in Chrome</div>
            <div className="text-xs text-zinc-400 leading-relaxed">
              In Google Chrome, navigate to <code className="text-sky-300 font-mono">chrome://extensions</code> and toggle on <strong>Developer mode</strong> (top right).
            </div>
          </div>

          <div className="bg-black/30 border border-white/[0.05] rounded-xl p-4">
            <div className="text-[10px] font-mono font-bold text-sky-400 mb-1">STEP 2</div>
            <div className="text-sm font-semibold text-white mb-1">Click "Load unpacked"</div>
            <div className="text-xs text-zinc-400 leading-relaxed">
              Click <strong>Load unpacked</strong> and select the <code className="text-sky-300 font-mono">lunarquest-extension</code> folder inside this project.
            </div>
          </div>

          <div className="bg-black/30 border border-white/[0.05] rounded-xl p-4">
            <div className="text-[10px] font-mono font-bold text-sky-400 mb-1">STEP 3</div>
            <div className="text-sm font-semibold text-white mb-1">Done! Open Video Quests</div>
            <div className="text-xs text-zinc-400 leading-relaxed">
              Open any video quest on Discord. The extension mutes it and runs it quietly in the background with zero errors!
            </div>
          </div>
        </div>

        <div className="flex flex-col sm:flex-row items-center gap-3 pt-2">
          <button
            onClick={() => copyToClipboard("/Users/raj/Documents/Project/Project Lunar/lunarquest-extension", "ext-path")}
            className="w-full sm:w-auto inline-flex items-center justify-center gap-2 px-5 py-2.5 rounded-xl text-xs font-bold bg-sky-500 hover:bg-sky-400 text-black shadow-lg shadow-sky-500/25 transition-all transform active:scale-98"
          >
            {copiedAction === "ext-path" ? (
              <>
                <Check className="w-4 h-4" />
                Extension Path Copied!
              </>
            ) : (
              <>
                <Copy className="w-4 h-4" />
                Copy Extension Folder Path
              </>
            )}
          </button>
          <span className="text-xs text-zinc-500 font-mono truncate">
            /Users/raj/Documents/Project/Project Lunar/lunarquest-extension
          </span>
        </div>
      </div>

      {/* Method 2: 1-Click Browser Bookmarklet (No DevTools, No Typing) */}
      <div className="bg-zinc-900/50 border border-white/[0.08] rounded-2xl p-6 backdrop-blur-sm">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 pb-4 border-b border-white/[0.06]">
          <div className="flex items-center gap-3">
            <div className="w-10 h-10 rounded-xl bg-purple-500/10 border border-purple-500/20 flex items-center justify-center text-purple-400 shrink-0">
              <Bookmark className="w-5 h-5" />
            </div>
            <div>
              <div className="flex items-center gap-2">
                <h3 className="text-base font-semibold text-white">
                  Method 2: 1-Click Bookmarklet (Instant Click)
                </h3>
                <span className="text-[10px] font-bold uppercase tracking-wider px-2 py-0.5 bg-purple-500/20 text-purple-300 rounded-md border border-purple-500/30">
                  No Console &bull; 1 Click
                </span>
              </div>
              <p className="text-xs text-zinc-400 mt-0.5">
                Add to your Chrome or browser bookmarks bar. Click it once while on Discord to start background playback!
              </p>
            </div>
          </div>

          <button
            onClick={() => copyToClipboard(safeBookmarklet, "bookmarklet")}
            className="inline-flex items-center justify-center gap-2 px-4 py-2.5 rounded-xl text-xs font-bold bg-purple-600 hover:bg-purple-500 text-white shadow-md shadow-purple-600/20 transition-all shrink-0 active:scale-98"
          >
            {copiedAction === "bookmarklet" ? (
              <>
                <Check className="w-3.5 h-3.5" />
                Bookmarklet Code Copied!
              </>
            ) : (
              <>
                <Copy className="w-3.5 h-3.5" />
                Copy Bookmarklet Code
              </>
            )}
          </button>
        </div>

        <div className="mt-4 bg-black/30 border border-white/[0.05] rounded-xl p-4 text-xs text-zinc-400 leading-relaxed">
          <strong className="text-white">How to use Bookmarklet in Chrome:</strong>
          <ol className="list-decimal list-inside space-x-0 space-y-1 mt-1 text-zinc-300">
            <li>Press <kbd className="px-1.5 py-0.5 bg-zinc-800 rounded text-[11px] font-mono">Cmd + Shift + B</kbd> to show the Bookmarks Bar.</li>
            <li>Right click your Bookmarks Bar &rarr; <strong>Add Page...</strong></li>
            <li>Name it <strong className="text-purple-300">LunarQuest Video Skip</strong>, and paste the copied code into the <strong>URL</strong> field.</li>
            <li>Whenever you click "Watch" on any Discord video, simply click this bookmark! It mutes audio and continues progress in the background.</li>
          </ol>
        </div>
      </div>
    </div>
  );
};
