// ==========================================================================
// LUNARQUEST — MINIMALIST MONOCHROME CONTROLLER & AMBIENT ANIMATION
// ==========================================================================

document.addEventListener('DOMContentLoaded', () => {
  let allUsers = [];
  let currentPlatform = 'all';
  let currentSort = 'quests';
  let searchQuery = '';

  // 1. Interactive Monochromatic Canvas Background
  initParticleCanvas();

  // Elements
  const leaderboardBody = document.getElementById('leaderboard-body');
  const searchInput = document.getElementById('search-input');
  const sortSelect = document.getElementById('sort-select');
  const platformButtons = document.querySelectorAll('#platform-filters button');

  // Stats Elements
  const statQuests = document.getElementById('stat-total-quests');
  const statHours = document.getElementById('stat-total-hours');
  const statMinutes = document.getElementById('stat-total-minutes');
  const statUsers = document.getElementById('stat-total-users');
  const statActive = document.getElementById('stat-active-now');
  const statOrbs = document.getElementById('stat-total-orbs');

  // Modals
  const legalModal = document.getElementById('legal-modal');
  const questLogModal = document.getElementById('quest-log-modal');
  const submitModal = document.getElementById('submit-modal');
  const erasureModal = document.getElementById('erasure-modal');
  const securityGateModal = document.getElementById('security-gate-modal');
  const securityGateForm = document.getElementById('security-gate-form');
  const securityKeyInput = document.getElementById('security-key-input');
  const securityAlertBox = document.getElementById('security-alert-box');
  const securityAlertMsg = document.getElementById('security-alert-msg');
  const unlockBtn = document.getElementById('unlock-btn');
  const lockDashboardBtn = document.getElementById('lock-dashboard-btn');
  const toggleKeyVisibilityBtn = document.getElementById('toggle-key-visibility');

  // Modal Triggers
  document.getElementById('open-legal-btn')?.addEventListener('click', () => legalModal.classList.remove('hidden'));
  document.getElementById('open-submit-btn')?.addEventListener('click', () => submitModal.classList.remove('hidden'));
  document.getElementById('open-erasure-btn')?.addEventListener('click', () => erasureModal.classList.remove('hidden'));

  // Close modals
  document.querySelectorAll('.close-modal-btn').forEach(btn => {
    btn.addEventListener('click', () => {
      legalModal?.classList.add('hidden');
      questLogModal?.classList.add('hidden');
      submitModal?.classList.add('hidden');
      erasureModal?.classList.add('hidden');
    });
  });

  [legalModal, questLogModal, submitModal, erasureModal].forEach(modal => {
    if (modal) {
      modal.addEventListener('click', (e) => {
        if (e.target === modal) modal.classList.add('hidden');
      });
    }
  });

  // Auth Status Check (Master Pass: Him@2009@Lunar)
  function checkAuthStatus() {
    const token = sessionStorage.getItem('lunar_auth_token');
    if (token) {
      if (securityGateModal) securityGateModal.classList.add('hidden');
      fetchStats();
      fetchLeaderboard();
      return true;
    } else {
      if (securityGateModal) securityGateModal.classList.remove('hidden');
      return false;
    }
  }

  // Toggle Password Visibility
  if (toggleKeyVisibilityBtn && securityKeyInput) {
    toggleKeyVisibilityBtn.addEventListener('click', () => {
      securityKeyInput.type = securityKeyInput.type === 'password' ? 'text' : 'password';
    });
  }

  // Handle Security Gate Form
  if (securityGateForm) {
    securityGateForm.addEventListener('submit', async (e) => {
      e.preventDefault();
      const enteredKey = securityKeyInput.value.trim();
      if (!enteredKey) return;

      unlockBtn.disabled = true;
      unlockBtn.textContent = 'Verifying...';
      securityAlertBox.classList.add('hidden');

      try {
        const res = await fetch('/api/auth/verify', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ password: enteredKey })
        });
        const data = await res.json();

        if (res.ok && data.success) {
          sessionStorage.setItem('lunar_auth_token', data.token);
          securityGateModal.classList.add('hidden');
          fetchStats();
          fetchLeaderboard();
        } else {
          // WRONG PASSWORD: Show incident dispatch alert to 1572149879281688636
          securityAlertMsg.textContent = data.error || 'ACCESS DENIED: Incident dispatched to Lunar Security ID 1572149879281688636.';
          securityAlertBox.classList.remove('hidden');
          securityKeyInput.value = '';
          securityKeyInput.focus();
        }
      } catch (err) {
        securityAlertMsg.textContent = 'Network error: ' + err.message;
        securityAlertBox.classList.remove('hidden');
      } finally {
        unlockBtn.disabled = false;
        unlockBtn.textContent = 'Authenticate & Unlock';
      }
    });
  }

  // Lock Dashboard Control
  if (lockDashboardBtn) {
    lockDashboardBtn.addEventListener('click', () => {
      sessionStorage.removeItem('lunar_auth_token');
      securityAlertBox.classList.add('hidden');
      securityKeyInput.value = '';
      securityGateModal.classList.remove('hidden');
    });
  }

  // Initial Auth Check
  checkAuthStatus();

  // Search & Filter Listeners
  if (searchInput) {
    searchInput.addEventListener('input', (e) => {
      searchQuery = e.target.value.trim().toLowerCase();
      renderLeaderboard();
    });
  }

  if (sortSelect) {
    sortSelect.addEventListener('change', (e) => {
      currentSort = e.target.value;
      renderLeaderboard();
    });
  }

  platformButtons.forEach(btn => {
    btn.addEventListener('click', () => {
      platformButtons.forEach(b => b.classList.remove('active'));
      btn.classList.add('active');
      currentPlatform = btn.dataset.platform;
      renderLeaderboard();
    });
  });

  // Fetch Global Stats
  async function fetchStats() {
    try {
      const res = await fetch('/api/stats');
      const data = await res.json();
      if (data.success && data.stats) {
        animateCounter(statQuests, data.stats.totalQuests);
        animateCounter(statHours, data.stats.totalHours, 'h');
        if (statMinutes) statMinutes.textContent = Number(data.stats.totalMinutes).toLocaleString();
        animateCounter(statUsers, data.stats.totalUsers);
        if (statActive) statActive.textContent = data.stats.activeNow;
        if (statOrbs) statOrbs.textContent = Number(data.stats.totalOrbs).toLocaleString();
      }
    } catch (err) {
      console.warn('API fetch notice:', err);
    }
  }

  // Fetch Leaderboard
  async function fetchLeaderboard() {
    try {
      const res = await fetch('/api/leaderboard');
      const data = await res.json();
      if (data.success && data.users) {
        allUsers = data.users;
        renderLeaderboard();
      }
    } catch (err) {
      console.error('Failed to load leaderboard:', err);
      leaderboardBody.innerHTML = `
        <tr>
          <td colspan="8" style="text-align: center; padding: 2rem; color: #f43f5e; font-family: var(--font-mono); font-size: 0.75rem;">
            Unable to connect to edge API.
          </td>
        </tr>
      `;
    }
  }

  // Render Table Rows
  function renderLeaderboard() {
    let filtered = [...allUsers];

    if (currentPlatform !== 'all') {
      filtered = filtered.filter(u => u.platform.toLowerCase().includes(currentPlatform.toLowerCase()));
    }

    if (searchQuery) {
      filtered = filtered.filter(u =>
        u.username.toLowerCase().includes(searchQuery) ||
        u.favorite_game.toLowerCase().includes(searchQuery)
      );
    }

    if (currentSort === 'minutes') {
      filtered.sort((a, b) => b.total_minutes - a.total_minutes);
    } else if (currentSort === 'recent') {
      filtered.sort((a, b) => new Date(b.last_active_at) - new Date(a.last_active_at));
    } else {
      filtered.sort((a, b) => b.total_quests - a.total_quests);
    }

    if (filtered.length === 0) {
      leaderboardBody.innerHTML = `
        <tr>
          <td colspan="8" style="text-align: center; padding: 3rem; color: var(--text-muted); font-family: var(--font-mono); font-size: 0.75rem;">
            No records match current filter.
          </td>
        </tr>
      `;
      return;
    }

    leaderboardBody.innerHTML = filtered.map((user, idx) => {
      const rank = idx + 1;
      let rankClass = 'rank-other';
      if (rank === 1) rankClass = 'rank-1';
      else if (rank === 2) rankClass = 'rank-2';
      else if (rank === 3) rankClass = 'rank-3';

      const progressPercent = Math.min(100, Math.round((user.total_quests / 50) * 100));

      return `
        <tr>
          <td style="text-align: center;">
            <span class="rank-badge ${rankClass}">#${rank}</span>
          </td>
          <td>
            <div class="user-cell">
              <div class="user-badge">${user.avatar_badge || '🌙'}</div>
              <div>
                <div class="user-name">
                  ${escapeHtml(user.username)}
                  <span style="font-size: 0.6rem; color: var(--text-muted);">&bull; v${user.client_version || '1.1.0'}</span>
                </div>
                <div class="user-meta">${formatRelativeTime(user.last_active_at)}</div>
              </div>
            </div>
          </td>
          <td>
            <span class="platform-pill">${escapeHtml(user.platform)}</span>
          </td>
          <td style="text-align: center;">
            <strong style="color: #ffffff; font-family: var(--font-mono); font-size: 0.9rem;">${user.total_quests}</strong>
            <div class="mini-progress">
              <div class="mini-progress-fill" style="width: ${progressPercent}%"></div>
            </div>
          </td>
          <td style="font-family: var(--font-mono); font-size: 0.75rem; color: var(--text-secondary);">
            ${user.total_minutes}m
          </td>
          <td style="font-family: var(--font-mono); font-size: 0.75rem; color: #ffffff;">
            ${Number(user.total_orbs).toLocaleString()}
          </td>
          <td>
            <div style="font-size: 0.75rem; color: var(--text-secondary);">${escapeHtml(user.favorite_game)}</div>
          </td>
          <td style="text-align: right;">
            <button class="inspect-btn mono-btn" data-user-id="${user.id}" style="padding: 0.25rem 0.6rem; font-size: 0.65rem;">
              Logs &rarr;
            </button>
          </td>
        </tr>
      `;
    }).join('');

    document.querySelectorAll('.inspect-btn').forEach(btn => {
      btn.addEventListener('click', () => openQuestLog(btn.dataset.userId));
    });
  }

  // Open Quest History
  async function openQuestLog(userId) {
    const user = allUsers.find(u => u.id === userId);
    if (!user) return;

    document.getElementById('modal-user-name').textContent = user.username;
    document.getElementById('modal-user-platform').textContent = `${user.platform} • ${user.total_quests} Quests • ${user.total_minutes} Minutes`;
    document.getElementById('modal-user-badge').textContent = user.avatar_badge || '🌙';

    const container = document.getElementById('modal-quest-logs-container');
    container.innerHTML = `<div style="text-align: center; padding: 2rem; color: var(--text-muted); font-size: 0.75rem; font-family: var(--font-mono);">Loading telemetry...</div>`;
    questLogModal.classList.remove('hidden');

    try {
      const res = await fetch(`/api/user/logs?userId=${userId}`);
      const data = await res.json();
      if (data.success && data.logs && data.logs.length > 0) {
        container.innerHTML = data.logs.map(log => `
          <div style="padding: 0.75rem 1rem; border-radius: 8px; background: rgba(255,255,255,0.02); border: 1px solid var(--border-subtle); display: flex; align-items: center; justify-content: space-between;">
            <div>
              <strong style="color: #ffffff; font-size: 0.8rem; display: block;">${escapeHtml(log.game_name)}</strong>
              <span style="font-size: 0.7rem; color: var(--text-secondary); font-family: var(--font-mono);">${escapeHtml(log.quest_title)}</span>
              <div style="font-size: 0.65rem; color: var(--text-muted); font-family: var(--font-mono); margin-top: 0.2rem;">${formatRelativeTime(log.completed_at)}</div>
            </div>
            <div style="text-align: right; font-family: var(--font-mono); font-size: 0.75rem;">
              <span style="color: #ffffff; font-weight: 700;">+${log.orbs_earned} Orbs</span>
              <span style="display: block; font-size: 0.65rem; color: var(--text-muted);">${log.duration_minutes}m run</span>
            </div>
          </div>
        `).join('');
      } else {
        container.innerHTML = `
          <div style="text-align: center; padding: 2rem; color: var(--text-muted); font-size: 0.75rem; font-family: var(--font-mono);">
            No individual telemetry logs retained.
          </div>
        `;
      }
    } catch (err) {
      container.innerHTML = `<div style="color: #f43f5e; font-size: 0.75rem; text-align: center;">Error querying logs.</div>`;
    }
  }

  // Handle Quest Submit Form
  const submitForm = document.getElementById('quest-submit-form');
  if (submitForm) {
    submitForm.addEventListener('submit', async (e) => {
      e.preventDefault();
      const username = document.getElementById('input-username').value.trim();
      const platform = document.getElementById('input-platform').value;
      const avatarBadge = document.getElementById('input-badge').value;
      const gameRaw = document.getElementById('input-game').value.split('|');
      const hasOptedIn = document.getElementById('input-optin').checked;

      const submitBtn = document.getElementById('submit-quest-btn');
      submitBtn.textContent = 'Broadcasting...';
      submitBtn.disabled = true;

      try {
        const res = await fetch('/api/telemetry/quest-complete', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            username,
            platform,
            avatarBadge,
            gameName: gameRaw[0],
            questTitle: gameRaw[1],
            gameId: gameRaw[2],
            durationMinutes: 15,
            orbsEarned: 700,
            hasOptedIn
          })
        });
        const result = await res.json();
        if (res.ok && result.success) {
          submitModal.classList.add('hidden');
          submitForm.reset();
          await fetchStats();
          await fetchLeaderboard();
        } else {
          alert('Error: ' + (result.error || 'Failed to submit'));
        }
      } catch (err) {
        alert('Network error: ' + err.message);
      } finally {
        submitBtn.textContent = 'Broadcast';
        submitBtn.disabled = false;
      }
    });
  }

  // Handle GDPR Erasure Form
  const erasureForm = document.getElementById('erasure-form');
  if (erasureForm) {
    erasureForm.addEventListener('submit', async (e) => {
      e.preventDefault();
      const username = document.getElementById('erasure-username').value.trim();
      if (!confirm(`Permanently erase all leaderboard records for "${username}"?`)) return;

      try {
        const res = await fetch('/api/user/delete', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ username })
        });
        const data = await res.json();
        if (res.ok && data.success) {
          erasureModal.classList.add('hidden');
          erasureForm.reset();
          await fetchStats();
          await fetchLeaderboard();
          alert('GDPR Erasure Complete.');
        } else {
          alert(data.error || 'Could not find record.');
        }
      } catch (err) {
        alert('Error: ' + err.message);
      }
    });
  }

  // Animated Counter Effect
  function animateCounter(el, target, suffix = '') {
    if (!el) return;
    const start = 0;
    const duration = 800;
    const startTime = performance.now();

    function update(time) {
      const elapsed = time - startTime;
      const progress = Math.min(elapsed / duration, 1);
      // Ease out cubic
      const ease = 1 - Math.pow(1 - progress, 3);
      const current = Math.floor(start + (target - start) * ease);
      el.textContent = current.toLocaleString() + suffix;
      if (progress < 1) {
        requestAnimationFrame(update);
      } else {
        el.textContent = target.toLocaleString() + suffix;
      }
    }
    requestAnimationFrame(update);
  }

  // Ambient Monochromatic Particle Canvas
  function initParticleCanvas() {
    const canvas = document.getElementById('bg-canvas');
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    let width, height;
    let particles = [];

    function resize() {
      width = canvas.width = window.innerWidth;
      height = canvas.height = window.innerHeight;
    }
    window.addEventListener('resize', resize);
    resize();

    // Create 45 ambient stars/particles
    for (let i = 0; i < 45; i++) {
      particles.push({
        x: Math.random() * width,
        y: Math.random() * height,
        radius: Math.random() * 1.2 + 0.3,
        alpha: Math.random() * 0.5 + 0.1,
        speedY: (Math.random() - 0.5) * 0.25,
        speedX: (Math.random() - 0.5) * 0.25
      });
    }

    function render() {
      ctx.clearRect(0, 0, width, height);

      // Subtle faint grid lines
      ctx.strokeStyle = 'rgba(255, 255, 255, 0.015)';
      ctx.lineWidth = 1;
      const step = 80;
      for (let x = 0; x < width; x += step) {
        ctx.beginPath();
        ctx.moveTo(x, 0);
        ctx.lineTo(x, height);
        ctx.stroke();
      }
      for (let y = 0; y < height; y += step) {
        ctx.beginPath();
        ctx.moveTo(0, y);
        ctx.lineTo(width, y);
        ctx.stroke();
      }

      // Draw particles
      particles.forEach(p => {
        p.x += p.speedX;
        p.y += p.speedY;
        if (p.x < 0) p.x = width;
        if (p.x > width) p.x = 0;
        if (p.y < 0) p.y = height;
        if (p.y > height) p.y = 0;

        ctx.fillStyle = `rgba(255, 255, 255, ${p.alpha})`;
        ctx.beginPath();
        ctx.arc(p.x, p.y, p.radius, 0, Math.PI * 2);
        ctx.fill();
      });

      requestAnimationFrame(render);
    }
    render();
  }

  // Helpers
  function formatRelativeTime(dateStr) {
    if (!dateStr) return 'Recently';
    const diff = Math.floor((new Date() - new Date(dateStr)) / 1000);
    if (diff < 60) return 'Just now';
    if (diff < 3600) return `${Math.floor(diff / 60)}m ago`;
    if (diff < 86400) return `${Math.floor(diff / 3600)}h ago`;
    return `${Math.floor(diff / 86400)}d ago`;
  }

  function escapeHtml(str) {
    return String(str || '').replace(/[&<>'"]/g,
      tag => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', "'": '&#39;', '"': '&quot;' }[tag] || tag)
    );
  }
});
