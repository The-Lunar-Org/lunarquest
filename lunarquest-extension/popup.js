// LunarQuest popup — local playback settings only.
document.addEventListener('DOMContentLoaded', () => {
  const DEFAULTS = { enabled: true, muted: true, lowQuality: true };
  const enabled = document.getElementById('enabled');
  const muted = document.getElementById('muted');
  const lowQuality = document.getElementById('low-quality');
  const status = document.getElementById('status');
  const statusText = document.getElementById('status-text');
  const version = document.getElementById('version');
  const openQuests = document.getElementById('open-quests');

  function render(state) {
    const isEnabled = state.enabled !== false;
    enabled.setAttribute('aria-checked', isEnabled ? 'true' : 'false');
    muted.setAttribute('aria-checked', state.muted !== false ? 'true' : 'false');
    lowQuality.setAttribute('aria-checked', state.lowQuality !== false ? 'true' : 'false');
    status.dataset.on = isEnabled ? 'true' : 'false';
    statusText.textContent = isEnabled ? 'Active' : 'Off';
    status.dataset.on = isEnabled ? 'true' : 'false';
  }

  function read() {
    try {
      const installed = chrome.runtime.getManifest().version;
      version.textContent = `Companion • v${installed}`;
    } catch (_) {}
    try {
      chrome.storage.local.get(DEFAULTS, (state) => render(state || DEFAULTS));
    } catch (_) {
      render(DEFAULTS);
    }
  }

  function bind(element, key) {
    const flip = () => {
      const next = element.getAttribute('aria-checked') !== 'true';
      element.setAttribute('aria-checked', next ? 'true' : 'false');
      try {
        chrome.storage.local.set({ [key]: next });
      } catch (_) {}
      if (key === 'enabled') {
        status.dataset.on = next ? 'true' : 'false';
        statusText.textContent = next ? 'Active' : 'Off';
      }
    };
    element.addEventListener('click', flip);
    element.addEventListener('keydown', (event) => {
      if (event.key === 'Enter' || event.key === ' ') {
        event.preventDefault();
        flip();
      }
    });
  }

  bind(enabled, 'enabled');
  bind(muted, 'muted');
  bind(lowQuality, 'lowQuality');

  try {
    chrome.storage.onChanged.addListener((_changes, area) => {
      if (area === 'local') read();
    });
  } catch (_) {}

  openQuests.addEventListener('click', () => {
    try {
      chrome.tabs.create({ url: 'https://discord.com/quest-home' });
    } catch (_) {}
  });

  read();
});
