import React from "react";
import { ArrowUpRight } from "lucide-react";
import { LEGAL_URL, RELEASE } from "../content";
import { LunarMark, Wordmark } from "./LunarMark";
import { AccessibilityMenu } from "./AccessibilityMenu";
import { requestDownload } from "../lib/download";

const FOOTER_GROUPS = [
  {
    title: "Product",
    links: [
      { label: "How it works", href: "#how-it-works" },
      { label: "App preview", href: "#app-preview" },
      { label: "Features", href: "#features" },
      { label: "Security", href: "#security" },
      { label: "FAQ", href: "#faq" },
      { label: "Download", href: "#download" },
    ],
  },
  {
    title: "Releases",
    links: [
      { label: "macOS · .dmg", href: RELEASE.macos },
      { label: "Windows · .exe", href: RELEASE.windows },
      { label: "Linux · .deb", href: RELEASE.linux },
      { label: "All downloads", href: RELEASE.releasePage },
    ],
  },
  {
    title: "Legal",
    links: [
      { label: "Legal center", href: LEGAL_URL },
      { label: "Terms of service", href: "/legal/terms/" },
      { label: "Privacy policy", href: "/legal/privacy/" },
      { label: "End-user license", href: "/legal/eula/" },
      { label: "Disclaimer", href: "/legal/disclaimer/" },
      { label: "Data charter", href: "/legal/data/" },
      { label: "Accessibility statement", href: "/legal/accessibility/" },
    ],
  },
] as const;

const DOWNLOAD_LINKS = new Set<string>([RELEASE.macos, RELEASE.windows, RELEASE.linux]);

interface SiteFooterProps {
  onOpenChangelog: () => void;
}

export const SiteFooter: React.FC<SiteFooterProps> = ({ onOpenChangelog }) => (
  <footer className="lq-footer">
    <div className="lq-container">
      <div className="lq-footer-grid">
        <div className="lq-footer-brand">
          <a href="#top" className="lq-brand" aria-label="Back to top">
            <LunarMark size={25} />
            <Wordmark />
          </a>
          <p>A local-first Discord quest companion for macOS, Windows, and Linux. Built with Tauri 2 and Rust.</p>
          <div className="lq-footer-badges">
            <span className="lq-footer-status">
              <span className="lq-status-dot" aria-hidden="true" />
              100% local architecture
            </span>
            <button type="button" className="lq-footer-action" onClick={onOpenChangelog}>
              Release notes v{RELEASE.appVersion}
              <ArrowUpRight className="h-3 w-3" aria-hidden="true" />
            </button>
            <AccessibilityMenu />
          </div>
        </div>

        {FOOTER_GROUPS.map((group) => (
          <div key={group.title} className="lq-footer-group">
            <div className="lq-footer-title">{group.title}</div>
            {group.links.map((link) => {
              if (DOWNLOAD_LINKS.has(link.href)) {
                return (
                  <a
                    key={link.label}
                    href={link.href}
                    onClick={(event) => {
                      event.preventDefault();
                      void requestDownload(link.href);
                    }}
                  >
                    {link.label}
                  </a>
                );
              }
              return (
                <a key={link.label} href={link.href}>
                  {link.label}
                </a>
              );
            })}
          </div>
        ))}
      </div>

      <div className="lq-footer-bottom">
        <span>© {new Date().getFullYear()} Project Lunar Contributors</span>
        <span>Independent tool. Not affiliated with Discord Inc. or any game publisher.</span>
        <a href={RELEASE.email}>Contact</a>
      </div>
    </div>

    <div className="lq-footer-wordmark-wrap" aria-hidden="true">
      <div className="lq-footer-wordmark">LUNARQUEST</div>
    </div>
  </footer>
);
