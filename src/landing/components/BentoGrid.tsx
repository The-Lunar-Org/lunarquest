import React from "react";
import { motion, useReducedMotion } from "framer-motion";
import {
  Check,
  Cookie,
  EyeOff,
  Fingerprint,
  KeyRound,
  Laptop,
  Monitor,
  Network,
  ShieldCheck,
  Terminal,
} from "lucide-react";
import { Reveal } from "./Reveal";
import { SectionHeading } from "./SectionHeading";
import { SpotlightCard } from "./SpotlightCard";

const OS_BINARIES = [
  { os: "Windows", binary: "PE32+ / .exe", detail: "Windows 10 / 11 x64", icon: Monitor },
  { os: "macOS", binary: "Mach-O / .app", detail: "Apple Silicon & Intel", icon: Laptop },
  { os: "Linux", binary: "Static Musl ELF", detail: "x86-64 / DEB & RPM", icon: Terminal },
] as const;

const SECURITY_POINTS = [
  {
    icon: KeyRound,
    title: "No token access",
    detail: "LunarQuest never asks for, reads, or stores a Discord token, password, cookie, or session.",
  },
  {
    icon: EyeOff,
    title: "No memory scraping",
    detail: "It only reads standard OS process tables and writes to the local Discord IPC socket.",
  },
  {
    icon: Fingerprint,
    title: "Anonymous device labels",
    detail: "No username, handle, or email is collected. Only a salted device hash keeps operational metrics distinct.",
  },
  {
    icon: ShieldCheck,
    title: "On-demand HWID defense",
    detail: "Zero continuous hardware scanning. One-way salted hashes protect platform integrity only on verified challenges.",
  },
  {
    icon: Laptop,
    title: "Dock-free background tray",
    detail: "Minimizing to system tray completely removes the app from the macOS Dock while keeping quests alive.",
  },
  {
    icon: Network,
    title: "No required cloud",
    detail: "The core emulation runs 100% locally. Anonymous device metrics are the only optional edge signal.",
  },
] as const;

