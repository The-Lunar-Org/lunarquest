import React from "react";
import { Layers, Terminal, Trophy } from "lucide-react";
import { HOW_IT_WORKS } from "../content";
import { Reveal } from "./Reveal";
import { SectionHeading } from "./SectionHeading";
import { SpotlightCard } from "./SpotlightCard";

const STEP_ICONS = [Layers, Terminal, Trophy] as const;

export const HowItWorks: React.FC = () => (
  <section id="how-it-works" className="lq-section lq-how-section" aria-labelledby="how-title">
    <div className="lq-container">
      <SectionHeading
        index="01"
        eyebrow="How it works"
        title="Three steps. One local session."
        description="No developer commands, no game launcher, no cloud relay. Pick the quest, let the local runner appear, and claim the reward when the timer finishes."
        id="how-title"
      />

      <div className="lq-how-track" aria-hidden="true">
        <svg viewBox="0 0 1200 18" preserveAspectRatio="none" className="lq-how-svg" aria-hidden="true" focusable="false">
          <path d="M0 9H1200" className="lq-how-line" />
          <path d="M0 9H1200" className="lq-how-beam" />
        </svg>
        <span className="lq-how-node" style={{ left: "0%" }} />
        <span className="lq-how-node" style={{ left: "50%" }} />
        <span className="lq-how-node" style={{ left: "100%" }} />
      </div>

      <div className="lq-how-grid">
        {HOW_IT_WORKS.map((step, index) => {
          const Icon = STEP_ICONS[index];
          return (
            <Reveal key={step.index} delay={index * 0.07}>
              <SpotlightCard as="article" className="lq-how-card">
                <div className="lq-how-card-top">
                  <span className="lq-how-number">{step.index}</span>
                  <span className="lq-how-icon">
                    <Icon className="h-4 w-4" aria-hidden="true" />
                  </span>
                </div>
                <h3 className="lq-how-title">{step.title}</h3>
                <p className="lq-how-copy">{step.detail}</p>
                <div className="lq-how-meta">
                  <span className="lq-status-dot" aria-hidden="true" />
                  {step.meta}
                </div>
              </SpotlightCard>
            </Reveal>
          );
        })}
      </div>
    </div>
  </section>
);
