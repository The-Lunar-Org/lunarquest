// LunarQuest Chrome Companion — Zero-Effort Background Video Quest Completer
// Monochrome Minimalist Edition (Chrome Manifest V3)
// Features 9-layer anti-away defense, non-looping end detection & auto-claim.

(function () {
  'use strict';

  console.log(
    '%c[LUNARQUEST]%c Minimal Monochrome Shield Engaged.',
    'background:#000000;color:#ffffff;font-weight:700;padding:2px 6px;border-radius:4px;border:1px solid #333333;',
    'color:#a1a1aa;'
  );

  let questCompleted = false;
  let rewardClaimed = false;

  // =========================================================================
  // LAYER 1: Prevent Discord from attaching blur, visibility & unload listeners
  // Dropping 'unload' resolves the Chrome "Permissions policy violation: unload" error!
  // =========================================================================
  const blockedEvents = new Set([
    'visibilitychange',
    'blur',
    'focusout',
    'pagehide',
    'unload',
    'beforeunload',
  ]);
  const origAddEventListener = EventTarget.prototype.addEventListener;

  EventTarget.prototype.addEventListener = function (type, listener, options) {
    if (blockedEvents.has(type)) {
      // Drop unload events to silence Chrome's Permissions-Policy warning
      if (type === 'unload' || type === 'beforeunload') {
        return;
      }
      // Drop visibility / blur listeners so Discord's away detection never registers
      if (this === window || this === document) {
        return;
      }
    }
    return origAddEventListener.call(this, type, listener, options);
  };

  try {
    Object.defineProperty(window, 'onblur', {
      get: () => null,
      set: () => {},
      configurable: true,
    });
    Object.defineProperty(window, 'onunload', {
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
    if (!isUserClicking && !questCompleted && location.href.includes('discord.com')) {
      console.log('[LUNARQUEST] Blocked away-pause call on video.');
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
          console.log('[LUNARQUEST] Video complete. Auto-claiming reward...');
          btn.click();
          showMonochromeToast(
            'QUEST COMPLETED & CLAIMED',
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
        tryAutoClaim();
        return;
      }

      // While video is playing:
      v.muted = true;
      if (v.playbackRate !== 1.0) {
        v.playbackRate = 1.0;
      }
      if (v.paused && !questCompleted) {
        v.play().catch(() => {});
      }
    });

    // Auto-dismiss away overlay if present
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
  // LAYER 10: Black & White Minimal Premium Toast
  // =========================================================================
  function showMonochromeToast(title, subtitle) {
    if (window.self !== window.top || !document.body) return;

    const existing = document.getElementById('lunarquest-pill');
    if (existing) existing.remove();

    const banner = document.createElement('div');
    banner.id = 'lunarquest-pill';
    banner.style.cssText =
      'position:fixed;top:20px;right:20px;z-index:99999999;background:#000000;border:1px solid rgba(255,255,255,0.18);color:#ffffff;padding:12px 18px;border-radius:14px;font-family:-apple-system,BlinkMacSystemFont,"SF Pro Display","Segoe UI",Roboto,sans-serif;font-size:12px;display:flex;align-items:center;gap:12px;box-shadow:0 16px 40px rgba(0,0,0,0.8),0 0 1px rgba(255,255,255,0.3);backdrop-filter:blur(16px);pointer-events:none;transition:all 0.5s cubic-bezier(0.16,1,0.3,1);max-width:340px;';
    banner.innerHTML = `
      <div style="width:24px;height:24px;border-radius:6px;background:#18181b;border:1px solid rgba(255,255,255,0.15);display:flex;align-items:center;justify-content:center;font-size:12px;color:#ffffff;shrink-0;">☾</div>
      <div>
        <div style="font-weight:600;font-size:12px;letter-spacing:-0.01em;color:#ffffff;">${title}</div>
        <div style="font-size:10px;font-family:ui-monospace,monospace;color:#a1a1aa;margin-top:2px;">${subtitle}</div>
      </div>
    `;
    document.body.appendChild(banner);

    setTimeout(() => {
      banner.style.opacity = '0';
      banner.style.transform = 'translateY(-6px)';
      setTimeout(() => banner.remove(), 600);
    }, 7000);
  }

  let welcomeBannerShown = false;
  function showWelcomeBanner() {
    if (welcomeBannerShown || window.self !== window.top || !document.body) return;
    const videos = document.querySelectorAll('video');
    if (videos.length === 0) return;

    welcomeBannerShown = true;
    showMonochromeToast(
      'LUNARQUEST ACTIVE',
      'MUTED · REALTIME 1.0x · AUTO-CLAIM'
    );
  }

  setInterval(showWelcomeBanner, 1500);
})();