export const BentoGrid: React.FC = () => {
  const reduceMotion = useReducedMotion();

  return (
    <section id="features" className="lq-section lq-bento-section" aria-labelledby="features-title">
      <div className="lq-container">
        <SectionHeading
          index="03"
          eyebrow="Native architecture"
          title="Built local. Built native."
          description="A small Rust process, a real native window, and a direct line to the Discord client. Nothing else needs to know you are there."
          id="features-title"
        />

        <div className="lq-bento-grid">
          <Reveal className="lq-bento-span-7">
            <SpotlightCard as="article" className="lq-bento-card lq-local-card">
              <div className="lq-bento-head">
                <div>
                  <div className="lq-feature-kicker"><ShieldCheck className="h-3.5 w-3.5" aria-hidden="true" /> Local execution</div>
                  <h3>100% local. Zero token access.</h3>
                </div>
                <span className="lq-bento-badge"><span className="lq-status-dot" aria-hidden="true" />No cloud required</span>
              </div>

              <div className="lq-local-diagram" role="group" aria-label="LunarQuest reads the process table and writes to local Discord IPC. It never reads tokens, cookies, or memory.">
                <div className="lq-local-node">
                  <span className="lq-local-node-icon"><Terminal className="h-4 w-4" aria-hidden="true" /></span>
                  <span><strong>OS process table</strong><small>read-only detection</small></span>
                </div>
                <span className="lq-local-link" aria-hidden="true">
                  <svg viewBox="0 0 120 28" className="lq-local-line" aria-hidden="true" focusable="false">
                    <path d="M0 14h110" />
                    <path d="M0 14h110" className="lq-local-pulse" />
                  </svg>
                  <ChevronArrow />
                </span>
                <div className="lq-local-node lq-local-node--focus">
                  <span className="lq-local-node-icon"><Fingerprint className="h-4 w-4" aria-hidden="true" /></span>
                  <span><strong>discord-ipc-0</strong><small>local socket only</small></span>
                </div>
                <span className="lq-local-link" aria-hidden="true">
                  <svg viewBox="0 0 120 28" className="lq-local-line" aria-hidden="true" focusable="false">
                    <path d="M0 14h110" />
                    <path d="M0 14h110" className="lq-local-pulse" />
                  </svg>
                  <ChevronArrow />
                </span>
                <div className="lq-local-node">
                  <span className="lq-local-node-icon"><Monitor className="h-4 w-4" aria-hidden="true" /></span>
                  <span><strong>Discord desktop</strong><small>your existing client</small></span>
                </div>
                <div className="lq-local-blocked">
                  <span><KeyRound className="h-3.5 w-3.5" aria-hidden="true" /> tokens</span>
                  <span><Cookie className="h-3.5 w-3.5" aria-hidden="true" /> cookies</span>
                  <span><EyeOff className="h-3.5 w-3.5" aria-hidden="true" /> memory</span>
                  <strong>never read</strong>
                </div>
              </div>
            </SpotlightCard>
          </Reveal>

          <Reveal delay={0.06} className="lq-bento-span-5">
            <SpotlightCard as="article" className="lq-bento-card lq-size-card">
              <div className="lq-bento-head">
                <div>
                  <div className="lq-feature-kicker"><Terminal className="h-3.5 w-3.5" aria-hidden="true" /> Tauri 2 + Rust</div>
                  <h3>A small native core.</h3>
                </div>
                <span className="lq-bento-badge">Compiled</span>
              </div>

              <div className="lq-size-compare">
                <div className="lq-size-row">
                  <div><span>LunarQuest installer</span><strong>&lt; 10 MB</strong></div>
                  <div className="lq-size-track"><motion.span initial={reduceMotion ? { scaleX: 1 } : { scaleX: 0 }} whileInView={{ scaleX: 1 }} viewport={{ once: true }} transition={{ duration: reduceMotion ? 0.01 : 1.1, ease: [0.16, 1, 0.3, 1] }} className="lq-size-fill" style={{ width: "7%" }} /></div>
                </div>
                <div className="lq-size-row lq-size-row--muted">
                  <div><span>Typical game install</span><strong>100+ GB</strong></div>
                  <div className="lq-size-track"><motion.span initial={reduceMotion ? { scaleX: 1 } : { scaleX: 0 }} whileInView={{ scaleX: 1 }} viewport={{ once: true }} transition={{ duration: reduceMotion ? 0.01 : 1.1, delay: 0.1, ease: [0.16, 1, 0.3, 1] }} className="lq-size-fill lq-size-fill--muted" style={{ width: "100%" }} /></div>
                </div>
              </div>

              <div className="lq-size-note">
                <Check className="h-3.5 w-3.5" aria-hidden="true" />
                No Electron runtime. No browser engine download. One native window.
              </div>
            </SpotlightCard>
          </Reveal>

          <Reveal delay={0.1} className="lq-bento-span-7">
            <SpotlightCard as="article" className="lq-bento-card lq-binary-card">
              <div className="lq-bento-head">
                <div>
                  <div className="lq-feature-kicker"><Network className="h-3.5 w-3.5" aria-hidden="true" /> Multi-OS binaries</div>
                  <h3>Compiled for the machine you use.</h3>
                </div>
                <span className="lq-bento-badge">3 native targets</span>
              </div>
              <div className="lq-binary-list">
                {OS_BINARIES.map((target) => {
                  const Icon = target.icon;
                  return (
                    <div key={target.os} className="lq-binary-row">
                      <span className="lq-binary-icon"><Icon className="h-4 w-4" aria-hidden="true" /></span>
                      <span className="lq-binary-os">{target.os}</span>
                      <code>{target.binary}</code>
                      <span>{target.detail}</span>
                      <span className="lq-status-dot" aria-hidden="true" />
                    </div>
                  );
                })}
              </div>
            </SpotlightCard>
          </Reveal>

          <Reveal delay={0.14} className="lq-bento-span-5">
            <SpotlightCard as="article" className="lq-bento-card lq-privacy-card">
              <div className="lq-bento-head">
                <div>
                  <div className="lq-feature-kicker"><ShieldCheck className="h-3.5 w-3.5" aria-hidden="true" /> Privacy</div>
                  <h3>Anonymous by design.</h3>
                </div>
              </div>
              <div className="lq-privacy-switch" aria-hidden="true">
                <span className="lq-privacy-switch-track"><span /></span>
                <span>Username &amp; handle storage</span>
                <span className="lq-privacy-off">Not collected</span>
              </div>
              <p className="lq-privacy-copy">
                There is no leaderboard, username, machine handle, or external sign-in. Anonymous device metrics carry no account identity, and quest presence stays on this machine.
              </p>
              <div className="lq-privacy-foot">
                <span className="lq-status-dot" aria-hidden="true" />
                Local architecture stays local
              </div>
            </SpotlightCard>
          </Reveal>
        </div>

        <div id="security" className="lq-security-band">
          <Reveal>
            <div className="lq-security-head">
              <div className="lq-feature-kicker"><ShieldCheck className="h-3.5 w-3.5" aria-hidden="true" /> Security</div>
              <h2>Zero-trust by construction.</h2>
              <p>The safest credential is the one LunarQuest never asks for.</p>
            </div>
          </Reveal>
          <div className="lq-security-grid">
            {SECURITY_POINTS.map((point, index) => {
              const Icon = point.icon;
              return (
                <Reveal key={point.title} delay={0.04 + index * 0.05}>
                  <div className="lq-security-item">
                    <span className="lq-security-icon"><Icon className="h-4 w-4" aria-hidden="true" /></span>
                    <h3>{point.title}</h3>
                    <p>{point.detail}</p>
                  </div>
                </Reveal>
              );
            })}
          </div>
        </div>
      </div>
    </section>
  );
};

function ChevronArrow() {
  return (
    <svg viewBox="0 0 10 10" className="lq-local-arrow" aria-hidden="true">
      <path d="m2 1 4 4-4 4" />
    </svg>
  );
}
