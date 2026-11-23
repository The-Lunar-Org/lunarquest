import React, { useEffect, useRef, useState } from "react";
import { invoke } from "@tauri-apps/api/core";
import {
  Activity,
  Bell,
  Check,
  Cpu,
  Download,
  FileJson,
  Globe,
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
  Timer,
  Upload,
  Volume2,
  Trash2,
  AlertTriangle,
  Key,
  Fingerprint,
  ExternalLink,
  ShieldCheck,
  RefreshCw,
} from "lucide-react";
import { openUrl } from "@tauri-apps/plugin-opener";
import { listen } from "@tauri-apps/api/event";
import { useAppVersion } from "../../lib/appVersion";
import {
  isLeaderboardOptedIn,
  getMachineUsername,
  setMachineUsername,
  getErasureToken,
  updateMachineUsername,
  checkUsernameAvailability,
  getDeviceId,
  LEADERBOARD_API_ORIGIN,
} from "../../lib/telemetry";
import {
  fetchIdentityStatus,
  unlinkIdentityProvider,
  claimRecoveryHandoff,
  startPasskeyRegistration,
  getSteamLinkUrl,
  getGoogleLinkUrl,
  type LinkedProvidersStatus,
} from "../../lib/recoveryApi";
import { toErrorMessage } from "../../lib/errors";
import { LEGAL_CONTACT_EMAIL, NON_AFFILIATION_NOTICE } from "../../data/legalNotice";
import { formatDuration } from "../../lib/games";
import { useSlidingIndicator } from "../../lib/useSlidingIndicator";
import { usePlatform } from "../../platform/PlatformProvider";
import type { OSProfile, ThemePreference } from "../../platform/types";
import type { AppSettings, CatalogImportReport } from "../../types";
import { questAudio } from "../../utils/audioChime";
import { ErasurePanel } from "../ErasurePanel";
import { fetchMyCloudRecord } from "../../lib/leaderboardApi";
import { Button } from "../ui/Button";
import { Dialog, DialogActions } from "../ui/Dialog";
import { Input } from "../ui/Input";
import { SegmentedControl } from "../ui/SegmentedControl";
import { Switch } from "../ui/Switch";

export type SettingsSection =
  | "appearance"
  | "general"
  | "privacy"
  | "identity"
  | "updates"
  | "advanced"
  | "about";

interface SettingsDialogProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  initialSection?: SettingsSection;
  initialClaimCode?: string;
  onClaimCodeConsumed?: () => void;
  onOpenLeaderboard: () => void;
  onOpenChangelog: () => void;
  onOpenUpdate: () => void;
  onOpenSupport: () => void;
  onOpenLegal: () => void;
  onOpenSetupGuide: () => void;
  forceParallel: boolean;
  onForceParallelChange: (value: boolean) => void;
  settings: AppSettings;
  onSaveSettings: (settings: AppSettings) => Promise<AppSettings>;
  onRefreshUserState: () => Promise<void>;
}

