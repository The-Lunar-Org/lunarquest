// LunarQuest Popup Actions
document.addEventListener('DOMContentLoaded', () => {
  const btn = document.getElementById('open-quests-btn');
  if (btn) {
    btn.addEventListener('click', async () => {
      const targetUrl = 'https://discord.com/quest-home';
      try {
        // Query all tabs to find an existing Discord session
        const tabs = await chrome.tabs.query({});
        const discordTab = tabs.find(t => t.url && t.url.includes('discord.com'));

        if (discordTab && discordTab.id) {
          // If Discord is already open, navigate to Quests tab and bring to front
          await chrome.tabs.update(discordTab.id, {
            active: true,
            url: targetUrl,
          });
          if (discordTab.windowId) {
            await chrome.windows.update(discordTab.windowId, { focused: true });
          }
        } else {
          // Otherwise open a new Discord Quests tab
          await chrome.tabs.create({ url: targetUrl });
        }
      } catch (err) {
        // Fallback in case of unexpected permission or query error
        console.error('[LunarQuest] Failed to query tabs, opening directly:', err);
        chrome.tabs.create({ url: targetUrl });
      }
    });
  }
});
