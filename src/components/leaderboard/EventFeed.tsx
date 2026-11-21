import React from "react";
import { Film, Monitor, Sparkles } from "lucide-react";
import type { LeaderboardEvent } from "../../lib/leaderboardApi";

interface EventFeedProps {
  events: LeaderboardEvent[];
  loading: boolean;
}

function relativeTime(value: string): string {
  const timestamp = new Date(value).getTime();
  if (!Number.isFinite(timestamp)) return "recently";
  const seconds = Math.max(0, Math.floor((Date.now() - timestamp) / 1000));
  if (seconds < 60) return "just now";
  const minutes = Math.floor(seconds / 60);
  if (minutes < 60) return `${minutes}m ago`;
  const hours = Math.floor(minutes / 60);
  if (hours < 24) return `${hours}h ago`;
  return `${Math.floor(hours / 24)}d ago`;
}

export const EventFeed: React.FC<EventFeedProps> = ({ events, loading }) => (
  <section className="surface-card overflow-hidden rounded-[var(--window-radius)] border border-[var(--border-subtle)]" data-spotlight>
    <div className="flex items-center justify-between border-b border-[var(--border-subtle)] px-3.5 py-2.5">
      <div>
        <div className="section-label">Live completions</div>
        <p className="mt-0.5 text-[10px] text-[var(--text-tertiary)]">Latest verified edge events</p>
      </div>
      <span className="flex items-center gap-1.5 font-mono text-[8.5px] uppercase tracking-[0.08em] text-[var(--text-tertiary)]">
        <span className="live-dot h-1.5 w-1.5 rounded-full bg-[var(--success)]" />
        Streaming
      </span>
    </div>
    {events.length === 0 ? (
      <div className="p-6 text-center font-mono text-[9px] uppercase tracking-[0.08em] text-[var(--text-tertiary)]">
        {loading ? "Loading events" : "No public completions yet"}
      </div>
    ) : (
      <div className="max-h-[360px] divide-y divide-[var(--border-subtle)] overflow-y-auto">
        {events.map((event) => (
          <div key={event.id} className="flex items-center gap-2.5 px-3.5 py-2.5">
            <span className="flex h-7 w-7 shrink-0 items-center justify-center rounded-[6px] border border-[var(--border-subtle)] bg-[var(--surface-sunken)] text-[var(--text-secondary)]">
              {event.method === "video" ? <Film className="h-3.5 w-3.5" /> : <Monitor className="h-3.5 w-3.5" />}
            </span>
            <div className="min-w-0 flex-1">
              <div className="flex items-center gap-1.5">
                <span className="truncate text-[10.5px] font-medium text-[var(--text-primary)]">@{event.runner}</span>
                <span className="shrink-0 rounded border border-[var(--border-subtle)] px-1 py-0.2 font-mono text-[7px] uppercase text-[var(--text-tertiary)]">
                  {event.method}
                </span>
              </div>
              <div className="mt-0.5 truncate text-[9.5px] text-[var(--text-tertiary)]">
                {event.gameName} · {event.questTitle}
              </div>
            </div>
            <div className="shrink-0 text-right">
              <div className="flex items-center justify-end gap-1 font-mono text-[9px] tabular-nums text-[var(--text-secondary)]">
                <Sparkles className="h-2.5 w-2.5 text-[var(--text-tertiary)]" />
                {event.orbs.toLocaleString()}
              </div>
              <div className="font-mono text-[8px] text-[var(--text-tertiary)]">{relativeTime(event.completedAt)}</div>
            </div>
          </div>
        ))}
      </div>
    )}
  </section>
);
