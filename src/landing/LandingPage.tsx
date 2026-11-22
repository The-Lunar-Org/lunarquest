import React, { useEffect, useState } from "react";
import { SiteHeader } from "./components/SiteHeader";
import { Hero } from "./components/Hero";
import { HowItWorks } from "./components/HowItWorks";
import { AppDeepDive } from "./components/AppDeepDive";
import { BentoGrid } from "./components/BentoGrid";
import { FaqSection } from "./components/FaqSection";
import { DownloadDock } from "./components/DownloadDock";
import { SiteFooter } from "./components/SiteFooter";
import { ChangelogDialog } from "./components/ChangelogDialog";
import { DownloadFallbackDialog } from "./components/DownloadFallbackDialog";
import { DOWNLOAD_UNAVAILABLE_EVENT, type DownloadUnavailableDetail } from "./lib/download";

export const LandingPage: React.FC = () => {
  const [changelogOpen, setChangelogOpen] = useState(false);
  const [fallbackArtifact, setFallbackArtifact] = useState<string | null>(null);
  const [fallbackOpen, setFallbackOpen] = useState(false);

  useEffect(() => {
    const onUnavailable = (event: Event) => {
      const detail = (event as CustomEvent<DownloadUnavailableDetail>).detail;
      setFallbackArtifact(detail?.fileName ?? null);
      setFallbackOpen(true);
    };
    window.addEventListener(DOWNLOAD_UNAVAILABLE_EVENT, onUnavailable);
    return () => window.removeEventListener(DOWNLOAD_UNAVAILABLE_EVENT, onUnavailable);
  }, []);

  return (
    <div className="lq-page">
      <a href="#main" className="lq-skip-link">Skip to content</a>
      <SiteHeader onOpenChangelog={() => setChangelogOpen(true)} />
      <main id="main">
        <Hero />
        <HowItWorks />
        <AppDeepDive />
        <BentoGrid />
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
