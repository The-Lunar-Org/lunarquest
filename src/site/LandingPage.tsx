import React, { useEffect, useState } from "react";
import { APP_VERSION, PLATFORMS, type PlatformKey } from "./content";
import { useDetectedPlatform } from "./lib/platform";
import { DOWNLOAD_UNAVAILABLE_EVENT, requestDownload, type DownloadUnavailableDetail } from "./lib/download";
import { loadReleaseIndex, type ReleaseArtifact, type ReleaseIndex } from "./lib/releases";
import { ArchitectureGrid } from "./components/ArchitectureGrid";
import { FaqSection } from "./components/FaqSection";
import { Hero } from "./components/Hero";
import { LarpPlayground } from "./components/LarpPlayground";
import { LeaderboardSection } from "./components/LeaderboardSection";
import { ReleaseMatrix } from "./components/ReleaseMatrix";
import { SiteFooter } from "./components/SiteFooter";
import { SiteHeader } from "./components/SiteHeader";
import { VideoShieldLab } from "./components/VideoShieldLab";
import { WorkspaceStage } from "./components/WorkspaceStage";
import { ChangelogDrawer } from "./components/overlays/ChangelogDrawer";
import { DownloadFallbackDialog } from "./components/overlays/DownloadFallbackDialog";
import { LegalDrawer } from "./components/overlays/LegalDrawer";

export const LandingPage: React.FC = () => {
  const [releaseIndex, setReleaseIndex] = useState<ReleaseIndex | null>(null);
  const [changelogOpen, setChangelogOpen] = useState(false);
  const [legalOpen, setLegalOpen] = useState(false);
  const [downloadDetail, setDownloadDetail] = useState<DownloadUnavailableDetail | null>(null);
  const detected = useDetectedPlatform();
  const version = releaseIndex?.version ?? APP_VERSION;

  useEffect(() => {
    let mounted = true;
    void loadReleaseIndex().then((index) => {
      if (mounted) setReleaseIndex(index);
    });
    return () => {
      mounted = false;
    };
  }, []);

  useEffect(() => {
    const root = document.documentElement;
    root.dataset.lqTextScale = root.dataset.lqTextScale || "default";
    root.dataset.lqContrast = root.dataset.lqContrast || "normal";
    root.dataset.lqMotion = root.dataset.lqMotion || "no-preference";

    const elements = [...document.querySelectorAll<HTMLElement>("[data-reveal]")];
    if (!elements.length) return;
    if (window.matchMedia("(prefers-reduced-motion: reduce)").matches || root.dataset.lqMotion === "reduce") {
      elements.forEach((element) => element.classList.add("is-visible"));
      return;
    }
    const observer = new IntersectionObserver(
      (entries) => {
        entries.forEach((entry) => {
          if (entry.isIntersecting) {
            entry.target.classList.add("is-visible");
            observer.unobserve(entry.target);
          }
        });
      },
      { rootMargin: "0px 0px -12% 0px", threshold: 0.08 }
    );
    elements.forEach((element) => observer.observe(element));
    return () => observer.disconnect();
  }, []);

  useEffect(() => {
    const onUnavailable = (event: Event) => {
      setDownloadDetail((event as CustomEvent<DownloadUnavailableDetail>).detail);
    };
    window.addEventListener(DOWNLOAD_UNAVAILABLE_EVENT, onUnavailable);
    return () => window.removeEventListener(DOWNLOAD_UNAVAILABLE_EVENT, onUnavailable);
  }, []);

  const downloadPlatform = (platform: PlatformKey) => {
    const artifact = releaseIndex?.primaryByPlatform[platform];
    void requestDownload(artifact?.href ?? PLATFORMS[platform].href, artifact?.fileName ?? PLATFORMS[platform].fileName);
  };

  const downloadArtifact = (artifact: ReleaseArtifact) => {
    void requestDownload(artifact.href, artifact.fileName);
  };

  return (
    <div className="lq-page">
      <a className="lq-skip" href="#main">Skip to content</a>
      <div className="lq-grain" aria-hidden="true" />
      <SiteHeader
        version={version}
        releaseIndex={releaseIndex}
        detected={detected}
        onOpenChangelog={() => setChangelogOpen(true)}
        onDownload={downloadPlatform}
      />

      <main id="main">
        <Hero releaseIndex={releaseIndex} detected={detected} onDownload={downloadPlatform} />
        <WorkspaceStage />
        <LarpPlayground onDownload={downloadPlatform} />
        <VideoShieldLab />
        <ArchitectureGrid />
        <LeaderboardSection />
        <ReleaseMatrix releaseIndex={releaseIndex} onDownloadArtifact={downloadArtifact} />
        <FaqSection />
      </main>

      <SiteFooter
        version={version}
        onOpenChangelog={() => setChangelogOpen(true)}
        onOpenLegal={() => setLegalOpen(true)}
      />

      <ChangelogDrawer open={changelogOpen} onClose={() => setChangelogOpen(false)} />
      <LegalDrawer open={legalOpen} onClose={() => setLegalOpen(false)} />
      <DownloadFallbackDialog detail={downloadDetail} onClose={() => setDownloadDetail(null)} />
    </div>
  );
};
