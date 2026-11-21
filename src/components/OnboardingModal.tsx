import React, { useEffect, useRef, useState } from "react";
import {
  AlertTriangle,
  ArrowLeft,
  ArrowRight,
  CheckCircle2,
  Download,
  Heart,
  Info,
  Play,
  Puzzle,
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
import { ONBOARDING_POLICY_VERSION } from "../data/policy";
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
  // Resolved from the backend on open; never inferred from a previous app version.
  const [hasPreviouslyAccepted, setHasPreviouslyAccepted] = useState(false);
  const [agreeTosRisk, setAgreeTosRisk] = useState(false);
  const [agreeEula, setAgreeEula] = useState(false);
  const [agreePrivacy, setAgreePrivacy] = useState(false);
  const [agreeAge, setAgreeAge] = useState(false);
  const [agreeDisclaimer, setAgreeDisclaimer] = useState(false);
  const [handle, setHandle] = useState(() => getMachineUsername());
  const [optInLeaderboard, setOptInLeaderboard] = useState(() => isLeaderboardOptedIn());
  // Snapshot the values the wizard opened with. On acceptance we only write a value the user
  // actually changed, so a policy re-consent can never clobber an existing handle or opt-in.
  const initialHandle = useRef(handle);
  const initialOptIn = useRef(optInLeaderboard);

  useEffect(() => {
    if (!isOpen) return;
    setCurrentStep(0);
    const currentHandle = getMachineUsername();
    const currentOptIn = isLeaderboardOptedIn();
    initialHandle.current = currentHandle;
    initialOptIn.current = currentOptIn;
    setHandle(currentHandle);
    setOptInLeaderboard(currentOptIn);
    invoke<boolean>("check_onboarding_accepted")
      .then((accepted) => {
        // Backend acceptance is keyed to the static policy version and is authoritative. Local
        // flags are only a fallback when the command itself is unavailable.
        setHasPreviouslyAccepted(accepted);
        if (accepted) {
          setAgreeTosRisk(true);
          setAgreeEula(true);
          setAgreePrivacy(true);
          setAgreeAge(true);
          setAgreeDisclaimer(true);
        }
      })
      .catch(() => {
        const accepted =
          localStorage.getItem("lunarquest_eula_accepted_v1") === "true" &&
          localStorage.getItem("lunarquest_tos_risk_accepted_v1") === "true" &&
          localStorage.getItem("lunarquest_privacy_accepted_v1") === "true" &&
          localStorage.getItem("lunarquest_age_eligible_v1") === "true";
        setHasPreviouslyAccepted(accepted);
        if (accepted) {
          setAgreeTosRisk(true);
          setAgreeEula(true);
          setAgreePrivacy(true);
          setAgreeAge(true);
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
      title: "Discord ToS & Account Risk Notice",
      subtitle: "Required disclosure — read carefully before continuing",
      icon: AlertTriangle,
      content: (
        <div className="space-y-3">
          <div className="rounded-[var(--control-radius)] border border-[var(--border-strong)] bg-[var(--surface-sunken)] p-3">
            <div className="flex gap-2">
              <AlertTriangle className="h-4 w-4 shrink-0 text-[var(--text-primary)] mt-0.5" />
              <div className="space-y-2 text-[10px] leading-relaxed text-[var(--text-secondary)]">
                <p>
                  <strong className="text-[var(--text-primary)]">Violation of Discord Terms of Service</strong>
                  <br />
                  Completing Discord Quests without downloading and running the official game client is inconsistent with Discord's Terms of Service and Quests Community Guidelines.
                </p>
                <p>
                  <strong className="text-[var(--text-primary)]">Risk of Quest Suspension</strong>
                  <br />
                  If Discord's automated detection identifies simulated activity, your quest access or ability to earn quest rewards may be temporarily suspended for a few weeks.
                </p>
                <p>
                  <strong className="text-[var(--text-primary)]">Maximum Safety — No Absolute Guarantee</strong>
                  <br />
                  LunarQuest implements maximum available technical safety safeguards. However,{" "}
                  <strong>neither we nor anyone else can promise your account is 100% safe.</strong>{" "}
                  Your account's safety ultimately depends on Discord and its legal and trust &amp; safety team.
                </p>
              </div>
            </div>
          </div>

          <label className="flex cursor-pointer items-start gap-2 border-t border-[var(--border-subtle)] pt-2.5">
            <input
              type="checkbox"
              checked={agreeTosRisk}
              onChange={(e) => setAgreeTosRisk(e.target.checked)}
              className="ui-check mt-0.5"
            />
            <span className="text-[9.5px] leading-4 text-[var(--text-secondary)]">
              I understand that completing quests without downloading the game violates Discord's ToS,
              my quest access might be suspended for a few weeks, and that neither LunarQuest nor anyone
              else can guarantee my account's 100% safety.
            </span>
          </label>
        </div>
      ),
    },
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

          <div className="grid grid-cols-3 gap-1.5">
            {[
              { icon: Download, label: "Export", detail: "Bundled extension" },
              { icon: Puzzle, label: "Load", detail: "chrome://extensions" },
              { icon: Play, label: "Watch", detail: "Quest runs 1.0×" },
            ].map((item, index) => (
              <div
                key={item.label}
                className="rounded-[var(--control-radius)] border border-[var(--border-subtle)] bg-[var(--surface-sunken)] p-2"
              >
                <div className="flex items-center justify-between gap-1">
                  <item.icon className="h-3 w-3 text-[var(--text-secondary)]" />
                  <span className="font-mono text-[7px] tabular-nums text-[var(--text-tertiary)]">
                    {String(index + 1).padStart(2, "0")}
                  </span>
                </div>
                <div className="mt-1 text-[9px] font-medium text-[var(--text-primary)]">{item.label}</div>
                <div className="mt-0.5 font-mono text-[7px] leading-3 text-[var(--text-tertiary)]">{item.detail}</div>
              </div>
            ))}
          </div>
          <p className="font-mono text-[8px] leading-4 text-[var(--text-tertiary)]">
            Full visual walkthrough: Setup guide in the sidebar.
          </p>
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
                checked={agreePrivacy}
                onChange={(event) => setAgreePrivacy(event.target.checked)}
                className="ui-check mt-0.5"
              />
              <span className="text-[9.5px] leading-4 text-[var(--text-secondary)]">
                I have read the{" "}
                <button
                  type="button"
                  onClick={() => onOpenLegal?.()}
                  className="font-medium text-[var(--text-primary)] underline underline-offset-2"
                >
                  Privacy Policy
                </button>{" "}
                and understand that leaderboard participation is off until I enable it.
              </span>
            </label>
            <label className="flex cursor-pointer items-start gap-2">
              <input
                type="checkbox"
                checked={agreeAge}
                onChange={(event) => setAgreeAge(event.target.checked)}
                className="ui-check mt-0.5"
              />
              <span className="text-[9.5px] leading-4 text-[var(--text-secondary)]">
                I am at least 13 years old, or the minimum digital-consent age in my jurisdiction,
                and I have parent or guardian consent if I am a minor.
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
            <p className="font-mono text-[8px] leading-3 text-[var(--text-tertiary)]">
              Consent record: policy v{ONBOARDING_POLICY_VERSION} · patch releases do not re-prompt.
            </p>
          </div>
        </div>
      ),
    },
  ];

  const isFirstStep = currentStep === 0;
  const isLastStep = currentStep === steps.length - 1;
  const canProceed = isFirstStep
    ? agreeTosRisk
    : !isLastStep || (agreeEula && agreePrivacy && agreeAge && agreeDisclaimer);
  const StepIcon = steps[currentStep].icon;

  const handleNext = async () => {
    if (isFirstStep && !agreeTosRisk) return;
    if (!isLastStep) {
      setCurrentStep(currentStep + 1);
      return;
    }
    if (!agreeEula || !agreePrivacy || !agreeAge || !agreeDisclaimer || !agreeTosRisk) return;

    const typedHandle = handle.trim().toLowerCase() || initialHandle.current || getMachineUsername();
    const handleChanged = typedHandle !== initialHandle.current;
    const optInChanged = optInLeaderboard !== initialOptIn.current;

    // Read the persisted record first so a policy re-consent never clobbers an existing machine
    // handle or leaderboard preference the user did not touch in this visit.
    const current = await invoke<any>("get_app_settings").catch(() => null);
    const existingHandle =
      typeof current?.machineUsername === "string" ? current.machineUsername.trim() : "";
    const finalHandle = handleChanged ? typedHandle : existingHandle || typedHandle;
    const finalOptIn =
      optInChanged || typeof current?.leaderboardOptIn !== "boolean"
        ? optInLeaderboard
        : current.leaderboardOptIn;

    setMachineUsername(finalHandle);
    setLeaderboardOptIn(finalOptIn, finalHandle);

    const acceptedAt = new Date().toISOString();
    localStorage.setItem("lunarquest_eula_accepted_v1", "true");
    localStorage.setItem("lunarquest_eula_accepted_timestamp", acceptedAt);
    localStorage.setItem("lunarquest_tos_risk_accepted_v1", "true");
    localStorage.setItem("lunarquest_tos_risk_accepted_timestamp", acceptedAt);
    localStorage.setItem("lunarquest_privacy_accepted_v1", "true");
    localStorage.setItem("lunarquest_privacy_accepted_timestamp", acceptedAt);
    localStorage.setItem("lunarquest_age_eligible_v1", "true");
    localStorage.setItem("lunarquest_policy_version", ONBOARDING_POLICY_VERSION);
    localStorage.setItem("lunarquest_onboarding_completed", "true");
    invoke("save_onboarding_accepted", { accepted: true }).catch(() => undefined);
    if (current) {
      invoke("save_app_settings", {
        settings: {
          ...current,
          onboardingAccepted: true,
          machineUsername: finalHandle,
          leaderboardOptIn: finalOptIn,
        },
      }).catch(() => undefined);
    }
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
                onClick={() => {
                  if (!agreeTosRisk && index > 0) return;
                  setCurrentStep(index);
                }}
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
