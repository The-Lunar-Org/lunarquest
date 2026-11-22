import React, { useRef } from "react";
import { motion } from "framer-motion";
import { ChevronDown } from "lucide-react";
import { LiquidPill } from "./LiquidPill";
import { PLATFORMS, PLATFORM_KEYS, RELEASE, type PlatformKey } from "../content";
import { useDetectedPlatform } from "../lib/platform";

export const Hero: React.FC = () => {
  const heroRef = useRef<HTMLDivElement | null>(null);
  const detected = useDetectedPlatform();
  const detectedKey = detected === "unknown" ? null : (detected as PlatformKey);

  const scrollToDeepDive = (e: React.MouseEvent) => {
    e.preventDefault();
    document.getElementById("deep-dive")?.scrollIntoView({ behavior: "smooth" });
  };

  return (
    <section id="top" ref={heroRef} className="lq-needle-hero">
      <div className="lq-hero-glow" aria-hidden="true" />
      <div className="lq-hero-starlight" aria-hidden="true" />

      <div className="lq-container lq-needle-hero-container">
        {/* Central editorial headline */}
        <div className="lq-needle-title-wrap">
          <h1 className="lq-needle-title">
            <span className="lq-needle-title-line1">Finish Discord Quests.</span>
            <span className="lq-needle-title-line2">without the 80 GB download.</span>
          </h1>
        </div>

        {/* Minimal subtitle */}
        <p className="lq-needle-subhead">
          Runs on your Mac or PC. Zero game installs, zero tokens.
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
                label={key === "macos" ? "Mac" : platform.label}
                href={platform.href}
                fileName={platform.fileName}
                isDetected={isDetected}
                mouseContainer={heroRef}
              />
            );
          })}
        </div>

        {/* Micro reassurance note */}
        <div className="lq-needle-micro-note">
          <span>Free, open source, 100% local.</span>
        </div>

        {/* Bottom affordance / Deep Dive trigger */}
        <div className="lq-needle-trigger-wrap">
          <a
            href="#deep-dive"
            onClick={scrollToDeepDive}
            className="lq-needle-trigger-btn"
            aria-label="Scroll to architecture deep dive"
          >
            <span>How it works</span>
            <motion.div
              animate={{ y: [0, 3, 0] }}
              transition={{ repeat: Infinity, duration: 2, ease: "easeInOut" }}
              className="lq-needle-chevron"
            >
              <ChevronDown className="h-4 w-4" aria-hidden="true" />
            </motion.div>
          </a>
        </div>
      </div>
    </section>
  );
};
