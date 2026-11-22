import React from "react";
import LiquidGlass from "liquid-glass-react";
import { Laptop, Monitor, Terminal } from "lucide-react";
import { requestDownload } from "../lib/download";
import type { PlatformKey } from "../content";

interface LiquidPillProps {
  platform: PlatformKey;
  label: string;
  format: string;
  href: string;
  fileName: string;
  isDetected?: boolean;
  mouseContainer?: React.RefObject<HTMLElement | null> | null;
}

const PLATFORM_ICONS = {
  macos: Laptop,
  windows: Monitor,
  linux: Terminal,
};

export const LiquidPill: React.FC<LiquidPillProps> = ({
  platform,
  label,
  format,
  href,
  fileName,
  isDetected = false,
  mouseContainer,
}) => {
  const Icon = PLATFORM_ICONS[platform];

  const handleClick = () => {
    void requestDownload(href, fileName);
  };

  const handleKeyDown = (event: React.KeyboardEvent) => {
    if (event.key === "Enter" || event.key === " ") {
      event.preventDefault();
      handleClick();
    }
  };

  return (
    <div
      role="button"
      tabIndex={0}
      aria-label={`Download LunarQuest for ${label} (${format})`}
      onClick={handleClick}
      onKeyDown={handleKeyDown}
      className={`lq-liquid-pill-anchor ${isDetected ? "lq-liquid-pill--detected" : ""}`}
    >
      <LiquidGlass
        cornerRadius={9999}
        displacementScale={38}
        blurAmount={0.08}
        elasticity={0.3}
        saturation={1.1}
        aberrationIntensity={1.4}
        mode="standard"
        mouseContainer={mouseContainer}
        className="lq-liquid-pill-glass"
        padding="14px 28px"
      >
        <div className="lq-liquid-pill-inner">
          <Icon className="h-4 w-4 lq-liquid-pill-icon" aria-hidden="true" />
          <span className="lq-liquid-pill-label">{label}</span>
          <span className="lq-liquid-pill-format">{format}</span>
          {isDetected && (
            <span className="lq-liquid-pill-badge" title="Detected for your device">
              Detected
            </span>
          )}
        </div>
      </LiquidGlass>
    </div>
  );
};
