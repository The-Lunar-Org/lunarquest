import React from "react";
import { Crosshair } from "../Icons";
export const SectionMark: React.FC<{ index: string; eyebrow: string; title: string; detail?: string }> = ({ index, eyebrow, title, detail }) => <div className="lq-section-mark" data-reveal><div className="lq-section-index"><Crosshair className="lq-crosshair" /><span>{index}</span><span>{eyebrow}</span></div><div className="lq-section-title-row"><h2>{title}</h2>{detail ? <p>{detail}</p> : null}</div></div>;
