/**
 * Motion primitives for Mission Control.
 *
 * Adapted from three open-source kits, trimmed to what the console actually needs:
 *  - Motion Primitives (animated-number, spotlight, border-trail, in-view)
 *  - Bklit UI (gauge sweep + sparkline density)
 *  - anime.js v4 (staggered edge pulse, login orbit)
 *
 * Everything respects `prefers-reduced-motion` and never blocks interaction.
 */

import { useEffect, useId, useRef, type ReactNode } from "react";
import {
  motion,
  useInView,
  useMotionTemplate,
  useMotionValue,
  useReducedMotion,
  useSpring,
  useTransform,
} from "framer-motion";
import { animate, stagger } from "animejs";

const defaultFormat = (value: number) => new Intl.NumberFormat("en-US").format(value);

/* ---------------------------------------------------------------- */
/* Animated number — Motion Primitives                               */
/* ---------------------------------------------------------------- */

export function AnimatedNumber({
  value,
  format = defaultFormat,
  className = "",
}: {
  value: number;
  format?: (value: number) => string;
  className?: string;
}) {
  const ref = useRef<HTMLSpanElement>(null);
  const inView = useInView(ref, { once: true, margin: "0px 0px -8% 0px" });
  const reduce = useReducedMotion();
  const target = useMotionValue(0);
  const spring = useSpring(target, { stiffness: 120, damping: 30, mass: 0.8 });
  const text = useTransform(spring, (latest) => format(Math.round(latest)));

  useEffect(() => {
    if (inView) target.set(value);
  }, [inView, value, target]);

  if (reduce) {
    return (
      <span ref={ref} className={className}>
        {format(value)}
      </span>
    );
  }

  return (
    <span ref={ref} className={className}>
      <motion.span>{text}</motion.span>
    </span>
  );
}

/* ---------------------------------------------------------------- */
/* Spotlight — Motion Primitives                                     */
/* ---------------------------------------------------------------- */

export function SpotlightCard({
  children,
  className = "",
  radius = 260,
  rgb = "139, 124, 255",
}: {
  children: ReactNode;
  className?: string;
  radius?: number;
  rgb?: string;
}) {
  const x = useMotionValue(-999);
  const y = useMotionValue(-999);
  const background = useMotionTemplate`radial-gradient(${radius}px circle at ${x}px ${y}px, rgba(${rgb}, 0.14), transparent 72%)`;

  return (
    <div
      className={`group relative ${className}`}
      onMouseMove={(event) => {
        const rect = event.currentTarget.getBoundingClientRect();
        x.set(event.clientX - rect.left);
        y.set(event.clientY - rect.top);
      }}
      onMouseLeave={() => {
        x.set(-999);
        y.set(-999);
      }}
    >
      <motion.div
        aria-hidden
        className="pointer-events-none absolute inset-0 rounded-[inherit] opacity-0 transition-opacity duration-300 group-hover:opacity-100"
        style={{ background }}
      />
      {children}
    </div>
  );
}

/* ---------------------------------------------------------------- */
/* Border trail — Motion Primitives (conic sweep, mask-punched)      */
/* ---------------------------------------------------------------- */

export function BorderTrail({ duration = 7, className = "" }: { duration?: number; className?: string }) {
  const reduce = useReducedMotion();
  if (reduce) return null;

  return (
    <div aria-hidden className={`trail-ring pointer-events-none absolute inset-0 rounded-[inherit] ${className}`}>
      <div
        className="absolute left-1/2 top-1/2 aspect-square w-[180%] -translate-x-1/2 -translate-y-1/2"
        style={{
          background:
            "conic-gradient(from 0deg, transparent 0deg 288deg, rgba(139,124,255,0.85) 330deg, rgba(56,224,232,0.9) 352deg, transparent 360deg)",
          animation: `mc-spin ${duration}s linear infinite`,
        }}
      />
    </div>
  );
}

