import React from "react";
import { motion, useScroll, useSpring } from "framer-motion";
import { ArrowUpRight, GitBranch } from "lucide-react";
import { LunarMark, Wordmark } from "./LunarMark";
import { MagneticLink } from "./MagneticLink";
import { LEADERBOARD_URL, NAV_ITEMS, PLATFORMS, RELEASE } from "../content";
import { useDetectedPlatform } from "../lib/platform";

export const SiteHeader: React.FC = () => {
  const { scrollYProgress } = useScroll();
  const progress = useSpring(scrollYProgress, { stiffness: 120, damping: 30, restDelta: 0.001 });
  const platform = useDetectedPlatform();
  const platformInfo = platform === "unknown" ? null : PLATFORMS[platform];
  const downloadHref = platformInfo?.href ?? RELEASE.releasePage;

  return (
    <header className="sticky top-0 z-50 border-b border-white/[0.08] bg-black/95">
      <div className="mx-auto flex h-14 max-w-[1520px] items-center justify-between gap-4 px-4 sm:px-6 lg:px-10">
        <a href="#top" aria-label="LunarQuest home" className="group flex shrink-0 items-center gap-2.5 text-white">
          <LunarMark size={24} className="text-white" />
          <Wordmark />
          <span className="hidden border border-white/10 px-1.5 py-0.5 font-mono text-[9px] tracking-[0.04em] text-zinc-500 lg:inline">
            v{RELEASE.version}
          </span>
        </a>

        <nav aria-label="Page sections" className="hidden items-center gap-6 md:flex">
          {NAV_ITEMS.map((item) => (
            <a
              key={item.href}
              href={item.href}
              className="group flex items-baseline gap-2 font-mono text-[10px] uppercase tracking-[0.12em] text-zinc-500 transition-colors hover:text-white"
            >
              <span className="text-[8px] text-zinc-500 transition-colors group-hover:text-zinc-400">{item.index}</span>
              <span className="relative">
                {item.label}
                <span className="absolute -bottom-1 left-0 h-px w-full origin-left scale-x-0 bg-white transition-transform duration-300 ease-[cubic-bezier(0.16,1,0.3,1)] group-hover:scale-x-100" />
              </span>
            </a>
          ))}
        </nav>

        <div className="flex shrink-0 items-center gap-2">
          <a
            href={LEADERBOARD_URL}
            className="hidden h-11 items-center border border-white/10 px-3 font-mono text-[9px] uppercase tracking-[0.12em] text-zinc-400 transition-colors hover:border-white/30 hover:text-white lg:flex"
          >
            Leaderboard
          </a>
          <a
            href={RELEASE.releasePage}
            target="_blank"
            rel="noreferrer"
            aria-label="LunarQuest releases on GitHub"
            className="hidden h-11 w-11 items-center justify-center border border-white/10 text-zinc-400 transition-colors hover:border-white/30 hover:text-white sm:flex"
          >
            <GitBranch className="h-4 w-4" strokeWidth={1.5} />
          </a>
          <MagneticLink
            href={downloadHref}
            external
            ariaLabel={platformInfo ? `Download LunarQuest for ${platformInfo.label}` : "Open LunarQuest releases"}
            className="px-4 text-[11px]"
          >
            Download
            {platformInfo && <span className="hidden lg:inline">for {platformInfo.label}</span>}
            <ArrowUpRight className="h-3.5 w-3.5" strokeWidth={1.5} />
          </MagneticLink>
        </div>
      </div>

      <motion.span
        aria-hidden="true"
        style={{ scaleX: progress }}
        className="absolute inset-x-0 bottom-0 h-px origin-left bg-white/50 will-change-transform"
      />
    </header>
  );
};
