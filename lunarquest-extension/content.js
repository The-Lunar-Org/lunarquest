// LunarQuest Chrome Companion — Zero-Effort Background Video Quest Completer
(function() {
  // Inject script into page context to override Document properties safely
  const script = document.createElement('script');
  script.textContent = `
    (function() {
      try {
        Object.defineProperty(document, 'hidden', { get: () => false, configurable: true });
        Object.defineProperty(document, 'visibilityState', { get: () => 'visible', configurable: true });
        window.addEventListener('visibilitychange', (e) => e.stopImmediatePropagation(), true);
        window.addEventListener('blur', (e) => e.stopImmediatePropagation(), true);
      } catch (e) {}

      // Keep videos unpaused and muted at reliable 1.0x rate (avoids 400 Bad Request)
      function maintainPlayback() {
        const videos = document.querySelectorAll('video');
        videos.forEach(v => {
          v.muted = true;
          v.playbackRate = 1.0;
          if (v.paused) {
            v.play().catch(() => {});
          }
        });
      }

      setInterval(maintainPlayback, 1000);
      const observer = new MutationObserver(maintainPlayback);
      observer.observe(document.documentElement, { childList: true, subtree: true });

      // Notify on screen
      let bannerShown = false;
      function showBanner() {
        if (bannerShown || document.querySelectorAll('video').length === 0) return;
        bannerShown = true;
        const banner = document.createElement('div');
        banner.id = 'lunarquest-pill';
        banner.style.cssText = 'position:fixed;top:16px;right:16px;z-index:9999999;background:rgba(15,23,42,0.95);border:1px solid rgba(56,189,248,0.4);color:#f8fafc;padding:10px 14px;border-radius:12px;font-family:-apple-system,BlinkMacSystemFont,"Segoe UI",Roboto,sans-serif;font-size:12px;display:flex;align-items:center;gap:8px;box-shadow:0 10px 25px -5px rgba(0,0,0,0.5);backdrop-filter:blur(8px);pointer-events:none;transition:opacity 0.5s ease;';
        banner.innerHTML = '<span style="color:#38bdf8;font-size:16px;">🌙</span><div><strong style="color:#ffffff;">LunarQuest Active</strong> &bull; <span style="color:#38bdf8;">Background Mode</span><br><span style="color:#94a3b8;font-size:11px;">Muted &bull; Real-time Pacing &bull; Zero 400 Errors</span></div>';
        document.body.appendChild(banner);
        setTimeout(() => {
          banner.style.opacity = '0';
          setTimeout(() => banner.remove(), 600);
        }, 8000);
      }

      setInterval(showBanner, 2000);
      console.log('%c[LunarQuest]%c Background Video Companion initialized. Tab-focus spoofing active.', 'color:#38bdf8;font-weight:bold;', 'color:#22c55e;');
    })();
  `;
  (document.head || document.documentElement).appendChild(script);
  script.remove();
})();
