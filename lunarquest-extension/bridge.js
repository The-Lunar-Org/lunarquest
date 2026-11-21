// LunarQuest Companion — config bridge (ISOLATED world).
// MAIN-world content scripts cannot use chrome.* APIs, so this tiny bridge reads
// chrome.storage and relays it to the sequencer.
//
// SECURITY: configuration is delivered over a private MessageChannel port instead of
// window.postMessage. Discord page scripts (or any script injected into the page) can observe
// window messages and could previously spoof `{source:'lunarquest-bridge', type:'config'}` to
// flip the sequencer's switches. A MessagePort is transferable once and cannot be addressed by
// page script, so once the sequencer opens the channel only this bridge can push config to it.

(function () {
  'use strict';

  const DEFAULTS = { autoAdvance: true, autoClaim: false };
  const TRUSTED_ORIGIN = /^https:\/\/([a-z0-9-]+\.)*discord\.com$/i;
  let replyPort = null;

  function sanitizeConfig(config) {
    const source = config && typeof config === 'object' ? config : DEFAULTS;
    return {
      autoAdvance: source.autoAdvance !== false,
      autoClaim: source.autoClaim !== false,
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

  // The MAIN-world script announces itself once it is ready, transferring one end of a private
  // MessageChannel. Only that transferable port is ever used for configuration.
  window.addEventListener('message', (event) => {
    if (event.source !== window || !TRUSTED_ORIGIN.test(event.origin || '')) return;
    const data = event.data;
    if (!data || data.source !== 'lunarquest' || data.type !== 'ready') return;
    const port = event.ports && event.ports[0];
    if (!port) return;
    replyPort = port;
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
