/**
 * Accent engine — turns any accent colour + finish into the full set of CSS
 * custom properties the interface consumes (accents, gradients, glows).
 *
 * The palette is derived, never stored: the only persisted values are the hex
 * colour and the finish. Everything downstream stays in sync automatically.
 */

export type AccentFinish = "solid" | "haze" | "aurora" | "bloom" | "ember" | "mono";

export interface AccentPreset {
  id: string;
  label: string;
  hex: string;
}

export const ACCENT_FINISHES: Array<{
  id: AccentFinish;
  label: string;
  description: string;
}> = [
  { id: "solid", label: "Solid", description: "One colour. Maximum calm." },
  { id: "haze", label: "Haze", description: "A soft tonal wash." },
  { id: "aurora", label: "Aurora", description: "A cool duotone drift." },
  { id: "bloom", label: "Bloom", description: "A pink-shifted duotone." },
  { id: "ember", label: "Ember", description: "A warm duotone." },
  { id: "mono", label: "Mono", description: "Soft silver melt." },
];

export const ACCENT_PRESETS: AccentPreset[] = [
  { id: "lavender", label: "Moonlit Lavender", hex: "#A99BFF" },
  { id: "champagne", label: "Champagne", hex: "#DCC39A" },
  { id: "seafoam", label: "Seafoam", hex: "#7FDCCD" },
  { id: "rose", label: "Dusty Rose", hex: "#E2A9C6" },
  { id: "sky", label: "Sky", hex: "#7CB8FF" },
  { id: "mint", label: "Mint", hex: "#86E3A8" },
  { id: "amber", label: "Amber", hex: "#F0C46B" },
  { id: "coral", label: "Coral", hex: "#FF9B8A" },
];

export const DEFAULT_ACCENT = "#A99BFF";
export const DEFAULT_ACCENT_FINISH: AccentFinish = "aurora";

export const ACCENT_FINISH_IDS = ACCENT_FINISHES.map((finish) => finish.id);

export function isAccentFinish(value: unknown): value is AccentFinish {
  return typeof value === "string" && ACCENT_FINISH_IDS.includes(value as AccentFinish);
}

const HEX_PATTERN = /^#[0-9a-f]{6}$/i;

export function isHexColor(value: unknown): value is string {
  return typeof value === "string" && HEX_PATTERN.test(value);
}

const clamp = (value: number, min: number, max: number) => Math.min(max, Math.max(min, value));

interface Rgb {
  r: number;
  g: number;
  b: number;
}

