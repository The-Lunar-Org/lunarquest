import React, { useEffect, useRef, useState } from "react";
import { Accessibility, RotateCcw } from "lucide-react";

type TextScale = "default" | "large" | "xlarge";
interface Preferences { textScale: TextScale; contrast: boolean; motion: boolean; }
const STORAGE_KEY = "lunarquest_site_preferences_v2";
const DEFAULTS: Preferences = { textScale: "default", contrast: false, motion: false };

function readPreferences(): Preferences {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (!raw) return DEFAULTS;
    const parsed = JSON.parse(raw) as Partial<Preferences>;
    return { textScale: parsed.textScale === "large" || parsed.textScale === "xlarge" ? parsed.textScale : "default", contrast: Boolean(parsed.contrast), motion: Boolean(parsed.motion) };
  } catch {
    return DEFAULTS;
  }
}
function apply(preferences: Preferences) {
  const root = document.documentElement;
  root.dataset.lqTextScale = preferences.textScale;
  root.dataset.lqContrast = preferences.contrast ? "more" : "normal";
  root.dataset.lqMotion = preferences.motion ? "reduce" : "no-preference";
}
const SCALE_OPTIONS: Array<{ id: TextScale; label: string }> = [
  { id: "default", label: "100%" }, { id: "large", label: "115%" }, { id: "xlarge", label: "130%" },
];

export const AccessibilityPanel: React.FC = () => {
  const [open, setOpen] = useState(false);
  const [preferences, setPreferences] = useState<Preferences>(readPreferences);
  const triggerRef = useRef<HTMLButtonElement>(null);
  const panelRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    apply(preferences);
    try { localStorage.setItem(STORAGE_KEY, JSON.stringify(preferences)); } catch { /* session-only */ }
  }, [preferences]);

  useEffect(() => {
    if (!open) return;
    const onKeyDown = (event: KeyboardEvent) => { if (event.key === "Escape") { event.preventDefault(); setOpen(false); triggerRef.current?.focus(); } };
    const onPointerDown = (event: PointerEvent) => { if (!(event.target instanceof Node)) return; if (panelRef.current?.contains(event.target) || triggerRef.current?.contains(event.target)) return; setOpen(false); };
    document.addEventListener("keydown", onKeyDown);
    document.addEventListener("pointerdown", onPointerDown);
    return () => { document.removeEventListener("keydown", onKeyDown); document.removeEventListener("pointerdown", onPointerDown); };
  }, [open]);

  return (
    <div className="lq-a11y-wrap">
      <button ref={triggerRef} type="button" className="lq-footer-link lq-a11y-trigger" aria-expanded={open} aria-controls={open ? "lq-a11y-panel" : undefined} aria-haspopup="dialog" onClick={() => setOpen((value) => !value)}><Accessibility size={14} strokeWidth={1.5} aria-hidden="true" />Accessibility</button>
      <div ref={panelRef} id="lq-a11y-panel" className="lq-a11y-panel" role="dialog" aria-label="Accessibility preferences" hidden={!open}>
        <div className="lq-a11y-head"><span>ACCESSIBILITY PREFERENCES</span><span>LOCAL</span></div>
        <p className="lq-a11y-copy">Applies to this browser and is stored locally. It overrides the operating-system flags for this page.</p>
        <fieldset className="lq-a11y-group"><legend>Text scale</legend><div className="lq-a11y-scale">{SCALE_OPTIONS.map((option) => <button key={option.id} type="button" aria-pressed={preferences.textScale === option.id} data-active={preferences.textScale === option.id} onClick={() => setPreferences((current) => ({ ...current, textScale: option.id }))}>{option.label}</button>)}</div></fieldset>
        <label className="lq-a11y-toggle"><span><strong>High contrast</strong><small>Raise hairlines and text contrast.</small></span><input type="checkbox" checked={preferences.contrast} onChange={(event) => setPreferences((current) => ({ ...current, contrast: event.target.checked }))} /></label>
        <label className="lq-a11y-toggle"><span><strong>Reduced motion</strong><small>Stop scroll choreography and signal pulses.</small></span><input type="checkbox" checked={preferences.motion} onChange={(event) => setPreferences((current) => ({ ...current, motion: event.target.checked }))} /></label>
        <button type="button" className="lq-a11y-reset" onClick={() => setPreferences(DEFAULTS)}><RotateCcw size={13} strokeWidth={1.5} aria-hidden="true" />Reset to system defaults</button>
      </div>
    </div>
  );
};
