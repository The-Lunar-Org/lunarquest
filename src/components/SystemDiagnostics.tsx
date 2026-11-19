import React, { useEffect, useMemo, useRef, useState } from "react";
import { invoke } from "@tauri-apps/api/core";
import {
  Activity,
  AlertCircle,
  CheckCircle2,
  Download,
  HardDrive,
  Monitor,
  Radio,
  RefreshCw,
  Shield,
  Terminal,
  Zap,
} from "lucide-react";
import { SystemDiagnosticInfo, DiscordClientReport, DiscordIpcStatus } from "../types";
import { usePlatform } from "../platform/PlatformProvider";
import { toErrorMessage } from "../lib/errors";
import { Button } from "./ui/Button";
import {
  isLeaderboardOptedIn,
  sendTelemetryHeartbeat,
  getTelemetryLogs,
  clearTelemetryLogs,
  subscribeTelemetryLogs,
  type TelemetryLogEntry,
  LEADERBOARD_API_ORIGIN,
} from "../lib/telemetry";

interface SystemDiagnosticsProps {
  systemInfo: SystemDiagnosticInfo | null;
  ipcStatus: DiscordIpcStatus | null;
  clientReport?: DiscordClientReport | null;
  preferredSocketSlot?: number | null;
  onSelectSocketSlot?: (slot: number | null) => void;
  onRefresh: () => void | Promise<void>;
  isRefreshing: boolean;
}

function platformLabel(os?: string): string {
  const value = (os ?? "").toLowerCase();
  if (value.includes("mac") || value.includes("darwin")) return "macOS";
  if (value.includes("win")) return "Windows";
  if (value.includes("linux")) return "Linux";
  return "Unknown";
}

function architectureLabel(os: string | undefined, arch: string | undefined): string {
  const platform = (os ?? "").toLowerCase();
  const value = arch || "unknown";
  if (platform.includes("mac") || platform.includes("darwin")) {
    return `Apple ${value === "aarch64" ? "Silicon" : value} / Mach-O`;
  }
  if (platform.includes("win")) return `${value} / PE32+`;
  return `${value} / ELF`;
}

function sandboxPath(os: string | undefined): string {
  const platform = (os ?? "").toLowerCase();
  if (platform.includes("mac") || platform.includes("darwin")) {
    return "~/Library/Application Support/com.projectlunar.lunarquest";
  }
  if (platform.includes("win")) return "%APPDATA%\\com.projectlunar.lunarquest";
  return "~/.local/share/com.projectlunar.lunarquest";
}

function parseSocketSlot(status: DiscordIpcStatus | null): number {
  if (!status?.is_connected || !status.socket_path) return -1;
  const match = status.socket_path.match(/(\d+)(?!.*\d)/);
  return match ? Number(match[1]) : 0;
}

