import React, { useEffect, useState } from "react";
import { Pause, Play, ShieldCheck, VolumeX } from "lucide-react";

const DURATION = 135;

function formatTime(seconds: number): string {
  const minutes = Math.floor(seconds / 60).toString().padStart(2, "0");
  const rest = Math.max(0, seconds % 60).toString().padStart(2, "0");
  return `${minutes}:${rest}`;
}

export const VideoShieldView: React.FC = () => {
  const [shield, setShield] = useState(true);
  const [blurred, setBlurred] = useState(false);
  const [playing, setPlaying] = useState(true);
  const [elapsed, setElapsed] = useState(108);
  const advancing = playing && (!blurred || shield);
  const progress = Math.min(100, (elapsed / DURATION) * 100);

  useEffect(() => {
    if (!advancing) return;
    const timer = window.setInterval(() => {
      setElapsed((value) => Math.min(DURATION, value + 1));
    }, 1000);
    return () => window.clearInterval(timer);
  }, [advancing]);

  return (
    <div className="lq-feature-view lq-video-view">
      <header className="lq-feature-head">
        <div>
          <div className="lq-feature-kicker">
            <ShieldCheck className="h-3.5 w-3.5" aria-hidden="true" />
            Background video shield
          </div>
          <h3>Keep the tab awake. Keep it honest.</h3>
          <p>Visibility events are intercepted, audio stays muted, and playback remains at an authentic 1.0× while you use another window.</p>
        </div>
        <div className="lq-live-pill">
          <span className="lq-status-dot" aria-hidden="true" />
          1.0× locked
        </div>
      </header>

      <div className="lq-video-layout">
        <div className="lq-video-preview-wrap">
          <div className="lq-video-preview" data-blurred={blurred} data-shield={shield}>
            <div className="lq-video-grid" aria-hidden="true" />
            <div className="lq-video-glow" aria-hidden="true" />
            <div className="lq-video-caption">
              <span>Quest film / 01</span>
              <strong>Mission briefing</strong>
            </div>
            <svg viewBox="0 0 520 300" className="lq-video-art" fill="none" aria-hidden="true">
              <circle cx="260" cy="150" r="98" stroke="rgba(255,255,255,.12)" strokeWidth="1" />
              <circle cx="260" cy="150" r="70" stroke="rgba(255,255,255,.18)" strokeWidth="1" />
              <circle cx="260" cy="150" r="42" stroke="rgba(255,255,255,.28)" strokeWidth="1" />
              <path d="M22 150h142M356 150h142M260 22v82M260 196v82" stroke="rgba(255,255,255,.16)" strokeWidth="1" />
              <path d="M296 128 226 158l70 30v-60Z" fill="rgba(255,255,255,.92)" />
            </svg>
            {blurred ? (
              <div className="lq-video-shield-state">
                <ShieldCheck className="h-4 w-4" aria-hidden="true" />
                {shield ? "Away-pause blocked" : "Playback paused"}
              </div>
            ) : null}
            <button
              type="button"
              className="lq-video-play"
              aria-label={playing ? "Pause preview" : "Play preview"}
              onClick={() => setPlaying((value) => !value)}
            >
              {playing ? <Pause className="h-4 w-4" /> : <Play className="ml-0.5 h-4 w-4 fill-current" />}
            </button>
            <div className="lq-video-controls">
              <div className="lq-video-times">
                <span>{formatTime(elapsed)} / {formatTime(DURATION)}</span>
                <span><VolumeX className="h-3 w-3" aria-hidden="true" /> Muted</span>
              </div>
              <div className="lq-video-progress" aria-hidden="true"><span style={{ width: `${progress}%` }} /></div>
            </div>
          </div>

          <div className="lq-video-toolbar">
            <button type="button" className="lq-secondary-btn" onClick={() => setBlurred((value) => !value)}>
              {blurred ? "Return focus" : "Simulate blur"}
            </button>
            <button type="button" className="lq-secondary-btn" onClick={() => setShield((value) => !value)}>
              {shield ? "Disable shield" : "Enable shield"}
            </button>
            <span className="lq-video-status" aria-live="polite">
              {blurred ? "Window unfocused" : "Window focused"} · {shield ? "shield intercepting" : "shield disabled"}
            </span>
          </div>
        </div>

        <div className="lq-video-side">
          <div className="lq-radar-card">
            <div className="lq-summary-label">Focus stability monitor</div>
            <div className="lq-radar-wrap">
              <svg
                viewBox="0 0 240 240"
                className="lq-radar"
                role="img"
                aria-label="Focus stability monitor: visibility, document focus, and media session all pinned to a stable 1.0× playback state."
              >
                <title>Focus stability monitor — visibility, focus and media state held stable</title>
                <circle cx="120" cy="120" r="102" />
                <circle cx="120" cy="120" r="76" />
                <circle cx="120" cy="120" r="50" />
                <circle cx="120" cy="120" r="24" />
                <path d="M120 18v34M120 188v34M18 120h34M188 120h34" />
                <g className="lq-radar-sweep">
                  <path d="M120 120 120 22" />
                  <path d="M120 120 190 58" />
                </g>
                <circle cx="158" cy="70" r="2.5" className="lq-radar-pip" />
                <circle cx="72" cy="150" r="2" className="lq-radar-pip" />
              </svg>
              <span className="lq-radar-center">1.0×</span>
            </div>
            <div className="lq-radar-labels">
              <span>focus</span>
              <span>visibility</span>
              <span>media</span>
            </div>
          </div>

          <div className="lq-signal-list">
            {[
              ["visibilitychange", shield ? "intercepted" : "native"],
              ["document.hidden", "false"],
              ["visibilityState", "visible"],
              ["playbackRate", "1.0×"],
              ["audio", "muted"],
            ].map(([label, value]) => (
              <div key={label} className="lq-signal-row">
                <span>{label}</span>
                <span>{value}</span>
                <span className="lq-status-dot" aria-hidden="true" />
              </div>
            ))}
          </div>
        </div>
      </div>
    </div>
  );
};
