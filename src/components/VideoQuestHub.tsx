import React, { useState, useEffect } from "react";
import { invoke } from "@tauri-apps/api/core";
import {
  Play,
  FastForward,
  Copy,
  Check,
  ShieldCheck,
  Film,
  Zap,
  Info,
  Clock,
  AlertCircle,
  Bookmark,
  Terminal,
  RefreshCw,
  Sparkles,
  ExternalLink
} from "lucide-react";

export const VideoQuestHub: React.FC = () => {
  const [copiedScript, setCopiedScript] = useState<string | null>(null);
  const [activeSpeed, setActiveSpeed] = useState<number>(8); // default to balanced 8x
  const [isDevToolsEnabled, setIsDevToolsEnabled] = useState<boolean | null>(null);
  const [isTogglingDevTools, setIsTogglingDevTools] = useState(false);
  const [devToolsMessage, setDevToolsMessage] = useState<string | null>(null);

  useEffect(() => {
    checkDevTools();
  }, []);

  const checkDevTools = async () => {
    try {
      const enabled = await invoke<boolean>("check_discord_devtools");
      setIsDevToolsEnabled(enabled);
    } catch (e) {
      console.warn("DevTools check skipped:", e);
    }
  };

  const handleEnableDevTools = async () => {
    setIsTogglingDevTools(true);
    setDevToolsMessage(null);
    try {
      const msg = await invoke<string>("enable_discord_devtools");
      setDevToolsMessage(msg);
      await checkDevTools();
    } catch (err: any) {
      setDevToolsMessage(`Error: ${err}`);
    } finally {
      setIsTogglingDevTools(false);
    }
  };

  // Safe accelerated script
  const getFastForwardScript = (speed: number) => `// === LunarQuest Discord Video Fast-Forwarder (Zero-Ban Safe) ===
(function() {
  // 1. Defeat background window/tab throttle and visibility locks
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

  // 3. Continuously apply if Discord switches video tracks or re-renders
  const obs = new MutationObserver(() => accelerate());
  obs.observe(document.body, { childList: true, subtree: true });

  console.log('%c[LunarQuest]%c Video Quest Fast-Forward (${speed}x) Active! Completes in ~${Math.round(900 / speed)}s.', 'color: #38bdf8; font-weight: bold;', 'color: #22c55e;');
  alert('LunarQuest Video Fast-Forward Active!\\n\\nPlaying at ${speed}x speed with auto-mute.\\nYou can switch tabs or minimize Discord; progress continues smoothly in the background!');
})();`;

  // Bookmarklet URL (compact, safe, works in any browser)
  const bookmarkletCode = `javascript:(function(){try{Object.defineProperty(document,'hidden',{get:()=>false,configurable:true});Object.defineProperty(document,'visibilityState',{get:()=>'visible',configurable:true});window.dispatchEvent(new Event('visibilitychange'));}catch(e){}document.querySelectorAll('video').forEach(v=>{v.muted=true;v.playbackRate=${activeSpeed}.0;if(v.paused)v.play().catch(()=>{});});alert('LunarQuest: Playing at ${activeSpeed}x with background spoofing active!');})();`;

  const copyToClipboard = async (text: string, label: string) => {
    try {
      await navigator.clipboard.writeText(text);
      setCopiedScript(label);
      setTimeout(() => setCopiedScript(null), 2500);
    } catch (e) {
      console.error("Clipboard copy failed:", e);
    }
  };

  const getEstimatedDuration = (spd: number) => {
    const sec = Math.round(900 / spd);
    const m = Math.floor(sec / 60);
    const s = sec % 60;
    return m > 0 ? `${m}m ${s}s` : `${s} seconds`;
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
                Anti-Ban Safe Architecture
              </span>
            </div>
            <h2 className="text-xl font-bold text-white tracking-tight">
              Bypass Unskippable Video Quests
            </h2>
            <p className="text-sm text-zinc-400 mt-1 max-w-2xl leading-relaxed">
              Discord video quests force you to sit through 15-minute videos and pause if you switch windows or mute. LunarQuest accelerates playback up to 16x with automatic background visibility spoofing so you finish in under 1–3 minutes without sound.
            </p>
          </div>

          <div className="flex items-center gap-3 self-start md:self-auto shrink-0 bg-black/40 px-4 py-3 rounded-xl border border-white/[0.08]">
            <Clock className="w-5 h-5 text-sky-400" />
            <div>
              <div className="text-[11px] text-zinc-500 font-mono uppercase tracking-wider">15m Video Target</div>
              <div className="text-base font-bold text-sky-400 font-mono">
                {getEstimatedDuration(activeSpeed)}
              </div>
            </div>
          </div>
        </div>
      </div>

      {/* Safety & Anti-Ban Architecture Box */}
      <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
        <div className="bg-zinc-900/40 border border-white/[0.06] rounded-xl p-4">
          <div className="flex items-center gap-2 text-emerald-400 text-xs font-semibold mb-1">
            <ShieldCheck className="w-4 h-4" />
            1. Zero Token Access
          </div>
          <p className="text-xs text-zinc-400 leading-relaxed">
            Never accesses, copies, or sends your Discord user token. Unlike self-bots, your account credentials remain 100% private and untouched.
          </p>
        </div>

        <div className="bg-zinc-900/40 border border-white/[0.06] rounded-xl p-4">
          <div className="flex items-center gap-2 text-sky-400 text-xs font-semibold mb-1">
            <Sparkles className="w-4 h-4" />
            2. Native HTML5 Events
          </div>
          <p className="text-xs text-zinc-400 leading-relaxed">
            Uses standard Chromium HTML5 video speed controls. Discord's official client naturally emits legitimate progress packets with genuine TLS headers.
          </p>
        </div>

        <div className="bg-zinc-900/40 border border-white/[0.06] rounded-xl p-4">
          <div className="flex items-center gap-2 text-purple-400 text-xs font-semibold mb-1">
            <Zap className="w-4 h-4" />
            3. Tab-Focus Bypass
          </div>
          <p className="text-xs text-zinc-400 leading-relaxed">
            Spoofs <code className="text-purple-300">document.hidden = false</code> so Discord never pauses when minimized, letting you do other work in peace.
          </p>
        </div>
      </div>

      {/* 1-Click Discord Desktop DevTools Enabler */}
      <div className="bg-zinc-900/50 border border-white/[0.08] rounded-2xl p-5 backdrop-blur-sm">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
          <div className="flex items-start gap-3">
            <div className="w-9 h-9 rounded-xl bg-sky-500/10 border border-sky-500/20 flex items-center justify-center text-sky-400 shrink-0">
              <Terminal className="w-4 h-4" />
            </div>
            <div>
              <div className="flex items-center gap-2">
                <h4 className="text-sm font-semibold text-white">Discord Desktop Console Access</h4>
                {isDevToolsEnabled === true ? (
                  <span className="text-[10px] font-mono font-bold px-2 py-0.5 rounded bg-emerald-500/20 text-emerald-400 border border-emerald-500/30">
                    Console Enabled
                  </span>
                ) : isDevToolsEnabled === false ? (
                  <span className="text-[10px] font-mono font-bold px-2 py-0.5 rounded bg-amber-500/20 text-amber-300 border border-amber-500/30">
                    Console Disabled
                  </span>
                ) : null}
              </div>
              <p className="text-xs text-zinc-400 mt-0.5">
                Discord desktop locks the inspection console by default. Click below to enable <kbd className="px-1 py-0.5 bg-black/40 rounded text-zinc-300">Cmd + Option + I</kbd> in Discord.
              </p>
            </div>
          </div>

          <button
            onClick={handleEnableDevTools}
            disabled={isTogglingDevTools}
            className="inline-flex items-center gap-2 px-4 py-2 rounded-xl text-xs font-semibold bg-white/[0.06] hover:bg-white/[0.12] text-white border border-white/10 transition-all shrink-0 active:scale-98"
          >
            {isTogglingDevTools ? (
              <>
                <RefreshCw className="w-3.5 h-3.5 animate-spin" />
                Configuring...
              </>
            ) : (
              <>
                <Terminal className="w-3.5 h-3.5 text-sky-400" />
                {isDevToolsEnabled ? "Re-Enable Console" : "Enable Discord Console"}
              </>
            )}
          </button>
        </div>

        {devToolsMessage && (
          <div className="mt-3 text-xs px-3 py-2 rounded-lg bg-sky-500/10 border border-sky-500/20 text-sky-300 flex items-center gap-2">
            <Info className="w-3.5 h-3.5 shrink-0" />
            <span>{devToolsMessage}</span>
          </div>
        )}
      </div>

      {/* Main Speed Controller & Script Section */}
      <div className="bg-zinc-900/60 border border-white/10 rounded-2xl p-6 backdrop-blur-sm">
        <div className="flex flex-col md:flex-row md:items-center justify-between gap-4 pb-5 border-b border-white/[0.06]">
          <div>
            <h3 className="text-base font-semibold text-white flex items-center gap-2">
              Select Fast-Forward Playback Speed
            </h3>
            <p className="text-xs text-zinc-400 mt-0.5">
              Choose your preferred pacing. Higher speeds finish faster; moderate speeds are indistinguishable from normal watching.
            </p>
          </div>

          {/* Speed Selector Buttons */}
          <div className="flex items-center gap-2 bg-black/40 p-1.5 rounded-xl border border-white/[0.08] self-start md:self-auto">
            {[
              { spd: 4, label: "4x (Ultra Safe)", desc: "~3.7 min" },
              { spd: 8, label: "8x (Balanced)", desc: "~1.8 min" },
              { spd: 16, label: "16x (Fastest)", desc: "~55 sec" },
            ].map(({ spd, label }) => (
              <button
                key={spd}
                onClick={() => setActiveSpeed(spd)}
                className={`px-3 py-1.5 rounded-lg text-xs font-medium transition-all ${
                  activeSpeed === spd
                    ? "bg-sky-500 text-black font-semibold shadow-md shadow-sky-500/25"
                    : "text-zinc-400 hover:text-white hover:bg-white/[0.05]"
                }`}
              >
                {label}
              </button>
            ))}
          </div>
        </div>

        {/* 3 Step Visual Guide */}
        <div className="grid grid-cols-1 md:grid-cols-3 gap-4 my-5">
          <div className="bg-black/30 border border-white/[0.05] rounded-xl p-4">
            <div className="text-[10px] font-mono font-bold text-sky-400 mb-1">STEP 1</div>
            <div className="text-sm font-semibold text-white mb-1">Open Discord Quest Video</div>
            <div className="text-xs text-zinc-400 leading-relaxed">
              In Discord, go to <strong className="text-zinc-200">Quests</strong> and click <strong className="text-zinc-200">Watch</strong> to open the promotional video player.
            </div>
          </div>

          <div className="bg-black/30 border border-white/[0.05] rounded-xl p-4">
            <div className="text-[10px] font-mono font-bold text-sky-400 mb-1">STEP 2</div>
            <div className="text-sm font-semibold text-white mb-1">Open Console</div>
            <div className="text-xs text-zinc-400 leading-relaxed">
              Press <kbd className="px-1.5 py-0.5 bg-zinc-800 rounded text-[11px] text-zinc-300 font-mono">Cmd + Option + I</kbd> (Mac) or <kbd className="px-1.5 py-0.5 bg-zinc-800 rounded text-[11px] text-zinc-300 font-mono">Ctrl + Shift + I</kbd> (Windows), then click the <strong>Console</strong> tab.
            </div>
          </div>

          <div className="bg-black/30 border border-white/[0.05] rounded-xl p-4">
            <div className="text-[10px] font-mono font-bold text-sky-400 mb-1">STEP 3</div>
            <div className="text-sm font-semibold text-white mb-1">Paste & Hit Enter</div>
            <div className="text-xs text-zinc-400 leading-relaxed">
              Paste the script below. The video automatically mutes, races at {activeSpeed}x speed, and finishes while you browse elsewhere!
            </div>
          </div>
        </div>

        {/* Action Controls */}
        <div className="flex flex-col sm:flex-row items-center justify-between gap-3 pt-2">
          <button
            onClick={() => copyToClipboard(getFastForwardScript(activeSpeed), "script")}
            className="w-full sm:w-auto inline-flex items-center justify-center gap-2 px-6 py-3 rounded-xl text-sm font-bold bg-sky-500 hover:bg-sky-400 text-black shadow-lg shadow-sky-500/25 transition-all transform active:scale-98"
          >
            {copiedScript === "script" ? (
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

          {/* Web Bookmarklet Option */}
          <button
            onClick={() => copyToClipboard(bookmarkletCode, "bookmarklet")}
            className="w-full sm:w-auto inline-flex items-center justify-center gap-2 px-4 py-3 rounded-xl text-xs font-semibold bg-white/[0.06] hover:bg-white/[0.12] text-zinc-200 border border-white/10 transition-all"
            title="Copy as browser bookmark URL for Discord Web"
          >
            {copiedScript === "bookmarklet" ? (
              <>
                <Check className="w-3.5 h-3.5 text-emerald-400" />
                Bookmarklet URL Copied!
              </>
            ) : (
              <>
                <Bookmark className="w-3.5 h-3.5 text-sky-400" />
                Copy Bookmarklet (Discord Web)
              </>
            )}
          </button>
        </div>
      </div>
    </div>
  );
};
