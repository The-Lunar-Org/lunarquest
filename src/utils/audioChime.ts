import { invoke } from "@tauri-apps/api/core";

/**
 * Synthesizes a crisp, pleasant Apple/Discord-style quest completion chime
 * using the Web Audio API. Zero external asset dependencies, zero CORS errors.
 */
class QuestAudioEngine {
  private audioCtx: AudioContext | null = null;
  private soundEnabled: boolean = true;

  constructor() {
    const saved = localStorage.getItem("lunarquest_sound_enabled");
    if (saved !== null) {
      this.soundEnabled = saved === "true";
    }
  }

  private getContext(): AudioContext | null {
    if (typeof window === "undefined") return null;
    if (!this.audioCtx) {
      const AudioCtxClass =
        window.AudioContext ??
        (window as typeof window & { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
      if (AudioCtxClass) {
        this.audioCtx = new AudioCtxClass();
      }
    }
    if (this.audioCtx && this.audioCtx.state === "suspended") {
      this.audioCtx.resume().catch(() => {});
    }
    return this.audioCtx;
  }

  public isEnabled(): boolean {
    return this.soundEnabled;
  }

  public setEnabled(enabled: boolean) {
    this.soundEnabled = enabled;
    localStorage.setItem("lunarquest_sound_enabled", enabled ? "true" : "false");
  }

  public toggle(): boolean {
    this.setEnabled(!this.soundEnabled);
    if (this.soundEnabled) {
      this.playClaimChime();
    }
    return this.soundEnabled;
  }

  /**
   * Plays the signature LunarQuest Claim Chime:
   * An elegant 4-note ascending chord progression (C5 -> E5 -> G5 -> C6)
   * with smooth exponential decay, rich harmonics, and an angelic ring.
   */
  public playClaimChime() {
    if (!this.soundEnabled) return;
    // When the WebView is hidden/minimized in the background, macOS/Windows suspend AudioContext
    // so Web Audio won't fire until the window is reopened. Play a native OS chime instead.
    if (typeof document !== "undefined" && document.hidden) {
      invoke("play_completion_chime").catch(() => {});
      return;
    }
    const ctx = this.getContext();
    if (!ctx || ctx.state !== "running") {
      invoke("play_completion_chime").catch(() => {});
      return;
    }

    const now = ctx.currentTime;
    // Frequencies: C5, E5, G5, C6 (harmonic triumphant chime)
    const notes = [
      { freq: 523.25, time: 0.00, duration: 0.70, gain: 0.22 },
      { freq: 659.25, time: 0.08, duration: 0.75, gain: 0.20 },
      { freq: 783.99, time: 0.16, duration: 0.85, gain: 0.22 },
      { freq: 1046.50, time: 0.24, duration: 1.20, gain: 0.28 },
    ];

    notes.forEach(({ freq, time, duration, gain }) => {
      const osc = ctx.createOscillator();
      const gainNode = ctx.createGain();

      osc.type = "sine";
      osc.frequency.setValueAtTime(freq, now + time);

      // Attack & exponential decay
      gainNode.gain.setValueAtTime(0.001, now + time);
      gainNode.gain.exponentialRampToValueAtTime(gain, now + time + 0.02);
      gainNode.gain.exponentialRampToValueAtTime(0.0001, now + time + duration);

      osc.connect(gainNode);
      gainNode.connect(ctx.destination);

      osc.start(now + time);
      osc.stop(now + time + duration);

      // Subtle upper harmonic shimmer
      const shimmer = ctx.createOscillator();
      const shimmerGain = ctx.createGain();
      shimmer.type = "triangle";
      shimmer.frequency.setValueAtTime(freq * 2, now + time);
      shimmerGain.gain.setValueAtTime(0.001, now + time);
      shimmerGain.gain.exponentialRampToValueAtTime(gain * 0.15, now + time + 0.015);
      shimmerGain.gain.exponentialRampToValueAtTime(0.0001, now + time + duration * 0.6);

      shimmer.connect(shimmerGain);
      shimmerGain.connect(ctx.destination);

      shimmer.start(now + time);
      shimmer.stop(now + time + duration * 0.6);
    });
  }
}

export const questAudio = new QuestAudioEngine();
