import React, { useEffect, useState } from "react";
import { invoke } from "@tauri-apps/api/core";
import { revealItemInDir } from "@tauri-apps/plugin-opener";
import {
  AlertTriangle,
  BookOpen,
  Bookmark,
  Check,
  Clock,
  Copy,
  Download,
  Film,
  FolderOpen,
  Globe,
  GripVertical,
  Link2,
  Loader2,
  Pause,
  Play,
  Shield,
  ShieldCheck,
  VolumeX,
} from "lucide-react";
import { usePlatform } from "../platform/PlatformProvider";
import { toErrorMessage } from "../lib/errors";
import { Button } from "./ui/Button";
import { Kbd } from "./ui/Kbd";

const SAFE_BOOKMARKLET =
  `javascript:(function(){if(location.protocol!=='https:'||!/^([a-z0-9-]+\\.)?discord\\.com$/i.test(location.hostname))return;try{var K='__lq_shield_v3__';var P=HTMLMediaElement.prototype;function inQuest(v){try{return /quest/i.test(location.pathname)||!!(v&&v.closest&&v.closest('[role="dialog"]'));}catch(e){return false;}}if(!P.pause[K]){var orig=P.pause;var wrapped=function pause(){try{if(inQuest(this)){return Promise.resolve();}return orig.apply(this,arguments);}catch(e){return orig.apply(this,arguments);}};Object.defineProperty(wrapped,K,{value:true});P.pause=wrapped;}try{var D=Document.prototype;Object.defineProperty(D,'hidden',{get:function(){return false;},configurable:true,enumerable:true});Object.defineProperty(D,'visibilityState',{get:function(){return 'visible';},configurable:true,enumerable:true});D.hasFocus=function(){return true;};}catch(e){}function m(){document.querySelectorAll('video').forEach(function(v){if(!inQuest(v))return;v.muted=true;v.playbackRate=1.0;if(v.paused){var pr=v.play();if(pr&&pr.catch)pr.catch(function(){});}});document.querySelectorAll('div,p,span').forEach(function(el){if(el.textContent&&el.textContent.indexOf('We paused the video while you are away')!==-1){el.style.display='none';}});}m();var t=setInterval(m,500);P.pause[K+'t']=t;alert('LunarQuest Away-Shield active. Semantic selectors only: away-pause blocked on quests, audio muted, focus spoofed.');}catch(e){}})();`;

const DURATION = 135;

function formatTime(seconds: number): string {
  const minutes = Math.floor(seconds / 60).toString().padStart(2, "0");
  const rest = (seconds % 60).toString().padStart(2, "0");
  return `${minutes}:${rest}`;
}

interface VideoQuestHubProps {
  onOpenGuide?: () => void;
}

