// LunarQuest Companion — config bridge (ISOLATED world).
// MAIN-world content scripts cannot use chrome.* APIs, so this tiny bridge reads
// chrome.storage and relays it to the sequencer via window.postMessage.

(function () {
  'use strict';

  const DEFAULTS = { autoAdvance: true, autoClaim: false };
  const TRUSTED_ORIGIN = /^https:\/\/([a-z0-9-]+\.)*discord\.com$/i;

  function toMain(config) {
    try {
      window.postMessage(
        {
          source: 'lunarquest-bridge',
          type: 'config',
          config: {
            autoAdvance: config.autoAdvance !== false,
            autoClaim: config.autoClaim !== false,
          },
        },
        window.location.origin
      );
    } catch (_) {}
  }

  function readAndRelay() {
    try {
      chrome.storage.local.get(DEFAULTS, (config) => toMain(config || DEFAULTS));
    } catch (_) {
      toMain(DEFAULTS);
    }
  }

  // The MAIN-world script announces itself once it is ready.
  window.addEventListener('message', (event) => {
    if (!TRUSTED_ORIGIN.test(event.origin || '')) return;
    const data = event.data;
    if (data && data.source === 'lunarquest' && data.type === 'ready') {
      readAndRelay();
    }
  });

  // React to toggle changes from the popup without a page reload.
  try {
    chrome.storage.onChanged.addListener((changes, area) => {
      if (area === 'local') readAndRelay();
    });
  } catch (_) {}

  readAndRelay();
})();
