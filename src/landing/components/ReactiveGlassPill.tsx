import React, { useRef } from "react";

interface ReactiveGlassPillProps {
  href: string;
  download?: string;
  ariaLabel: string;
  isActive?: boolean;
  onClick: (e: React.MouseEvent<HTMLAnchorElement>) => void;
  icon: React.ReactNode;
  label: string;
}

export const ReactiveGlassPill: React.FC<ReactiveGlassPillProps> = ({
  href,
  download,
  ariaLabel,
  isActive = false,
  onClick,
  icon,
  label,
}) => {
  const pillRef = useRef<HTMLAnchorElement | null>(null);

  const handlePointerMove = (e: React.PointerEvent<HTMLAnchorElement>) => {
    const el = pillRef.current;
    if (!el) return;
    const rect = el.getBoundingClientRect();
    const x = (e.clientX - rect.left) / rect.width;
    const y = (e.clientY - rect.top) / rect.height;
    el.style.setProperty("--rx", `${(x * 100).toFixed(1)}%`);
    el.style.setProperty("--ry", `${(y * 100).toFixed(1)}%`);
  };

  const handlePointerLeave = () => {
    const el = pillRef.current;
    if (!el) return;
    el.style.setProperty("--rx", "50%");
    el.style.setProperty("--ry", "50%");
  };

  return (
    <a
      ref={pillRef}
      href={href}
      download={download}
      aria-label={ariaLabel}
      className={`lq-glass-pill ${isActive ? "lq-glass-pill--active" : ""}`}
      onClick={onClick}
      onPointerMove={handlePointerMove}
      onPointerLeave={handlePointerLeave}
    >
      <div className="lq-pill-specular" aria-hidden="true" />
      <span className="lq-pill-icon-wrap" aria-hidden="true">
        {icon}
      </span>
      <span className="lq-pill-text">{label}</span>
    </a>
  );
};
