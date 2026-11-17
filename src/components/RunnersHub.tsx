import React, { useState } from "react";
import { Check, Copy, HardDrive, Layers, Monitor, Terminal } from "lucide-react";
import { usePlatform } from "../platform/PlatformProvider";
import { Button } from "./ui/Button";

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

const RUNNERS: RunnerEntry[] = [
  {
    id: "win",
    platform: "windows",
    label: "Windows",
    format: "PE32+ executable",
    binary: "lunarquest-runner-windows.exe",
    description: "Native Win32 GUI process for Windows 10 and 11. Registers a real window and process entry.",
    command: 'lunarquest-runner-windows.exe --title "Warhammer 40,000: Space Marine 2"',
    icon: Monitor,
  },
  {
    id: "mac",
    platform: "macos",
    label: "macOS",
    format: "ARM64 Mach-O",
    binary: "lunarquest-runner-darwin",
    description: "Apple Silicon binary embedded into a generated application bundle with a custom Info.plist.",
    command: './lunarquest-runner-darwin --title "Space Marine 2"',
    icon: HardDrive,
  },
  {
    id: "linux",
    platform: "linux",
    label: "Linux",
    format: "Static ELF",
    binary: "lunarquest-runner-linux",
    description: "Statically linked Musl binary for X11 and Wayland sessions across Linux distributions.",
    command: './lunarquest-runner-linux --title "Space Marine 2"',
    icon: Terminal,
  },
];

export const RunnersHub: React.FC = () => {
  const { actualOs } = usePlatform();
  const [copiedId, setCopiedId] = useState<string | null>(null);

  const copyText = async (id: string, text: string) => {
    try {
      await navigator.clipboard.writeText(text);
      setCopiedId(id);
      window.setTimeout(() => setCopiedId(null), 1800);
    } catch {
      // Clipboard access can be denied by the webview.
    }
  };

  return (
    <div className="space-y-4">
      <header className="border-b border-[var(--border-subtle)] pb-3">
        <h1 className="flex items-center gap-2 text-[18px] font-semibold tracking-tight text-[var(--text-primary)]">
          <Layers className="h-4 w-4 text-[var(--text-tertiary)]" />
          Runner binaries
        </h1>
        <p className="mt-0.5 max-w-2xl text-[11px] leading-5 text-[var(--text-secondary)]">
          Native compiled companions create real process and window entries for Discord detection. The desktop app
          orchestrates these automatically.
        </p>
      </header>

      <div className="grid grid-cols-1 gap-3 lg:grid-cols-3">
        {RUNNERS.map((runner) => {
          const isHost = runner.platform === actualOs;
          return (
            <section
              key={runner.id}
              className={`flex min-w-0 flex-col rounded-[var(--window-radius)] border p-4 ${
                isHost
                  ? "border-[var(--border-strong)] bg-[var(--surface-raised)]"
                  : "border-[var(--border-subtle)] bg-[color-mix(in_srgb,var(--surface-raised)_72%,var(--surface-canvas))]"
              }`}
            >
              <div className="flex items-start justify-between gap-2">
                <div className="flex items-center gap-2">
                  <runner.icon className="h-4 w-4 text-[var(--text-tertiary)]" />
                  <span className="font-mono text-[9.5px] uppercase tracking-[0.1em] text-[var(--text-secondary)]">
                    {runner.label}
                  </span>
                </div>
                {isHost && (
                  <span className="rounded border border-[var(--border-subtle)] px-1.5 py-0.5 font-mono text-[8.5px] uppercase text-[var(--success)]">
                    Host
                  </span>
                )}
              </div>

              <h2 className="mt-3 truncate font-mono text-[12px] font-semibold text-[var(--text-primary)]">
                {runner.binary}
              </h2>
              <div className="mt-1 font-mono text-[9px] uppercase tracking-[0.08em] text-[var(--text-tertiary)]">
                {runner.format}
              </div>
              <p className="mt-2 flex-1 text-[10.5px] leading-5 text-[var(--text-secondary)]">{runner.description}</p>

              <div className="mt-3 rounded-[var(--control-radius)] border border-[var(--border-subtle)] bg-[var(--surface-sunken)] p-2">
                <code className="block truncate font-mono text-[9.5px] text-[var(--text-secondary)] select-text">
                  {runner.command}
                </code>
              </div>

              <Button
                compact
                className="mt-2"
                variant={copiedId === runner.id ? "ghost" : "secondary"}
                icon={
                  copiedId === runner.id ? (
                    <Check className="h-3.5 w-3.5 text-[var(--success)]" />
                  ) : (
                    <Copy className="h-3.5 w-3.5" />
                  )
                }
                onClick={() => void copyText(runner.id, runner.command)}
              >
                {copiedId === runner.id ? "Copied" : "Copy command"}
              </Button>
            </section>
          );
        })}
      </div>

      <section className="rounded-[var(--window-radius)] border border-[var(--border-subtle)] bg-[var(--surface-raised)] p-4">
        <h2 className="text-[11px] font-semibold text-[var(--text-primary)]">How detection works</h2>
        <p className="mt-1.5 max-w-4xl text-[10.5px] leading-5 text-[var(--text-secondary)]">
          Discord scans the active process table for executable names and window titles. Runners create lightweight
          native windows with matching metadata; they never execute proprietary game code, inject into processes, or
          interact with anti-cheat software.
        </p>
      </section>
    </div>
  );
};
