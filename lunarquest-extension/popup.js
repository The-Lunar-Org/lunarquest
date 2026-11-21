// LunarQuest Popup Actions — honest, local status only.
document.addEventListener('DOMContentLoaded', () => {
  const DEFAULTS = {
    autoAdvance: true,
    autoClaim: false,
    running: true,
    completedCount: 0,
    lastCompleted: '',
    updateAvailable: '',
    installedVersion: '',
  };

  const openBtn = document.getElementById('open-quests-btn');
  const enabledToggle = document.getElementById('enabled');
  const toggle = document.getElementById('auto-advance');
  const statusText = document.getElementById('status-text');
  const sequenceVal = document.getElementById('sequence-val');
  const completedCount = document.getElementById('completed-count');
  const lastCompleted = document.getElementById('last-completed');
  const updateCard = document.getElementById('update-card');
  const updateDetail = document.getElementById('update-detail');
  const reloadBtn = document.getElementById('reload-btn');
  const brandVersion = document.querySelector('.brand-text span');

  function render(running, autoAdvance) {
    if (enabledToggle) enabledToggle.setAttribute('aria-checked', running ? 'true' : 'false');
    if (toggle) {
      toggle.setAttribute('aria-checked', autoAdvance ? 'true' : 'false');
      toggle.setAttribute('aria-disabled', running ? 'false' : 'true');
      toggle.style.opacity = running ? '1' : '0.4';
    }
    if (statusText) statusText.textContent = running ? (autoAdvance ? 'ACTIVE' : 'PAUSED') : 'OFF';
    if (sequenceVal) {
      sequenceVal.textContent = !running ? 'DISABLED' : autoAdvance ? 'AUTO · STOP AT END' : 'MANUAL';
    }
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

  function renderUpdate(state) {
    const available = String(state.updateAvailable || '').trim();
    if (updateCard) updateCard.hidden = !available;
    if (updateDetail && available) {
      updateDetail.textContent = `v${available} is ready. Reload to apply it.`;
    }
  }

  function read() {
    try {
      const installed = chrome.runtime.getManifest().version;
      if (brandVersion) brandVersion.textContent = `COMPANION \u2022 v${installed}`;
    } catch (_) {}
    try {
      chrome.storage.local.get(DEFAULTS, (state) => {
        render(state.running !== false, state.autoAdvance !== false);
        renderSession(state);
        renderUpdate(state);
      });
    } catch (_) {
      render(true, true);
      renderSession(DEFAULTS);
      renderUpdate(DEFAULTS);
    }
  }

  read();

  // Reflect changes from the page (completions) and other popup actions in real time.
  try {
    chrome.storage.onChanged.addListener((changes, area) => {
      if (area === 'local') read();
    });
  } catch (_) {}

  function bindToggle(element, onChange) {
    if (!element) return;
    const flip = () => {
      const next = element.getAttribute('aria-checked') !== 'true';
      onChange(next);
    };
    element.addEventListener('click', flip);
    element.addEventListener('keydown', (event) => {
      if (event.key === 'Enter' || event.key === ' ') {
        event.preventDefault();
        flip();
      }
    });
  }

  // Master switch: stops the sequencer and restores Discord's native behaviour immediately.
  bindToggle(enabledToggle, (running) => {
    const autoAdvance = toggle ? toggle.getAttribute('aria-checked') === 'true' : true;
    render(running, autoAdvance);
    try {
      chrome.storage.local.set({ running });
    } catch (_) {}
  });

  bindToggle(toggle, (autoAdvance) => {
    const running = enabledToggle ? enabledToggle.getAttribute('aria-checked') === 'true' : true;
    render(running, autoAdvance);
    try {
      chrome.storage.local.set({ autoAdvance });
    } catch (_) {}
  });

  if (reloadBtn) {
    reloadBtn.addEventListener('click', () => {
      try {
        chrome.runtime.reload();
      } catch (_) {}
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
