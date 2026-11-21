// LunarQuest Companion — completion reporter (MV3 service worker).
//
// The MAIN-world sequencer cannot talk to chrome.* APIs and must not be subject to Discord's page
// CSP, so completions travel: content.js → bridge.js (isolated) → this worker → loopback listener.
// The URL below is injected at export time from the desktop app and is empty when the local
// listener could not bind, in which case we silently do nothing.

const BRIDGE_URL = '__LQ_BRIDGE_URL__';

chrome.runtime.onMessage.addListener((message, _sender, sendResponse) => {
  if (!message || message.type !== 'lq:completed') return false;

  // Guard: only ever talk to the loopback listener the app injected.
  if (!/^http:\/\/127\.0\.0\.1:\d+\/complete\?t=/.test(BRIDGE_URL)) {
    sendResponse({ ok: false });
    return false;
  }

  const payload = message.payload && typeof message.payload === 'object' ? message.payload : {};
  try {
    fetch(BRIDGE_URL, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        title: String(payload.title || '').slice(0, 160),
        appId: String(payload.appId || '').slice(0, 40),
        key: String(payload.key || '').slice(0, 160),
      }),
      keepalive: true,
    })
      .then((response) => sendResponse({ ok: response.ok }))
      .catch(() => sendResponse({ ok: false }));
  } catch (_) {
    sendResponse({ ok: false });
    return false;
  }
  return true; // keep the message channel open for the async response
});
