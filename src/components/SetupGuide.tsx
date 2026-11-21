import React, { useMemo, useState } from "react";
import {
  ArrowRight,
  BookOpen,
  Check,
  CheckCircle2,
  ChevronRight,
  Copy,
  Download,
  Film,
  FolderOpen,
  Gamepad2,
  Globe,
  Keyboard,
  Monitor,
  MousePointerClick,
  Play,
  Puzzle,
  ShieldCheck,
  Square,
  Timer,
  VolumeX,
} from "lucide-react";
import { usePlatform } from "../platform/PlatformProvider";
import { Button } from "./ui/Button";
import { SegmentedControl } from "./ui/SegmentedControl";

type GuideMethod = "desktop" | "video" | "bookmarklet";

type VisualKind =
  | "catalog"
  | "target"
  | "running"
  | "complete"
  | "folder"
  | "extensions"
  | "discord"
  | "watch"
  | "progress"
  | "auto"
  | "bookmarklet-copy"
  | "bookmark";

interface GuideStep {
  title: string;
  detail: string;
  visual: VisualKind;
}

const METHOD_STEPS: Record<GuideMethod, GuideStep[]> = {
  desktop: [
    {
      title: "Pick a live quest",
      detail:
        "Open Quests. Live campaigns show their reward and exact expiry. Ending Soon campaigns are highlighted inside the final 72 hours.",
      visual: "catalog",
    },
    {
      title: "Choose the launch target",
      detail:
        "Use Auto for the verified game executable, pick another manifest executable, or choose Direct Discord IPC when the game is anti-cheat protected.",
      visual: "target",
    },
    {
      title: "Start and wait",
      detail:
        "Press Start quest. LunarQuest starts the native runner, keeps the session alive, and shows a live timer with tabular progress.",
      visual: "running",
    },
    {
      title: "Claim and move on",
      detail:
        "At 15:00 the card becomes Ready to claim. Claim the reward in Discord, then start the next quest or queue several at once.",
      visual: "complete",
    },
  ],
  video: [
    {
      title: "Export the extension",
      detail:
        "Open Video Quests and press Export extension folder. The bundled MV3 extension is unpacked into your Downloads folder.",
      visual: "folder",
    },
    {
      title: "Load it in Chrome",
      detail:
        "Open chrome://extensions, enable Developer mode, choose Load unpacked, and select the exported LunarQuest extension folder.",
      visual: "extensions",
    },
    {
      title: "Open a video quest",
      detail:
        "Go to Discord Quests and choose a Watch Video campaign. Desktop play quests still use the Quests view instead.",
      visual: "discord",
    },
    {
      title: "Press Watch",
      detail:
        "Start the video once. The extension keeps playback at 1.0x, mutes audio, and blocks Discord's away-pause while the tab is in the background.",
      visual: "watch",
    },
    {
      title: "Let the sequence run",
      detail:
        "Keep the Discord tab open and let the timer reach the quest target. You can keep using other windows while it runs.",
      visual: "progress",
    },
    {
      title: "Claim or auto-advance",
      detail:
        "When the quest completes, claim the reward or let the extension move to the next video quest automatically.",
      visual: "auto",
    },
  ],
  bookmarklet: [
    {
      title: "Copy the away-shield bookmarklet",
      detail:
        "The Video Quests page includes a copy-ready bookmarklet for browsers where unpacked extensions are unavailable.",
      visual: "bookmarklet-copy",
    },
    {
      title: "Add it to your bookmarks bar",
      detail:
        "Create a new bookmark and paste the copied code as its URL. Name it something obvious like LQ Shield.",
      visual: "bookmark",
    },
    {
      title: "Run it before Watch",
      detail:
        "Open the Discord video quest, click the bookmark once, then press Watch. The shield stays active for that tab.",
      visual: "watch",
    },
    {
      title: "Keep the tab in the background",
      detail:
        "The shield keeps focus events and away-pause from stopping playback. Leave Discord open until the timer completes.",
      visual: "progress",
    },
  ],
};

