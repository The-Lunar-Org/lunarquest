// LunarQuest Companion — completion reporter + self-updater (MV3 service worker).
//
// Two ways to reach the desktop app:
//   • Unpacked export: the app injects BRIDGE_URL with a per-install port + token.
//   • Chrome Web Store build: BRIDGE_URL is empty, so we discover the app on the loopback ports
//     and ask for a token over GET /handshake (the app only answers chrome-extension:// origins).
//
// Updating: an unpacked extension cannot update itself silently, so this worker asks the desktop
// app for its bundled version. The app refreshes the exported folder when it serves that probe,
// and we reload on startup (once per session) so the new files take effect. Store builds get real
// silent updates from the Chrome Web Store itself; this path only matters for unpacked installs.

const BRIDGE_URL = '__LQ_BRIDGE_URL__';
const BRIDGE_PORTS = Array.from({ length: 16 }, (_, index) => 47823 + index);
const UPDATE_ALARM = 'lq-version';
const CHECK_INTERVAL_MINUTES = 360;
const STARTUP_THROTTLE_MS = 30 * 60 * 1000;

function parseInjectedBridge() {
  const match = String(BRIDGE_URL || '').match(/^(http:\/\/127\.0\.0\.1:\d+)\/complete\?t=(.+)$/);
  return match ? { origin: match[1], token: match[2] } : null;
}

let cachedBridge = parseInjectedBridge();

/** Resolve the loopback bridge, discovering it on first use for store builds. */
async function resolveBridge(force = false) {
  if (cachedBridge && !force) return cachedBridge;

  try {
    const stored = await chrome.storage.local.get({ bridgePort: 0, bridgeToken: '' });
    if (!force && stored.bridgePort && stored.bridgeToken) {
      cachedBridge = {
        origin: `http://127.0.0.1:${stored.bridgePort}`,
        token: String(stored.bridgeToken),
      };
      return cachedBridge;
    }
  } catch (_) {}

  for (const port of BRIDGE_PORTS) {
    try {
      const response = await fetch(`http://127.0.0.1:${port}/handshake`, { cache: 'no-store' });
      if (!response.ok) continue;
      const data = await response.json();
      if (data && data.token) {
        cachedBridge = { origin: `http://127.0.0.1:${port}`, token: String(data.token) };
        try {
          await chrome.storage.local.set({ bridgePort: port, bridgeToken: cachedBridge.token });
        } catch (_) {}
        return cachedBridge;
      }
    } catch (_) {
      // Port closed; try the next one.
    }
  }
  return null;
}

function versionUrl(bridge) {
  return `${bridge.origin}/version?t=${bridge.token}`;
}
function completeUrl(bridge) {
  return `${bridge.origin}/complete?t=${bridge.token}`;
}

function parseVersion(value) {
  return String(value || '')
    .split('.')
    .map((part) => parseInt(part, 10) || 0);
}

function isNewer(remote, installed) {
  const a = parseVersion(remote);
  const b = parseVersion(installed);
  const length = Math.max(a.length, b.length);
  for (let index = 0; index < length; index += 1) {
    const left = a[index] || 0;
    const right = b[index] || 0;
    if (left !== right) return left > right;
  }
  return false;
}

async function setBadge(text) {
  try {
    await chrome.action.setBadgeBackgroundColor({ color: '#000000' });
    await chrome.action.setBadgeText({ text: text || '' });
  } catch (_) {}
}

async function maybeAutoReload(remote) {
  try {
    const { autoReloadedFor } = await chrome.storage.session.get({ autoReloadedFor: '' });
    // At most one reload per discovered version per browser session, so a failed folder refresh
    // can never cause a reload loop.
    if (autoReloadedFor === remote) return false;
    await chrome.storage.session.set({ autoReloadedFor: remote });
    chrome.runtime.reload();
    return true;
  } catch (_) {
    return false;
  }
}

async function checkForUpdate({ allowAutoReload = false, force = false } = {}) {
  try {
    if (!force) {
      const { lastVersionCheck } = await chrome.storage.session.get({ lastVersionCheck: 0 });
      if (Date.now() - lastVersionCheck < STARTUP_THROTTLE_MS) return null;
    }
    await chrome.storage.session.set({ lastVersionCheck: Date.now() });

    const bridge = await resolveBridge();
    if (!bridge) return null;

    const response = await fetch(versionUrl(bridge), { cache: 'no-store' });
    if (!response.ok) return null;
    const data = await response.json();
    const remote = String(data.version || '').trim();
    const installed = chrome.runtime.getManifest().version;
    if (!remote) return null;

    if (isNewer(remote, installed)) {
      await chrome.storage.local.set({ updateAvailable: remote, installedVersion: installed });
      await setBadge('UP');
      if (allowAutoReload) await maybeAutoReload(remote);
      return remote;
    }

    await chrome.storage.local.set({ updateAvailable: '', installedVersion: installed });
    await setBadge('');
  } catch (_) {
    // The desktop app may be closed; fail silently and retry on the next alarm/startup.
  }
  return null;
}

chrome.runtime.onStartup.addListener(() => {
  checkForUpdate({ allowAutoReload: true, force: true });
});
chrome.runtime.onInstalled.addListener(() => {
  checkForUpdate({ allowAutoReload: true, force: true });
});

try {
  chrome.alarms.create(UPDATE_ALARM, { periodInMinutes: CHECK_INTERVAL_MINUTES });
  chrome.alarms.onAlarm.addListener((alarm) => {
    if (alarm.name === UPDATE_ALARM) checkForUpdate({ allowAutoReload: false, force: true });
  });
} catch (_) {}

// Also probe whenever the service worker itself wakes (throttled inside checkForUpdate).
checkForUpdate({ allowAutoReload: true });

// ---------------------------------------------------------------------------
// Completion reporting.
// ---------------------------------------------------------------------------
chrome.runtime.onMessage.addListener((message, _sender, sendResponse) => {
  if (!message || message.type !== 'lq:completed') return false;

  const payload = message.payload && typeof message.payload === 'object' ? message.payload : {};
  const body = JSON.stringify({
    title: String(payload.title || '').slice(0, 160),
    appId: String(payload.appId || '').slice(0, 40),
    key: String(payload.key || '').slice(0, 160),
  });

  (async () => {
    let bridge = await resolveBridge();
    if (!bridge) {
      sendResponse({ ok: false });
      return;
    }
    try {
      let response = await fetch(completeUrl(bridge), {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body,
        keepalive: true,
      });
      // A rotated token means our cached bridge is stale; re-discover and retry once.
      if (response.status === 401) {
        bridge = await resolveBridge(true);
        if (bridge) {
          response = await fetch(completeUrl(bridge), {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body,
            keepalive: true,
          });
        }
      }
      sendResponse({ ok: response.ok });
    } catch (_) {
      sendResponse({ ok: false });
    }
  })();

  return true; // keep the message channel open for the async response
});
