import React, { useEffect, useState } from "react";
import { Bookmark, Check, Copy, GripVertical, Link2, Pause, Play, ShieldCheck, VolumeX } from "lucide-react";

const DURATION = 135;

const BOOKMARKLET =
  `javascript:(function(){if(location.protocol!=='https:'||!/^([a-z0-9-]+\\.)?discord\\.com$/i.test(location.hostname))return;try{var K='__lq_shield_v3__';var P=HTMLMediaElement.prototype;function inQuest(v){try{return /quest/i.test(location.pathname)||!!(v&&v.closest&&v.closest('[role="dialog"]'));}catch(e){return false;}}if(!P.pause[K]){var orig=P.pause;var wrapped=function pause(){try{if(inQuest(this)){return Promise.resolve();}return orig.apply(this,arguments);}catch(e){return orig.apply(this,arguments);}};Object.defineProperty(wrapped,K,{value:true});P.pause=wrapped;}try{var D=Document.prototype;Object.defineProperty(D,'hidden',{get:function(){return false;},configurable:true,enumerable:true});Object.defineProperty(D,'visibilityState',{get:function(){return 'visible';},configurable:true,enumerable:true});D.hasFocus=function(){return true;};}catch(e){}function m(){document.querySelectorAll('video').forEach(function(v){if(!inQuest(v))return;v.muted=true;v.playbackRate=1.0;if(v.paused){var pr=v.play();if(pr&&pr.catch)pr.catch(function(){});}});document.querySelectorAll('div,p,span').forEach(function(el){if(el.textContent&&el.textContent.indexOf('We paused the video while you are away')!==-1){el.style.display='none';}});}m();var t=setInterval(m,500);P.pause[K+'t']=t;alert('LunarQuest Away-Shield active. Semantic selectors only: away-pause blocked on quests, audio muted, focus spoofed.');}catch(e){}})();`;

function formatTime(seconds: number): string {
  const minutes = Math.floor(seconds / 60).toString().padStart(2, "0");
  const rest = Math.max(0, seconds % 60).toString().padStart(2, "0");
  return `${minutes}:${rest}`;
}