const SECTIONS: Array<{
  id: SettingsSection;
  label: string;
  icon: React.ComponentType<{ className?: string }>;
}> = [
  { id: "appearance", label: "Appearance", icon: Palette },
  { id: "general", label: "General", icon: SlidersHorizontal },
  { id: "privacy", label: "Privacy & Data", icon: Shield },
  { id: "identity", label: "Identity & Recovery", icon: Key },
  { id: "updates", label: "Updates", icon: Download },
  { id: "advanced", label: "Advanced", icon: Globe },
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
  initialClaimCode,
  onClaimCodeConsumed,
  onOpenLeaderboard,
  onOpenChangelog,
  onOpenUpdate,
  onOpenSupport,
  onOpenLegal,
  onOpenSetupGuide,
  forceParallel,
  onForceParallelChange,
  settings,
  onSaveSettings,
  onRefreshUserState,
}) => {
  const platform = usePlatform();
  const appVersion = useAppVersion();
  const releaseChannel: "stable" | "beta" = settings.releaseChannel === "beta" ? "beta" : "stable";
  const [channelStatus, setChannelStatus] = useState("");
  const [section, setSection] = useState<SettingsSection>(initialSection);
  const navRef = useRef<HTMLElement>(null);
  const navIndicator = useSlidingIndicator(navRef, open ? section : "closed");
  const [audioEnabled, setAudioEnabled] = useState(() => questAudio.isEnabled());
  const [telemetryEnabled, setTelemetryEnabled] = useState(() => isLeaderboardOptedIn());
  const [settingsError, setSettingsError] = useState("");
  const [settingsSaved, setSettingsSaved] = useState(false);
  const [registryUrl, setRegistryUrl] = useState(settings.customRegistryUrl ?? "");
  const [customMinutes, setCustomMinutes] = useState(
    String(Math.max(1, Math.round((settings.questDurationSeconds || 900) / 60)))
  );
  const [timerMode, setTimerMode] = useState("900");
  const [importPath, setImportPath] = useState("");
  const [advancedStatus, setAdvancedStatus] = useState("");
  const [busyAction, setBusyAction] = useState<string | null>(null);

  const [machineUsername, setMachineUsernameState] = useState(() => getMachineUsername());
  const [usernameAvailability, setUsernameAvailability] = useState<{
    checking: boolean;
    available?: boolean;
    reason?: string;
  }>({ checking: false });
  const [usernameSaveStatus, setUsernameSaveStatus] = useState<string | null>(null);
  const [isSavingUsername, setIsSavingUsername] = useState(false);

  // Uninstall & Wipe Local Data state (two-step confirmation)
  const [wipeStep, setWipeStep] = useState<0 | 1 | 2>(0);
  const [isWiping, setIsWiping] = useState(false);
  const [wipeStatus, setWipeStatus] = useState<string | null>(null);

  // Identity & Recovery state
  const [isVaultActive, setIsVaultActive] = useState<boolean>(true);
  const [identityStatus, setIdentityStatus] = useState<LinkedProvidersStatus>({
    passkey: false,
    steam: false,
    google: false,
    count: 0,
  });
  const [identityLoading, setIdentityLoading] = useState<boolean>(false);
  const [identityError, setIdentityError] = useState<string | null>(null);
  const [confirmUnlink, setConfirmUnlink] = useState<"passkey" | "steam" | "google" | null>(null);
  const [restoreModalOpen, setRestoreModalOpen] = useState<boolean>(false);
  const [handoffInput, setHandoffInput] = useState<string>("");
  const [claimStatus, setClaimStatus] = useState<{ loading: boolean; error?: string; success?: string }>({
    loading: false,
  });

  const refreshIdentity = () => {
    invoke<boolean>("is_vault_active")
      .then((active) => setIsVaultActive(Boolean(active)))
      .catch(() => setIsVaultActive(false));
    fetchIdentityStatus()
      .then((status) => {
        setIdentityStatus(status);
        if (status.handle && !status.handle.startsWith("lunar-")) {
          const current = getMachineUsername();
          if (current !== status.handle) {
            setMachineUsername(status.handle);
            setMachineUsernameState(status.handle);
            void onSaveSettings({
              ...settings,
              machineUsername: status.handle,
            });
            const deviceId = getDeviceId();
            const erasureToken = getErasureToken();
            invoke("rebind_identity_vault", {
              deviceId,
              erasureToken,
              machineUsername: status.handle,
            }).catch(() => {});
            onRefreshUserState().catch(() => {});
          }
        }
      })
      .catch(() => {});
  };

  useEffect(() => {
    if (!open) return;
    refreshIdentity();

    // Auto-refresh when returning from browser or periodically while open
    const pollTimer = window.setInterval(refreshIdentity, 2000);
    const handleFocus = () => refreshIdentity();
    window.addEventListener("focus", handleFocus);

    return () => {
      window.clearInterval(pollTimer);
      window.removeEventListener("focus", handleFocus);
    };
  }, [open]);

  useEffect(() => {
    if (!open || !initialClaimCode) return;
    if (initialClaimCode === "LINKED") {
      refreshIdentity();
    } else {
      setHandoffInput(initialClaimCode);
      setSection("identity");
      setRestoreModalOpen(true);
      void handleClaimHandoff(initialClaimCode);
    }
    onClaimCodeConsumed?.();
  }, [open, initialClaimCode, onClaimCodeConsumed]);

  const handleUnlink = async (provider: "passkey" | "steam" | "google") => {
    if (identityStatus.count <= 1 && confirmUnlink !== provider) {
      setConfirmUnlink(provider);
      return;
    }
    setIdentityLoading(true);
    setIdentityError(null);
    try {
      const res = await unlinkIdentityProvider(provider);
      if (!res.success) {
        setIdentityError(res.error || "Failed to unlink provider.");
      } else {
        setConfirmUnlink(null);
        refreshIdentity();
      }
    } catch (err: unknown) {
      setIdentityError(err instanceof Error ? err.message : "Unlink failed.");
    } finally {
      setIdentityLoading(false);
    }
  };

  const handleLinkPasskey = async () => {
    setIdentityLoading(true);
    setIdentityError(null);
    try {
      const res = await startPasskeyRegistration();
      if (!res.success || !res.challenge) {
        setIdentityError(res.error || "Failed to start passkey registration.");
        return;
      }
      const url = `${LEADERBOARD_API_ORIGIN}/recover.html?mode=register&challenge=${encodeURIComponent(res.challenge)}`;
      openUrl(url).catch(() => {});
    } catch (err: unknown) {
      setIdentityError(err instanceof Error ? err.message : "Failed to start passkey registration.");
    } finally {
      setIdentityLoading(false);
    }
  };

  const handleLinkSteam = async () => {
    setIdentityLoading(true);
    setIdentityError(null);
    try {
      const res = await getSteamLinkUrl();
      if (!res.success || !res.url) {
        setIdentityError(res.error || "Failed to start Steam linking.");
        return;
      }
      openUrl(res.url).catch(() => {});
    } catch (err: unknown) {
      setIdentityError(err instanceof Error ? err.message : "Failed to start Steam linking.");
    } finally {
      setIdentityLoading(false);
    }
  };

  const handleLinkGoogle = async () => {
    setIdentityLoading(true);
    setIdentityError(null);
    try {
      const res = await getGoogleLinkUrl();
      if (!res.success || !res.url) {
        setIdentityError(res.error || "Failed to start Google linking.");
        return;
      }
      openUrl(res.url).catch(() => {});
    } catch (err: unknown) {
      setIdentityError(err instanceof Error ? err.message : "Failed to start Google linking.");
    } finally {
      setIdentityLoading(false);
    }
  };

  const handleClaimHandoff = async (overrideCode?: string | React.MouseEvent) => {
    const code = (typeof overrideCode === "string" ? overrideCode : handoffInput).trim().toUpperCase();
    if (!code) return;
    setClaimStatus({ loading: true });
    try {
      const res = await claimRecoveryHandoff(code);
      if (!res.success) {
        setClaimStatus({ loading: false, error: res.error || "Handoff claim failed." });
      } else {
        setClaimStatus({
          loading: false,
          success: `Handle "${res.handle || "Restored"}" successfully bound to this installation!`,
        });
        if (res.handle) {
          setMachineUsername(res.handle);
          setMachineUsernameState(res.handle);
          await onSaveSettings({
            ...settings,
            machineUsername: res.handle,
          }).catch(() => {});
          const deviceId = getDeviceId();
          const erasureToken = getErasureToken();
          invoke("rebind_identity_vault", {
            deviceId,
            erasureToken,
            machineUsername: res.handle,
          }).catch(() => {});
        }
        refreshIdentity();
        onRefreshUserState().catch(() => {});
        onClaimCodeConsumed?.();
      }
    } catch (err: unknown) {
      setClaimStatus({ loading: false, error: err instanceof Error ? err.message : "Claim failed." });
    }
  };

  useEffect(() => {
    if (!open || section !== "privacy") return;
    const clean = machineUsername.trim().toLowerCase();
    if (clean.length < 3 || clean.length > 24 || !/^[a-z0-9_-]+$/.test(clean)) {
      setUsernameAvailability({
        checking: false,
        available: false,
        reason: "Must be 3-24 characters (lowercase alphanumeric, hyphens, underscores).",
      });
      return;
    }
    // The server authorizes the write with the device and erasure token. Keeping the current
    // handle is always allowed, even though the availability lookup cannot see ownership.
    if (clean === getMachineUsername().trim().toLowerCase()) {
      setUsernameAvailability({ checking: false, available: true });
      return;
    }
    let active = true;
    setUsernameAvailability({ checking: true });
    const timer = window.setTimeout(async () => {
      const res = await checkUsernameAvailability(clean);
      if (active) {
        setUsernameAvailability({
          checking: false,
          available: res.available,
          reason: res.reason,
        });
      }
    }, 400);
    return () => {
      active = false;
      window.clearTimeout(timer);
    };
  }, [machineUsername, open, section]);

  const handleSaveUsername = async () => {
    setUsernameSaveStatus(null);
    setIsSavingUsername(true);
    try {
      const clean = machineUsername.trim().toLowerCase();
      const res = await updateMachineUsername(clean);
      if (res.success) {
        setUsernameSaveStatus("Username updated.");
        await onSaveSettings({
          ...settings,
          machineUsername: clean,
        });
        window.setTimeout(() => setUsernameSaveStatus(null), 3000);
      } else {
        setUsernameSaveStatus(res.error || "Update failed");
      }
    } finally {
      setIsSavingUsername(false);
    }
  };

  useEffect(() => {
    if (!open) return;
    setSection(initialSection);
    setAudioEnabled(questAudio.isEnabled());
    setTelemetryEnabled(isLeaderboardOptedIn());
    setMachineUsernameState(getMachineUsername());
    setRegistryUrl(settings.customRegistryUrl ?? "");
    setCustomMinutes(String(Math.max(1, Math.round((settings.questDurationSeconds || 900) / 60))));
    setTimerMode(
      settings.questDurationSeconds === 0
        ? "continuous"
        : ["600", "900", "1050", "1800", "3600"].includes(String(settings.questDurationSeconds))
          ? String(settings.questDurationSeconds)
          : "custom"
    );
    setSettingsError("");
    setAdvancedStatus("");
  }, [initialSection, open, settings.customRegistryUrl, settings.questDurationSeconds]);

  const handleSettingsTabKeyDown = (event: React.KeyboardEvent<HTMLElement>) => {
    const order = ["ArrowUp", "ArrowDown", "ArrowLeft", "ArrowRight", "Home", "End"];
    if (!order.includes(event.key)) return;
    event.preventDefault();
    const index = SECTIONS.findIndex((item) => item.id === section);
    let next = index;
    if (event.key === "ArrowUp" || event.key === "ArrowLeft") next = (index - 1 + SECTIONS.length) % SECTIONS.length;
    if (event.key === "ArrowDown" || event.key === "ArrowRight") next = (index + 1) % SECTIONS.length;
    if (event.key === "Home") next = 0;
    if (event.key === "End") next = SECTIONS.length - 1;
    const nextId = SECTIONS[next].id;
    setSection(nextId);
    window.requestAnimationFrame(() => {
      navRef.current?.querySelector<HTMLElement>(`[data-tab="${nextId}"]`)?.focus();
    });
  };

  const persistSettings = async (patch: Partial<AppSettings>) => {
    setSettingsError("");
    setBusyAction("settings");
    try {
      await onSaveSettings({ ...settings, ...patch });
      setSettingsSaved(true);
      window.setTimeout(() => setSettingsSaved(false), 1800);
    } catch (error) {
      setSettingsError(toErrorMessage(error));
    } finally {
      setBusyAction(null);
    }
  };

  const runAdvanced = async (label: string, action: () => Promise<string>) => {
    setBusyAction(label);
    setAdvancedStatus("");
    setSettingsError("");
    try {
      setAdvancedStatus(await action());
    } catch (error) {
      setSettingsError(toErrorMessage(error));
    } finally {
      setBusyAction(null);
    }
  };

  const importCatalog = () =>
    runAdvanced("import", async () => {
      const report = await invoke<CatalogImportReport>("import_catalog_file", { path: importPath });
      await onRefreshUserState();
      return `Imported ${report.imported} entries (${report.custom} custom) into the local catalog.`;
    });

  const exportCustom = () =>
    runAdvanced("export-custom", async () => {
      const path = await invoke<string>("export_custom_games");
      return `Custom games saved to ${path}`;
    });

  const exportCatalog = () =>
    runAdvanced("export-catalog", async () => {
      const path = await invoke<string>("export_catalog_snapshot");
      return `Catalog snapshot saved to ${path}`;
    });

  const exportDiagnostics = () =>
    runAdvanced("diagnostics", async () => {
      const path = await invoke<string>("export_diagnostics_bundle");
      return `Diagnostics saved to ${path}`;
    });

  const exportMyData = () =>
    runAdvanced("export-my-data", async () => {
      const [settingsSnapshot, userState] = await Promise.all([
        invoke<Record<string, unknown>>("get_app_settings"),
        invoke<Record<string, unknown>>("get_user_state"),
      ]);
      // The cloud record is fetched only when the user opted in. Erasure identifiers remain local.
      const cloud = isLeaderboardOptedIn()
        ? await fetchMyCloudRecord().catch(() => null)
        : null;
      const payload = {
        schemaVersion: 1,
        exportedAt: new Date().toISOString(),
        application: "LunarQuest",
        local: {
          settings: settingsSnapshot,
          userState,
        },
        cloudRecord: cloud,
      };
      return `Personal data saved to ${await invoke<string>("export_personal_data", { payload })}`;
    });

  const toggleAudio = (enabled: boolean) => {
    setAudioEnabled(enabled);
    questAudio.setEnabled(enabled);
    if (enabled) questAudio.playClaimChime();
    void onSaveSettings({ ...settings, soundEnabled: enabled });
  };

  const runAndClose = (action: () => void) => {
    onOpenChange(false);
    action();
  };

  const releaseChannelCard = (
    <div className="rounded-[var(--control-radius)] border border-[var(--border-subtle)] bg-[var(--surface-sunken)] p-4">
      <div className="flex items-start justify-between gap-3">
        <div>
          <div className="section-label">Release channel</div>
          <p className="mt-1 text-[10px] leading-5 text-[var(--text-tertiary)]">
            Beta receives the next signed patch before it is promoted to stable. Both channels install the
            same minisign-verified binaries; nothing is downloaded from an unverified source.
          </p>
        </div>
        <span
          className={`shrink-0 rounded border px-1.5 py-0.5 font-mono text-[9px] tabular-nums ${
            releaseChannel === "beta"
              ? "border-[var(--border-strong)] bg-[var(--surface-active)] text-[var(--text-primary)]"
              : "border-[var(--border-subtle)] text-[var(--text-tertiary)]"
          }`}
        >
          {releaseChannel === "beta" ? "BETA" : "STABLE"}
        </span>
      </div>
      <div
        role="group"
        aria-label="Release channel"
        className="mt-3 grid grid-cols-2 gap-1 rounded-[var(--control-radius)] border border-[var(--border-subtle)] bg-[var(--surface-canvas)] p-1"
      >
        {(["stable", "beta"] as const).map((channel) => {
          const active = releaseChannel === channel;
          return (
            <button
              key={channel}
              type="button"
              aria-pressed={active}
              onClick={() => {
                if (active) return;
                setChannelStatus("");
                void onSaveSettings({ ...settings, releaseChannel: channel })
                  .then(() => setChannelStatus(`Now tracking the ${channel} channel.`))
                  .catch((error: unknown) =>
                    setChannelStatus(toErrorMessage(error) || "Could not save the channel.")
                  );
              }}
              className={`flex h-8 items-center justify-center rounded-[calc(var(--control-radius)-2px)] border font-mono text-[10px] uppercase tracking-[0.12em] transition-colors ${
                active
                  ? "border-[var(--border-strong)] bg-[var(--surface-active)] text-[var(--text-primary)]"
                  : "border-transparent text-[var(--text-tertiary)] hover:text-[var(--text-secondary)]"
              }`}
            >
              {channel === "stable" ? "Stable" : "Beta"}
            </button>
          );
        })}
      </div>
      {channelStatus && (
        <p className="mt-2 font-mono text-[9.5px] leading-4 text-[var(--text-tertiary)]" role="status">
          {channelStatus}
        </p>
      )}
    </div>
  );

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
              {OS_LABEL[platform.actualOs]} · {platform.arch} · v{appVersion}
            </span>
          }
          primary={<Button onClick={() => onOpenChange(false)}>Done</Button>}
        />
      }
    >
      <div className="flex min-h-[470px]">
        <nav
          ref={navRef}
          role="tablist"
          aria-orientation="vertical"
          aria-label="Settings sections"
          onKeyDown={handleSettingsTabKeyDown}
          className="settings-nav w-[176px] shrink-0 border-r border-[var(--border-subtle)] p-2"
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
              role="tab"
              id={`settings-tab-${item.id}`}
              aria-selected={section === item.id}
              aria-controls={`settings-panel-${item.id}`}
              tabIndex={section === item.id ? 0 : -1}
              data-tab={item.id}
              data-active={section === item.id}
              className="sidebar-item"
              onClick={() => setSection(item.id)}
            >
              <item.icon className="h-4 w-4" />
              <span className="min-w-0 flex-1 truncate">{item.label}</span>
            </button>
          ))}
        </nav>

        <div
          id={`settings-panel-${section}`}
          role="tabpanel"
          aria-labelledby={`settings-tab-${section}`}
          tabIndex={0}
          className="modal-scroll-mask min-w-0 flex-1 overflow-y-auto p-6"
        >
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

              <div className="space-y-4 border-t border-[var(--border-subtle)] pt-4">
                <div>
                  <div className="text-[11px] font-medium text-[var(--text-primary)]">Accessibility</div>
                  <div className="mt-0.5 text-[10px] leading-4 text-[var(--text-tertiary)]">
                    Override the operating-system flags when you need them on—or off—on this device only.
                  </div>
                </div>

                <div className="space-y-2">
                  <div className="flex items-center justify-between">
                    <span className="text-[11px] font-medium text-[var(--text-secondary)]">Reduced motion</span>
                    <span className="font-mono text-[9.5px] text-[var(--text-tertiary)]">
                      {platform.reducedMotionActive ? "Motion reduced" : "Full motion"}
                    </span>
                  </div>
                  <SegmentedControl
                    ariaLabel="Reduced motion"
                    value={platform.reducedMotionPreference}
                    onChange={platform.setReducedMotion}
                    options={[
                      { value: "auto", label: "Auto (OS)" },
                      { value: "on", label: "On" },
                      { value: "off", label: "Off" },
                    ]}
                  />
                  <p className="text-[9.5px] leading-4 text-[var(--text-tertiary)]">
                    Disables tilt, radar sweeps, pulsing dots, and sliding transitions for vestibular and
                    photosensitive users.
                  </p>
                </div>

                <div className="space-y-2">
                  <div className="flex items-center justify-between">
                    <span className="text-[11px] font-medium text-[var(--text-secondary)]">High contrast</span>
                    <span className="font-mono text-[9.5px] text-[var(--text-tertiary)]">
                      {platform.highContrastActive ? "Boosted" : "Standard"}
                    </span>
                  </div>
                  <SegmentedControl
                    ariaLabel="High contrast"
                    value={platform.highContrastPreference}
                    onChange={platform.setHighContrast}
                    options={[
                      { value: "auto", label: "Auto (OS)" },
                      { value: "on", label: "On" },
                      { value: "off", label: "Off" },
                    ]}
                  />
                  <p className="text-[9.5px] leading-4 text-[var(--text-tertiary)]">
                    Lifts hairlines to a visible weight and raises secondary copy to AAA contrast.
                  </p>
                </div>

                <div className="space-y-2">
                  <div className="flex items-center justify-between">
                    <span className="text-[11px] font-medium text-[var(--text-secondary)]">Text size</span>
                    <span className="font-mono text-[9.5px] text-[var(--text-tertiary)]">
                      {platform.textScale === "default"
                        ? "100%"
                        : platform.textScale === "large"
                          ? "115%"
                          : "130%"}
                    </span>
                  </div>
                  <SegmentedControl
                    ariaLabel="Text size"
                    value={platform.textScale}
                    onChange={platform.setTextScale}
                    options={[
                      { value: "default", label: "Default" },
                      { value: "large", label: "Large" },
                      { value: "xlarge", label: "Larger" },
                    ]}
                  />
                </div>
              </div>

              <div className="grid grid-cols-2 gap-px overflow-hidden rounded-[var(--control-radius)] border border-[var(--border-subtle)] bg-[var(--border-subtle)]">
                {[
                  ["Detected OS", OS_LABEL[platform.actualOs]],
                  ["Desktop", platform.desktopEnvironment ?? "Native"],
                  ["Session", platform.sessionType ?? "Desktop"],
                  ["Tiling WM", platform.tilingWm ?? "No"],
                  [
                    "High contrast",
                    platform.highContrastActive
                      ? `On (${platform.highContrastPreference === "auto" ? "OS" : "manual"})`
                      : "Off",
                  ],
                  [
                    "Reduced motion",
                    platform.reducedMotionActive
                      ? `On (${platform.reducedMotionPreference === "auto" ? "OS" : "manual"})`
                      : "Off",
                  ],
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

              <div className="space-y-3 border-b border-[var(--border-subtle)] pb-4">
                <div className="flex items-start gap-3">
                  <Timer className="mt-0.5 h-4 w-4 text-[var(--text-tertiary)]" />
                  <div>
                    <div className="text-[11px] font-medium text-[var(--text-primary)]">Quest session timer</div>
                    <div className="mt-0.5 text-[10px] text-[var(--text-tertiary)]">
                      Standard quest duration is {formatDuration(settings.questDurationSeconds)}. Discord quest completion triggers at 15:00.
                    </div>
                  </div>
                </div>
                <SegmentedControl
                  ariaLabel="Quest session timer"
                  value={timerMode}
                  onChange={(value) => {
                    setTimerMode(value);
                    if (value === "custom") return;
                    void persistSettings({
                      questDurationSeconds: value === "continuous" ? 0 : Number(value),
                    });
                  }}
                  options={[
                    { value: "900", label: "15 min (Standard)" },
                    { value: "600", label: "10 min" },
                    { value: "1050", label: "15m +2.5m buffer" },
                    { value: "1800", label: "30 min" },
                    { value: "3600", label: "60 min" },
                    { value: "custom", label: "Custom" },
                    { value: "continuous", label: "Continuous" },
                  ]}
                />
                {timerMode === "custom" && (
                  <div className="flex items-center gap-2">
                    <Input
                      type="number"
                      min={1}
                      max={1440}
                      value={customMinutes}
                      onChange={(event) => setCustomMinutes(event.target.value)}
                      aria-label="Custom quest minutes"
                      className="w-24 font-mono"
                    />
                    <span className="font-mono text-[9px] uppercase text-[var(--text-tertiary)]">minutes</span>
                    <Button
                      compact
                      disabled={busyAction === "settings"}
                      onClick={() => {
                        const minutes = Number(customMinutes);
                        if (!Number.isFinite(minutes) || minutes < 1 || minutes > 1440) {
                          setSettingsError("Enter between 1 and 1440 minutes.");
                          return;
                        }
                        void persistSettings({ questDurationSeconds: Math.round(minutes * 60) });
                      }}
                    >
                      Apply
                    </Button>
                  </div>
                )}
                {(settingsError || settingsSaved) && (
                  <p
                    role="status"
                    className={`text-[9.5px] ${
                      settingsError ? "text-[var(--warning)]" : "text-[var(--success)]"
                    }`}
                  >
                    {settingsError || "Timer saved locally."}
                  </p>
                )}
              </div>

              <div className="flex items-center justify-between border-b border-[var(--border-subtle)] pb-4">
                <div className="flex items-start gap-3">
                  <Volume2 className="mt-0.5 h-4 w-4 text-[var(--text-tertiary)]" />
                  <div>
                    <div className="text-[11px] font-medium text-[var(--text-primary)]">Quest claim chime</div>
                    <div className="mt-0.5 text-[10px] text-[var(--text-tertiary)]">
                      Play the four-note chime when a session reaches its configured duration.
                    </div>
                  </div>
                </div>
                <Switch checked={audioEnabled} onCheckedChange={toggleAudio} label="Quest claim chime" />
              </div>

              <div className="flex items-center justify-between border-b border-[var(--border-subtle)] pb-4">
                <div className="flex items-start gap-3">
                  <Shield className="mt-0.5 h-4 w-4 text-[var(--text-tertiary)]" />
                  <div>
                    <div className="text-[11px] font-medium text-[var(--text-primary)]">
                      Safe Pace Mode (Recommended)
                    </div>
                    <div className="mt-0.5 text-[10px] text-[var(--text-tertiary)]">
                      Runs one game at a time with a natural completion tail and a human transition pause
                      between queue slots. Leave it on for normal gameplay. Never paste third-party DevTools
                      console scripts — they hook Discord's internal Webpack stores and can trigger quest
                      suspensions.
                    </div>
                  </div>
                </div>
                <Switch
                  checked={settings.safePace}
                  onCheckedChange={(value) => void persistSettings({ safePace: value })}
                  label="Safe Pace Mode"
                />
              </div>

              <div className="space-y-2 border-b border-[var(--border-subtle)] pb-4">
                <div className="flex items-start gap-3">
                  <Monitor className="mt-0.5 h-4 w-4 text-[var(--text-tertiary)]" />
                  <div>
                    <div className="text-[11px] font-medium text-[var(--text-primary)]">Runner overlay</div>
                    <div className="mt-0.5 text-[10px] leading-4 text-[var(--text-tertiary)]">
                      Controls the native session window. Auto animates only on machines with 8+ cores on AC power,
                      and falls back to Themed or Minimal if frames run long.
                    </div>
                  </div>
                </div>
                <SegmentedControl
                  ariaLabel="Runner overlay style"
                  value={settings.runnerOverlay ?? "auto"}
                  onChange={(value) => void persistSettings({ runnerOverlay: value })}
                  options={[
                    { value: "auto", label: "Auto" },
                    { value: "minimal", label: "Minimal" },
                    { value: "themed", label: "Themed" },
                    { value: "animated", label: "Animated" },
                    { value: "card", label: "Card" },
                  ]}
                />
              </div>

              <div className="flex items-center justify-between border-b border-[var(--border-subtle)] pb-4">
                <div className="flex items-start gap-3">
                  <Layers className="mt-0.5 h-4 w-4 text-[var(--text-tertiary)]" />
                  <div>
                    <div className="text-[11px] font-medium text-[var(--text-primary)]">Force parallel queue</div>
                    <div className="mt-0.5 text-[10px] text-[var(--text-tertiary)]">
                      Default runs one quest at a time (15:30 each, then the next). Enable only for advanced testing —
                      concurrent games can starve Discord's credit. Safe Pace Mode takes precedence while it is on.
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
                <button type="button" className="sidebar-item" onClick={() => runAndClose(onOpenSetupGuide)}>
                  <Keyboard className="h-4 w-4" />
                  <span className="flex-1 text-left">Visual setup guide and keyboard workflow</span>
                </button>
              </div>
            </div>
          )}

          {section === "privacy" && (
            <div className="space-y-6">
              <header>
                <h3 className="text-[14px] font-semibold tracking-tight text-[var(--text-primary)]">Privacy &amp; Data</h3>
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

              <div className="rounded-[var(--control-radius)] border border-[var(--border-subtle)] bg-[var(--surface-sunken)] p-3.5 space-y-2.5">
                <div className="flex items-center justify-between">
                  <div className="text-[11px] font-medium text-[var(--text-primary)]">
                    Machine Identity &amp; Unique Handle
                  </div>
                  <span className="font-mono text-[9px] uppercase tracking-wider text-[var(--text-tertiary)]">
                    Edge Registered
                  </span>
                </div>
                <p className="text-[10px] leading-relaxed text-[var(--text-secondary)]">
                  Each machine installation is assigned a globally unique pseudonym on the community ledger. You can customize your handle below.
                </p>
                <div className="flex gap-2">
                  <Input
                    value={machineUsername}
                    onChange={(e) => {
                      setMachineUsernameState(e.target.value.toLowerCase().replace(/[^a-z0-9_-]/g, ""));
                      setUsernameSaveStatus(null);
                    }}
                    maxLength={24}
                    className="font-mono text-[11px]"
                    placeholder="lunar-xxxx"
                    aria-label="Machine username"
                  />
                  <Button
                    compact
                    disabled={isSavingUsername || usernameAvailability.checking || !usernameAvailability.available}
                    onClick={() => void handleSaveUsername()}
                  >
                    {isSavingUsername ? "Saving…" : "Save Identity"}
                  </Button>
                </div>
                <div className="flex items-center justify-between text-[9px] font-mono">
                  {usernameAvailability.checking ? (
                    <span className="text-[var(--text-tertiary)]">Checking availability…</span>
                  ) : usernameAvailability.available ? (
                    <span className="text-[var(--success)]">Handle available &amp; valid</span>
                  ) : (
                    <span className="text-[var(--danger)]">{usernameAvailability.reason || "Invalid handle"}</span>
                  )}
                  {usernameSaveStatus && (
                    <span className={usernameSaveStatus.toLowerCase().includes("updated") || usernameSaveStatus.toLowerCase().includes("saved") ? "text-[var(--success)]" : "text-[var(--danger)]"}>
                      {usernameSaveStatus}
                    </span>
                  )}
                </div>
              </div>

              <div className="rounded-[var(--control-radius)] border border-[var(--border-subtle)] bg-[var(--surface-sunken)] p-3.5 space-y-2.5">
                <div className="text-[11px] font-medium text-[var(--text-primary)]">Your data, in your hands</div>
                <p className="text-[10px] leading-5 text-[var(--text-secondary)]">
                  Export a portable JSON copy of your local settings, library, ledger, and any opted-in
                  cloud record. Nothing is uploaded to Project Lunar.
                </p>
                <Button
                  compact
                  icon={<Download className="h-3.5 w-3.5" />}
                  disabled={busyAction !== null}
                  onClick={() => void exportMyData()}
                >
                  {busyAction === "export-my-data" ? "Preparing export…" : "Export My Data (JSON)"}
                </Button>
                {(advancedStatus || settingsError) && (
                  <p role="status" className={`break-words text-[9.5px] leading-4 ${settingsError ? "text-[var(--warning)]" : "text-[var(--success)]"}`}>
                    {settingsError || advancedStatus}
                  </p>
                )}
              </div>

              <ErasurePanel onErased={() => setTelemetryEnabled(false)} />

              <Button variant="ghost" className="justify-start" icon={<Scale className="h-4 w-4" />} onClick={() => runAndClose(onOpenLegal)}>
                Open legal, EULA, and data charter
              </Button>
            </div>
          )}

          {section === "identity" && (
            <div className="space-y-6">
              <header className="flex items-start justify-between gap-4">
                <div>
                  <h3 className="text-[14px] font-semibold tracking-tight text-[var(--text-primary)]">Identity &amp; Recovery</h3>
                  <p className="mt-1 text-[11px] leading-5 text-[var(--text-secondary)]">
                    Unified zero-PII identity recovery. Bind external providers to retain and restore your handle and leaderboard ranking across installations.
                  </p>
                </div>
                <div className="flex items-center gap-2 shrink-0">
                  <Button
                    compact
                    variant="ghost"
                    icon={<RefreshCw className={`h-3 w-3 ${identityLoading ? "animate-spin" : ""}`} />}
                    onClick={refreshIdentity}
                    title="Refresh link status"
                  >
                    Refresh
                  </Button>
                  <span
                    className={`inline-flex items-center gap-1.5 rounded border px-2.5 py-1 font-mono text-[9px] uppercase tracking-wider tabular-nums ${
                      isVaultActive
                        ? "border-white/20 bg-white/10 text-white"
                        : "border-white/10 bg-white/5 text-[var(--text-tertiary)]"
                    }`}
                  >
                    <ShieldCheck className="h-3 w-3" />
                    {isVaultActive ? "OS VAULT PROTECTED" : "LOCAL KEY FILE"}
                  </span>
                </div>
              </header>

              {identityError && (
                <div className="rounded border border-red-500/30 bg-red-500/10 p-3 text-[11px] text-red-300">
                  {identityError}
                </div>
              )}

              {confirmUnlink && (
                <div className="rounded border border-white/20 bg-[var(--surface-sunken)] p-3.5 space-y-2">
                  <div className="text-[11px] font-semibold text-white">
                    Unlink Last Recovery Method?
                  </div>
                  <p className="text-[10.5px] leading-relaxed text-[var(--text-secondary)]">
                    Unlinking your only recovery provider means your handle and leaderboard rank cannot be recovered if this local installation is lost or reinstalled.
                  </p>
                  <div className="flex gap-2 pt-1">
                    <Button
                      compact
                      variant="danger"
                      disabled={identityLoading}
                      onClick={() => handleUnlink(confirmUnlink)}
                    >
                      Confirm Unlink
                    </Button>
                    <Button
                      compact
                      variant="ghost"
                      onClick={() => setConfirmUnlink(null)}
                    >
                      Cancel
                    </Button>
                  </div>
                </div>
              )}

              <div className="space-y-2.5">
                {/* 1. Passkey */}
                <div className="flex items-center justify-between rounded-[var(--control-radius)] border border-[var(--border-subtle)] bg-[var(--surface-sunken)] p-3.5">
                  <div className="flex items-start gap-3">
                    <Fingerprint className="mt-0.5 h-4 w-4 shrink-0 text-white" />
                    <div>
                      <div className="text-[11px] font-medium text-[var(--text-primary)]">
                        Passkey (Biometric / Hardware Key)
                      </div>
                      <p className="mt-0.5 text-[10px] text-[var(--text-secondary)]">
                        FIDO2 WebAuthn cryptographic key bound to this device identity.
                      </p>
                    </div>
                  </div>
                  <div className="flex items-center gap-3">
                    <span
                      className={`font-mono text-[9px] uppercase tracking-wider px-2 py-0.5 rounded border tabular-nums ${
                        identityStatus.passkey
                          ? "border-white/25 bg-white/10 text-white"
                          : "border-white/10 bg-white/5 text-[var(--text-tertiary)]"
                      }`}
                    >
                      {identityStatus.passkey ? "LINKED" : "NOT LINKED"}
                    </span>
                    {identityStatus.passkey ? (
                      <Button
                        compact
                        variant={confirmUnlink === "passkey" ? "danger" : "ghost"}
                        disabled={identityLoading}
                        onClick={() => handleUnlink("passkey")}
                      >
                        {confirmUnlink === "passkey" ? "Confirm?" : "Unlink"}
                      </Button>
                    ) : (
                      <Button
                        compact
                        disabled={identityLoading}
                        onClick={handleLinkPasskey}
                      >
                        Link
                      </Button>
                    )}
                  </div>
                </div>

                {/* 2. Steam */}
                <div className="flex items-center justify-between rounded-[var(--control-radius)] border border-[var(--border-subtle)] bg-[var(--surface-sunken)] p-3.5">
                  <div className="flex items-start gap-3">
                    <Key className="mt-0.5 h-4 w-4 shrink-0 text-white" />
                    <div>
                      <div className="text-[11px] font-medium text-[var(--text-primary)]">
                        Steam Identity (Blind-Hashed)
                      </div>
                      <p className="mt-0.5 text-[10px] text-[var(--text-secondary)]">
                        Zero-PII Steam OpenID 2.0 with HMAC pepper hashing. Never stores raw SteamID64.
                      </p>
                    </div>
                  </div>
                  <div className="flex items-center gap-3">
                    <span
                      className={`font-mono text-[9px] uppercase tracking-wider px-2 py-0.5 rounded border tabular-nums ${
                        identityStatus.steam
                          ? "border-white/25 bg-white/10 text-white"
                          : "border-white/10 bg-white/5 text-[var(--text-tertiary)]"
                      }`}
                    >
                      {identityStatus.steam ? "LINKED" : "NOT LINKED"}
                    </span>
                    {identityStatus.steam ? (
                      <Button
                        compact
                        variant={confirmUnlink === "steam" ? "danger" : "ghost"}
                        disabled={identityLoading}
                        onClick={() => handleUnlink("steam")}
                      >
                        {confirmUnlink === "steam" ? "Confirm?" : "Unlink"}
                      </Button>
                    ) : (
                      <Button
                        compact
                        disabled={identityLoading}
                        onClick={handleLinkSteam}
                      >
                        Link
                      </Button>
                    )}
                  </div>
                </div>

                {/* 3. Google */}
                <div className="flex items-center justify-between rounded-[var(--control-radius)] border border-[var(--border-subtle)] bg-[var(--surface-sunken)] p-3.5">
                  <div className="flex items-start gap-3">
                    <Shield className="mt-0.5 h-4 w-4 shrink-0 text-white" />
                    <div>
                      <div className="text-[11px] font-medium text-[var(--text-primary)]">
                        Google Identity (Blind-Hashed)
                      </div>
                      <p className="mt-0.5 text-[10px] text-[var(--text-secondary)]">
                        Minimal openid scope ONLY. Instant token revocation and HMAC-SHA256 subject hashing.
                      </p>
                    </div>
                  </div>
                  <div className="flex items-center gap-3">
                    <span
                      className={`font-mono text-[9px] uppercase tracking-wider px-2 py-0.5 rounded border tabular-nums ${
                        identityStatus.google
                          ? "border-white/25 bg-white/10 text-white"
                          : "border-white/10 bg-white/5 text-[var(--text-tertiary)]"
                      }`}
                    >
                      {identityStatus.google ? "LINKED" : "NOT LINKED"}
                    </span>
                    {identityStatus.google ? (
                      <Button
                        compact
                        variant={confirmUnlink === "google" ? "danger" : "ghost"}
                        disabled={identityLoading}
                        onClick={() => handleUnlink("google")}
                      >
                        {confirmUnlink === "google" ? "Confirm?" : "Unlink"}
                      </Button>
                    ) : (
                      <Button
                        compact
                        disabled={identityLoading}
                        onClick={handleLinkGoogle}
                      >
                        Link
                      </Button>
                    )}
                  </div>
                </div>
              </div>

              {/* Restore Existing Handle Section */}
              <div className="rounded-[var(--control-radius)] border border-[var(--border-subtle)] bg-[var(--surface-sunken)] p-3.5 space-y-3">
                <div className="flex items-center justify-between">
                  <div className="text-[11px] font-medium text-[var(--text-primary)]">
                    Restore Existing Handle
                  </div>
                  <span className="font-mono text-[9px] uppercase tracking-wider text-[var(--text-tertiary)]">
                    Re-bind Installation
                  </span>
                </div>
                <p className="text-[10px] leading-relaxed text-[var(--text-secondary)]">
                  On fresh installs, authenticate via our web portal with your linked provider to generate an 8-character handoff code, or let deep-linking auto-restore your profile.
                </p>

                <div className="flex flex-col gap-2.5 sm:flex-row">
                  <Button
                    compact
                    icon={<ExternalLink className="h-3 w-3" />}
                    onClick={() => {
                      openUrl(`${LEADERBOARD_API_ORIGIN}/recover.html`).catch(() => {});
                    }}
                  >
                    Open Recovery Portal
                  </Button>
                  <Button
                    compact
                    variant="secondary"
                    onClick={() => setRestoreModalOpen(true)}
                  >
                    Enter Handoff Code
                  </Button>
                </div>
              </div>

              {/* Restore Modal Dialog */}
              {restoreModalOpen && (
                <div className="rounded-[var(--control-radius)] border border-white/20 bg-[#0C0D10] p-4 space-y-3">
                  <div className="flex items-center justify-between border-b border-white/10 pb-2">
                    <span className="text-[12px] font-semibold text-white">Enter One-Time Handoff Code</span>
                    <button
                      type="button"
                      className="text-[11px] text-[var(--text-tertiary)] hover:text-white"
                      onClick={() => {
                        setRestoreModalOpen(false);
                        onClaimCodeConsumed?.();
                      }}
                    >
                      Close
                    </button>
                  </div>
                  <p className="text-[10.5px] text-[var(--text-secondary)]">
                    Paste the 8-character code displayed on the recovery portal (valid for 5 minutes).
                  </p>
                  <div className="flex gap-2">
                    <Input
                      value={handoffInput}
                      onChange={(e) => setHandoffInput(e.target.value.toUpperCase().replace(/[^A-Z0-9]/g, "").slice(0, 8))}
                      maxLength={8}
                      placeholder="e.g. 7K9X2M4P"
                      className="font-mono text-[12px] tracking-wider uppercase text-center"
                    />
                    <Button
                      compact
                      disabled={claimStatus.loading || handoffInput.trim().length < 6}
                      onClick={handleClaimHandoff}
                    >
                      {claimStatus.loading ? "Claiming…" : "Claim Handle"}
                    </Button>
                  </div>
                  {claimStatus.error && (
                    <p className="text-[10px] text-red-400">{claimStatus.error}</p>
                  )}
                  {claimStatus.success && (
                    <p className="text-[10px] text-green-400">{claimStatus.success}</p>
                  )}
                </div>
              )}
            </div>
          )}

          {section === "updates" && (
            <div className="space-y-4">
              <header>
                <h3 className="text-[14px] font-semibold tracking-tight text-[var(--text-primary)]">Updates</h3>
                <p className="mt-1 text-[11px] leading-5 text-[var(--text-secondary)]">
                  Choose a release channel and verify the signed updater feed. The channel only selects which edge
                  feed is consulted; both feeds carry the same minisign key.
                </p>
              </header>

              {releaseChannelCard}

              <div className="space-y-2">
                <button type="button" className="sidebar-item" onClick={() => runAndClose(onOpenUpdate)}>
                  <Download className="h-4 w-4" />
                  <span className="flex-1 text-left">Check for updates</span>
                </button>
                <button type="button" className="sidebar-item" onClick={() => runAndClose(onOpenChangelog)}>
                  <Check className="h-4 w-4" />
                  <span className="flex-1 text-left">Changelog</span>
                </button>
              </div>

              <div className="rounded-[var(--control-radius)] border border-[var(--border-subtle)] bg-[var(--surface-sunken)] p-4">
                <div className="section-label">Verification</div>
                <ul className="mt-2 space-y-1.5 text-[10px] leading-5 text-[var(--text-tertiary)]">
                  <li>Manifests are re-signed and verified before any feed is written.</li>
                  <li>Partial rollouts are deterministic per device and never shared through the CDN.</li>
                  <li>Halt sets a channel to 0%, returning no manifest at all.</li>
                </ul>
              </div>
            </div>
          )}

          {section === "advanced" && (
            <div className="space-y-6">
              <header>
                <h3 className="text-[14px] font-semibold tracking-tight text-[var(--text-primary)]">Advanced</h3>
                <p className="mt-1 text-[11px] leading-5 text-[var(--text-secondary)]">
                  Offline escape hatches. Every option here works without LunarQuest servers.
                </p>
              </header>

              <div className="space-y-2 border-b border-[var(--border-subtle)] pb-4">
                <div className="flex items-start gap-3">
                  <Globe className="mt-0.5 h-4 w-4 text-[var(--text-tertiary)]" />
                  <div>
                    <div className="text-[11px] font-medium text-[var(--text-primary)]">Custom registry URL</div>
                    <div className="mt-0.5 text-[10px] leading-5 text-[var(--text-tertiary)]">
                      Optional HTTPS endpoint tried before Discord's v10, v9, and unversioned APIs. If every
                      endpoint disappears, the last-known-good cache and the bundled baseline still work.
                    </div>
                  </div>
                </div>
                <Input
                  value={registryUrl}
                  onChange={(event) => setRegistryUrl(event.target.value)}
                  placeholder="https://example.com/detectable.json"
                  className="font-mono"
                  aria-label="Custom registry URL"
                />
                <div className="flex flex-wrap gap-1.5">
                  <Button
                    compact
                    icon={<Check className="h-3.5 w-3.5" />}
                    disabled={busyAction === "settings"}
                    onClick={() =>
                      void persistSettings({
                        customRegistryUrl: registryUrl.trim() ? registryUrl.trim() : null,
                      })
                    }
                  >
                    Save registry
                  </Button>
                  <Button
                    compact
                    variant="ghost"
                    onClick={() => {
                      setRegistryUrl("");
                      void persistSettings({ customRegistryUrl: null });
                    }}
                  >
                    Use defaults
                  </Button>
                </div>
              </div>

              <div className="space-y-2 border-b border-[var(--border-subtle)] pb-4">
                <div className="flex items-start gap-3">
                  <FileJson className="mt-0.5 h-4 w-4 text-[var(--text-tertiary)]" />
                  <div>
                    <div className="text-[11px] font-medium text-[var(--text-primary)]">Import JSON catalog</div>
                    <div className="mt-0.5 text-[10px] leading-5 text-[var(--text-tertiary)]">
                      Load a local detectable.json or custom_games.json file and merge it into your library.
                    </div>
                  </div>
                </div>
                <Input
                  value={importPath}
                  onChange={(event) => setImportPath(event.target.value)}
                  placeholder="/Users/you/Downloads/LunarQuest-detectable.json"
                  className="font-mono"
                  aria-label="Catalog file path"
                />
                <Button
                  compact
                  icon={<Upload className="h-3.5 w-3.5" />}
                  disabled={busyAction === "import" || !importPath.trim()}
                  onClick={() => void importCatalog()}
                >
                  {busyAction === "import" ? "Importing" : "Import catalog"}
                </Button>
              </div>

              <div className="space-y-2">
                <div className="section-label">Export</div>
                <div className="grid gap-1.5 sm:grid-cols-2">
                  <Button
                    compact
                    icon={<Download className="h-3.5 w-3.5" />}
                    disabled={busyAction !== null}
                    onClick={() => void exportCustom()}
                  >
                    Custom games JSON
                  </Button>
                  <Button
                    compact
                    icon={<Download className="h-3.5 w-3.5" />}
                    disabled={busyAction !== null}
                    onClick={() => void exportCatalog()}
                  >
                    Catalog snapshot
                  </Button>
                  <Button
                    compact
                    icon={<Activity className="h-3.5 w-3.5" />}
                    disabled={busyAction !== null}
                    onClick={() => void exportDiagnostics()}
                  >
                    Local diagnostics JSON
                  </Button>
                </div>
                <p className="text-[9.5px] leading-4 text-[var(--text-tertiary)]">
                  Exports land in your Downloads folder. Diagnostics never include Discord tokens, credentials,
                  sandbox paths, or filesystem contents.
                </p>
              </div>

              {/* ── Complete Local Data Purge / Uninstall Helper ── */}
              <div className="space-y-3 rounded-[var(--control-radius)] border border-[var(--danger)]/30 bg-[var(--surface-sunken)] p-3">
                <div className="flex items-start gap-2.5">
                  <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0 text-[var(--danger)]" />
                  <div>
                    <div className="text-[11px] font-semibold text-[var(--text-primary)]">
                      Uninstall &amp; Wipe Local Data
                    </div>
                    <p className="mt-0.5 text-[10px] leading-4 text-[var(--text-secondary)]">
                      Terminates all active quest runners, deletes the GameLaunchers sandbox folder, and expunges all
                      local settings, cache, logs, and state files cleanly.
                    </p>
                  </div>
                </div>

                {wipeStep === 0 && (
                  <Button
                    compact
                    variant="danger"
                    icon={<Trash2 className="h-3.5 w-3.5" />}
                    onClick={() => setWipeStep(1)}
                  >
                    Wipe all local data…
                  </Button>
                )}

                {wipeStep === 1 && (
                  <div className="space-y-2 rounded border border-[var(--danger)]/50 bg-[var(--surface-raised)] p-2.5">
                    <p className="text-[10px] font-medium text-[var(--danger)]">
                      Step 1 of 2: Are you sure? This action cannot be reversed.
                    </p>
                    <div className="flex gap-2">
                      <Button
                        compact
                        variant="danger"
                        onClick={() => setWipeStep(2)}
                      >
                        Confirm wipe
                      </Button>
                      <Button
                        compact
                        variant="ghost"
                        onClick={() => setWipeStep(0)}
                      >
                        Cancel
                      </Button>
                    </div>
                  </div>
                )}

                {wipeStep === 2 && (
                  <div className="space-y-2 rounded border border-[var(--danger)] bg-[var(--surface-raised)] p-2.5">
                    <p className="text-[10px] font-medium text-[var(--danger)]">
                      Final confirmation: Click &quot;Execute complete purge&quot; to expunge all local data now.
                    </p>
                    <div className="flex gap-2">
                      <Button
                        compact
                        variant="danger"
                        disabled={isWiping}
                        onClick={async () => {
                          setIsWiping(true);
                          setWipeStatus(null);
                          try {
                            const res = await invoke<string>("wipe_local_application_data");
                            setWipeStatus(res || "Local data purged cleanly.");
                            setWipeStep(0);
                            setTimeout(() => {
                              window.location.reload();
                            }, 1500);
                          } catch (err) {
                            setWipeStatus(`Wipe failed: ${toErrorMessage(err)}`);
                          } finally {
                            setIsWiping(false);
                          }
                        }}
                      >
                        {isWiping ? "Purging…" : "Execute complete purge"}
                      </Button>
                      <Button
                        compact
                        variant="ghost"
                        disabled={isWiping}
                        onClick={() => setWipeStep(0)}
                      >
                        Cancel
                      </Button>
                    </div>
                  </div>
                )}

                {wipeStatus && (
                  <p className="text-[10px] text-[var(--text-secondary)] font-mono">
                    {wipeStatus}
                  </p>
                )}
              </div>

              {(settingsError || advancedStatus) && (
                <p
                  role="status"
                  className={`break-words text-[9.5px] leading-4 ${
                    settingsError ? "text-[var(--warning)]" : "text-[var(--success)]"
                  }`}
                >
                  {settingsError || advancedStatus}
                </p>
              )}
            </div>
          )}

          {section === "about" && (
            <div className="space-y-4">
              <header>
                <h3 className="text-[14px] font-semibold tracking-tight text-[var(--text-primary)]">About LunarQuest</h3>
                <p className="mt-1 text-[11px] leading-5 text-[var(--text-secondary)]">
                  Independent desktop companion for local Discord quest orchestration. Developed and published by{" "}
                  <a href="https://github.com/The-Lunar-Org" target="_blank" rel="noopener noreferrer" className="underline underline-offset-2 hover:text-[var(--text-primary)]">
                    The Lunar Org
                  </a>.
                </p>
              </header>

              <div className="rounded-[var(--control-radius)] border border-[var(--border-subtle)] bg-[var(--surface-sunken)] p-4">
                <div className="section-label">Build</div>
                <div className="mt-1 font-mono text-[22px] tracking-tight text-[var(--text-primary)]">
                  v{appVersion}
                </div>
                <div className="mt-1 flex items-center gap-1.5 text-[10.5px] text-[var(--text-tertiary)]">
                  <span>
                    {OS_LABEL[platform.actualOs]} · {platform.arch} · {platform.runtime === "tauri" ? "Tauri" : "Web preview"}
                  </span>
                  {releaseChannel === "beta" && (
                    <span className="rounded border border-[var(--border-strong)] bg-[var(--surface-active)] px-1 py-0.5 font-mono text-[8px] font-semibold uppercase tracking-[0.12em] text-[var(--text-secondary)]">
                      Beta
                    </span>
                  )}
                </div>
              </div>

              <div className="rounded-[var(--control-radius)] border border-[var(--border-subtle)] bg-[var(--surface-sunken)] p-4">
                <div className="flex items-start justify-between gap-3">
                  <div>
                    <div className="section-label">Release channel</div>
                    <p className="mt-1 text-[10px] leading-5 text-[var(--text-tertiary)]">
                      Beta receives the next signed patch before it is promoted to stable. Both channels install
                      the same minisign-verified binaries; nothing is downloaded from an unverified source.
                    </p>
                  </div>
                  <span
                    className={`shrink-0 rounded border px-1.5 py-0.5 font-mono text-[9px] tabular-nums ${
                      releaseChannel === "beta"
                        ? "border-[var(--border-strong)] bg-[var(--surface-active)] text-[var(--text-primary)]"
                        : "border-[var(--border-subtle)] text-[var(--text-tertiary)]"
                    }`}
                  >
                    {releaseChannel === "beta" ? "BETA" : "STABLE"}
                  </span>
                </div>
                <div
                  role="group"
                  aria-label="Release channel"
                  className="mt-3 grid grid-cols-2 gap-1 rounded-[var(--control-radius)] border border-[var(--border-subtle)] bg-[var(--surface-canvas)] p-1"
                >
                  {(["stable", "beta"] as const).map((channel) => {
                    const active = releaseChannel === channel;
                    return (
                      <button
                        key={channel}
                        type="button"
                        aria-pressed={active}
                        onClick={() => {
                          if (active) return;
                          setChannelStatus("");
                          void onSaveSettings({ ...settings, releaseChannel: channel })
                            .then(() => setChannelStatus(`Now tracking the ${channel} channel.`))
                            .catch((error: unknown) =>
                              setChannelStatus(toErrorMessage(error) || "Could not save the channel.")
                            );
                        }}
                        className={`flex h-8 items-center justify-center rounded-[calc(var(--control-radius)-2px)] border font-mono text-[10px] uppercase tracking-[0.12em] transition-colors ${
                          active
                            ? "border-[var(--border-strong)] bg-[var(--surface-active)] text-[var(--text-primary)]"
                            : "border-transparent text-[var(--text-tertiary)] hover:text-[var(--text-secondary)]"
                        }`}
                      >
                        {channel === "stable" ? "Stable" : "Beta"}
                      </button>
                    );
                  })}
                </div>
                {channelStatus && (
                  <p className="mt-2 font-mono text-[9.5px] leading-4 text-[var(--text-tertiary)]" role="status">
                    {channelStatus}
                  </p>
                )}
              </div>

              <div className="space-y-2">
                <button type="button" className="sidebar-item" onClick={() => runAndClose(onOpenUpdate)}>
                  <Download className="h-4 w-4" />
                  <span className="flex-1 text-left">Check for updates</span>
                </button>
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
                {NON_AFFILIATION_NOTICE}
              </p>
              <p className="text-[10px] leading-5 text-[var(--text-tertiary)]">
                Organization: <a className="underline underline-offset-2" href="https://github.com/The-Lunar-Org" target="_blank" rel="noopener noreferrer">The Lunar Org (GitHub)</a> · Legal contact: <a className="underline underline-offset-2" href={`mailto:${LEGAL_CONTACT_EMAIL}`}>{LEGAL_CONTACT_EMAIL}</a>
              </p>
            </div>
          )}
          </div>
        </div>
      </div>
    </Dialog>
  );
};
