import React, { useCallback, useRef } from "react";

interface SpotlightCardProps extends React.HTMLAttributes<HTMLDivElement> {
  children: React.ReactNode;
  className?: string;
  as?: "div" | "article" | "section" | "aside";
}

export const SpotlightCard: React.FC<SpotlightCardProps> = ({
  children,
  className = "",
  as = "div",
  ...props
}) => {
  const ref = useRef<HTMLDivElement | null>(null);
  const rafId = useRef<number | null>(null);
  const Component = as;

  const handlePointerMove = useCallback((event: React.PointerEvent<HTMLDivElement>) => {
    const element = ref.current;
    if (!element) return;
    if (rafId.current !== null) return;

    const clientX = event.clientX;
    const clientY = event.clientY;

    rafId.current = window.requestAnimationFrame(() => {
      rafId.current = null;
      if (!element) return;
      const rect = element.getBoundingClientRect();
      element.style.setProperty("--spot-x", `${clientX - rect.left}px`);
      element.style.setProperty("--spot-y", `${clientY - rect.top}px`);
    });
  }, []);

  const handlePointerLeave = useCallback(() => {
    if (rafId.current !== null) {
      window.cancelAnimationFrame(rafId.current);
      rafId.current = null;
    }
  }, []);

  return (
    <Component
      ref={ref}
      data-spotlight-card=""
      onPointerMove={handlePointerMove}
      onPointerLeave={handlePointerLeave}
      className={`lq-spotlight-card ${className}`}
      {...props}
    >
      <span className="lq-card-ticks" aria-hidden="true" />
      {children}
    </Component>
  );
};
