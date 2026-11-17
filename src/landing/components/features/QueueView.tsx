import React, { useEffect, useMemo, useState } from "react";
import { ChevronDown, Clock, Play, Radio, Square, Timer } from "lucide-react";
import { QUESTS, type PlatformKey } from "../../content";
import { GameIcon } from "../GameIcon";

function formatTime(seconds: number): string {
  const minutes = Math.floor(seconds / 60).toString().padStart(2, "0");
  const rest = Math.max(0, seconds % 60).toString().padStart(2, "0");
  return `${minutes}:${rest}`;
}

interface QueueViewProps {
  os?: PlatformKey;
}

export const QueueView: React.FC<QueueViewProps> = ({ os = "macos" }) => {
  const [running, setRunning] = useState(true);
  const [elapsed, setElapsed] = useState(702);
  const [selectedExecs, setSelectedExecs] = useState<Record<string, string>>(() =>
    Object.fromEntries(QUESTS.map((quest) => [quest.id, quest.executables[os]]))
  );

  useEffect(() => {
    if (!running) return;
    const timer = window.setInterval(() => {
      setElapsed((value) => Math.min(900, value + 1));
    }, 1000);
    return () => window.clearInterval(timer);
  }, [running]);

  const progress = Math.min(100, Math.round((elapsed / 900) * 100));
  const activeQuest = QUESTS[0];
  const queued = useMemo(() => QUESTS.slice(1), []);

  return (
    <div className="lq-feature-view lq-queue-view">
      <header className="lq-feature-head">
        <div>
          <div className="lq-feature-kicker">
            <Clock className="h-3.5 w-3.5" aria-hidden="true" />
            Smart quest queue
          </div>
          <h3>Sequential runner</h3>
          <p>One quest at a time. Choose the executable that matches each game manifest, then let the queue handle the timer.</p>
        </div>
        <button
          type="button"
          className="lq-primary-btn"
          data-variant={running ? "stop" : "start"}
          onClick={() => setRunning((value) => !value)}
        >
          {running ? <Square className="h-3 w-3 fill-current" aria-hidden="true" /> : <Play className="h-3 w-3 fill-current" aria-hidden="true" />}
          {running ? "Stop queue" : "Resume queue"}
        </button>
      </header>

      <div className="lq-queue-layout">
        <div className="lq-queue-list">
          <div className="lq-queue-list-head">
            <span>Queue</span>
            <span>Executable target</span>
            <span>Session</span>
          </div>
          {[activeQuest, ...queued].map((quest, index) => {
            const active = index === 0;
            const options = quest.executableOptions[os] ?? [quest.executables[os]];
            return (
              <div key={quest.id} className="lq-queue-row" data-active={active}>
                <span className="lq-queue-index">{String(index + 1).padStart(2, "0")}</span>
                <GameIcon name={quest.name} iconUrl={quest.iconUrl} />
                <div className="lq-queue-game">
                  <strong>{quest.name}</strong>
                  <span>{quest.category}</span>
                </div>
                <label className="lq-exec-select lq-exec-select--field">
                  <Radio className="h-3 w-3" aria-hidden="true" />
                  <span className="sr-only">Executable for {quest.name}</span>
                  <select
                    value={selectedExecs[quest.id] ?? options[0]}
                    onChange={(event) =>
                      setSelectedExecs((current) => ({ ...current, [quest.id]: event.target.value }))
                    }
                    disabled={active}
                  >
                    {options.map((option) => (
                      <option key={option} value={option}>
                        {option}
                      </option>
                    ))}
                  </select>
                  <ChevronDown className="h-3 w-3" aria-hidden="true" />
                </label>
                <span className="lq-queue-state" data-active={active}>
                  <span className="lq-status-dot" aria-hidden="true" />
                  {active ? (running ? "Running" : "Paused") : "Queued"}
                </span>
                <span className="lq-queue-row-time">{active ? `${formatTime(elapsed)} / 15:00` : "15:00"}</span>
                {active ? (
                  <span className="lq-queue-row-progress" aria-hidden="true">
                    <span style={{ width: `${progress}%` }} />
                  </span>
                ) : null}
              </div>
            );
          })}
        </div>

        <aside className="lq-queue-summary">
          <div className="lq-summary-label">Current session</div>
          <div className="lq-summary-title">{activeQuest.name}</div>
          <div className="lq-summary-timer">{formatTime(elapsed)}</div>
          <div className="lq-summary-remaining">of 15:00 · {running ? "running" : "paused"}</div>
          <div className="lq-summary-bar" aria-hidden="true">
            <span style={{ width: `${progress}%` }} />
          </div>
          <div className="lq-summary-progress-row">
            <span>{progress}% complete</span>
            <span>{formatTime(900 - elapsed)} left</span>
          </div>
          <div className="lq-summary-stats">
            <div><strong>1</strong><span>Active</span></div>
            <div><strong>{queued.length}</strong><span>Queued</span></div>
            <div><strong>15:00</strong><span>Each</span></div>
          </div>
          <div className="lq-summary-note">
            <Timer className="h-3.5 w-3.5" aria-hidden="true" />
            Runs in the background while you use another app.
          </div>
        </aside>
      </div>
    </div>
  );
};
