import React from "react";
import { motion, useReducedMotion } from "framer-motion";
import { ArrowUpRight } from "lucide-react";
import { AnimatedNumber } from "./AnimatedNumber";
import { Crosshair } from "./Crosshair";
import { Reveal } from "./Reveal";
import { useCommunityStats } from "../lib/community";
import { LEADERBOARD_URL } from "../content";

const STATUS_COPY = {
  loading: "Connecting",
  live: "Edge synced",
  building: "In build",
  offline: "Edge offline",
} as const;

export const CommunitySignal: React.FC = () => {
  const { totalUsers, totalOrbs, totalQuests, totalHours, activeNow, status } = useCommunityStats();
  const reduceMotion = useReducedMotion();
  const hasStats = status === "live" || status === "building";

  return (
    <section id="community" aria-labelledby="community-heading" className="relative overflow-hidden border-y border-white/[0.08] bg-[#050505]">
      <div
        aria-hidden="true"
        className="pointer-events-none absolute inset-0 bg-[radial-gradient(ellipse_48%_80%_at_70%_50%,rgba(255,255,255,0.05),transparent_72%)]"
      />
      <div className="relative mx-auto max-w-[1520px] px-4 sm:px-6 lg:px-10">
        <div className="grid border-x border-white/[0.07] lg:grid-cols-12">
          <Reveal className="relative flex flex-col justify-between border-b border-white/[0.08] p-6 sm:p-8 lg:col-span-4 lg:border-b-0 lg:border-r lg:p-10">
            <Crosshair className="-left-[6px] -top-[6px]" />
            <div>
              <div className="flex items-center justify-between gap-4 font-mono text-[8px] uppercase tracking-[0.16em] text-zinc-500">
                <span>01 / Community</span>
                <span className="flex items-center gap-1.5">
                  <span className={`pulse-dot relative h-1.5 w-1.5 rounded-full ${status === "live" ? "bg-white" : "bg-zinc-500"}`} />
                  {STATUS_COPY[status]}
                </span>
              </div>
              <h2 id="community-heading" className="sr-only">
                LunarQuest community totals
              </h2>
              <div className="mt-14 flex items-end gap-3 sm:mt-20">
                {hasStats ? (
                  <AnimatedNumber
                    value={totalUsers}
                    className="font-mono text-[clamp(4.4rem,7vw,7.4rem)] leading-[0.78] tracking-[-0.08em] text-white"
                  />
                ) : (
                  <span aria-hidden="true" className="font-mono text-[clamp(4.4rem,7vw,7.4rem)] leading-[0.78] tracking-[-0.08em] text-white">
                    —
                  </span>
                )}
                <span className="pb-1 text-[12px] text-zinc-500">runners</span>
              </div>
            </div>

            <div className="mt-12 grid grid-cols-2 border-t border-white/[0.08] pt-4">
              <div>
                <div className="flex items-center gap-2">
                  <span className="pulse-dot relative h-1 w-1 rounded-full bg-white" />
                  {hasStats ? (
                    <AnimatedNumber value={activeNow} className="font-mono text-xl tracking-[-0.04em] text-white" duration={1.2} />
                  ) : (
                    <span className="font-mono text-xl text-white">—</span>
                  )}
                </div>
                <div className="mt-2 font-mono text-[8px] uppercase tracking-[0.12em] text-zinc-500">Active now</div>
              </div>
              <div className="border-l border-white/[0.08] pl-4">
                {hasStats ? (
                  <AnimatedNumber value={totalQuests} className="font-mono text-xl tracking-[-0.04em] text-white" duration={1.5} />
                ) : (
                  <span className="font-mono text-xl text-white">—</span>
                )}
                <div className="mt-2 font-mono text-[8px] uppercase tracking-[0.12em] text-zinc-500">Quests logged</div>
              </div>
            </div>
          </Reveal>

          <Reveal delay={0.08} className="relative min-h-[390px] overflow-hidden lg:col-span-8 lg:min-h-[520px]">
            <div className="structural-grid-wide absolute inset-0 opacity-25" />
            <div className="absolute inset-0 bg-[radial-gradient(circle_at_50%_50%,rgba(255,255,255,0.11),transparent_30%)]" />

            <svg
              viewBox="0 0 900 520"
              className="absolute inset-0 h-full w-full"
              fill="none"
              aria-hidden="true"
              preserveAspectRatio="xMidYMid slice"
            >
              <circle cx="450" cy="260" r="228" stroke="rgba(255,255,255,0.08)" strokeWidth="1" />
              <circle cx="450" cy="260" r="174" stroke="rgba(255,255,255,0.12)" strokeWidth="1" strokeDasharray="2 8" />
              <circle cx="450" cy="260" r="118" stroke="rgba(255,255,255,0.18)" strokeWidth="1" />
              <circle cx="450" cy="260" r="66" stroke="rgba(255,255,255,0.28)" strokeWidth="1" />
              <path d="M54 260h300M546 260h300M450 8v104M450 408v104" stroke="rgba(255,255,255,0.12)" strokeWidth="1" />
              <path d="M450 32v34M450 454v34M58 260h34M808 260h34" stroke="rgba(255,255,255,0.3)" strokeWidth="1" />

              <motion.g
                style={{ transformOrigin: "450px 260px" }}
                animate={reduceMotion ? undefined : { rotate: 360 }}
                transition={{ duration: 56, repeat: Infinity, ease: "linear" }}
              >
                <circle cx="450" cy="32" r="4" fill="white" />
                <circle cx="675" cy="362" r="2.5" fill="rgba(255,255,255,0.6)" />
                <path d="M450 32a228 228 0 0 1 134 59" stroke="rgba(255,255,255,0.35)" strokeWidth="1" />
              </motion.g>

              <motion.g
                style={{ transformOrigin: "450px 260px" }}
                animate={reduceMotion ? undefined : { rotate: -360 }}
                transition={{ duration: 72, repeat: Infinity, ease: "linear" }}
              >
                <circle cx="450" cy="86" r="2.5" fill="rgba(255,255,255,0.75)" />
                <circle cx="318" cy="380" r="2" fill="rgba(255,255,255,0.45)" />
                <path d="M450 86a174 174 0 0 0-128 74" stroke="rgba(255,255,255,0.2)" strokeWidth="1" strokeDasharray="3 5" />
              </motion.g>

              {[0, 45, 90, 135, 180, 225, 270, 315].map((angle) => (
                <line
                  key={angle}
                  x1="450"
                  y1="260"
                  x2={450 + Math.cos((angle * Math.PI) / 180) * 244}
                  y2={260 + Math.sin((angle * Math.PI) / 180) * 244}
                  stroke="rgba(255,255,255,0.05)"
                  strokeWidth="1"
                />
              ))}
            </svg>

            <div className="absolute inset-0 flex flex-col items-center justify-center px-6 text-center">
              <div className="font-mono text-[8px] uppercase tracking-[0.2em] text-zinc-500">Total orbs earned</div>
              {hasStats ? (
                <AnimatedNumber
                  value={totalOrbs}
                  duration={2.1}
                  className="mt-3 font-mono text-[clamp(3.2rem,6.4vw,7rem)] leading-none tracking-[-0.08em] text-white"
                />
              ) : (
                <div className="mt-4 border border-white/15 px-4 py-2 font-mono text-[clamp(1.1rem,2.3vw,1.7rem)] uppercase tracking-[0.16em] text-white">
                  In build
                </div>
              )}
              <div className="mt-5 flex flex-wrap items-center justify-center gap-3 font-mono text-[8px] uppercase tracking-[0.12em] text-zinc-500">
                <span>{hasStats ? `${totalHours} hours simulated` : "Ingestion verification"}</span>
                <span className="h-1 w-1 rotate-45 border border-white/20" />
                <span>{status === "building" ? "Leaderboard in build" : "3 platforms"}</span>
              </div>
            </div>

            <div className="absolute inset-x-5 bottom-4 flex items-center justify-between font-mono text-[8px] uppercase tracking-[0.12em] text-zinc-500 sm:inset-x-8">
              <a href={LEADERBOARD_URL} className="flex items-center gap-2 transition-colors hover:text-white">
                Leaderboard
                <ArrowUpRight className="h-3 w-3" strokeWidth={1.5} />
              </a>
              <span>{STATUS_COPY[status]}</span>
            </div>

            <Crosshair className="-bottom-[6px] -right-[6px]" />
          </Reveal>
        </div>
      </div>
    </section>
  );
};
