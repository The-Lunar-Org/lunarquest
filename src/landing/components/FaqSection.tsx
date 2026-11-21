import React, { useState } from "react";
import { AnimatePresence, motion, useReducedMotion } from "framer-motion";
import { Plus } from "lucide-react";
import { FAQ_ITEMS, LEGAL_URL } from "../content";
import { LEGAL_CONTACT_EMAIL } from "../../data/legalNotice";
import { Reveal } from "./Reveal";
import { SectionHeading } from "./SectionHeading";
import { SpotlightCard } from "./SpotlightCard";

export const FaqSection: React.FC = () => {
  const [openIndex, setOpenIndex] = useState<number | null>(0);
  const reduceMotion = useReducedMotion();

  return (
    <section id="faq" className="lq-section lq-faq-section" aria-labelledby="faq-title">
      <div className="lq-container">
        <SectionHeading
          index="04"
          eyebrow="FAQ"
          title="Questions, answered."
          description="Clear answers before you install. If something is still missing, contact support directly."
          id="faq-title"
        />

        <Reveal delay={0.06} className="lq-faq-layout">
          <div className="lq-faq-aside">
            <SpotlightCard className="lq-faq-aside-card">
              <div className="lq-feature-kicker">Need a hand?</div>
              <h3>Talk to a human.</h3>
              <p>Support covers setup, detection, runner behavior, and privacy requests.</p>
              <a href={`mailto:${LEGAL_CONTACT_EMAIL}`} className="lq-text-link">Contact support <span aria-hidden="true">↗</span></a>
              <a href={LEGAL_URL} className="lq-text-link">Legal center <span aria-hidden="true">↗</span></a>
              <div className="lq-faq-aside-foot"><span className="lq-status-dot" aria-hidden="true" /> Local-first by default</div>
            </SpotlightCard>
          </div>

          <div className="lq-faq-list">
            {FAQ_ITEMS.map((item, index) => {
              const open = openIndex === index;
              return (
                <div key={item.question} className="lq-faq-item" data-open={open}>
                  <h3>
                    <button
                      id={`faq-trigger-${index}`}
                      type="button"
                      className="lq-faq-trigger"
                      aria-expanded={open}
                      aria-controls={`faq-panel-${index}`}
                      onClick={() => setOpenIndex(open ? null : index)}
                    >
                      <span className="lq-faq-index">{String(index + 1).padStart(2, "0")}</span>
                      <span className="lq-faq-question">{item.question}</span>
                      <span className="lq-faq-icon" aria-hidden="true">
                        <Plus className="h-4 w-4" />
                      </span>
                    </button>
                  </h3>
                  <AnimatePresence initial={false}>
                    {open ? (
                      <motion.div
                        id={`faq-panel-${index}`}
                        role="region"
                        aria-labelledby={`faq-trigger-${index}`}
                        initial={reduceMotion ? { opacity: 1 } : { height: 0, opacity: 0 }}
                        animate={{ height: "auto", opacity: 1 }}
                        exit={reduceMotion ? { opacity: 1 } : { height: 0, opacity: 0 }}
                        transition={{ duration: reduceMotion ? 0.01 : 0.3, ease: [0.16, 1, 0.3, 1] }}
                        className="lq-faq-answer-wrap"
                      >
                        <p className="lq-faq-answer">{item.answer}</p>
                      </motion.div>
                    ) : null}
                  </AnimatePresence>
                </div>
              );
            })}
          </div>
        </Reveal>
      </div>
    </section>
  );
};
