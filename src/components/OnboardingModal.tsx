import React, { useEffect, useState } from "react";
import {
  ArrowLeft,
  ArrowRight,
  CheckCircle2,
  Heart,
  Info,
  Scale,
  ShieldCheck,
  User,
  Video,
  Volume2,
} from "lucide-react";
import { openUrl } from "@tauri-apps/plugin-opener";
import { invoke } from "@tauri-apps/api/core";
import { questAudio } from "../utils/audioChime";
import {
  getMachineUsername,
  setMachineUsername,
  isLeaderboardOptedIn,
  setLeaderboardOptIn,
} from "../lib/telemetry";
import { Button } from "./ui/Button";
import { Dialog } from "./ui/Dialog";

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
  const [hasPreviouslyAccepted, setHasPreviouslyAccepted] = useState(
    () => localStorage.getItem("lunarquest_eula_accepted_v1") === "true"
  );
  const [agreeEula, setAgreeEula] = useState(false);
  const [agreeDisclaimer, setAgreeDisclaimer] = useState(false);
  const [handle, setHandle] = useState(() => getMachineUsername());
  const [optInLeaderboard, setOptInLeaderboard] = useState(() => isLeaderboardOptedIn());

  useEffect(() => {
    if (!isOpen) return;
    setCurrentStep(0);
    setHandle(getMachineUsername());
    setOptInLeaderboard(isLeaderboardOptedIn());
    invoke<boolean>("check_onboarding_accepted")
      .then((accepted) => {
        const localAccepted = localStorage.getItem("lunarquest_eula_accepted_v1") === "true";
        const nextAccepted = accepted || localAccepted;
        setHasPreviouslyAccepted(nextAccepted);
        if (nextAccepted) {
          setAgreeEula(true);
          setAgreeDisclaimer(true);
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
  }, [isOpen]);

  const detected = detectedOs.toLowerCase();
  const osName =
    detected.includes("mac") || detected.includes("darwin")
      ? "macOS"
      : detected.includes("win")
        ? "Windows"
        : "Linux";

  const openKofi = () => {
    const url = "https://ko-fi.com/1tslunar";
    openUrl(url).catch(() => window.open(url, "_blank"));
  };

  const steps = [
    {
      title: "Native Subprocess Architecture",
      subtitle: `Configured for ${osName}`,
      icon: ShieldCheck,
      content: (
        <div className="space-y-2.5">
          <div className="rounded-[var(--control-radius)] border border-[var(--border-subtle)] bg-[var(--surface-sunken)] p-3">
            <div className="flex items-center justify-between border-b border-[var(--border-subtle)] py-1 font-mono text-[9.5px]">
              <span className="text-[var(--text-tertiary)]">HOST RUNNER</span>
              <span className="text-[var(--text-primary)]">{osName} native</span>
            </div>
            <div className="flex items-center justify-between border-b border-[var(--border-subtle)] py-1 font-mono text-[9.5px]">
              <span className="text-[var(--text-tertiary)]">DISCORD IPC</span>
              <span className="text-[var(--success)]">Local socket</span>
            </div>
            <div className="flex items-center justify-between py-1 font-mono text-[9.5px]">
              <span className="text-[var(--text-tertiary)]">ACCOUNT TOKENS</span>
              <span className="text-[var(--text-primary)]">0 Read · 0 Transmitted</span>
            </div>
          </div>
        </div>
      ),
    },
    {
      title: "Machine Handle & Privacy",
      subtitle: "Unique local installation handle",
      icon: User,
      content: (
        <div className="space-y-3">
          <div className="rounded-[var(--control-radius)] border border-[var(--border-subtle)] bg-[var(--surface-sunken)] p-3 space-y-2">
            <label className="text-[10px] text-[var(--text-tertiary)] block font-mono">
              MACHINE USERNAME
            </label>
            <input
              type="text"
              value={handle}
              onChange={(e) => setHandle(e.target.value.toLowerCase().replace(/[^a-z0-9_-]/g, ""))}
              maxLength={24}
              className="w-full rounded border border-[var(--border-subtle)] bg-[var(--surface-raised)] px-2.5 py-1.5 font-mono text-[11px] text-[var(--text-primary)] focus:border-[var(--border-strong)] focus:outline-none"
              placeholder="lunar-xxxx"
            />
            <p className="font-mono text-[9px] text-[var(--text-tertiary)]">
              An anonymous machine handle. No Discord accounts or passwords are accessed.
            </p>
          </div>

          <label className="flex cursor-pointer items-start gap-2 rounded border border-[var(--border-subtle)] bg-[var(--surface-sunken)] p-2.5">
            <input
              type="checkbox"
              checked={optInLeaderboard}
              onChange={(e) => setOptInLeaderboard(e.target.checked)}
              className="mt-0.5 h-3.5 w-3.5 shrink-0 accent-[var(--accent)]"
            />
            <span className="text-[10px] leading-relaxed text-[var(--text-secondary)]">
              Opt into community leaderboard rankings with this machine handle.
            </span>
          </label>
        </div>
      ),
    },
    {
      title: "Concurrent Pace & Sound",
      subtitle: "15-minute natural completion",
      icon: Volume2,
      content: (
        <div className="space-y-2.5">
          <div className="flex items-center justify-between rounded-[var(--control-radius)] border border-[var(--border-subtle)] bg-[var(--surface-sunken)] p-3">
            <div>
              <div className="text-[11px] font-medium text-[var(--text-primary)]">Quest completion chime</div>
              <div className="font-mono text-[9px] text-[var(--text-tertiary)]">Plays when a session hits 15:00</div>
            </div>
            <Button compact onClick={() => questAudio.playClaimChime()}>
              Test chime
            </Button>
          </div>
        </div>
      ),
    },
    {
      title: "Video Companion Setup",
      subtitle: "Browser background playback",
      icon: Video,
      content: (
        <div className="space-y-2.5">
          <div className="space-y-1.5 rounded-[var(--control-radius)] border border-[var(--border-subtle)] bg-[var(--surface-sunken)] p-3 font-mono text-[9.5px]">
            <div className="flex items-center justify-between">
              <span className="text-[var(--text-tertiary)]">PACING</span>
              <span className="text-[var(--text-primary)]">1.0× natural speed</span>
            </div>
            <div className="flex items-center justify-between">
              <span className="text-[var(--text-tertiary)]">TAB FOCUS</span>
              <span className="text-[var(--success)]">Background protected</span>
            </div>
            <div className="flex items-center justify-between">
              <span className="text-[var(--text-tertiary)]">AUDIO</span>
              <span className="text-[var(--text-primary)]">Muted slot</span>
            </div>
          </div>
        </div>
      ),
    },
    {
      title: "Compliance & Agreement",
      subtitle: "Independent runner agreement",
      icon: Scale,
      content: (
        <div className="space-y-2.5">
          <div className="space-y-1.5 rounded-[var(--control-radius)] border border-[var(--border-subtle)] bg-[var(--surface-sunken)] p-3 font-mono text-[9px]">
            <div className="flex items-center gap-1.5 text-[var(--success)]">
              <CheckCircle2 className="h-3.5 w-3.5 shrink-0" />
              <span>Independent local emulator · Zero token access</span>
            </div>
            <div className="flex items-center gap-1.5 text-[var(--text-tertiary)]">
              <Info className="h-3.5 w-3.5 shrink-0" />
              <span>Not affiliated with Discord Inc. or game publishers</span>
            </div>
          </div>

          <div className="space-y-2 border-t border-[var(--border-subtle)] pt-2.5">
            <label className="flex cursor-pointer items-start gap-2">
              <input
                type="checkbox"
                checked={agreeEula}
                onChange={(event) => setAgreeEula(event.target.checked)}
                className="ui-check mt-0.5"
              />
              <span className="text-[9.5px] leading-4 text-[var(--text-secondary)]">
                I accept the{" "}
                <button
                  type="button"
                  onClick={() => onOpenLegal?.()}
                  className="font-medium text-[var(--text-primary)] underline underline-offset-2"
                >
                  Terms & EULA
                </button>.
              </span>
            </label>
            <label className="flex cursor-pointer items-start gap-2">
              <input
                type="checkbox"
                checked={agreeDisclaimer}
                onChange={(event) => setAgreeDisclaimer(event.target.checked)}
                className="ui-check mt-0.5"
              />
              <span className="text-[9.5px] leading-4 text-[var(--text-secondary)]">
                I understand this tool operates locally and independently.
              </span>
            </label>
          </div>
        </div>
      ),
    },
  ];

  const isLastStep = currentStep === steps.length - 1;
  const canProceed = !isLastStep || (agreeEula && agreeDisclaimer);
  const StepIcon = steps[currentStep].icon;

  const handleNext = () => {
    if (!isLastStep) {
      setCurrentStep(currentStep + 1);
      return;
    }
    if (!agreeEula || !agreeDisclaimer) return;

    const clean = handle.trim().toLowerCase() || getMachineUsername();
    setMachineUsername(clean);
    setLeaderboardOptIn(optInLeaderboard, clean);

    localStorage.setItem("lunarquest_eula_accepted_v1", "true");
    localStorage.setItem("lunarquest_eula_accepted_timestamp", new Date().toISOString());
    localStorage.setItem("lunarquest_onboarding_completed", "true");
    invoke("save_onboarding_accepted", { accepted: true }).catch(() => undefined);
    invoke<any>("get_app_settings").then((current) => {
      if (current) {
        invoke("save_app_settings", {
          settings: {
            ...current,
            onboardingAccepted: true,
            machineUsername: clean,
            leaderboardOptIn: optInLeaderboard,
          },
        }).catch(() => undefined);
      }
    }).catch(() => undefined);
    setHasPreviouslyAccepted(true);
    onClose();
  };

  return (
    <Dialog
      open={isOpen}
      onOpenChange={(open) => {
        if (!open && hasPreviouslyAccepted) onClose();
      }}
      title={steps[currentStep].title}
      description={steps[currentStep].subtitle}
      icon={<StepIcon className="h-4 w-4" />}
      size="sm"
      dismissible={hasPreviouslyAccepted}
      footer={
        <div className="flex items-center justify-between gap-4">
          <div className="flex items-center gap-1.5">
            {steps.map((_, index) => (
              <button
                key={index}
                type="button"
                aria-label={`Open onboarding step ${index + 1}`}
                aria-current={index === currentStep ? "step" : undefined}
                onClick={() => setCurrentStep(index)}
                className={`h-1.5 rounded-full transition-[width,background-color] ${
                  index === currentStep
                    ? "w-5 bg-[var(--text-primary)]"
                    : "w-1.5 bg-[var(--border-strong)] hover:bg-[var(--text-tertiary)]"
                }`}
              />
            ))}
          </div>
          <div className="flex items-center gap-2">
            {currentStep > 0 && (
              <Button
                compact
                variant="ghost"
                icon={<ArrowLeft className="h-3.5 w-3.5" />}
                onClick={() => setCurrentStep((step) => Math.max(0, step - 1))}
              >
                Back
              </Button>
            )}
            <Button
              compact
              variant="ghost"
              icon={<Heart className="h-3.5 w-3.5" />}
              onClick={openKofi}
            >
              Support
            </Button>
            <Button
              variant="primary"
              disabled={!canProceed}
              trailingIcon={<ArrowRight className="h-3.5 w-3.5" />}
              onClick={handleNext}
            >
              {isLastStep ? "Accept and enter" : "Continue"}
            </Button>
          </div>
        </div>
      }
    >
      <div key={currentStep} className="panel-enter">
        {steps[currentStep].content}
      </div>
    </Dialog>
  );
};
