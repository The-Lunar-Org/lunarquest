import React from "react";
import { motion, AnimatePresence } from "framer-motion";
import {
  Activity,
  ArrowUp,
  Cpu,
  Download,
  FileCheck2,
  HardDrive,
  Laptop,
  Layers,
  Lock,
  Monitor,
  Radio,
  ShieldCheck,
  Sparkles,
  Terminal,
} from "lucide-react";
import { HowItWorks } from "./HowItWorks";
import { AppDeepDive } from "./AppDeepDive";
import { BentoGrid } from "./BentoGrid";
import { FaqSection } from "./FaqSection";
import { DownloadDock } from "./DownloadDock";
import { SectionHeading } from "./SectionHeading";
import { SpotlightCard } from "./SpotlightCard";
import { PLATFORMS, RELEASE } from "../content";

interface DeepDiveSectionProps {
  isOpen: boolean;
  onClose: () => void;
}

export const DeepDiveSection: React.FC<DeepDiveSectionProps> = ({ isOpen, onClose }) => {
  return (
    <AnimatePresence>
      {isOpen && (
        <motion.div
          id="deep-dive-section"
          initial={{ opacity: 0, height: 0 }}
          animate={{ opacity: 1, height: "auto" }}
          exit={{ opacity: 0, height: 0 }}
          transition={{ duration: 0.6, ease: [0.16, 1, 0.3, 1] }}
          className="lq-deepdive-root"
        >
          {/* Subtle luminous division seam */}
          <div className="lq-deepdive-seam" aria-hidden="true" />

          {/* Architecture Pillars */}
          <section className="lq-section lq-architecture-section">
            <div className="lq-container">
              <SectionHeading
                index="01"
                eyebrow="Architecture & Security"
                title="Engineering behind zero game downloads."
                description="LunarQuest operates entirely on your physical machine. It bridges directly with your local Discord client without touching Discord's cloud servers or requiring your personal credentials."
                id="arch-title"
              />

              <div className="lq-arch-grid">
                <SpotlightCard as="article" className="lq-arch-card">
                  <div className="lq-arch-card-badge">
                    <Radio className="h-4 w-4" aria-hidden="true" />
                    <span>01 · Sockets</span>
                  </div>
                  <h3 className="lq-arch-card-title">Local IPC Handshake</h3>
                  <p className="lq-arch-card-copy">
                    Connects directly to the official local Discord desktop app via Unix domain sockets
                    (<code>/tmp/discord-ipc-0</code>) on macOS/Linux and Named Pipes (<code>\\.\pipe\discord-ipc-0</code>)
                    on Windows. Zero OAuth tokens, zero saved passwords.
                  </p>
                  <div className="lq-arch-card-spec">
                    <span className="lq-status-dot" aria-hidden="true" />
                    <span>No token compromise vector</span>
                  </div>
                </SpotlightCard>

                <SpotlightCard as="article" className="lq-arch-card">
                  <div className="lq-arch-card-badge">
                    <Cpu className="h-4 w-4" aria-hidden="true" />
                    <span>02 · Execution</span>
                  </div>
                  <h3 className="lq-arch-card-title">Headless Micro-Runners</h3>
                  <p className="lq-arch-card-copy">
                    Spawns lightweight simulated game processes matching the registered quest identifiers
                    (e.g., <code>cs2.exe</code>, <code>genshin.exe</code>). The operating system registers a legitimate
                    process tree while consuming less than 15 MB of RAM and 0% GPU load.
                  </p>
                  <div className="lq-arch-card-spec">
                    <span className="lq-status-dot" aria-hidden="true" />
                    <span>&lt; 15 MB RAM · No 80 GB downloads</span>
                  </div>
                </SpotlightCard>

                <SpotlightCard as="article" className="lq-arch-card">
                  <div className="lq-arch-card-badge">
                    <ShieldCheck className="h-4 w-4" aria-hidden="true" />
                    <span>03 · Provenance</span>
                  </div>
                  <h3 className="lq-arch-card-title">Cryptographic Releases</h3>
                  <p className="lq-arch-card-copy">
                    Compiled directly from audited Rust/Tauri source code. Every binary is published with
                    immutable SHA-256 release checksums, offline-first sandbox boundaries, and zero telemetric telemetry.
                  </p>
                  <div className="lq-arch-card-spec">
                    <span className="lq-status-dot" aria-hidden="true" />
                    <span>SHA-256 published manifest</span>
                  </div>
                </SpotlightCard>
              </div>
            </div>
          </section>

          {/* How It Works */}
          <HowItWorks />

          {/* Live App Replica & Feature Explorer */}
          <AppDeepDive />

          {/* Bento Feature Grid */}
          <BentoGrid />

          {/* Full Download Matrix & Quick Install */}
          <DownloadDock />

          {/* FAQ */}
          <FaqSection />

          {/* Collapse Footer Bar */}
          <div className="lq-deepdive-bottom-bar">
            <div className="lq-container lq-deepdive-bottom-content">
              <button
                type="button"
                onClick={onClose}
                className="lq-cta lq-cta--secondary lq-deepdive-collapse-btn"
              >
                <ArrowUp className="h-4 w-4" aria-hidden="true" />
                <span>Return to Top</span>
              </button>
            </div>
          </div>
        </motion.div>
      )}
    </AnimatePresence>
  );
};
