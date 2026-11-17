// LunarQuest Chrome Companion — Zero-Effort Background Video Quest Completer
// Runs in the MAIN world (Chrome Manifest V3) with zero CSP violations.
// Features 5-layer anti-detection shield against Discord video quest away-pauses.

(function () {
  'use strict';

  console.log('%c[LunarQuest]%c Shielding Discord Video Quest...', 'color:#38bdf8;font-weight:bold;', 'color:#22c55e;');

  // =========================================================================
  // LAYER 1: Prevent Discord from attaching blur & visibilitychange listeners
  // =========================================================================
  const blockedEvents = new Set(['visibilitychange', 'blur', 'focusout', 'pagehide']);
  const origAddEventListener = EventTarget.prototype.addEventListener;
  
  EventTarget.prototype.addEventListener = function (type, listener, options) {
    if ((this === window || this === document) && blockedEvents.has(type)) {
      // Silently drop Discord's blur/visibility listeners so its away-detector never wakes up
      return;
    }
    return origAddEventListener.call(this, type, listener, options);
  };

  // Prevent Discord from setting onblur / onvisibilitychange directly
  try {
    Object.defineProperty(window, 'onblur', {
      get: () => null,
      set: () => {},
      configurable: true,
    });
    Object.defineProperty(document, 'onvisibilitychange', {
      get: () => null,
      set: () => {},
      configurable: true,
    });
  } catch (e) {}

  // =========================================================================
  // LAYER 2: Spoof Document & Window Visibility/Focus APIs
  // =========================================================================
  const defineProp = (obj, prop, getter) => {
    try {
      Object.defineProperty(obj, prop, { get: getter, configurable: true });
    } catch (e) {}
  };

  defineProp(document, 'hidden', () => false);
  defineProp(Document.prototype, 'hidden', () => false);
  defineProp(document, 'visibilityState', () => 'visible');
  defineProp(Document.prototype, 'visibilityState', () => 'visible');
  defineProp(document, 'webkitHidden', () => false);
  defineProp(Document.prototype, 'webkitHidden', () => false);
  defineProp(document, 'webkitVisibilityState', () => 'visible');
  defineProp(Document.prototype, 'webkitVisibilityState', () => 'visible');

  document.hasFocus = () => true;
  Document.prototype.hasFocus = () => true;

  // Intercept any events that slip through
  const stopEvent = (e) => e.stopImmediatePropagation();
  window.addEventListener('visibilitychange', stopEvent, true);
  window.addEventListener('blur', stopEvent, true);
  document.addEventListener('visibilitychange', stopEvent, true);
  document.addEventListener('blur', stopEvent, true);

  // =========================================================================
  // LAYER 3: Spoof IntersectionObserver (Bypass Background Tab Throttling)
  // When Chrome backgrounds a tab, IntersectionObserver reports isIntersecting: false.
  // We force all entries to report visible and fully intersecting.
  // =========================================================================
  if (typeof window.IntersectionObserver !== 'undefined') {
    const OrigIntersectionObserver = window.IntersectionObserver;
    window.IntersectionObserver = function (callback, options) {
      const wrappedCallback = (entries, observer) => {
        const spoofedEntries = entries.map((entry) => {
          return new Proxy(entry, {
            get(target, prop) {
              if (prop === 'isIntersecting') return true;
              if (prop === 'intersectionRatio') return 1.0;
              return Reflect.get(target, prop);
            },
          });
        });
        return callback(spoofedEntries, observer);
      };
      return new OrigIntersectionObserver(wrappedCallback, options);
    };
    window.IntersectionObserver.prototype = OrigIntersectionObserver.prototype;
  }

  // =========================================================================
  // LAYER 4: Block Programmatic Video Pauses Triggered by Away State
  // Allows user manual pauses, but blocks auto-pauses when switching tabs.
  // =========================================================================
  let isUserClicking = false;
  document.addEventListener(
    'click',
    (e) => {
      isUserClicking = true;
      setTimeout(() => {
        isUserClicking = false;
      }, 300);
    },
    true
  );

  const origPause = HTMLMediaElement.prototype.pause;
  HTMLMediaElement.prototype.pause = function () {
    // If Discord tries to auto-pause while user is away (not actively clicking controls):
    if (!isUserClicking && location.href.includes('discord.com')) {
      console.log('[LunarQuest] Blocked Discord away-pause on video element.');
      return Promise.resolve();
    }
    return origPause.apply(this, arguments);
  };

  // =========================================================================
  // LAYER 5: Active Video Keep-Alive & Away-Overlay Auto-Dismiss
  // =========================================================================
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

    // Auto-dismiss and resume if Discord ever displays the "We paused the video" overlay
    const allTextNodes = document.querySelectorAll('div, p, span');
    allTextNodes.forEach((el) => {
      if (
        el.textContent &&
        el.textContent.includes('We paused the video while you are away')
      ) {
        // Find the overlay container and click to resume
        const modalContainer = el.closest('[class*="modal"], [role="dialog"]') || el.parentElement;
        if (modalContainer) {
          // Hide overlay text
          el.style.display = 'none';
        }
        // Force-click video to resume playback
        const video = document.querySelector('video');
        if (video) {
          video.play().catch(() => {});
        }
      }
    });
  }

  // Run maintain loop every 500ms for instant reaction
  setInterval(maintainPlayback, 500);

  function setupObserver() {
    if (!document.documentElement) {
      document.addEventListener('DOMContentLoaded', setupObserver, { once: true });
      return;
    }
    const observer = new MutationObserver(maintainPlayback);
    observer.observe(document.documentElement, { childList: true, subtree: true });
  }
  setupObserver();

  // =========================================================================
  // LAYER 6: Subtle Status Toast in Top-Right
  // =========================================================================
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
      '<span style="color:#38bdf8;font-size:16px;">🌙</span><div><strong style="color:#ffffff;">LunarQuest Active</strong> &bull; <span style="color:#38bdf8;">Away-Shield Engaged</span><br><span style="color:#94a3b8;font-size:11px;">Muted &bull; Real-time 1.0x &bull; Background Mode</span></div>';
    document.body.appendChild(banner);

    setTimeout(() => {
      banner.style.opacity = '0';
      setTimeout(() => banner.remove(), 600);
    }, 8000);
  }

  setInterval(showBanner, 1500);
})();
