import React, { useMemo, useState } from "react";
import { openUrl } from "@tauri-apps/plugin-opener";
import {
  AlertTriangle,
  CheckCircle2,
  ExternalLink,
  RefreshCw,
  Zap,
} from "lucide-react";
import type { GameEntry } from "../types";
import {
  formatQuestCountdown,
  isQuestExpired,
  normalizeQuestTitle,
  questCompletionKey,
} from "../lib/activeQuests";
import { toErrorMessage } from "../lib/errors";
import { resolveGameIcon } from "../lib/icons";
import { Button } from "./ui/Button";

interface ActivityQuestHubProps {
  activeQuests: GameEntry[];
  completedQuestKeys: Set<string>;
  isRefreshingActive: boolean;
  onRefreshActiveQuests: () => void;
  onClaimExtremeQuest?: (game: GameEntry) => Promise<void>;
}

function isActivityOrPromoted(game: GameEntry): boolean {
  const taskType = (game.taskType ?? "").toLowerCase();
  if (game.isPromoted) return true;
  if (taskType === "activity" || taskType === "in-app" || taskType === "inapp") return true;
  if (taskType === "video") return false;
  return (game.executables?.length ?? 0) === 0;
}

export const ActivityQuestHub: React.FC<ActivityQuestHubProps> = ({
  activeQuests,
  completedQuestKeys,
  isRefreshingActive,
  onRefreshActiveQuests,
  onClaimExtremeQuest,
}) => {
  const [claimingKey, setClaimingKey] = useState<string | null>(null);
  const [errorMap, setErrorMap] = useState<Record<string, string>>({});

  const quests = useMemo(
    () =>
      activeQuests.filter(
        (game) => !isQuestExpired(game.endsAt) && isActivityOrPromoted(game)
      ),
    [activeQuests]
  );

  return (
    <div className="mx-auto flex w-full max-w-4xl flex-col gap-5 px-6 py-6">
      <div className="flex flex-wrap items-start justify-between gap-4 border-b border-[var(--border-subtle)] pb-4">
        <div>
          <div className="flex items-center gap-2">
            <Zap className="h-4 w-4 text-[var(--text-primary)]" />
            <h1 className="text-[15px] font-semibold tracking-tight text-[var(--text-primary)]">
              Activity Quests
            </h1>
            <span className="rounded border border-[var(--border-default)] bg-[var(--surface-sunken)] px-1.5 py-0.5 font-mono text-[9px] uppercase tracking-wider text-[var(--text-secondary)]">
              Beta · Approved
            </span>
          </div>
          <p className="mt-1 text-[11.5px] leading-relaxed text-[var(--text-secondary)]">
            Promoted and in-Discord activity quests ("Launch Quest" experiences). Claims directly via Discord's internal quest API using your local session token.
          </p>
        </div>

        <Button
          compact
          variant="secondary"
          disabled={isRefreshingActive}
          onClick={onRefreshActiveQuests}
          icon={<RefreshCw className={`h-3.5 w-3.5 ${isRefreshingActive ? "animate-spin" : ""}`} />}
        >
          {isRefreshingActive ? "Syncing..." : "Sync Quests"}
        </Button>
      </div>

      <div className="flex items-start gap-2.5 rounded-[var(--card-radius)] border border-[var(--border-subtle)] bg-[var(--surface-sunken)] px-3.5 py-3">
        <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0 text-[var(--text-secondary)]" />
        <div className="text-[10.5px] leading-relaxed text-[var(--text-secondary)]">
          <span className="font-medium text-[var(--text-primary)]">Experimental API Claim:</span>{" "}
          This calls Discord's internal quest endpoints (<code className="font-mono text-[10px]">enroll</code>,{" "}
          <code className="font-mono text-[10px]">heartbeat</code>,{" "}
          <code className="font-mono text-[10px]">claim-reward</code>) directly from your machine. Your token never leaves this device.
        </div>
      </div>

      {quests.length === 0 ? (
        <div className="flex flex-col items-center justify-center rounded-[var(--card-radius)] border border-[var(--border-subtle)] bg-[var(--surface-raised)] px-6 py-12 text-center">
          <Zap className="h-6 w-6 text-[var(--text-tertiary)]" />
          <div className="mt-3 text-[12px] font-medium text-[var(--text-primary)]">
            No active activity or promoted quests
          </div>
          <p className="mt-1 max-w-sm text-[11px] text-[var(--text-tertiary)]">
            Sync quests to check for new Discord "Launch Quest" campaigns.
          </p>
        </div>
      ) : (
        <div className="grid grid-cols-1 gap-3 md:grid-cols-2">
          {quests.map((game) => {
            const key = questCompletionKey(game);
            const isCompleted = completedQuestKeys.has(key);
            const isClaiming = claimingKey === key;
            const errMsg = errorMap[key];
            const title = normalizeQuestTitle(game).title;
            const countdown = formatQuestCountdown(game.endsAt);
            const iconSrc = resolveGameIcon(game);

            return (
              <article
                key={key}
                className="flex flex-col justify-between gap-3 rounded-[var(--card-radius)] border border-[var(--border-subtle)] bg-[var(--surface-raised)] p-4"
              >
                <div className="flex items-start gap-3">
                  {iconSrc ? (
                    <img
                      src={iconSrc}
                      alt=""
                      className="h-10 w-10 shrink-0 rounded border border-[var(--border-subtle)] object-cover"
                    />
                  ) : (
                    <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded border border-[var(--border-subtle)] bg-[var(--surface-sunken)]">
                      <Zap className="h-4 w-4 text-[var(--text-tertiary)]" />
                    </div>
                  )}

                  <div className="min-w-0 flex-1">
                    <div className="flex items-center justify-between gap-2">
                      <h2 className="truncate text-[12.5px] font-semibold text-[var(--text-primary)]">
                        {title}
                      </h2>
                      {isCompleted && (
                        <span className="inline-flex shrink-0 items-center gap-1 rounded border border-[var(--border-default)] bg-[var(--surface-sunken)] px-1.5 py-0.5 font-mono text-[9px] text-[var(--text-primary)]">
                          <CheckCircle2 className="h-2.5 w-2.5" />
                          CLAIMED
                        </span>
                      )}
                    </div>
                    <div className="mt-0.5 flex flex-wrap items-center gap-x-2 gap-y-0.5 text-[10px] text-[var(--text-tertiary)]">
                      <span>{game.category || "Discord Quest"}</span>
                      {game.questReward && (
                        <>
                          <span>·</span>
                          <span className="font-mono text-[var(--text-secondary)]">
                            {game.questReward}
                          </span>
                        </>
                      )}
                      {countdown && (
                        <>
                          <span>·</span>
                          <span className="font-mono">{countdown}</span>
                        </>
                      )}
                    </div>
                  </div>
                </div>

                <div className="flex flex-col gap-1.5 border-t border-[var(--border-subtle)] pt-3">
                  <div className="flex items-center gap-2">
                    <Button
                      compact
                      variant={isCompleted ? "secondary" : "primary"}
                      className="flex-1"
                      disabled={isCompleted || Boolean(claimingKey) || !game.campaignId || !onClaimExtremeQuest}
                      onClick={() => {
                        if (!onClaimExtremeQuest) return;
                        setClaimingKey(key);
                        setErrorMap((prev) => {
                          const next = { ...prev };
                          delete next[key];
                          return next;
                        });
                        void onClaimExtremeQuest(game)
                          .catch((err) => {
                            setErrorMap((prev) => ({
                              ...prev,
                              [key]: toErrorMessage(err),
                            }));
                          })
                          .finally(() => {
                            setClaimingKey((cur) => (cur === key ? null : cur));
                          });
                      }}
                      icon={
                        isClaiming ? (
                          <RefreshCw className="h-3 w-3 animate-spin" />
                        ) : isCompleted ? (
                          <CheckCircle2 className="h-3 w-3" />
                        ) : (
                          <Zap className="h-3 w-3" />
                        )
                      }
                    >
                      {isClaiming
                        ? "Claiming..."
                        : isCompleted
                        ? "Claimed"
                        : !game.campaignId
                        ? "No Campaign ID"
                        : "Claim via API"}
                    </Button>

                    <Button
                      compact
                      variant="ghost"
                      onClick={() => void openUrl("discord://-/quests").catch(() => undefined)}
                      icon={<ExternalLink className="h-3 w-3" />}
                      title="Open Discord Quests"
                    >
                      Discord
                    </Button>
                  </div>

                  {errMsg && (
                    <span className="text-[10px] leading-4 text-[var(--danger)]">
                      {errMsg}
                    </span>
                  )}
                </div>
              </article>
            );
          })}
        </div>
      )}
    </div>
  );
};
