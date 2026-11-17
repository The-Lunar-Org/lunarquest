// LunarQuest Chrome Companion — Zero-Effort Background Video Quest Completer
// Runs natively in the MAIN world via Manifest V3 (zero CSP violations, zero inline scripts)

(function () {
  'use strict';

  // Spoof document visibility & focus so Discord never pauses background video quests
  try {
    Object.defineProperty(document, 'hidden', {
      get: () => false,
      configurable: true,
    });
    Object.defineProperty(document, 'visibilityState', {
      get: () => 'visible',
      configurable: true,
    });
    Object.defineProperty(document, 'webkitHidden', {
      get: () => false,
      configurable: true,
    });
    Object.defineProperty(document, 'webkitVisibilityState', {
      get: () => 'visible',
      configurable: true,
    });
    document.hasFocus = () => true;
  } catch (e) {
    // Non-fatal if properties are already defined or frozen
  }

  // Intercept visibilitychange and blur events before Discord's handlers receive them
  const stopEvent = (e) => {
    e.stopImmediatePropagation();
  };

  window.addEventListener('visibilitychange', stopEvent, true);
  window.addEventListener('blur', stopEvent, true);
  document.addEventListener('visibilitychange', stopEvent, true);

  // Maintain muted 1.0x playback for all video quest elements
  function maintainPlayback() {
    const videos = document.querySelectorAll('video');
    videos.forEach((v) => {
      v.muted = true;
      if (v.playbackRate !== 1.0) {
        v.playbackRate = 1.0;
      }
      if (v.paused) {
        v.play().catch(() => {});
      }
    });
  }

  // Poll regularly & observe DOM mutations for dynamically inserted video players
  setInterval(maintainPlayback, 1000);

  function setupObserver() {
    if (!document.documentElement) {
      document.addEventListener('DOMContentLoaded', setupObserver, { once: true });
      return;
    }
    const observer = new MutationObserver(maintainPlayback);
    observer.observe(document.documentElement, { childList: true, subtree: true });
  }
  setupObserver();

  // Floating notification badge (only in top-level window)
  let bannerShown = false;
  function showBanner() {
    if (bannerShown || window.self !== window.top || !document.body) return;
    const videos = document.querySelectorAll('video');
    if (videos.length === 0) return;

    bannerShown = true;
    const banner = document.createElement('div');
    banner.id = 'lunarquest-pill';
    banner.style.cssText =
      'position:fixed;top:16px;right:16px;z-index:9999999;background:rgba(15,23,42,0.95);border:1px solid rgba(56,189,248,0.4);color:#f8fafc;padding:10px 14px;border-radius:12px;font-family:-apple-system,BlinkMacSystemFont,"Segoe UI",Roboto,sans-serif;font-size:12px;display:flex;align-items:center;gap:8px;box-shadow:0 10px 25px -5px rgba(0,0,0,0.5);backdrop-filter:blur(8px);pointer-events:none;transition:opacity 0.5s ease;';
    banner.innerHTML =
      '<span style="color:#38bdf8;font-size:16px;">🌙</span><div><strong style="color:#ffffff;">LunarQuest Active</strong> &bull; <span style="color:#38bdf8;">Background Mode</span><br><span style="color:#94a3b8;font-size:11px;">Muted &bull; Real-time Pacing &bull; Zero 400 Errors</span></div>';
    document.body.appendChild(banner);

    setTimeout(() => {
      banner.style.opacity = '0';
      setTimeout(() => banner.remove(), 600);
    }, 8000);
  }

  setInterval(showBanner, 2000);
  console.log(
    '%c[LunarQuest]%c Background Video Companion initialized. Tab-focus spoofing active (MAIN world).',
    'color:#38bdf8;font-weight:bold;',
    'color:#22c55e;'
  );
})();
