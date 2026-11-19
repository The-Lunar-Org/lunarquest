import React, { useState } from "react";
import { CheckCircle2, FileKey2, Fingerprint, HardDrive, ShieldCheck } from "lucide-react";
import { AppleIcon, Crosshair, LinuxIcon, WindowsIcon } from "./Icons";
import { SpotlightSurface } from "./ui/SpotlightSurface";

type RunnerPlatform = "windows" | "macos" | "linux";
const RUNNERS: Record<RunnerPlatform, { label: string; binary: string; format: string; detail: string; icon: React.ComponentType<{ size?: number }> }> = {
  windows: { label: "Windows", binary: "lunarquest-runner-windows.exe", format: "PE32+ / x86-64", detail: "WIN32 GUI process with a real window handle and VERSIONINFO publisher metadata.", icon: WindowsIcon },
  macos: { label: "macOS", binary: "lunarquest-runner-darwin", format: "Mach-O / arm64", detail: "Ad-hoc signed bundle with an Info.plist, displayed through NSWorkspace.", icon: AppleIcon },
  linux: { label: "Linux", binary: "lunarquest-runner-linux", format: "Static ELF / x86-64", detail: "Statically linked Musl binary for X11 and Wayland desktops.", icon: LinuxIcon },
};

export const ArchitectureGrid: React.FC = () => {
  const [runner, setRunner] = useState<RunnerPlatform>("macos");
  const activeRunner = RUNNERS[runner];
  const RunnerIcon = activeRunner.icon;

  return (
    <section id="architecture" className="lq-section lq-architecture-section">
      <div className="lq-shell">
        <div className="lq-section-kicker" data-reveal><Crosshair className="lq-crosshair" /><span>04 / ARCHITECTURE</span><span className="lq-section-kicker-line" aria-hidden="true" /><span>LOCAL BY CONSTRUCTION</span></div>
        <div className="lq-section-heading-row" data-reveal><div><h2>No token.<br />No memory hooks.</h2></div><p>The security boundary is the operating system, not an account login. LunarQuest creates a native process, exposes a real window, and writes to the local Discord IPC transport. Nothing leaves the machine unless leaderboard telemetry is explicitly enabled.</p></div>
        <div className="lq-architecture-grid" data-reveal>
          <SpotlightSurface className="lq-arch-card lq-arch-isolation">
            <div className="lq-panel-label"><span>01 / TOKEN ISOLATION</span><span>READ ONLY BOUNDARY</span></div>
            <h3>Token-grabber surface vs local process surface.</h3>
            <div className="lq-isolation-diagram" aria-hidden="true">
              <div className="lq-isolation-column lq-isolation-risk"><span className="lq-diagram-title">REMOTE TOKEN TOOL</span><div className="lq-diagram-box">Discord session</div><span className="lq-risk-line" /><div className="lq-diagram-box is-risk">Token extraction</div><span className="lq-risk-line" /><div className="lq-diagram-box">Remote server</div><span className="lq-risk-cross">X</span></div>
              <div className="lq-isolation-divider" />
              <div className="lq-isolation-column lq-isolation-safe"><span className="lq-diagram-title">LUNARQUEST</span><div className="lq-diagram-box">Native runner</div><span className="lq-safe-line" /><div className="lq-diagram-box is-safe">OS process table</div><span className="lq-safe-line" /><div className="lq-diagram-box">discord-ipc-0</div><span className="lq-diagram-end">LOCAL</span></div>
            </div>
            <div className="lq-arch-facts"><span><CheckCircle2 size={13} strokeWidth={1.5} /> No Authorization header</span><span><CheckCircle2 size={13} strokeWidth={1.5} /> No memory read</span><span><CheckCircle2 size={13} strokeWidth={1.5} /> No account handoff</span></div>
          </SpotlightSurface>
          <SpotlightSurface className="lq-arch-card lq-arch-runner">
            <div className="lq-panel-label"><span>02 / NATIVE RUNNERS</span><span>SANDBOXED</span></div>
            <h3>Compiled for the host.</h3>
            <div className="lq-runner-switcher" role="tablist" aria-label="Runner binary">{(Object.keys(RUNNERS) as RunnerPlatform[]).map((key) => { const item = RUNNERS[key]; const Icon = item.icon; return <button key={key} type="button" role="tab" aria-selected={runner === key} data-active={runner === key} onClick={() => setRunner(key)}><Icon size={16} />{item.label}</button>; })}</div>
            <div className="lq-runner-spec"><div className="lq-runner-spec-head"><RunnerIcon size={22} /><span>{activeRunner.label} build</span><span className="lq-live-dot" aria-hidden="true" /></div><div><span>Binary</span><code>{activeRunner.binary}</code></div><div><span>Format</span><code>{activeRunner.format}</code></div><p>{activeRunner.detail}</p></div>
            <div className="lq-runner-foot"><span><HardDrive size={13} strokeWidth={1.5} /> 0.1% CPU target</span><span><ShieldCheck size={13} strokeWidth={1.5} /> Symlink-safe sandbox</span></div>
          </SpotlightSurface>
          <SpotlightSurface className="lq-arch-card lq-arch-updater">
            <div className="lq-panel-label"><span>03 / UPDATER</span><span>ED25519</span></div><h3>Signed before install.</h3>
            <div className="lq-updater-flow"><div className="lq-updater-node"><FileKey2 size={16} strokeWidth={1.5} /><strong>latest.json</strong><small>version + artifact URL</small></div><span className="lq-updater-line" /><div className="lq-updater-node is-active"><Fingerprint size={16} strokeWidth={1.5} /><strong>.sig verify</strong><small>Ed25519 public key</small></div><span className="lq-updater-line" /><div className="lq-updater-node"><ShieldCheck size={16} strokeWidth={1.5} /><strong>Install</strong><small>passive next launch</small></div></div>
            <p className="lq-arch-note">The updater refuses an artifact whose signature does not match the embedded public key. No unverified payload is executed.</p>
          </SpotlightSurface>
          <SpotlightSurface className="lq-arch-card lq-arch-sandbox">
            <div className="lq-panel-label"><span>04 / SANDBOX</span><span>DISPOSABLE</span></div><h3>One process. Zero game files.</h3>
            <div className="lq-sandbox-tree"><span>~/Library/Application Support</span><span className="lq-tree-indent">com.projectlunar.lunarquest</span><span className="lq-tree-indent lq-tree-indent-2">simulated_games / 1261405904797044819</span><span className="lq-tree-indent lq-tree-indent-3">runner / window / IPC</span></div>
            <div className="lq-sandbox-stats"><div><strong>2 MB</strong><span>runner copy</span></div><div><strong>0</strong><span>game assets</span></div><div><strong>1</strong><span>process per slot</span></div></div>
          </SpotlightSurface>
          <SpotlightSurface className="lq-arch-card lq-arch-boundary">
            <div className="lq-panel-label"><span>05 / BOUNDARY</span><span>VERIFIABLE</span></div><h3>What is never read.</h3>
            <div className="lq-boundary-list"><div><span>Discord token</span><strong>NEVER</strong></div><div><span>Session cookies</span><strong>NEVER</strong></div><div><span>Chat messages</span><strong>NEVER</strong></div><div><span>Game memory</span><strong>NEVER</strong></div></div>
            <p className="lq-arch-note">Presence is a local write, not an account login. The edge API exposes no credential endpoint.</p>
          </SpotlightSurface>
        </div>
      </div>
    </section>
  );
};
