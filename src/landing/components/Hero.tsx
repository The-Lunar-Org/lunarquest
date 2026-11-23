import React, { useEffect, useRef, useState } from "react";
import { motion, useReducedMotion, useScroll, useTransform } from "framer-motion";
import { ArrowUpRight, ChevronDown, Laptop, Monitor, Terminal } from "lucide-react";
import { AppReplica } from "./app/AppReplica";
import { ReactiveGlassPill } from "./ReactiveGlassPill";
import { PLATFORMS, PLATFORM_KEYS, RELEASE, type PlatformKey } from "../content";
import { useDetectedPlatform } from "../lib/platform";
import { requestDownload } from "../lib/download";

const PLATFORM_ICONS = {
  macos: Laptop,
  windows: Monitor,
  linux: Terminal,
} as const;

export const AppleSvg: React.FC<{ className?: string }> = ({ className }) => (
  <svg className={className} viewBox="0 0 24 24" fill="currentColor" aria-hidden="true">
    <path d="M18.71 19.5c-.83 1.24-1.71 2.45-3.05 2.47-1.34.03-1.77-.79-3.29-.79-1.53 0-2 .77-3.27.82-1.31.05-2.3-1.32-3.14-2.53C4.25 17 2.94 12.45 4.7 9.39c.87-1.52 2.43-2.48 4.12-2.51 1.28-.02 2.5.87 3.29.87.78 0 2.26-1.07 3.81-.91.65.03 2.47.26 3.64 1.98-.09.06-2.17 1.28-2.15 3.81.03 3.02 2.65 4.03 2.68 4.04-.03.07-.42 1.44-1.38 2.83M15.97 6.38c.62-.75 1.04-1.8 0.92-2.85-.9.04-1.99.6-2.63 1.35-.58.67-1.09 1.74-.95 2.77.99.08 2.03-.52 2.66-1.27z" />
  </svg>
);

export const WindowsSvg: React.FC<{ className?: string }> = ({ className }) => (
  <svg className={className} viewBox="0 0 24 24" fill="currentColor" aria-hidden="true">
    <path d="M0 3.449L9.75 2.1v9.451H0m10.949-9.602L24 0v11.4H10.949M0 12.6h9.75v9.451L0 20.699M10.949 12.6H24V24l-12.902-1.799" />
  </svg>
);

export const LinuxSvg: React.FC<{ className?: string }> = ({ className }) => (
  <svg
    className={className}
    viewBox="0 0 24 24"
    fill="none"
    stroke="currentColor"
    strokeWidth="2"
    strokeLinecap="round"
    strokeLinejoin="round"
    aria-hidden="true"
  >
    <rect width="20" height="14" x="2" y="3" rx="2"></rect>
    <line x1="8" x2="16" y1="21" y2="21"></line>
    <line x1="12" x2="12" y1="17" y2="21"></line>
  </svg>
);

const TITLE_MAIN_WORDS = ["Finish", "Discord", "Quests."];
const TITLE_ACCENT_WORDS = ["without", "the", "80 GB", "download."];

interface HeroStageProps {
  onExploreClick?: () => void;
  isScrolled?: boolean;
}

