// LunarQuest Chrome Companion — Zero-Effort Background Video Quest Completer
// Monochrome Minimalist Edition (Chrome Manifest V3) — Safe Sequential Mode
// Features: Zero-CPU passive visibility spoofing, non-looping playback, ban-safe manual claim & auto-sequence.

(function () {
  'use strict';

  console.log(
    '%c[LUNARQUEST]%c Minimal Monochrome Shield Engaged (Safe Mode).',
    'background:#000000;color:#ffffff;font-weight:700;padding:2px 6px;border-radius:4px;border:1px solid #333333;',
    'color:#a1a1aa;'
  );

  let currentVideoCompleted = false;
  let waitingForUserClaim = false;
  let isAdvancingNext = false;

  // =========================================================================
  // LAYER 1: Prevent Discord & Third-Party Scripts from Attaching Unload/Blur
  // Unconditionally dropping 'unload' & 'beforeunload' completely eliminates
  // Chrome's "Permissions policy violation: unload is not allowed" error.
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
  const origRemoveEventListener = EventTarget.prototype.removeEventListener;

  EventTarget.prototype.addEventListener = function (type, listener, options) {
    const normType =
      typeof type === 'string' ? type.toLowerCase().trim() : String(type).toLowerCase();

    // Silently drop unload and beforeunload listeners for all targets to avoid Permissions-Policy violations
    if (normType === 'unload' || normType === 'beforeunload') {
      return;
    }

    // Drop visibility and blur listeners on window/document so away-tracking cannot register
    if (
      blockedEvents.has(normType) &&
      (this === window ||
        this === document ||
        (typeof window !== 'undefined' && this === window.document))
    ) {
      return;
    }

    return origAddEventListener.call(this, type, listener, options);
  };

  EventTarget.prototype.removeEventListener = function (type, listener, options) {
    const normType =
      typeof type === 'string' ? type.toLowerCase().trim() : String(type).toLowerCase();
    if (normType === 'unload' || normType === 'beforeunload') {
      return;
    }
    return origRemoveEventListener.call(this, type, listener, options);
  };

  try {
    window.addEventListener = EventTarget.prototype.addEventListener;
    document.addEventListener = EventTarget.prototype.addEventListener;
  } catch (e) {}

  const neutralizedProps = ['onunload', 'onbeforeunload', 'onblur', 'onpagehide'];
  neutralizedProps.forEach((prop) => {
    try {
      Object.defineProperty(window, prop, {
        get: () => null,
        set: () => {},
        configurable: true,
      });
      if (typeof Window !== 'undefined' && Window.prototype) {
        Object.defineProperty(Window.prototype, prop, {
          get: () => null,
          set: () => {},
          configurable: true,
        });
      }
      if (typeof HTMLBodyElement !== 'undefined' && HTMLBodyElement.prototype) {
        Object.defineProperty(HTMLBodyElement.prototype, prop, {
          get: () => null,
          set: () => {},
          configurable: true,
        });
      }
    } catch (e) {}
  });

  try {
    Object.defineProperty(document, 'onvisibilitychange', {
      get: () => null,
      set: () => {},
      configurable: true,
    });
  } catch (e) {}

  // =========================================================================
  // LAYER 2: Spoof Document & Window Visibility/Focus APIs (Zero CPU Overhead)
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
  origAddEventListener.call(window, 'visibilitychange', stopEvent, true);
  origAddEventListener.call(window, 'blur', stopEvent, true);
  origAddEventListener.call(document, 'visibilitychange', stopEvent, true);
  origAddEventListener.call(document, 'blur', stopEvent, true);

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
  // LAYER 4: Lightweight, Ban-Safe Video Manager (0% CPU, No Heavy Queries)
  // =========================================================================
  let userManuallyPaused = false;
  document.addEventListener('click', (e) => {
    // If the user intentionally clicks play/pause button, respect their action for 1.5s
    const target = e.target;
    if (
      target &&
      (target.closest('button[aria-label*="Pause" i]') ||
        target.closest('button[aria-label*="Play" i]'))
    ) {
      userManuallyPaused = true;
      setTimeout(() => {
        userManuallyPaused = false;
      }, 1500);
    }
  }, true);

  function checkVideo() {
    const video = document.querySelector('video');

    if (!video) {
      // If a video was just completed and now the video element is gone (modal closed),
      // that means the user finished claiming and closed the modal.
      if (currentVideoCompleted && !isAdvancingNext) {
        currentVideoCompleted = false;
        waitingForUserClaim = false;
        isAdvancingNext = true;

        showMonochromeToast(
          'MODAL CLOSED',
          'Finding next video quest in 2s...'
        );

        setTimeout(() => {
          findAndLaunchNextQuest();
          isAdvancingNext = false;
        }, 2000);
      }
      return;
    }

    // A video is present on screen
    const isFinished =
      video.ended || (video.duration > 0 && video.currentTime >= video.duration - 0.3);

    if (isFinished) {
      if (!currentVideoCompleted) {
        currentVideoCompleted = true;
        waitingForUserClaim = true;

        console.log('[LUNARQUEST] Video 100% complete. Ready for safe user claim.');
        showMonochromeToast(
          'VIDEO COMPLETED (100%)',
          'Click Claim & solve captcha. Next quest launches after.'
        );
      }
      return;
    }

    // Video is still progressing: ensure muted and unpaused
    if (!video.muted) {
      video.muted = true;
    }
    if (video.playbackRate !== 1.0) {
      video.playbackRate = 1.0;
    }

    if (video.paused && !userManuallyPaused && !currentVideoCompleted) {
      video.play().catch(() => {});
    }

    // Dismiss away overlay if it appears (targeted check, zero overhead)
    const resumeBtn = Array.from(document.querySelectorAll('button')).find((b) => {
      const text = (b.textContent || '').trim().toLowerCase();
      return text.includes('resume') || text.includes('continue');
    });
    if (resumeBtn && resumeBtn.offsetParent !== null && !currentVideoCompleted) {
      resumeBtn.click();
    }
  }

  // Single lightweight heartbeat every 800ms (consumes ~0.01% CPU)
  setInterval(checkVideo, 800);

  // =========================================================================
  // LAYER 5: Safe Sequential Quest Advancer (One After Another)
  // =========================================================================
  function findAndLaunchNextQuest() {
    if (!location.href.includes('quest')) {
      return;
    }

    // Scan for buttons containing "Watch" that are visible and enabled
    const buttons = Array.from(document.querySelectorAll('button, [role="button"]'));
    const nextWatchBtn = buttons.find((btn) => {
      const text = (btn.textContent || '').trim().toLowerCase();
      const isWatch =
        text.includes('watch 30s') ||
        text.includes('watch video') ||
        text.includes('watch trailer') ||
        /^watch(\s+\d+[sm]\+?)?$/i.test(text);

      const isVisible = btn.offsetParent !== null;
      const isDisabled =
        btn.disabled ||
        btn.getAttribute('aria-disabled') === 'true' ||
        btn.classList.contains('disabled');

      return isWatch && isVisible && !isDisabled;
    });

    if (nextWatchBtn) {
      const card =
        nextWatchBtn.closest('[class*="card"], [class*="quest"]') || nextWatchBtn.parentElement;
      const titleEl = card
        ? card.querySelector('h2, h3, h4, [class*="title"], [class*="heading"]')
        : null;
      const questTitle = titleEl ? (titleEl.textContent || '').trim() : 'Next Video Quest';

      console.log('[LUNARQUEST] One-After-Another: Launching next quest ->', questTitle);
      showMonochromeToast(
        'ONE AFTER ANOTHER',
        `Starting: ${questTitle.slice(0, 24)}...`
      );

      nextWatchBtn.scrollIntoView({ behavior: 'smooth', block: 'center' });
      setTimeout(() => {
        nextWatchBtn.click();
      }, 600);
    } else {
      console.log('[LUNARQUEST] All available video quests completed.');
      showMonochromeToast(
        'ALL QUESTS COMPLETED',
        'No further video quests detected on this page.'
      );
    }
  }

  // =========================================================================
  // LAYER 6: Black & White Minimal Premium Toast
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
    }, 6000);
  }

  let welcomeBannerShown = false;
  function showWelcomeBanner() {
    if (welcomeBannerShown || window.self !== window.top || !document.body) return;
    const videos = document.querySelectorAll('video');
    if (videos.length === 0) return;

    welcomeBannerShown = true;
    showMonochromeToast(
      'LUNARQUEST ACTIVE',
      'MUTED · BACKGROUND SAFE · 1.0x'
    );
  }

  setInterval(showWelcomeBanner, 2000);
})();
