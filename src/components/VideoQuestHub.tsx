import React, { useState } from "react";
import { invoke } from "@tauri-apps/api/core";
import { isFeatureDisabled } from "../lib/compliance";
import { revealItemInDir } from "@tauri-apps/plugin-opener";
import {
  AlertTriangle,
  BookOpen,
  Check,
  Clock,
  Copy,
  Download,
  Eye,
  Film,
  FolderOpen,
  Gauge,
  Globe,
  Loader2,
  MonitorPlay,
  Play,
  Puzzle,
  ShieldCheck,
  VolumeX,
} from "lucide-react";
import { toErrorMessage } from "../lib/errors";
import { Button } from "./ui/Button";

interface VideoQuestHubProps {
  onOpenGuide?: () => void;
}

/** Honest capability list — every row reflects behaviour the bundled extension actually performs. */
const CAPABILITIES: Array<{ label: string; detail: string; icon: typeof Eye }> = [
  { label: "Focus stability", detail: "document.hidden / visibilityState remain visible", icon: Eye },
  { label: "Audio", detail: "quest videos are muted", icon: VolumeX },
  { label: "Pacing", detail: "playbackRate locked at 1.0x (never accelerated)", icon: Gauge },
  { label: "Background", detail: "resumes playback if Discord pauses on blur", icon: MonitorPlay },
  { label: "Low quality", detail: "player capped at 360px; Discord controls the stream", icon: Film },
];

