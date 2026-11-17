import React from "react";
import { Reveal } from "./Reveal";

interface SectionHeadingProps {
  index: string;
  eyebrow: string;
  title: React.ReactNode;
  description?: React.ReactNode;
  className?: string;
  id?: string;
}

export const SectionHeading: React.FC<SectionHeadingProps> = ({
  index,
  eyebrow,
  title,
  description,
  className = "",
  id,
}) => (
  <Reveal className={className}>
    <div className="lq-section-heading">
      <div className="lq-section-kicker">
        <span className="lq-section-index">{index}</span>
        <span className="lq-hairline-short" aria-hidden="true" />
        <span>{eyebrow}</span>
      </div>
      <h2 id={id} className="lq-section-title">
        {title}
      </h2>
      {description ? <div className="lq-section-copy">{description}</div> : null}
    </div>
  </Reveal>
);