export const HeroStage: React.FC<HeroStageProps> = ({ onExploreClick, isScrolled = false }) => {
  const detected = useDetectedPlatform();
  const detectedKey = detected === "unknown" ? null : (detected as PlatformKey);
  const [activePlatform, setActivePlatform] = useState<PlatformKey>(detectedKey ?? "macos");
  const [manualPlatform, setManualPlatform] = useState(false);
  const [cueVisible, setCueVisible] = useState(false);

  useEffect(() => {
    if (!manualPlatform && detectedKey) {
      setActivePlatform(detectedKey);
    }
  }, [detectedKey, manualPlatform]);

  useEffect(() => {
    const handleScroll = () => {
      const y = window.scrollY;
      setCueVisible(y > 30 && y < 220);
    };
    handleScroll();
    window.addEventListener("scroll", handleScroll, { passive: true });
    return () => window.removeEventListener("scroll", handleScroll);
  }, []);

  const choosePlatform = (platform: PlatformKey) => {
    setManualPlatform(true);
    setActivePlatform(platform);
  };

  return (
    <section id="hero-stage" className="lq-hero-fullscreen">
      <div className="lq-hero-sky" aria-hidden="true" />
      <div className="lq-hero-atmosphere" aria-hidden="true" />
      <div className="lq-hero-fullscreen-horizon" aria-hidden="true" />
      <div className="lq-hero-top-spacer" aria-hidden="true" />

      {/* Centerpiece Content with Staggered Word Unmasking */}
      <div className="lq-hero-fullscreen-center">
        <h1 className="lq-hero-face-title">
          <span className="lq-hero-face-title-main">
            {TITLE_MAIN_WORDS.map((word, i) => (
              <span key={word} className="lq-word-wrap">
                <span className="lq-word" style={{ "--i": i } as React.CSSProperties}>
                  {word}
                </span>
              </span>
            ))}
          </span>
          <span className="lq-hero-face-title-accent">
            {TITLE_ACCENT_WORDS.map((word, i) => (
              <span key={word} className="lq-word-wrap">
                <span
                  className="lq-word"
                  style={{ "--i": i + TITLE_MAIN_WORDS.length } as React.CSSProperties}
                >
                  {word}
                </span>
              </span>
            ))}
          </span>
        </h1>

        <p className="lq-hero-face-sub">
          Runs on your Mac or PC. Zero game installs, zero tokens.
        </p>

        {/* Apple-Grade Reactive Liquid Glass OS Action Button */}
        <div className="lq-hero-face-actions" role="group" aria-label="Download LunarQuest">
          <ReactiveGlassPill
            href={PLATFORMS[activePlatform].href}
            download={PLATFORMS[activePlatform].fileName}
            ariaLabel={`Download for ${PLATFORMS[activePlatform].label}`}
            isActive={true}
            onClick={(e) => {
              e.preventDefault();
              void requestDownload(PLATFORMS[activePlatform].href, PLATFORMS[activePlatform].fileName);
            }}
            icon={
              activePlatform === "macos" ? (
                <AppleSvg className="w-[18px] h-[18px] text-white shrink-0" />
              ) : activePlatform === "windows" ? (
                <WindowsSvg className="w-[18px] h-[18px] text-white shrink-0" />
              ) : (
                <LinuxSvg className="w-[18px] h-[18px] text-white shrink-0" />
              )
            }
            label={`Download for ${PLATFORMS[activePlatform].label}`}
          />
        </div>

        <div className="lq-hero-face-reassurance">
          <span>Free, open source, 100% local.</span>
        </div>
      </div>

      {/* Bottom Interactive Cue - Revealed on slight scroll alongside other options, fades as user enters content */}
      <a
        href="#app-preview"
        className="lq-hero-face-cue"
        data-visible={cueVisible}
        aria-label="Explore interactive app preview and architecture"
        onClick={(e) => {
          e.preventDefault();
          onExploreClick?.();
        }}
      >
        <span>How it works</span>
        <ChevronDown className="h-4 w-4" aria-hidden="true" />
      </a>
    </section>
  );
};

interface AppPreviewSectionProps {
  onBackToHero?: () => void;
}

