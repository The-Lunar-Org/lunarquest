import React, { useRef } from "react";
import { motion, useMotionValue, useReducedMotion, useSpring } from "framer-motion";

interface MagneticLinkProps {
  href: string;
  children: React.ReactNode;
  variant?: "primary" | "secondary";
  className?: string;
  external?: boolean;
  ariaLabel?: string;
  onClick?: (event: React.MouseEvent<HTMLAnchorElement>) => void;
}

export const MagneticLink: React.FC<MagneticLinkProps> = ({
  href,
  children,
  variant = "primary",
  className = "",
  external = false,
  ariaLabel,
  onClick,
}) => {
  const reduceMotion = useReducedMotion();
  const elementRef = useRef<HTMLAnchorElement>(null);
  const rawX = useMotionValue(0);
  const rawY = useMotionValue(0);
  const x = useSpring(rawX, { stiffness: 260, damping: 24, mass: 0.25 });
  const y = useSpring(rawY, { stiffness: 260, damping: 24, mass: 0.25 });

  const handlePointerMove = (event: React.PointerEvent<HTMLAnchorElement>) => {
    if (reduceMotion || event.pointerType !== "mouse" || !elementRef.current) return;
    const bounds = elementRef.current.getBoundingClientRect();
    rawX.set(((event.clientX - bounds.left) / bounds.width - 0.5) * 8);
    rawY.set(((event.clientY - bounds.top) / bounds.height - 0.5) * 6);
  };

  const resetPosition = () => {
    rawX.set(0);
    rawY.set(0);
  };

  const isPrimary = variant === "primary";

  return (
    <motion.a
      ref={elementRef}
      href={href}
      aria-label={ariaLabel}
      onClick={onClick}
      onPointerMove={handlePointerMove}
      onPointerLeave={resetPosition}
      onBlur={resetPosition}
      target={external ? "_blank" : undefined}
      rel={external ? "noreferrer" : undefined}
      style={{ x, y }}
      className={`group relative inline-flex min-h-11 items-center justify-center overflow-hidden border text-[12px] font-medium tracking-[-0.01em] transition-colors duration-300 ${
        isPrimary
          ? "border-white bg-white px-5 text-black hover:text-white"
          : "border-white/15 bg-transparent px-5 text-white hover:border-white/40 hover:bg-white/[0.04]"
      } ${className}`}
    >
      {isPrimary && (
        <span
          aria-hidden="true"
          className="absolute inset-0 -translate-y-full bg-black transition-transform duration-500 ease-[cubic-bezier(0.16,1,0.3,1)] group-hover:translate-y-0"
        />
      )}
      <span className="relative z-10 inline-flex items-center gap-2.5 whitespace-nowrap">{children}</span>
    </motion.a>
  );
};
