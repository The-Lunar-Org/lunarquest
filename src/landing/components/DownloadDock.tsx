import React, { useState } from "react";
import {
  ArrowUpRight,
  Check,
  Copy,
  Download,
  Laptop,
  Monitor,
  ShieldCheck,
  Terminal,
} from "lucide-react";
import {
  PLATFORMS,
  PLATFORM_KEYS,
  RELEASE,
  type PlatformKey,
} from "../content";
import { Reveal } from "./Reveal";
import { SectionHeading } from "./SectionHeading";
import { SpotlightCard } from "./SpotlightCard";
import { requestDownload } from "../lib/download";

const PLATFORM_ICONS = {
  macos: Laptop,
  windows: Monitor,
  linux: Terminal,
} as const;

const FILE_SIZES: Record<PlatformKey, string> = {
  macos: "7.9 MB",
  windows: "4.2 MB",
  linux: "7.2 MB",
};

const SECONDARY_LINKS: Record<PlatformKey, { label: string; href: string } | null> = {
  macos: null,
  windows: { label: "MSI alternative", href: RELEASE.windowsMsi },
  linux: { label: "RPM alternative", href: RELEASE.linuxRpm },
};

const INSTALL_COMMANDS = [
  { id: "unix", label: "macOS · Linux", command: "curl -fsSL https://lunarquest.pages.dev/install.sh | sh" },
  { id: "win", label: "Windows", command: "irm https://lunarquest.pages.dev/install.ps1 | iex" },
] as const;

const QuickInstall: React.FC = () => {
  const [copied, setCopied] = useState<string | null>(null);

  const copy = async (id: string, command: string) => {
    try {
      await navigator.clipboard.writeText(command);
      setCopied(id);
      window.setTimeout(() => setCopied((current) => (current === id ? null : current)), 1600);
    } catch {
      // Clipboard permission denied: the command stays selectable in the code block.
    }
  };

  return (
    <SpotlightCard as="article" className="lq-quick-install">
      <div className="lq-quick-head">
        <span className="lq-quick-badge">
          <ShieldCheck className="h-3.5 w-3.5" aria-hidden="true" />
          Zero-quarantine quick install
        </span>
        <span className="lq-quick-reco">Recommended on macOS</span>
      </div>
      <p className="lq-quick-copy">
        Terminal installs skip the browser quarantine flag entirely: curl fetches the exact release,
        verifies its SHA-256 against the published manifest, and copies the app into Applications.
      </p>
      <div className="lq-quick-commands">
        {INSTALL_COMMANDS.map((item) => (
          <div key={item.id} className="lq-quick-row">
            <span className="lq-quick-os">{item.label}</span>
            <code className="lq-quick-cmd">{item.command}</code>
            <button
              type="button"
              className="lq-quick-copy-btn"
              onClick={() => void copy(item.id, item.command)}
              aria-label={`Copy install command for ${item.label}`}
            >
              {copied === item.id ? (
                <Check className="h-3.5 w-3.5" aria-hidden="true" />
              ) : (
                <Copy className="h-3.5 w-3.5" aria-hidden="true" />
              )}
              <span>{copied === item.id ? "Copied" : "Copy"}</span>
            </button>
          </div>
        ))}
      </div>
      <details className="lq-quick-help">
        <summary>Already downloaded via Chrome and seeing “damaged”?</summary>
        <div className="lq-quick-help-body">
          <code>xattr -cr /Applications/LunarQuest.app</code>
          <span>Run this once in Terminal to clear the quarantine flag, then open LunarQuest normally.</span>
        </div>
      </details>
    </SpotlightCard>
  );
};

export const DownloadDock: React.FC = () => (
  <section id="download" className="lq-section lq-download-section" aria-labelledby="download-title">
    <div className="lq-container">
      <SectionHeading
        index="05"
        eyebrow="Download"
        title="One native app. Three platforms."
        description="Install the complete desktop app, including the embedded runner. No game client, no account token, no cloud account."
        id="download-title"
      />

      <div className="lq-download-grid">
        {PLATFORM_KEYS.map((key, index) => {
          const platform = PLATFORMS[key];
          const Icon = PLATFORM_ICONS[key];
          const secondary = SECONDARY_LINKS[key];
          return (
            <Reveal key={key} delay={index * 0.06}>
              <SpotlightCard as="article" className="lq-download-card">
                <div className="lq-download-card-head">
                  <span className="lq-download-icon"><Icon className="h-5 w-5" aria-hidden="true" /></span>
                  <span className="lq-download-version">v{RELEASE.appVersion}</span>
                </div>
                <h3>{platform.label}</h3>
                <p>{platform.detail}</p>
                <div className="lq-download-file">
                  <code>{platform.fileName}</code>
                  <span>{FILE_SIZES[key]}</span>
                </div>
                <div className="lq-download-meta">
                  <span>{platform.format}</span>
                  <span>Installer v{RELEASE.installerVersion}</span>
                </div>
                <a
                  href={platform.href}
                  download
                  className="lq-download-action"
                  onClick={(event) => {
                    event.preventDefault();
                    void requestDownload(platform.href, platform.fileName);
                  }}
                >
                  <Download className="h-4 w-4" aria-hidden="true" />
                  Download for {platform.label}
                </a>
                <div className="lq-download-links">
                  {secondary ? (
                    <a
                      href={secondary.href}
                      download
                      onClick={(event) => {
                        event.preventDefault();
                        void requestDownload(secondary.href);
                      }}
                    >
                      {secondary.label} <ArrowUpRight className="h-3 w-3" aria-hidden="true" />
                    </a>
                  ) : <span>Apple Silicon build</span>}
                  <a href={RELEASE.releasePage}>Checksums <ArrowUpRight className="h-3 w-3" aria-hidden="true" /></a>
                </div>
              </SpotlightCard>
            </Reveal>
          );
        })}
      </div>

      <Reveal delay={0.1} className="lq-quick-wrap">
        <QuickInstall />
      </Reveal>

      <Reveal delay={0.12} className="lq-download-foot">
        <span><span className="lq-status-dot" aria-hidden="true" />Full desktop installers · app + embedded runner</span>
        <span>Source app v{RELEASE.appVersion} · installer build v{RELEASE.installerVersion}</span>
        <a href={RELEASE.releasePage}>All downloads <ArrowUpRight className="h-3 w-3" aria-hidden="true" /></a>
      </Reveal>
    </div>
  </section>
);
