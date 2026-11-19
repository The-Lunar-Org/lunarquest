import React, { useEffect, useRef, useState } from "react";
import { Accessibility, RotateCcw } from "lucide-react";

type Override = "auto" | "on" | "off";
type TextSize = "default" | "large" | "xlarge";

interface A11yPreferences {
  motion: Override;
  contrast: Override;
  textSize: TextSize;
}

const STORAGE_KEY = "lunarquest_a11y_prefs_v1";

const DEFAULTS: A11yPreferences = { motion: "auto", contrast: "auto", textSize: "default" };

function readPreferences(): A11yPreferences {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (!raw) return DEFAULTS;
    const parsed = JSON.parse(raw) as Partial<A11yPreferences>;
    const oneOf = <T extends string>(value: unknown, values: readonly T[], fallback: T): T =>
      typeof value === "string" && values.includes(value as T) ? (value as T) : fallback;
    return {
      motion: oneOf(parsed.motion, ["auto", "on", "off"], "auto"),
      contrast: oneOf(parsed.contrast, ["auto", "on", "off"], "auto"),
      textSize: oneOf(parsed.textSize, ["default", "large", "xlarge"], "default"),
    };
  } catch {
    return DEFAULTS;
  }
}

function resolve(override: Override, query: string): boolean {
  if (override === "on") return true;
  if (override === "off") return false;
  return typeof window !== "undefined" && window.matchMedia(query).matches;
}

function apply(preferences: A11yPreferences): void {
  const root = document.documentElement;
  root.dataset.lqMotion = resolve(preferences.motion, "(prefers-reduced-motion: reduce)")
    ? "reduce"
    : "no-preference";
  root.dataset.lqContrast = resolve(preferences.contrast, "(prefers-contrast: more)")
    ? "more"
    : "normal";
  root.dataset.lqTextScale = preferences.textSize;
}

const OVERRIDE_OPTIONS: Array<{ value: Override; label: string }> = [
  { value: "auto", label: "Auto (OS)" },
  { value: "on", label: "On" },
  { value: "off", label: "Off" },
];

const TEXT_OPTIONS: Array<{ value: TextSize; label: string }> = [
  { value: "default", label: "100%" },
  { value: "large", label: "115%" },
  { value: "xlarge", label: "130%" },
];

export const AccessibilityMenu: React.FC = () => {
  const [open, setOpen] = useState(false);
  const [preferences, setPreferences] = useState<A11yPreferences>(readPreferences);
  const triggerRef = useRef<HTMLButtonElement | null>(null);
  const panelRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    apply(preferences);
    try {
      localStorage.setItem(STORAGE_KEY, JSON.stringify(preferences));
    } catch {
      // Storage can be blocked; the preference still applies for this page view.
    }
  }, [preferences]);

  useEffect(() => {
    const media = window.matchMedia("(prefers-reduced-motion: reduce)");
    const mediaContrast = window.matchMedia("(prefers-contrast: more)");
    const onChange = () => apply(preferences);
    media.addEventListener("change", onChange);
    mediaContrast.addEventListener("change", onChange);
    return () => {
      media.removeEventListener("change", onChange);
      mediaContrast.removeEventListener("change", onChange);
    };
  }, [preferences]);

  useEffect(() => {
    if (!open) return;
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === "Escape") {
        event.preventDefault();
        setOpen(false);
        triggerRef.current?.focus();
      }
    };
    const onPointerDown = (event: PointerEvent) => {
      if (!(event.target instanceof Node)) return;
      if (panelRef.current?.contains(event.target)) return;
      if (triggerRef.current?.contains(event.target)) return;
      setOpen(false);
    };
    document.addEventListener("keydown", onKeyDown);
    document.addEventListener("pointerdown", onPointerDown);
    return () => {
      document.removeEventListener("keydown", onKeyDown);
      document.removeEventListener("pointerdown", onPointerDown);
    };
  }, [open]);

  const update = (patch: Partial<A11yPreferences>) =>
    setPreferences((current) => ({ ...current, ...patch }));

  return (
    <div className="lq-a11y">
      <button
        ref={triggerRef}
        type="button"
        className="lq-footer-action"
        aria-expanded={open}
        aria-controls="lq-a11y-panel"
        onClick={() => setOpen((value) => !value)}
      >
        <Accessibility className="h-3 w-3" aria-hidden="true" />
        Accessibility preferences
      </button>

      {open ? (
        <div
          ref={panelRef}
          id="lq-a11y-panel"
          className="lq-a11y-panel"
          role="group"
          aria-label="Accessibility preferences"
        >
          <p className="lq-a11y-note">
            Applies to this browser only and is saved locally. It overrides the operating-system flags.
          </p>

          <fieldset className="lq-a11y-group">
            <legend>Reduced motion</legend>
            {OVERRIDE_OPTIONS.map((option) => (
              <label key={option.value} className="lq-a11y-option">
                <input
                  type="radio"
                  name="lq-motion"
                  value={option.value}
                  checked={preferences.motion === option.value}
                  onChange={() => update({ motion: option.value })}
                />
                <span>{option.label}</span>
              </label>
            ))}
          </fieldset>

          <fieldset className="lq-a11y-group">
            <legend>High contrast</legend>
            {OVERRIDE_OPTIONS.map((option) => (
              <label key={option.value} className="lq-a11y-option">
                <input
                  type="radio"
                  name="lq-contrast"
                  value={option.value}
                  checked={preferences.contrast === option.value}
                  onChange={() => update({ contrast: option.value })}
                />
                <span>{option.label}</span>
              </label>
            ))}
          </fieldset>

          <fieldset className="lq-a11y-group">
            <legend>Text size</legend>
            {TEXT_OPTIONS.map((option) => (
              <label key={option.value} className="lq-a11y-option">
                <input
                  type="radio"
                  name="lq-text-size"
                  value={option.value}
                  checked={preferences.textSize === option.value}
                  onChange={() => update({ textSize: option.value })}
                />
                <span>{option.label}</span>
              </label>
            ))}
          </fieldset>

          <button
            type="button"
            className="lq-a11y-reset"
            onClick={() => setPreferences(DEFAULTS)}
          >
            <RotateCcw className="h-3 w-3" aria-hidden="true" />
            Reset to system defaults
          </button>
        </div>
      ) : null}
    </div>
  );
};
