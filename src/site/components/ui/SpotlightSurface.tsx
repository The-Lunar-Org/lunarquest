import React, { useRef } from "react";
export const SpotlightSurface: React.FC<React.HTMLAttributes<HTMLDivElement> & { children: React.ReactNode }> = ({ className = "", children, onPointerMove, onPointerLeave, ...props }) => {
  const ref = useRef<HTMLDivElement>(null);
  return <div {...props} ref={ref} data-spotlight className={`lq-spotlight ${className}`} onPointerMove={(event) => { const rect = ref.current?.getBoundingClientRect(); if (rect && ref.current) { ref.current.style.setProperty("--mouse-x", `${event.clientX - rect.left}px`); ref.current.style.setProperty("--mouse-y", `${event.clientY - rect.top}px`); ref.current.classList.add("is-hot"); } onPointerMove?.(event); }} onPointerLeave={(event) => { ref.current?.classList.remove("is-hot"); onPointerLeave?.(event); }}>{children}</div>;
};