/** Accepts `#rgb`, `#rrggbb`, `rgb(...)` and `rgba(...)`; returns `#rrggbb` or null. */
export function normalizeAccentHex(value: string | null | undefined): string | null {
  if (!value) return null;
  const trimmed = value.trim();
  if (HEX_PATTERN.test(trimmed)) return trimmed.toUpperCase();
  if (/^#[0-9a-f]{3}$/i.test(trimmed)) {
    return (
      "#" +
      trimmed
        .slice(1)
        .split("")
        .map((char) => char + char)
        .join("")
        .toUpperCase()
    );
  }
  const match = trimmed.match(/rgba?\(\s*(\d+)[,\s]+(\d+)[,\s]+(\d+)/i);
  if (!match) return null;
  return rgbToHex(Number(match[1]), Number(match[2]), Number(match[3]));
}

function hexToRgb(hex: string): Rgb {
  const normalized = normalizeAccentHex(hex) ?? DEFAULT_ACCENT;
  const value = parseInt(normalized.slice(1), 16);
  return { r: (value >> 16) & 255, g: (value >> 8) & 255, b: value & 255 };
}

function rgbToHex(r: number, g: number, b: number): string {
  return (
    "#" +
    [r, g, b]
      .map((channel) => clamp(Math.round(channel), 0, 255).toString(16).padStart(2, "0"))
      .join("")
      .toUpperCase()
  );
}

function rgbToHsl({ r, g, b }: Rgb): { h: number; s: number; l: number } {
  const red = r / 255;
  const green = g / 255;
  const blue = b / 255;
  const max = Math.max(red, green, blue);
  const min = Math.min(red, green, blue);
  const l = (max + min) / 2;
  let h = 0;
  let s = 0;
  if (max !== min) {
    const delta = max - min;
    s = l > 0.5 ? delta / (2 - max - min) : delta / (max + min);
    if (max === red) h = (green - blue) / delta + (green < blue ? 6 : 0);
    else if (max === green) h = (blue - red) / delta + 2;
    else h = (red - green) / delta + 4;
    h *= 60;
  }
  return { h, s, l };
}

function hslToHex(h: number, s: number, l: number): string {
  const hue = ((h % 360) + 360) % 360;
  const saturation = clamp(s, 0, 1);
  const lightness = clamp(l, 0, 1);
  const c = (1 - Math.abs(2 * lightness - 1)) * saturation;
  const x = c * (1 - Math.abs(((hue / 60) % 2) - 1));
  const m = lightness - c / 2;
  let r = 0;
  let g = 0;
  let b = 0;
  if (hue < 60) [r, g, b] = [c, x, 0];
  else if (hue < 120) [r, g, b] = [x, c, 0];
  else if (hue < 180) [r, g, b] = [0, c, x];
  else if (hue < 240) [r, g, b] = [0, x, c];
  else if (hue < 300) [r, g, b] = [x, 0, c];
  else [r, g, b] = [c, 0, x];
  return rgbToHex((r + m) * 255, (g + m) * 255, (b + m) * 255);
}

/** Lighten/darken in HSL, optionally shifting saturation. */
export function adjustAccent(hex: string, lightnessDelta: number, saturationDelta = 0): string {
  const { h, s, l } = rgbToHsl(hexToRgb(hex));
  return hslToHex(h, clamp(s + saturationDelta, 0, 1), clamp(l + lightnessDelta, 0, 1));
}

/** Rotate the hue while keeping saturation and lightness. */
export function rotateAccent(hex: string, degrees: number): string {
  const { h, s, l } = rgbToHsl(hexToRgb(hex));
  return hslToHex(h + degrees, s, l);
}

/** Mix two hex colours; `weight` is how much of `b` to blend in (0–1). */
export function mixAccent(a: string, b: string, weight: number): string {
  const from = hexToRgb(a);
  const to = hexToRgb(b);
  return rgbToHex(
    from.r + (to.r - from.r) * weight,
    from.g + (to.g - from.g) * weight,
    from.b + (to.b - from.b) * weight
  );
}

function accentLuminance(hex: string): number {
  const { r, g, b } = hexToRgb(hex);
  const channel = (value: number) => {
    const v = value / 255;
    return v <= 0.03928 ? v / 12.92 : Math.pow((v + 0.055) / 1.055, 2.4);
  };
  return 0.2126 * channel(r) + 0.7152 * channel(g) + 0.0722 * channel(b);
}

function rgba(hex: string, alpha: number): string {
  const { r, g, b } = hexToRgb(hex);
  return `rgba(${r}, ${g}, ${b}, ${alpha})`;
}

/** Ink that stays readable on top of the accent fill. */
export function accentInk(hex: string): string {
  return accentLuminance(hex) > 0.34 ? "#14131C" : "#FFFFFF";
}

/** The tinted companion hue used for card art, glows and duotones. */
export function accentCompanion(hex: string): string {
  return rotateAccent(hex, -38);
}

export function accentGradient(finish: AccentFinish, accent: string): string {
  switch (finish) {
    case "haze":
      return `linear-gradient(180deg, ${adjustAccent(accent, 0.1)}, ${accent})`;
    case "aurora":
      return `linear-gradient(135deg, ${accent}, ${mixAccent(accent, "#6E9DFF", 0.5)})`;
    case "bloom":
      return `linear-gradient(135deg, ${mixAccent(accent, "#EF7CC2", 0.5)}, ${accent})`;
    case "ember":
      return `linear-gradient(135deg, ${accent}, ${mixAccent(accent, "#FF9A5F", 0.5)})`;
    case "mono":
      return `linear-gradient(180deg, ${adjustAccent(accent, 0.2, -0.2)}, ${accent})`;
    case "solid":
    default:
      return `linear-gradient(180deg, ${accent}, ${adjustAccent(accent, -0.09)})`;
  }
}

export interface AccentPalette {
  accent: string;
  strong: string;
  text: string;
  soft: string;
  line: string;
  companion: string;
  gradient: string;
  glow: string;
  glowSoft: string;
  ambient: string;
  spotlight: string;
}

export function resolveAccentPalette(accent: string, finish: AccentFinish): AccentPalette {
  const normalized = normalizeAccentHex(accent) ?? DEFAULT_ACCENT;
  const companion = accentCompanion(normalized);
  return {
    accent: normalized,
    strong: adjustAccent(normalized, -0.09),
    text: accentInk(normalized),
    soft: rgba(normalized, 0.12),
    line: rgba(normalized, 0.3),
    companion,
    gradient: accentGradient(finish, normalized),
    glow: rgba(normalized, 0.16),
    glowSoft: rgba(companion, 0.11),
    ambient: rgba(normalized, 0.05),
    spotlight: rgba(normalized, 0.06),
  };
}

export function accentPresetName(hex: string | null | undefined): string | null {
  const normalized = normalizeAccentHex(hex);
  if (!normalized) return null;
  return (
    ACCENT_PRESETS.find((preset) => preset.hex.toUpperCase() === normalized)?.label ?? null
  );
}
