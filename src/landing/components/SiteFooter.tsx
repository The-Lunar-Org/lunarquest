import React from "react";
import { ArrowUpRight, GitBranch } from "lucide-react";
import { FOOTER_GROUPS, RELEASE } from "../content";
import { LunarMark, Wordmark } from "./LunarMark";

export const SiteFooter: React.FC = () => (
  <footer className="relative overflow-hidden border-t border-white/[0.08] bg-black">
    <div className="mx-auto max-w-[1520px] px-4 sm:px-6 lg:px-10">
      <div className="grid gap-12 border-b border-white/[0.08] py-12 md:grid-cols-12 lg:py-16">
        <div className="md:col-span-5">
          <a href="#top" className="inline-flex items-center gap-2.5 text-white" aria-label="Back to top">
            <LunarMark size={26} />
            <Wordmark />
          </a>
          <p className="mt-5 max-w-xs text-[12px] leading-6 text-zinc-500">
            A local-first Discord quest companion for macOS, Windows, and Linux. Built with Tauri 2 and Rust.
          </p>

          <div className="mt-7 inline-flex items-center gap-2 border border-white/[0.09] bg-white/[0.015] px-2.5 py-2 font-mono text-[8px] uppercase tracking-[0.12em] text-zinc-500">
            <span className="pulse-dot relative h-1.5 w-1.5 rounded-full bg-white" />
            All systems nominal
          </div>
        </div>

        <div className="grid grid-cols-2 gap-8 sm:grid-cols-3 md:col-span-7">
          {FOOTER_GROUPS.map((group) => (
            <div key={group.title}>
              <div className="border-b border-white/[0.07] pb-2 font-mono text-[8px] uppercase tracking-[0.14em] text-zinc-500">
                {group.title}
              </div>
              <div className="mt-3 flex flex-col">
                {group.links.map((link) => (
                  <a
                    key={link.label}
                    href={link.href}
                    target={link.href.startsWith("http") ? "_blank" : undefined}
                    rel={link.href.startsWith("http") ? "noreferrer" : undefined}
                    className="group flex min-h-8 items-center justify-between gap-2 text-[11px] text-zinc-500 transition-colors hover:text-white"
                  >
                    {link.label}
                    {link.href.startsWith("http") && (
                      <ArrowUpRight
                        className="h-2.5 w-2.5 text-zinc-500 transition-colors group-hover:text-zinc-500"
                        strokeWidth={1.5}
                      />
                    )}
                  </a>
                ))}
              </div>
            </div>
          ))}
        </div>
      </div>

      <div className="flex flex-col gap-3 py-5 font-mono text-[8px] uppercase tracking-[0.1em] text-zinc-500 sm:flex-row sm:items-center sm:justify-between">
        <span>© 2026 Project Lunar Contributors</span>
        <div className="flex flex-wrap items-center gap-4">
          <a href={RELEASE.releasePage} target="_blank" rel="noreferrer" className="transition-colors hover:text-zinc-300">
            Release notes
          </a>
          <a href={RELEASE.support} target="_blank" rel="noreferrer" className="transition-colors hover:text-zinc-300">
            Support
          </a>
          <a href={RELEASE.email} className="transition-colors hover:text-zinc-300">
            Contact
          </a>
          <a
            href="https://github.com/The-Lunar-Org/lunarquest"
            target="_blank"
            rel="noreferrer"
            aria-label="Project Lunar on GitHub"
            className="flex h-8 w-8 items-center justify-center border border-white/10 transition-colors hover:border-white/30 hover:text-white"
          >
            <GitBranch className="h-3 w-3" strokeWidth={1.5} />
          </a>
        </div>
      </div>

      <div className="border-t border-white/[0.06] py-4 font-mono text-[7px] uppercase leading-4 tracking-[0.08em] text-zinc-500">
        Independent tool. Not affiliated with Discord Inc., Microsoft Corporation, Valve Corporation, or any game
        publisher. All trademarks belong to their respective owners.
      </div>
    </div>

    <div aria-hidden="true" className="relative h-[clamp(2.2rem,9vw,12rem)] overflow-hidden">
      <div className="absolute left-1/2 top-0 -translate-x-1/2 whitespace-nowrap font-sans text-[clamp(3rem,13.6vw,20rem)] font-medium leading-[0.74] tracking-[-0.07em] text-white/[0.37]">
        LUNARQUEST
      </div>
      <div className="absolute inset-x-0 bottom-0 h-16 bg-gradient-to-t from-black to-transparent" />
    </div>
  </footer>
);