/* ---------------------------------------------------------------- */
/* Reveal — in-view stagger                                          */
/* ---------------------------------------------------------------- */

export function Reveal({
  children,
  delay = 0,
  className = "",
}: {
  children: ReactNode;
  delay?: number;
  className?: string;
}) {
  const reduce = useReducedMotion();
  if (reduce) return <div className={className}>{children}</div>;

  return (
    <motion.div
      initial={{ opacity: 0, y: 10 }}
      whileInView={{ opacity: 1, y: 0 }}
      viewport={{ once: true, margin: "-32px" }}
      transition={{ duration: 0.45, delay, ease: [0.22, 1, 0.36, 1] }}
      className={className}
    >
      {children}
    </motion.div>
  );
}

/* ---------------------------------------------------------------- */
/* Text shimmer — Motion Primitives                                  */
/* ---------------------------------------------------------------- */

export function TextShimmer({ children, className = "" }: { children: ReactNode; className?: string }) {
  return <span className={`shimmer-text ${className}`}>{children}</span>;
}

/* ---------------------------------------------------------------- */
/* Sparkline — Bklit UI density idea, hand-rolled SVG                */
/* ---------------------------------------------------------------- */

export function Sparkline({
  data,
  color = "#8b7cff",
  height = 30,
  className = "",
}: {
  data: number[];
  color?: string;
  height?: number;
  className?: string;
}) {
  const gradientId = useId();
  if (data.length < 2) return null;

  const width = 104;
  const max = Math.max(...data, 1);
  const min = Math.min(...data, 0);
  const span = max - min || 1;
  const points = data.map((datum, index) => {
    const x = (index / (data.length - 1)) * width;
    const y = height - ((datum - min) / span) * (height - 6) - 3;
    return [x, y] as const;
  });
  const line = points.map(([x, y], index) => `${index ? "L" : "M"}${x.toFixed(1)},${y.toFixed(1)}`).join(" ");
  const area = `${line} L${width},${height} L0,${height} Z`;
  const last = points[points.length - 1];

  return (
    <svg viewBox={`0 0 ${width} ${height}`} preserveAspectRatio="none" aria-hidden className={className} style={{ height }}>
      <defs>
        <linearGradient id={gradientId} x1="0" y1="0" x2="0" y2="1">
          <stop offset="0%" stopColor={color} stopOpacity="0.32" />
          <stop offset="100%" stopColor={color} stopOpacity="0" />
        </linearGradient>
      </defs>
      <path d={area} fill={`url(#${gradientId})`} />
      <path d={line} fill="none" stroke={color} strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round" />
      <circle cx={last[0]} cy={last[1]} r="2" fill={color} />
    </svg>
  );
}

/* ---------------------------------------------------------------- */
/* Gauge — Bklit UI sweep, 270° arc                                  */
/* ---------------------------------------------------------------- */

export function Gauge({
  value,
  size = 132,
  label,
  color = "#3ddc97",
}: {
  value: number;
  size?: number;
  label?: string;
  color?: string;
}) {
  const reduce = useReducedMotion();
  const clamped = Math.max(0, Math.min(100, Number.isFinite(value) ? value : 0));
  const radius = size / 2 - 10;
  const circumference = 2 * Math.PI * radius;
  const sweep = 0.75;

  return (
    <div className="relative shrink-0" style={{ width: size, height: size }}>
      <svg viewBox={`0 0 ${size} ${size}`} className="-rotate-[225deg]" role="img" aria-label={`${Math.round(clamped)} percent`}>
        <circle
          cx={size / 2}
          cy={size / 2}
          r={radius}
          fill="none"
          stroke="#1e2430"
          strokeWidth="7"
          strokeLinecap="round"
          strokeDasharray={`${circumference * sweep} ${circumference}`}
        />
        <motion.circle
          cx={size / 2}
          cy={size / 2}
          r={radius}
          fill="none"
          stroke={color}
          strokeWidth="7"
          strokeLinecap="round"
          strokeDasharray={`${circumference * sweep} ${circumference}`}
          initial={{ strokeDashoffset: circumference * sweep }}
          animate={{ strokeDashoffset: circumference * sweep * (1 - clamped / 100) }}
          transition={{ duration: reduce ? 0 : 1.15, ease: [0.22, 1, 0.36, 1] }}
          style={{ filter: `drop-shadow(0 0 6px ${color}55)` }}
        />
      </svg>
      <div className="absolute inset-0 grid place-items-center text-center">
        <div>
          <div className="font-mono text-[24px] leading-none font-semibold tabular-nums" style={{ color }}>{Math.round(clamped)}</div>
          {label && <div className="micro-label mt-1.5">{label}</div>}
        </div>
      </div>
    </div>
  );
}

