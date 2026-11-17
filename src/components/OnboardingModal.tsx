import React, { useState, useEffect } from "react";
import {
  X,
  CheckCircle2,
  Video,
  ShieldCheck,
  Volume2,
  Heart,
  ArrowRight,
  Scale,
  FileText,
  AlertTriangle,
  Info,
} from "lucide-react";
import { openUrl } from "@tauri-apps/plugin-opener";
import { invoke } from "@tauri-apps/api/core";
import { questAudio } from "../utils/audioChime";

interface OnboardingModalProps {
  isOpen: boolean;
  onClose: () => void;
  detectedOs?: string;
  onOpenLegal?: () => void;
}

export const OnboardingModal: React.FC<OnboardingModalProps> = ({
  isOpen,
  onClose,
  detectedOs = "macos",
  onOpenLegal,
}) => {
  const [currentStep, setCurrentStep] = useState(0);
  const [hasPreviouslyAccepted, setHasPreviouslyAccepted] = useState(false);
  const [agreeEula, setAgreeEula] = useState(false);
  const [agreeDisclaimer, setAgreeDisclaimer] = useState(false);

  useEffect(() => {
    if (isOpen) {
      invoke<boolean>("check_onboarding_accepted")
        .then((accepted) => {
          if (accepted) {
            setHasPreviouslyAccepted(true);
            setAgreeEula(true);
            setAgreeDisclaimer(true);
          } else {
            const local = localStorage.getItem("lunarquest_eula_accepted_v1") === "true";
            setHasPreviouslyAccepted(local);
            if (local) {
              setAgreeEula(true);
              setAgreeDisclaimer(true);
            }
          }
        })
        .catch(() => {
          const accepted = localStorage.getItem("lunarquest_eula_accepted_v1") === "true";
          setHasPreviouslyAccepted(accepted);
          if (accepted) {
            setAgreeEula(true);
            setAgreeDisclaimer(true);
          }
        });
    }
  }, [isOpen]);

  if (!isOpen) return null;

  const osName = detectedOs.toLowerCase().includes("win")
    ? "Windows"
    : detectedOs.toLowerCase().includes("linux")
    ? "Linux"
    : "macOS";

  const handleOpenKofi = () => {
    const url = "https://ko-fi.com/1tslunar";
    openUrl(url).catch(() => window.open(url, "_blank"));
  };

  const steps = [
    {
      title: "Zero-Ban Architecture",
      subtitle: `Tailored for ${osName}`,
      icon: ShieldCheck,
      content: (
        <div className="space-y-3 text-xs text-zinc-300">
          <p className="leading-relaxed">
            LunarQuest emulates legitimate game activity without ever accessing, requesting, or copying your private Discord authorization token.
          </p>
          <div className="bg-black/60 border border-white/10 rounded-xl p-3 space-y-2">
            <div className="flex items-center justify-between text-[11px] font-mono text-zinc-400">
              <span>HOST ARCHITECTURE</span>
              <span className="text-white font-semibold">{osName} Native Runner</span>
            </div>
            <div className="flex items-center justify-between text-[11px] font-mono text-zinc-400">
              <span>DISCORD IPC BRIDGE</span>
              <span className="text-emerald-400 font-semibold">Active Socket Connected</span>
            </div>
          </div>
          <p className="text-[11px] text-zinc-500">
            Discord validates the spawned window title against its official detectable game database. Keep the window open in the background to progress quests.
          </p>
        </div>
      ),
    },
    {
      title: "Simultaneous Quests & Sound",
      subtitle: "15-Minute Countdown Alert",
      icon: Volume2,
      content: (
        <div className="space-y-3 text-xs text-zinc-300">
          <p className="leading-relaxed">
            Run all active Discord quests in parallel with 1 click. You don't have to wait 15 minutes per game one by one.
          </p>
          <div className="bg-black/60 border border-white/10 rounded-xl p-3 flex items-center justify-between">
            <div>
              <div className="font-semibold text-white">Audio Claim Alert</div>
              <div className="text-[11px] text-zinc-500">Chimes when quest threshold is reached</div>
            </div>
            <button
              onClick={() => questAudio.playClaimChime()}
              className="px-3 py-1.5 rounded-lg bg-white/10 hover:bg-white/20 border border-white/10 text-white font-mono text-[11px] transition-all"
            >
              Test Chime
            </button>
          </div>
          <p className="text-[11px] text-zinc-500">
            When the timer hits 15:00, you will hear the Lunar Claim Chime alerting you that your 700+ Orbs are ready to claim in Discord.
          </p>
        </div>
      ),
    },
    {
      title: "Video Quests & Browser Setup",
      subtitle: `${osName} Browser Companion`,
      icon: Video,
      content: (
        <div className="space-y-3 text-xs text-zinc-300">
          <p className="leading-relaxed">
            Discord video quests enforce 15 minutes of watching and pause when you switch tabs or mute audio.
          </p>
          <div className="bg-black/60 border border-white/10 rounded-xl p-3 space-y-2 text-[11px]">
            <div className="flex items-center space-x-2 text-white">
              <span className="w-1.5 h-1.5 rounded-full bg-white"></span>
              <span><strong>1-Click Bookmarklet:</strong> Drag to your bookmarks bar and click on any quest video.</span>
            </div>
            <div className="flex items-center space-x-2 text-white">
              <span className="w-1.5 h-1.5 rounded-full bg-white"></span>
              <span><strong>Tab-Focus Spoofing:</strong> Keeps videos playing in background while muted.</span>
            </div>
          </div>
          <p className="text-[11px] text-zinc-500">
            Access the Video Quests tab anytime from the top navigation bar.
          </p>
        </div>
      ),
    },
    {
      title: "EULA & Legal Compliance",
      subtitle: "Mandatory User Agreement",
      icon: Scale,
      content: (
        <div className="space-y-3 text-xs text-zinc-300">
          <div className="bg-black/60 border border-white/10 rounded-xl p-3 space-y-2 text-[11px] font-mono">
            <div className="flex items-center space-x-2 text-emerald-400">
              <CheckCircle2 className="w-3.5 h-3.5 shrink-0" />
              <span>100% Zero-Token & CFAA Safe Architecture</span>
            </div>
            <div className="flex items-center space-x-2 text-emerald-400">
              <CheckCircle2 className="w-3.5 h-3.5 shrink-0" />
              <span>Independent Open-Source Activity Simulator</span>
            </div>
            <div className="flex items-center space-x-2 text-zinc-400">
              <Info className="w-3.5 h-3.5 shrink-0 text-sky-400" />
              <span>Emblem illustration credited to original Pinterest artist</span>
            </div>
          </div>

          <p className="text-[11px] text-zinc-400 leading-relaxed">
            By proceeding, you acknowledge that you are responsible for using this utility in compliance with applicable platform rules.
          </p>

          <div className="space-y-2.5 pt-1 border-t border-white/5">
            <label className="flex items-start space-x-2.5 cursor-pointer select-none">
              <input
                type="checkbox"
                checked={agreeEula}
                onChange={(e) => setAgreeEula(e.target.checked)}
                className="mt-0.5 rounded border-white/20 bg-black/60 text-white focus:ring-0 cursor-pointer accent-white"
              />
              <span className="text-[11px] text-zinc-300 leading-tight">
                I accept the{" "}
                <button
                  type="button"
                  onClick={() => onOpenLegal?.()}
                  className="text-white underline hover:text-zinc-200 font-semibold"
                >
                  End-User License Agreement (EULA)
                </button>{" "}
                and Terms of Service.
              </span>
            </label>

            <label className="flex items-start space-x-2.5 cursor-pointer select-none">
              <input
                type="checkbox"
                checked={agreeDisclaimer}
                onChange={(e) => setAgreeDisclaimer(e.target.checked)}
                className="mt-0.5 rounded border-white/20 bg-black/60 text-white focus:ring-0 cursor-pointer accent-white"
              />
              <span className="text-[11px] text-zinc-300 leading-tight">
                I understand LunarQuest is an independent tool unaffiliated with Discord Inc., Microsoft Corporation, or game publishers.
              </span>
            </label>
          </div>
        </div>
      ),
    },
  ];

  const isLastStep = currentStep === steps.length - 1;
  const canProceed = !isLastStep || (agreeEula && agreeDisclaimer);

  const handleNext = () => {
    if (!isLastStep) {
      setCurrentStep(currentStep + 1);
    } else {
      if (agreeEula && agreeDisclaimer) {
        localStorage.setItem("lunarquest_eula_accepted_v1", "true");
        localStorage.setItem("lunarquest_eula_accepted_timestamp", new Date().toISOString());
        localStorage.setItem("lunarquest_onboarding_completed", "true");
        invoke("save_onboarding_accepted", { accepted: true }).catch(() => {});
        onClose();
      }
    }
  };

  const handleDismiss = () => {
    localStorage.setItem("lunarquest_eula_accepted_v1", "true");
    invoke("save_onboarding_accepted", { accepted: true }).catch(() => {});
    onClose();
  };

  const StepIcon = steps[currentStep].icon;

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/85 backdrop-blur-md p-4 animate-in fade-in duration-200">
      <div className="bg-[#09090b] border border-white/15 rounded-2xl max-w-md w-full flex flex-col shadow-2xl overflow-hidden">
        {/* Header */}
        <div className="px-6 pt-6 pb-4 flex items-center justify-between border-b border-white/10 bg-black/40">
          <div className="flex items-center space-x-3">
            <div className="w-8 h-8 rounded-lg bg-white/10 border border-white/10 flex items-center justify-center text-white">
              <StepIcon className="w-4 h-4" />
            </div>
            <div>
              <h3 className="text-sm font-bold text-white tracking-tight">
                {steps[currentStep].title}
              </h3>
              <p className="text-[11px] text-zinc-400 font-mono">
                {steps[currentStep].subtitle}
              </p>
            </div>
          </div>
          <button
            onClick={handleDismiss}
            className="p-1 rounded-lg text-zinc-500 hover:text-white transition-all hover:bg-white/5"
            title="Close Guide"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {/* Body */}
        <div className="p-6 space-y-5">
          {steps[currentStep].content}

          {/* Stepper Dots */}
          <div className="flex items-center justify-between pt-2 border-t border-white/5">
            <div className="flex items-center space-x-1.5">
              {steps.map((_, idx) => (
                <button
                  key={idx}
                  onClick={() => setCurrentStep(idx)}
                  className={`h-1.5 rounded-full transition-all ${
                    idx === currentStep ? "w-6 bg-white" : "w-1.5 bg-zinc-700"
                  }`}
                />
              ))}
            </div>

            <div className="flex items-center space-x-2">
              <button
                onClick={handleOpenKofi}
                className="flex items-center space-x-1 px-2.5 py-1.5 rounded-lg text-[11px] font-medium text-zinc-400 hover:text-white hover:bg-white/5 transition-all"
                title="Support Project Lunar on Ko-fi"
              >
                <Heart className="w-3 h-3 text-red-400" />
                <span>Support</span>
              </button>

              <button
                onClick={handleNext}
                disabled={!canProceed}
                className={`flex items-center space-x-1.5 px-4 py-2 rounded-xl font-semibold text-xs transition-all active:scale-98 ${
                  canProceed
                    ? "bg-white hover:bg-zinc-200 text-black cursor-pointer shadow-lg"
                    : "bg-white/10 text-zinc-500 cursor-not-allowed border border-white/5"
                }`}
              >
                <span>{isLastStep ? "Accept & Enter LunarQuest" : "Continue"}</span>
                <ArrowRight className="w-3.5 h-3.5" />
              </button>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
};
