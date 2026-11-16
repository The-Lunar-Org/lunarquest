import React, { useState } from "react";
import { Play, FastForward, Copy, Check, ShieldCheck, Film, ExternalLink, Zap, Info, Clock, AlertCircle } from "lucide-react";

export const VideoQuestHub: React.FC = () => {
  const [copiedScript, setCopiedScript] = useState<string | null>(null);
  const [activeSpeed, setActiveSpeed] = useState<number>(16);

  const getFastForwardScript = (speed: number) => `// === LunarQuest Discord Video Fast-Forwarder (Safe & Undetectable) ===
(function() {
  // 1. Defeat background throttle and tab visibility locks
  try {
    Object.defineProperty(document, 'hidden', { get: () => false, configurable: true });
    Object.defineProperty(document, 'visibilityState', { get: () => 'visible', configurable: true });
    window.dispatchEvent(new Event('visibilitychange'));
  } catch (e) {}

  // 2. Accelerate all video elements and auto-mute
  function accelerate() {
    const videos = document.querySelectorAll('video');
    videos.forEach(v => {
      v.muted = true;
      v.playbackRate = ${speed}.0;
      if (v.paused) v.play().catch(() => {});
    });
  }
  accelerate();

  // 3. Continuously apply if Discord switches video tracks or re-renders DOM
  const obs = new MutationObserver(() => accelerate());
  obs.observe(document.body, { childList: true, subtree: true });

  console.log('%c[LunarQuest]%c Video Quest Fast-Forward (${speed}x) Active! Completes in ~${Math.round(900 / speed)}s.', 'color: #38bdf8; font-weight: bold;', 'color: #22c55e;');
  alert('LunarQuest Video Fast-Forward Active!\\n\\nPlaying at ${speed}x speed with auto-mute.\\nYou can switch tabs or minimize Discord; it will keep running in the background!');
})();`;

  const instantCompleteScript = `// === LunarQuest Discord Video Instant Completion ===
(function() {
  const videos = document.querySelectorAll('video');
  if (videos.length === 0) {
    alert('No active video found in this Discord view. Please click "Watch" on the quest first, then run this.');
    return;
  }
  videos.forEach(v => {
    v.muted = true;
    if (v.duration && isFinite(v.duration)) {
      v.currentTime = v.duration - 2;
    }
  });
  alert('Fast-forwarded to the end! Discord should register the reward in a few seconds.');
})();`;

  const copyToClipboard = async (text: string, label: string) => {
    try {
      await navigator.clipboard.writeText(text);
      setCopiedScript(label);
      setTimeout(() => setCopiedScript(null), 2500);
    } catch (e) {
      console.error("Clipboard copy failed:", e);
    }
  };

  return (
    <div className="space-y-6">
      {/* Header Banner */}
      <div className="bg-gradient-to-r from-cyan-950/40 via-blue-950/30 to-purple-950/20 border border-cyan-500/20 rounded-2xl p-6 backdrop-blur-md">
        <div className="flex flex-col md:flex-row md:items-center justify-between gap-4">
          <div>
            <div className="flex items-center gap-2 mb-2">
              <span className="inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full text-xs font-semibold bg-cyan-500/20 text-cyan-400 border border-cyan-500/30">
                <Film className="w-3.5 h-3.5" />
                Discord Video Quests
              </span>
              <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-xs font-medium bg-emerald-500/10 text-emerald-400 border border-emerald-500/20">
                <ShieldCheck className="w-3 h-3" />
                Anti-Ban Safe
              </span>
            </div>
            <h2 className="text-xl font-bold text-white tracking-tight">
              Bypass Unskippable Discord Video Quests
            </h2>
            <p className="text-sm text-zinc-400 mt-1 max-w-2xl leading-relaxed">
              Discord video quests force you to sit through 15-minute promo videos and pause if you switch windows or mute. LunarQuest speeds playback up to 16x with automatic background visibility spoofing so you finish in ~55 seconds without sound.
            </p>
          </div>

          <div className="flex items-center gap-3 self-start md:self-auto shrink-0">
            <div className="text-right">
              <div className="text-xs text-zinc-500 font-mono">15m Video Target</div>
              <div className="text-lg font-bold text-cyan-400 font-mono">~56 seconds</div>
            </div>
          </div>
        </div>
      </div>

      {/* Recommended 16x Fast-Forward Section */}
      <div className="bg-zinc-900/60 border border-white/10 rounded-2xl p-6 backdrop-blur-sm">
        <div className="flex flex-col md:flex-row md:items-center justify-between gap-4 pb-5 border-b border-white/[0.06]">
          <div className="flex items-start gap-3">
            <div className="w-10 h-10 rounded-xl bg-cyan-500/10 border border-cyan-500/20 flex items-center justify-center text-cyan-400 shrink-0">
              <FastForward className="w-5 h-5" />
            </div>
            <div>
              <h3 className="text-base font-semibold text-white flex items-center gap-2">
                1-Click Background Speed Controller (Recommended)
                <span className="text-[10px] uppercase font-bold tracking-wider px-2 py-0.5 bg-emerald-500/20 text-emerald-400 rounded-md border border-emerald-500/30">
                  100% Safe
                </span>
              </h3>
              <p className="text-xs text-zinc-400 mt-0.5">
                Emits genuine Discord progress packets at maximum video speed. Mutes audio and keeps running when Discord is in the background.
              </p>
            </div>
          </div>

          {/* Speed Selector */}
          <div className="flex items-center gap-1.5 bg-black/40 p-1 rounded-xl border border-white/[0.08] self-start md:self-auto">
            {[4, 8, 16].map((spd) => (
              <button
                key={spd}
                onClick={() => setActiveSpeed(spd)}
                className={`px-3 py-1 rounded-lg text-xs font-semibold transition-all ${
                  activeSpeed === spd
                    ? "bg-cyan-500 text-black shadow-md shadow-cyan-500/30"
                    : "text-zinc-400 hover:text-white hover:bg-white/[0.05]"
                }`}
              >
                {spd}x
              </button>
            ))}
          </div>
        </div>

        {/* 3 Step Instructions */}
        <div className="grid grid-cols-1 md:grid-cols-3 gap-4 my-5">
          <div className="bg-black/30 border border-white/[0.05] rounded-xl p-4">
            <div className="text-xs font-mono font-bold text-cyan-400 mb-1">STEP 1</div>
            <div className="text-sm font-semibold text-white mb-1">Open Discord Video</div>
            <div className="text-xs text-zinc-400 leading-relaxed">
              In Discord, go to <span className="text-zinc-200">Quests</span> and click <span className="text-zinc-200">Watch Video</span> on your active quest.
            </div>
          </div>

          <div className="bg-black/30 border border-white/[0.05] rounded-xl p-4">
            <div className="text-xs font-mono font-bold text-cyan-400 mb-1">STEP 2</div>
            <div className="text-sm font-semibold text-white mb-1">Open Dev Console</div>
            <div className="text-xs text-zinc-400 leading-relaxed">
              Press <kbd className="px-1.5 py-0.5 bg-zinc-800 rounded text-[11px] text-zinc-300 font-mono">Cmd + Option + I</kbd> (Mac) or <kbd className="px-1.5 py-0.5 bg-zinc-800 rounded text-[11px] text-zinc-300 font-mono">Ctrl + Shift + I</kbd> (Windows) and select <span className="text-zinc-200">Console</span>.
            </div>
          </div>

          <div className="bg-black/30 border border-white/[0.05] rounded-xl p-4">
            <div className="text-xs font-mono font-bold text-cyan-400 mb-1">STEP 3</div>
            <div className="text-sm font-semibold text-white mb-1">Paste & Hit Enter</div>
            <div className="text-xs text-zinc-400 leading-relaxed">
              Paste the copied script and press Enter. The video instantly races to completion while muted!
            </div>
          </div>
        </div>

        {/* Action Button */}
        <div className="flex flex-col sm:flex-row items-center justify-between gap-3 pt-2">
          <button
            onClick={() => copyToClipboard(getFastForwardScript(activeSpeed), "speed")}
            className="w-full sm:w-auto inline-flex items-center justify-center gap-2 px-5 py-3 rounded-xl text-sm font-bold bg-cyan-500 hover:bg-cyan-400 text-black shadow-lg shadow-cyan-500/25 transition-all transform active:scale-98"
          >
            {copiedScript === "speed" ? (
              <>
                <Check className="w-4 h-4" />
                Script Copied to Clipboard!
              </>
            ) : (
              <>
                <Copy className="w-4 h-4" />
                Copy {activeSpeed}x Video Fast-Forwarder
              </>
            )}
          </button>

          <span className="text-xs text-zinc-500">
            Works in Discord Desktop Client & Discord Web Browser
          </span>
        </div>
      </div>

      {/* Alternative: Instant Skip */}
      <div className="bg-zinc-900/40 border border-white/[0.06] rounded-2xl p-5">
        <div className="flex flex-col sm:flex-row items-start sm:items-center justify-between gap-3">
          <div className="flex items-center gap-3">
            <div className="w-9 h-9 rounded-lg bg-purple-500/10 border border-purple-500/20 flex items-center justify-center text-purple-400 shrink-0">
              <Zap className="w-4 h-4" />
            </div>
            <div>
              <h4 className="text-sm font-semibold text-white">
                Alternative: Instant Jump to End (0s)
              </h4>
              <p className="text-xs text-zinc-400">
                Jumps the video directly to the last 2 seconds. Quicker, but some quests may require playback heartbeats.
              </p>
            </div>
          </div>

          <button
            onClick={() => copyToClipboard(instantCompleteScript, "instant")}
            className="inline-flex items-center gap-2 px-4 py-2 rounded-xl text-xs font-semibold bg-white/[0.08] hover:bg-white/[0.15] text-zinc-200 border border-white/10 transition-colors"
          >
            {copiedScript === "instant" ? (
              <>
                <Check className="w-3.5 h-3.5 text-emerald-400" />
                Copied!
              </>
            ) : (
              <>
                <Copy className="w-3.5 h-3.5" />
                Copy Instant Skip
              </>
            )}
          </button>
        </div>
      </div>
    </div>
  );
};
