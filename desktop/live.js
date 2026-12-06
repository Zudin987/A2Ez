"use strict";

(() => {
  const host = window.chrome?.webview;
  const byId = id => document.getElementById(id);
  const send = (type, fields = {}) => host?.postMessage({ type, ...fields });
  const { A2EzLive: live, A2EzSettings: settings, A2EzSettingsUI: ui, A2EzClassIcons: classes } = window;
  const root = document.documentElement;
  const dialog = byId("settings");
  const connectionForm = byId("live-connection");
  const connectionButton = byId("connection-open");
  const sourceUrl = byId("source-url");
  const party = byId("party");
  const workspace = byId("live-workspace");
  const stateText = byId("live-state");
  const rowTemplate = byId("live-row");
  const metricButtons = [...document.querySelectorAll("[data-metric]")];
  const reducedMotion = matchMedia("(prefers-reduced-motion: reduce)");
  const partyLabels = { dps: "Feed DPS", damage: "Feed damage", hps: "Feed HPS" };
  const statuses = {
    unset: "Finding A2Tools on this PC…",
    host: "Open A2Tools on this PC to start.",
    enable: "In A2Tools, turn on Stream overlay under Settings → Streaming. A2Ez will connect automatically.",
    settings: "A2Ez is waiting for the A2Tools stream settings. Check Settings → Streaming in A2Tools.",
    connecting: "Connecting to A2Tools…",
    connected: "Connected to A2Tools. Waiting for combat.",
    offline: "A2Tools feed unavailable. Check Settings → Streaming.",
    key: "A2Tools rejected the link. Copy the current Meter link.",
    version: "This A2Tools feed is unsupported. Update A2Tools.",
  };
  const rows = new Map();
  const integer = new Intl.NumberFormat("en", { maximumFractionDigits: 0 });
  const compact = new Intl.NumberFormat("en", { notation: "compact", maximumFractionDigits: 1 });
  const percent = new Intl.NumberFormat("en", { style: "percent", maximumFractionDigits: 1 });
  const fields = settings.fields;
  const group = (...keys) => Object.fromEntries(keys.map(key => [key, fields[key]]));
  const sections = {
    meter: {
      label: "Meter",
      groups: [
        ["Rankings", group("metric", "maxPlayers", "pinSelf", "anonymous")],
        ["Display", { showCp: ["A2Tools stat beside names", true], ...group("showShare", "showHp", "compactNumbers", "rateSuffix") }],
      ],
    },
    appearance: {
      label: "Appearance",
      groups: [
        ["Layout", group("density", "width", "spacing", "titleSize")],
        ...settings.sections.appearance.groups.slice(1),
      ],
    },
  };

  let storage;
  try { storage = window.localStorage; } catch { /* Preferences still apply for the current session. */ }
  let preferences = settings.load(storage);
  let metric = preferences.metric;
  let snapshot;
  let status = "unset";
  let icons = {};
  let lastSize;
  let verifyWindow = false;

  function resize() {
    const width = dialog.open ? Math.max(preferences.width, 510) : preferences.width;
    const height = dialog.open ? 610 : Math.ceil(workspace.getBoundingClientRect().height);
    const key = width + "x" + height;
    if (key === lastSize) return;
    lastSize = key;
    send("resize", { width, height });
  }

  function openConnection(open) {
    connectionForm.hidden = !open;
    connectionButton.setAttribute("aria-expanded", String(open));
    if (open) sourceUrl.focus({ preventScroll: true });
  }

  function text(node, value) {
    if (node.textContent !== value) node.textContent = value;
  }

  function createRow() {
    const node = rowTemplate.content.firstElementChild.cloneNode(true);
    return {
      node,
      line: node.firstElementChild,
      rank: node.querySelector(".rank"),
      icon: node.querySelector(".class-icon"),
      bar: node.querySelector(".bar-fill"),
      name: node.querySelector(".row-name"),
      cp: node.querySelector(".combat-power"),
      value: node.querySelector(".row-value"),
      share: node.querySelector(".row-share"),
      animation: null,
    };
  }

  function renderRows(data) {
    const { visible, total, max } = data ? live.rank(data, metric, preferences.maxPlayers, preferences.pinSelf) :
      { visible: [], total: 0, max: 0 };
    const format = preferences.compactNumbers ? compact : integer;
    const suffix = metric !== "damage" && preferences.rateSuffix ? "/s" : "";
    const nextIds = new Set(visible.map(row => row.player.id));
    const animate = !preferences.reduceMotion && !reducedMotion.matches;
    const previous = new Map();
    for (const [id, row] of rows) {
      if (!nextIds.has(id)) {
        row.node.remove();
        rows.delete(id);
      } else if (animate) previous.set(id, row.node.getBoundingClientRect().top);
      else row.animation?.cancel();
    }

    visible.forEach(({ player, value, rank }, index) => {
      if (!rows.has(player.id)) rows.set(player.id, createRow());
      const row = rows.get(player.id);
      const name = preferences.anonymous ? "Player " + player.displayNumber : player.name;
      const job = player.job[0].toUpperCase() + player.job.slice(1);
      row.line.dataset.class = classes.apply(row.icon, job, icons[player.job]);
      row.line.dataset.self = String(player.local);
      row.line.dataset.pattern = index % 2 ? "shifted" : "base";
      text(row.name, name);
      row.name.title = name;
      row.cp.hidden = !preferences.showCp || !player.cp;
      text(row.cp, player.cp);
      row.cp.title = "A2Tools party stat " + player.cp;
      text(row.rank, String(rank));
      text(row.value, format.format(value) + suffix);
      row.value.title = integer.format(value) + suffix;
      text(row.share, total ? percent.format(value / total) : "–");
      row.share.hidden = !preferences.showShare;
      row.bar.style.transform = "scaleX(" + (max ? value / max : 0) + ")";
      if (party.children[index] !== row.node) {
        party.insertBefore(row.node, party.children[index] ?? null);
      }
    });

    for (const [id, top] of previous) {
      const row = rows.get(id);
      const offset = top - row.node.getBoundingClientRect().top;
      if (!offset) continue;
      row.animation?.cancel();
      row.animation = row.node.animate([{ transform: "translateY(" + offset + "px)" }, { transform: "translateY(0)" }],
        { duration: 200, easing: "cubic-bezier(.22, 1, .36, 1)" });
    }
    text(byId("party-total-label"), partyLabels[metric]);
    text(byId("party-total-value"), visible.length ? format.format(total) + suffix : "–");
  }

  function render() {
    const data = status === "connected" ? snapshot : null;
    root.dataset.showRankings = "true";
    root.dataset.connection = status;
    connectionButton.title = statuses[status];
    const hiddenState = Boolean(data?.rows.length);
    stateText.hidden = hiddenState || !connectionForm.hidden;
    if (!hiddenState) text(stateText, statuses[status]);
    text(byId("fight-name"), data?.target || "Aion 2");
    const seconds = Math.floor((data?.elapsed ?? 0) / 1000);
    const clock = String(Math.floor(seconds / 60)).padStart(2, "0") + ":" + String(seconds % 60).padStart(2, "0");
    text(byId("clock"), clock);
    const showHp = preferences.showHp && data?.hp != null;
    const hpValue = byId("target-value");
    const hp = byId("target-track");
    byId("target-frame").hidden = !showHp;
    hpValue.hidden = !showHp;
    if (showHp) {
      hp.style.setProperty("--hp", String(data.hp / 100));
      hp.setAttribute("aria-valuenow", String(data.hp));
      text(hpValue, percent.format(data.hp / 100));
      hpValue.title = data.hpExact ? integer.format(data.hpExact.left) + " / " + integer.format(data.hpExact.max) + " HP" : hpValue.textContent;
    }
    for (const button of metricButtons) button.setAttribute("aria-pressed", String(button.dataset.metric === metric));
    renderRows(data);
    resize();
  }

  const settingsUI = ui.init(preferences, next => {
    if (next.metric !== preferences.metric) metric = next.metric;
    preferences = next;
    render();
  }, next => settings.save(storage, next), { sections, version: "Live beta" });

  byId("settings-open").addEventListener("click", () => { settingsUI.open(); resize(); });
  dialog.addEventListener("close", resize);
  connectionButton.addEventListener("click", () => {
    openConnection(connectionForm.hidden);
    render();
  });
  byId("connection-auto").addEventListener("click", () => {
    sourceUrl.value = "";
    byId("connection-error").textContent = "";
    openConnection(false);
    send("auto");
    render();
  });
  byId("connection-close").addEventListener("click", () => {
    openConnection(false);
    connectionButton.focus();
    render();
  });
  byId("window-drag").addEventListener("mousedown", event => {
    if (event.button === 0 && !event.target.closest("button")) send("drag");
  });
  byId("window-hide").addEventListener("click", () => send("hide"));
  byId("window-lock").addEventListener("click", () => send("lock"));
  connectionForm.addEventListener("submit", event => {
    event.preventDefault();
    byId("connection-error").textContent = "";
    send("connect", { url: sourceUrl.value });
  });
  for (const button of metricButtons) {
    button.addEventListener("click", () => { metric = button.dataset.metric; render(); });
  }

  host?.addEventListener("message", ({ data }) => {
    switch (data.type) {
      case "version":
        verifyWindow = data.verify === true;
        text(byId("settings-version"), data.version || "Live beta");
        break;
      case "status":
        if (!Object.hasOwn(statuses, data.status)) return;
        status = data.status;
        if (status !== "connected") snapshot = null;
        render();
        break;
      case "snapshot":
        snapshot = live.read(data.data);
        render();
        if (verifyWindow && snapshot?.rows.length) {
          verifyWindow = false;
          send("visible-snapshot");
        }
        break;
      case "icons":
        icons = data.icons;
        render();
        break;
      case "configure":
        openConnection(true);
        render();
        break;
      case "accepted":
        sourceUrl.value = "";
        openConnection(!data.saved);
        if (!data.saved) text(byId("connection-error"), "Connected for this session. The link could not be saved.");
        render();
        break;
      case "invalid":
        text(byId("connection-error"), "Paste the Meter Browser Source URL from A2Tools.");
        break;
      case "locked":
        byId("window-lock").setAttribute("aria-pressed", String(data.locked));
        workspace.classList.toggle("meter-locked", data.locked);
        break;
    }
  });
  new ResizeObserver(resize).observe(workspace);
  render();
  send("ready");
})();