/* ---------------------------------------------------------------- */
/* Edge pulse — anime.js staggered bars                              */
/* ---------------------------------------------------------------- */

export function EdgePulse({ bars = 6, tone = "bg-ok" }: { bars?: number; tone?: string }) {
  const ref = useRef<HTMLDivElement>(null);
  const reduce = useReducedMotion();

  useEffect(() => {
    if (reduce) return;
    const root = ref.current;
    if (!root) return;
    const nodes = Array.from(root.querySelectorAll<HTMLElement>("[data-bar]"));
    if (!nodes.length) return;
    const animation = animate(nodes, {
      scaleY: [0.22, 1],
      opacity: [0.5, 1],
      delay: stagger(90),
      duration: 780,
      loop: true,
      alternate: true,
      ease: "inOutSine",
    });
    return () => {
      animation.pause();
    };
  }, [reduce]);

  return (
    <div ref={ref} aria-hidden className="flex h-4 items-end gap-[2px]">
      {Array.from({ length: bars }).map((_, index) => (
        <i
          key={index}
          data-bar
          className={`block w-[3px] rounded-full ${tone}`}
          style={{ height: `${5 + ((index * 7) % 11)}px`, transformOrigin: "bottom" }}
        />
      ))}
    </div>
  );
}

/* ---------------------------------------------------------------- */
/* Login orbit — anime.js draw + rotate                              */
/* ---------------------------------------------------------------- */

export function OrbitBoot({ size = 56 }: { size?: number }) {
  const ringRef = useRef<SVGCircleElement>(null);
  const orbitRef = useRef<SVGGElement>(null);
  const reduce = useReducedMotion();

  useEffect(() => {
    if (reduce) return;
    const ring = ringRef.current;
    const orbit = orbitRef.current;
    if (!ring || !orbit) return;
    const spin = animate(orbit, { rotate: 360, duration: 9000, loop: true, ease: "linear" });
    const draw = animate(ring, { strokeDashoffset: [0, -72], duration: 2600, loop: true, ease: "linear" });
    return () => {
      spin.pause();
      draw.pause();
    };
  }, [reduce]);

  return (
    <svg width={size} height={size} viewBox="0 0 56 56" aria-hidden className="overflow-visible">
      <circle cx="28" cy="28" r="25" fill="none" stroke="#1e2430" strokeWidth="1" />
      <circle
        ref={ringRef}
        cx="28"
        cy="28"
        r="25"
        fill="none"
        stroke="#6e5bff"
        strokeWidth="1.5"
        strokeLinecap="round"
        strokeDasharray="24 133"
      />
      <g ref={orbitRef} style={{ transformBox: "fill-box", transformOrigin: "center" }}>
        <circle cx="28" cy="3" r="2.2" fill="#38e0e8" />
        <circle cx="28" cy="53" r="1.5" fill="#8b7cff" opacity="0.8" />
      </g>
      <circle cx="28" cy="28" r="9" fill="#0a0c10" stroke="#2a3140" strokeWidth="1" />
      <path d="M24 28.5l3 3 5.5-6" fill="none" stroke="#3ddc97" strokeWidth="1.6" strokeLinecap="round" strokeLinejoin="round" />
    </svg>
  );
}
