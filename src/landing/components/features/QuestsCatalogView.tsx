import React, { useState } from "react";
import { Check, Database, Layers, Radio, Shield, Sparkles } from "lucide-react";
import { QueueView } from "./QueueView";
import { INSTALLER_VERSION } from "../../content";

export const QuestsCatalogView: React.FC = () => {
  const [activeMode, setActiveMode] = useState<"screenshot" | "simulator">("screenshot");

  return (
    <div className="lq-feature-view lq-quests-preview-view">
      <header className="lq-feature-head">
        <div>
          <div className="lq-feature-kicker">
            <Layers className="h-3.5 w-3.5" aria-hidden="true" />
            Live Quests Catalog
          </div>
          <h3>25,296 Indexed Quests &amp; Live Posture</h3>
          <p>
            Real-time feed ingestion synchronized with local detectable executables. Zero Discord token access, genuine window processes, zero account risk.
          </p>
        </div>
        <div className="flex items-center gap-2">
          <div className="flex rounded-md border border-[rgba(255,255,255,0.08)] bg-[#0A0A0A] p-0.5">
            <button
              type="button"
              onClick={() => setActiveMode("screenshot")}
              className={`rounded px-2.5 py-1 text-[10px] font-mono uppercase tracking-wider transition-colors ${
                activeMode === "screenshot"
                  ? "bg-[rgba(255,255,255,0.1)] text-[#FFFFFF]"
                  : "text-[#A3A3A3] hover:text-[#FFFFFF]"
              }`}
            >
              Desktop UI (v{INSTALLER_VERSION})
            </button>
            <button
              type="button"
              onClick={() => setActiveMode("simulator")}
              className={`rounded px-2.5 py-1 text-[10px] font-mono uppercase tracking-wider transition-colors ${
                activeMode === "simulator"
                  ? "bg-[rgba(255,255,255,0.1)] text-[#FFFFFF]"
                  : "text-[#A3A3A3] hover:text-[#FFFFFF]"
              }`}
            >
              Interactive Queue
            </button>
          </div>
        </div>
      </header>

      {activeMode === "screenshot" ? (
        <div className="space-y-3">
          <div className="relative overflow-hidden rounded-[8px] border border-[rgba(255,255,255,0.08)] bg-[#0A0A0A]">
            <img
              src="/preview/quests-catalog.webp"
              alt={`LunarQuest v${INSTALLER_VERSION} Active Quests Catalog`}
              className="h-auto w-full object-cover"
              loading="lazy"
            />
          </div>

          <div className="grid grid-cols-2 gap-2 sm:grid-cols-4 font-mono text-[9.5px]">
            <div className="rounded-[6px] border border-[rgba(255,255,255,0.08)] bg-[#0A0A0A] p-2.5">
              <span className="block uppercase text-[#737373]">Indexed Games</span>
              <strong className="mt-1 block text-[13px] font-semibold text-[#FFFFFF]">25,296 Titles</strong>
            </div>
            <div className="rounded-[6px] border border-[rgba(255,255,255,0.08)] bg-[#0A0A0A] p-2.5">
              <span className="block uppercase text-[#737373]">Verified Executables</span>
              <strong className="mt-1 block text-[13px] font-semibold text-[#FFFFFF]">PE32+ / Mach-O / ELF</strong>
            </div>
            <div className="rounded-[6px] border border-[rgba(255,255,255,0.08)] bg-[#0A0A0A] p-2.5">
              <span className="block uppercase text-[#737373]">Token Requirement</span>
              <strong className="mt-1 block text-[13px] font-semibold text-[#FFFFFF]">0 Tokens (IPC Only)</strong>
            </div>
            <div className="rounded-[6px] border border-[rgba(255,255,255,0.08)] bg-[#0A0A0A] p-2.5">
              <span className="block uppercase text-[#737373]">Session Progress</span>
              <strong className="mt-1 block text-[13px] font-semibold text-[#FFFFFF]">Simultaneous / Queued</strong>
            </div>
          </div>
        </div>
      ) : (
        <QueueView />
      )}
    </div>
  );
};
