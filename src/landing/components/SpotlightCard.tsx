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
  const Component = as;

  const handlePointerMove = useCallback((event: React.PointerEvent<HTMLDivElement>) => {
    const element = ref.current;
    if (!element) return;
    const rect = element.getBoundingClientRect();
    element.style.setProperty("--spot-x", `${event.clientX - rect.left}px`);
    element.style.setProperty("--spot-y", `${event.clientY - rect.top}px`);
  }, []);

  return (
    <Component
      ref={ref}
      data-spotlight-card=""
      onPointerMove={handlePointerMove}
      className={`lq-spotlight-card ${className}`}
      {...props}
    >
      {children}
    </Component>
  );
};
