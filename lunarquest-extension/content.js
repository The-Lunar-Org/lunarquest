// LunarQuest Companion — background playback guard (MAIN world).
// Discord pauses quest videos when the tab loses focus. This script keeps the page reporting
// itself as visible, swallows the focus-loss events, and pins playback to 1.0x, muted, with a
// compact player. It never clicks, advances, dismisses, or claims anything.

(function () {
  'use strict';

  const config = { enabled: true, muted: true, lowQuality: true };

  function applyConfig(next) {
    if (!next || typeof next !== 'object') return;
    const wasEnabled = config.enabled;
    if (typeof next.enabled === 'boolean') config.enabled = next.enabled;
    if (typeof next.muted === 'boolean') config.muted = next.muted;
    if (typeof next.lowQuality === 'boolean') config.lowQuality = next.lowQuality;
    if (wasEnabled && !config.enabled) clearTuning();
    scan();
  }

  // Settings arrive over a private MessageChannel from bridge.js.
  const channel = new MessageChannel();
  channel.port1.onmessage = (event) => {
    const data = event.data;
    if (!data || data.source !== 'lunarquest-bridge' || data.type !== 'config') return;
    applyConfig(data.config);
  };
  try {
    window.postMessage({ source: 'lunarquest', type: 'ready' }, window.location.origin, [
      channel.port2,
    ]);
  } catch (_) {}

  const nativeToString = Function.prototype.toString;
  const nativeSources = new WeakMap();

  function maskNative(wrapper, original) {
    try {
      nativeSources.set(wrapper, original);
    } catch (_) {}
    return wrapper;
  }

  try {
    const patchedToString = function toString() {
      const original = nativeSources.get(this);
      return nativeToString.call(original || this);
    };
    nativeSources.set(patchedToString, nativeToString);
    Object.defineProperty(Function.prototype, 'toString', {
      value: patchedToString,
      configurable: true,
      writable: true,
    });
  } catch (_) {}

  const nativeDescriptors = new Map();
  if (typeof Document !== 'undefined') {
    ['hidden', 'visibilityState', 'webkitHidden', 'webkitVisibilityState'].forEach((prop) => {
      try {
        const descriptor = Object.getOwnPropertyDescriptor(Document.prototype, prop);
        if (descriptor) nativeDescriptors.set(prop, descriptor);
      } catch (_) {}
    });
  }

  function nativeDocValue(prop, fallback) {
    try {
      const descriptor = nativeDescriptors.get(prop);
      if (descriptor && descriptor.get) return descriptor.get.call(document);
    } catch (_) {}
    return fallback;
  }

  function defineGetter(target, prop, getter) {
    try {
      Object.defineProperty(target, prop, { get: getter, configurable: true, enumerable: true });
    } catch (_) {}
  }

  if (typeof Document !== 'undefined') {
    defineGetter(Document.prototype, 'hidden', () =>
      config.enabled ? false : nativeDocValue('hidden', false)
    );
    defineGetter(Document.prototype, 'visibilityState', () =>
      config.enabled ? 'visible' : nativeDocValue('visibilityState', 'visible')
    );
    defineGetter(Document.prototype, 'webkitHidden', () =>
      config.enabled ? false : nativeDocValue('webkitHidden', false)
    );
    defineGetter(Document.prototype, 'webkitVisibilityState', () =>
      config.enabled ? 'visible' : nativeDocValue('webkitVisibilityState', 'visible')
    );

    const nativeHasFocus = Document.prototype.hasFocus;
    try {
      Document.prototype.hasFocus = maskNative(function hasFocus() {
        return config.enabled ? true : nativeHasFocus.call(this);
      }, nativeHasFocus);
    } catch (_) {}
  }

  const activeVideos = new WeakSet();
  let lastHiddenAt = 0;

  function tuneVideo(video) {
    if (!config.enabled || !(video instanceof HTMLVideoElement)) return;
    if (video.muted !== config.muted) video.muted = config.muted;
    video.playsInline = true;
    if (video.playbackRate !== 1) video.playbackRate = 1;
    if (config.lowQuality) {
      video.style.setProperty('max-height', '360px', 'important');
      video.style.setProperty('object-fit', 'contain', 'important');
    } else {
      video.style.removeProperty('max-height');
      video.style.removeProperty('object-fit');
    }
  }

  function clearTuning() {
    document.querySelectorAll('video').forEach((video) => {
      video.style.removeProperty('max-height');
      video.style.removeProperty('object-fit');
    });
  }

  function scan() {
    if (!config.enabled) return;
    document.querySelectorAll('video').forEach(tuneVideo);
  }

  let scanQueued = false;
  function scheduleScan() {
    if (scanQueued) return;
    scanQueued = true;
    window.setTimeout(() => {
      scanQueued = false;
      scan();
    }, 50);
  }

  function resumeActiveVideos() {
    if (!config.enabled) return;
    document.querySelectorAll('video').forEach((video) => {
      if (!activeVideos.has(video) || video.ended) return;
      if (video.paused) void video.play().catch(() => {});
    });
  }

  // Keep Discord from seeing the tab as hidden, and resume anything it managed to pause.
  document.addEventListener(
    'visibilitychange',
    (event) => {
      if (!config.enabled) return;
      event.stopImmediatePropagation();
      if (nativeDocValue('hidden', false)) {
        lastHiddenAt = Date.now();
        resumeActiveVideos();
      }
    },
    true
  );
  document.addEventListener(
    'pagehide',
    (event) => {
      if (config.enabled) event.stopImmediatePropagation();
    },
    true
  );
  window.addEventListener(
    'blur',
    (event) => {
      if (!config.enabled) return;
      lastHiddenAt = Date.now();
      event.stopImmediatePropagation();
    },
    true
  );

  document.addEventListener(
    'play',
    (event) => {
      if (!(event.target instanceof HTMLVideoElement)) return;
      activeVideos.add(event.target);
      tuneVideo(event.target);
    },
    true
  );
  document.addEventListener(
    'pause',
    (event) => {
      const video = event.target;
      if (!(video instanceof HTMLVideoElement) || !config.enabled || video.ended) return;
      // Only resume a pause caused by the tab losing focus, not a deliberate user pause.
      if (Date.now() - lastHiddenAt < 1500 && activeVideos.has(video)) {
        void video.play().catch(() => {});
      }
    },
    true
  );
  document.addEventListener(
    'loadedmetadata',
    (event) => {
      if (event.target instanceof HTMLVideoElement) tuneVideo(event.target);
    },
    true
  );

  try {
    new MutationObserver(scheduleScan).observe(document.documentElement, {
      childList: true,
      subtree: true,
    });
  } catch (_) {}

  window.setInterval(scan, 2000);
  scan();
})();
