"use strict";

(() => {
  const { readFight, createReplay } = window.A2EzCombat;
  const { apply: applyClassIcon } = window.A2EzClassIcons;
  const gameData = window.A2EzGameData;
  const features = window.A2EzFeatures;
  const settings = window.A2EzSettings;
  const byId = (id) => document.getElementById(id);
  const party = byId("party");
  const skills = byId("skills");
  const breakdown = byId("breakdown");
  const replayToggle = byId("replay-toggle");
  const replayControls = byId("replay-controls");
  const targetTrack = byId("target-track");
  const partyTotal = byId("party-total");
  const playButton = byId("play");
  const seek = byId("seek");
  const replayPlay = byId("replay-play");
  const settingsDialog = byId("settings");
  const metricButtons = [...document.querySelectorAll("[data-metric]")];
  const reducedMotion = matchMedia("(prefers-reduced-motion: reduce)");

  const rows = new Map();
  const skillRows = new Map();
  const partyLabels = { dps: "Party DPS", damage: "Party damage", hps: "Party HPS" };
  const number = new Intl.NumberFormat("en", { maximumFractionDigits: 0 });
  const shortNumber = new Intl.NumberFormat("en", { notation: "compact", maximumFractionDigits: 1 });
  const percent = new Intl.NumberFormat("en", { style: "percent", maximumFractionDigits: 1 });

  let storage;
  try { storage = window.localStorage; } catch { /* Settings can still apply for this session. */ }
  let preferences = settings.load(storage);
  let selfId;
  let fight;
  let replay;
  let position = 0;
  let metric = preferences.metric;
  let selectedId;
  let demo = false;
  let playing = false;
  let animationFrame = 0;
  let elapsedAtStart = 0;
  let lastPaint = 0;
  let importRequest = 0;
  let dataRequest = 0;

  function setText(node, value) {
    if (node.textContent !== value) node.textContent = value;
  }

  function setCombatPower(node, power) {
    node.hidden = !preferences.showCp || !power;
    const exact = power ? "Combat Power " + number.format(power) : "";
    node.title = exact;
    setText(node.firstElementChild, exact);
    setText(node.lastElementChild, power ? shortNumber.format(power) : "");
  }

  function formatTime(timeMs) {
    const seconds = Math.floor(timeMs / 1000);
    return String(Math.floor(seconds / 60)).padStart(2, "0") + ":" +
      String(seconds % 60).padStart(2, "0");
  }

  function setReplayControls(open) {
    replayControls.hidden = !open;
    replayToggle.setAttribute("aria-expanded", String(open));
  }

  function animates() {
    return !preferences.reduceMotion && !reducedMotion.matches;
  }

  function updateControls() {
    playButton.hidden = !preferences.showPlay;
    byId("ping-display").hidden = !preferences.showPing;
    byId("fps-display").hidden = !preferences.showFps;
    byId("feature-vitals").hidden = !preferences.showPing && !preferences.showFps;
    features.configure(preferences);
    byId("feature-strip").hidden = byId("feature-vitals").hidden && byId("hud-toggle").hidden;
    byId("meter-dock").hidden = !preferences.showMeter;
    for (const button of metricButtons) button.setAttribute("aria-pressed", String(button.dataset.metric === metric));

    if (!fight) return;
    selfId = settings.ownPlayer(fight, preferences.playerName);
    fight.players.forEach((player, index) => {
      const row = rows.get(player.id);
      const label = preferences.anonymous ? "Player " + (index + 1) : player.name;
      setText(row.name, label);
      row.name.title = label;
      row.button.dataset.self = String(player.id === selfId);
      setCombatPower(row.combatPower, player.combatPower);
      row.share.hidden = !preferences.showShare;
      if (!animates()) row.animation?.cancel();
    });
    const showHp = preferences.showHp && fight.targetMaxHp;
    byId("target-frame").hidden = !showHp;
    byId("target-value").hidden = !showHp;
    byId("detail-cp").hidden = !preferences.showCp;
    delete breakdown.dataset.selection;
  }

  function closeDetails(restoreFocus = true) {
    breakdown.hidden = true;
    const row = rows.get(selectedId);
    if (row) {
      row.button.setAttribute("aria-expanded", "false");
      if (restoreFocus) row.button.focus({ preventScroll: true });
    }
  }

  function createRow(player) {
    const node = document.createElement("li");
    node.innerHTML = '<button type="button" class="player-row" aria-controls="breakdown" aria-expanded="false">' +
      '<span class="bar-track" aria-hidden="true"><span class="bar-fill"></span></span>' +
      '<span class="rank" aria-hidden="true"></span><span class="class-icon" role="img"></span>' +
      '<span class="row-identity"><span class="row-name"></span>' +
      '<span class="combat-power" hidden><span class="sr-only"></span><span aria-hidden="true"></span></span></span>' +
      '<span class="row-value"><span></span><small></small></span>' +
      '<span class="row-share"></span></button>';

    const button = node.firstElementChild;
    const [track, rank, icon, identity, rate, share] = button.children;
    const [name, combatPower] = identity.children;
    const [value, unit] = rate.children;
    share.title = "Share of party output";
    party.append(node);
    button.dataset.class = applyClassIcon(icon, player.class);

    button.addEventListener("click", (event) => {
      if (!breakdown.hidden && selectedId === player.id) {
        closeDetails(false);
        return;
      }
      selectedId = player.id;
      breakdown.hidden = false;
      render();
      if (event.detail === 0) byId("close-details").focus();
    });

    return { node, button, rank, icon, fill: track.firstElementChild, rate, value, unit, share, name, combatPower, animation: null };
  }

  function orderRows(ranked, animate) {
    const nextOrder = ranked.map(({ player }) => rows.get(player.id));
    if (nextOrder.every((row, index) => party.children[index] === row.node)) return;

    const focus = party.contains(document.activeElement) ? document.activeElement : null;
    const previous = animate && animates()
      ? nextOrder.map((row) => row.node.getBoundingClientRect().top)
      : null;

    nextOrder.forEach((row, index) => {
      row.animation?.cancel();
      row.animation = null;
      if (party.children[index] !== row.node) {
        party.insertBefore(row.node, party.children[index] ?? null);
      }
    });

    if (focus && document.activeElement !== focus) focus.focus({ preventScroll: true });
    if (previous) {
      const offsets = nextOrder.map((row, index) => previous[index] - row.node.getBoundingClientRect().top);
      nextOrder.forEach((row, index) => {
        if (!offsets[index]) return;
        row.animation = row.node.animate(
          [{ transform: "translateY(" + offsets[index] + "px)" }, { transform: "translateY(0)" }],
          { duration: 205, easing: "cubic-bezier(0.22, 1, 0.36, 1)" },
        );
      });
    }
  }

  function renderSkills(stats, healing) {
    const entries = stats.skills;
    const ranked = Array.from(entries, ([key, skill]) => ({ key, skill, name: gameData.skillName(skill.id, skill.name) }));
    ranked.sort((left, right) => right.skill.total - left.skill.total || left.name.localeCompare(right.name));

    byId("empty-skills").hidden = ranked.length > 0;
    setText(byId("empty-skills"), healing ? "No healing recorded yet." : "No damage recorded yet.");

    for (const [key, { row }] of skillRows) {
      if (entries.has(key)) continue;
      row.remove();
      skillRows.delete(key);
    }

    ranked.forEach(({ key, skill, name }, index) => {
      if (!skillRows.has(key)) {
        const row = document.createElement("tr");
        const label = document.createElement("th");
        label.scope = "row";
        if (skill.id) label.title = "Skill ID: " + skill.id;
        const group = document.createElement("span");
        group.className = "skill-label";
        const icon = new Image();
        icon.alt = "";
        icon.hidden = true;
        icon.onload = () => { icon.hidden = icon.naturalWidth === 0; };
        const text = document.createElement("span");
        group.append(icon, text);
        label.append(group);
        row.append(label);
        const hits = row.insertCell();
        const crit = row.insertCell();
        const output = row.insertCell();
        output.className = "skill-output";
        const amount = document.createElement("span");
        const share = document.createElement("small");
        output.append(amount, share);
        skillRows.set(key, { row, icon, text, hits, crit, amount, share });
      }
      const { row, icon, text, hits, crit, amount, share } = skillRows.get(key);
      const iconUrl = gameData.skillIcon(skill.id);
      if (icon.getAttribute("src") !== (iconUrl ?? null)) {
        icon.hidden = true;
        if (iconUrl) icon.src = iconUrl;
        else icon.removeAttribute("src");
      }
      setText(text, name);
      setText(hits, number.format(skill.hits));
      setText(crit, percent.format(skill.criticals / skill.hits));
      setText(amount, number.format(skill.total));
      setText(share, percent.format(skill.total / stats.total));
      share.title = healing ? "Share of this player's healing" : "Share of this player's damage";
      if (skills.children[index] !== row) {
        skills.insertBefore(row, skills.children[index] ?? null);
      }
    });
  }

  function renderDetails(selected) {
    const { player, rate, stats } = selected;
    const healing = metric === "hps";
    const currentKey = JSON.stringify([player.id, healing]);
    if (currentKey !== breakdown.dataset.selection) {
      breakdown.dataset.selection = currentKey;
      applyClassIcon(byId("player-icon"), player.class);
      setText(byId("player-name"), rows.get(player.id).name.textContent);
      setCombatPower(byId("detail-cp"), player.combatPower);
      setText(byId("player-class"), player.class);
      setText(byId("detail-metric"), healing ? "HPS" : "DPS");
      setText(byId("detail-total-label"), healing ? "Healing" : "Damage");
      setText(byId("skill-total-label"), healing ? "Healing / share" : "Damage / share");
      if (animates()) {
        const section = skills.closest(".skill-section");
        for (const animation of section.getAnimations()) animation.cancel();
        section.animate([{ opacity: 0.55 }, { opacity: 1 }], { duration: 190, easing: "ease-out" });
      }
    }
    setText(byId("detail-rate"), number.format(rate));
    setText(byId("detail-total"), number.format(stats.total));
    setText(byId("detail-crit"), stats.hits ? percent.format(stats.criticals / stats.hits) : "–");
    renderSkills(stats, healing);
  }

  function renderTarget() {
    const hp = replay.targetHp();
    if (!hp) return;
    const ratio = hp.remaining / hp.max;
    const amount = number.format(hp.remaining) + " / " + number.format(hp.max) + " HP";
    targetTrack.style.setProperty("--hp", String(ratio));
    targetTrack.setAttribute("aria-valuenow", (ratio * 100).toFixed(1));
    targetTrack.setAttribute("aria-valuetext", amount);
    byId("target-value").title = amount;
    setText(byId("target-value"), percent.format(ratio));
  }

  function render(animate = true) {
    replay.seek(position);
    const ranked = replay.rank(metric);
    const leader = ranked[0].value;
    const total = ranked.reduce((sum, { value }) => sum + value, 0);
    const unit = metric !== "damage" && preferences.rateSuffix ? "/s" : "";
    const format = preferences.compactNumbers ? shortNumber : number;
    setText(byId("party-total-label"), partyLabels[metric]);
    setText(byId("party-total-value"), format.format(total) + unit);
    partyTotal.title = number.format(total) + unit;

    const empty = byId("meter-empty");
    let emptyReason = "";
    if (preferences.partyOnly && ranked.length === 1) emptyReason = "Rankings hidden for solo replays.";
    else if (preferences.idleDelay && position - replay.lastEventTime() >= preferences.idleDelay * 1000) {
      emptyReason = "Rankings hidden during combat inactivity.";
    }
    empty.hidden = !preferences.showMeter || !emptyReason;
    setText(empty, emptyReason);
    const visible = preferences.showMeter && !emptyReason ?
      settings.visibleRanks(ranked, preferences.maxPlayers, preferences.pinSelf ? selfId : undefined) : [];
    const visibleIds = new Set(visible.map(({ player }) => player.id));
    const focused = party.contains(document.activeElement);
    for (const [id, row] of rows) row.node.hidden = !visibleIds.has(id);
    if (focused && !party.contains(document.activeElement)) replayToggle.focus({ preventScroll: true });
    if (!breakdown.hidden && !visibleIds.has(selectedId)) closeDetails(false);
    orderRows(visible, animate);
    visible.forEach(({ player }, index) => {
      rows.get(player.id).button.dataset.pattern = index % 2 ? "shifted" : "base";
    });
    ranked.forEach(({ player, value }, index) => {
      if (!visibleIds.has(player.id)) return;
      const row = rows.get(player.id);
      setText(row.rank, String(index + 1));
      setText(row.value, format.format(value));
      setText(row.unit, unit);
      setText(row.share, total ? percent.format(value / total) : "–");
      row.rate.title = number.format(value) + unit;
      row.fill.style.transform = "scaleX(" + (leader ? value / leader : 0) + ")";
      row.button.setAttribute("aria-expanded", String(!breakdown.hidden && player.id === selectedId));
    });

    if (!breakdown.hidden) renderDetails(ranked.find(({ player }) => player.id === selectedId));
    renderTarget();
    features.seek(position);
    const time = formatTime(position);
    const clock = byId("clock");
    setText(clock, time);
    clock.setAttribute("aria-label", "Elapsed combat time " + time);
    seek.value = String(position);
    seek.setAttribute("aria-valuetext", time + " of " + formatTime(fight.durationMs));
  }

  function updatePlayback() {
    const complete = position >= fight.durationMs;
    const label = playing ? "Pause replay" : complete ? "Replay from start" : "Play replay";
    playButton.classList.toggle("playing", playing);
    playButton.title = label;
    playButton.setAttribute("aria-label", label);
    setText(replayPlay, playing ? "Pause" : "Play");
    const source = demo ? "Demo" : "Replay";
    const state = playing ? "Playing" : complete ? "Complete" : "Paused";
    setText(byId("replay-source"), source);
    setText(byId("status"), source + " · " + state);
  }

  function tick(now) {
    position = Math.min(fight.durationMs, (now - elapsedAtStart) * preferences.speed);
    if (position >= fight.durationMs && preferences.loop) {
      moveTo(0);
    } else if (position >= fight.durationMs) {
      playing = false;
      animationFrame = 0;
      render();
      updatePlayback();
      return;
    }
    if (now - lastPaint >= preferences.updateMs) {
      lastPaint = now;
      render();
    }
    animationFrame = requestAnimationFrame(tick);
  }

  function moveTo(timeMs) {
    position = timeMs;
    if (playing) elapsedAtStart = performance.now() - position / preferences.speed;
    render(false);
    updatePlayback();
  }

  function setPlaying(next) {
    cancelAnimationFrame(animationFrame);
    animationFrame = 0;
    playing = next;
    if (playing) {
      if (position >= fight.durationMs) moveTo(0);
      elapsedAtStart = performance.now() - position / preferences.speed;
      lastPaint = 0;
      animationFrame = requestAnimationFrame(tick);
    } else {
      render(false);
    }
    updatePlayback();
  }

  function loadReplay(nextFight, isDemo) {
    cancelAnimationFrame(animationFrame);
    animationFrame = 0;
    playing = false;
    fight = nextFight;
    replay = createReplay(fight);
    features.load(fight.hud);
    demo = isDemo;
    closeDetails(false);
    selectedId = fight.players[0].id;
    delete breakdown.dataset.selection;

    party.replaceChildren();
    rows.clear();
    for (const player of fight.players) rows.set(player.id, createRow(player));
    setText(byId("fight-name"), gameData.targetName(fight.targetId, fight.encounter));
    updateControls();
    setText(byId("duration"), formatTime(fight.durationMs));
    byId("demo").hidden = isDemo;
    seek.max = String(fight.durationMs);
    moveTo(isDemo ? 38000 : 0);
  }

  function loadDemo() {
    importRequest++;
    setText(byId("import-message"), "");
    loadReplay(readFight(window.A2EzDemo), true);
    setReplayControls(false);
    if (preferences.autoPlay && animates()) setPlaying(true);
  }

  playButton.addEventListener("click", () => setPlaying(!playing));
  replayPlay.addEventListener("click", () => setPlaying(!playing));
  seek.addEventListener("input", () => moveTo(seek.valueAsNumber));
  byId("restart").addEventListener("click", () => {
    moveTo(0);
    setPlaying(true);
  });
  replayToggle.addEventListener("click", () => setReplayControls(replayControls.hidden));
  byId("close-details").addEventListener("click", () => closeDetails());
  document.addEventListener("keydown", (event) => {
    if (settingsDialog.open) return;
    if (event.key !== "Escape") {
      if (!preferences.shortcuts || event.repeat || event.altKey || event.ctrlKey || event.metaKey ||
          event.target.closest("input, textarea, select, [contenteditable]")) return;
      const key = event.key.toLowerCase();
      if (key === "p") setPlaying(!playing);
      if (key === "r") setReplayControls(replayControls.hidden);
      if (key === "s") settingsUI.open();
      return;
    }
    if (!breakdown.hidden) {
      closeDetails();
    } else if (!features.close() && !replayControls.hidden) {
      setReplayControls(false);
      replayToggle.focus();
    }
  });

  for (const button of metricButtons) {
    button.addEventListener("click", () => {
      metric = button.dataset.metric;
      for (const item of metricButtons) item.setAttribute("aria-pressed", String(item === button));
      render();
    });
  }

  const settingsUI = window.A2EzSettingsUI.init(preferences, (next) => {
    if (next.speed !== preferences.speed && playing) {
      const now = performance.now();
      position = Math.min(fight.durationMs, (now - elapsedAtStart) * preferences.speed);
      elapsedAtStart = now - position / next.speed;
    }
    if (next.metric !== preferences.metric) metric = next.metric;
    preferences = next;
    updateControls();
    render(false);
  }, (next) => settings.save(storage, next));
  byId("settings-open").addEventListener("click", settingsUI.open);

  const fileInput = byId("replay-file");
  byId("import").addEventListener("click", () => fileInput.click());
  byId("demo").addEventListener("click", () => {
    loadDemo();
    replayToggle.focus();
  });
  fileInput.addEventListener("change", async () => {
    const [file] = fileInput.files;
    fileInput.value = "";
    if (!file) return;

    const request = ++importRequest;
    try {
      const nextFight = readFight(JSON.parse(await file.text()));
      if (request !== importRequest) return;
      loadReplay(nextFight, false);
      byId("import").focus();
      setText(byId("import-message"), "");
    } catch (error) {
      if (request !== importRequest) return;
      const reason = error instanceof SyntaxError ? "Choose a valid JSON replay." : error.message;
      setText(byId("import-message"), "Couldn't open replay. " + reason);
    }
  });

  const folderInput = byId("a2tools-folder");
  const dataStatus = byId("data-status");
  byId("import-assets").addEventListener("click", () => folderInput.click());
  folderInput.addEventListener("change", async () => {
    const files = [...folderInput.files];
    folderInput.value = "";
    if (files.length === 0) return;

    const request = ++dataRequest;
    setText(dataStatus, "Reading A2Tools data…");
    try {
      const catalog = await gameData.readFolder(files);
      if (request !== dataRequest) return;
      gameData.use(catalog);
      for (const player of fight.players) applyClassIcon(rows.get(player.id).icon, player.class);
      delete breakdown.dataset.selection;
      setText(byId("fight-name"), gameData.targetName(fight.targetId, fight.encounter));
      render(false);

      const counts = [
        [catalog.badges.size, "class emblem", "class emblems"],
        [catalog.skills.size, "skill name", "skill names"],
        [catalog.npcs.size, "NPC name", "NPC names"],
        [catalog.skillIcons.size, "skill icon ID", "skill icon IDs"],
      ];
      const summary = counts.filter(([count]) => count > 0).map(([count, one, many]) =>
        number.format(count) + " " + (count === 1 ? one : many));
      setText(dataStatus, "Loaded " + summary.join(" · "));
    } catch (error) {
      if (request === dataRequest) setText(dataStatus, error.message);
    }
  });

  loadDemo();
  if (preferences.openTools) features.open();
})();
