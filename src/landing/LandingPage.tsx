import React, { useEffect, useState } from "react";
import { SiteHeader } from "./components/SiteHeader";
import { Hero } from "./components/Hero";
import { DeepDiveSection } from "./components/DeepDiveSection";
import { SiteFooter } from "./components/SiteFooter";
import { ChangelogDialog } from "./components/ChangelogDialog";
import { DownloadFallbackDialog } from "./components/DownloadFallbackDialog";
import { DOWNLOAD_UNAVAILABLE_EVENT, type DownloadUnavailableDetail } from "./lib/download";

export const LandingPage: React.FC = () => {
  const [changelogOpen, setChangelogOpen] = useState(false);
  const [fallbackArtifact, setFallbackArtifact] = useState<string | null>(null);
  const [fallbackOpen, setFallbackOpen] = useState(false);
  const [deepDiveOpen, setDeepDiveOpen] = useState(false);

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
    const checkHash = () => {
      if (window.location.hash && window.location.hash !== "#top" && window.location.hash !== "#main") {
        setDeepDiveOpen(true);
      }
    };
    checkHash();
    window.addEventListener("hashchange", checkHash);

    const handleAnchorClick = (e: MouseEvent) => {
      const anchor = (e.target as HTMLElement).closest("a");
      if (anchor && anchor.hash && anchor.hash !== "#top" && anchor.hash !== "#main") {
        setDeepDiveOpen(true);
      }
    };
    document.addEventListener("click", handleAnchorClick);

    return () => {
      window.removeEventListener("hashchange", checkHash);
      document.removeEventListener("click", handleAnchorClick);
    };
  }, []);

  const handleToggleDeepDive = () => {
    setDeepDiveOpen((prev) => {
      const next = !prev;
      if (next) {
        setTimeout(() => {
          document.getElementById("deep-dive-section")?.scrollIntoView({ behavior: "smooth" });
        }, 100);
      }
      return next;
    });
  };

  const handleCloseDeepDive = () => {
    window.scrollTo({ top: 0, behavior: "smooth" });
    setTimeout(() => {
      setDeepDiveOpen(false);
    }, 450);
  };

  return (
    <div className="lq-page">
      <a href="#main" className="lq-skip-link">Skip to content</a>
      <SiteHeader onOpenChangelog={() => setChangelogOpen(true)} />
      <main id="main">
        <Hero
          onToggleDeepDive={handleToggleDeepDive}
          isDeepDiveOpen={deepDiveOpen}
        />
        <DeepDiveSection
          isOpen={deepDiveOpen}
          onClose={handleCloseDeepDive}
        />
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
