import React, { useEffect, useRef, useState } from "react";
import { motion, useReducedMotion, useScroll, useSpring, useTransform } from "framer-motion";
import { ArrowDown, ArrowUpRight, Check, Download, Laptop, Monitor, Terminal } from "lucide-react";
import { AppReplica } from "./app/AppReplica";
import { Reveal } from "./Reveal";
import { PLATFORMS, PLATFORM_KEYS, RELEASE, type PlatformKey } from "../content";
import { useDetectedPlatform } from "../lib/platform";
import { requestDownload } from "../lib/download";

const PLATFORM_ICONS = {
  macos: Laptop,
  windows: Monitor,
  linux: Terminal,
} as const;

export const Hero: React.FC = () => {
  const detected = useDetectedPlatform();
  const detectedKey = detected === "unknown" ? null : (detected as PlatformKey);
  const [activePlatform, setActivePlatform] = useState<PlatformKey>(detectedKey ?? "macos");
  const [manualPlatform, setManualPlatform] = useState(false);
  const activePlatformInfo = PLATFORMS[activePlatform];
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
  const rawRotate = useTransform(scrollYProgress, [0, 1], [11, 0]);
  const rawScale = useTransform(scrollYProgress, [0, 1], [0.945, 1]);
  const rawY = useTransform(scrollYProgress, [0, 1], [28, 0]);
  const rawGlow = useTransform(scrollYProgress, [0, 1], [0.18, 0.72]);
  const rotateX = useSpring(rawRotate, { stiffness: 90, damping: 25, mass: 0.7 });
  const scale = useSpring(rawScale, { stiffness: 90, damping: 25, mass: 0.7 });
  const y = useSpring(rawY, { stiffness: 90, damping: 25, mass: 0.7 });
  const glow = useSpring(rawGlow, { stiffness: 90, damping: 25, mass: 0.7 });
  const selectedInfo = PLATFORMS[activePlatform];

  return (
    <section id="top" className="lq-hero">
      <div className="lq-hero-glow" aria-hidden="true" />
      <div className="lq-hero-gridlines" aria-hidden="true" />
      <div className="lq-container">
        <div className="lq-hero-top">
          <Reveal className="lq-hero-heading-wrap">
            <div className="lq-hero-eyebrow">
              <span className="lq-status-dot" aria-hidden="true" />
              Local desktop companion
              <span className="lq-hero-eyebrow-divider" aria-hidden="true" />
              <span>v{RELEASE.appVersion}</span>
            </div>
            <h1 className="lq-hero-title">
              Finish Discord Quests.
              <span>Without installing 80 GB games.</span>
            </h1>
          </Reveal>

          <Reveal delay={0.08} className="lq-hero-side">
            <p className="lq-hero-subhead">
              LunarQuest emulates lightweight native game processes and local Discord IPC presence directly on your
              Mac, Windows, or Linux machine. Zero account tokens. Zero game downloads. Done in 15 minutes.
            </p>

            <div className="lq-hero-actions">
              <a
                href={activePlatformInfo.href}
                download
                className="lq-cta lq-cta--primary"
                onClick={(event) => {
                  event.preventDefault();
                  void requestDownload(activePlatformInfo.href, activePlatformInfo.fileName);
                }}
              >
                <Download className="h-4 w-4" aria-hidden="true" />
                Download for {activePlatformInfo.label}
              </a>
              <a href="#app-preview" className="lq-cta lq-cta--secondary">
                Explore Interactive App
                <ArrowDown className="h-4 w-4" aria-hidden="true" />
              </a>
            </div>

            <div className="lq-os-quick" role="group" aria-label="Choose a download platform">
              <span className="lq-os-quick-label">Also for</span>
              {PLATFORM_KEYS.map((key) => {
                const platform = PLATFORMS[key];
                const active = key === activePlatform;
                return (
                  <button
                    key={key}
                    type="button"
                    className="lq-os-quick-item"
                    data-active={active}
                    aria-pressed={active}
                    onClick={() => choosePlatform(key)}
                  >
                    {active ? <Check className="h-3 w-3" aria-hidden="true" /> : null}
                    {platform.label}
                  </button>
                );
              })}
            </div>
          </Reveal>
        </div>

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
                    rotateX,
                    scale,
                    y,
                    transformPerspective: 1600,
                  }
            }
          >
            <motion.div
              className="lq-app-rim"
              aria-hidden="true"
              style={reduceMotion ? undefined : { opacity: glow }}
            />
            <AppReplica os={activePlatform} />
          </motion.div>

          <div className="lq-hero-stage-foot">
            <span>{selectedInfo.fileName}</span>
            <span className="lq-stage-foot-sep" aria-hidden="true" />
            <span>Search, choose an executable, start a session</span>
            <a href="#app-preview" className="lq-stage-explore">
              Inspect the app
              <ArrowUpRight className="h-3 w-3" aria-hidden="true" />
            </a>
          </div>
        </div>
      </div>
    </section>
  );
};
