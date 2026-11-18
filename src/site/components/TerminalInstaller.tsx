import React, { useEffect, useRef, useState } from "react";
import { TERMINAL_COMMANDS } from "../content";
import { CheckMorph } from "./Icons";
type TerminalTab = keyof typeof TERMINAL_COMMANDS;
export const TerminalInstaller: React.FC = () => {
  const [tab, setTab] = useState<TerminalTab>("unix"); const [copied, setCopied] = useState(false); const timer = useRef<number | null>(null); const active = TERMINAL_COMMANDS[tab];
  useEffect(() => () => { if (timer.current) window.clearTimeout(timer.current); }, []);
  const copy = async () => { try { await navigator.clipboard.writeText(active.command); } catch { const t = document.createElement("textarea"); t.value = active.command; t.style.position = "fixed"; t.style.opacity = "0"; document.body.appendChild(t); t.select(); document.execCommand("copy"); t.remove(); } setCopied(true); if (timer.current) window.clearTimeout(timer.current); timer.current = window.setTimeout(() => setCopied(false), 1800); };
  return <div className="lq-terminal-block" data-reveal><div className="lq-terminal-head"><div className="lq-terminal-tabs" role="tablist" aria-label="Installer shell">{(Object.keys(TERMINAL_COMMANDS) as TerminalTab[]).map((key) => <button key={key} type="button" role="tab" aria-selected={tab === key} className="lq-terminal-tab" onClick={() => { setTab(key); setCopied(false); }}>{TERMINAL_COMMANDS[key].label}</button>)}</div><span className="lq-mono-label">NO BROWSER QUARANTINE</span></div><div className="lq-terminal-line" role="tabpanel"><span className="lq-terminal-prompt" aria-hidden="true">{active.shell === "ps1" ? "PS" : "$"}</span><code>{active.command}</code><button type="button" className={`lq-copy-button ${copied ? "is-copied" : ""}`} onClick={() => void copy()} aria-label={copied ? "Command copied" : "Copy install command"}><CheckMorph copied={copied} className="lq-check-icon" /><span>{copied ? "Copied" : "Copy"}</span></button></div><p className="lq-terminal-note">{active.note}</p></div>;
};