export const VideoQuestHub: React.FC<VideoQuestHubProps> = ({ onOpenGuide }) => {
  const { actualOs } = usePlatform();
  const [copied, setCopied] = useState(false);
  const [unfocused, setUnfocused] = useState(false);
  const [shieldEnabled, setShieldEnabled] = useState(true);
  const [playing, setPlaying] = useState(true);
  const [elapsed, setElapsed] = useState(108);
  const [dragOver, setDragOver] = useState(false);
  const [pinned, setPinned] = useState(false);
  const [exportState, setExportState] = useState<"idle" | "working" | "done" | "error">("idle");
  const [exportPath, setExportPath] = useState<string | null>(null);
  const [exportError, setExportError] = useState<string | null>(null);
  const [pathCopied, setPathCopied] = useState(false);

  const osLabel = actualOs === "macos" ? "macOS" : actualOs === "windows" ? "Windows" : "Linux";
  const bookmarkShortcut = actualOs === "macos" ? ["⌘", "⇧", "B"] : ["Ctrl", "Shift", "B"];
  const advancing = playing && (!unfocused || shieldEnabled);
  const progress = Math.min(100, (elapsed / DURATION) * 100);

  const downloadExtension = async () => {
    setExportState("working");
    setExportError(null);
    try {
      const path = await invoke<string>("export_extension_package");
      setExportPath(path);
      setExportState("done");
      try {
        await revealItemInDir(path);
      } catch {
        // Revealing is best-effort; the path is still shown for manual navigation.
      }
    } catch (error) {
      setExportState("error");
      setExportError(toErrorMessage(error));
    }
  };

  const copyExtensionPath = async () => {
    if (!exportPath) return;
    try {
      await navigator.clipboard.writeText(exportPath);
      setPathCopied(true);
      window.setTimeout(() => setPathCopied(false), 1800);
    } catch {
      // Clipboard access can be denied by the webview.
    }
  };

  useEffect(() => {
    if (!advancing) return;
    const interval = window.setInterval(() => {
      setElapsed((value) => Math.min(DURATION, value + 1));
    }, 1000);
    return () => window.clearInterval(interval);
  }, [advancing]);

  const copyBookmarklet = async () => {
    try {
      await navigator.clipboard.writeText(SAFE_BOOKMARKLET);
      setCopied(true);
      window.setTimeout(() => setCopied(false), 1800);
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
              Focus-safe playback
            </span>
          </div>
          <h1 className="mt-2 text-[20px] font-semibold tracking-[-0.025em] text-[var(--text-primary)]">
            Background video quests
          </h1>
          <p className="mt-1 max-w-2xl text-[11px] leading-5 text-[var(--text-secondary)]">
            Keep playback at an authentic 1.0× while the tab is unfocused. Visibility events are intercepted; media is
            never accelerated.
          </p>
        </div>
        <div className="flex shrink-0 flex-wrap items-center gap-2">
          {onOpenGuide && (
            <Button compact icon={<BookOpen className="h-3.5 w-3.5" />} onClick={onOpenGuide}>
              Visual setup guide
            </Button>
          )}
          <div className="flex items-center gap-2.5 rounded-[var(--control-radius)] border border-[var(--border-subtle)] bg-[var(--surface-raised)] px-3 py-2">
            <Clock className="h-4 w-4 text-[var(--text-tertiary)]" />
            <div>
              <div className="font-mono text-[8.5px] uppercase tracking-[0.1em] text-[var(--text-tertiary)]">Pacing</div>
              <div className="font-mono text-[10px] text-[var(--text-secondary)]">~2m 15s at 1.0×</div>
            </div>
          </div>
        </div>
      </header>

      {/* Signal interceptor schematic — bespoke vector topology of the away-shield. */}
      <section className="sig-interceptor surface-card overflow-hidden rounded-[var(--window-radius)]" data-spotlight>
        <div className="flex flex-wrap items-center justify-between gap-3 border-b border-[var(--border-subtle)] px-4 py-3">
          <div>
            <div className="section-label">Signal interceptor</div>
            <p className="mt-1 text-[10.5px] text-[var(--text-secondary)]">
              Away-pause, visibility, and audio signals are intercepted locally before they reach the quest validator.
            </p>
          </div>
          <span className="flex items-center gap-1.5 rounded-full border border-[var(--border-subtle)] bg-[var(--surface-sunken)] px-2 py-1 font-mono text-[8.5px] uppercase tracking-[0.08em] text-[var(--text-secondary)]">
            <span className="sig-node h-1.5 w-1.5 rounded-full bg-[var(--text-primary)]" />
            Live interception
          </span>
        </div>
        <div className="p-4">
          <svg
            viewBox="0 0 640 150"
            className="h-auto w-full text-[var(--text-secondary)]"
            fill="none"
            role="img"
            aria-label="Signal interceptor diagram: Discord tab to interceptor to quest validator to reward credit"
          >
            <defs>
              <marker id="sig-arrow" viewBox="0 0 8 8" refX="7" refY="4" markerWidth="7" markerHeight="7" orient="auto">
                <path d="M0 0 L8 4 L0 8 Z" fill="currentColor" fillOpacity="0.55" />
              </marker>
            </defs>

            <path
              d="M118 75 H218 M262 75 H362 M406 75 H506"
              stroke="currentColor"
              strokeOpacity="0.32"
              strokeWidth="1"
              markerEnd="url(#sig-arrow)"
              className="sig-flow"
            />

            {/* Node 1 — Discord tab */}
            <rect x="18" y="47" width="100" height="56" rx="7" stroke="currentColor" strokeOpacity="0.22" strokeWidth="1" fill="currentColor" fillOpacity="0.03" />
            <circle cx="40" cy="68" r="7" stroke="currentColor" strokeOpacity="0.45" strokeWidth="1" />
            <path d="M37 68 l3 2.5 4-5" stroke="currentColor" strokeWidth="1.2" strokeLinecap="round" strokeLinejoin="round" />
            <rect x="54" y="63" width="52" height="4" rx="2" fill="currentColor" fillOpacity="0.45" />
            <rect x="54" y="72" width="36" height="3" rx="1.5" fill="currentColor" fillOpacity="0.2" />
            <rect x="30" y="86" width="76" height="3" rx="1.5" fill="currentColor" fillOpacity="0.14" />
            <text x="68" y="118" textAnchor="middle" fill="currentColor" fillOpacity="0.55" fontSize="8" fontFamily="monospace" letterSpacing="1.2">
              DISCORD TAB
            </text>

            {/* Node 2 — interceptor */}
            <rect x="222" y="37" width="40" height="76" rx="7" stroke="currentColor" strokeOpacity="0.35" strokeWidth="1" fill="currentColor" fillOpacity="0.05" />
            <circle cx="242" cy="56" r="3.5" fill="currentColor" className="sig-node" />
            <circle cx="242" cy="75" r="3.5" fill="currentColor" className="sig-node" />
            <circle cx="242" cy="94" r="3.5" fill="currentColor" className="sig-node" />
            <text x="242" y="128" textAnchor="middle" fill="currentColor" fillOpacity="0.7" fontSize="8" fontFamily="monospace" letterSpacing="1.2">
              INTERCEPTOR
            </text>

            <path d="M138 34 C 160 22, 196 22, 218 34" stroke="currentColor" strokeOpacity="0.22" strokeWidth="0.8" strokeDasharray="2 3" />
            <path d="M266 34 C 296 20, 348 20, 378 34" stroke="currentColor" strokeOpacity="0.22" strokeWidth="0.8" strokeDasharray="2 3" />
            <text x="168" y="16" textAnchor="middle" fill="currentColor" fillOpacity="0.5" fontSize="7.5" fontFamily="monospace" letterSpacing="0.8">
              pause() blocked
            </text>
            <text x="322" y="16" textAnchor="middle" fill="currentColor" fillOpacity="0.5" fontSize="7.5" fontFamily="monospace" letterSpacing="0.8">
              hidden = false
            </text>

            {/* Node 3 — validator */}
            <rect x="366" y="47" width="40" height="56" rx="7" stroke="currentColor" strokeOpacity="0.3" strokeWidth="1" fill="currentColor" fillOpacity="0.04" />
            <path d="M386 62 v26 M379 81 l7 8 7-8" stroke="currentColor" strokeOpacity="0.8" strokeWidth="1.2" strokeLinecap="round" strokeLinejoin="round" />
            <text x="386" y="118" textAnchor="middle" fill="currentColor" fillOpacity="0.55" fontSize="8" fontFamily="monospace" letterSpacing="1.2">
              VALIDATOR
            </text>

            {/* Node 4 — reward credit */}
            <rect x="510" y="47" width="112" height="56" rx="7" stroke="currentColor" strokeOpacity="0.22" strokeWidth="1" fill="currentColor" fillOpacity="0.03" />
            <circle cx="534" cy="75" r="11" stroke="currentColor" strokeOpacity="0.5" strokeWidth="1" />
            <path d="M529 75 l3.5 3.5 6.5-7" stroke="currentColor" strokeWidth="1.3" strokeLinecap="round" strokeLinejoin="round" />
            <rect x="554" y="66" width="52" height="4" rx="2" fill="currentColor" fillOpacity="0.45" />
            <rect x="554" y="76" width="34" height="3" rx="1.5" fill="currentColor" fillOpacity="0.2" />
            <text x="566" y="118" textAnchor="middle" fill="currentColor" fillOpacity="0.55" fontSize="8" fontFamily="monospace" letterSpacing="1.2">
              CREDIT 100%
            </text>
          </svg>
          <div className="mt-3 flex flex-wrap items-center gap-x-5 gap-y-1.5 font-mono text-[8.5px] uppercase tracking-[0.08em] text-[var(--text-tertiary)]">
            <span className="flex items-center gap-1.5">
              <span className="h-1.5 w-1.5 rounded-full bg-[var(--text-primary)]" />
              pause intercepted
            </span>
            <span className="flex items-center gap-1.5">
              <span className="h-1.5 w-1.5 rounded-full bg-[var(--text-primary)]" />
              visibility spoofed
            </span>
            <span className="flex items-center gap-1.5">
              <span className="h-1.5 w-1.5 rounded-full bg-[var(--text-primary)]" />
              audio muted
            </span>
            <span className="flex items-center gap-1.5">
              <span className="h-1.5 w-1.5 rounded-full border border-[var(--border-strong)]" />
              playback 1.0x untouched
            </span>
          </div>
        </div>
      </section>

      <section className="surface-card overflow-hidden rounded-[var(--window-radius)]" data-spotlight>
        <div className="flex flex-wrap items-center justify-between gap-3 border-b border-[var(--border-subtle)] px-4 py-3">
          <div>
            <div className="section-label">Visibility simulator</div>
            <div className="mt-1 flex items-center gap-2 text-[11px] text-[var(--text-secondary)]">
              <span className={`h-1.5 w-1.5 rounded-full ${advancing ? "live-dot bg-[var(--success)]" : "bg-[var(--warning)]"}`} />
              <span aria-live="polite">
                {unfocused ? "Window unfocused" : "Window focused"} /{" "}
                {shieldEnabled ? "shield intercepting" : "shield disabled"}
              </span>
            </div>
          </div>
          <div className="flex flex-wrap items-center gap-1.5">
            <Button
              compact
              variant={unfocused ? "primary" : "secondary"}
              icon={unfocused ? <ShieldCheck className="h-3.5 w-3.5" /> : <Shield className="h-3.5 w-3.5" />}
              onClick={() => setUnfocused((value) => !value)}
            >
              {unfocused ? "Return focus" : "Simulate blur"}
            </Button>
            <Button
              compact
              variant="ghost"
              icon={<ShieldCheck className="h-3.5 w-3.5" />}
              onClick={() => setShieldEnabled((value) => !value)}
            >
              {shieldEnabled ? "Disable shield" : "Enable shield"}
            </Button>
          </div>
        </div>

        <div className="grid gap-0 lg:grid-cols-[1.3fr_0.7fr]">
          <div className="border-b border-[var(--border-subtle)] p-4 lg:border-b-0 lg:border-r">
            <div
              className={`relative h-[250px] overflow-hidden rounded-[var(--control-radius)] border transition-all ${
                unfocused ? "border-[var(--border-strong)]" : "border-[var(--border-subtle)]"
              } bg-[#09090b]`}
            >
              <div className="absolute inset-0 structural-grid-wide opacity-35" />
              <div className="absolute inset-0 bg-[radial-gradient(circle_at_50%_48%,rgba(255,255,255,0.1),transparent_46%)]" />
              <div className="absolute left-3 top-3">
                <div className="font-mono text-[8px] uppercase tracking-[0.12em] text-[var(--text-tertiary)]">
                  Campaign film / 01
                </div>
                <div className="mt-1 text-[12px] font-medium text-[var(--text-primary)]">Mission briefing</div>
              </div>
              {unfocused && (
                <div className="absolute inset-0 flex items-center justify-center bg-black/35 backdrop-blur-[1px]">
                  <div className="flex items-center gap-2 rounded-full border border-white/20 bg-black/60 px-3 py-1.5 font-mono text-[8px] uppercase tracking-[0.1em] text-white/80">
                    <ShieldCheck className="h-3 w-3" />
                    {shieldEnabled ? "Away pause blocked" : "Playback paused"}
                  </div>
                </div>
              )}
              <svg viewBox="0 0 240 150" className="absolute inset-0 h-full w-full opacity-55" fill="none" aria-hidden="true">
                <circle cx="120" cy="78" r="49" stroke="rgba(255,255,255,0.13)" strokeWidth="0.8" />
                <circle cx="120" cy="78" r="35" stroke="rgba(255,255,255,0.2)" strokeWidth="0.8" />
                <circle cx="120" cy="78" r="21" stroke="rgba(255,255,255,0.34)" strokeWidth="0.8" />
                <path d="M10 78h69M161 78h69M120 16v31M120 109v30" stroke="rgba(255,255,255,0.18)" strokeWidth="0.8" />
                <path d="M145 63 111 78l34 15V63Z" fill="white" fillOpacity="0.95" />
              </svg>
              <button
                type="button"
                aria-label={playing ? "Pause preview" : "Play preview"}
                onClick={() => setPlaying((value) => !value)}
                className="absolute left-1/2 top-1/2 flex h-9 w-9 -translate-x-1/2 -translate-y-1/2 items-center justify-center rounded-full border border-white/25 bg-black/55 text-white/85 backdrop-blur-sm transition-transform hover:scale-105 active:scale-95"
              >
                {playing ? <Pause className="h-3.5 w-3.5" /> : <Play className="ml-0.5 h-3.5 w-3.5 fill-current" />}
              </button>
              <div className="absolute bottom-2.5 left-3 right-3">
                <div className="mb-1 flex items-center justify-between font-mono text-[8px] text-[var(--text-tertiary)]">
                  <span>
                    {formatTime(elapsed)} / {formatTime(DURATION)}
                  </span>
                  <span className="flex items-center gap-1 text-white/70">
                    <VolumeX className="h-2.5 w-2.5" />
                    Muted
                  </span>
                </div>
                <div className="h-[3px] overflow-hidden rounded-full bg-white/10">
                  <div className="h-full rounded-full bg-white transition-[width] duration-500" style={{ width: `${progress}%` }} />
                </div>
              </div>
            </div>
            <div className="mt-2 flex items-center justify-between rounded-[var(--control-radius)] border border-[var(--border-subtle)] bg-[var(--surface-sunken)] px-2.5 py-2 font-mono text-[9px] text-[var(--text-tertiary)]">
              <span>{advancing ? "Playback advancing at 1.0×" : "Playback held"}</span>
              <span>{unfocused ? "document.hidden → false" : "document.hidden → native"}</span>
            </div>
          </div>

          <div className="space-y-2 p-4">
            <div className="section-label">Signal chain</div>
            {[
              ["visibilitychange", shieldEnabled ? "intercepted" : "native", shieldEnabled],
              ["Document.hidden", shieldEnabled ? "forced false" : "true when blurred", shieldEnabled],
              ["HTMLMediaElement.pause", shieldEnabled ? "guarded" : "allowed", shieldEnabled],
              ["playbackRate", "locked at 1.0×", true],
              ["audio", "muted", true],
            ].map(([label, value, ok]) => (
              <div
                key={label as string}
                className="flex items-center justify-between gap-3 rounded-[var(--control-radius)] border border-[var(--border-subtle)] bg-[var(--surface-sunken)] px-2.5 py-2"
              >
                <div className="min-w-0">
                  <div className="truncate font-mono text-[9px] text-[var(--text-secondary)]">{label}</div>
                  <div className="mt-0.5 truncate font-mono text-[8px] text-[var(--text-tertiary)]">{value}</div>
                </div>
                <span className={`h-1.5 w-1.5 shrink-0 rounded-full ${ok ? "bg-[var(--success)]" : "bg-[var(--warning)]"}`} />
              </div>
            ))}
            <div className="rounded-[var(--control-radius)] border border-dashed border-[var(--border-strong)] p-2.5 text-[9px] leading-5 text-[var(--text-tertiary)]">
              Discord validates wall-clock time. Fast-forwarding can invalidate the quest, so playback stays at 1.0×.
            </div>
          </div>
        </div>
      </section>

      <div className="flex items-start gap-2.5 rounded-[var(--control-radius)] border border-[var(--border-subtle)] bg-[var(--surface-sunken)] p-3">
        <AlertTriangle className="mt-0.5 h-3.5 w-3.5 shrink-0 text-[var(--warning)]" />
        <p className="text-[10px] leading-5 text-[var(--text-secondary)]">
          The shield only intercepts visibility events and mutes audio. It does not alter Discord request payloads or
          timestamps.
        </p>
      </div>

      <section className="surface-card overflow-hidden rounded-[var(--window-radius)]" data-spotlight>
        <div className="flex flex-col gap-3 border-b border-[var(--border-subtle)] p-4 sm:flex-row sm:items-center sm:justify-between">
          <div className="flex items-start gap-3">
            <div className="flex h-8 w-8 shrink-0 items-center justify-center rounded-[var(--control-radius)] border border-[var(--border-subtle)] bg-[var(--surface-sunken)]">
              <Bookmark className="h-4 w-4 text-[var(--text-secondary)]" />
            </div>
            <div>
              <h2 className="text-[13px] font-semibold text-[var(--text-primary)]">Bookmarklet</h2>
              <p className="mt-0.5 text-[10px] text-[var(--text-tertiary)]">
                Copy the URL, then create the bookmark by keyboard — dragging is optional, never required.
              </p>
            </div>
          </div>
          <Button
            variant="primary"
            icon={copied ? <Check className="h-3.5 w-3.5" /> : <Copy className="h-3.5 w-3.5" />}
            onClick={() => void copyBookmarklet()}
          >
            {copied ? "Copied" : "Copy bookmarklet URL"}
          </Button>
          <span className="sr-only" role="status" aria-live="polite">
            {copied ? "Bookmarklet URL copied to clipboard." : ""}
          </span>
        </div>

        <div className="p-4">
          <div
            onDragOver={(event) => {
              event.preventDefault();
              setDragOver(true);
            }}
            onDragLeave={() => setDragOver(false)}
            onDrop={(event) => {
              event.preventDefault();
              setDragOver(false);
              setPinned(true);
            }}
            className={`rounded-[var(--control-radius)] border border-dashed p-3 transition-colors ${
              dragOver
                ? "border-[var(--accent)] bg-[color-mix(in_srgb,var(--accent)_6%,transparent)]"
                : "border-[var(--border-strong)] bg-[var(--surface-sunken)]"
            }`}
          >
            <div className="mb-2 flex items-center justify-between font-mono text-[8px] uppercase tracking-[0.09em] text-[var(--text-tertiary)]">
              <span>Bookmarks bar</span>
              <span>{pinned ? "Pinned / ready" : "Drop target"}</span>
            </div>
            <div className="flex flex-wrap items-center gap-2">
              <div
                draggable
                onDragStart={(event) => {
                  event.dataTransfer.setData("text/plain", SAFE_BOOKMARKLET);
                  event.dataTransfer.effectAllowed = "copy";
                }}
                className="flex cursor-grab items-center gap-2 rounded-full border border-[var(--border-strong)] bg-[var(--surface-raised)] py-1 pl-1 pr-3 text-[10px] text-[var(--text-primary)] shadow-[inset_0_1px_0_var(--hairline-highlight)] active:cursor-grabbing"
              >
                <span className="flex h-6 w-6 items-center justify-center rounded-full bg-[var(--surface-sunken)] text-[var(--text-secondary)]">
                  <GripVertical className="h-3 w-3" />
                </span>
                <Bookmark className="h-3 w-3 text-[var(--text-tertiary)]" />
                LunarQuest Video Shield
              </div>
              <span className="flex items-center gap-1 font-mono text-[8px] text-[var(--text-tertiary)]">
                <Link2 className="h-3 w-3" />
                javascript: bookmarklet / local
              </span>
            </div>
          </div>

          <div className="mt-3 grid gap-2 sm:grid-cols-2">
            <div className="rounded-[var(--control-radius)] border border-[var(--border-subtle)] bg-[var(--surface-sunken)] p-3">
              <div className="section-label">Setup on {osLabel}</div>
              <ol className="mt-2 space-y-1.5 text-[10px] leading-5 text-[var(--text-secondary)]">
                <li>
                  01. Press <Kbd keys={bookmarkShortcut} /> to show the bookmarks bar.
                </li>
                <li>
                  02. Choose <strong className="font-medium text-[var(--text-primary)]">Copy bookmarklet URL</strong>{" "}
                  above, then add a bookmark (browser menu → Bookmarks → Add bookmark) and paste the{" "}
                  <code className="font-mono text-[9.5px]">javascript:</code> URL into its URL field.
                </li>
                <li>03. Open the Discord quest video and activate the bookmark once.</li>
              </ol>
              <p className="mt-2 text-[9px] leading-4 text-[var(--text-tertiary)]">
                Dragging the chip into the bar is a shortcut, not a requirement — every step above works with
                keyboard only.
              </p>
            </div>
            <div className="rounded-[var(--control-radius)] border border-[var(--border-subtle)] bg-[var(--surface-sunken)] p-3">
              <div className="section-label">Result</div>
              <p className="mt-2 text-[10px] leading-5 text-[var(--text-secondary)]">
                Audio stays muted, away-pause is blocked, and the tab continues at 1.0× while you use another window.
              </p>
            </div>
          </div>
        </div>
      </section>

      <section className="surface-card overflow-hidden rounded-[var(--window-radius)]" data-spotlight>
        <div className="flex flex-col gap-3 border-b border-[var(--border-subtle)] p-4 sm:flex-row sm:items-start sm:justify-between">
          <div className="flex items-start gap-3">
            <div className="flex h-8 w-8 shrink-0 items-center justify-center rounded-[var(--control-radius)] border border-[var(--border-subtle)] bg-[var(--surface-sunken)]">
              <Globe className="h-4 w-4 text-[var(--text-secondary)]" />
            </div>
            <div>
              <h2 className="text-[13px] font-semibold text-[var(--text-primary)]">Browser extension (bundled)</h2>
              <p className="mt-0.5 text-[10px] text-[var(--text-tertiary)]">
                The full MV3 extension is embedded in this installer and exported locally — it keeps working if the
                website disappears.
              </p>
            </div>
          </div>
          <Button
            variant="primary"
            icon={
              exportState === "working" ? (
                <Loader2 className="h-3.5 w-3.5 animate-spin" />
              ) : (
                <Download className="h-3.5 w-3.5" />
              )
            }
            disabled={exportState === "working"}
            onClick={() => void downloadExtension()}
          >
            {exportState === "working"
              ? "Preparing"
              : exportState === "done"
                ? "Export again"
                : "Export extension folder"}
          </Button>
        </div>

        <div className="space-y-3 p-4">
          {exportState === "done" && exportPath && (
            <div className="rounded-[var(--control-radius)] border border-[var(--border-subtle)] bg-[var(--surface-sunken)] p-3">
              <div className="section-label">Saved to</div>
              <div
                className="mt-1 truncate font-mono text-[10px] text-[var(--text-secondary)] select-text"
                title={exportPath}
              >
                {exportPath}
              </div>
              <div className="mt-2 flex flex-wrap gap-1.5">
                <Button
                  compact
                  variant="secondary"
                  icon={<FolderOpen className="h-3.5 w-3.5" />}
                  onClick={() => void revealItemInDir(exportPath).catch(() => undefined)}
                >
                  Show in folder
                </Button>
                <Button
                  compact
                  variant="ghost"
                  icon={pathCopied ? <Check className="h-3.5 w-3.5" /> : <Copy className="h-3.5 w-3.5" />}
                  onClick={() => void copyExtensionPath()}
                >
                  {pathCopied ? "Copied" : "Copy path"}
                </Button>
              </div>
            </div>
          )}

          {exportState === "error" && (
            <div className="flex items-start gap-2.5 rounded-[var(--control-radius)] border border-[color-mix(in_srgb,var(--warning)_35%,var(--border-subtle))] bg-[color-mix(in_srgb,var(--warning)_6%,var(--surface-raised))] p-3 text-[10.5px] leading-5 text-[var(--text-secondary)]">
              <AlertTriangle className="mt-0.5 h-3.5 w-3.5 shrink-0 text-[var(--warning)]" />
              <span>
                Could not prepare the extension: {exportError ?? "unknown error"}. You can still load it from the
                app's installation folder.
              </span>
            </div>
          )}

          <div className="rounded-[var(--control-radius)] border border-[var(--border-subtle)] bg-[var(--surface-sunken)] p-3">
            <div className="section-label">How the sequence runs</div>
            <ol className="mt-2 space-y-1.5 text-[10px] leading-5 text-[var(--text-secondary)]">
              <li>
                <span className="font-mono text-[var(--text-tertiary)]">01.</span> Press{" "}
                <strong className="font-medium text-[var(--text-primary)]">Watch</strong> on a video quest. It plays
                muted at 1.0× in the background.
              </li>
              <li>
                <span className="font-mono text-[var(--text-tertiary)]">02.</span> At 100% LunarQuest dismisses the card
                and immediately starts the next video quest.
              </li>
              <li>
                <span className="font-mono text-[var(--text-tertiary)]">03.</span> It repeats one after another, then
                stops once no video quests remain.
              </li>
            </ol>
            <p className="mt-2 text-[9.5px] leading-5 text-[var(--text-tertiary)]">
              Toggle auto-advance or manual claim in the extension popup. Playback stays at 1.0× because Discord
              validates real elapsed time.
            </p>
          </div>

          <div className="extension-grid grid grid-cols-1 gap-2 md:grid-cols-3 md:gap-3">
            {[
              [
                "01",
                "Download",
                "Press Download extension; the unpacked folder is placed in your Downloads.",
              ],
              [
                "02",
                "Load unpacked",
                "Open chrome://extensions, enable Developer mode, and select the LunarQuest-Extension folder.",
              ],
              [
                "03",
                "Press Watch",
                "Open discord.com/quest-home and start any video quest. LunarQuest handles the rest.",
              ],
            ].map(([step, title, detail]) => (
              <div
                key={step}
                className="extension-step relative z-10 rounded-[var(--control-radius)] border border-[var(--border-subtle)] bg-[var(--surface-raised)] p-3.5"
              >
                <span className="flex h-7 w-7 items-center justify-center rounded-full border border-[var(--border-strong)] bg-[var(--surface-sunken)] font-mono text-[9px] text-[var(--text-primary)]">
                  {step}
                </span>
                <div className="mt-2 text-[11px] font-medium text-[var(--text-primary)]">{title}</div>
                <p className="mt-1 text-[10px] leading-5 text-[var(--text-secondary)]">{detail}</p>
              </div>
            ))}
          </div>
        </div>
      </section>
    </div>
  );
};
