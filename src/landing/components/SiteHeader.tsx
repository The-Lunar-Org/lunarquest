import React, { useEffect, useRef, useState } from "react";
import { AnimatePresence, motion, useReducedMotion } from "framer-motion";
import {
  ArrowUpRight,
  ChevronDown,
  Download,
  History,
  Laptop,
  Monitor,
  Terminal,
} from "lucide-react";
import { LunarMark, Wordmark } from "./LunarMark";
import {
  NAV_ITEMS,
  PLATFORMS,
  PLATFORM_KEYS,
  RELEASE,
  type NavId,
  type PlatformKey,
} from "../content";
import { useDetectedPlatform } from "../lib/platform";
import { requestDownload } from "../lib/download";

const PLATFORM_ICONS = {
  macos: Laptop,
  windows: Monitor,
  linux: Terminal,
} as const;

interface SiteHeaderProps {
  onOpenChangelog: () => void;
}

export const SiteHeader: React.FC<SiteHeaderProps> = ({ onOpenChangelog }) => {
  const detected = useDetectedPlatform();
  const detectedKey = detected === "unknown" ? null : (detected as PlatformKey);
  const [selectedPlatform, setSelectedPlatform] = useState<PlatformKey | null>(null);
  const activePlatform = selectedPlatform ?? detectedKey ?? "macos";
  const activePlatformInfo = PLATFORMS[activePlatform];
  const [downloadOpen, setDownloadOpen] = useState(false);
  const [activeSection, setActiveSection] = useState<NavId>("how-it-works");
  const [isScrolled, setIsScrolled] = useState(false);
  const downloadRef = useRef<HTMLDivElement | null>(null);
  const reduceMotion = useReducedMotion();

  useEffect(() => {
    const handleScroll = () => {
      setIsScrolled(window.scrollY > 40);
    };
    window.addEventListener("scroll", handleScroll, { passive: true });
    handleScroll();
    return () => window.removeEventListener("scroll", handleScroll);
  }, []);

  useEffect(() => {
    const sections = NAV_ITEMS.map((item) => document.getElementById(item.id)).filter(
      (section): section is HTMLElement => Boolean(section)
    );
    if (!sections.length) return;

    const observer = new IntersectionObserver(
      (entries) => {
        const visible = entries
          .filter((entry) => entry.isIntersecting)
          .sort((a, b) => b.intersectionRatio - a.intersectionRatio);
        if (visible[0]) {
          setActiveSection(visible[0].target.id as NavId);
        }
      },
      { rootMargin: "-24% 0px -58% 0px", threshold: [0.05, 0.2, 0.5] }
    );

    sections.forEach((section) => observer.observe(section));
    return () => observer.disconnect();
  }, []);

  useEffect(() => {
    if (!downloadOpen) return;
    const onPointerDown = (event: PointerEvent) => {
      if (!(event.target instanceof Node)) return;
      if (downloadRef.current?.contains(event.target)) return;
      setDownloadOpen(false);
    };
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === "Escape") setDownloadOpen(false);
    };
    document.addEventListener("pointerdown", onPointerDown);
    document.addEventListener("keydown", onKeyDown);
    return () => {
      document.removeEventListener("pointerdown", onPointerDown);
      document.removeEventListener("keydown", onKeyDown);
    };
  }, [downloadOpen]);

  return (
    <header className={`lq-header ${isScrolled ? "is-scrolled" : "is-top"}`}>
      <div className="lq-container lq-header-inner">
        <a href="#top" className="lq-brand" aria-label="LunarQuest home">
          <LunarMark size={25} />
          <Wordmark />
          <span className="lq-version-pill">v{RELEASE.appVersion}</span>
        </a>

        <nav className="lq-nav" aria-label="Page sections">
          {NAV_ITEMS.map((item) => {
            const active = activeSection === item.id;
            return (
              <a
                key={item.id}
                href={`#${item.id}`}
                className="lq-nav-link"
                data-active={active}
                aria-current={active ? "location" : undefined}
                onClick={() => setActiveSection(item.id)}
              >
                {active ? (
                  <motion.span
                    layoutId="lq-nav-pill"
                    className="lq-nav-pill"
                    transition={
                      reduceMotion
                        ? { duration: 0 }
                        : { type: "spring", stiffness: 360, damping: 34, mass: 0.55 }
                    }
                  />
                ) : null}
                <span>{item.label}</span>
              </a>
            );
          })}
        </nav>

        <div className="lq-header-actions">
          <button type="button" className="lq-changelog-link" onClick={onOpenChangelog}>
            <History className="h-3.5 w-3.5" aria-hidden="true" />
            Changelog
          </button>

          <div className="lq-download-split" ref={downloadRef}>
            <a
              href={activePlatformInfo.href}
              className="lq-download-main"
              download
              aria-label={`Download LunarQuest for ${activePlatformInfo.label}`}
              onClick={(event) => {
                event.preventDefault();
                void requestDownload(activePlatformInfo.href, activePlatformInfo.fileName);
              }}
            >
              <Download className="h-3.5 w-3.5" aria-hidden="true" />
              <span className="lq-download-label">Download</span>
              <span className="lq-download-os">for {activePlatformInfo.label}</span>
            </a>
            <button
              type="button"
              className="lq-download-toggle"
              aria-label="Choose another platform"
              aria-expanded={downloadOpen}
              aria-controls={downloadOpen ? "header-platform-menu" : undefined}
              onClick={() => setDownloadOpen((open) => !open)}
            >
              <ChevronDown className="h-3.5 w-3.5" aria-hidden="true" />
            </button>

            <AnimatePresence>
              {downloadOpen ? (
                <motion.div
                  id="header-platform-menu"
                  role="group"
                  aria-label="Download LunarQuest for another platform"
                  className="lq-platform-menu"
                  initial={reduceMotion ? { opacity: 1 } : { opacity: 0, y: -6, scale: 0.985 }}
                  animate={{ opacity: 1, y: 0, scale: 1 }}
                  exit={reduceMotion ? { opacity: 1 } : { opacity: 0, y: -4, scale: 0.99 }}
                  transition={{ duration: reduceMotion ? 0.01 : 0.18, ease: [0.16, 1, 0.3, 1] }}
                >
                  <div className="lq-platform-menu-head">
                    <span>Choose your platform</span>
                    <span className="lq-version-pill">installer v{RELEASE.installerVersion}</span>
                  </div>
                  {PLATFORM_KEYS.map((key) => {
                    const platform = PLATFORMS[key];
                    const Icon = PLATFORM_ICONS[key];
                    const isSelected = key === activePlatform;
                    return (
                      <a
                        key={key}
                        href={platform.href}
                        download
                        className="lq-platform-option"
                        data-active={isSelected}
                        onClick={(event) => {
                          event.preventDefault();
                          setSelectedPlatform(key);
                          setDownloadOpen(false);
                          void requestDownload(platform.href, platform.fileName);
                        }}
                      >
                        <span className="lq-platform-option-icon">
                          <Icon className="h-4 w-4" aria-hidden="true" />
                        </span>
                        <span className="lq-platform-option-copy">
                          <span>{platform.label}</span>
                          <small>{platform.detail} · {platform.format}</small>
                        </span>
                        <span className="lq-platform-option-arrow">
                          <ArrowUpRight className="h-3.5 w-3.5" aria-hidden="true" />
                        </span>
                      </a>
                    );
                  })}
                  <a href={RELEASE.releasePage} className="lq-platform-menu-footer">
                    All downloads and checksums
                    <ArrowUpRight className="h-3 w-3" aria-hidden="true" />
                  </a>
                </motion.div>
              ) : null}
            </AnimatePresence>
          </div>
        </div>
      </div>
    </header>
  );
};
