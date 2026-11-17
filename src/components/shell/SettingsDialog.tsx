import React, { useEffect, useRef, useState } from "react";
import {
  Bell,
  Check,
  Cpu,
  Info,
  Keyboard,
  Laptop,
  Layers,
  Monitor,
  Moon,
  Palette,
  RotateCcw,
  Scale,
  Shield,
  SlidersHorizontal,
  Sun,
  Terminal,
  Volume2,
} from "lucide-react";
import { CURRENT_VERSION } from "../../data/changelog";
import { isLeaderboardOptedIn } from "../../lib/telemetry";
import { useSlidingIndicator } from "../../lib/useSlidingIndicator";
import { usePlatform } from "../../platform/PlatformProvider";
import type { OSProfile, ThemePreference } from "../../platform/types";
import { questAudio } from "../../utils/audioChime";
import { Button } from "../ui/Button";
import { Dialog, DialogActions } from "../ui/Dialog";
import { SegmentedControl } from "../ui/SegmentedControl";
import { Switch } from "../ui/Switch";

export type SettingsSection = "appearance" | "general" | "privacy" | "about";

interface SettingsDialogProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  initialSection?: SettingsSection;
  onOpenLeaderboard: () => void;
  onOpenChangelog: () => void;
  onOpenUpdate: () => void;
  onOpenSupport: () => void;
  onOpenLegal: () => void;
  onOpenOnboarding: () => void;
  forceParallel: boolean;
  onForceParallelChange: (value: boolean) => void;
}

const SECTIONS: Array<{
  id: SettingsSection;
  label: string;
  icon: React.ComponentType<{ className?: string }>;
}> = [
  { id: "appearance", label: "Appearance", icon: Palette },
  { id: "general", label: "General", icon: SlidersHorizontal },
  { id: "privacy", label: "Privacy", icon: Shield },
  { id: "about", label: "About", icon: Info },
];

const OS_LABEL = { macos: "macOS", windows: "Windows", linux: "Linux" } as const;

