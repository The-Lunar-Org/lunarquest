import React, { useEffect, useState } from "react";
import {
  Check,
  Copy,
  Layers,
  Play,
  Square,
} from "lucide-react";
import { LinuxOsIcon, MacOsIcon, WindowsOsIcon } from "./brand/ConsoleIcons";
import { usePlatform } from "../platform/PlatformProvider";

interface RunnerEntry {
  id: string;
  platform: "macos" | "windows" | "linux";
  label: string;
  format: string;
  binary: string;
  description: string;
  command: string;
  icon: React.ComponentType<{ className?: string }>;
}

interface RunnerTest {
  pid: number;
  execName: string;
  overlayStyle?: string;
  startedAt: number;
  state: "starting" | "running" | "error";
  error?: string;
}

interface RunnersHubProps {
  onTestSpawn?: (execName: string) => Promise<{ pid: number; execName: string; overlayStyle?: string }>;
  onTestStop?: (execName: string) => Promise<void>;
}

const RUNNERS: RunnerEntry[] = [
  {
    id: "win",
    platform: "windows",
    label: "Windows",
    format: "PE32+ executable",
    binary: "lunarquest-runner-windows.exe",
    description: "Native Win32 GUI process for Windows 10 and 11. Registers a real window and process entry.",
    command: 'lunarquest-runner-windows.exe --title "Grand Theft Auto VI"',
    icon: WindowsOsIcon,
  },
  {
    id: "mac",
    platform: "macos",
    label: "macOS",
    format: "ARM64 Mach-O",
    binary: "lunarquest-runner-darwin",
    description: "Apple Silicon binary embedded into a generated application bundle with a custom Info.plist.",
    command: './lunarquest-runner-darwin --title "Grand Theft Auto VI"',
    icon: MacOsIcon,
  },
  {
    id: "linux",
    platform: "linux",
    label: "Linux",
    format: "Static ELF",
    binary: "lunarquest-runner-linux",
    description: "Statically linked Musl binary for X11 and Wayland sessions across Linux distributions.",
    command: './lunarquest-runner-linux --title "Grand Theft Auto VI"',
    icon: LinuxOsIcon,
  },
];

function formatUptime(seconds: number): string {
  const minutes = Math.floor(seconds / 60).toString().padStart(2, "0");
  const rest = (seconds % 60).toString().padStart(2, "0");
  return `${minutes}:${rest}`;
}

function RunnerSchematic({ platform }: { platform: RunnerEntry["platform"] }) {
  if (platform === "macos") {
    return (
      <svg viewBox="0 0 180 94" fill="none" aria-hidden="true" className="h-full w-full">
        <rect x="22" y="20" width="136" height="58" rx="8" stroke="currentColor" strokeOpacity="0.2" />
        <rect x="30" y="27" width="120" height="43" rx="5" stroke="currentColor" strokeOpacity="0.1" />
        <circle cx="41" cy="35" r="2.2" fill="currentColor" fillOpacity="0.5" />
        <circle cx="49" cy="35" r="2.2" fill="currentColor" fillOpacity="0.28" />
        <circle cx="57" cy="35" r="2.2" fill="currentColor" fillOpacity="0.16" />
        <path d="M52 56c10-14 24-14 34 0M67 64c8-7 16-7 24 0" stroke="currentColor" strokeOpacity="0.35" />
        <path d="M22 20h136" stroke="currentColor" strokeOpacity="0.3" />
        <circle cx="132" cy="57" r="8" stroke="currentColor" strokeOpacity="0.16" />
      </svg>
    );
  }
  if (platform === "windows") {
    return (
      <svg viewBox="0 0 180 94" fill="none" aria-hidden="true" className="h-full w-full">
        <rect x="24" y="18" width="132" height="62" rx="4" stroke="currentColor" strokeOpacity="0.2" />
        <path d="M24 31h132" stroke="currentColor" strokeOpacity="0.25" />
        <path d="M33 23h10M135 23h7M146 23h7" stroke="currentColor" strokeOpacity="0.3" />
        <rect x="34" y="40" width="38" height="29" rx="2" stroke="currentColor" strokeOpacity="0.16" />
        <rect x="79" y="40" width="64" height="6" rx="1" fill="currentColor" fillOpacity="0.09" />
        <rect x="79" y="51" width="47" height="5" rx="1" fill="currentColor" fillOpacity="0.06" />
        <rect x="79" y="60" width="57" height="5" rx="1" fill="currentColor" fillOpacity="0.06" />
      </svg>
    );
  }
  return (
    <svg viewBox="0 0 180 94" fill="none" aria-hidden="true" className="h-full w-full">
      <rect x="24" y="18" width="132" height="62" rx="4" stroke="currentColor" strokeOpacity="0.2" />
      <path d="M24 31h132" stroke="currentColor" strokeOpacity="0.24" />
      <circle cx="34" cy="24.5" r="2" fill="currentColor" fillOpacity="0.28" />
      <circle cx="41" cy="24.5" r="2" fill="currentColor" fillOpacity="0.16" />
      <path d="m38 46 9 8-9 8M54 62h18M80 46h35M80 55h55M80 64h44" stroke="currentColor" strokeOpacity="0.32" />
      <path d="M130 40v24M138 40v24" stroke="currentColor" strokeOpacity="0.1" />
    </svg>
  );
}

