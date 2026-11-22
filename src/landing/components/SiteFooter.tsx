import React from "react";
import { ArrowUpRight } from "lucide-react";
import { LEGAL_URL, RELEASE } from "../content";
import { LEGAL_CONTACT_EMAIL, NON_AFFILIATION_NOTICE } from "../../data/legalNotice";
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
    title: "Organization",
    links: [
      { label: "The Lunar Org", href: "https://github.com/The-Lunar-Org" },
      { label: "GitHub Repository", href: "https://github.com/The-Lunar-Org/lunarquest" },
      { label: "Support (Ko-fi)", href: RELEASE.support },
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
      { label: "DMCA & takedown", href: "/dmca/" },
      { label: "Open-source licences", href: "/legal/notices/" },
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
        <span>© {new Date().getFullYear()} <a href="https://github.com/The-Lunar-Org" target="_blank" rel="noopener noreferrer" className="hover:text-[var(--lq-text)] transition-colors">The Lunar Org</a></span>
        <span className="lq-footer-disclaimer">{NON_AFFILIATION_NOTICE}</span>
        <a href={`mailto:${LEGAL_CONTACT_EMAIL}`}>Legal contact</a>
      </div>
    </div>

    <div className="lq-footer-wordmark" aria-hidden="true">LUNARQUEST</div>
  </footer>
);
