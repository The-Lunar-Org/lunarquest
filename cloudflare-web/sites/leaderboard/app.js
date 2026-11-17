const formatter = new Intl.NumberFormat("en-US");

const elements = {
  heroStatus: document.getElementById("hero-status"),
  ledgerState: document.getElementById("ledger-state"),
  privacyState: document.getElementById("privacy-state"),
  users: document.getElementById("stat-users"),
  orbs: document.getElementById("stat-orbs"),
  quests: document.getElementById("stat-quests"),
  hours: document.getElementById("stat-hours"),
  active: document.getElementById("stat-active"),
  empty: document.getElementById("empty-ledger"),
  tableWrap: document.getElementById("table-wrap"),
  tableBody: document.getElementById("leaderboard-body"),
  tools: document.getElementById("ledger-tools"),
  search: document.getElementById("search"),
  sort: document.getElementById("sort"),
  count: document.getElementById("ledger-count"),
  updated: document.getElementById("ledger-updated"),
  refreshBtn: document.getElementById("refresh-btn"),
};

const state = {
  users: [],
  status: "loading",
  query: "",
  sort: "quests",
};

function setStatus(status) {
  state.status = status;
  const label = status === "live" ? "Live" : status === "in_build" ? "In build" : status === "offline" ? "Edge offline" : "Connecting";
  elements.ledgerState.textContent = label;
  elements.heroStatus.innerHTML = `<span class="status-dot" aria-hidden="true"></span><span>${label}</span>`;
  elements.privacyState.textContent = label;
  document.querySelectorAll(".section-state").forEach((node) => {
    if (node !== elements.ledgerState) node.textContent = label;
  });
}

function setMetric(element, value) {
  element.textContent = value === null ? "—" : formatter.format(value);
}

function renderUsers() {
  let rows = [...state.users];

  if (state.query) {
    const query = state.query.toLowerCase();
    rows = rows.filter(
      (user) =>
        String(user.display_name).toLowerCase().includes(query) ||
        String(user.favorite_game).toLowerCase().includes(query)
    );
  }

  if (state.sort === "orbs") {
    rows.sort((a, b) => Number(b.total_orbs || 0) - Number(a.total_orbs || 0));
  } else if (state.sort === "minutes") {
    rows.sort((a, b) => Number(b.total_minutes || 0) - Number(a.total_minutes || 0));
  } else {
    rows.sort((a, b) => Number(b.total_quests || 0) - Number(a.total_quests || 0));
  }

  const hasRows = rows.length > 0;
  elements.empty.hidden = hasRows;
  elements.tableWrap.hidden = !hasRows;
  elements.tools.hidden = !hasRows;
  elements.count.textContent = `${rows.length} verified record${rows.length === 1 ? "" : "s"}`;

  elements.tableBody.replaceChildren();

  if (!hasRows) return;

  rows.forEach((user, index) => {
    const rank = index + 1;
    const platform = String(user.platform || "Desktop");
    const initials = String(user.display_name || "LR")
      .replace(/[^a-z0-9]/gi, "")
      .slice(0, 2)
      .toUpperCase();

    const row = document.createElement("tr");

    const rankCell = document.createElement("td");
    const rankBadge = document.createElement("span");
    rankBadge.className = "rank";
    rankBadge.textContent = String(rank).padStart(2, "0");
    rankCell.append(rankBadge);

    const runnerCell = document.createElement("td");
    const runner = document.createElement("div");
    runner.className = "runner";
    const mark = document.createElement("div");
    mark.className = "runner-mark";
    mark.textContent = initials;
    const runnerText = document.createElement("div");
    const name = document.createElement("div");
    name.className = "runner-name";
    name.textContent = user.display_name || "Verified runner";
    const game = document.createElement("div");
    game.className = "runner-game";
    game.textContent = user.favorite_game || "General quests";
    runnerText.append(name, game);
    runner.append(mark, runnerText);
    runnerCell.append(runner);

    const platformCell = document.createElement("td");
    platformCell.textContent = platform;

    const questsCell = document.createElement("td");
    questsCell.textContent = formatter.format(Number(user.total_quests || 0));

    const timeCell = document.createElement("td");
    const minutes = Number(user.total_minutes || 0);
    timeCell.textContent = `${Math.floor(minutes / 60)}h ${minutes % 60}m`;

    const orbsCell = document.createElement("td");
    orbsCell.textContent = formatter.format(Number(user.total_orbs || 0));

    const gameCell = document.createElement("td");
    gameCell.textContent = user.favorite_game || "General quests";

    row.append(rankCell, runnerCell, platformCell, questsCell, timeCell, orbsCell, gameCell);
    elements.tableBody.append(row);
  });
}

async function fetchJson(path) {
  const controller = new AbortController();
  const timeout = window.setTimeout(() => controller.abort(), 4000);
  try {
    const response = await fetch(path, {
      headers: { Accept: "application/json" },
      signal: controller.signal,
      cache: "no-store",
    });
    if (!response.ok) throw new Error(`HTTP ${response.status}`);
    return await response.json();
  } finally {
    window.clearTimeout(timeout);
  }
}

async function load() {
  try {
    const [statsPayload, leaderboardPayload] = await Promise.all([
      fetchJson("/api/stats"),
      fetchJson("/api/leaderboard?limit=50"),
    ]);

    if (!statsPayload?.success || !statsPayload?.stats) throw new Error("Invalid stats response");
    if (!leaderboardPayload?.success || !Array.isArray(leaderboardPayload.users)) {
      throw new Error("Invalid leaderboard response");
    }

    setStatus(statsPayload.leaderboardStatus === "live" ? "live" : "in_build");
    setMetric(elements.users, Number(statsPayload.stats.totalUsers) || 0);
    setMetric(elements.orbs, Number(statsPayload.stats.totalOrbs) || 0);
    setMetric(elements.quests, Number(statsPayload.stats.totalQuests) || 0);
    setMetric(elements.hours, Number(statsPayload.stats.totalHours) || 0);
    elements.active.textContent = `${Number(statsPayload.stats.activeNow) || 0} active now / edge ledger`;

    state.users = leaderboardPayload.users;
    renderUsers();
    elements.updated.textContent = `Synced ${new Date().toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" })}`;
  } catch {
    setStatus("offline");
    [elements.users, elements.orbs, elements.quests, elements.hours].forEach((node) => setMetric(node, null));
    elements.active.textContent = "No cached fallback";
    state.users = [];
    renderUsers();
    elements.updated.textContent = "Edge response unavailable";
  }
}

elements.search?.addEventListener("input", (event) => {
  state.query = event.target.value.trim();
  renderUsers();
});

elements.sort?.addEventListener("change", (event) => {
  state.sort = event.target.value;
  renderUsers();
});

elements.refreshBtn?.addEventListener("click", async () => {
  elements.refreshBtn.disabled = true;
  elements.refreshBtn.textContent = "Refreshing";
  await load();
  elements.refreshBtn.disabled = false;
  elements.refreshBtn.textContent = "Refresh";
});

load();
