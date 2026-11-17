import React from "react";
import { ArrowUpRight } from "lucide-react";
import { SectionHeading } from "./SectionHeading";
import { Reveal } from "./Reveal";
import { LEADERBOARD_URL, LEGAL_URL } from "../content";

const FAQ_ITEMS = [
  {
    question: "Does LunarQuest need the game installed?",
    answer:
      "No. LunarQuest starts a lightweight native process with the executable name and window title Discord already detects. The game client is never downloaded or launched.",
  },
  {
    question: "Does it read my Discord token?",
    answer:
      "No. IPC writes activity to the local Discord socket. No token, password, cookie, or account handoff is requested at any point.",
  },
  {
    question: "Which systems are supported?",
    answer:
      "macOS arm64, Windows x64, and Linux musl. The download panel detects this browser locally and can be switched manually if the result is wrong.",
  },
  {
    question: "Is the community leaderboard live?",
    answer:
      "Not yet. The edge ledger is in build and starts with zero records. No seeded runners, rewards, or synthetic leaderboard entries are displayed.",
    href: LEADERBOARD_URL,
    linkLabel: "Open leaderboard status",
  },
  {
    question: "How do video quests work?",
    answer:
      "A bookmarklet or browser extension suppresses away-pause while audio stays muted and playback remains at an authentic 1.0x. The app links to both setup paths.",
  },
  {
    question: "How do I erase leaderboard data?",
    answer:
      "Leaderboard participation is opt-in. Erasure requires the anonymous device identifier used for submission, which removes the profile and all quest events.",
    href: "/legal/privacy/",
    linkLabel: "Read the privacy policy",
  },
  {
    question: "Where are the legal documents?",
    answer:
      "All public legal documents are hosted on this site: terms, privacy, EULA, disclaimer, and the data collection charter.",
    href: LEGAL_URL,
    linkLabel: "Open legal center",
  },
];

export const FaqSection: React.FC = () => (
  <section id="faq" className="relative border-t border-white/[0.06] py-20 lg:py-28">
    <div className="mx-auto max-w-[1520px] px-4 sm:px-6 lg:px-10">
      <SectionHeading index="04" eyebrow="FAQ" title="Questions. Answered." />

      <div className="mt-12 grid gap-10 lg:mt-16 lg:grid-cols-12 lg:gap-12">
        <Reveal className="lg:col-span-3">
          <div className="border-t border-white/[0.1] pt-4">
            <div className="font-mono text-[8px] uppercase tracking-[0.14em] text-zinc-500">Self-serve answers</div>
            <p className="mt-4 max-w-xs text-[12px] leading-6 text-zinc-500">
              Short operational answers. Legal terms are hosted directly on this site, not hidden behind a repository.
            </p>
            <a
              href={LEGAL_URL}
              className="group mt-7 flex min-h-11 items-center justify-between border border-white/15 px-3 font-mono text-[8px] uppercase tracking-[0.1em] text-zinc-300 transition-colors hover:border-white/40 hover:text-white"
            >
              Legal center
              <ArrowUpRight className="h-3.5 w-3.5 transition-transform group-hover:-translate-y-0.5 group-hover:translate-x-0.5" strokeWidth={1.5} />
            </a>
            <div className="mt-8 border-t border-white/[0.07] pt-4 font-mono text-[7px] uppercase leading-5 tracking-[0.08em] text-zinc-500">
              Support
              <br />
              <a href="mailto:contact.theraj01@gmail.com" className="text-zinc-300 transition-colors hover:text-white">
                contact.theraj01@gmail.com
              </a>
            </div>
          </div>
        </Reveal>

        <Reveal delay={0.08} className="lg:col-span-9">
          <div className="border-t border-white/[0.1]">
            {FAQ_ITEMS.map((item, index) => (
              <details key={item.question} className="group border-b border-white/[0.08]">
                <summary className="flex min-h-[72px] cursor-pointer list-none items-center gap-4 py-4 [&::-webkit-details-marker]:hidden">
                  <span className="w-6 shrink-0 font-mono text-[8px] tracking-[0.1em] text-zinc-500">
                    {String(index + 1).padStart(2, "0")}
                  </span>
                  <span className="flex-1 text-[14px] font-medium tracking-[-0.02em] text-zinc-100 transition-colors group-hover:text-white sm:text-[15px]">
                    {item.question}
                  </span>
                  <span aria-hidden="true" className="relative h-4 w-4 shrink-0 text-zinc-400">
                    <span className="absolute left-1/2 top-1/2 h-px w-3 -translate-x-1/2 -translate-y-1/2 bg-current" />
                    <span className="absolute left-1/2 top-1/2 h-3 w-px -translate-x-1/2 -translate-y-1/2 bg-current transition-transform duration-300 ease-[cubic-bezier(0.16,1,0.3,1)] group-open:rotate-90" />
                  </span>
                </summary>
                <div className="pb-6 pl-10 pr-12">
                  <p className="max-w-2xl text-[12px] leading-6 text-zinc-400">{item.answer}</p>
                  {item.href && (
                    <a
                      href={item.href}
                      target={item.href.startsWith("http") ? "_blank" : undefined}
                      rel={item.href.startsWith("http") ? "noreferrer" : undefined}
                      className="group/link mt-3 inline-flex min-h-8 items-center gap-2 font-mono text-[8px] uppercase tracking-[0.1em] text-zinc-300 transition-colors hover:text-white"
                    >
                      {item.linkLabel}
                      <ArrowUpRight className="h-3 w-3 transition-transform group-hover/link:-translate-y-0.5 group-hover/link:translate-x-0.5" strokeWidth={1.5} />
                    </a>
                  )}
                </div>
              </details>
            ))}
          </div>
        </Reveal>
      </div>
    </div>
  </section>
);
