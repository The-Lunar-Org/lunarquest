import React, { useEffect, useState } from "react";
import {
  Bell,
  Check,
  Info,
  Keyboard,
  Monitor,
  Moon,
  Palette,
  RotateCcw,
  Scale,
  Shield,
  SlidersHorizontal,
  Sun,
  Volume2,
} from "lucide-react";
import { CURRENT_VERSION } from "../../data/changelog";
import { isLeaderboardOptedIn } from "../../lib/telemetry";
import { usePlatform } from "../../platform/PlatformProvider";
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
}) => {
  const platform = usePlatform();
  const [section, setSection] = useState<SettingsSection>(initialSection);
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
        <nav className="w-[176px] shrink-0 border-r border-[var(--border-subtle)] p-2" aria-label="Settings sections">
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

        <div className="min-w-0 flex-1 overflow-y-auto p-5">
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
                <SegmentedControl
                  ariaLabel="Operating system profile"
                  value={platform.osProfile}
                  onChange={platform.setOsProfile}
                  options={[
                    { value: "auto", label: "Auto" },
                    { value: "macos", label: "macOS" },
                    { value: "windows", label: "Windows" },
                    { value: "linux", label: "Linux" },
                  ]}
                />
                {platform.isPreviewProfile && (
                  <p className="text-[10px] text-[var(--text-tertiary)]">
                    Previewing {OS_LABEL[platform.os]}. Native window materials are disabled in preview mode.
                  </p>
                )}
              </div>

              <div className="space-y-2">
                <span className="text-[11px] font-medium text-[var(--text-secondary)]">Theme</span>
                <SegmentedControl
                  ariaLabel="Theme"
                  value={platform.themePreference}
                  onChange={platform.setTheme}
                  options={[
                    { value: "system", label: "System", icon: <Monitor className="h-3.5 w-3.5" /> },
                    { value: "light", label: "Light", icon: <Sun className="h-3.5 w-3.5" /> },
                    { value: "dark", label: "Dark", icon: <Moon className="h-3.5 w-3.5" /> },
                  ]}
                />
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
                <div className="flex items-center gap-2.5">
                  <span
                    className="h-3 w-3 rounded-[3px] border border-[var(--border-strong)]"
                    style={{ background: platform.accentColor }}
                    aria-hidden="true"
                  />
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