const TopologySchematic: React.FC<{
  connected: boolean;
  discordRunning: boolean;
  activeSlot: number;
  availableSlots: number[];
  scanning: boolean;
  clientLabel: string;
  arpcBridge: boolean;
}> = ({
  connected,
  discordRunning,
  activeSlot,
  availableSlots,
  scanning,
  clientLabel,
  arpcBridge,
}) => (
  <svg
    viewBox="0 0 900 244"
    className="h-[210px] w-full min-w-[680px]"
    role="img"
    aria-label="Live IPC topology from LunarQuest core through the Discord socket pool to the Discord client and native runner."
  >
    <defs>
      <pattern id="topology-grid" width="28" height="28" patternUnits="userSpaceOnUse">
        <path d="M28 0H0V28" fill="none" stroke="rgba(255,255,255,0.035)" strokeWidth="1" />
      </pattern>
      <radialGradient id="topology-glow">
        <stop offset="0%" stopColor="rgba(255,255,255,0.11)" />
        <stop offset="100%" stopColor="rgba(255,255,255,0)" />
      </radialGradient>
    </defs>
    <rect width="900" height="244" fill="url(#topology-grid)" />
    <circle cx="120" cy="122" r="92" fill="url(#topology-glow)" />
    <circle cx="450" cy="122" r="92" fill="url(#topology-glow)" opacity={scanning ? 0.9 : 0.45} />
    <circle cx="774" cy="122" r="108" fill="url(#topology-glow)" opacity="0.5" />

    <path
      d="M182 122 C258 122 320 122 374 122"
      fill="none"
      stroke={connected ? "rgba(255,255,255,0.48)" : "rgba(255,255,255,0.18)"}
      strokeWidth="1"
    />
    <path
      d="M526 112 C610 112 646 77 704 77"
      fill="none"
      stroke={connected ? "rgba(255,255,255,0.48)" : "rgba(255,255,255,0.18)"}
      strokeWidth="1"
    />
    <path
      d="M526 132 C610 132 646 167 704 167"
      fill="none"
      stroke={connected ? "rgba(255,255,255,0.36)" : "rgba(255,255,255,0.13)"}
      strokeWidth="1"
    />
    <path
      className="telemetry-flow"
      d="M182 122 C258 122 320 122 374 122 M526 112 C610 112 646 77 704 77"
      fill="none"
      stroke={connected ? "rgba(255,255,255,0.7)" : "rgba(255,255,255,0.14)"}
      strokeWidth="1"
    />

    <g>
      <rect x="48" y="88" width="134" height="68" rx="5" fill="#0b0c0f" stroke="rgba(255,255,255,0.14)" />
      <rect x="48" y="88" width="134" height="1" rx="0.5" fill="rgba(255,255,255,0.16)" />
      <circle cx="66" cy="108" r="3" fill={connected ? "rgba(255,255,255,0.85)" : "rgba(255,255,255,0.25)"} />
      <text x="77" y="112" fill="rgba(255,255,255,0.42)" fontSize="7" fontFamily="var(--font-code)" letterSpacing="1">
        LUNARQUEST CORE
      </text>
      <text x="66" y="134" fill="rgba(255,255,255,0.86)" fontSize="11" fontFamily="var(--font-sans)">
        Local runtime
      </text>
      <text x="66" y="146" fill="rgba(255,255,255,0.34)" fontSize="7" fontFamily="var(--font-code)">
        {connected ? "PRESENCE WRITER ACTIVE" : "PRESENCE WRITER IDLE"}
      </text>
    </g>

    <g>
      <rect x="374" y="80" width="152" height="84" rx="5" fill="#0b0c0f" stroke="rgba(255,255,255,0.17)" />
      <rect x="374" y="80" width="152" height="1" rx="0.5" fill="rgba(255,255,255,0.18)" />
      <text x="390" y="98" fill="rgba(255,255,255,0.38)" fontSize="7" fontFamily="var(--font-code)" letterSpacing="1">
        SOCKET POOL
      </text>
      <text x="390" y="118" fill="rgba(255,255,255,0.88)" fontSize="11" fontFamily="var(--font-sans)">
        discord-ipc-0..9
      </text>
      <g transform="translate(390 133)">
        {Array.from({ length: 10 }, (_, index) => {
          const live = availableSlots.includes(index) || (connected && index === activeSlot);
          return (
            <rect
              key={index}
              x={index * 12}
              y="0"
              width="8"
              height="12"
              rx="1"
              fill={
                live
                  ? "rgba(255,255,255,0.88)"
                  : scanning && index === activeSlot + 1
                    ? "rgba(255,255,255,0.4)"
                    : "rgba(255,255,255,0.08)"
              }
              stroke={live ? "rgba(255,255,255,0.8)" : "rgba(255,255,255,0.1)"}
              strokeWidth="0.7"
            />
          );
        })}
      </g>
      <text x="390" y="157" fill="rgba(255,255,255,0.34)" fontSize="7" fontFamily="var(--font-code)">
        {connected
          ? `SLOT ${activeSlot} ACTIVE`
          : availableSlots.length > 0
            ? `${availableSlots.length} LIVE SOCKET${availableSlots.length === 1 ? "" : "S"}`
            : "SCANNING / IDLE"}
      </text>
    </g>

    <g>
      <rect x="704" y="54" width="150" height="46" rx="5" fill="#0b0c0f" stroke="rgba(255,255,255,0.1)" />
      <circle cx="720" cy="73" r="2.5" fill={discordRunning ? "rgba(255,255,255,0.8)" : "rgba(255,255,255,0.2)"} />
      <text x="730" y="77" fill="rgba(255,255,255,0.82)" fontSize="8.5" fontFamily="var(--font-sans)">
        {discordRunning ? clientLabel.slice(0, 21) : "Discord client"}
      </text>
      <text x="720" y="91" fill="rgba(255,255,255,0.34)" fontSize="7" fontFamily="var(--font-code)">
        {!discordRunning
          ? "NOT DETECTED"
          : arpcBridge
            ? "arRPC BRIDGE"
            : "NATIVE PROCESS SCANNER"}
      </text>
    </g>

    <g>
      <rect x="704" y="144" width="150" height="46" rx="5" fill="#0b0c0f" stroke="rgba(255,255,255,0.1)" />
      <circle cx="720" cy="163" r="2.5" fill={connected ? "rgba(255,255,255,0.7)" : "rgba(255,255,255,0.2)"} />
      <text x="730" y="167" fill="rgba(255,255,255,0.82)" fontSize="10" fontFamily="var(--font-sans)">
        Native runner
      </text>
      <text x="720" y="181" fill="rgba(255,255,255,0.34)" fontSize="7" fontFamily="var(--font-code)">
        WINDOW + PID
      </text>
    </g>

    <text x="66" y="224" fill="rgba(255,255,255,0.22)" fontSize="6.5" fontFamily="var(--font-code)" letterSpacing="1.2">
      READ-ONLY SIGNAL PATH / NO TOKEN ACCESS
    </text>
    <text x="816" y="224" textAnchor="end" fill="rgba(255,255,255,0.22)" fontSize="6.5" fontFamily="var(--font-code)">
      {connected ? "STREAM OPEN" : "STREAM IDLE"}
    </text>
  </svg>
);

