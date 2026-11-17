import React, { useEffect, useState } from "react";
import {
  ArrowLeft,
  ArrowRight,
  CheckCircle2,
  Heart,
  Info,
  Scale,
  ShieldCheck,
  Video,
  Volume2,
} from "lucide-react";
import { openUrl } from "@tauri-apps/plugin-opener";
import { invoke } from "@tauri-apps/api/core";
import { questAudio } from "../utils/audioChime";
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

  useEffect(() => {
    if (!isOpen) return;
    setCurrentStep(0);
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
      title: "Local-only architecture",
      subtitle: `Configured for ${osName}`,
      icon: ShieldCheck,
      content: (
        <div className="space-y-3">
          <p className="text-[10.5px] leading-5 text-[var(--text-secondary)]">
            LunarQuest emulates game activity without reading, requesting, or copying your Discord authorization token.
          </p>
          <div className="rounded-[var(--control-radius)] border border-[var(--border-subtle)] bg-[var(--surface-sunken)] p-3">
            <div className="flex items-center justify-between border-b border-[var(--border-subtle)] py-1.5 font-mono text-[9.5px]">
              <span className="text-[var(--text-tertiary)]">HOST ARCHITECTURE</span>
              <span className="text-[var(--text-primary)]">{osName} native runner</span>
            </div>
            <div className="flex items-center justify-between py-1.5 font-mono text-[9.5px]">
              <span className="text-[var(--text-tertiary)]">DISCORD IPC</span>
              <span className="text-[var(--success)]">Local socket</span>
            </div>
          </div>
          <p className="text-[10px] leading-5 text-[var(--text-tertiary)]">
            Discord validates the spawned process and window title against its detectable game list. Keep the runner
            window open in the background while a quest is active.
          </p>
        </div>
      ),
    },
    {
      title: "Concurrent quests and sound",
      subtitle: "Fifteen-minute completion",
      icon: Volume2,
      content: (
        <div className="space-y-3">
          <p className="text-[10.5px] leading-5 text-[var(--text-secondary)]">
            Run active campaigns in parallel instead of waiting fifteen minutes per game.
          </p>
          <div className="flex items-center justify-between rounded-[var(--control-radius)] border border-[var(--border-subtle)] bg-[var(--surface-sunken)] p-3">
            <div>
              <div className="text-[11px] font-medium text-[var(--text-primary)]">Quest claim chime</div>
              <div className="mt-0.5 text-[10px] text-[var(--text-tertiary)]">Four-note alert at completion</div>
            </div>
            <Button compact onClick={() => questAudio.playClaimChime()}>
              Test chime
            </Button>
          </div>
          <p className="text-[10px] leading-5 text-[var(--text-tertiary)]">
            The chime fires once when a session reaches 15:00, indicating that the reward can be claimed in Discord.
          </p>
        </div>
      ),
    },
    {
      title: "Video quest setup",
      subtitle: `${osName} browser companion`,
      icon: Video,
      content: (
        <div className="space-y-3">
          <p className="text-[10.5px] leading-5 text-[var(--text-secondary)]">
            Discord video quests pause when the tab loses focus or audio is muted. The companion keeps playback at
            normal speed while preventing that pause.
          </p>
          <div className="space-y-2 rounded-[var(--control-radius)] border border-[var(--border-subtle)] bg-[var(--surface-sunken)] p-3">
            {[
              "One-click bookmarklet for occasional quests.",
              "Persistent extension for automatic playback.",
              "Normal 1.0× pacing with muted audio.",
            ].map((line) => (
              <div key={line} className="flex items-start gap-2 text-[10px] text-[var(--text-secondary)]">
                <span className="mt-1.5 h-1 w-1 shrink-0 rounded-full bg-[var(--text-tertiary)]" />
                <span>{line}</span>
              </div>
            ))}
          </div>
          <p className="text-[10px] leading-5 text-[var(--text-tertiary)]">
            Both options are available in the Video Quests view.
          </p>
        </div>
      ),
    },
    {
      title: "Terms and compliance",
      subtitle: "Mandatory user agreement",
      icon: Scale,
      content: (
        <div className="space-y-3">
          <div className="space-y-2 rounded-[var(--control-radius)] border border-[var(--border-subtle)] bg-[var(--surface-sunken)] p-3">
            {[
              "No Discord tokens, credentials, or cookies are read.",
              "Quest emulation runs entirely on this device.",
              "Independent tool, unaffiliated with platform vendors.",
            ].map((line) => (
              <div key={line} className="flex items-start gap-2 text-[10px] text-[var(--text-secondary)]">
                <CheckCircle2 className="mt-0.5 h-3.5 w-3.5 shrink-0 text-[var(--success)]" />
                <span>{line}</span>
              </div>
            ))}
            <div className="flex items-start gap-2 border-t border-[var(--border-subtle)] pt-2 text-[9.5px] text-[var(--text-tertiary)]">
              <Info className="mt-0.5 h-3.5 w-3.5 shrink-0" />
              <span>Emblem illustration credited to its original artist.</span>
            </div>
          </div>

          <div className="space-y-2.5 border-t border-[var(--border-subtle)] pt-3">
            <label className="flex cursor-pointer items-start gap-2.5">
              <input
                type="checkbox"
                checked={agreeEula}
                onChange={(event) => setAgreeEula(event.target.checked)}
                className="ui-check mt-0.5"
              />
              <span className="text-[10px] leading-4 text-[var(--text-secondary)]">
                I accept the{" "}
                <button
                  type="button"
                  onClick={() => onOpenLegal?.()}
                  className="font-medium text-[var(--text-primary)] underline underline-offset-2"
                >
                  End-User License Agreement
                </button>{" "}
                and Terms of Service.
              </span>
            </label>
            <label className="flex cursor-pointer items-start gap-2.5">
              <input
                type="checkbox"
                checked={agreeDisclaimer}
                onChange={(event) => setAgreeDisclaimer(event.target.checked)}
                className="ui-check mt-0.5"
              />
              <span className="text-[10px] leading-4 text-[var(--text-secondary)]">
                I understand this tool is independent and unaffiliated with Discord Inc., Microsoft, or game publishers.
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

    localStorage.setItem("lunarquest_eula_accepted_v1", "true");
    localStorage.setItem("lunarquest_eula_accepted_timestamp", new Date().toISOString());
    localStorage.setItem("lunarquest_onboarding_completed", "true");
    invoke("save_onboarding_accepted", { accepted: true }).catch(() => undefined);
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