export const VideoShieldView: React.FC = () => {
  const [activeMode, setActiveMode] = useState<"screenshot" | "simulator">("screenshot");
  const [shield, setShield] = useState(true);
  const [blurred, setBlurred] = useState(false);
  const [playing, setPlaying] = useState(true);
  const [elapsed, setElapsed] = useState(108);
  const [pinned, setPinned] = useState(false);
  const [copied, setCopied] = useState(false);
  const advancing = playing && (!blurred || shield);
  const progress = Math.min(100, (elapsed / DURATION) * 100);

  useEffect(() => {
    if (!advancing) return;
    const timer = window.setInterval(() => {
      setElapsed((value) => Math.min(DURATION, value + 1));
    }, 1000);
    return () => window.clearInterval(timer);
  }, [advancing]);

  const copyBookmarklet = async () => {
    try {
      await navigator.clipboard.writeText(BOOKMARKLET);
      setCopied(true);
      window.setTimeout(() => setCopied(false), 1800);
    } catch {
      setCopied(false);
    }
  };

  return (
    <div className="lq-feature-view lq-video-view">
      <header className="lq-feature-head">
        <div>
          <div className="lq-feature-kicker">
            <ShieldCheck className="h-3.5 w-3.5" aria-hidden="true" />
            Background Video Shield
          </div>
          <h3>Visibility Simulator &amp; Signal Chain</h3>
          <p>Visibility events are intercepted, audio stays muted, and playback remains locked at authentic progress speeds while you work in other windows.</p>
        </div>
        <div className="flex items-center gap-2">
          <div className="flex rounded-md border border-[rgba(255,255,255,0.08)] bg-[#0A0A0A] p-0.5">
            <button
              type="button"
              onClick={() => setActiveMode("screenshot")}
              className={`rounded px-2.5 py-1 text-[10px] font-mono uppercase tracking-wider transition-colors ${
                activeMode === "screenshot"
                  ? "bg-[rgba(255,255,255,0.1)] text-[#FFFFFF]"
                  : "text-[#A3A3A3] hover:text-[#FFFFFF]"
              }`}
            >
              Desktop UI (v1.6.0)
            </button>
            <button
              type="button"
              onClick={() => setActiveMode("simulator")}
              className={`rounded px-2.5 py-1 text-[10px] font-mono uppercase tracking-wider transition-colors ${
                activeMode === "simulator"
                  ? "bg-[rgba(255,255,255,0.1)] text-[#FFFFFF]"
                  : "text-[#A3A3A3] hover:text-[#FFFFFF]"
              }`}
            >
              Visibility Simulator
            </button>
          </div>
        </div>
      </header>

      {activeMode === "screenshot" ? (
        <div className="space-y-3">
          <div className="relative overflow-hidden rounded-[8px] border border-[rgba(255,255,255,0.08)] bg-[#0A0A0A]">
            <img
              src="/preview/video-shield.webp"
              alt="LunarQuest v1.6.0 Video Shield and Playback Acceleration"
              className="h-auto w-full object-cover"
              loading="lazy"
            />
          </div>

          <div className="grid grid-cols-2 gap-2 sm:grid-cols-4 font-mono text-[9.5px]">
            <div className="rounded-[6px] border border-[rgba(255,255,255,0.08)] bg-[#0A0A0A] p-2.5">
              <span className="block uppercase text-[#737373]">Signal Method</span>
              <strong className="mt-1 block text-[13px] font-semibold text-[#FFFFFF]">Native HTML5 Events</strong>
            </div>
            <div className="rounded-[6px] border border-[rgba(255,255,255,0.08)] bg-[#0A0A0A] p-2.5">
              <span className="block uppercase text-[#737373]">Focus Interception</span>
              <strong className="mt-1 block text-[13px] font-semibold text-[#FFFFFF]">document.hidden Spoof</strong>
            </div>
            <div className="rounded-[6px] border border-[rgba(255,255,255,0.08)] bg-[#0A0A0A] p-2.5">
              <span className="block uppercase text-[#737373]">Audio Mode</span>
              <strong className="mt-1 block text-[13px] font-semibold text-[#FFFFFF]">Auto-Muted (0 dB)</strong>
            </div>
            <div className="rounded-[6px] border border-[rgba(255,255,255,0.08)] bg-[#0A0A0A] p-2.5">
              <span className="block uppercase text-[#737373]">Account Security</span>
              <strong className="mt-1 block text-[13px] font-semibold text-[#FFFFFF]">Zero Token Access</strong>
            </div>
          </div>
        </div>
      ) : (
        <>
          <div className="lq-video-layout">
        <div className="lq-video-preview-wrap">
          <div className="lq-video-preview" data-blurred={blurred} data-shield={shield}>
            <div className="lq-video-grid" aria-hidden="true" />
            <div className="lq-video-glow" aria-hidden="true" />
            <div className="lq-video-caption">
              <span>Quest film / 01</span>
              <strong>Mission briefing</strong>
            </div>
            <svg viewBox="0 0 520 300" className="lq-video-art" fill="none" aria-hidden="true">
              <circle cx="260" cy="150" r="98" stroke="rgba(255,255,255,.12)" strokeWidth="1" />
              <circle cx="260" cy="150" r="70" stroke="rgba(255,255,255,.18)" strokeWidth="1" />
              <circle cx="260" cy="150" r="42" stroke="rgba(255,255,255,.28)" strokeWidth="1" />
              <path d="M22 150h142M356 150h142M260 22v82M260 196v82" stroke="rgba(255,255,255,.16)" strokeWidth="1" />
              <path d="M296 128 226 158l70 30v-60Z" fill="rgba(255,255,255,.92)" />
            </svg>
            {blurred ? (
              <div className="lq-video-shield-state">
                <ShieldCheck className="h-4 w-4" aria-hidden="true" />
                {shield ? "Away-pause blocked" : "Playback paused"}
              </div>
            ) : null}
            <button
              type="button"
              className="lq-video-play"
              aria-label={playing ? "Pause preview" : "Play preview"}
              onClick={() => setPlaying((value) => !value)}
            >
              {playing ? <Pause className="h-4 w-4" /> : <Play className="ml-0.5 h-4 w-4 fill-current" />}
            </button>
            <div className="lq-video-controls">
              <div className="lq-video-times">
                <span>{formatTime(elapsed)} / {formatTime(DURATION)}</span>
                <span><VolumeX className="h-3 w-3" aria-hidden="true" /> Muted</span>
              </div>
              <div className="lq-video-progress" aria-hidden="true"><span style={{ width: `${progress}%` }} /></div>
            </div>
          </div>

          <div className="lq-video-toolbar">
            <button type="button" className="lq-secondary-btn" onClick={() => setBlurred((value) => !value)}>
              {blurred ? "Return focus" : "Simulate blur"}
            </button>
            <button type="button" className="lq-secondary-btn" onClick={() => setShield((value) => !value)}>
              {shield ? "Disable shield" : "Enable shield"}
            </button>
            <span className="lq-video-status" aria-live="polite">
              {blurred ? "Window unfocused" : "Window focused"} · {shield ? "shield intercepting" : "shield disabled"}
            </span>
          </div>
        </div>

        <div className="lq-video-side">
          <div className="lq-radar-card">
            <div className="lq-summary-label">Focus spoof radar</div>
            <div className="lq-radar-wrap">
              <svg
                viewBox="0 0 240 240"
                className="lq-radar"
                role="img"
                aria-label="Focus spoof radar: visibility, document focus, and media session all pinned to a stable 1.0× playback state."
              >
                <title>Focus spoof radar — visibility, focus and media state held stable</title>
                <circle cx="120" cy="120" r="102" />
                <circle cx="120" cy="120" r="76" />
                <circle cx="120" cy="120" r="50" />
                <circle cx="120" cy="120" r="24" />
                <path d="M120 18v34M120 188v34M18 120h34M188 120h34" />
                <g className="lq-radar-sweep">
                  <path d="M120 120 120 22" />
                  <path d="M120 120 190 58" />
                </g>
                <circle cx="158" cy="70" r="2.5" className="lq-radar-pip" />
                <circle cx="72" cy="150" r="2" className="lq-radar-pip" />
              </svg>
              <span className="lq-radar-center">1.0×</span>
            </div>
            <div className="lq-radar-labels">
              <span>focus</span>
              <span>visibility</span>
              <span>media</span>
            </div>
          </div>

          <div className="lq-signal-list">
            {[
              ["visibilitychange", shield ? "intercepted" : "native"],
              ["document.hidden", "false"],
              ["visibilityState", "visible"],
              ["playbackRate", "1.0×"],
              ["audio", "muted"],
            ].map(([label, value]) => (
              <div key={label} className="lq-signal-row">
                <span>{label}</span>
                <span>{value}</span>
                <span className="lq-status-dot" aria-hidden="true" />
              </div>
            ))}
          </div>
        </div>
      </div>

      <div className="lq-bookmarklet">
        <div className="lq-bookmarklet-copy">
          <div className="lq-feature-kicker"><Bookmark className="h-3.5 w-3.5" aria-hidden="true" /> Bookmarklet</div>
          <h4>Add it once. No dragging required.</h4>
          <p>
            Copy the bookmarklet URL, then create a bookmark by keyboard. It only intercepts visibility events and
            mutes audio.
          </p>
          <ol className="lq-bookmarklet-steps">
            <li>Activate <strong>Copy bookmarklet URL</strong> below.</li>
            <li>Open the bookmark manager with <kbd>⌘⌥B</kbd> (macOS) or <kbd>Ctrl+Shift+O</kbd> (Windows/Linux).</li>
            <li>Choose <strong>Add new bookmark</strong> and paste the copied <code>javascript:</code> URL into the URL field.</li>
            <li>Open the Discord quest page and activate the bookmark from the bookmarks bar.</li>
          </ol>
        </div>
        <div
          className="lq-bookmarklet-drop"
          data-pinned={pinned}
          onDragOver={(event) => event.preventDefault()}
          onDrop={(event) => {
            event.preventDefault();
            setPinned(true);
          }}
        >
          <span
            draggable
            onDragStart={(event) => {
              event.dataTransfer.setData("text/plain", BOOKMARKLET);
              event.dataTransfer.effectAllowed = "copy";
            }}
          >
            <GripVertical className="h-3.5 w-3.5" aria-hidden="true" />
            <Bookmark className="h-3.5 w-3.5" aria-hidden="true" />
            LunarQuest Video Shield
          </span>
          <button type="button" className="lq-secondary-btn" onClick={() => void copyBookmarklet()}>
            {copied ? <Check className="h-3.5 w-3.5" aria-hidden="true" /> : <Copy className="h-3.5 w-3.5" aria-hidden="true" />}
            {copied ? "Copied" : "Copy bookmarklet URL"}
          </button>
          <span className="sr-only" role="status" aria-live="polite">
            {copied ? "Bookmarklet URL copied to clipboard." : ""}
          </span>
        </div>
        <div className="lq-bookmarklet-foot">
          <span><Link2 className="h-3 w-3" aria-hidden="true" /> javascript: bookmarklet / local</span>
          <span>{pinned ? "Pinned / ready" : "Drop target"}</span>
        </div>
      </div>
      </>
      )}
    </div>
  );
};
