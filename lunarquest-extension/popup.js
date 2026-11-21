// LunarQuest Popup Actions — honest, local status only.
document.addEventListener('DOMContentLoaded', () => {
  const DEFAULTS = { autoAdvance: true, autoClaim: false, completedCount: 0, lastCompleted: '' };

  const openBtn = document.getElementById('open-quests-btn');
  const toggle = document.getElementById('auto-advance');
  const statusText = document.getElementById('status-text');
  const sequenceVal = document.getElementById('sequence-val');
  const completedCount = document.getElementById('completed-count');
  const lastCompleted = document.getElementById('last-completed');

  function render(autoAdvance) {
    if (toggle) toggle.setAttribute('aria-checked', autoAdvance ? 'true' : 'false');
    if (statusText) statusText.textContent = autoAdvance ? 'ACTIVE' : 'PAUSED';
    if (sequenceVal) sequenceVal.textContent = autoAdvance ? 'AUTO · STOP AT END' : 'MANUAL';
  }

  function renderSession(state) {
    if (completedCount) {
      completedCount.textContent = String(Math.max(0, Number(state.completedCount) || 0));
    }
    if (lastCompleted) {
      const title = String(state.lastCompleted || '').trim();
      lastCompleted.textContent = title || '\u2014';
      lastCompleted.title = title;
    }
  }

  try {
    chrome.storage.local.get(DEFAULTS, (state) => {
      render(state.autoAdvance !== false);
      renderSession(state);
    });
  } catch (_) {
    render(true);
    renderSession(DEFAULTS);
  }

  // Reflect completions reported by the page in real time.
  try {
    chrome.storage.onChanged.addListener((changes, area) => {
      if (area !== 'local') return;
      if ('completedCount' in changes || 'lastCompleted' in changes) {
        chrome.storage.local.get(DEFAULTS, (state) => renderSession(state));
      }
    });
  } catch (_) {}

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
      // The extension does not request the broad "tabs" permission; creating a tab is permitted
      // without it, so we simply open Discord Quests in a new tab.
      try {
        chrome.tabs.create({ url: 'https://discord.com/quest-home' });
      } catch (err) {
        console.error('[LunarQuest] Failed to open Discord quests:', err);
      }
    });
  }
});
