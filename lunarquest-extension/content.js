// LunarQuest Chrome Companion — Zero-Effort Background Video Quest Completer
// Runs in the MAIN world (Chrome Manifest V3) with zero CSP violations.
// Features 9-layer anti-away shield, non-looping end detection & auto-claim.

(function () {
  'use strict';

  console.log('%c[LunarQuest]%c Shielding Discord Video Quest...', 'color:#38bdf8;font-weight:bold;', 'color:#22c55e;');

  let questCompleted = false;
  let rewardClaimed = false;

  // =========================================================================
  // LAYER 1: Prevent Discord from attaching blur & visibilitychange listeners
  // =========================================================================
  const blockedEvents = new Set(['visibilitychange', 'blur', 'focusout', 'pagehide']);
  const origAddEventListener = EventTarget.prototype.addEventListener;

  EventTarget.prototype.addEventListener = function (type, listener, options) {
    if ((this === window || this === document) && blockedEvents.has(type)) {
      return;
    }
    return origAddEventListener.call(this, type, listener, options);
  };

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

  const stopEvent = (e) => e.stopImmediatePropagation();
  window.addEventListener('visibilitychange', stopEvent, true);
  window.addEventListener('blur', stopEvent, true);
  document.addEventListener('visibilitychange', stopEvent, true);
  document.addEventListener('blur', stopEvent, true);

  // =========================================================================
  // LAYER 3: Spoof IntersectionObserver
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
  // LAYER 4: Block Programmatic Video Pauses When Away
  // =========================================================================
  let isUserClicking = false;
  document.addEventListener(
    'click',
    () => {
      isUserClicking = true;
      setTimeout(() => {
        isUserClicking = false;
      }, 350);
    },
    true
  );

  const origPause = HTMLMediaElement.prototype.pause;
  HTMLMediaElement.prototype.pause = function () {
    // Only block pause if quest video is in-flight and NOT completed
    if (!isUserClicking && !questCompleted && location.href.includes('discord.com')) {
      console.log('[LunarQuest] Blocked Discord away-pause on video element.');
      return Promise.resolve();
    }
    return origPause.apply(this, arguments);
  };

  // =========================================================================
  // LAYER 5: Intercept DOM 'pause' Events from Reaching Discord React State
  // =========================================================================
  document.addEventListener(
    'pause',
    (e) => {
      if (e.target instanceof HTMLMediaElement && !isUserClicking && !questCompleted) {
        e.stopImmediatePropagation();
        e.target.play().catch(() => {});
      }
    },
    true
  );

  // =========================================================================
  // LAYER 6: Hijack Discord's Internal IdleStore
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

  setInterval(patchDiscordIdleStore, 2000);

  // =========================================================================
  // LAYER 7: Continuous Synthetic User Activity Heartbeat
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
  // LAYER 8: Auto-Claim Reward When Video Ends
  // =========================================================================
  function tryAutoClaim() {
    if (rewardClaimed) return;

    const buttons = document.querySelectorAll('button, [role="button"]');
    for (let i = 0; i < buttons.length; i++) {
      const btn = buttons[i];
      const text = (btn.textContent || '').trim().toLowerCase();
      if (text.includes('claim reward') || text === 'claim') {
        const isDisabled =
          btn.disabled ||
          btn.getAttribute('aria-disabled') === 'true' ||
          btn.classList.contains('disabled');

        if (!isDisabled) {
          rewardClaimed = true;
          console.log('%c[LunarQuest]%c Video completed! Auto-clicking Claim Reward...', 'color:#38bdf8;font-weight:bold;', 'color:#22c55e;');
          btn.click();
          showNotification(
            'Quest Finished & Claimed! 🎉',
            'If Discord shows a human verification puzzle, please complete it on screen.'
          );
          return;
        }
      }
    }
  }

  // =========================================================================
  // LAYER 9: Active Video Playback Keep-Alive (Does NOT loop when finished)
  // =========================================================================
  function maintainPlayback() {
    const videos = document.querySelectorAll('video');
    videos.forEach((v) => {
      // If a new video started, reset completion flags
      if (v.currentTime < 2 && !v.ended && questCompleted) {
        questCompleted = false;
        rewardClaimed = false;
      }

      // Detect if video has finished playing
      const isFinished = v.ended || (v.duration > 0 && v.currentTime >= v.duration - 0.5);

      if (isFinished) {
        questCompleted = true;
        // Video has finished: DO NOT restart or replay!
        tryAutoClaim();
        return;
      }

      // While video is still in progress:
      v.muted = true;
      if (v.playbackRate !== 1.0) {
        v.playbackRate = 1.0;
      }
      if (v.paused && !questCompleted) {
        v.play().catch(() => {});
      }
    });

    // If away overlay ever appears, auto-dismiss and resume
    if (!questCompleted) {
      const allElements = document.querySelectorAll('div, p, span, h2, h3, button');
      for (let i = 0; i < allElements.length; i++) {
        const el = allElements[i];
        const text = el.textContent || '';
        if (
          text.includes('while you are away') ||
          text.includes('Resume to continue progress')
        ) {
          el.style.display = 'none';
          if (el.parentElement) {
            el.parentElement.style.display = 'none';
          }
          const video = document.querySelector('video');
          if (video && !video.ended) {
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
    } else {
      // Video completed, keep trying to claim until button clicked
      tryAutoClaim();
    }
  }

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
  // LAYER 10: On-Screen Status Notification Toast
  // =========================================================================
  function showNotification(title, subtitle) {
    if (window.self !== window.top || !document.body) return;

    const existing = document.getElementById('lunarquest-pill');
    if (existing) existing.remove();

    const banner = document.createElement('div');
    banner.id = 'lunarquest-pill';
    banner.style.cssText =
      'position:fixed;top:16px;right:16px;z-index:9999999;background:rgba(15,23,42,0.96);border:1px solid rgba(56,189,248,0.5);color:#f8fafc;padding:12px 16px;border-radius:12px;font-family:-apple-system,BlinkMacSystemFont,"Segoe UI",Roboto,sans-serif;font-size:12px;display:flex;align-items:center;gap:10px;box-shadow:0 12px 30px -5px rgba(0,0,0,0.6);backdrop-filter:blur(10px);pointer-events:none;transition:opacity 0.5s ease;max-width:360px;';
    banner.innerHTML = `<span style="color:#38bdf8;font-size:18px;">🌙</span><div><strong style="color:#ffffff;">${title}</strong><br><span style="color:#94a3b8;font-size:11px;">${subtitle}</span></div>`;
    document.body.appendChild(banner);

    setTimeout(() => {
      banner.style.opacity = '0';
      setTimeout(() => banner.remove(), 600);
    }, 7000);
  }

  let welcomeBannerShown = false;
  function showWelcomeBanner() {
    if (welcomeBannerShown || window.self !== window.top || !document.body) return;
    const videos = document.querySelectorAll('video');
    if (videos.length === 0) return;

    welcomeBannerShown = true;
    showNotification(
      'LunarQuest Active • Background Mode',
      'Muted &bull; Real-time 1.0x &bull; Auto-Claim on Finish'
    );
  }

  setInterval(showWelcomeBanner, 1500);
})();
