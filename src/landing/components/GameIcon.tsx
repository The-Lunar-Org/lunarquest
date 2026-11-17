import React, { useEffect, useState } from "react";

interface GameIconProps {
  name: string;
  iconUrl: string;
  className?: string;
}

export const GameIcon: React.FC<GameIconProps> = ({ name, iconUrl, className = "" }) => {
  const [failed, setFailed] = useState(false);
  const [loaded, setLoaded] = useState(false);

  useEffect(() => {
    setFailed(false);
    setLoaded(false);
  }, [iconUrl]);

  const initials = name
    .replace(/[^a-zA-Z0-9\s]/g, " ")
    .split(/\s+/)
    .filter(Boolean)
    .slice(0, 2)
    .map((word) => word[0])
    .join("")
    .toUpperCase();

  return (
    <span className={`lq-game-mark ${className}`} data-loaded={loaded}>
      {!failed && iconUrl ? (
        <img
          src={iconUrl}
          alt=""
          loading="lazy"
          decoding="async"
          onLoad={() => setLoaded(true)}
          onError={() => setFailed(true)}
          className="lq-game-mark-img"
        />
      ) : null}
      <span className="lq-game-mark-fallback" aria-hidden="true">
        {initials || "LQ"}
      </span>
    </span>
  );
};
