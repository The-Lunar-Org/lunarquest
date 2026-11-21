// LunarQuest Companion — config + completion bridge (ISOLATED world).
// MAIN-world content scripts cannot use chrome.* APIs, so this tiny bridge:
//   1. reads chrome.storage and relays the toggle config to the sequencer, and
//   2. forwards real video-quest completions from the sequencer to the background worker,
//      which posts them to the desktop app's localhost listener.
//
// SECURITY: configuration is delivered over a private MessageChannel port instead of
// window.postMessage. Discord page scripts (or any script injected into the page) can observe
// window messages and could previously spoof `{source:'lunarquest-bridge', type:'config'}` to
// flip the sequencer's switches. A MessagePort is transferable once and cannot be addressed by
// page script, so once the sequencer opens the channel only this bridge can push to it.

(function () {
  'use strict';

  const DEFAULTS = {
    autoAdvance: true,
    autoClaim: false,
    running: true,
    completedCount: 0,
    lastCompleted: '',
  };
  const TRUSTED_ORIGIN = /^https:\/\/([a-z0-9-]+\.)*discord\.com$/i;
  let replyPort = null;

  function sanitizeConfig(config) {
    const source = config && typeof config === 'object' ? config : DEFAULTS;
    return {
      autoAdvance: source.autoAdvance !== false,
      autoClaim: source.autoClaim !== false,
      running: source.running !== false,
    };
  }

  function relay(config) {
    if (!replyPort) return;
    try {
      replyPort.postMessage({
        source: 'lunarquest-bridge',
        type: 'config',
        config: sanitizeConfig(config),
      });
    } catch (_) {
      // A detached port means the page navigated; drop it and wait for the next handshake.
      replyPort = null;
    }
  }

  function readAndRelay() {
    if (!replyPort) return;
    try {
      chrome.storage.local.get(DEFAULTS, (config) => relay(config || DEFAULTS));
    } catch (_) {
      relay(DEFAULTS);
    }
  }

  // A completion arrives from the sequencer; forward it to the background worker and keep an
  // honest local tally the popup can display.
  function handleCompletion(payload) {
    const safe = payload && typeof payload === 'object' ? payload : {};
    try {
      chrome.runtime.sendMessage({ type: 'lq:completed', payload: safe }, () => void chrome.runtime.lastError);
    } catch (_) {}
    try {
      chrome.storage.local.get(DEFAULTS, (state) => {
        const next = {
          completedCount: (Number(state.completedCount) || 0) + 1,
          lastCompleted: String(safe.title || state.lastCompleted || '').slice(0, 160),
        };
        chrome.storage.local.set(next);
      });
    } catch (_) {}
  }

  // The MAIN-world script announces itself once it is ready, transferring one end of a private
  // MessageChannel. Only that transferable port is ever used for two-way messaging.
  window.addEventListener('message', (event) => {
    if (event.source !== window || !TRUSTED_ORIGIN.test(event.origin || '')) return;
    const data = event.data;
    if (!data || data.source !== 'lunarquest' || data.type !== 'ready') return;
    const port = event.ports && event.ports[0];
    if (!port) return;
    replyPort = port;
    replyPort.onmessage = (message) => {
      const incoming = message && message.data;
      if (!incoming || incoming.source !== 'lunarquest') return;
      if (incoming.type === 'completed') handleCompletion(incoming.payload);
    };
    try {
      replyPort.start();
    } catch (_) {}
    readAndRelay();
  });

  // React to toggle changes from the popup without a page reload.
  try {
    chrome.storage.onChanged.addListener((changes, area) => {
      if (area === 'local') readAndRelay();
    });
  } catch (_) {}
})();