export const VideoQuestHub: React.FC<VideoQuestHubProps> = ({ onOpenGuide }) => {
  const [exportState, setExportState] = useState<"idle" | "working" | "done" | "error">("idle");
  const [exportPath, setExportPath] = useState<string | null>(null);
  const [exportError, setExportError] = useState<string | null>(null);
  const [pathCopied, setPathCopied] = useState(false);

  const downloadExtension = async () => {
    if (isFeatureDisabled("extension")) {
      setExportState("error");
      setExportError("The extension is unavailable under the current compliance manifest.");
      return;
    }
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
          <h1 className="mt-2 text-[23px] font-semibold tracking-[-0.03em] text-[var(--text-primary)]">
            Background video quests
          </h1>
          <p className="mt-1 max-w-2xl text-[11px] leading-5 text-[var(--text-secondary)]">
            Keep playback running while the tab is unfocused. The bundled MV3 extension stabilizes
            visibility state, mutes audio, pins playback to 1.0x, and caps the player size. Claiming
            and moving to the next quest are manual.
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
              <div className="font-mono text-[10px] text-[var(--text-secondary)]">1.0× · muted</div>
            </div>
          </div>
        </div>
      </header>

      <section className="surface-card overflow-hidden rounded-[var(--window-radius)]" data-spotlight>
        <div className="flex flex-wrap items-center justify-between gap-3 border-b border-[var(--border-subtle)] px-4 py-3">
          <div>
            <div className="section-label">What the extension does</div>
            <p className="mt-1 text-[10.5px] text-[var(--text-secondary)]">
              Only visibility events and audio are touched. Playback stays at 1.0× because Discord
              validates real elapsed time.
            </p>
          </div>
          <span className="flex items-center gap-1.5 rounded-full border border-[var(--border-subtle)] bg-[var(--surface-sunken)] px-2 py-1 font-mono text-[8.5px] uppercase tracking-[0.08em] text-[var(--text-secondary)]">
            <span className="h-1.5 w-1.5 rounded-full bg-[var(--success)]" />
            Local only
          </span>
        </div>
        <div className="grid gap-2 p-4 sm:grid-cols-2 lg:grid-cols-3">
          {CAPABILITIES.map((capability) => {
            const Icon = capability.icon;
            return (
              <div
                key={capability.label}
                className="rounded-[var(--control-radius)] border border-[var(--border-subtle)] bg-[var(--surface-sunken)] px-3 py-3"
              >
                <div className="flex items-center gap-2.5">
                  <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-[8px] border border-[var(--border-subtle)] bg-[var(--surface-raised)] text-[var(--accent)]">
                    <Icon className="h-4 w-4" />
                  </span>
                  <div className="font-mono text-[9px] uppercase tracking-[0.06em] text-[var(--text-secondary)]">
                    {capability.label}
                  </div>
                </div>
                <div className="mt-2 text-[10px] leading-5 text-[var(--text-tertiary)] orbit-visual-extra">{capability.detail}</div>
              </div>
            );
          })}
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
                The full MV3 extension is embedded in this installer and exported locally — it keeps
                working if the website disappears.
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
                Could not prepare the extension: {exportError ?? "unknown error"}. You can still load it
                from the app's installation folder.
              </span>
            </div>
          )}

          <div className="rounded-[var(--control-radius)] border border-[var(--border-subtle)] bg-[var(--surface-sunken)] p-3 orbit-visual-extra">
            <div className="section-label">How it works</div>
            <ol className="mt-2 space-y-1.5 text-[10px] leading-5 text-[var(--text-secondary)]">
              <li>
                <span className="font-mono text-[var(--text-tertiary)]">01.</span> Press{" "}
                <strong className="font-medium text-[var(--text-primary)]">Watch</strong> on a video quest.
                It plays muted at 1.0x.
              </li>
              <li>
                <span className="font-mono text-[var(--text-tertiary)]">02.</span> Keep the tab
                unfocused. Playback continues in the background until the video ends.
              </li>
              <li>
                <span className="font-mono text-[var(--text-tertiary)]">03.</span> Claim the reward and
                open the next quest yourself. The extension never clicks or advances.
              </li>
            </ol>
            <p className="mt-2 text-[9.5px] leading-5 text-[var(--text-tertiary)]">
              Mute and player-size settings live in the extension popup. Playback stays at 1.0x because
              Discord validates real elapsed time.
            </p>
          </div>

          <div className="extension-grid grid grid-cols-1 gap-2 md:grid-cols-3 md:gap-3">
            {[
              { step: "01", title: "Export", detail: "Press Export extension folder; the unpacked folder is placed in your Downloads.", icon: Download },
              { step: "02", title: "Load unpacked", detail: "Open chrome://extensions, enable Developer mode, and select the LunarQuest-Extension folder.", icon: Puzzle },
              { step: "03", title: "Press Watch", detail: "Open discord.com/quest-home and start any video quest. Playback continues in the background; claim the reward manually.", icon: Play },
            ].map(({ step, title, detail, icon: Icon }) => (
              <div
                key={step}
                className="extension-step relative z-10 rounded-[var(--control-radius)] border border-[var(--border-subtle)] bg-[var(--surface-raised)] p-3.5"
              >
                <div className="flex items-center justify-between">
                  <span className="flex h-9 w-9 items-center justify-center rounded-[10px] border border-[var(--border-subtle)] bg-[var(--surface-sunken)] text-[var(--accent)]">
                    <Icon className="h-4 w-4" />
                  </span>
                  <span className="font-mono text-[9px] text-[var(--text-tertiary)]">{step}</span>
                </div>
                <div className="mt-3 text-[11px] font-medium text-[var(--text-primary)]">{title}</div>
                <p className="mt-1 text-[10px] leading-5 text-[var(--text-secondary)] orbit-visual-extra">{detail}</p>
              </div>
            ))}
          </div>
        </div>
      </section>

      <div className="flex items-start gap-2.5 rounded-[var(--control-radius)] border border-[var(--border-subtle)] bg-[var(--surface-sunken)] p-3 orbit-visual-extra">
        <VolumeX className="mt-0.5 h-3.5 w-3.5 shrink-0 text-[var(--text-tertiary)]" />
        <p className="text-[10px] leading-5 text-[var(--text-secondary)]">
          The shield never alters Discord request payloads or timestamps and makes no network calls.
          No credentials or cookies are read.
        </p>
      </div>
    </div>
  );
};
