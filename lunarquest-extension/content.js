// LunarQuest Companion — Background Video Quest Sequencer  v1.9.11 (event-driven rebuild + safety fixes)
// Manifest V3, MAIN world. Non-invasive: we never override EventTarget or its prototype methods
// globally (that broke Discord's own event system). Instead we spoof the visibility/focus signals,
// swallow only the away-detection events in the capture phase, and drive a small sequencer that
// reacts to real media/DOM events instead of polling every frame.
//
// SAFETY RULES:
//   • NEVER auto-click "Claim Reward" — Discord's hCaptcha fires on synthetic clicks
//     (event.isTrusted === false). Claiming is always left to the user's real mouse click.
//   • PAUSE the sequencer whenever hCaptcha or a "Congratulations!" reward modal is on screen.
//   • Playback stays at 1.0× and muted; Discord validates wall-clock time.
//
// FLOW (auto advance):
//   start a video → it plays muted at 1.0× → reaches the end → LunarQuest reports completion,
//   closes the modal, starts the next video quest → repeats → stops once none remain.

(function () {
  'use strict';

  const TOAST_ID = 'lunarquest-pill';

  // ---------------------------------------------------------------------------
  // Config relayed from the isolated-world bridge (chrome.storage → MessagePort).
  // ---------------------------------------------------------------------------
  const config = {
    autoAdvance: true,
    autoClaim: false,
    running: true,
  };

  function applyConfig(next) {
    if (!next || typeof next !== 'object') return;
    if (typeof next.autoAdvance === 'boolean') config.autoAdvance = next.autoAdvance;
    if (typeof next.autoClaim === 'boolean') config.autoClaim = next.autoClaim;
    if (typeof next.running === 'boolean') config.running = next.running;
  }

  // Private two-way channel (see bridge.js). A transferred MessagePort cannot be addressed by page
  // script, so Discord cannot spoof configuration or fake a completion signal.
  const bridgeChannel = new MessageChannel();
  bridgeChannel.port1.onmessage = (event) => {
    const data = event.data;
    if (!data || data.source !== 'lunarquest-bridge') return;
    if (data.type === 'config') applyConfig(data.config);
  };

  function requestBridgeConfig() {
    try {
      window.postMessage({ source: 'lunarquest', type: 'ready' }, window.location.origin, [
        bridgeChannel.port2,
      ]);
    } catch (_) {}
  }

  function reportCompletion(payload) {
    try {
      bridgeChannel.port1.postMessage({ source: 'lunarquest', type: 'completed', payload });
    } catch (_) {}
  }

  requestBridgeConfig();

  const isTopFrame = window === window.top;

  // ---------------------------------------------------------------------------
  // Layer 1 — spoof visibility/focus signals.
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

  // Capture the native getters before overriding them so the shield can be fully switched off at
  // runtime (the popup's master switch) instead of permanently patching the page.
  const nativeDocDescriptors = new Map();
  if (typeof Document !== 'undefined') {
    ['hidden', 'visibilityState', 'webkitHidden', 'webkitVisibilityState'].forEach((prop) => {
      try {
        const descriptor = Object.getOwnPropertyDescriptor(Document.prototype, prop);
        if (descriptor) nativeDocDescriptors.set(prop, descriptor);
      } catch (_) {}
    });
  }
  function nativeDocValue(prop, fallback) {
    try {
      const descriptor = nativeDocDescriptors.get(prop);
      if (descriptor && descriptor.get) return descriptor.get.call(document);
    } catch (_) {}
    return fallback;
  }

  if (typeof Document !== 'undefined') {
    defineGetter(Document.prototype, 'hidden', () =>
      config.running ? false : nativeDocValue('hidden', false)
    );
    defineGetter(Document.prototype, 'visibilityState', () =>
      config.running ? 'visible' : nativeDocValue('visibilityState', 'visible')
    );
    defineGetter(Document.prototype, 'webkitHidden', () =>
      config.running ? false : nativeDocValue('webkitHidden', false)
    );
    defineGetter(Document.prototype, 'webkitVisibilityState', () =>
      config.running ? 'visible' : nativeDocValue('webkitVisibilityState', 'visible')
    );
    try {
      const originalHasFocus = Document.prototype.hasFocus;
      Document.prototype.hasFocus = markNative(function hasFocus() {
        return config.running ? true : originalHasFocus.apply(this, arguments);
      }, originalHasFocus);
    } catch (_) {}
  }

  // Swallow only the events away-tracking relies on. Narrower than replacing addEventListener.
  function swallow(event) {
    if (!config.running) return;
    try {
      event.stopImmediatePropagation();
    } catch (_) {}
  }
  function swallowWindowBlur(event) {
    if (!config.running) return;
    try {
      // Only swallow window/document blur so input fields inside Discord keep normal blur behavior.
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
                    if (config.running) {
                      if (prop === 'isIntersecting') return true;
                      if (prop === 'intersectionRatio') return 1;
                    }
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
  let currentVideo = null;
  let currentComplete = false;
  let pendingAdvance = false;
  let advanceTicks = 0;

  // Bounded: quest cards are capped per session; evict oldest so a long Discord session can never
  // grow this set without limit.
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

  /** Only touch media when the page is actually showing Discord Quests. */
  function isQuestSurface() {
    try {
      if (/quest/i.test(window.location.pathname)) return true;
      return Boolean(document.querySelector('[role="dialog"] video'));
    } catch (_) {
      return false;
    }
  }

  // ---------------------------------------------------------------------------
  // hCaptcha / Congratulations guard — pause the sequencer when these appear.
  // ---------------------------------------------------------------------------
  // Cheap DOM probes run every scan; the innerText scan forces a synchronous layout on Discord's
  // heavy DOM, so it runs at most once every ~3 scans.
  let textScanTick = 0;
  function isCaptchaOrRewardBlocking() {
    try {
      if (document.querySelector('iframe[src*="hcaptcha"]')) return true;
      textScanTick += 1;
      if (textScanTick % 3 !== 0) return false;
      const scope = document.querySelector('[role="dialog"]') || document.body;
      const text = scope && scope.innerText ? scope.innerText : '';
      if (/are you human/i.test(text)) return true;
      if (/congratulations/i.test(text) && document.querySelector('[role="dialog"]')) return true;
    } catch (_) {}
    return false;
  }

  /**
   * A video only counts as a quest video when it is clearly a quest player. Full-page sponsored
   * promos (e.g. a hero trailer such as the GTA VI takeover) also contain <video>, and treating
   * those as quests caused false "VIDEO COMPLETE" reports with no next quest to advance to.
   * Require Discord's quest dialog, or an explicit quest player with a watch/claim affordance and
   * no promo call-to-action.
   */
  function isQuestVideo(video) {
    try {
      const container = video.closest('[role="dialog"]') || semanticContainer(video);
      const text = container && container.textContent ? container.textContent.toLowerCase() : '';
      // Never treat a sponsored takeover/trailer as a quest, even if it sits in a dialog.
      if (/sponsored|buy now|shop now|find out more/.test(text)) return false;
      if (video.closest('[role="dialog"]')) return true;
      if (!text) return false;
      return /claim reward|view reward|\bwatch video\b|watch 30s/.test(text);
    } catch (_) {
      return false;
    }
  }

  function findActiveVideo() {
    const videos = Array.from(document.querySelectorAll('video')).filter((video) => {
      const rect = video.getBoundingClientRect();
      if (rect.width <= 40 || rect.height <= 40) return false;
      return isQuestVideo(video);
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

  /** Best-effort Discord application id from the quest card, for app-side matching. */
  function extractAppId(container) {
    try {
      const link = container.querySelector(
        'a[href*="/application/"], a[href*="application_id="]'
      );
      if (link) {
        const href = link.getAttribute('href') || '';
        const match =
          href.match(/application\/(\d{5,})/) || href.match(/application_id=(\d{5,})/);
        if (match) return match[1];
      }
      const img = container.querySelector('img[src*="/app-icons/"]');
      if (img) {
        const match = (img.getAttribute('src') || '').match(/\/app-icons\/(\d{5,})\//);
        if (match) return match[1];
      }
      const dataEl = container.querySelector('[data-app-id], [data-application-id]');
      if (dataEl) {
        return (
          dataEl.getAttribute('data-app-id') ||
          dataEl.getAttribute('data-application-id') ||
          ''
        );
      }
    } catch (_) {}
    return '';
  }

  /** Best-effort quest/game title from the card. */
  function extractTitle(container, video) {
    try {
      const heading = container.querySelector('h1, h2, h3, [role="heading"]');
      const text = heading && heading.textContent ? heading.textContent.trim() : '';
      if (text) return text.slice(0, 120);
    } catch (_) {}
    try {
      const full = (container.textContent || '').replace(/\s+/g, ' ').trim();
      if (full) return full.slice(0, 80);
    } catch (_) {}
    return 'Video quest ' + Math.round((video && video.duration) || 0);
  }

  // ---------------------------------------------------------------------------
  // findNextWatchButton — matches Watch 30s+, Watch Video, Watch, Resume, etc.
  // Explicitly SKIPS cards that already show Claim Reward / View Reward / claimed.
  // ---------------------------------------------------------------------------
  function findNextWatchButton() {
    return findClickable((node) => {
      const text = (node.textContent || '').trim();
      if (/view reward|claim reward|you claimed|claimed this reward/i.test(text)) return false;

      // Only ever start a video quest through a Watch control. A bare "Play Now"/"Launch Quest"
      // belongs to a desktop quest (or a promo) and must never be auto-clicked.
      if (!/\bwatch\b/i.test(text)) return false;

      const key = buttonKey(node);
      if (key && doneKeys.has(key)) return false;
      return true;
    });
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
        return;
      } catch (_) {}
    }
    try {
      const overlays = document.querySelectorAll(
        '[role="dialog"] div, div[class*="paused" i], div[class*="overlay" i], div[class*="backdrop" i]'
      );
      for (const el of overlays) {
        if (!isVisible(el)) continue;
        const text = (el.textContent || '').trim().toLowerCase();
        if (
          text.includes('paused the video while you are away') ||
          text.includes('resume to continue')
        ) {
          el.click();
          break;
        }
      }
    } catch (_) {}
  }

  function dispatchEscape(target) {
    try {
      const event = new KeyboardEvent('keydown', {
        key: 'Escape',
        code: 'Escape',
        keyCode: 27,
        which: 27,
        bubbles: true,
        cancelable: true,
      });
      (target || document).dispatchEvent(event);
    } catch (_) {}
  }

  /** Close the active video modal reliably: labelled close control first, then Escape. */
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
      return /(^close$|^dismiss$|^cancel$|\bclose\b|\bdismiss\b|\bcancel\b|\bskip\b|not now|no thanks|maybe later)/.test(
        label
      );
    });
    if (closeBtn) {
      try {
        closeBtn.click();
        return;
      } catch (_) {}
    }
    dispatchEscape(document.querySelector('[role="dialog"]') || document);
  }

  // ---------------------------------------------------------------------------
  // Completion handling.
  // ---------------------------------------------------------------------------
  function markFinished(video) {
    if (currentComplete) return;
    currentComplete = true;

    const container = semanticContainer(video);
    const payload = {
      title: extractTitle(container, video),
      appId: extractAppId(container),
      key: questKey(video),
    };
    const dedupeKey = payload.key || payload.title;

    // Never report or auto-advance the same quest twice in one session. Discord re-renders the
    // <video> element often, and without this the same completion fired over and over.
    if (dedupeKey && doneKeys.has(dedupeKey)) {
      return;
    }

    pendingAdvance = true;
    advanceTicks = 0;
    rememberDoneKey(dedupeKey);

    if (isTopFrame) {
      toast(
        'VIDEO COMPLETE',
        config.autoAdvance
          ? 'Reporting it and starting the next quest…'
          : 'Close the modal to continue.'
      );
    }
    reportCompletion(payload);

    if (config.autoAdvance && isTopFrame) {
      // SAFETY: never auto-click Claim Reward — that triggers hCaptcha. Just close the modal so
      // the sequencer can find the next quest.
      setTimeout(dismissCard, 1500);
      setTimeout(() => {
        if (document.querySelector('[role="dialog"]')) dispatchEscape(document);
      }, 2400);
    }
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
    rememberDoneKey(buttonKey(nextBtn));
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

  // ---------------------------------------------------------------------------
  // Layer 4 — event-driven scan.
  // ---------------------------------------------------------------------------
  function bindVideo(video) {
    if (!video || video.__lqBound) return;
    try {
      video.__lqBound = true;
      video.addEventListener('ended', () => scan(), { passive: true });
      video.addEventListener('playing', () => {
        currentComplete = false;
      }, { passive: true });
      video.addEventListener(
        'pause',
        () => {
          // Treat an away-pause as a resume request, but honor a deliberate user pause.
          if (Date.now() - lastUserPauseAt < 1500) return;
          setTimeout(() => {
            try {
              if (video.paused) {
                const play = video.play();
                if (play && play.catch) play.catch(() => {});
              }
            } catch (_) {}
          }, 300);
        },
        { passive: true }
      );
    } catch (_) {}
  }

  let scanning = false;
  function scan() {
    if (scanning) return;
    scanning = true;
    try {
      scanInner();
    } catch (_) {
    } finally {
      scanning = false;
    }
  }

  function scanInner() {
    if (!config.running) {
      // Master switch off: abandon any pending advance so nothing fires when re-enabled.
      pendingAdvance = false;
      advanceTicks = 0;
      return;
    }
    if (!isQuestSurface()) return;

    // hCaptcha / Congratulations guard: pause entirely until it closes.
    if (isCaptchaOrRewardBlocking()) return;

    const video = findActiveVideo();

    if (video) {
      if (video !== currentVideo) {
        currentVideo = video;
        currentComplete = false;
      }
      bindVideo(video);

      if (!video.muted) video.muted = true;
      if (video.playbackRate !== 1.0) video.playbackRate = 1.0;

      const duration = Number.isFinite(video.duration) ? video.duration : 0;
      const finished = video.ended || (duration > 0 && video.currentTime >= duration - 0.5);

      if (finished) {
        markFinished(video);
        return;
      }

      // Still playing. Re-arm completion tracking if the same element was reused for a new clip.
      if (currentComplete) currentComplete = false;
      pendingAdvance = false;

      if (video.paused && Date.now() - lastUserPauseAt > 1500) {
        try {
          const play = video.play();
          if (play && play.catch) play.catch(() => {});
        } catch (_) {}
      }
      clickResumeIfPresent();
      return;
    }

    // No video on screen. Only advance if a preceding video actually completed, so we never start
    // a quest on a cold page load.
    if (!pendingAdvance || !isTopFrame) return;
    if (!config.autoAdvance) {
      pendingAdvance = false;
      return;
    }
    advanceTicks += 1;
    if (advanceTicks < 3) return; // ~2 scans grace for the modal to close
    advanceToNext();
  }

  // React to Discord's React re-renders without a tight poll.
  let scanScheduled = false;
  function scheduleScan() {
    if (scanScheduled) return;
    scanScheduled = true;
    const run = () => {
      scanScheduled = false;
      scan();
    };
    if (typeof window.requestAnimationFrame === 'function') {
      window.requestAnimationFrame(run);
    } else {
      window.setTimeout(run, 16);
    }
  }

  try {
    const observer = new MutationObserver(scheduleScan);
    observer.observe(document.documentElement, { childList: true, subtree: true });
  } catch (_) {}

  // Low-frequency safety net for currentTime completion and late-rendered buttons.
  setInterval(scan, 1500);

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
