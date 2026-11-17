import React, { useRef } from "react";
import {
  motion,
  useMotionValue,
  useReducedMotion,
  useScroll,
  useSpring,
  useTransform,
} from "framer-motion";
import { ArrowDown, Download } from "lucide-react";
import { ProductFrame } from "./ProductFrame";
import { CatalogScene } from "./scenes/CatalogScene";
import { MagneticLink } from "./MagneticLink";
import { Reveal } from "./Reveal";
import { Crosshair } from "./Crosshair";
import { AnimatedNumber } from "./AnimatedNumber";
import { PLATFORMS, RELEASE } from "../content";
import { useDetectedPlatform } from "../lib/platform";

export const Hero: React.FC = () => {
  const frameRef = useRef<HTMLDivElement>(null);
  const reduceMotion = useReducedMotion();
  const platform = useDetectedPlatform();
  const platformInfo = platform === "unknown" ? null : PLATFORMS[platform];
  const downloadHref = platformInfo?.href ?? RELEASE.releasePage;
  const rawTiltX = useMotionValue(0);
  const rawTiltY = useMotionValue(0);
  const tiltX = useSpring(rawTiltX, { stiffness: 90, damping: 20, mass: 0.45 });
  const tiltY = useSpring(rawTiltY, { stiffness: 90, damping: 20, mass: 0.45 });

  const { scrollYProgress } = useScroll({
    target: frameRef,
    offset: ["start 96%", "start 43%"],
  });

  const rotateXRaw = useTransform(scrollYProgress, [0, 1], [6, 0]);
  const translateYRaw = useTransform(scrollYProgress, [0, 1], [28, 0]);
  const scaleRaw = useTransform(scrollYProgress, [0, 1], [0.98, 1]);
  const rotateX = useSpring(rotateXRaw, { stiffness: 92, damping: 25, mass: 0.55 });
  const translateY = useSpring(translateYRaw, { stiffness: 92, damping: 25, mass: 0.55 });
  const scale = useSpring(scaleRaw, { stiffness: 92, damping: 25, mass: 0.55 });

  const handlePointerMove = (event: React.PointerEvent<HTMLDivElement>) => {
    if (reduceMotion || event.pointerType !== "mouse") return;
    const bounds = event.currentTarget.getBoundingClientRect();
    rawTiltY.set(((event.clientX - bounds.left) / bounds.width - 0.5) * 2.2);
    rawTiltX.set(((event.clientY - bounds.top) / bounds.height - 0.5) * -1.6);
  };

  const resetTilt = () => {
    rawTiltX.set(0);
    rawTiltY.set(0);
  };

  return (
    <section id="top" className="relative overflow-hidden pb-16 pt-16 sm:pt-24 lg:pb-24 lg:pt-28">
      <div aria-hidden="true" className="spotlight-hero pointer-events-none absolute inset-x-0 top-0 h-[940px]" />
      <div
        aria-hidden="true"
        className="structural-grid pointer-events-none absolute inset-x-0 top-0 h-[940px] opacity-50 [mask-image:linear-gradient(to_bottom,black,transparent_88%)]"
      />
      <div aria-hidden="true" className="pointer-events-none absolute inset-y-0 left-1/2 w-full max-w-[1520px] -translate-x-1/2 border-x border-white/[0.055]" />

      <div className="relative mx-auto max-w-[1520px] px-4 sm:px-6 lg:px-10">
        <div className="grid items-end gap-10 lg:grid-cols-12 lg:gap-8">
          <div className="lg:col-span-8">
            <Reveal>
              <div className="mb-7 flex items-center gap-3 font-mono text-[9px] uppercase tracking-[0.18em] text-zinc-500">
                <span className="relative flex h-1.5 w-1.5">
                  <span className="absolute inset-0 rounded-full bg-white" />
                  <span className="absolute inset-[-3px] rounded-full border border-white/25" />
                </span>
                <span>Tauri 2</span>
                <span className="text-zinc-500">/</span>
                <span>Rust</span>
                <span className="text-zinc-500">/</span>
                <span>Local IPC</span>
              </div>
            </Reveal>

            <Reveal delay={0.05}>
              <h1 className="max-w-[1120px] text-[clamp(3.25rem,7.85vw,7.55rem)] font-medium leading-[0.86] tracking-[-0.05em] text-white">
                Discord quests.
                <br />
                <span className="text-[#8f8f8f]">Without the game.</span>
              </h1>
            </Reveal>
          </div>

          <Reveal delay={0.12} className="lg:col-span-4 lg:border-l lg:border-white/[0.09] lg:pl-7">
            <p className="max-w-md text-[14px] leading-7 tracking-[-0.01em] text-zinc-400">
              Local game presence for Discord quests. No game install. No account token.
            </p>

            <div className="mt-7 flex flex-wrap gap-2.5">
              <MagneticLink
                href={downloadHref}
                external
                ariaLabel={platformInfo ? `Download LunarQuest for ${platformInfo.label}` : "Open LunarQuest releases"}
              >
                <Download className="h-3.5 w-3.5" strokeWidth={1.5} />
                {platformInfo ? `Download for ${platformInfo.label}` : "Download latest release"}
              </MagneticLink>
              <MagneticLink href="#community" variant="secondary">
                See the signal
                <ArrowDown className="h-3.5 w-3.5" strokeWidth={1.5} />
              </MagneticLink>
            </div>

            <div className="mt-9 grid grid-cols-2 border-y border-white/[0.09]">
              <div className="py-3 pr-4">
                <AnimatedNumber
                  value={25296}
                  className="font-mono text-lg tracking-[-0.04em] text-white"
                />
                <div className="mt-1 font-mono text-[8px] uppercase tracking-[0.14em] text-zinc-500">
                  Detectable titles
                </div>
              </div>
              <div className="border-l border-white/[0.09] py-3 pl-4">
                <div className="font-mono text-lg tracking-[-0.04em] text-white">15:00</div>
                <div className="mt-1 font-mono text-[8px] uppercase tracking-[0.14em] text-zinc-500">
                  Quest threshold
                </div>
              </div>
            </div>

            <div className="mt-3 flex items-center justify-between font-mono text-[8px] uppercase tracking-[0.12em] text-zinc-500">
              <span>v{RELEASE.version} / Stable</span>
              <div className="flex items-center gap-2">
                <a href={RELEASE.windows} target="_blank" rel="noreferrer" className="transition-colors hover:text-white">
                  Windows
                </a>
                <span className="text-zinc-500">/</span>
                <a href={RELEASE.linux} target="_blank" rel="noreferrer" className="transition-colors hover:text-white">
                  Linux
                </a>
              </div>
            </div>
          </Reveal>
        </div>

        <div ref={frameRef} className="relative mt-16 sm:mt-20 lg:mt-24 [perspective:1700px]">
          <div className="mb-3 flex items-end justify-between gap-4 font-mono text-[8px] uppercase tracking-[0.14em] text-zinc-500">
            <div className="flex flex-wrap items-center gap-2">
              <span className="flex items-center gap-2 text-zinc-400">
                <span className="pulse-dot relative h-1 w-1 rounded-full bg-white" />
                Live interface
              </span>
              <span className="text-zinc-500">/</span>
              <span>Catalog</span>
            </div>
            <div className="hidden items-center gap-2 sm:flex">
              <span>Scroll to settle</span>
              <span className="h-px w-8 bg-white/15" />
              <span className="text-zinc-500">01</span>
            </div>
          </div>

          <motion.div
            style={
              reduceMotion
                ? undefined
                : { rotateX, y: translateY, scale, transformOrigin: "50% 0%" }
            }
            className="origin-top will-change-transform"
          >
            <motion.div
              onPointerMove={handlePointerMove}
              onPointerLeave={resetTilt}
              style={
                reduceMotion
                  ? undefined
                  : { rotateX: tiltX, rotateY: tiltY, transformStyle: "preserve-3d" }
              }
            >
              <ProductFrame
                ariaLabel="LunarQuest catalog interface showing live quest campaigns, search, filters, and monochrome game cards."
                title="LunarQuest / Catalog"
                status="Local"
                className="group/frame transition-transform duration-700 ease-[cubic-bezier(0.16,1,0.3,1)] hover:scale-[1.003]"
                bodyClassName="h-[292px] sm:h-[580px]"
              >
                <CatalogScene />
              </ProductFrame>
            </motion.div>
          </motion.div>

          <Crosshair className="-left-3 top-1/2 hidden lg:block" />
          <Crosshair className="-right-3 top-1/2 hidden lg:block" />

          <div className="mt-3 flex flex-wrap items-center justify-between gap-2 border-t border-white/[0.06] pt-2 font-mono text-[8px] uppercase tracking-[0.12em] text-zinc-500">
            <span>Native window / source accurate</span>
            <span>App v{RELEASE.version}</span>
          </div>
        </div>
      </div>
    </section>
  );
};
