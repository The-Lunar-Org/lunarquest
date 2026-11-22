import React, { useRef } from "react";
import { motion } from "framer-motion";
import { ChevronDown } from "lucide-react";
import { LiquidPill } from "./LiquidPill";
import { PLATFORMS, PLATFORM_KEYS, RELEASE, type PlatformKey } from "../content";
import { useDetectedPlatform } from "../lib/platform";

interface HeroProps {
  onToggleDeepDive: () => void;
  isDeepDiveOpen: boolean;
}

export const Hero: React.FC<HeroProps> = ({ onToggleDeepDive, isDeepDiveOpen }) => {
  const heroRef = useRef<HTMLDivElement | null>(null);
  const detected = useDetectedPlatform();
  const detectedKey = detected === "unknown" ? null : (detected as PlatformKey);

  return (
    <section id="top" ref={heroRef} className="lq-needle-hero">
      <div className="lq-hero-glow" aria-hidden="true" />
      <div className="lq-hero-gridlines" aria-hidden="true" />
      <div className="lq-hero-starlight" aria-hidden="true" />

      <div className="lq-container lq-needle-hero-container">
        {/* Eyebrow badge */}
        <div className="lq-needle-eyebrow">
          <span className="lq-status-dot" aria-hidden="true" />
          <span>Local desktop companion</span>
          <span className="lq-needle-eyebrow-divider" aria-hidden="true" />
          <span>v{RELEASE.appVersion}</span>
        </div>

        {/* Central editorial headline */}
        <div className="lq-needle-title-wrap">
          <h1 className="lq-needle-title">
            <span className="lq-needle-title-line1">Finish Discord Quests.</span>
            <span className="lq-needle-title-line2">without the 80 GB download.</span>
          </h1>
        </div>

        {/* Subtitle */}
        <p className="lq-needle-subhead">
          LunarQuest emulates lightweight native game runners and local Discord IPC presence
          directly on your machine. Zero account tokens. Zero game installs. Done in 15 minutes.
        </p>

        {/* Liquid Glass Download Pills */}
        <div
          className="lq-liquid-pills-row"
          role="group"
          aria-label="Download LunarQuest by Operating System"
        >
          {PLATFORM_KEYS.map((key) => {
            const platform = PLATFORMS[key];
            const isDetected = key === detectedKey;
            return (
              <LiquidPill
                key={key}
                platform={key}
                label={platform.label}
                format={key === "macos" ? ".dmg" : key === "windows" ? ".exe" : ".deb"}
                href={platform.href}
                fileName={platform.fileName}
                isDetected={isDetected}
                mouseContainer={heroRef}
              />
            );
          })}
        </div>

        {/* Sub-note */}
        <div className="lq-needle-micro-note">
          <span>Free & open architecture</span>
          <span className="lq-needle-dot" aria-hidden="true">·</span>
          <span>No account tokens</span>
          <span className="lq-needle-dot" aria-hidden="true">·</span>
          <span>15-minute runs</span>
        </div>

        {/* Bottom affordance / Deep Dive trigger */}
        <div className="lq-needle-trigger-wrap">
          <button
            type="button"
            onClick={onToggleDeepDive}
            className="lq-needle-trigger-btn"
            aria-expanded={isDeepDiveOpen}
            aria-controls="deep-dive-section"
          >
            <span>{isDeepDiveOpen ? "Collapse Deep Dive" : "How it works · Deep dive"}</span>
            <motion.div
              animate={{
                y: isDeepDiveOpen ? [0, -3, 0] : [0, 3, 0],
                rotate: isDeepDiveOpen ? 180 : 0,
              }}
              transition={{
                y: { repeat: Infinity, duration: 2, ease: "easeInOut" },
                rotate: { duration: 0.3 },
              }}
              className="lq-needle-chevron"
            >
              <ChevronDown className="h-4 w-4" aria-hidden="true" />
            </motion.div>
          </button>
        </div>
      </div>
    </section>
  );
};