const METHOD_OPTIONS = [
  { value: "desktop" as const, label: "Desktop quests", icon: <Monitor className="h-3 w-3" /> },
  { value: "video" as const, label: "Video + extension", icon: <Puzzle className="h-3 w-3" /> },
  { value: "bookmarklet" as const, label: "Bookmarklet", icon: <BookOpen className="h-3 w-3" /> },
];

const MockFrame: React.FC<{ label: string; children: React.ReactNode }> = ({ label, children }) => (
  <div className="overflow-hidden rounded-[var(--window-radius)] border border-[var(--border-strong)] bg-[var(--surface-raised)] shadow-[0_18px_40px_rgba(0,0,0,0.22)]">
    <div className="flex items-center gap-1.5 border-b border-[var(--border-subtle)] bg-[var(--surface-sunken)] px-3 py-2">
      <span className="h-1.5 w-1.5 rounded-full bg-[var(--border-strong)]" />
      <span className="h-1.5 w-1.5 rounded-full bg-[var(--border-strong)]" />
      <span className="h-1.5 w-1.5 rounded-full bg-[var(--border-strong)]" />
      <span className="ml-2 truncate font-mono text-[8px] uppercase tracking-[0.1em] text-[var(--text-tertiary)]">
        {label}
      </span>
    </div>
    <div className="space-y-2 p-3">{children}</div>
  </div>
);

const MockPrimary: React.FC<{ icon: React.ReactNode; children: React.ReactNode }> = ({ icon, children }) => (
  <span className="flex h-7 items-center justify-center gap-1.5 rounded-[var(--control-radius)] border border-[var(--text-primary)] bg-[var(--text-primary)] px-2 font-mono text-[8.5px] uppercase tracking-[0.06em] text-[var(--text-inverted)]">
    {icon}
    {children}
  </span>
);

const MockSecondary: React.FC<{ icon?: React.ReactNode; children: React.ReactNode }> = ({ icon, children }) => (
  <span className="flex h-7 items-center justify-center gap-1.5 rounded-[var(--control-radius)] border border-[var(--border-strong)] bg-[var(--surface-raised)] px-2 font-mono text-[8.5px] uppercase tracking-[0.06em] text-[var(--text-secondary)]">
    {icon}
    {children}
  </span>
);

const MockPill: React.FC<{ children: React.ReactNode; active?: boolean }> = ({ children, active }) => (
  <span
    className={`inline-flex items-center gap-1 rounded border px-1.5 py-0.5 font-mono text-[7.5px] uppercase tracking-[0.07em] ${
      active
        ? "border-[var(--text-primary)] bg-[var(--text-primary)] text-[var(--text-inverted)]"
        : "border-[var(--border-subtle)] text-[var(--text-tertiary)]"
    }`}
  >
    {children}
  </span>
);

const MockProgress: React.FC<{ value: number }> = ({ value }) => (
  <span className="block h-[3px] w-full overflow-hidden rounded-full bg-[var(--surface-active)]">
    <span
      className="block h-full rounded-full bg-[var(--success)] transition-[width] duration-500"
      style={{ width: `${value}%` }}
    />
  </span>
);

