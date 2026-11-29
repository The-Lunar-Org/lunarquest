import React, { useEffect, useState } from "react";
import { SiteHeader } from "./components/SiteHeader";
import { HeroStage, AppPreviewSection } from "./components/Hero";
import { HowItWorks } from "./components/HowItWorks";
import { AppDeepDive } from "./components/AppDeepDive";
import { BentoGrid } from "./components/BentoGrid";
import { ChangelogSection } from "./components/ChangelogSection";
import { FaqSection } from "./components/FaqSection";
import { DownloadDock } from "./components/DownloadDock";
import { SiteFooter } from "./components/SiteFooter";
import { ChangelogDialog } from "./components/ChangelogDialog";
import { DownloadFallbackDialog } from "./components/DownloadFallbackDialog";
import { DOWNLOAD_UNAVAILABLE_EVENT, type DownloadUnavailableDetail } from "./lib/download";
import { useTimeOfDay } from "./lib/useTimeOfDay";

export const LandingPage: React.FC = () => {
  const [changelogOpen, setChangelogOpen] = useState(false);
  const [fallbackArtifact, setFallbackArtifact] = useState<string | null>(null);
  const [fallbackOpen, setFallbackOpen] = useState(false);
  const [isScrolled, setIsScrolled] = useState(false);
  const timeOfDayInfo = useTimeOfDay();

  useEffect(() => {
    const onUnavailable = (event: Event) => {
      const detail = (event as CustomEvent<DownloadUnavailableDetail>).detail;
      setFallbackArtifact(detail?.fileName ?? null);
      setFallbackOpen(true);
    };
    window.addEventListener(DOWNLOAD_UNAVAILABLE_EVENT, onUnavailable);
    return () => window.removeEventListener(DOWNLOAD_UNAVAILABLE_EVENT, onUnavailable);
  }, []);

  useEffect(() => {
    const handleScroll = () => {
      setIsScrolled(window.scrollY > 50);
    };
    handleScroll();
    window.addEventListener("scroll", handleScroll, { passive: true });
    return () => window.removeEventListener("scroll", handleScroll);
  }, []);

  const scrollToApp = () => {
    const el = document.getElementById("app-preview") || document.getElementById("how-it-works");
    if (el) {
      const headerOffset = 76;
      const top = el.getBoundingClientRect().top + window.pageYOffset - headerOffset;
      window.scrollTo({ top, behavior: "smooth" });
    }
  };

  return (
    <div id="top" className="lq-page" data-tod={timeOfDayInfo.tod}>
      <a href="#main" className="lq-skip-link">Skip to content</a>
      <SiteHeader
        onOpenChangelog={() => setChangelogOpen(true)}
        timeOfDayInfo={timeOfDayInfo}
        isScrolled={isScrolled}
      />
      <main id="main">
        <HeroStage onExploreClick={scrollToApp} isScrolled={isScrolled} />
        <AppPreviewSection />
        <HowItWorks />
        <AppDeepDive />
        <BentoGrid />
        <ChangelogSection onOpenFullChangelog={() => setChangelogOpen(true)} />
        <FaqSection />
        <DownloadDock />
      </main>
      <SiteFooter onOpenChangelog={() => setChangelogOpen(true)} />
      <ChangelogDialog open={changelogOpen} onClose={() => setChangelogOpen(false)} />
      <DownloadFallbackDialog
        open={fallbackOpen}
        fileName={fallbackArtifact ?? undefined}
        onClose={() => setFallbackOpen(false)}
      />
      <div className="lq-noise" aria-hidden="true" />
    </div>
  );
};
