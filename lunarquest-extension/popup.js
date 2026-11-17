// LunarQuest Popup Actions
document.addEventListener('DOMContentLoaded', () => {
  const btn = document.getElementById('open-quests-btn');
  if (btn) {
    btn.addEventListener('click', () => {
      // Find or create Discord tab
      chrome.tabs.query({ url: '*://discord.com/*' }, (tabs) => {
        if (tabs && tabs.length > 0) {
          chrome.tabs.update(tabs[0].id, { active: true });
        } else {
          chrome.tabs.create({ url: 'https://discord.com/channels/@me' });
        }
      });
    });
  }
});
