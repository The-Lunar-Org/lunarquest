// LunarQuest Companion — settings relay (ISOLATED world).
// The MAIN-world playback script cannot use chrome.* APIs. This bridge reads the popup
// settings and pushes them over a private MessageChannel port, so page script cannot forge
// the configuration by posting window messages.

(function () {
  'use strict';

  const DEFAULTS = { enabled: true, muted: true, lowQuality: true };
  const TRUSTED_ORIGIN = /^https:\/\/([a-z0-9-]+\.)*discord\.com$/i;
  let port = null;

  function readConfig(callback) {
    try {
      chrome.storage.local.get(DEFAULTS, (value) => callback(value || DEFAULTS));
    } catch (_) {
      callback(DEFAULTS);
    }
  }

  function send(config) {
    if (!port) return;
    try {
      port.postMessage({
        source: 'lunarquest-bridge',
        type: 'config',
        config: {
          enabled: config.enabled !== false,
          muted: config.muted !== false,
          lowQuality: config.lowQuality !== false,
        },
      });
    } catch (_) {
      // A detached port means the page navigated.
      port = null;
    }
  }

  window.addEventListener('message', (event) => {
    if (event.source !== window || !TRUSTED_ORIGIN.test(event.origin || '')) return;
    const data = event.data;
    if (!data || data.source !== 'lunarquest' || data.type !== 'ready') return;
    const nextPort = event.ports && event.ports[0];
    if (!nextPort) return;
    port = nextPort;
    try {
      port.start();
    } catch (_) {}
    readConfig(send);
  });

  try {
    chrome.storage.onChanged.addListener((_changes, area) => {
      if (area === 'local') readConfig(send);
    });
  } catch (_) {}
})();
