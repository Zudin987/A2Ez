"use strict";

globalThis.A2EzFeatures = (() => {
  const { cursor, MAX_RADAR_RANGE } = globalThis.A2EzHudData;
  const { countdown } = globalThis.A2EzHudMetrics;
  const panel = document.getElementById("hud-tools");
  const content = document.getElementById("hud-tool-body");
  const toggle = document.getElementById("hud-toggle");
  const tabs = [...panel.querySelectorAll("[data-tool]")];
  const ping = document.getElementById("hud-ping");
  const fps = document.getElementById("hud-fps");
  const integer = new Intl.NumberFormat("en", { maximumFractionDigits: 0 });
  let active = "timers";
  let anonymous = false;
  let replay, state, lastKey, lastSecond;

  function element(tag, cls, label) {
    const node = document.createElement(tag);
    if (cls) node.className = cls;
    if (label !== undefined) node.textContent = label;
    return node;
  }

  function heading(title, secondary) {
    const row = element("header", "hud-section-title");
    row.append(element("h3", "", title));
    if (secondary) row.append(element("span", "", secondary));
    return row;
  }

  function empty(message) {
    return element("p", "hud-empty", message);
  }

  function renderTimers() {
    content.append(heading("Event Timers"));
    if (!state.timers.length) return content.append(empty("No upcoming events in this replay."));
    const list = element("ul", "hud-list");
    for (const timer of state.timers) {
      const row = element("li", "hud-list-row");
      const live = timer.startMs <= state.at;
      row.append(element("span", "", timer.name),
        element("strong", live ? "hud-safe" : "hud-ice",
          live ? "Open · " + countdown(timer.endMs - state.at) : countdown(timer.startMs - state.at)));
      list.append(row);
    }
    content.append(list);
  }

  function renderRadar() {
    const radar = state.radar;
    content.append(heading("Hidden Cube Radar", radar ? radar.keys + " keys" : ""));
    if (!radar?.cubes.length) {
      return content.append(empty(radar ? "No nearby cubes you can open." : "No cube data in this replay."));
    }
    const field = element("div", "hud-radar");
    field.setAttribute("aria-hidden", "true");
    for (const cube of radar.cubes) {
      const mark = element("span", cube.keys > 1 ? "hud-dot hud-dot-large" : "hud-dot");
      mark.style.left = (50 + cube.x / MAX_RADAR_RANGE * 45) + "%";
      mark.style.top = (50 - cube.y / MAX_RADAR_RANGE * 45) + "%";
      field.append(mark);
    }
    const list = element("ul", "hud-list");
    for (const cube of radar.cubes) {
      const row = element("li", "hud-list-row");
      row.append(element("span", "", cube.name),
        element("strong", "hud-gold", Math.round(cube.distance) + " m · " + cube.keys + " key" + (cube.keys === 1 ? "" : "s")));
      list.append(row);
    }
    content.append(field, list);
  }

  function renderCards() {
    const merchant = state.merchant;
    const refresh = merchant?.refreshAtMs;
    content.append(heading("Black Cloud Cards", refresh ? "Refresh " + countdown(refresh - state.at) : ""));
    if (!merchant?.cards.length) return content.append(empty("No current shop stock in this replay."));
    const grid = element("ul", "hud-card-grid");
    for (const card of merchant.cards) {
      const status = card.soldOut ? "Sold out" : card.maxed ? "Maxed" : card.owned ? "Owned" : card.kind;
      const row = element("li", "hud-shop-card");
      row.append(element("strong", "", card.name), element("span", "hud-card-tag", status));
      if (card.needed) {
        const progress = element("progress");
        progress.max = card.needed;
        progress.value = Math.min(card.needed, card.souls ?? 0);
        progress.setAttribute("aria-label", card.name + " souls");
        row.append(progress, element("span", "hud-card-souls", integer.format(card.souls ?? 0) + " / " + integer.format(card.needed) + " souls"));
      }
      if (card.price !== undefined && !card.soldOut) {
        const prices = element("span", "hud-card-price");
        prices.append(element("strong", "hud-gold", integer.format(card.price)));
        if (card.oldPrice > card.price) prices.append(element("del", "", integer.format(card.oldPrice)));
        row.append(prices);
      }
      grid.append(row);
    }
    content.append(grid);
  }

  function renderBoss() {
    content.append(heading("Boss Telegraph"));
    if (!state.callout) return content.append(empty("No active boss callout."));
    const row = element("div", "hud-boss-alert");
    row.append(element("strong", "", state.callout.text),
      element("span", "", countdown(state.callout.endsAt - state.at)));
    content.append(row);
  }

  function renderHeal() {
    content.append(heading("Heal Alert"));
    if (!state.heal?.length) return content.append(empty("No party HP data in this replay."));
    const list = element("ul", "hud-list");
    for (const [index, player] of state.heal.entries()) {
      const name = anonymous ? "Party member " + (index + 1) : player.name;
      const row = element("li", "hud-health");
      const labels = element("div", "hud-list-row");
      labels.append(element("span", "", name),
        element("strong", player.hp < 35 ? "hud-urgent" : "hud-ice", Math.round(player.hp) + "%"));
      const bar = element("progress");
      bar.className = player.hp < 35 ? "hud-hp-critical" : "";
      bar.max = 100;
      bar.value = player.hp;
      bar.setAttribute("aria-label", name + " HP");
      row.append(labels, bar);
      if (player.cleanse) row.append(element("span", "hud-gold", "Cleanse · " + player.cleanse));
      list.append(row);
    }
    content.append(list);
  }

  const renderers = { timers: renderTimers, radar: renderRadar, merchant: renderCards, callout: renderBoss, heal: renderHeal };

  function draw() {
    if (!state || panel.hidden || !active) return;
    const second = active === "radar" || active === "heal" ? 0 : Math.ceil(state.at / 1000);
    const key = active === "timers" ? state.timers.map(timer => timer.name + "@" + timer.startMs).join("|") : state[active];
    if (key === lastKey && second === lastSecond) return;
    lastKey = key;
    lastSecond = second;
    content.replaceChildren();
    renderers[active]();
  }

  function setOpen(open) {
    open = open && Boolean(active);
    panel.hidden = !open;
    toggle.setAttribute("aria-expanded", String(open));
    if (open) {
      lastSecond = undefined;
      draw();
    }
  }

  toggle.addEventListener("click", () => setOpen(panel.hidden));
  document.getElementById("hud-close").addEventListener("click", () => {
    setOpen(false);
    (toggle.hidden ? document.getElementById("settings-open") : toggle).focus();
  });
  for (const tab of tabs) {
    tab.addEventListener("click", () => {
      active = tab.dataset.tool;
      for (const button of tabs) button.setAttribute("aria-pressed", String(button === tab));
      lastSecond = undefined;
      draw();
    });
  }

  return {
    configure(preferences) {
      if (anonymous !== preferences.anonymous) {
        anonymous = preferences.anonymous;
        lastSecond = undefined;
      }
      for (const tab of tabs) tab.hidden = !preferences[tab.dataset.tool];
      if (!preferences[active]) {
        active = tabs.find(tab => !tab.hidden)?.dataset.tool;
        lastSecond = undefined;
      }
      for (const tab of tabs) tab.setAttribute("aria-pressed", String(tab.dataset.tool === active));
      toggle.hidden = !preferences.showDock || !active;
      if (!active || !preferences.showDock) setOpen(false);
      draw();
    },
    open() {
      if (!toggle.hidden) setOpen(true);
    },
    load(data) {
      replay = cursor(data);
      lastSecond = undefined;
    },
    seek(at) {
      state = replay.seek(at);
      const pingText = state.ping ? Math.round(state.ping.latest) + " ms" : "–";
      const fpsText = state.fps ? Math.round(state.fps.average) : "–";
      if (ping.textContent !== pingText) ping.textContent = pingText;
      if (fps.textContent !== fpsText) fps.textContent = fpsText;
      if (state.ping) ping.title = "30-second average: " + Math.round(state.ping.average) + " ms";
      else ping.removeAttribute("title");
      draw();
    },
    close() {
      if (panel.hidden) return false;
      setOpen(false);
      (toggle.hidden ? document.getElementById("settings-open") : toggle).focus();
      return true;
    },
  };
})();