function accentHex(value: string): string {
  const trimmed = value.trim();
  if (trimmed.startsWith("#")) return trimmed.toUpperCase();
  const match = trimmed.match(/rgba?\(\s*(\d+)[,\s]+(\d+)[,\s]+(\d+)/i);
  if (!match) return trimmed.toUpperCase();
  return `#${[match[1], match[2], match[3]]
    .map((channel) => Number(channel).toString(16).padStart(2, "0"))
    .join("")
    .toUpperCase()}`;
}

const ACCENT_NAMES: Record<string, string> = {
  "#3B82F6": "System blue",
  "#0075FF": "System blue",
  "#007AFF": "macOS blue",
  "#0078D4": "Windows blue",
  "#3584E4": "Linux blue",
  "#8E8E93": "System gray",
};

const THEME_OPTIONS: Array<{ value: ThemePreference; label: string; icon: React.ComponentType<{ className?: string }> }> = [
  { value: "system", label: "System", icon: Monitor },
  { value: "light", label: "Light", icon: Sun },
  { value: "dark", label: "Dark", icon: Moon },
];

const OS_OPTIONS: Array<{ value: OSProfile; label: string; icon: React.ComponentType<{ className?: string }> }> = [
  { value: "auto", label: "Auto", icon: Cpu },
  { value: "macos", label: "macOS", icon: Laptop },
  { value: "windows", label: "Windows", icon: Monitor },
  { value: "linux", label: "Linux", icon: Terminal },
];

const DARK_MINI = {
  canvas: "#0f1014",
  sidebar: "#09090b",
  raised: "#14151a",
  line: "rgba(255,255,255,0.2)",
  faint: "rgba(255,255,255,0.1)",
};

const LIGHT_MINI = {
  canvas: "#ffffff",
  sidebar: "#f2f2f7",
  raised: "#ffffff",
  line: "rgba(0,0,0,0.18)",
  faint: "rgba(0,0,0,0.08)",
};

function MiniSurface({ palette }: { palette: typeof DARK_MINI }) {
  return (
    <div className="flex h-[54px] w-full overflow-hidden rounded-[3px]" style={{ background: palette.canvas }}>
      <div className="w-[30%] border-r p-1.5" style={{ background: palette.sidebar, borderColor: palette.faint }}>
        <div className="h-1 w-3/4 rounded-full" style={{ background: palette.line }} />
        <div className="mt-1 h-1 w-1/2 rounded-full" style={{ background: palette.faint }} />
        <div className="mt-1 h-1 w-2/3 rounded-full" style={{ background: palette.faint }} />
      </div>
      <div className="flex-1 p-1.5">
        <div className="h-1.5 w-1/2 rounded-full" style={{ background: palette.line }} />
        <div className="mt-2 rounded-[2px] border p-1" style={{ background: palette.raised, borderColor: palette.faint }}>
          <div className="h-1 w-2/3 rounded-full" style={{ background: palette.faint }} />
        </div>
      </div>
    </div>
  );
}

const ThemePreview: React.FC<{ mode: ThemePreference }> = ({ mode }) => (
  <span className="block w-full">
    {mode === "system" ? (
      <span className="grid grid-cols-2 gap-px overflow-hidden rounded-[3px] bg-[var(--border-subtle)]">
        <MiniSurface palette={LIGHT_MINI} />
        <MiniSurface palette={DARK_MINI} />
      </span>
    ) : (
      <MiniSurface palette={mode === "light" ? LIGHT_MINI : DARK_MINI} />
    )}
  </span>
);

const OSPreview: React.FC<{ profile: OSProfile }> = ({ profile }) => {
  if (profile === "auto") {
    return (
      <span className="relative flex h-[54px] items-center justify-center overflow-hidden rounded-[3px] border border-dashed border-[var(--border-strong)] bg-[var(--surface-sunken)]">
        <span className="grid grid-cols-2 gap-1 opacity-75">
          <span className="h-7 w-10 rounded-[2px] border border-[var(--border-subtle)] bg-[var(--surface-canvas)]" />
          <span className="h-7 w-10 rounded-[2px] border border-[var(--border-subtle)] bg-[var(--surface-canvas)]" />
        </span>
        <span className="absolute inset-x-0 bottom-1 text-center font-mono text-[7px] uppercase tracking-[0.1em] text-[var(--text-tertiary)]">
          Match host
        </span>
      </span>
    );
  }

  return (
    <span className="flex h-[54px] w-full flex-col overflow-hidden rounded-[3px] border border-[var(--border-subtle)] bg-[var(--surface-canvas)]">
      <span
        className={`flex h-2.5 items-center border-b border-[var(--border-subtle)] bg-[var(--surface-sidebar)] px-1 ${
          profile === "macos" ? "justify-start gap-[2px]" : "justify-between"
        }`}
      >
        {profile === "macos" ? (
          <>
            <span className="h-[3px] w-[3px] rounded-full bg-[#ff5f57]" />
            <span className="h-[3px] w-[3px] rounded-full bg-[#febc2e]" />
            <span className="h-[3px] w-[3px] rounded-full bg-[#28c840]" />
          </>
        ) : (
          <>
            <span className="flex items-center gap-1">
              <span className="h-1.5 w-1.5 rounded-[1px] bg-[var(--text-tertiary)]" />
              <span className="h-1 w-6 rounded-full bg-[var(--border-strong)]" />
            </span>
            <span className="flex items-center gap-[2px]">
              <span className="h-[2px] w-1.5 bg-[var(--border-strong)]" />
              <span className="h-[2px] w-1.5 bg-[var(--border-strong)]" />
              <span className="h-[2px] w-1.5 bg-[var(--border-strong)]" />
            </span>
          </>
        )}
      </span>
      <span className="flex min-h-0 flex-1">
        <span className="w-[32%] border-r border-[var(--border-subtle)] bg-[var(--surface-sidebar)] p-1">
          <span className="block h-1 w-3/4 rounded-full bg-[var(--border-strong)]" />
          <span className="mt-1 block h-1 w-1/2 rounded-full bg-[var(--border-subtle)]" />
        </span>
        <span className="flex flex-1 items-center p-1.5">
          <span className="h-4 w-full rounded-[2px] border border-[var(--border-subtle)] bg-[var(--surface-raised)]" />
        </span>
      </span>
    </span>
  );
};

interface AppearanceChoiceProps {
  active: boolean;
  onClick: () => void;
  label: string;
  icon: React.ComponentType<{ className?: string }>;
  children: React.ReactNode;
}

const AppearanceChoice: React.FC<AppearanceChoiceProps> = ({
  active,
  onClick,
  label,
  icon: Icon,
  children,
}) => (
  <button
    type="button"
    aria-pressed={active}
    onClick={onClick}
    data-active={active}
    data-spotlight
    className="appearance-choice"
  >
    <span className="pointer-events-none block w-full">{children}</span>
    <span className="relative z-10 flex items-center justify-between gap-2">
      <span className="flex items-center gap-1.5 text-[10px] font-medium">
        <Icon className="h-3 w-3" />
        {label}
      </span>
      {active && <Check className="h-3 w-3" />}
    </span>
  </button>
);

export const SettingsDialog: React.FC<SettingsDialogProps> = ({
  open,
  onOpenChange,
  initialSection = "appearance",
  onOpenLeaderboard,
  onOpenChangelog,
  onOpenUpdate,
  onOpenSupport,
  onOpenLegal,
  onOpenOnboarding,
  forceParallel,
  onForceParallelChange,
}) => {
  const platform = usePlatform();
  const [section, setSection] = useState<SettingsSection>(initialSection);
  const navRef = useRef<HTMLElement>(null);
  const navIndicator = useSlidingIndicator(navRef, open ? section : "closed");
  const [audioEnabled, setAudioEnabled] = useState(() => questAudio.isEnabled());
  const [telemetryEnabled, setTelemetryEnabled] = useState(() => isLeaderboardOptedIn());

  useEffect(() => {
    if (!open) return;
    setSection(initialSection);
    setAudioEnabled(questAudio.isEnabled());
    setTelemetryEnabled(isLeaderboardOptedIn());
  }, [initialSection, open]);

  const toggleAudio = (enabled: boolean) => {
    setAudioEnabled(enabled);
    questAudio.setEnabled(enabled);
    if (enabled) questAudio.playClaimChime();
  };

  const runAndClose = (action: () => void) => {
    onOpenChange(false);
    action();
  };

  return (
    <Dialog
      open={open}
      onOpenChange={onOpenChange}
      title="Settings"
      description="Platform appearance, application behavior, and local privacy controls."
      icon={<SlidersHorizontal className="h-4 w-4" />}
      size="xl"
      bodyClassName="p-0"
      bodyMask={false}
      footer={
        <DialogActions
          leading={
            <span className="font-mono text-[10px] text-[var(--text-tertiary)]">
              {OS_LABEL[platform.actualOs]} · {platform.arch} · v{CURRENT_VERSION}
            </span>
          }
          primary={<Button onClick={() => onOpenChange(false)}>Done</Button>}
        />
      }
    >
      <div className="flex min-h-[470px]">
        <nav
          ref={navRef}
          className="settings-nav w-[176px] shrink-0 border-r border-[var(--border-subtle)] p-2"
          aria-label="Settings sections"
        >
          {navIndicator && (
            <span
              aria-hidden="true"
              className="settings-active-pill"
              style={{
                top: navIndicator.top,
                left: navIndicator.left,
                width: navIndicator.width,
                height: navIndicator.height,
              }}
            />
          )}
          {SECTIONS.map((item) => (
            <button
              key={item.id}
              type="button"
              data-active={section === item.id}
              className="sidebar-item"
              onClick={() => setSection(item.id)}
            >
              <item.icon className="h-4 w-4" />
              <span className="min-w-0 flex-1 truncate">{item.label}</span>
            </button>
          ))}
        </nav>

        <div className="modal-scroll-mask min-w-0 flex-1 overflow-y-auto p-6">
          <div key={section} className="panel-enter">
          {section === "appearance" && (
            <div className="space-y-6">
              <header>
                <h3 className="text-[14px] font-semibold tracking-tight text-[var(--text-primary)]">
                  Platform & appearance
                </h3>
                <p className="mt-1 max-w-xl text-[11px] leading-5 text-[var(--text-secondary)]">
                  Preview each operating system profile, override the system theme, or tighten the workspace density.
                  Native window materials only apply when the profile matches the host OS.
                </p>
              </header>

              <div className="space-y-2">
                <div className="flex items-center justify-between">
                  <span className="text-[11px] font-medium text-[var(--text-secondary)]">OS profile</span>
                  <span className="font-mono text-[9.5px] uppercase tracking-[0.08em] text-[var(--text-tertiary)]">
                    Host: {OS_LABEL[platform.actualOs]}
                  </span>
                </div>
                <div className="grid grid-cols-2 gap-2 sm:grid-cols-4">
                  {OS_OPTIONS.map((option) => (
                    <AppearanceChoice
                      key={option.value}
                      active={platform.osProfile === option.value}
                      onClick={() => platform.setOsProfile(option.value)}
                      label={option.label}
                      icon={option.icon}
                    >
                      <OSPreview profile={option.value} />
                    </AppearanceChoice>
                  ))}
                </div>
                {platform.isPreviewProfile && (
                  <p className="text-[10px] text-[var(--text-tertiary)]">
                    Previewing {OS_LABEL[platform.os]}. Native window materials are disabled in preview mode.
                  </p>
                )}
              </div>

              <div className="space-y-2">
                <span className="text-[11px] font-medium text-[var(--text-secondary)]">Theme</span>
                <div className="grid grid-cols-3 gap-2">
                  {THEME_OPTIONS.map((option) => (
                    <AppearanceChoice
                      key={option.value}
                      active={platform.themePreference === option.value}
                      onClick={() => platform.setTheme(option.value)}
                      label={option.label}
                      icon={option.icon}
                    >
                      <ThemePreview mode={option.value} />
                    </AppearanceChoice>
                  ))}
                </div>
              </div>

              <div className="space-y-2">
                <span className="text-[11px] font-medium text-[var(--text-secondary)]">Density</span>
                <SegmentedControl
                  ariaLabel="Interface density"
                  value={platform.density}
                  onChange={platform.setDensity}
                  options={[
                    { value: "comfortable", label: "Comfortable" },
                    { value: "compact", label: "Compact" },
                  ]}
                />
              </div>

              {platform.actualOs === "linux" && (
                <div className="space-y-2">
                  <div className="flex items-center justify-between">
                    <span className="text-[11px] font-medium text-[var(--text-secondary)]">Window frame</span>
                    <span className="font-mono text-[9.5px] text-[var(--text-tertiary)]">
                      {platform.isTilingWm ? platform.tilingWm ?? "tiling WM" : platform.desktopEnvironment ?? "Linux"}
                    </span>
                  </div>
                  <SegmentedControl
                    ariaLabel="Linux window frame"
                    value={platform.windowFrame}
                    onChange={platform.setWindowFrame}
                    options={[
                      { value: "auto", label: "Auto" },
                      { value: "native", label: "Native" },
                      { value: "integrated", label: "Integrated" },
                    ]}
                  />
                </div>
              )}

              <div className="flex items-center justify-between border-t border-[var(--border-subtle)] pt-4">
                <div>
                  <div className="text-[11px] font-medium text-[var(--text-primary)]">Use system accent color</div>
                  <div className="mt-0.5 text-[10px] text-[var(--text-tertiary)]">
                    Applied to focus rings, selection, toggles, and form accents.
                  </div>
                </div>
                <div className="flex items-center gap-3">
                  <span className="accent-chip">
                    <span
                      className="accent-chip-swatch"
                      style={{ background: platform.accentColor }}
                      aria-hidden="true"
                    />
                    <span className="font-mono text-[9px] text-[var(--text-secondary)]">
                      {accentHex(platform.accentColor)}
                    </span>
                    <span className="text-[9.5px] text-[var(--text-tertiary)]">
                      {platform.useSystemAccent
                        ? ACCENT_NAMES[accentHex(platform.accentColor)] ?? "System accent"
                        : "App default"}
                    </span>
                  </span>
                  <Switch
                    checked={platform.useSystemAccent}
                    onCheckedChange={platform.setUseSystemAccent}
                    label="Use system accent color"
                  />
                </div>
              </div>

              <div className="grid grid-cols-2 gap-px overflow-hidden rounded-[var(--control-radius)] border border-[var(--border-subtle)] bg-[var(--border-subtle)]">
                {[
                  ["Detected OS", OS_LABEL[platform.actualOs]],
                  ["Desktop", platform.desktopEnvironment ?? "Native"],
                  ["Session", platform.sessionType ?? "Desktop"],
                  ["Tiling WM", platform.tilingWm ?? "No"],
                  ["High contrast", platform.prefersHighContrast ? "Enabled" : "Standard"],
                  ["Reduced motion", platform.prefersReducedMotion ? "Enabled" : "Standard"],
                ].map(([label, value]) => (
                  <div key={label} className="bg-[var(--surface-canvas)] px-3 py-2.5">
                    <div className="section-label">{label}</div>
                    <div className="mt-1 truncate font-mono text-[10.5px] text-[var(--text-secondary)]">{value}</div>
                  </div>
                ))}
              </div>

              <div className="flex justify-end">
                <Button compact icon={<RotateCcw className="h-3.5 w-3.5" />} onClick={platform.resetAppearance}>
                  Reset appearance
                </Button>
              </div>
            </div>
          )}

          {section === "general" && (
            <div className="space-y-6">
              <header>
                <h3 className="text-[14px] font-semibold tracking-tight text-[var(--text-primary)]">General</h3>
                <p className="mt-1 text-[11px] leading-5 text-[var(--text-secondary)]">
                  Local behavior for quest sessions and application resources.
                </p>
              </header>

              <div className="flex items-center justify-between border-b border-[var(--border-subtle)] pb-4">
                <div className="flex items-start gap-3">
                  <Volume2 className="mt-0.5 h-4 w-4 text-[var(--text-tertiary)]" />
                  <div>
                    <div className="text-[11px] font-medium text-[var(--text-primary)]">Quest claim chime</div>
                    <div className="mt-0.5 text-[10px] text-[var(--text-tertiary)]">
                      Play the four-note chime when a session reaches fifteen minutes.
                    </div>
                  </div>
                </div>
                <Switch checked={audioEnabled} onCheckedChange={toggleAudio} label="Quest claim chime" />
              </div>

              <div className="flex items-center justify-between border-b border-[var(--border-subtle)] pb-4">
                <div className="flex items-start gap-3">
                  <Layers className="mt-0.5 h-4 w-4 text-[var(--text-tertiary)]" />
                  <div>
                    <div className="text-[11px] font-medium text-[var(--text-primary)]">Force parallel queue</div>
                    <div className="mt-0.5 text-[10px] text-[var(--text-tertiary)]">
                      Default runs one quest at a time (15:30 each, then the next). Enable only for advanced testing —
                      concurrent games can starve Discord's credit.
                    </div>
                  </div>
                </div>
                <Switch
                  checked={forceParallel}
                  onCheckedChange={onForceParallelChange}
                  label="Force parallel queue"
                />
              </div>

              <div className="space-y-2">
                <div className="text-[10px] font-medium uppercase tracking-[0.08em] text-[var(--text-tertiary)]">
                  Application
                </div>
                <button type="button" className="sidebar-item" onClick={() => runAndClose(onOpenUpdate)}>
                  <Bell className="h-4 w-4" />
                  <span className="flex-1 text-left">Check for updates</span>
                </button>
                <button type="button" className="sidebar-item" onClick={() => runAndClose(onOpenChangelog)}>
                  <Check className="h-4 w-4" />
                  <span className="flex-1 text-left">Version history and changelog</span>
                </button>
                <button type="button" className="sidebar-item" onClick={() => runAndClose(onOpenOnboarding)}>
                  <Keyboard className="h-4 w-4" />
                  <span className="flex-1 text-left">Setup guide and keyboard workflow</span>
                </button>
              </div>
            </div>
          )}

          {section === "privacy" && (
            <div className="space-y-6">
              <header>
                <h3 className="text-[14px] font-semibold tracking-tight text-[var(--text-primary)]">Privacy</h3>
                <p className="mt-1 text-[11px] leading-5 text-[var(--text-secondary)]">
                  LunarQuest keeps quest presence local. Only the optional community leaderboard uses network telemetry.
                </p>
              </header>

              <div className="flex items-start gap-3 rounded-[var(--control-radius)] border border-[var(--border-subtle)] bg-[var(--surface-sunken)] p-3.5">
                <Shield className="mt-0.5 h-4 w-4 shrink-0 text-[var(--success)]" />
                <div className="min-w-0 flex-1">
                  <div className="text-[11px] font-medium text-[var(--text-primary)]">
                    Community leaderboard: {telemetryEnabled ? "opted in" : "off"}
                  </div>
                  <p className="mt-1 text-[10.5px] leading-5 text-[var(--text-secondary)]">
                    Discord tokens, credentials, cookies, messages, and filesystem contents are never read or transmitted.
                  </p>
                </div>
                <Button compact onClick={() => runAndClose(onOpenLeaderboard)}>
                  Manage
                </Button>
              </div>

              <Button variant="ghost" className="justify-start" icon={<Scale className="h-4 w-4" />} onClick={() => runAndClose(onOpenLegal)}>
                Open legal, EULA, and data charter
              </Button>
            </div>
          )}

          {section === "about" && (
            <div className="space-y-6">
              <header>
                <h3 className="text-[14px] font-semibold tracking-tight text-[var(--text-primary)]">About LunarQuest</h3>
                <p className="mt-1 text-[11px] leading-5 text-[var(--text-secondary)]">
                  Independent desktop companion for local Discord quest orchestration.
                </p>
              </header>

              <div className="rounded-[var(--control-radius)] border border-[var(--border-subtle)] bg-[var(--surface-sunken)] p-4">
                <div className="section-label">Build</div>
                <div className="mt-1 font-mono text-[22px] tracking-tight text-[var(--text-primary)]">
                  v{CURRENT_VERSION}
                </div>
                <div className="mt-1 text-[10.5px] text-[var(--text-tertiary)]">
                  {OS_LABEL[platform.actualOs]} · {platform.arch} · {platform.runtime === "tauri" ? "Tauri" : "Web preview"}
                </div>
              </div>

              <div className="space-y-2">
                <button type="button" className="sidebar-item" onClick={() => runAndClose(onOpenSupport)}>
                  <Bell className="h-4 w-4" />
                  <span className="flex-1 text-left">Support and report desk</span>
                </button>
                <button type="button" className="sidebar-item" onClick={() => runAndClose(onOpenChangelog)}>
                  <Check className="h-4 w-4" />
                  <span className="flex-1 text-left">Changelog</span>
                </button>
                <button type="button" className="sidebar-item" onClick={() => runAndClose(onOpenLegal)}>
                  <Scale className="h-4 w-4" />
                  <span className="flex-1 text-left">Legal documentation</span>
                </button>
              </div>

              <p className="text-[10px] leading-5 text-[var(--text-tertiary)]">
                LunarQuest is not affiliated with Discord Inc., game publishers, or platform vendors. All trademarks
                remain the property of their respective owners.
              </p>
            </div>
          )}
          </div>
        </div>
      </div>
    </Dialog>
  );
};
