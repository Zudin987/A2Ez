"use strict";

(() => {
  const { readFight, createReplay } = window.A2EzCombat;
  const byId = (id) => document.getElementById(id);
  const workspace = byId("workspace");
  const party = byId("party");
  const skills = byId("skills");
  const playButton = byId("play");
  const seek = byId("seek");
  const metricButtons = [...document.querySelectorAll("[data-metric]")];
  const reducedMotion = matchMedia("(prefers-reduced-motion: reduce)");

  const rows = new Map();
  const skillRows = new Map();
  const metricLabels = { dps: "DPS", damage: "Damage", hps: "HPS" };
  const classColors = new Map([
    ["ranger", "ranger"], ["assassin", "assassin"], ["sorcerer", "sorcerer"],
    ["gladiator", "gladiator"], ["templar", "templar"], ["spiritmaster", "spiritmaster"],
    ["chanter", "chanter"], ["cleric", "cleric"],
  ]);
  const number = new Intl.NumberFormat("en", { maximumFractionDigits: 0 });
  const shortNumber = new Intl.NumberFormat("en", { notation: "compact", maximumFractionDigits: 1 });
  const percent = new Intl.NumberFormat("en", { style: "percent", maximumFractionDigits: 1 });

  let fight;
  let replay;
  let position = 0;
  let metric = "dps";
  let selectedId;
  let playing = false;
  let animationFrame = 0;
  let elapsedAtStart = 0;
  let lastPaint = 0;
  let importRequest = 0;

  function setText(node, value) {
    if (node.textContent !== value) node.textContent = value;
  }

  function formatTime(timeMs) {
    const seconds = Math.floor(timeMs / 1000);
    return String(Math.floor(seconds / 60)).padStart(2, "0") + ":" +
      String(seconds % 60).padStart(2, "0");
  }

  function setClassIcon(icon, playerClass) {
    icon.dataset.class = classColors.get(playerClass.toLowerCase()) ?? "other";
    setText(icon, playerClass.slice(0, 2).toUpperCase());
  }

  function setCompact(compact) {
    workspace.classList.toggle("compact", compact);
    byId("compact").setAttribute("aria-pressed", String(compact));
    setText(byId("compact"), compact ? "Full view" : "Compact view");
    byId("breakdown").hidden = compact;
  }

  function createRow(player) {
    const node = document.createElement("li");
    node.innerHTML = '<button type="button" class="player-row" aria-controls="breakdown" aria-pressed="false">' +
      '<span class="rank" aria-hidden="true"></span><span class="class-icon" aria-hidden="true"></span>' +
      '<span class="player-label"><span class="row-name"></span>' +
      '<span class="bar-track" aria-hidden="true"><span class="bar-fill"></span></span></span>' +
      '<span class="row-value"></span><span class="row-share"></span></button>';

    const button = node.firstElementChild;
    const [rank, icon, label, value, share] = button.children;
    const [name, track] = label.children;
    setClassIcon(icon, player.class);
    button.dataset.class = icon.dataset.class;
    setText(name, player.name);

    button.addEventListener("click", () => {
      selectedId = player.id;
      if (byId("breakdown").hidden) setCompact(false);
      render();
    });

    party.append(node);
    return { node, button, rank, fill: track.firstElementChild, value, share, animation: null };
  }

  function orderRows(ranked, animate) {
    const nextOrder = ranked.map(({ player }) => rows.get(player.id));
    if (nextOrder.every((row, index) => party.children[index] === row.node)) return;

    const focus = party.contains(document.activeElement) ? document.activeElement : null;
    const previous = animate && !reducedMotion.matches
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
          { duration: 230, easing: "cubic-bezier(0.22, 1, 0.36, 1)" },
        );
      });
    }
  }

  function renderSkills(entries, healing) {
    const sorted = [...entries.values()].sort((left, right) =>
      right.total - left.total || left.name.localeCompare(right.name));

    byId("empty-skills").hidden = sorted.length > 0;
    setText(byId("empty-skills"), healing ? "No healing recorded yet." : "No damage recorded yet.");

    for (const [name, { row }] of skillRows) {
      if (entries.has(name)) continue;
      row.remove();
      skillRows.delete(name);
    }

    sorted.forEach((skill, index) => {
      if (!skillRows.has(skill.name)) {
        const row = document.createElement("tr");
        const label = document.createElement("th");
        label.scope = "row";
        setText(label, skill.name);
        row.append(label);
        skillRows.set(skill.name, { row, hits: row.insertCell(), total: row.insertCell() });
      }
      const { row, hits, total } = skillRows.get(skill.name);
      setText(hits, number.format(skill.hits));
      setText(total, number.format(skill.total));
      if (skills.children[index] !== row) {
        skills.insertBefore(row, skills.children[index] ?? null);
      }
    });
  }

  function renderDetails(selected, total) {
    const { player, value, stats } = selected;
    const currentKey = JSON.stringify([player.id, metric]);
    const breakdown = byId("breakdown");
    if (currentKey !== breakdown.dataset.selection) {
      breakdown.dataset.selection = currentKey;
      setClassIcon(byId("player-icon"), player.class);
      setText(byId("player-name"), player.name);
      setText(byId("player-class"), player.class);
      setText(byId("detail-metric"), metricLabels[metric]);
      setText(byId("skill-total-label"), metric === "hps" ? "Healing" : "Damage");
      if (!reducedMotion.matches && !breakdown.hidden) {
        const section = skills.closest(".skill-section");
        for (const animation of section.getAnimations()) animation.cancel();
        section.animate([{ opacity: 0.55 }, { opacity: 1 }], { duration: 190, easing: "ease-out" });
      }
    }
    setText(byId("detail-value"), number.format(value));
    setText(byId("detail-share"), total ? percent.format(value / total) : "–");
    setText(byId("detail-crit"), stats.hits ? percent.format(stats.criticals / stats.hits) : "–");
    renderSkills(stats.skills, metric === "hps");
  }

  function render(animate = true) {
    replay.seek(position);
    const ranked = replay.rank(metric);
    const leader = ranked[0].value;
    const total = ranked.reduce((sum, { value }) => sum + value, 0);
    orderRows(ranked, animate);

    ranked.forEach(({ player, value }, index) => {
      const row = rows.get(player.id);
      setText(row.rank, String(index + 1).padStart(2, "0"));
      setText(row.value, shortNumber.format(value));
      setText(row.share, total ? percent.format(value / total) : "–");
      row.value.title = number.format(value) + " " + metricLabels[metric];
      row.fill.style.transform = "scaleX(" + (leader ? value / leader : 0) + ")";
      row.button.setAttribute("aria-pressed", String(player.id === selectedId));
    });

    renderDetails(ranked.find(({ player }) => player.id === selectedId), total);
    setText(byId("clock"), formatTime(position));
    seek.value = String(position);
    seek.setAttribute("aria-valuetext", formatTime(position) + " of " + formatTime(fight.durationMs));
    const progress = (position / fight.durationMs) * 100;
    seek.style.setProperty("--progress", progress + "%");
  }

  function updatePlayback() {
    const complete = position >= fight.durationMs;
    const label = playing ? "Pause replay" : complete ? "Replay from start" : "Play replay";
    playButton.classList.toggle("playing", playing);
    playButton.title = label;
    playButton.setAttribute("aria-label", label);
    const status = byId("status");
    status.classList.toggle("running", playing);
    setText(status, playing ? "Playing" : complete ? "Complete" : "Paused");
  }

  function tick(now) {
    position = Math.min(fight.durationMs, now - elapsedAtStart);
    if (position >= fight.durationMs) {
      playing = false;
      animationFrame = 0;
      render();
      updatePlayback();
      return;
    }
    if (now - lastPaint >= 125) {
      lastPaint = now;
      render();
    }
    animationFrame = requestAnimationFrame(tick);
  }

  function moveTo(timeMs) {
    position = timeMs;
    if (playing) elapsedAtStart = performance.now() - position;
    render(false);
    updatePlayback();
  }

  function setPlaying(next) {
    cancelAnimationFrame(animationFrame);
    animationFrame = 0;
    playing = next;
    if (playing) {
      if (position >= fight.durationMs) moveTo(0);
      elapsedAtStart = performance.now() - position;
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
    selectedId = fight.players[0].id;
    delete byId("breakdown").dataset.selection;

    party.replaceChildren();
    rows.clear();
    for (const player of fight.players) rows.set(player.id, createRow(player));
    setText(byId("fight-name"), fight.encounter);
    setText(byId("source"), isDemo ? "Demo replay" : "Imported replay");
    setText(byId("party-size"), number.format(fight.players.length) +
      (fight.players.length === 1 ? " player" : " players"));
    setText(byId("duration"), formatTime(fight.durationMs));
    byId("demo").hidden = isDemo;
    seek.max = String(fight.durationMs);
    moveTo(isDemo ? 34000 : 0);
  }

  function loadDemo() {
    importRequest++;
    setText(byId("import-message"), "");
    loadReplay(readFight(window.A2EzDemo), true);
  }

  playButton.addEventListener("click", () => setPlaying(!playing));
  seek.addEventListener("input", () => moveTo(seek.valueAsNumber));
  byId("restart").addEventListener("click", () => {
    moveTo(0);
    setPlaying(true);
  });
  byId("compact").addEventListener("click", () => setCompact(!byId("breakdown").hidden));

  for (const button of metricButtons) {
    button.addEventListener("click", () => {
      metric = button.dataset.metric;
      for (const item of metricButtons) item.setAttribute("aria-pressed", String(item === button));
      render();
    });
  }

  const fileInput = byId("replay-file");
  byId("import").addEventListener("click", () => fileInput.click());
  byId("demo").addEventListener("click", loadDemo);
  fileInput.addEventListener("change", async () => {
    const [file] = fileInput.files;
    fileInput.value = "";
    if (!file) return;

    const request = ++importRequest;
    try {
      const nextFight = readFight(JSON.parse(await file.text()));
      if (request !== importRequest) return;
      loadReplay(nextFight, false);
      setText(byId("import-message"), "");
    } catch (error) {
      if (request !== importRequest) return;
      const reason = error instanceof SyntaxError ? "Choose a valid JSON replay." : error.message;
      setText(byId("import-message"), "Couldn't open replay. " + reason);
    }
  });

  loadDemo();
})();
