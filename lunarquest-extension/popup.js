// LunarQuest Popup Actions
document.addEventListener('DOMContentLoaded', () => {
  const DEFAULTS = { autoAdvance: true, autoClaim: false };

  const openBtn = document.getElementById('open-quests-btn');
  const toggle = document.getElementById('auto-advance');
  const statusText = document.getElementById('status-text');
  const sequenceVal = document.getElementById('sequence-val');

  function render(autoAdvance) {
    if (toggle) toggle.setAttribute('aria-checked', autoAdvance ? 'true' : 'false');
    if (statusText) statusText.textContent = autoAdvance ? 'ACTIVE' : 'PAUSED';
    if (sequenceVal) sequenceVal.textContent = autoAdvance ? 'AUTO · STOP AT END' : 'MANUAL';
  }

  try {
    chrome.storage.local.get(DEFAULTS, (config) => {
      render(config.autoAdvance !== false);
    });
  } catch (_) {
    render(true);
  }

  if (toggle) {
    const flip = () => {
      const next = toggle.getAttribute('aria-checked') !== 'true';
      render(next);
      try {
        chrome.storage.local.set({ autoAdvance: next });
      } catch (_) {}
    };
    toggle.addEventListener('click', flip);
    toggle.addEventListener('keydown', (event) => {
      if (event.key === 'Enter' || event.key === ' ') {
        event.preventDefault();
        flip();
      }
    });
  }

  if (openBtn) {
    openBtn.addEventListener('click', () => {
      // The extension no longer requests the broad "tabs" permission; creating a tab is
      // permitted without it, so we simply open Discord Quests in a new tab.
      try {
        chrome.tabs.create({ url: 'https://discord.com/quest-home' });
      } catch (err) {
        console.error('[LunarQuest] Failed to open Discord quests:', err);
      }
    });
  }
});
