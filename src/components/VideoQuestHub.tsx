import React, { useState } from "react";
import { AlertTriangle, Bookmark, Check, Clock, Copy, Film, Globe, ShieldCheck } from "lucide-react";
import { usePlatform } from "../platform/PlatformProvider";
import { Button } from "./ui/Button";
import { Kbd } from "./ui/Kbd";

const SAFE_BOOKMARKLET =
  `javascript:(function(){try{Object.defineProperty(document,'hidden',{get:()=>false,configurable:true});Object.defineProperty(document,'visibilityState',{get:()=>'visible',configurable:true});Document.prototype.hasFocus=()=>true;window.addEventListener('visibilitychange',e=>e.stopImmediatePropagation(),true);window.addEventListener('blur',e=>e.stopImmediatePropagation(),true);HTMLMediaElement.prototype.pause=function(){return Promise.resolve();};}catch(e){}function m(){document.querySelectorAll('video').forEach(v=>{v.muted=true;v.playbackRate=1.0;if(v.paused)v.play().catch(()=>{});});document.querySelectorAll('div,p,span').forEach(el=>{if(el.textContent&&el.textContent.includes('We paused the video while you are away')){el.style.display='none';}});}m();setInterval(m,500);alert('LunarQuest Away-Shield active. Away-pause blocked, audio muted, tab focus spoofed.');})();`;

