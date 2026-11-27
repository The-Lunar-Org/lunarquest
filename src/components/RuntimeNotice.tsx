import React, { useState } from "react";
import { Info, ShieldAlert, Wrench, X } from "lucide-react";
import { openUrl } from "@tauri-apps/plugin-opener";
import {
  dismissRuntimeNotice,
  isRuntimeNoticeDismissed,
  type RuntimeConfig,
} from "../lib/runtimeConfig";

const ICONS = {
  info: Info,
  warn: ShieldAlert,
  maintenance: Wrench,
} as const;

export const RuntimeNotice: React.FC<{ config: RuntimeConfig }> = ({ config }) => {
  const announcement = config.announcement;
  const maintenance = config.maintenance;
  const notice = announcement.active && announcement.title
    ? announcement
    : maintenance.active && maintenance.message
      ? {
          id: `maintenance-${config.updatedAt || "current"}`,
          tone: "maintenance" as const,
          title: "Maintenance notice",
          body: maintenance.message,
          href: "",
        }
      : null;
  const [hidden, setHidden] = useState(() => (notice ? isRuntimeNoticeDismissed(notice.id) : false));
  if (!notice || hidden) return null;

  const Icon = ICONS[notice.tone] ?? Info;
  const toneClass =
    notice.tone === "warn"
      ? "border-[color-mix(in_srgb,var(--warning)_35%,var(--border-subtle))]"
      : notice.tone === "maintenance"
        ? "border-[var(--border-strong)]"
        : "border-[var(--border-subtle)]";

  const openLink = () => {
    if (!notice.href) return;
    if (notice.href.startsWith("/")) {
      window.open(notice.href, "_blank", "noopener,noreferrer");
      return;
    }
    openUrl(notice.href).catch(() => window.open(notice.href, "_blank", "noopener,noreferrer"));
  };

  return (
    <div
      role="status"
      className={`mb-3 flex items-start gap-3 rounded-[var(--control-radius)] border bg-[color-mix(in_srgb,var(--accent)_4%,var(--surface-sunken))] px-3.5 py-3 orbit-notice ${toneClass}`}
    >
      <Icon className="mt-0.5 h-4 w-4 shrink-0 text-[var(--text-secondary)]" />
      <div className="min-w-0 flex-1">
        <div className="text-[11px] font-semibold text-[var(--text-primary)]">{notice.title}</div>
        {announcement.body && (
          <p className="mt-0.5 text-[10.5px] leading-5 text-[var(--text-secondary)] orbit-notice-prose">{notice.body}</p>
        )}
        {notice.href && (
          <button
            type="button"
            onClick={openLink}
            className="mt-1 font-mono text-[9px] uppercase tracking-[0.06em] text-[var(--text-primary)] underline underline-offset-2"
          >
            Open
          </button>
        )}
      </div>
      {notice.id && (
        <button
          type="button"
          aria-label="Dismiss notice"
          onClick={() => {
            dismissRuntimeNotice(notice.id);
            setHidden(true);
          }}
          className="rounded p-0.5 text-[var(--text-tertiary)] transition-colors hover:bg-[var(--surface-active)] hover:text-[var(--text-primary)]"
        >
          <X className="h-3.5 w-3.5" />
        </button>
      )}
    </div>
  );
};
