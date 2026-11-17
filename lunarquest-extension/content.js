// LunarQuest Chrome Companion — Zero-Effort Background Video Quest Completer
// Runs in the MAIN world (Chrome Manifest V3) with zero CSP violations.
// Features complete 9-layer anti-away, anti-pause, and keep-alive defense.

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
  // Forces all observed elements to report isIntersecting: true.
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
      }, 350);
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
  // LAYER 5: Intercept DOM 'pause' Events from Reaching Discord React State
  // If the browser fires a pause event when not user-clicked, kill it and resume.
  // =========================================================================
  document.addEventListener(
    'pause',
    (e) => {
      if (e.target instanceof HTMLMediaElement && !isUserClicking) {
        e.stopImmediatePropagation();
        console.log('[LunarQuest] Caught video pause event — auto-resuming playback.');
        e.target.play().catch(() => {});
      }
    },
    true
  );

  // =========================================================================
  // LAYER 6: Hijack Discord's Internal IdleStore via Webpack Chunk
  // Forces IdleStore.isIdle() => false, preventing the away state entirely.
  // =========================================================================
  function patchDiscordIdleStore() {
    if (typeof window.webpackChunkdiscord_app === 'undefined') return;
    try {
      let wpRequire;
      window.webpackChunkdiscord_app.push([
        [Symbol()],
        {},
        (r) => {
          wpRequire = r;
        },
      ]);
      window.webpackChunkdiscord_app.pop();

      if (!wpRequire || !wpRequire.c) return;

      for (const id in wpRequire.c) {
        const mod = wpRequire.c[id]?.exports;
        if (!mod) continue;

        const candidates = [mod, mod.default, mod.Z, mod.ZP].filter(Boolean);
        for (const target of candidates) {
          if (typeof target.isIdle === 'function' && typeof target.isAFK === 'function') {
            target.isIdle = () => false;
            target.isAFK = () => false;
            if (typeof target.getIdleSince === 'function') {
              target.getIdleSince = () => null;
            }
          }
        }
      }
    } catch (e) {}
  }

  // Poll for Webpack chunks as Discord loads
  setInterval(patchDiscordIdleStore, 2000);

  // =========================================================================
  // LAYER 7: Continuous Synthetic User Activity Heartbeat
  // Dispatches mouse & focus events so Discord's input monitor stays fresh.
  // =========================================================================
  function dispatchSyntheticActivity() {
    try {
      const mouseEvent = new MouseEvent('mousemove', {
        bubbles: true,
        cancelable: true,
        clientX: Math.floor(Math.random() * 200) + 50,
        clientY: Math.floor(Math.random() * 200) + 50,
      });
      window.dispatchEvent(mouseEvent);
      document.dispatchEvent(mouseEvent);

      window.dispatchEvent(new Event('focus'));
      document.dispatchEvent(new Event('focus'));
    } catch (e) {}
  }

  setInterval(dispatchSyntheticActivity, 1500);

  // =========================================================================
  // LAYER 8: Active Video Playback Keep-Alive & Auto-Dismiss of Away Overlay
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

    // Check for "We paused the video while you are away" modal or text
    const allElements = document.querySelectorAll('div, p, span, h2, h3, button');
    for (let i = 0; i < allElements.length; i++) {
      const el = allElements[i];
      const text = el.textContent || '';
      if (
        text.includes('while you are away') ||
        text.includes('Resume to continue progress')
      ) {
        // Hide the away overlay card immediately
        el.style.display = 'none';
        if (el.parentElement) {
          el.parentElement.style.display = 'none';
        }

        // Trigger resume by clicking video or play button
        const video = document.querySelector('video');
        if (video) {
          video.play().catch(() => {});
          video.click();
        }

        const playBtn = document.querySelector(
          'button[aria-label*="Play" i], [class*="playButton"]'
        );
        if (playBtn) {
          playBtn.click();
        }
        break;
      }
    }
  }

  // Run maintain loop at high frequency (300ms) for instant recovery
  setInterval(maintainPlayback, 300);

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
  // LAYER 9: Subtle Status Toast in Top-Right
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