export const VideoQuestHub: React.FC = () => {
  const { actualOs } = usePlatform();
  const [copied, setCopied] = useState(false);

  const osLabel = actualOs === "macos" ? "macOS" : actualOs === "windows" ? "Windows" : "Linux";
  const bookmarkShortcut = actualOs === "macos" ? ["⌘", "⇧", "B"] : ["Ctrl", "Shift", "B"];

  const copyBookmarklet = async () => {
    try {
      await navigator.clipboard.writeText(SAFE_BOOKMARKLET);
      setCopied(true);
      window.setTimeout(() => setCopied(false), 2200);
    } catch {
      // Clipboard access can be denied by the webview.
    }
  };

  return (
    <div className="space-y-4">
      <header className="flex flex-col gap-4 border-b border-[var(--border-subtle)] pb-4 sm:flex-row sm:items-end sm:justify-between">
        <div>
          <div className="flex items-center gap-2">
            <span className="flex items-center gap-1.5 font-mono text-[9.5px] uppercase tracking-[0.1em] text-[var(--text-tertiary)]">
              <Film className="h-3.5 w-3.5" />
              Video quests
            </span>
            <span className="flex items-center gap-1 rounded border border-[var(--border-subtle)] px-1.5 py-0.5 font-mono text-[8.5px] uppercase text-[var(--success)]">
              <ShieldCheck className="h-3 w-3" />
              Muted playback
            </span>
          </div>
          <h1 className="mt-2 text-[20px] font-semibold tracking-tight text-[var(--text-primary)]">
            Background video quests
          </h1>
          <p className="mt-1 max-w-2xl text-[11px] leading-5 text-[var(--text-secondary)]">
            Discord pauses video quests when a tab loses focus. Keep playback honest at 1.0× while muted and use another
            window.
          </p>
        </div>
        <div className="flex shrink-0 items-center gap-2.5 rounded-[var(--control-radius)] border border-[var(--border-subtle)] bg-[var(--surface-raised)] px-3 py-2">
          <Clock className="h-4 w-4 text-[var(--text-tertiary)]" />
          <div>
            <div className="font-mono text-[8.5px] uppercase tracking-[0.1em] text-[var(--text-tertiary)]">Pacing</div>
            <div className="font-mono text-[10px] text-[var(--text-secondary)]">~2m 15s at 1.0×</div>
          </div>
        </div>
      </header>

      <div className="flex items-start gap-2.5 rounded-[var(--control-radius)] border border-[var(--border-subtle)] bg-[var(--surface-sunken)] p-3">
        <AlertTriangle className="mt-0.5 h-3.5 w-3.5 shrink-0 text-[var(--warning)]" />
        <p className="text-[10px] leading-5 text-[var(--text-secondary)]">
          Discord validates wall-clock playback time. Accelerating video or muting through page mutation can invalidate
          the quest. This setup keeps playback at normal speed and only spoofs tab visibility.
        </p>
      </div>

      <section className="overflow-hidden rounded-[var(--window-radius)] border border-[var(--border-subtle)] bg-[var(--surface-raised)]">
        <div className="flex flex-col gap-3 border-b border-[var(--border-subtle)] p-4 sm:flex-row sm:items-center sm:justify-between">
          <div className="flex items-start gap-3">
            <div className="flex h-8 w-8 shrink-0 items-center justify-center rounded-[var(--control-radius)] border border-[var(--border-subtle)] bg-[var(--surface-sunken)]">
              <Bookmark className="h-4 w-4 text-[var(--text-secondary)]" />
            </div>
            <div>
              <h2 className="text-[13px] font-semibold text-[var(--text-primary)]">Bookmarklet</h2>
              <p className="mt-0.5 text-[10px] text-[var(--text-tertiary)]">
                One click per video quest. No installation.
              </p>
            </div>
          </div>
          <Button
            variant="primary"
            icon={copied ? <Check className="h-3.5 w-3.5" /> : <Copy className="h-3.5 w-3.5" />}
            onClick={() => void copyBookmarklet()}
          >
            {copied ? "Copied" : "Copy bookmarklet"}
          </Button>
        </div>

        <div className="p-4">
          <div className="rounded-[var(--control-radius)] border border-[var(--border-subtle)] bg-[var(--surface-sunken)] p-3">
            <div className="section-label">Setup on {osLabel}</div>
            <ol className="mt-2 space-y-2 text-[10.5px] leading-5 text-[var(--text-secondary)]">
              <li className="flex gap-2">
                <span className="font-mono text-[var(--text-tertiary)]">01</span>
                <span>
                  Press <Kbd keys={bookmarkShortcut} /> in your browser to reveal the bookmarks bar.
                </span>
              </li>
              <li className="flex gap-2">
                <span className="font-mono text-[var(--text-tertiary)]">02</span>
                <span>Add a bookmark named LunarQuest Video Shield.</span>
              </li>
              <li className="flex gap-2">
                <span className="font-mono text-[var(--text-tertiary)]">03</span>
                <span>Paste the copied snippet into the URL field.</span>
              </li>
              <li className="flex gap-2">
                <span className="font-mono text-[var(--text-tertiary)]">04</span>
                <span>Click the bookmark once on any Discord video quest, then continue working.</span>
              </li>
            </ol>
          </div>
        </div>
      </section>

      <section className="overflow-hidden rounded-[var(--window-radius)] border border-[var(--border-subtle)] bg-[var(--surface-raised)]">
        <div className="flex items-start gap-3 border-b border-[var(--border-subtle)] p-4">
          <div className="flex h-8 w-8 shrink-0 items-center justify-center rounded-[var(--control-radius)] border border-[var(--border-subtle)] bg-[var(--surface-sunken)]">
            <Globe className="h-4 w-4 text-[var(--text-secondary)]" />
          </div>
          <div>
            <h2 className="text-[13px] font-semibold text-[var(--text-primary)]">Persistent extension</h2>
            <p className="mt-0.5 text-[10px] text-[var(--text-tertiary)]">
              Automatic on discord.com/quest-home in Chromium browsers.
            </p>
          </div>
        </div>

        <div className="grid grid-cols-1 gap-px bg-[var(--border-subtle)] md:grid-cols-3">
          {[
            ["01", "Open extensions", "Navigate to chrome://extensions and enable Developer mode."],
            ["02", "Load unpacked", "Select the lunarquest-extension folder packaged with the app."],
            ["03", "Play normally", "Quest videos stay active and muted without opening developer tools."],
          ].map(([step, title, detail]) => (
            <div key={step} className="bg-[var(--surface-raised)] p-4">
              <div className="font-mono text-[9px] uppercase tracking-[0.12em] text-[var(--text-tertiary)]">{step}</div>
              <div className="mt-2 text-[11px] font-medium text-[var(--text-primary)]">{title}</div>
              <p className="mt-1 text-[10px] leading-5 text-[var(--text-secondary)]">{detail}</p>
            </div>
          ))}
        </div>
      </section>
    </div>
  );
};