const DetectionStep: React.FC<{ index: string; title: string; detail: string }> = ({
  index,
  title,
  detail,
}) => (
  <div className="detection-step relative z-10 flex gap-3 rounded-[var(--control-radius)] border border-[var(--border-subtle)] bg-[var(--surface-raised)] p-3.5">
    <span className="flex h-7 w-7 shrink-0 items-center justify-center rounded-full border border-[var(--border-strong)] bg-[var(--surface-sunken)] font-mono text-[9px] text-[var(--text-primary)]">
      {index}
    </span>
    <div>
      <div className="text-[11px] font-medium text-[var(--text-primary)]">{title}</div>
      <p className="mt-1 text-[10px] leading-5 text-[var(--text-secondary)]">{detail}</p>
    </div>
  </div>
);

export const RunnersHub: React.FC<RunnersHubProps> = ({ onTestSpawn, onTestStop }) => {
  const { actualOs, runtime } = usePlatform();
  const [copiedId, setCopiedId] = useState<string | null>(null);
  const [tests, setTests] = useState<Record<string, RunnerTest>>({});
  const [now, setNow] = useState(() => Date.now());
  const hasRunningTests = Object.values(tests).some((test) => test.state === "running");

  useEffect(() => {
    if (!hasRunningTests) return;
    const interval = window.setInterval(() => setNow(Date.now()), 1000);
    return () => window.clearInterval(interval);
  }, [hasRunningTests]);

  const copyText = async (id: string, text: string) => {
    try {
      await navigator.clipboard.writeText(text);
      setCopiedId(id);
      window.setTimeout(() => setCopiedId(null), 1600);
    } catch {
      // Clipboard access can be denied by the webview.
    }
  };

  const spawnTest = async (runner: RunnerEntry) => {
    if (!onTestSpawn || runtime !== "tauri") return;
    setTests((current) => ({
      ...current,
      [runner.id]: { pid: 0, execName: runner.binary, startedAt: Date.now(), state: "starting" },
    }));
    try {
      const result = await onTestSpawn(runner.binary);
      setTests((current) => ({
        ...current,
        [runner.id]: {
          pid: result.pid,
          execName: result.execName,
          overlayStyle: result.overlayStyle,
          startedAt: Date.now(),
          state: "running",
        },
      }));
    } catch (error) {
      setTests((current) => ({
        ...current,
        [runner.id]: {
          pid: 0,
          execName: runner.binary,
          startedAt: Date.now(),
          state: "error",
          error: error instanceof Error ? error.message : "Spawn failed.",
        },
      }));
    }
  };

  const [platformFilter, setPlatformFilter] = useState<"all" | "windows" | "macos" | "linux">("all");

  const stopTest = async (runner: RunnerEntry, test: RunnerTest) => {
    if (onTestStop) await onTestStop(test.execName).catch(() => undefined);
    setTests((current) => {
      const next = { ...current };
      delete next[runner.id];
      return next;
    });
  };

  const displayedRunners = RUNNERS.filter(
    (runner) => platformFilter === "all" || runner.platform === platformFilter
  );

  return (
    <div className="space-y-4">
      <header className="flex flex-col gap-3 border-b border-[var(--border-subtle)] pb-3 sm:flex-row sm:items-start sm:justify-between">
        <div>
          <div className="section-label flex items-center gap-1.5">
            <Layers className="h-3 w-3" />
            Native process layer
          </div>
          <h1 className="mt-1 text-[23px] font-semibold tracking-[-0.03em] text-[var(--text-primary)]">
            Runner binaries
          </h1>
          <p className="mt-0.5 max-w-2xl text-[11px] leading-5 text-[var(--text-secondary)]">
            Native compiled companions create real process and window entries for Discord detection.
          </p>
        </div>
        <div className="flex shrink-0 items-center gap-2">
          <div className="w-[140px]">
            <select
              value={platformFilter}
              onChange={(e) => setPlatformFilter(e.target.value as "all" | "windows" | "macos" | "linux")}
              className="ui-select"
              aria-label="Filter runners by platform"
            >
              <option value="all">All platforms</option>
              <option value="windows">Windows</option>
              <option value="macos">macOS</option>
              <option value="linux">Linux</option>
            </select>
          </div>
          <span className="flex shrink-0 items-center gap-1.5 rounded border border-[var(--border-subtle)] bg-[var(--surface-sunken)] px-2.5 py-1.5 font-mono text-[9px] uppercase tracking-[0.08em] text-[var(--text-tertiary)]">
            <span className="h-1.5 w-1.5 rounded-full bg-[var(--success)]" />
            {displayedRunners.length} verified
          </span>
        </div>
      </header>

      <div className="grid grid-cols-1 gap-3 lg:grid-cols-3">
        {displayedRunners.map((runner) => {
          const isHost = runner.platform === actualOs;
          const test = tests[runner.id];
          const uptime = test ? Math.floor((now - test.startedAt) / 1000) : 0;
          const running = test?.state === "running";
          return (
            <section
              key={runner.id}
              data-spotlight
              className={`runner-card surface-card flex min-w-0 flex-col rounded-[var(--window-radius)] p-4 ${
                isHost ? "runner-card-host" : "runner-card-reference"
              }`}
            >
              <div className="flex items-start justify-between gap-2">
                <div className="flex items-center gap-2">
                  <runner.icon className="h-4 w-4 text-[var(--text-tertiary)]" />
                  <span className="font-mono text-[9.5px] uppercase tracking-[0.1em] text-[var(--text-secondary)]">
                    {runner.label}
                  </span>
                </div>
                <div className="flex items-center gap-1.5">
                  {isHost && (
                    <span className="rounded border border-[var(--border-subtle)] px-1.5 py-0.5 font-mono text-[8px] uppercase text-[var(--success)]">
                      Host
                    </span>
                  )}
                  <span className="rounded border border-[var(--border-subtle)] px-1.5 py-0.5 font-mono text-[8px] uppercase text-[var(--text-tertiary)]">
                    {running ? "Running" : "Verified"}
                  </span>
                </div>
              </div>

              <div className="runner-schematic mt-3 h-[96px] overflow-hidden rounded-[var(--control-radius)] border border-[var(--border-subtle)] bg-[var(--surface-sunken)] p-1 text-[var(--text-tertiary)]">
                <RunnerSchematic platform={runner.platform} />
              </div>

              <h2 className="mt-3 truncate font-mono text-[12px] font-semibold text-[var(--text-primary)]">
                {runner.binary}
              </h2>
              <div className="mt-1 flex items-center justify-between font-mono text-[9px] uppercase tracking-[0.08em] text-[var(--text-tertiary)]">
                <span>{runner.format}</span>
                <span>{running ? `uptime ${formatUptime(uptime)}` : "ready"}</span>
              </div>
              <p className="mt-2 text-[10.5px] leading-5 text-[var(--text-secondary)]">{runner.description}</p>

              <div className="mt-3 overflow-hidden rounded-[var(--control-radius)] border border-[var(--border-subtle)] bg-[var(--surface-sunken)] orbit-visual-extra">
                <div className="flex items-center justify-between border-b border-white/[0.06] px-2 py-1.5 font-mono text-[7px] uppercase tracking-[0.08em] text-white/30">
                  <span>Command preview</span>
                  <span>{copiedId === runner.id ? "Copied" : "sh"}</span>
                </div>
                <div className="flex items-center gap-2 p-2">
                  <div className="command-strip min-w-0 flex-1" title={runner.command}>
                    <code className="whitespace-nowrap font-mono text-[9.5px] select-text">
                      <span className="text-white/80">{runner.binary}</span>
                      <span className="text-white/35"> --title </span>
                      <span className="text-white/60">
                        "Grand Theft Auto VI"
                      </span>
                    </code>
                  </div>
                  <button
                    type="button"
                    aria-label={`Copy command for ${runner.label}`}
                    onClick={() => void copyText(runner.id, runner.command)}
                    className={`flex h-6 shrink-0 items-center justify-center gap-1 rounded border px-1.5 transition-all active:scale-95 ${
                      copiedId === runner.id
                        ? "border-[color-mix(in_srgb,var(--success)_32%,transparent)] bg-[color-mix(in_srgb,var(--success)_7%,transparent)] text-[var(--success)]"
                        : "border-white/[0.1] bg-white/[0.03] text-white/45 hover:border-white/25 hover:text-white"
                    }`}
                  >
                    {copiedId === runner.id ? (
                      <>
                        <Check className="copy-check h-3 w-3" />
                        <span className="copy-label">Copied</span>
                      </>
                    ) : (
                      <Copy className="h-3 w-3" />
                    )}
                  </button>
                </div>
              </div>

              <div className="mt-3 grid grid-cols-3 gap-1.5 border-t border-[var(--border-subtle)] pt-3">
                <div className="rounded border border-[var(--border-subtle)] bg-[var(--surface-sunken)] px-2 py-1.5">
                  <div className="font-mono text-[7px] uppercase tracking-[0.08em] text-[var(--text-tertiary)]">PID</div>
                  <div className="mt-0.5 font-mono text-[10px] text-[var(--text-primary)]">
                    {running && test.pid ? test.pid : "—"}
                  </div>
                </div>
                <div className="rounded border border-[var(--border-subtle)] bg-[var(--surface-sunken)] px-2 py-1.5">
                  <div className="font-mono text-[7px] uppercase tracking-[0.08em] text-[var(--text-tertiary)]">Uptime</div>
                  <div className="mt-0.5 font-mono text-[10px] text-[var(--text-primary)]">
                    {running ? formatUptime(uptime) : "—"}
                  </div>
                </div>
                <div className="rounded border border-[var(--border-subtle)] bg-[var(--surface-sunken)] px-2 py-1.5">
                  <div className="font-mono text-[7px] uppercase tracking-[0.08em] text-[var(--text-tertiary)]">Overlay</div>
                  <div className="mt-0.5 truncate font-mono text-[10px] uppercase text-[var(--text-primary)]">
                    {running ? (test?.overlayStyle || "—") : "—"}
                  </div>
                </div>
              </div>

              <button
                type="button"
                disabled={runtime !== "tauri" || !isHost || test?.state === "starting"}
                onClick={() =>
                  running ? void stopTest(runner, test) : void spawnTest(runner)
                }
                className={`mt-2 flex h-8 items-center justify-center gap-1.5 rounded-[var(--control-radius)] border text-[9px] font-medium transition-all ${
                  running
                    ? "border-[color-mix(in_srgb,var(--danger)_30%,var(--border-subtle))] bg-[color-mix(in_srgb,var(--danger)_8%,transparent)] text-[var(--danger)] hover:bg-[color-mix(in_srgb,var(--danger)_14%,transparent)]"
                    : "border-[var(--border-subtle)] bg-[var(--surface-sunken)] text-[var(--text-secondary)] hover:border-[var(--border-strong)] hover:text-[var(--text-primary)]"
                } disabled:cursor-not-allowed disabled:opacity-45`}
              >
                {running ? <Square className="h-3 w-3 fill-current" /> : <Play className="h-3 w-3" />}
                {test?.state === "starting"
                  ? "Starting sandbox…"
                  : running
                    ? "Stop sandbox window"
                    : !isHost
                      ? `Host: ${runner.label} only`
                      : runtime === "tauri"
                        ? "Test spawn sandbox window"
                        : "Sandbox test requires desktop"}
              </button>
              {test?.state === "error" && (
                <p className="mt-1.5 truncate font-mono text-[8px] text-[var(--danger)] orbit-keep-prose">{test.error}</p>
              )}
            </section>
          );
        })}
      </div>

      <section className="surface-card rounded-[var(--window-radius)] p-4" data-spotlight>
        <div className="flex items-center justify-between border-b border-[var(--border-subtle)] pb-3">
          <div>
            <div className="section-label">Detection path</div>
            <h2 className="mt-1 text-[12px] font-semibold text-[var(--text-primary)]">How Discord matches a runner</h2>
          </div>
          <span className="font-mono text-[8px] uppercase tracking-[0.08em] text-[var(--text-tertiary)]">
            OS table / read only
          </span>
        </div>
        <div className="detection-grid relative mt-3 grid gap-2 md:grid-cols-3 md:gap-3">
          <DetectionStep index="01" title="Process table scan" detail="Discord samples active process names and PIDs without reading memory." />
          <DetectionStep index="02" title="Lightweight native window" detail="The runner exposes the exact executable name and a matching title." />
          <DetectionStep index="03" title="Rich Presence match" detail="The active window resolves to the quest title and begins progress." />
        </div>
      </section>
    </div>
  );
};
