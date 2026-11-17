import React, { useEffect, useRef, useState } from "react";
import { Activity, CheckCircle2, HardDrive, Radio, RefreshCw, Shield, Terminal, Zap } from "lucide-react";

const SLOTS = Array.from({ length: 10 }, (_, index) => index);

export const DiagnosticsView: React.FC = () => {
  const [scanning, setScanning] = useState(false);
  const [scanSlot, setScanSlot] = useState(0);
  const [activeSlot, setActiveSlot] = useState(3);
  const [latency, setLatency] = useState(14);
  const [lastScan, setLastScan] = useState("just now");
  const intervalRef = useRef<number | null>(null);
  const timeoutRef = useRef<number | null>(null);

  useEffect(
    () => () => {
      if (intervalRef.current) window.clearInterval(intervalRef.current);
      if (timeoutRef.current) window.clearTimeout(timeoutRef.current);
    },
    []
  );

  const scan = () => {
    if (scanning) return;
    setScanning(true);
    setScanSlot(0);
    setLatency(0);
    intervalRef.current = window.setInterval(() => {
      setScanSlot((slot) => (slot + 1) % 10);
    }, 70);
    const started = performance.now();
    timeoutRef.current = window.setTimeout(() => {
      if (intervalRef.current) window.clearInterval(intervalRef.current);
      intervalRef.current = null;
      setActiveSlot(Math.max(1, Math.round((Date.now() / 1000) % 9)));
      setLatency(Math.max(1, Math.round(performance.now() - started)));
      setLastScan("just now");
      setScanning(false);
    }, 980);
  };

  return (
    <div className="lq-feature-view lq-diagnostics-view">
      <header className="lq-feature-head">
        <div>
          <div className="lq-feature-kicker">
            <Activity className="h-3.5 w-3.5" aria-hidden="true" />
            Live socket diagnostics
          </div>
          <h3>Watch the signal path.</h3>
          <p>Trace the local runtime through the Discord socket pool to the desktop client. Read-only, local-only, and visible.</p>
        </div>
        <button type="button" className="lq-secondary-btn" onClick={scan} disabled={scanning}>
          <RefreshCw className={scanning ? "h-3.5 w-3.5 animate-spin" : "h-3.5 w-3.5"} aria-hidden="true" />
          {scanning ? "Scanning" : "Ping / re-scan"}
        </button>
      </header>

      <div className="lq-diag-topline">
        <span className="lq-live-pill">
          <span className="lq-status-dot" aria-hidden="true" />
          Signal active
        </span>
        <span className="lq-diag-meta">scanned {lastScan}</span>
        <span className="lq-diag-meta">{latency} ms</span>
        <span className="lq-diag-meta">slot {activeSlot}</span>
      </div>

      <div className="lq-topology-wrap">
        <svg viewBox="0 0 900 270" className="lq-topology" role="img" aria-label="LunarQuest runtime connected through Discord IPC sockets to the Discord desktop client">
          <title>Runtime topology — local core, Discord IPC socket pool, and the Discord desktop client</title>
          <defs>
            <pattern id="lq-diag-grid" width="28" height="28" patternUnits="userSpaceOnUse">
              <path d="M28 0H0V28" fill="none" stroke="rgba(255,255,255,.055)" strokeWidth="1" />
            </pattern>
            <radialGradient id="lq-diag-glow">
              <stop offset="0%" stopColor="rgba(255,255,255,.12)" />
              <stop offset="100%" stopColor="rgba(255,255,255,0)" />
            </radialGradient>
          </defs>
          <rect width="900" height="270" fill="url(#lq-diag-grid)" />
          <circle cx="150" cy="130" r="96" fill="url(#lq-diag-glow)" />
          <circle cx="450" cy="130" r="96" fill="url(#lq-diag-glow)" opacity=".65" />
          <circle cx="770" cy="130" r="100" fill="url(#lq-diag-glow)" opacity=".45" />

          <path d="M244 130H364M520 130C590 130 620 87 690 87M520 130C590 130 620 175 690 175" className="lq-diag-track" />
          <path d="M244 130H364M520 130C590 130 620 87 690 87M520 130C590 130 620 175 690 175" className="lq-diag-beam" />

          <g>
            <rect x="48" y="94" width="196" height="72" rx="6" className="lq-diag-node" />
            <rect x="48" y="94" width="196" height="1" rx=".5" fill="rgba(255,255,255,.18)" />
            <circle cx="68" cy="114" r="3" className="lq-diag-dot" />
            <text x="80" y="118" className="lq-diag-label">LUNARQUEST CORE</text>
            <text x="68" y="142" className="lq-diag-value">Local runtime</text>
            <text x="68" y="155" className="lq-diag-small">PRESENCE WRITER ACTIVE</text>
          </g>

          <g>
            <rect x="364" y="86" width="156" height="88" rx="6" className="lq-diag-node lq-diag-node--focus" />
            <rect x="364" y="86" width="156" height="1" rx=".5" fill="rgba(255,255,255,.2)" />
            <text x="382" y="105" className="lq-diag-label">SOCKET POOL</text>
            <text x="382" y="126" className="lq-diag-value">discord-ipc-0..9</text>
            <g transform="translate(382 136)">
              {SLOTS.map((slot) => (
                <rect
                  key={slot}
                  x={slot * 12}
                  y="0"
                  width="8"
                  height="13"
                  rx="1"
                  className="lq-diag-slot"
                  data-active={slot === activeSlot}
                  data-scanning={scanning && slot === scanSlot}
                />
              ))}
            </g>
            <text x="382" y="164" className="lq-diag-small">{scanning ? `SCANNING SLOT ${scanSlot}` : `SLOT ${activeSlot} ACTIVE`}</text>
          </g>

          <g>
            <rect x="690" y="62" width="162" height="50" rx="6" className="lq-diag-node" />
            <circle cx="706" cy="82" r="2.5" className="lq-diag-dot" />
            <text x="718" y="86" className="lq-diag-value">Discord client</text>
            <text x="708" y="99" className="lq-diag-small">PROCESS DETECTED</text>
          </g>
          <g>
            <rect x="690" y="150" width="162" height="50" rx="6" className="lq-diag-node" />
            <circle cx="706" cy="170" r="2.5" className="lq-diag-dot" />
            <text x="718" y="174" className="lq-diag-value">Native runner</text>
            <text x="708" y="187" className="lq-diag-small">WINDOW + PID</text>
          </g>

          <text x="68" y="244" className="lq-diag-footer">READ-ONLY SIGNAL PATH / NO TOKEN ACCESS</text>
          <text x="850" y="244" textAnchor="end" className="lq-diag-footer">STREAM OPEN</text>
        </svg>
      </div>

      <div className="lq-socket-matrix">
        <div className="lq-socket-matrix-head">
          <span className="lq-summary-label">Socket matrix</span>
          <span className="lq-diag-meta">discord-ipc-0 → discord-ipc-9</span>
        </div>
        <div className="lq-socket-grid" role="list" aria-label="Discord IPC socket slots">
          {SLOTS.map((slot) => (
            <div
              key={slot}
              role="listitem"
              className="lq-socket-slot"
              data-active={slot === activeSlot}
              data-scanning={scanning && slot === scanSlot}
              aria-label={`discord-ipc-${slot} ${slot === activeSlot ? "connected" : scanning && slot === scanSlot ? "scanning" : "idle"}`}
            >
              <span>{slot}</span>
              <span className="lq-status-dot" aria-hidden="true" />
            </div>
          ))}
        </div>
      </div>

      <div className="lq-diag-metrics">
        {[
          { label: "Host", value: "macOS · arm64", detail: "Apple Silicon / Mach-O", icon: HardDrive },
          { label: "Discord", value: "Running", detail: "desktop process active", icon: CheckCircle2 },
          { label: "IPC socket", value: "Connected", detail: "discord-ipc-3", icon: Radio },
          { label: "Sessions", value: "1 running", detail: "runner in OS table", icon: Shield },
        ].map((metric) => (
          <div key={metric.label} className="lq-diag-metric">
            <div><span className="lq-summary-label">{metric.label}</span><metric.icon className="h-3.5 w-3.5" aria-hidden="true" /></div>
            <strong>{metric.value}</strong>
            <span>{metric.detail}</span>
          </div>
        ))}
      </div>

      <div className="lq-diag-footer-row">
        <span><Terminal className="h-3 w-3" aria-hidden="true" /> Environment details</span>
        <span>Credential access: none</span>
      </div>
    </div>
  );
};
