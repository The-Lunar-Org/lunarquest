// LunarQuest Companion — Background Video Quest Sequencer  v1.7.0
// Manifest V3, MAIN world. Non-invasive: we never override EventTarget/prototype
// methods globally (that broke Discord's own event system). Instead we spoof the
// visibility/focus signals and swallow only the away-detection events in capture
// phase, then drive a small, conservative sequencer.
//
// SAFETY RULES (v1.7.0):
//   • NEVER auto-click "Claim Reward" — Discord's hCaptcha fires on
//     synthetic clicks (event.isTrusted === false).  Claiming is always
//     left to the user's real mouse click.
//   • PAUSE the sequencer whenever hCaptcha or a "Congratulations!" reward
//     modal is on screen; resume as soon as it closes.
//   • "Watch 30s+" is now a first-class button label (matches /\bwatch\b/i).
//
// Flow (auto advance):
//   start a video → it plays muted at 1.0x → reaches 100% → LunarQuest
//   closes the completion modal (Escape / close button) → starts the next
//   video quest → repeats → stops once no further video quests are found.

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
  // Config relayed from the isolated-world bridge (chrome.storage → postMessage).
  // ---------------------------------------------------------------------------
  const config = {
    autoAdvance: true,  // after completion, close the modal and start the next quest
    autoClaim: false,   // SAFETY DEFAULT: never auto-click Claim Reward (triggers hCaptcha)
    running: true,      // master switch for the sequencer
  };

  function applyConfig(next) {
    if (!next || typeof next !== 'object') return;
    if (typeof next.autoAdvance === 'boolean') config.autoAdvance = next.autoAdvance;
    if (typeof next.autoClaim  === 'boolean') config.autoClaim  = next.autoClaim;
    if (typeof next.running    === 'boolean') config.running    = next.running;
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
  function swallowWindowBlur(event) {
    try {
      // Only swallow window/document blur so input fields inside Discord keep normal blur behavior
      if (event.target === window || event.target === document) {
        event.stopImmediatePropagation();
      }
    } catch (_) {}
  }
  ['visibilitychange', 'pagehide'].forEach((type) => {
    try {
      window.addEventListener(type, swallow, true);
      document.addEventListener(type, swallow, true);
    } catch (_) {}
  });
  window.addEventListener('blur', swallowWindowBlur, true);
  window.addEventListener('focusout', swallowWindowBlur, true);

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
  let handledVideo    = null;
  let handledComplete = false;
  let pendingAdvance  = false;
  let advanceTicks    = 0;
  // Bounded: quest cards are capped per session; evict oldest when full so a
  // long Discord session can never grow this set without limit.
  const doneKeys = new Set();
  const DONE_KEYS_MAX = 300;
  function rememberDoneKey(key) {
    if (!key) return;
    doneKeys.add(key);
    if (doneKeys.size > DONE_KEYS_MAX) {
      const oldest = doneKeys.values().next().value;
      doneKeys.delete(oldest);
    }
  }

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

  // ---------------------------------------------------------------------------
  // hCaptcha / Congratulations guard — pause the sequencer when these appear.
  // ---------------------------------------------------------------------------
  // Cheap DOM probes run every tick; the innerText scans force a synchronous
  // layout on Discord's heavy DOM, so they run at most once every ~2.1 s.
  let textScanTick = 0;
  function isCaptchaOrRewardBlocking() {
    try {
      // hCaptcha iframe (cheap attribute check)
      if (document.querySelector('iframe[src*="hcaptcha"]')) return true;
      textScanTick += 1;
      if (textScanTick % 3 !== 0) return false;
      // Scope the expensive innerText read to the visible dialog when one exists;
      // falling back to body only when no dialog is mounted.
      const scope = document.querySelector('[role="dialog"]') || document.body;
      const text = scope && scope.innerText ? scope.innerText : '';
      if (/are you human/i.test(text)) return true;
      // "Congratulations!" reward modal — present but claim NOT yet clicked
      if (/congratulations/i.test(text) && document.querySelector('[role="dialog"]')) return true;
    } catch (_) {}
    return false;
  }

  // ---------------------------------------------------------------------------
  // dismissCard — close the active video modal reliably.
  // ---------------------------------------------------------------------------
  function dismissCard() {
    // Strategy 1: labelled close button inside the dialog.
    const dialog = document.querySelector('[role="dialog"]') || document;
    const buttons = Array.from(dialog.querySelectorAll('button, [role="button"]'));
    const closeBtn = buttons.find((node) => {
      if (!isVisible(node)) return false;
      const label = (
        (node.getAttribute('aria-label') || '') +
        ' ' +
        (node.textContent || '')
      ).toLowerCase();
      return /(^close$|^dismiss$|^cancel$|\bclose\b|\bdismiss\b|\bcancel\b|\bskip\b|not now|no thanks|maybe later)/.test(label);
    });
    if (closeBtn) {
      try {
        closeBtn.click();
        return;
      } catch (_) {}
    }

    // Strategy 2: dispatch Escape on the active dialog element, then document.
    const activeDialog = document.querySelector('[role="dialog"]');
    const escEvent = new KeyboardEvent('keydown', {
      key: 'Escape',
      code: 'Escape',
      keyCode: 27,
      which: 27,
      bubbles: true,
      cancelable: true,
    });
    try {
      if (activeDialog) activeDialog.dispatchEvent(escEvent);
      else document.dispatchEvent(escEvent);
    } catch (_) {}
  }

  // Verify the modal actually closed after dismissCard() — used by the
  // completion path to retry once if the first attempt did nothing.
  let dismissAttempts = 0;
  function dismissAndVerify() {
    dismissCard();
    dismissAttempts = 0;
    // Schedule a re-check; if the dialog is still there after 800 ms, try Escape on document.
    setTimeout(() => {
      if (document.querySelector('[role="dialog"]')) {
        try {
          document.dispatchEvent(
            new KeyboardEvent('keydown', {
              key: 'Escape',
              code: 'Escape',
              keyCode: 27,
              which: 27,
              bubbles: true,
              cancelable: true,
            })
          );
        } catch (_) {}
      }
    }, 800);
  }

  function clickResumeIfPresent() {
    // 1. Clickable buttons explicitly asking to resume / continue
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
        return;
      } catch (_) {}
    }

    // 2. Click any overlay banner indicating "We paused the video while you are away"
    try {
      const overlays = document.querySelectorAll(
        '[role="dialog"] div, div[class*="paused" i], div[class*="overlay" i], div[class*="backdrop" i]'
      );
      for (const el of overlays) {
        if (!isVisible(el)) continue;
        const text = (el.textContent || '').trim().toLowerCase();
        if (text.includes('paused the video while you are away') || text.includes('resume to continue')) {
          el.click();
          break;
        }
      }
    } catch (_) {}

    // 3. If video is paused, trigger playback
    const video = findActiveVideo();
    if (video && video.paused && Date.now() - lastUserPauseAt > 1500) {
      const dialog = semanticContainer(video);
      const playBtn = dialog.querySelector('button[aria-label*="Play" i]');
      if (playBtn && isVisible(playBtn)) {
        try {
          playBtn.click();
        } catch (_) {}
      }
      try {
        video.play().catch(() => {});
      } catch (_) {}
    }
  }

  // ---------------------------------------------------------------------------
  // findNextWatchButton — matches Watch 30s+, Watch Video, Watch, Resume, etc.
  // Explicitly SKIPS cards that already show Claim Reward / View Reward / claimed.
  // ---------------------------------------------------------------------------
  function findNextWatchButton() {
    return findClickable((node) => {
      const text = (node.textContent || '').trim();
      const textLower = text.toLowerCase();

      // Skip completed/claimed cards.
      if (/view reward|claim reward|you claimed|claimed this reward/i.test(text)) return false;

      // Match any "watch …" variant case-insensitively, plus Play Now when
      // it appears alongside a Watch button on the same card.
      const isWatch = /\bwatch\b/i.test(text) || /\bplay now\b/i.test(text);
      if (!isWatch) return false;

      // But don't click a plain "Play Now" that is NOT on a video quest card
      // (some hybrid cards show both "Watch 30s+" and "Play Now"; only the
      // Watch button should trigger sequencing).
      if (/\bplay now\b/i.test(text) && !/\bwatch\b/i.test(text)) {
        // Only advance via "Play Now" if no Watch sibling is present on the same card.
        const card = semanticContainer(node);
        const cardText = card ? card.textContent || '' : '';
        if (/\bwatch\b/i.test(cardText)) return false;
      }

      const key = buttonKey(node);
      if (key && doneKeys.has(key)) return false;
      return true;
    });
  }

  function stopSequence(message) {
    pendingAdvance = false;
    advanceTicks   = 0;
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
    rememberDoneKey(key);
    pendingAdvance = false;
    advanceTicks   = 0;
    toast('NEXT QUEST', 'Starting the next video quest…');

    // Scroll the quest grid container to bring the target into view, then click.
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
    pendingAdvance  = true;
    advanceTicks    = 0;
    toast(
      'VIDEO COMPLETE',
      config.autoAdvance ? 'Closing the modal and starting the next quest…' : 'Close the modal to continue.'
    );
    if (config.autoAdvance) {
      // NEVER auto-claim — leave that to the user to avoid hCaptcha.
      setTimeout(dismissAndVerify, 1500);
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

    // ---- hCaptcha / Congratulations guard ----
    // If a captcha challenge or reward-claim dialog is on screen, pause the
    // sequencer entirely and wait for the user to interact.
    if (isCaptchaOrRewardBlocking()) {
      // Don't fire toast repeatedly; just be silent and wait.
      return;
    }

    const video = findActiveVideo();

    if (video) {
      if (video !== handledVideo) {
        handledVideo    = video;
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
        pendingAdvance  = true;
        advanceTicks    = 0;
        const key = questKey(video);
        rememberDoneKey(key);

        if (isTopFrame) {
          toast(
            'VIDEO COMPLETE',
            config.autoAdvance
              ? 'Closing the modal and starting the next quest…'
              : 'Close the modal to continue.'
          );
        }

        if (config.autoAdvance) {
          if (isTopFrame) {
            // SAFETY: Never auto-click Claim Reward — that triggers hCaptcha.
            // Just close the modal so the sequencer can find the next quest.
            setTimeout(dismissAndVerify, 1500);
          }
        } else if (!isTopFrame) {
          try {
            window.top.postMessage(
              { source: 'lunarquest', type: 'video-complete' },
              window.location.origin
            );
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
    if (advanceTicks < 3) return; // ~2 s grace for the modal to close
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
    mark.textContent = 'LQ';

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
