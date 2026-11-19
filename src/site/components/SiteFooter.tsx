import React from "react";
import { ArrowUpRight, History, Scale } from "lucide-react";
import { FOOTER_GROUPS } from "../content";
import { LunarMark } from "./Icons";
import { AccessibilityPanel } from "./overlays/AccessibilityPanel";

interface SiteFooterProps { version: string; onOpenChangelog: () => void; onOpenLegal: () => void; }

export const SiteFooter: React.FC<SiteFooterProps> = ({ version, onOpenChangelog, onOpenLegal }) => (
  <footer className="lq-footer">
    <div className="lq-shell">
      <div className="lq-footer-top">
        <div className="lq-footer-brand">
          <a href="#top" className="lq-brand" aria-label="Back to top"><LunarMark size={22} /><span className="lq-wordmark">LUNARQUEST</span></a>
          <p>A local-first Discord quest companion. Native runners, local IPC, and a deliberately small surface area.</p>
          <div className="lq-footer-status"><span className="lq-live-dot" aria-hidden="true" />SYSTEM STATUS / NOMINAL</div>
        </div>
        <div className="lq-footer-groups">
          {FOOTER_GROUPS.map((group) => (
            <div key={group.title} className="lq-footer-group"><span>{group.title}</span>{group.links.map((link) => <a key={link.label} href={link.href} target={link.href.startsWith("http") ? "_blank" : undefined} rel={link.href.startsWith("http") ? "noreferrer" : undefined}>{link.label}{link.href.startsWith("http") ? <ArrowUpRight size={11} strokeWidth={1.5} /> : null}</a>)}</div>
          ))}
        </div>
      </div>
      <div className="lq-footer-actions"><button type="button" className="lq-footer-link" onClick={onOpenChangelog}><History size={14} strokeWidth={1.5} aria-hidden="true" />Changelog v{version}</button><button type="button" className="lq-footer-link" onClick={onOpenLegal}><Scale size={14} strokeWidth={1.5} aria-hidden="true" />Legal center</button><AccessibilityPanel /></div>
      <div className="lq-footer-bottom"><span>2026 Project Lunar Contributors</span><span>Independent software. Not affiliated with Discord Inc. or any game publisher.</span><a href="mailto:contact.theraj01@gmail.com">contact.theraj01@gmail.com</a></div>
    </div>
    <div className="lq-footer-wordmark" aria-hidden="true"><span>LUNARQUEST</span></div>
  </footer>
);