export const AppPreviewSection: React.FC<AppPreviewSectionProps> = ({ onBackToHero }) => {
  const detected = useDetectedPlatform();
  const detectedKey = detected === "unknown" ? null : (detected as PlatformKey);
  const [activePlatform, setActivePlatform] = useState<PlatformKey>(detectedKey ?? "macos");
  const [manualPlatform, setManualPlatform] = useState(false);
  const frameRef = useRef<HTMLDivElement | null>(null);
  const reduceMotion = useReducedMotion();
  const { scrollYProgress } = useScroll({
    target: frameRef,
    offset: ["start end", "start 0.32"],
  });

  useEffect(() => {
    if (!manualPlatform && detectedKey) {
      setActivePlatform(detectedKey);
    }
  }, [detectedKey, manualPlatform]);

  const choosePlatform = (platform: PlatformKey) => {
    setManualPlatform(true);
    setActivePlatform(platform);
  };

  const scale = useTransform(scrollYProgress, [0, 1], [0.97, 1]);
  const y = useTransform(scrollYProgress, [0, 1], [24, 0]);
  const selectedInfo = PLATFORMS[activePlatform];

  return (
    <section id="app-preview" className="lq-hero">
      <div className="lq-hero-glow" aria-hidden="true" />
      <div className="lq-hero-gridlines" aria-hidden="true" />
      <div className="lq-container">
        {onBackToHero ? (
          <div className="lq-back-to-hero-wrap">
            <button
              type="button"
              className="lq-back-to-hero-btn"
              onClick={onBackToHero}
              aria-label="Back to overview"
            >
              <span>Back to Overview</span>
            </button>
          </div>
        ) : null}

        <div className="lq-hero-proof" role="group" aria-label="Product properties">
          <div className="lq-proof-item">
            <span className="lq-proof-value">15:00</span>
            <span className="lq-proof-label">Quest session</span>
          </div>
          <div className="lq-proof-item">
            <span className="lq-proof-value">&lt; 10 MB</span>
            <span className="lq-proof-label">Installer size</span>
          </div>
          <div className="lq-proof-item">
            <span className="lq-proof-value">Local IPC</span>
            <span className="lq-proof-label">No token access</span>
          </div>
          <div className="lq-proof-item">
            <span className="lq-proof-value">3 platforms</span>
            <span className="lq-proof-label">Native builds</span>
          </div>
        </div>

        <div className="lq-hero-stage" ref={frameRef}>
          <div className="lq-hero-stage-head">
            <div className="lq-hero-stage-label">
              <span className="lq-status-dot" aria-hidden="true" />
              Real v{RELEASE.appVersion} interface
              <span className="lq-stage-note">Interactive preview</span>
            </div>
            <div className="lq-os-chrome-switcher" role="group" aria-label="Preview operating system chrome">
              {PLATFORM_KEYS.map((key) => {
                const Icon = PLATFORM_ICONS[key];
                const active = key === activePlatform;
                return (
                  <button
                    key={key}
                    type="button"
                    className="lq-os-chrome-option"
                    data-active={active}
                    aria-pressed={active}
                    onClick={() => choosePlatform(key)}
                  >
                    {active ? (
                      <motion.span
                        layoutId="lq-os-chrome-pill"
                        className="lq-os-chrome-pill"
                        transition={{ type: "spring", stiffness: 380, damping: 32, mass: 0.5 }}
                      />
                    ) : null}
                    <Icon className="relative z-10 h-3.5 w-3.5" aria-hidden="true" />
                    <span className="relative z-10">{key === "windows" ? "Windows 11" : PLATFORMS[key].label}</span>
                  </button>
                );
              })}
            </div>
          </div>

          <motion.div
            className="lq-app-unfold"
            style={
              reduceMotion
                ? undefined
                : {
                    scale,
                    y,
                  }
            }
          >
            <div className="lq-app-rim" aria-hidden="true" />
            <AppReplica os={activePlatform} />
          </motion.div>

          <div className="lq-hero-stage-foot">
            <span>{selectedInfo.fileName}</span>
            <span className="lq-stage-foot-sep" aria-hidden="true" />
            <span>Search, choose an executable, start a session</span>
            <a href="#how-it-works" className="lq-stage-explore">
              Explore architecture
              <ArrowUpRight className="h-3 w-3" aria-hidden="true" />
            </a>
          </div>
        </div>
      </div>
    </section>
  );
};

export const Hero: React.FC<{ onExploreClick?: () => void }> = ({ onExploreClick }) => {
  return (
    <>
      <HeroStage onExploreClick={onExploreClick} />
      <AppPreviewSection />
    </>
  );
};
