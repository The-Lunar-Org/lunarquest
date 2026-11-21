// LunarQuest Companion — completion reporter + self-updater (MV3 service worker).
//
// The MAIN-world sequencer cannot talk to chrome.* APIs and must not be subject to Discord's page
// CSP, so completions travel: content.js → bridge.js (isolated) → this worker → loopback listener.
//
// Updating: an unpacked extension cannot update itself silently, so this worker asks the desktop
// app for its bundled version. The app refreshes the exported folder when it serves that probe,
// and we reload the extension on startup (once per session) so the new files take effect. If the
// app isn't running, or the extension wasn't loaded from the export folder, we fall back to a
// popup badge + manual "Reload to update" button.

const BRIDGE_URL = '__LQ_BRIDGE_URL__';

const versionMatch = BRIDGE_URL.match(/^(http:\/\/127\.0\.0\.1:\d+)\/complete\?t=(.+)$/);
const VERSION_URL = versionMatch ? `${versionMatch[1]}/version?t=${versionMatch[2]}` : '';
const UPDATE_ALARM = 'lq-version';
const CHECK_INTERVAL_MINUTES = 360;
const STARTUP_THROTTLE_MS = 30 * 60 * 1000;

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
    // Reveal at most one reload per discovered version per browser session, so a failed folder
    // refresh can never cause a reload loop.
    if (autoReloadedFor === remote) return false;
    await chrome.storage.session.set({ autoReloadedFor: remote });
    chrome.runtime.reload();
    return true;
  } catch (_) {
    return false;
  }
}

async function checkForUpdate({ allowAutoReload = false, force = false } = {}) {
  if (!VERSION_URL) return null;
  try {
    if (!force) {
      const { lastVersionCheck } = await chrome.storage.session.get({ lastVersionCheck: 0 });
      if (Date.now() - lastVersionCheck < STARTUP_THROTTLE_MS) return null;
    }
    await chrome.storage.session.set({ lastVersionCheck: Date.now() });

    const response = await fetch(VERSION_URL, { cache: 'no-store' });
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
