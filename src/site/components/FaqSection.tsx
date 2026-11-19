import React, { useState } from "react";
import { ArrowUpRight, Minus, Plus } from "lucide-react";
import { FAQ_ITEMS } from "../content";
import { Crosshair } from "./Icons";

export const FaqSection: React.FC = () => {
  const [open, setOpen] = useState<number | null>(0);
  return (
    <section id="faq" className="lq-section lq-faq-section">
      <div className="lq-shell">
        <div className="lq-section-kicker" data-reveal><Crosshair className="lq-crosshair" /><span>07 / FAQ</span><span className="lq-section-kicker-line" aria-hidden="true" /><span>OPERATIONAL DETAILS</span></div>
        <div className="lq-faq-layout">
          <div className="lq-faq-aside" data-reveal><h2>Read the fine print.</h2><p>Gatekeeper, SmartScreen, the Video Shield, console presence, and the opt-in ledger. No support theater.</p><div className="lq-faq-links"><a href="/legal/">Legal center<ArrowUpRight size={13} strokeWidth={1.5} /></a><a href="mailto:contact.theraj01@gmail.com">Talk to a human<ArrowUpRight size={13} strokeWidth={1.5} /></a></div></div>
          <div className="lq-faq-list" data-reveal>
            {FAQ_ITEMS.map((item, index) => {
              const expanded = open === index;
              return (
                <div key={item.question} className={`lq-faq-item ${expanded ? "is-open" : ""}`}>
                  <button type="button" className="lq-faq-question" aria-expanded={expanded} aria-controls={`lq-faq-answer-${index}`} onClick={() => setOpen(expanded ? null : index)}>
                    <span>{String(index + 1).padStart(2, "0")}</span><strong>{item.question}</strong>{expanded ? <Minus size={15} strokeWidth={1.5} /> : <Plus size={15} strokeWidth={1.5} />}
                  </button>
                  <div id={`lq-faq-answer-${index}`} className="lq-faq-answer" role="region" aria-hidden={!expanded}><div><p>{item.answer}</p></div></div>
                </div>
              );
            })}
          </div>
        </div>
      </div>
    </section>
  );
};
