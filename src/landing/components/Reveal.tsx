import React from "react";
import { motion, useReducedMotion } from "framer-motion";

export const EASE: [number, number, number, number] = [0.16, 1, 0.3, 1];

interface RevealProps {
  children: React.ReactNode;
  className?: string;
  delay?: number;
  y?: number;
}

export const Reveal: React.FC<RevealProps> = ({
  children,
  className = "",
  delay = 0,
  y = 16,
}) => {
  const reduceMotion = useReducedMotion();

  return (
    <motion.div
      className={className}
      initial={reduceMotion ? { opacity: 1, y: 0 } : { opacity: 0, y }}
      whileInView={{ opacity: 1, y: 0 }}
      viewport={{ once: true, margin: "-20px", amount: 0.05 }}
      transition={{
        duration: reduceMotion ? 0.01 : 0.42,
        delay: reduceMotion ? 0 : Math.min(delay, 0.15),
        ease: EASE,
      }}
    >
      {children}
    </motion.div>
  );
};