const GuideVisual: React.FC<{ kind: VisualKind }> = ({ kind }) => {
  switch (kind) {
    case "catalog":
      return (
        <MockFrame label="Quests / Live">
          <div className="flex items-start gap-2.5 rounded-[var(--control-radius)] border border-[var(--border-subtle)] bg-[var(--surface-sunken)] p-2.5">
            <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-[6px] border border-[var(--border-subtle)] bg-[var(--surface-raised)] text-[var(--text-secondary)]">
              <Gamepad2 className="h-4 w-4" />
            </div>
            <div className="min-w-0 flex-1">
              <div className="truncate text-[10.5px] font-semibold text-[var(--text-primary)]">Where Winds Meet</div>
              <div className="mt-0.5 flex items-center gap-1.5">
                <MockPill>700 Orbs</MockPill>
                <MockPill>Ends in 18H</MockPill>
              </div>
            </div>
          </div>
          <div className="flex items-center gap-1.5">
            <MockPill active>Active</MockPill>
            <MockPill>Ending Soon</MockPill>
            <MockPill>Completed</MockPill>
          </div>
          <div className="grid grid-cols-2 gap-1.5">
            <MockPrimary icon={<Play className="h-2.5 w-2.5 fill-current" />}>Start quest</MockPrimary>
            <MockSecondary icon={<BookOpen className="h-2.5 w-2.5" />}>Queue</MockSecondary>
          </div>
        </MockFrame>
      );
    case "target":
      return (
        <MockFrame label="Launch target">
          <div className="rounded-[var(--control-radius)] border border-[var(--border-strong)] bg-[var(--surface-sunken)] p-2">
            <div className="flex items-center justify-between gap-2">
              <span className="min-w-0 truncate font-mono text-[8.5px] text-[var(--text-primary)]">
                Auto (smart) · Process + IPC
              </span>
              <Check className="h-3 w-3 shrink-0 text-[var(--success)]" />
            </div>
          </div>
          <div className="rounded-[var(--control-radius)] border border-[var(--border-subtle)] bg-[var(--surface-sunken)] p-2">
            <div className="truncate font-mono text-[8.5px] text-[var(--text-secondary)]">Where Winds Meet.exe</div>
            <div className="mt-0.5 font-mono text-[7.5px] uppercase text-[var(--text-tertiary)]">Win32 path emulation</div>
          </div>
          <div className="rounded-[var(--control-radius)] border border-[var(--border-subtle)] bg-[var(--surface-sunken)] p-2">
            <div className="truncate font-mono text-[8.5px] text-[var(--text-secondary)]">IPC only · no process</div>
            <div className="mt-0.5 font-mono text-[7.5px] uppercase text-[var(--text-tertiary)]">Protected or LARP sessions</div>
          </div>
        </MockFrame>
      );
    case "running":
      return (
        <MockFrame label="Active session">
          <div className="flex items-center justify-between gap-2">
            <span className="truncate text-[11px] font-semibold text-[var(--text-primary)]">Where Winds Meet</span>
            <MockPill active>Active</MockPill>
          </div>
          <div className="space-y-1.5 rounded-[var(--control-radius)] border border-[color-mix(in_srgb,var(--success)_28%,var(--border-subtle))] bg-[color-mix(in_srgb,var(--success)_5%,var(--surface-sunken))] p-2">
            <div className="flex items-center justify-between font-mono text-[8px] uppercase tracking-[0.05em]">
              <span className="text-[var(--text-primary)]">12:34 left / 15:00</span>
              <span className="text-[var(--text-tertiary)]">84%</span>
            </div>
            <MockProgress value={84} />
          </div>
          <div className="flex items-center justify-between gap-1.5">
            <MockSecondary icon={<Timer className="h-2.5 w-2.5" />}>12:34</MockSecondary>
            <MockSecondary icon={<Square className="h-2.5 w-2.5 fill-current" />}>Stop</MockSecondary>
          </div>
        </MockFrame>
      );
    case "complete":
      return (
        <MockFrame label="15:00 reached">
          <div className="flex flex-col items-center gap-2 py-3 text-center">
            <span className="flex h-10 w-10 items-center justify-center rounded-full border border-[var(--success)] bg-[color-mix(in_srgb,var(--success)_10%,transparent)] text-[var(--success)]">
              <CheckCircle2 className="h-5 w-5" />
            </span>
            <div className="text-[11.5px] font-semibold text-[var(--text-primary)]">Ready to claim</div>
            <div className="flex items-center gap-1.5">
              <MockPill active>Completed</MockPill>
              <MockPill>700 Orbs</MockPill>
            </div>
          </div>
          <MockPrimary icon={<Play className="h-2.5 w-2.5 fill-current" />}>Queue next quest</MockPrimary>
        </MockFrame>
      );
    case "folder":
      return (
        <MockFrame label="Video Quests / Export">
          <div className="rounded-[var(--control-radius)] border border-[var(--border-subtle)] bg-[var(--surface-sunken)] p-2.5">
            <div className="font-mono text-[7.5px] uppercase tracking-[0.08em] text-[var(--text-tertiary)]">Saved to</div>
            <div className="mt-1 truncate font-mono text-[8.5px] text-[var(--text-secondary)]">
              Downloads/LunarQuest-Extension
            </div>
            <div className="mt-2 flex gap-1.5">
              <MockSecondary icon={<FolderOpen className="h-2.5 w-2.5" />}>Show folder</MockSecondary>
              <MockSecondary icon={<Copy className="h-2.5 w-2.5" />}>Copy path</MockSecondary>
            </div>
          </div>
          <MockPrimary icon={<Download className="h-2.5 w-2.5" />}>Export extension folder</MockPrimary>
        </MockFrame>
      );
    case "extensions":
      return (
        <MockFrame label="chrome://extensions">
          <div className="flex items-center justify-between rounded-[var(--control-radius)] border border-[var(--border-subtle)] bg-[var(--surface-sunken)] px-2 py-1.5">
            <span className="font-mono text-[8px] uppercase text-[var(--text-tertiary)]">Developer mode</span>
            <span className="flex h-3.5 w-6 items-center rounded-full border border-[var(--success)] bg-[color-mix(in_srgb,var(--success)_20%,transparent)] p-0.5">
              <span className="ml-auto h-2.5 w-2.5 rounded-full bg-[var(--success)]" />
            </span>
          </div>
          <div className="flex items-center justify-between gap-2">
            <MockPrimary icon={<FolderOpen className="h-2.5 w-2.5" />}>Load unpacked</MockPrimary>
            <span className="font-mono text-[7.5px] text-[var(--text-tertiary)]">Select folder</span>
          </div>
          <div className="flex items-center gap-2 rounded-[var(--control-radius)] border border-[var(--border-subtle)] bg-[var(--surface-raised)] p-2">
            <div className="flex h-6 w-6 items-center justify-center rounded border border-[var(--border-subtle)] bg-[var(--surface-sunken)]">
              <Puzzle className="h-3 w-3 text-[var(--text-secondary)]" />
            </div>
            <div className="min-w-0 flex-1">
              <div className="truncate text-[9.5px] font-medium text-[var(--text-primary)]">LunarQuest-Extension</div>
              <div className="font-mono text-[7.5px] text-[var(--text-tertiary)]">Enabled</div>
            </div>
            <Check className="h-3 w-3 text-[var(--success)]" />
          </div>
        </MockFrame>
      );
    case "discord":
      return (
        <MockFrame label="discord.com/quest-home">
          <div className="rounded-[var(--control-radius)] border border-[var(--border-subtle)] bg-[var(--surface-sunken)] p-2.5">
            <div className="flex items-center gap-2">
              <div className="flex h-8 w-8 items-center justify-center rounded border border-[var(--border-subtle)] bg-[var(--surface-raised)]">
                <Film className="h-3.5 w-3.5 text-[var(--text-secondary)]" />
              </div>
              <div className="min-w-0 flex-1">
                <div className="truncate text-[10px] font-semibold text-[var(--text-primary)]">Watch a video quest</div>
                <div className="mt-0.5 flex gap-1">
                  <MockPill>Video</MockPill>
                  <MockPill>15:00</MockPill>
                </div>
              </div>
            </div>
            <div className="mt-2 flex items-center justify-between gap-2">
              <span className="font-mono text-[8px] text-[var(--text-tertiary)]">Reward · 700 Orbs</span>
              <MockPrimary icon={<Play className="h-2.5 w-2.5 fill-current" />}>Watch</MockPrimary>
            </div>
          </div>
        </MockFrame>
      );
    case "watch":
      return (
        <MockFrame label="Discord video quest">
          <div className="relative flex h-24 items-center justify-center overflow-hidden rounded-[var(--control-radius)] border border-[var(--border-subtle)] bg-[var(--surface-sunken)]">
            <Film className="h-7 w-7 text-[var(--text-tertiary)]" />
            <span className="absolute bottom-2 left-2 flex items-center gap-1 rounded border border-[var(--border-subtle)] bg-[var(--surface-raised)] px-1.5 py-0.5 font-mono text-[7.5px] text-[var(--text-secondary)]">
              <VolumeX className="h-2.5 w-2.5" /> Muted · 1.0×
            </span>
          </div>
          <div className="space-y-1">
            <MockProgress value={61} />
            <div className="flex items-center justify-between font-mono text-[8px] text-[var(--text-tertiary)]">
              <span>12:34 elapsed</span>
              <span>15:00 target</span>
            </div>
          </div>
          <div className="flex items-center gap-1.5">
            <MockPill active>
              <ShieldCheck className="h-2.5 w-2.5" /> Away shield
            </MockPill>
            <MockPill>Background safe</MockPill>
          </div>
        </MockFrame>
      );
    case "progress":
      return (
        <MockFrame label="Background playback">
          <div className="flex items-center justify-between">
            <span className="font-mono text-[8px] uppercase tracking-[0.08em] text-[var(--text-tertiary)]">
              Quest progress
            </span>
            <MockPill active>Running</MockPill>
          </div>
          <div className="font-mono text-[22px] tabular-nums tracking-[-0.04em] text-[var(--text-primary)]">
            04:18
          </div>
          <MockProgress value={71} />
          <div className="flex flex-wrap items-center gap-1.5">
            <MockPill>
              <VolumeX className="h-2.5 w-2.5" /> Audio muted
            </MockPill>
            <MockPill>1.0× speed</MockPill>
            <MockPill>Focus guarded</MockPill>
          </div>
        </MockFrame>
      );
    case "auto":
      return (
        <MockFrame label="Video sequence">
          <div className="flex items-center justify-between gap-2 rounded-[var(--control-radius)] border border-[var(--border-subtle)] bg-[var(--surface-sunken)] p-2">
            <span className="flex min-w-0 items-center gap-1.5">
              <CheckCircle2 className="h-3 w-3 shrink-0 text-[var(--success)]" />
              <span className="truncate font-mono text-[8.5px] text-[var(--text-secondary)]">Video quest 01</span>
            </span>
            <MockPill active>Complete</MockPill>
          </div>
          <div className="flex justify-center text-[var(--text-tertiary)]">
            <ArrowRight className="h-3 w-3" />
          </div>
          <div className="rounded-[var(--control-radius)] border border-[var(--border-strong)] bg-[var(--surface-sunken)] p-2">
            <div className="flex items-center justify-between gap-2">
              <span className="truncate font-mono text-[8.5px] text-[var(--text-primary)]">Video quest 02</span>
              <span className="font-mono text-[8px] tabular-nums text-[var(--success)]">14:12</span>
            </div>
            <div className="mt-1.5">
              <MockProgress value={22} />
            </div>
          </div>
          <div className="font-mono text-[7.5px] uppercase tracking-[0.08em] text-[var(--text-tertiary)]">
            Auto-advance enabled in extension popup
          </div>
        </MockFrame>
      );
    case "bookmarklet-copy":
      return (
        <MockFrame label="Video Quests / Bookmarklet">
          <div className="rounded-[var(--control-radius)] border border-[var(--border-subtle)] bg-[var(--surface-sunken)] p-2">
            <div className="truncate font-mono text-[7.5px] text-[var(--text-tertiary)]">
              javascript:(function()&#123;...&#125;)();
            </div>
          </div>
          <MockPrimary icon={<Copy className="h-2.5 w-2.5" />}>Copy bookmarklet</MockPrimary>
          <p className="font-mono text-[7.5px] leading-4 text-[var(--text-tertiary)]">
            Semantic selectors only · no Discord tokens · no network requests.
          </p>
        </MockFrame>
      );
    case "bookmark":
      return (
        <MockFrame label="Browser bookmarks bar">
          <div className="flex items-center gap-1.5 rounded-[var(--control-radius)] border border-[var(--border-subtle)] bg-[var(--surface-sunken)] p-1.5">
            <span className="rounded px-1.5 py-0.5 font-mono text-[8px] text-[var(--text-tertiary)]">Discord</span>
            <span className="rounded border border-[var(--text-primary)] bg-[var(--text-primary)] px-1.5 py-0.5 font-mono text-[8px] uppercase text-[var(--text-inverted)]">
              LQ Shield
            </span>
            <span className="rounded px-1.5 py-0.5 font-mono text-[8px] text-[var(--text-tertiary)]">Docs</span>
          </div>
          <div className="flex items-center gap-1.5 font-mono text-[8px] text-[var(--text-tertiary)]">
            <MousePointerClick className="h-3 w-3" />
            Click once on the Discord quest tab
          </div>
        </MockFrame>
      );
    default:
      return null;
  }
};

interface SetupGuideProps {
  onOpenQuests: () => void;
  onOpenVideoQuests: () => void;
}

export const SetupGuide: React.FC<SetupGuideProps> = ({ onOpenQuests, onOpenVideoQuests }) => {
  const { actualOs } = usePlatform();
  const [method, setMethod] = useState<GuideMethod>("desktop");
  const [activeStep, setActiveStep] = useState(0);

  const steps = METHOD_STEPS[method];
  const osLabel = actualOs === "macos" ? "macOS" : actualOs === "windows" ? "Windows" : "Linux";

  const methodSummary = useMemo(() => {
    if (method === "desktop") return "Native runner · exact executable path · Direct IPC fallback";
    if (method === "video") return "Bundled MV3 extension · muted 1.0× playback · auto-advance";
    return "No install · browser bookmarklet · away-pause protection";
  }, [method]);

  const chooseMethod = (next: GuideMethod) => {
    setMethod(next);
    setActiveStep(0);
  };

  return (
    <div className="space-y-4">
      <header className="flex flex-col gap-4 border-b border-[var(--border-subtle)] pb-4 sm:flex-row sm:items-end sm:justify-between">
        <div>
          <div className="flex items-center gap-2 font-mono text-[9.5px] uppercase tracking-[0.1em] text-[var(--text-tertiary)]">
            <BookOpen className="h-3.5 w-3.5" />
            Setup guide
          </div>
          <h1 className="mt-2 text-[20px] font-semibold tracking-[-0.025em] text-[var(--text-primary)]">
            Run your first quest, visually
          </h1>
          <p className="mt-1 max-w-2xl text-[11px] leading-5 text-[var(--text-secondary)]">
            End-to-end walkthrough for desktop quests and the extension video method on {osLabel}. Every step is
            local, token-free, and safe to repeat.
          </p>
        </div>
        <div className="flex shrink-0 flex-wrap items-center gap-2">
          <Button
            compact
            variant={method === "video" ? "primary" : "secondary"}
            icon={<Film className="h-3.5 w-3.5" />}
            onClick={onOpenVideoQuests}
          >
            Video Quests
          </Button>
          <Button
            compact
            variant={method === "desktop" ? "primary" : "secondary"}
            icon={<Play className="h-3.5 w-3.5" />}
            onClick={onOpenQuests}
          >
            Open Quests
          </Button>
        </div>
      </header>

      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <SegmentedControl
          ariaLabel="Quest method"
          value={method}
          onChange={chooseMethod}
          options={METHOD_OPTIONS}
        />
        <div className="flex items-center gap-2 font-mono text-[9px] uppercase tracking-[0.08em] text-[var(--text-tertiary)]">
          <ShieldCheck className="h-3 w-3" />
          {methodSummary}
        </div>
      </div>

      <div className="grid gap-3 xl:grid-cols-[minmax(0,1fr)_420px]">
        <div className="space-y-2">
          {steps.map((step, index) => {
            const selected = index === activeStep;
            return (
              <button
                key={step.title}
                type="button"
                aria-current={selected ? "step" : undefined}
                onClick={() => setActiveStep(index)}
                className={`flex w-full items-start gap-3 rounded-[var(--window-radius)] border p-3 text-left transition-colors ${
                  selected
                    ? "border-[var(--text-primary)] bg-[var(--surface-raised)]"
                    : "border-[var(--border-subtle)] bg-[var(--surface-raised)] hover:border-[var(--border-strong)]"
                }`}
              >
                <span
                  className={`flex h-8 w-8 shrink-0 items-center justify-center rounded-[7px] border font-mono text-[9px] tabular-nums ${
                    selected
                      ? "border-[var(--text-primary)] bg-[var(--text-primary)] text-[var(--text-inverted)]"
                      : "border-[var(--border-subtle)] bg-[var(--surface-sunken)] text-[var(--text-tertiary)]"
                  }`}
                >
                  {String(index + 1).padStart(2, "0")}
                </span>
                <span className="min-w-0 flex-1">
                  <span className="block text-[11.5px] font-medium text-[var(--text-primary)]">{step.title}</span>
                  <span className="mt-1 block text-[10px] leading-5 text-[var(--text-secondary)]">{step.detail}</span>
                </span>
                <ChevronRight
                  className={`mt-1 h-3.5 w-3.5 shrink-0 transition-transform ${
                    selected ? "rotate-90 text-[var(--text-primary)]" : "text-[var(--text-tertiary)]"
                  }`}
                />
              </button>
            );
          })}

          <div className="flex items-center justify-between gap-2 rounded-[var(--control-radius)] border border-[var(--border-subtle)] bg-[var(--surface-sunken)] px-3 py-2">
            <span className="font-mono text-[9px] tabular-nums text-[var(--text-tertiary)]">
              Step {activeStep + 1} of {steps.length}
            </span>
            <div className="flex items-center gap-1.5">
              <Button
                compact
                variant="ghost"
                disabled={activeStep === 0}
                onClick={() => setActiveStep((value) => Math.max(0, value - 1))}
              >
                Back
              </Button>
              <Button
                compact
                icon={<ArrowRight className="h-3.5 w-3.5" />}
                disabled={activeStep >= steps.length - 1}
                onClick={() => setActiveStep((value) => Math.min(steps.length - 1, value + 1))}
              >
                Next
              </Button>
            </div>
          </div>
        </div>

        <aside className="xl:sticky xl:top-4 xl:self-start">
          <div className="surface-card rounded-[var(--window-radius)] border border-[var(--border-subtle)] p-3">
            <div className="mb-2 flex items-center justify-between gap-2">
              <span className="font-mono text-[8.5px] uppercase tracking-[0.1em] text-[var(--text-tertiary)]">
                Visual preview
              </span>
              <span className="rounded border border-[var(--border-subtle)] px-1.5 py-0.5 font-mono text-[7.5px] uppercase tracking-[0.06em] text-[var(--text-secondary)]">
                Monochrome
              </span>
            </div>
            <GuideVisual kind={steps[activeStep].visual} />
            <div className="mt-2 flex items-center gap-1.5 text-[9px] leading-4 text-[var(--text-tertiary)]">
              <Keyboard className="h-3 w-3 shrink-0" />
              Use the step list or Back/Next. Keyboard only, no pointer required.
            </div>
          </div>
        </aside>
      </div>

      <section className="surface-card rounded-[var(--window-radius)] border border-[var(--border-subtle)] p-3">
        <div className="section-label">Safety and success</div>
        <div className="mt-2 grid gap-2 sm:grid-cols-3">
          {[
            {
              icon: ShieldCheck,
              title: "Zero token access",
              detail: "LunarQuest never reads Discord credentials, cookies, or local storage.",
            },
            {
              icon: Globe,
              title: "Local by design",
              detail: "Process detection and IPC stay on this machine. No game download is required.",
            },
            {
              icon: CheckCircle2,
              title: "Real elapsed time",
              detail: "Desktop sessions wait 15:00. Video quests stay at 1.0x and complete naturally.",
            },
          ].map((item) => (
            <div
              key={item.title}
              className="rounded-[var(--control-radius)] border border-[var(--border-subtle)] bg-[var(--surface-sunken)] p-2.5"
            >
              <item.icon className="h-3.5 w-3.5 text-[var(--text-secondary)]" />
              <div className="mt-1.5 text-[10.5px] font-medium text-[var(--text-primary)]">{item.title}</div>
              <p className="mt-0.5 text-[9.5px] leading-4 text-[var(--text-tertiary)]">{item.detail}</p>
            </div>
          ))}
        </div>
      </section>
    </div>
  );
};
