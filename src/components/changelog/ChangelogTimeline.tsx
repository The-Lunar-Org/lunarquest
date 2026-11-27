import React, { useEffect, useState } from "react";
import { AnimatePresence, motion, useReducedMotion, useScroll, useSpring, useTransform } from "framer-motion";
import type { ReleaseEntry } from "../../data/changelog";
import { AnimatedReleaseCard } from "./AnimatedReleaseCard";

interface ChangelogTimelineProps {
  releases: ReleaseEntry[];
  currentVersion: string;
  scrollRef: React.RefObject<HTMLDivElement | null>;
}

export const ChangelogTimeline: React.FC<ChangelogTimelineProps> = ({
  releases,
  currentVersion,
  scrollRef,
}) => {
  const reduceMotion = useReducedMotion();
  const [expanded, setExpanded] = useState<Set<string>>(() => new Set([currentVersion]));

  const { scrollYProgress } = useScroll({
    container: scrollRef as React.RefObject<HTMLElement>,
    offset: ["start start", "end end"],
  });
  const smoothProgress = useSpring(scrollYProgress, {
    stiffness: 120,
    damping: 28,
    restDelta: 0.001,
  });
  const spineScale = useTransform(smoothProgress, (value) => (reduceMotion ? 1 : value));

  useEffect(() => {
    setExpanded((previous) => {
      const next = new Set(previous);
      for (const release of releases) {
        if (release.version === currentVersion) next.add(release.version);
      }
      return next;
    });
  }, [currentVersion, releases]);

  const toggle = (version: string) => {
    setExpanded((previous) => {
      const next = new Set(previous);
      if (next.has(version)) next.delete(version);
      else next.add(version);
      return next;
    });
  };

  return (
    <div className="relative px-6 py-5">
      <div className="changelog-spine absolute bottom-8 left-[31px] top-8 w-px" aria-hidden="true" />
      <motion.div
        className="changelog-spine-progress absolute bottom-8 left-[31px] top-8 w-px origin-top"
        style={{ scaleY: spineScale }}
        aria-hidden="true"
      />

      <motion.div layout className="space-y-4">
        <AnimatePresence initial={false} mode="popLayout">
          {releases.map((release, index) => (
            <AnimatedReleaseCard
              key={release.version}
              release={release}
              isCurrent={release.version === currentVersion}
              index={index}
              expanded={expanded.has(release.version)}
              onToggle={() => toggle(release.version)}
            />
          ))}
        </AnimatePresence>
      </motion.div>

      {releases.length === 0 && (
        <motion.div
          initial={{ opacity: 0, y: 8 }}
          animate={{ opacity: 1, y: 0 }}
          className="py-12 text-center"
        >
          <div className="font-mono text-[10px] uppercase tracking-[0.1em] text-[var(--text-tertiary)]">
            No matching releases
          </div>
          <p className="mt-2 text-[10.5px] text-[var(--text-secondary)]">Adjust the filter or search query.</p>
        </motion.div>
      )}
    </div>
  );
};