export const SystemDiagnostics: React.FC<SystemDiagnosticsProps> = ({
  systemInfo,
  ipcStatus,
  clientReport,
  preferredSocketSlot = null,
  onSelectSocketSlot,
  onRefresh,
  isRefreshing,
}) => {
  const { actualOs } = usePlatform();
  const osLabel = platformLabel(systemInfo?.os ?? actualOs);
  const clients = clientReport?.clients ?? systemInfo?.discord_clients ?? [];
  const clientLabel =
    clientReport?.summary ?? systemInfo?.discord_client_label ?? "Discord offline";
  const discordRunning =
    clientReport?.anyRunning ?? systemInfo?.discord_running ?? false;
  const arpcBridge = clientReport?.wrapperRunning ?? systemInfo?.arpc_bridge ?? false;
  const arpcPorts = clientReport?.arpcPorts ?? systemInfo?.arpc_ports ?? [];
  const arpcSocket = clientReport?.arpcSocketAvailable ?? false;
  const ipcReady = ipcStatus?.is_connected ?? false;
  const activeCount = systemInfo?.active_processes_count ?? 0;
  const activeSlot = parseSocketSlot(ipcStatus);
  const availableSlots = useMemo(
    () =>
      Array.from(
        new Set([
          ...(clientReport?.availableSlots ?? []),
          ...(ipcStatus?.available_slots ?? []),
        ])
      ).sort((a, b) => a - b),
    [clientReport, ipcStatus]
  );

  const [telemetryLogs, setTelemetryLogs] = useState<TelemetryLogEntry[]>(() => getTelemetryLogs());
  const [isPingingTelemetry, setIsPingingTelemetry] = useState(false);

  useEffect(() => {
    return subscribeTelemetryLogs((nextLogs) => {
      setTelemetryLogs(nextLogs);
    });
  }, []);

  const handlePingTelemetry = async () => {
    setIsPingingTelemetry(true);
    try {
      await sendTelemetryHeartbeat();
    } finally {
      setIsPingingTelemetry(false);
    }
  };
  const socketReady = ipcReady || availableSlots.length > 0;
  const [isPinging, setIsPinging] = useState(false);
  const [scanningSlot, setScanningSlot] = useState(0);
  const [latency, setLatency] = useState<number | null>(null);
  const [lastScan, setLastScan] = useState<Date | null>(null);
  const [reportState, setReportState] = useState<"idle" | "working" | "done" | "error">("idle");
  const [reportPath, setReportPath] = useState<string | null>(null);
  const [reportError, setReportError] = useState<string | null>(null);
  const scanTimer = useRef<number | null>(null);

  const exportReport = async () => {
    setReportState("working");
    setReportError(null);
    try {
      const path = await invoke<string>("export_diagnostics_bundle");
      setReportPath(path);
      setReportState("done");
    } catch (error) {
      setReportState("error");
      setReportError(toErrorMessage(error));
    }
  };

  useEffect(
    () => () => {
      if (scanTimer.current) window.clearInterval(scanTimer.current);
    },
    []
  );

  const handlePing = async () => {
    if (isPinging || isRefreshing) return;
    setIsPinging(true);
    setLatency(null);
    setScanningSlot(0);
    const started = performance.now();
    scanTimer.current = window.setInterval(() => {
      setScanningSlot((slot) => (slot + 1) % 10);
    }, 70);

    try {
      await onRefresh();
      setLatency(Math.max(1, Math.round(performance.now() - started)));
      setLastScan(new Date());
    } finally {
      if (scanTimer.current) window.clearInterval(scanTimer.current);
      scanTimer.current = null;
      setIsPinging(false);
    }
  };

  const socketSlots = useMemo(
    () =>
      Array.from({ length: 10 }, (_, index) => ({
        index,
        active: availableSlots.includes(index) || index === activeSlot,
        scanning: isPinging && index === scanningSlot,
      })),
    [activeSlot, availableSlots, isPinging, scanningSlot]
  );

  // Run the initial socket scan automatically when Diagnostics mounts so the panel never sits at
  // "not scanned this session".
  useEffect(() => {
    let active = true;
    setScanningSlot(0);
    setIsPinging(true);
    const started = performance.now();
    Promise.resolve(onRefresh())
      .catch(() => undefined)
      .finally(() => {
        if (!active) return;
        setLatency(Math.max(1, Math.round(performance.now() - started)));
        setLastScan(new Date());
        setIsPinging(false);
      });
    return () => {
      active = false;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  return (
    <div className="space-y-4">
      <header className="flex items-start justify-between gap-4 border-b border-[var(--border-subtle)] pb-3">
        <div>
          <div className="section-label flex items-center gap-1.5">
            <Activity className="h-3 w-3" />
            Runtime inspection
          </div>
          <h1 className="mt-1 flex items-center gap-2 text-[20px] font-semibold tracking-[-0.025em] text-[var(--text-primary)]">
            Diagnostics
          </h1>
          <p className="mt-0.5 max-w-2xl text-[11px] leading-5 text-[var(--text-secondary)]">
            Trace the local signal path from the app core through the Discord socket pool to the desktop client.
          </p>
        </div>
        <div className="flex shrink-0 flex-col items-end gap-2">
          <Button
            icon={<RefreshCw className={`h-3.5 w-3.5 ${isPinging || isRefreshing ? "animate-spin" : ""}`} />}
            disabled={isPinging || isRefreshing}
            onClick={() => void handlePing()}
          >
            {isPinging || isRefreshing ? "Scanning" : "Ping / re-scan socket"}
          </Button>
          <Button
            compact
            variant="ghost"
            icon={
              reportState === "working" ? (
                <RefreshCw className="h-3.5 w-3.5 animate-spin" />
              ) : (
                <Download className="h-3.5 w-3.5" />
              )
            }
            disabled={reportState === "working"}
            onClick={() => void exportReport()}
          >
            {reportState === "working"
              ? "Preparing"
              : reportState === "done"
                ? "Export again"
                : "Export report"}
          </Button>
          {reportState === "done" && reportPath && (
            <span
              className="max-w-[260px] truncate font-mono text-[8.5px] text-[var(--text-tertiary)]"
              title={reportPath}
            >
              Saved to {reportPath}
            </span>
          )}
          {reportState === "error" && (
            <span className="max-w-[260px] text-right font-mono text-[8.5px] text-[var(--warning)]" title={reportError ?? ""}>
              Export failed — {reportError ?? "unknown error"}
            </span>
          )}
        </div>
      </header>

      <section className="topology-panel surface-card overflow-hidden rounded-[var(--window-radius)]" data-spotlight>
        <div className="flex flex-wrap items-center justify-between gap-2 border-b border-[var(--border-subtle)] px-4 py-3">
          <div>
            <div className="section-label">Live process topology</div>
            <div className="mt-1 flex items-center gap-2 text-[11px] text-[var(--text-secondary)]">
              <span
                className={`h-1.5 w-1.5 rounded-full ${
                  socketReady ? "live-dot bg-[var(--success)]" : "bg-[var(--text-tertiary)]"
                }`}
              />
              {ipcReady ? "Signal active" : availableSlots.length > 0 ? "Socket available" : "Awaiting signal"}
              <span className="text-[var(--border-strong)]">/</span>
              <span className="font-mono text-[9px] uppercase tracking-[0.08em] text-[var(--text-tertiary)]">
                {lastScan ? `scanned ${lastScan.toLocaleTimeString()}` : "not scanned this session"}
              </span>
            </div>
          </div>
          <div className="flex items-center gap-3 font-mono text-[9px] uppercase tracking-[0.08em] text-[var(--text-tertiary)]">
            <span className="flex items-center gap-1.5">
              <Zap className="h-3 w-3" />
              {latency != null ? `${latency} ms` : "— ms"}
            </span>
            <span className="h-3 w-px bg-[var(--divider)]" />
            <span>
              {ipcReady
                ? `slot ${activeSlot}`
                : availableSlots.length > 0
                  ? `${availableSlots.length} socket${availableSlots.length === 1 ? "" : "s"}`
                  : "no active slot"}
            </span>
          </div>
        </div>
        <div className="overflow-x-auto px-2 pb-2">
          <TopologySchematic
            connected={ipcReady}
            discordRunning={discordRunning}
            activeSlot={activeSlot}
            availableSlots={availableSlots}
            scanning={isPinging}
            clientLabel={clientLabel}
            arpcBridge={arpcBridge}
          />
        </div>

        <div className="border-t border-[var(--border-subtle)] px-4 py-3">
          <div className="flex items-center justify-between gap-2">
            <span className="section-label">Socket matrix</span>
            <span className="font-mono text-[9px] uppercase tracking-[0.08em] text-[var(--text-tertiary)]">
              discord-ipc-0 → discord-ipc-9
            </span>
          </div>
          <div className="mt-2 grid grid-cols-5 gap-1.5 sm:grid-cols-10" role="list" aria-label="Discord IPC socket slots">
            {socketSlots.map((slot) => (
              <div
                key={slot.index}
                role="listitem"
                className={`socket-slot ${slot.active ? "is-active" : ""} ${slot.scanning ? "is-scanning" : ""}`}
                aria-label={`discord-ipc-${slot.index} ${
                  slot.active ? "connected" : slot.scanning ? "scanning" : "idle"
                }`}
              >
                <span className="font-mono text-[9px] tabular-nums">{slot.index}</span>
                <span
                  className={`mt-1 h-1 w-1 rounded-full ${
                    slot.active
                      ? "live-dot bg-[var(--success)]"
                      : slot.scanning
                        ? "bg-[var(--text-primary)] animate-pulse"
                        : "bg-[var(--text-tertiary)]"
                  }`}
                />
              </div>
            ))}
          </div>

          <div className="mt-3 flex flex-wrap items-center gap-1.5">
            <span className="font-mono text-[8px] uppercase tracking-[0.08em] text-[var(--text-tertiary)]">
              Target slot
            </span>
            <button
              type="button"
              aria-pressed={preferredSocketSlot === null}
              disabled={!onSelectSocketSlot}
              onClick={() => onSelectSocketSlot?.(null)}
              className={`rounded border px-2 py-0.5 font-mono text-[8.5px] uppercase tracking-[0.06em] transition-colors ${
                preferredSocketSlot === null
                  ? "border-[var(--border-strong)] bg-[var(--surface-raised)] text-[var(--text-primary)]"
                  : "border-[var(--border-subtle)] text-[var(--text-tertiary)] hover:text-[var(--text-secondary)]"
              }`}
            >
              Auto
            </button>
            {Array.from({ length: 10 }, (_, index) => {
              const selected = preferredSocketSlot === index;
              return (
                <button
                  key={index}
                  type="button"
                  aria-pressed={selected}
                  disabled={!onSelectSocketSlot}
                  onClick={() => onSelectSocketSlot?.(index)}
                  title={`Write presence to discord-ipc-${index}`}
                  className={`min-w-6 rounded border px-1.5 py-0.5 font-mono text-[8.5px] tabular-nums transition-colors ${
                    selected
                      ? "border-[var(--border-strong)] bg-[var(--surface-raised)] text-[var(--text-primary)]"
                      : availableSlots.includes(index)
                        ? "border-[color-mix(in_srgb,var(--success)_45%,var(--border-subtle))] text-[var(--success)]"
                        : "border-[var(--border-subtle)] text-[var(--text-tertiary)] hover:text-[var(--text-secondary)]"
                  }`}
                >
                  {index}
                </button>
              );
            })}
          </div>
          <p className="mt-1.5 text-[9px] leading-4 text-[var(--text-tertiary)]">
            Choose a slot when stock Discord and a wrapper client are both online. Auto uses the
            first live socket.
          </p>
        </div>
      </section>

      <div className="grid grid-cols-2 gap-2.5 lg:grid-cols-4">
        {[
          {
            label: "Host",
            value: `${osLabel} · ${systemInfo?.arch || "native"}`,
            detail: architectureLabel(systemInfo?.os ?? actualOs, systemInfo?.arch),
            icon: HardDrive,
            tone: "neutral",
          },
          {
            label: "Discord",
            value: discordRunning ? clientLabel : "Not detected",
            detail: discordRunning
              ? arpcBridge
                ? "arRPC bridge active"
                : "native process scanner active"
              : "open Discord or a supported wrapper",
            icon: discordRunning ? CheckCircle2 : AlertCircle,
            tone: discordRunning ? "success" : "warning",
          },
          {
            label: "IPC socket",
            value: ipcReady ? "Connected" : "Ready",
            detail: ipcReady ? ipcStatus?.socket_path || "active transport" : "local socket scan ready",
            icon: Radio,
            tone: ipcReady ? "success" : "neutral",
          },
          {
            label: "Sessions",
            value: `${activeCount} running`,
            detail: activeCount > 0 ? "runner process in OS table" : "idle",
            icon: Shield,
            tone: activeCount > 0 ? "success" : "neutral",
          },
        ].map((metric) => (
          <div key={metric.label} className="telemetry-stat surface-card rounded-[var(--control-radius)] p-3" data-spotlight>
            <div className="flex items-center justify-between gap-2">
              <span className="section-label">{metric.label}</span>
              <metric.icon
                className={`h-3.5 w-3.5 ${
                  metric.tone === "success"
                    ? "text-[var(--success)]"
                    : metric.tone === "warning"
                      ? "text-[var(--warning)]"
                      : "text-[var(--text-tertiary)]"
                }`}
              />
            </div>
            <div className="mt-2 truncate text-[12px] font-semibold text-[var(--text-primary)]">{metric.value}</div>
            <div className="mt-1 truncate font-mono text-[9px] text-[var(--text-tertiary)]">{metric.detail}</div>
          </div>
        ))}
      </div>

      <section className="surface-card overflow-hidden rounded-[var(--window-radius)]" data-spotlight>
        <div className="flex flex-wrap items-center justify-between gap-2 border-b border-[var(--border-subtle)] px-4 py-3">
          <div className="min-w-0">
            <div className="section-label flex items-center gap-1.5">
              <Monitor className="h-3 w-3" />
              Detected clients
            </div>
            <div className="mt-1 truncate text-[11px] text-[var(--text-secondary)]">{clientLabel}</div>
          </div>
          <span
            className={`flex shrink-0 items-center gap-1.5 rounded border px-2 py-0.5 font-mono text-[8.5px] uppercase tracking-[0.06em] ${
              discordRunning
                ? "border-[color-mix(in_srgb,var(--success)_45%,var(--border-subtle))] text-[var(--success)]"
                : "border-[var(--border-subtle)] text-[var(--text-tertiary)]"
            }`}
          >
            <span className={`h-1.5 w-1.5 rounded-full ${discordRunning ? "live-dot bg-[var(--success)]" : "bg-[var(--text-tertiary)]"}`} />
            {discordRunning ? (arpcBridge ? "arRPC bridge" : "Native scanner") : "No client"}
          </span>
        </div>

        <div className="grid grid-cols-1 divide-y divide-[var(--border-subtle)] md:grid-cols-2 md:divide-x md:divide-y-0">
          {clients.length === 0 ? (
            <div className="px-4 py-4 text-[10px] leading-5 text-[var(--text-tertiary)] md:col-span-2">
              No Discord or supported custom client was detected. Open stock Discord, Vesktop,
              Equibop, Legcord, Dorion, ArmCord, WebCord, or GoofCord.
            </div>
          ) : (
            clients.map((client) => (
              <div key={client.id} className="flex items-start gap-2.5 px-4 py-3">
                <span className="mt-1 h-1.5 w-1.5 shrink-0 rounded-full bg-[var(--success)]" />
                <div className="min-w-0 flex-1">
                  <div className="flex flex-wrap items-center gap-1.5">
                    <span className="truncate text-[11px] font-medium text-[var(--text-primary)]">
                      {client.name}
                    </span>
                    <span className="rounded border border-[var(--border-subtle)] px-1.5 py-0.5 font-mono text-[7.5px] uppercase tracking-[0.06em] text-[var(--text-tertiary)]">
                      {client.kind === "native" ? "Native scanner" : "arRPC bridge"}
                    </span>
                    {client.mods.map((mod) => (
                      <span
                        key={mod}
                        className="rounded border border-[color-mix(in_srgb,var(--success)_35%,var(--border-subtle))] px-1.5 py-0.5 font-mono text-[7.5px] uppercase tracking-[0.06em] text-[var(--success)]"
                      >
                        {mod}
                      </span>
                    ))}
                  </div>
                  <div
                    className="mt-1 truncate font-mono text-[8.5px] text-[var(--text-tertiary)]"
                    title={client.path ?? client.process ?? ""}
                  >
                    {client.path ?? client.process ?? "process detected"}
                  </div>
                </div>
              </div>
            ))
          )}
        </div>

        <div className="flex flex-wrap items-center gap-x-4 gap-y-1.5 border-t border-[var(--border-subtle)] px-4 py-2.5 font-mono text-[8.5px] uppercase tracking-[0.06em] text-[var(--text-tertiary)]">
          <span className={arpcSocket ? "text-[var(--success)]" : ""}>
            arRPC socket {arpcSocket ? "open" : "closed"}
          </span>
          {[1337, 6463].map((port) => (
            <span key={port} className={arpcPorts.includes(port) ? "text-[var(--success)]" : ""}>
              {port} {arpcPorts.includes(port) ? "open" : "closed"}
            </span>
          ))}
          <span className="ml-auto">Read-only detection / no token access</span>
        </div>
      </section>

      <section className="surface-card overflow-hidden rounded-[var(--window-radius)]" data-spotlight>
        <div className="flex items-center justify-between border-b border-[var(--border-subtle)] px-4 py-3">
          <div className="flex items-center gap-2">
            <Radio className="h-3.5 w-3.5 text-[var(--text-tertiary)]" />
            <h2 className="text-[11px] font-semibold text-[var(--text-primary)]">Edge telemetry & ingestion</h2>
          </div>
          <div className="flex items-center gap-2">
            <span
              className={`rounded border px-2 py-0.5 font-mono text-[8.5px] uppercase tracking-[0.06em] ${
                isLeaderboardOptedIn()
                  ? "border-[color-mix(in_srgb,var(--success)_35%,var(--border-subtle))] bg-[color-mix(in_srgb,var(--success)_10%,transparent)] text-[var(--success)]"
                  : "border-[var(--border-subtle)] text-[var(--text-tertiary)]"
              }`}
            >
              {isLeaderboardOptedIn() ? "Opted in · Ingestion active" : "Local only · Ingestion dormant"}
            </span>
            <Button
              variant="secondary"
              compact
              onClick={handlePingTelemetry}
              disabled={isPingingTelemetry || !isLeaderboardOptedIn()}
              className="h-6 gap-1 px-2 text-[9px]"
            >
              <RefreshCw className={`h-2.5 w-2.5 ${isPingingTelemetry ? "animate-spin" : ""}`} />
              Ping edge
            </Button>
            {telemetryLogs.length > 0 && (
              <Button
                variant="ghost"
                compact
                onClick={clearTelemetryLogs}
                className="h-6 px-2 text-[9px] text-[var(--text-tertiary)] hover:text-[var(--text-secondary)]"
              >
                Clear log
              </Button>
            )}
          </div>
        </div>

        {telemetryLogs.some((l) => !l.ok) && (
          <div className="flex items-center gap-2 border-b border-[color-mix(in_srgb,var(--danger)_30%,transparent)] bg-[color-mix(in_srgb,var(--danger)_8%,transparent)] px-4 py-2 text-[10px] text-[var(--danger)]">
            <AlertCircle className="h-3.5 w-3.5 shrink-0" />
            <span>Telemetry notice: Recent ingestion dispatch encountered a non-2xx edge response. Check D1 and network status below.</span>
          </div>
        )}

        <div className="divide-y divide-[var(--border-subtle)]">
          <div className="flex flex-wrap items-center justify-between gap-2 px-4 py-2 font-mono text-[9px] text-[var(--text-tertiary)]">
            <span>Origin: <span className="text-[var(--text-secondary)]">{LEADERBOARD_API_ORIGIN}</span></span>
            <span>Buffered logs: <span className="text-[var(--text-secondary)]">{telemetryLogs.length}</span></span>
          </div>

          {telemetryLogs.length === 0 ? (
            <div className="px-4 py-4 text-center font-mono text-[9.5px] text-[var(--text-tertiary)]">
              No edge telemetry dispatches recorded in this session.
            </div>
          ) : (
            <div className="max-h-48 overflow-y-auto divide-y divide-[var(--border-subtle)] font-mono text-[9.5px]">
              {telemetryLogs.map((log) => (
                <div key={log.id} className="flex items-center justify-between gap-3 px-4 py-2 hover:bg-[var(--surface-hover)]">
                  <div className="flex items-center gap-2 min-w-0">
                    <span
                      className={`inline-block h-1.5 w-1.5 rounded-full shrink-0 ${
                        log.ok ? "bg-[var(--success)]" : "bg-[var(--danger)]"
                      }`}
                    />
                    <span className="font-semibold text-[var(--text-secondary)]">{log.method}</span>
                    <span className="truncate text-[var(--text-primary)]">{log.endpoint}</span>
                    {log.detail && (
                      <span className="truncate text-[var(--text-tertiary)]">({log.detail})</span>
                    )}
                  </div>
                  <div className="flex items-center gap-2 shrink-0">
                    <span
                      className={`rounded px-1.5 py-0.5 text-[8.5px] font-semibold ${
                        log.ok
                          ? "bg-[color-mix(in_srgb,var(--success)_15%,transparent)] text-[var(--success)]"
                          : "bg-[color-mix(in_srgb,var(--danger)_15%,transparent)] text-[var(--danger)]"
                      }`}
                    >
                      {log.status}
                    </span>
                    <span className="text-[8px] text-[var(--text-tertiary)]">
                      {new Date(log.timestamp).toLocaleTimeString([], { hour: "2-digit", minute: "2-digit", second: "2-digit" })}
                    </span>
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>
      </section>

      <section className="surface-card overflow-hidden rounded-[var(--window-radius)]" data-spotlight>
        <div className="flex items-center justify-between border-b border-[var(--border-subtle)] px-4 py-3">
          <h2 className="text-[11px] font-semibold text-[var(--text-primary)]">Environment details</h2>
          <Terminal className="h-3.5 w-3.5 text-[var(--text-tertiary)]" />
        </div>
        <div className="grid grid-cols-1 divide-y divide-[var(--border-subtle)] sm:grid-cols-2 sm:divide-y-0">
          {[
            ["Socket scan range", "discord-ipc-0 through discord-ipc-9"],
            ["Sandbox directory", sandboxPath(systemInfo?.os ?? actualOs)],
            ["Host architecture", architectureLabel(systemInfo?.os ?? actualOs, systemInfo?.arch)],
            ["Application version", systemInfo?.app_version ?? "unknown"],
            ["Network telemetry", "None unless leaderboard consent is enabled"],
            ["Credential access", "None; tokens and sessions are never read"],
          ].map(([label, value]) => (
            <div
              key={label}
              className="flex flex-col gap-1 border-b border-[var(--border-subtle)] px-4 py-2.5 sm:border-b-0 sm:border-r sm:last:border-r-0"
            >
              <span className="text-[10px] text-[var(--text-tertiary)]">{label}</span>
              <span className="min-w-0 truncate font-mono text-[9.5px] text-[var(--text-secondary)] select-text">
                {value}
              </span>
            </div>
          ))}
        </div>
      </section>
    </div>
  );
};
