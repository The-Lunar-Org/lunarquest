import React from "react";
import logoImg from "../assets/logo.png";

interface LunarLogoProps {
  size?: number;
  className?: string;
  glow?: boolean;
  showWordmark?: boolean;
}

export const LunarLogo: React.FC<LunarLogoProps> = ({
  size = 32,
  className = "",
  glow = false,
  showWordmark = false,
}) => {
  const iconElement = (
    <div
      style={{ width: size, height: size }}
      className={`relative shrink-0 rounded-lg overflow-hidden select-none ${
        glow ? "shadow-[0_0_15px_rgba(255,255,255,0.25)]" : ""
      } ${className}`}
    >
      <img
        src={logoImg}
        alt="LunarQuest Starlight Logo"
        className="w-full h-full object-cover rounded-lg"
        loading="eager"
      />
    </div>
  );

  if (!showWordmark) {
    return iconElement;
  }

  return (
    <div className="flex items-center space-x-2.5">
      {iconElement}
      <div className="flex flex-col">
        <span className="text-sm font-bold tracking-tight text-white font-sans leading-none">
          LunarQuest
        </span>
        <span className="text-[9px] font-mono text-zinc-400 uppercase tracking-widest mt-0.5">
          Companion
        </span>
      </div>
    </div>
  );
};
