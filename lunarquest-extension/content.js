// LunarQuest Companion — Background Video Quest Sequencer
// Manifest V3, MAIN world. Non-invasive: we never override EventTarget/prototype
// methods globally (that broke Discord's own event system). Instead we spoof the
// visibility/focus signals and swallow only the away-detection events in capture
// phase, then drive a small, conservative sequencer.
//
// Flow (auto advance):
//   start a video -> it plays muted at 1.0x -> reaches 100% -> LunarQuest closes
//   the completion card (best-effort claim first) -> starts the next video quest ->
//   repeats -> stops once no further video quests are found.

(function () {
  'use strict';

  const TOAST_ID = 'lunarquest-pill';

  // Only trust messages that originate from a Discord page. The content script is scoped to
  // discord.com in the manifest, but this guards against cross-origin frames posting spoofed
  // config/completion messages.
  const TRUSTED_ORIGIN = /^https:\/\/([a-z0-9-]+\.)*discord\.com$/i;
  function isTrustedOrigin(origin) {
    return typeof origin === 'string' && TRUSTED_ORIGIN.test(origin);
  }

  // ---------------------------------------------------------------------------
  // Config relayed from the isolated-world bridge (chrome.storage -> postMessage).
  // ---------------------------------------------------------------------------
  const config = {
    autoAdvance: true, // after completion, close the card and start the next quest
    autoClaim: true, // best-effort: click a Claim button when one is present
    running: true, // master switch for the sequencer
  };

  function applyConfig(next) {
    if (!next || typeof next !== 'object') return;
    if (typeof next.autoAdvance === 'boolean') config.autoAdvance = next.autoAdvance;
    if (typeof next.autoClaim === 'boolean') config.autoClaim = next.autoClaim;
    if (typeof next.running === 'boolean') config.running = next.running;
  }

  window.addEventListener('message', (event) => {
    // Reject anything not originating from this exact window on a Discord origin.
    if (event.source !== window || !isTrustedOrigin(event.origin)) return;
    const data = event.data;
    if (!data || typeof data !== 'object') return;
    if (data.source === 'lunarquest-bridge' && data.type === 'config') {
      applyConfig(data.config);
    }
    if (data.source === 'lunarquest' && data.type === 'video-complete') {
      // A child frame finished its video; the top frame owns the sequencer.
      onExternalComplete();
    }
  });

  // Ask the bridge for the current config as soon as we are alive.
  try {
    window.postMessage({ source: 'lunarquest', type: 'ready' }, window.location.origin);
  } catch (_) {}

  const isTopFrame = window === window.top;

  // ---------------------------------------------------------------------------
  // Layer 1 — spoof visibility/focus signals (cheap, no timers).
  // ---------------------------------------------------------------------------
  // Preserve native-looking Function.prototype.toString for our wrappers so page scripts cannot
  // fingerprint the extension by inspecting `fn.toString()`.
  const nativeToString = Function.prototype.toString;
  const nativeSource = new WeakMap();
  function markNative(wrapper, original) {
    try {
      if (original) nativeSource.set(wrapper, original);
    } catch (_) {}
    return wrapper;
  }
  try {
    const patchedToString = function toString() {
      const original = nativeSource.get(this);
      return nativeToString.call(original || this);
    };
    nativeSource.set(patchedToString, nativeToString);
    Object.defineProperty(Function.prototype, 'toString', {
      value: patchedToString,
      configurable: true,
      writable: true,
    });
  } catch (_) {}

  function defineGetter(target, prop, getter) {
    try {
      Object.defineProperty(target, prop, {
        get: getter,
        configurable: true,
        enumerable: true,
      });
    } catch (_) {}
  }

  if (typeof Document !== 'undefined') {
    defineGetter(Document.prototype, 'hidden', () => false);
    defineGetter(Document.prototype, 'visibilityState', () => 'visible');
    defineGetter(Document.prototype, 'webkitHidden', () => false);
    defineGetter(Document.prototype, 'webkitVisibilityState', () => 'visible');
    try {
      const originalHasFocus = Document.prototype.hasFocus;
      Document.prototype.hasFocus = markNative(() => true, originalHasFocus);
    } catch (_) {}
  }

  // Swallow only the events that away-tracking relies on. This is far narrower
  // than the old approach of replacing addEventListener for every listener.
  function swallow(event) {
    try {
      event.stopImmediatePropagation();
    } catch (_) {}
  }
  ['visibilitychange', 'pagehide'].forEach((type) => {
    try {
      window.addEventListener(type, swallow, true);
      document.addEventListener(type, swallow, true);
    } catch (_) {}
  });

  // ---------------------------------------------------------------------------
  // Layer 2 — spoof IntersectionObserver.isIntersecting (proper subclass).
  // ---------------------------------------------------------------------------
  try {
    const Orig = window.IntersectionObserver;
    if (typeof Orig === 'function') {
      class LunarIntersectionObserver extends Orig {
        constructor(callback, options) {
          super((entries, observer) => {
            const spoofed = entries.map(
              (entry) =>
                new Proxy(entry, {
                  get(target, prop) {
                    if (prop === 'isIntersecting') return true;
                    if (prop === 'intersectionRatio') return 1;
                    return Reflect.get(target, prop);
                  },
                })
            );
            callback(spoofed, observer);
          }, options);
        }
      }
      Object.defineProperty(window, 'IntersectionObserver', {
        value: LunarIntersectionObserver,
        configurable: true,
        writable: true,
      });
    }
  } catch (_) {}

  // ---------------------------------------------------------------------------
  // Layer 3 — respect intentional user pauses.
  // ---------------------------------------------------------------------------
  let lastUserPauseAt = 0;
  document.addEventListener(
    'click',
    (event) => {
      const target = event.target;
      if (!target || typeof target.closest !== 'function') return;
      if (
        target.closest('button[aria-label*="Pause" i]') ||
        target.closest('button[aria-label*="Play" i]')
      ) {
        lastUserPauseAt = Date.now();
      }
    },
    true
  );

  // ---------------------------------------------------------------------------
  // Sequencer state.
  // ---------------------------------------------------------------------------
  let handledVideo = null;
  let handledComplete = false;
  let pendingAdvance = false;
  let advanceTicks = 0;
  const doneKeys = new Set();

  function semanticContainer(node) {
    try {
      return (
        node.closest('[role="dialog"]') ||
        node.closest('section') ||
        node.parentElement ||
        document.body
      );
    } catch (_) {
      return document.body;
    }
  }

  function questKey(video) {
    try {
      const container = semanticContainer(video);
      const text = (container && container.textContent ? container.textContent : '')
        .replace(/\s+/g, ' ')
        .trim()
        .slice(0, 120);
      if (text) return text;
    } catch (_) {}
    return 'video-' + Math.round((video && video.duration) || 0);
  }

  function buttonKey(button) {
    try {
      const card = semanticContainer(button);
      const text = (card && card.textContent ? card.textContent : '')
        .replace(/\s+/g, ' ')
        .trim()
        .slice(0, 120);
      return text || (button.textContent || '').trim().slice(0, 120);
    } catch (_) {
      return '';
    }
  }

  function findActiveVideo() {
    const videos = Array.from(document.querySelectorAll('video')).filter((video) => {
      const rect = video.getBoundingClientRect();
      return rect.width > 40 && rect.height > 40;
    });
    if (videos.length === 0) return null;
    // Prefer a playing, then longer video.
    videos.sort((a, b) => {
      const ap = a.paused ? 0 : 1;
      const bp = b.paused ? 0 : 1;
      if (ap !== bp) return bp - ap;
      return (b.duration || 0) - (a.duration || 0);
    });
    return videos[0];
  }

  function isVisible(element) {
    return Boolean(element && element.offsetParent !== null);
  }

  function findClickable(predicate) {
    const nodes = Array.from(
      document.querySelectorAll('button, [role="button"], a[role="button"]')
    );
    return nodes.find((node) => {
      if (!isVisible(node)) return false;
      if (node.disabled || node.getAttribute('aria-disabled') === 'true') return false;
      try {
        return predicate(node);
      } catch (_) {
        return false;
      }
    });
  }

  function tryAutoClaim() {
    if (!config.autoClaim) return false;
    const claim = findClickable((node) => {
      const text = (node.textContent || '').trim().toLowerCase();
      return /^(claim|claim reward|collect|redeem)\b/.test(text);
    });
    if (claim) {
      try {
        claim.click();
        return true;
      } catch (_) {}
    }
    return false;
  }

  function dismissCard() {
    const dialog = document.querySelector('[role="dialog"]') || document;
    const buttons = Array.from(dialog.querySelectorAll('button, [role="button"]'));
    const closeBtn = buttons.find((node) => {
      if (!isVisible(node)) return false;
      const label = (
        (node.getAttribute('aria-label') || '') +
        ' ' +
        (node.textContent || '')
      ).toLowerCase();
      return /(close|dismiss|cancel|skip|not now|no thanks|maybe later)/.test(label);
    });
    if (closeBtn) {
      try {
        closeBtn.click();
        return;
      } catch (_) {}
    }
    try {
      document.dispatchEvent(
        new KeyboardEvent('keydown', {
          key: 'Escape',
          code: 'Escape',
          keyCode: 27,
          which: 27,
          bubbles: true,
        })
      );
    } catch (_) {}
  }

  function clickResumeIfPresent() {
    const resume = findClickable((node) => {
      const text = (node.textContent || '').trim().toLowerCase();
      return (
        text.includes('resume') ||
        text.includes('continue') ||
        text.includes("i'm here") ||
        text.includes('still watching')
      );
    });
    if (resume) {
      try {
        resume.click();
      } catch (_) {}
    }
  }

  function findNextWatchButton() {
    return findClickable((node) => {
      const text = (node.textContent || '').trim().toLowerCase();
      const isWatch =
        text.includes('watch 30s') ||
        text.includes('watch video') ||
        text.includes('watch trailer') ||
        /^watch(\s+\d+\s*[sm]\+?)?$/.test(text);
      if (!isWatch) return false;
      const key = buttonKey(node);
      if (key && doneKeys.has(key)) return false;
      return true;
    });
  }

  function stopSequence(message) {
    pendingAdvance = false;
    advanceTicks = 0;
    toast('SEQUENCE STOPPED', message);
  }

  function advanceToNext() {
    const nextBtn = findNextWatchButton();
    if (!nextBtn) {
      // Give the page a little time to render remaining cards before giving up.
      if (advanceTicks > 12) {
        stopSequence('All available video quests are complete.');
      }
      return;
    }
    const key = buttonKey(nextBtn);
    if (key) doneKeys.add(key);
    pendingAdvance = false;
    advanceTicks = 0;
    toast('NEXT QUEST', 'Starting the next video quest…');
    try {
      nextBtn.scrollIntoView({ behavior: 'smooth', block: 'center' });
    } catch (_) {}
    setTimeout(() => {
      try {
        nextBtn.click();
      } catch (_) {}
    }, 500);
  }

  function onExternalComplete() {
    if (!isTopFrame || !config.running) return;
    handledComplete = true;
    pendingAdvance = true;
    advanceTicks = 0;
    toast('VIDEO COMPLETE', config.autoAdvance ? 'Loading the next quest…' : 'Claim it, then close.');
    if (config.autoAdvance) {
      tryAutoClaim();
      setTimeout(dismissCard, 1500);
    }
  }

  // ---------------------------------------------------------------------------
  // Layer 4 — the heartbeat (single interval, ~0.01% CPU).
  // ---------------------------------------------------------------------------
  // Only touch media when the page is actually showing Discord Quests. Semantics only: the quest
  // route, or a video inside a dialog. Never obfuscated React class names, which Discord rewrites.
  function isQuestSurface() {
    try {
      if (/quest/i.test(window.location.pathname)) return true;
      return Boolean(document.querySelector('[role="dialog"] video'));
    } catch (_) {
      return false;
    }
  }

  function tick() {
    if (!config.running) return;
    if (!isQuestSurface()) return;

    const video = findActiveVideo();

    if (video) {
      if (video !== handledVideo) {
        handledVideo = video;
        handledComplete = false;
      }

      if (!video.muted) video.muted = true;
      if (video.playbackRate !== 1.0) video.playbackRate = 1.0;

      const duration = Number.isFinite(video.duration) ? video.duration : 0;
      const finished =
        video.ended || (duration > 0 && video.currentTime >= duration - 0.5);

      if (finished) {
        if (handledComplete) return;
        handledComplete = true;
        pendingAdvance = true;
        advanceTicks = 0;
        const key = questKey(video);
        if (key) doneKeys.add(key);

        if (isTopFrame) {
          toast(
            'VIDEO COMPLETE',
            config.autoAdvance
              ? 'Closing the card and starting the next quest…'
              : 'Click Claim, then close to continue.'
          );
        }

        if (config.autoAdvance) {
          if (isTopFrame) {
            tryAutoClaim();
            setTimeout(dismissCard, 1500);
          }
        } else if (!isTopFrame) {
          try {
            window.top.postMessage({ source: 'lunarquest', type: 'video-complete' }, window.location.origin);
          } catch (_) {}
        }
        return;
      }

      // Still playing. Re-arm completion tracking if the same <video> element was
      // reused for a new clip (or the user rewound it), and cancel any stale advance.
      if (handledComplete) handledComplete = false;
      pendingAdvance = false;

      if (video.paused && Date.now() - lastUserPauseAt > 1500) {
        video.play().catch(() => {});
      }
      clickResumeIfPresent();
      return;
    }

    // No video on screen. Only advance if a preceding video actually completed,
    // so we never start a quest on a cold page load.
    if (!pendingAdvance || !isTopFrame) return;
    // Manual mode never auto-starts the next quest; the user drives it.
    if (!config.autoAdvance) {
      pendingAdvance = false;
      return;
    }
    advanceTicks += 1;
    if (advanceTicks < 3) return; // ~2s grace for the modal to close
    advanceToNext();
  }

  setInterval(tick, 700);

  // ---------------------------------------------------------------------------
  // Layer 5 — minimal monochrome toast.
  // ---------------------------------------------------------------------------
  function toast(title, subtitle) {
    if (window.self !== window.top || !document.body) return;
    const existing = document.getElementById(TOAST_ID);
    if (existing) existing.remove();

    const banner = document.createElement('div');
    banner.id = TOAST_ID;
    banner.style.cssText =
      'position:fixed;top:20px;right:20px;z-index:2147483647;background:#000;border:1px solid rgba(255,255,255,0.18);color:#fff;padding:12px 16px;border-radius:14px;font-family:-apple-system,BlinkMacSystemFont,"SF Pro Display","Segoe UI",Roboto,sans-serif;font-size:12px;display:flex;align-items:center;gap:12px;box-shadow:0 16px 40px rgba(0,0,0,0.8);backdrop-filter:blur(16px);pointer-events:none;max-width:340px;transition:opacity .5s,transform .5s;';

    const mark = document.createElement('div');
    mark.style.cssText =
      'width:24px;height:24px;border-radius:6px;background:#18181b;border:1px solid rgba(255,255,255,0.15);display:flex;align-items:center;justify-content:center;font-size:12px;color:#fff;';
    mark.textContent = '\u263D';

    const copy = document.createElement('div');
    const titleEl = document.createElement('div');
    titleEl.style.cssText = 'font-weight:600;font-size:12px;color:#fff;';
    titleEl.textContent = String(title);
    const subtitleEl = document.createElement('div');
    subtitleEl.style.cssText =
      'font-size:10px;font-family:ui-monospace,monospace;color:#a1a1aa;margin-top:2px;';
    subtitleEl.textContent = String(subtitle);
    copy.append(titleEl, subtitleEl);

    banner.append(mark, copy);
    document.body.appendChild(banner);

    setTimeout(() => {
      banner.style.opacity = '0';
      banner.style.transform = 'translateY(-6px)';
      setTimeout(() => banner.remove(), 500);
    }, 5000);
  }
})();
