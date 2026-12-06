"use strict";

globalThis.A2EzSettingsUI = (() => {
  const model = globalThis.A2EzSettings;
  const dialog = document.getElementById("settings");
  const navigation = document.getElementById("settings-nav");
  const panels = document.getElementById("settings-panels");
  const message = document.getElementById("settings-message");
  const controls = new Map();
  const sections = new Map();

  function element(tag, className, text) {
    const node = document.createElement(tag);
    if (className) node.className = className;
    if (text) node.textContent = text;
    return node;
  }

  function appearance(preferences) {
    const root = document.documentElement;
    for (const [key, value] of Object.entries({
      anchor: preferences.anchor,
      details: preferences.details,
      density: preferences.density,
      font: preferences.font,
      palette: preferences.palette,
      texture: preferences.texture,
      offsetTexture: preferences.offsetTexture,
      selfTexture: preferences.selfTexture,
      motion: preferences.reduceMotion ? "reduced" : "full",
      showShare: preferences.showShare,
      showRankings: preferences.showMeter,
    })) root.dataset[key] = value;
    for (const [key, value] of Object.entries({
      "--panel-opacity": preferences.opacity / 100,
      "--meter-width": preferences.width + "px",
      "--skill-icon-size": preferences.skillIconSize + "px",
      "--title-size": preferences.titleSize + "px",
      "--row-gap": preferences.spacing + "px",
      "--bar-strength": preferences.barStrength + "%",
      "--name-weight": preferences.boldNames ? 640 : 450,
      "--rate-weight": preferences.boldRates ? 670 : 450,
    })) root.style.setProperty(key, value);
    const barColor = model.themes[preferences.barTheme];
    if (barColor) root.style.setProperty("--theme-color", barColor);
    else root.style.removeProperty("--theme-color");
  }

  function createControl(key, [label, fallback, choices]) {
    const row = element("label", "setting-row");
    const text = element("span", "setting-label", label);
    const value = element("span", "setting-value");
    const range = Array.isArray(choices);
    const select = choices && typeof choices === "object" && !range;
    const input = element(select ? "select" : "input");
    input.id = "setting-" + key;
    row.htmlFor = input.id;
    let output;
    if (range) {
      const [min, max, step] = choices;
      input.type = "range";
      Object.assign(input, { min, max, step });
      output = element("output");
      output.htmlFor = input.id;
    } else if (select) {
      for (const [id, label] of Object.entries(choices)) {
        const option = element("option", null, label);
        option.value = id;
        input.append(option);
      }
    } else if (typeof fallback === "boolean") {
      input.type = "checkbox";
      input.setAttribute("role", "switch");
    } else {
      input.type = "text";
      input.maxLength = 60;
      input.autocomplete = "off";
      if (choices) {
        const hint = element("small", null, choices);
        hint.id = input.id + "-hint";
        text.append(hint);
        input.setAttribute("aria-describedby", hint.id);
      }
    }
    value.append(input);
    if (output) value.append(output);
    row.append(text, value);
    const read = () => {
      if (input.type === "checkbox") return input.checked;
      return typeof fallback === "number" ? Number(input.value) : input.value;
    };
    controls.set(key, { input, output, read, suffix: range ? choices[3] : "" });
    return row;
  }

  const previewRows = [];
  const preview = element("section", "settings-preview meter");
  const previewHeader = element("header", "window-heading");
  previewHeader.append(element("span", "meter-emblem"), element("h2", "", "Meter preview"));
  const previewParty = element("ol", "party");
  preview.append(previewHeader, previewParty);
  const previewNames = ["Halcyon", "MrEz", "Riven"];
  for (const [index, job] of ["Sorcerer", "Ranger", "Gladiator"].entries()) {
    const li = element("li");
    const row = element("div", "player-row");
    const track = element("span", "bar-track");
    const fill = element("span", "bar-fill");
    const rank = element("span", "rank", String(index + 1));
    const icon = element("span", "class-icon");
    const identity = element("span", "row-identity");
    const cp = element("span", "combat-power", ["227.5K", "240.9K", "213.6K"][index]);
    const rate = element("span", "row-value");
    const share = element("span", "row-share", ["43%", "34%", "23%"][index]);
    const own = job === "Ranger";
    row.dataset.self = String(own);
    row.dataset.pattern = index % 2 ? "shifted" : "base";
    row.dataset.class = globalThis.A2EzClassIcons.apply(icon, job);
    fill.style.transform = "scaleX(" + [1, 0.79, 0.54][index] + ")";
    track.append(fill);
    const name = element("span", "row-name", previewNames[index]);
    identity.append(name, cp);
    row.append(track, rank, icon, identity, rate, share);
    li.append(row);
    previewParty.append(li);
    previewRows.push({ name, cp, rate, own, li, share });
  }

  function init(initial, change, persist, mode = {}) {
    const available = mode.sections ?? model.sections;
    let preferences = initial;
    let pendingImport = 0;
    let active;
    const format = new Intl.NumberFormat("en", { maximumFractionDigits: 0 });
    const compact = new Intl.NumberFormat("en", { notation: "compact", maximumFractionDigits: 1 });
    const fileInput = document.getElementById("settings-file");
    const reset = document.getElementById("settings-reset");
    const panelHeading = document.getElementById("settings-heading");

    function select(id) {
      active = id;
      for (const [key, { tab, pane }] of sections) {
        tab.setAttribute("aria-pressed", String(key === id));
        pane.hidden = key !== id;
      }
      panelHeading.textContent = available[id].label;
      panels.scrollTop = 0;
    }

    for (const [id, { label, groups }] of Object.entries(available)) {
      const tab = element("button", "settings-nav-button", label);
      tab.type = "button";
      const pane = element("section", "settings-pane");
      pane.id = "settings-" + id;
      tab.setAttribute("aria-controls", pane.id);
      tab.addEventListener("click", () => select(id));
      navigation.append(tab);
      sections.set(id, { tab, pane });
      if (id === "appearance") pane.append(preview);
      if (id === "tools") pane.append(element("p", "settings-note",
        "These switches control replay tools. Manage live add-ons in A2Tools."));
      for (const [heading, fields] of groups) {
        const list = element("fieldset", "settings-group");
        list.append(element("legend", "", heading));
        for (const [key, definition] of Object.entries(fields)) list.append(createControl(key, definition));
        pane.append(list);
      }
      if (id === "advanced") {
        pane.append(element("p", "settings-note", "P plays or pauses. R opens replay controls. S opens settings. Esc closes the active panel."));
      }
      panels.append(pane);
    }

    function syncPreview() {
      const numbers = preferences.compactNumbers ? compact : format;
      const rateMode = preferences.metric !== "damage";
      const suffix = preferences.rateSuffix && rateMode ? "/s" : "";
      const values = rateMode ? [45_280, 35_630, 24_160] : [1_132_000, 890_750, 604_000];
      previewRows.forEach(({ name, cp, rate, li, share, own }, index) => {
        name.textContent = preferences.anonymous ? "Player " + (index + 1) : previewNames[index];
        cp.hidden = !preferences.showCp;
        rate.textContent = numbers.format(values[index]) + suffix;
        share.hidden = !preferences.showShare;
        li.style.order = preferences.pinSelf && own ? "-1" : "";
      });
    }

    function sync() {
      appearance(preferences);
      for (const [key, { input, output, suffix }] of controls) {
        if (input.type === "checkbox") input.checked = preferences[key];
        else if (input !== document.activeElement || input.type !== "text") input.value = preferences[key];
        if (output) output.value = preferences[key] + suffix;
      }
      controls.get("offsetTexture").input.disabled = preferences.texture !== "satin";
      syncPreview();
    }

    function apply(next) {
      preferences = model.normalize(next);
      sync();
      change(preferences);
    }

    function store() {
      message.textContent = persist(preferences) ? "" : "Settings apply for this session. Browser storage is unavailable.";
    }

    for (const [key, { input, read }] of controls) {
      const update = () => apply({ ...preferences, [key]: read() });
      if (input.type === "range" || input.type === "text") input.addEventListener("input", update);
      input.addEventListener("change", () => {
        pendingImport++;
        update();
        if (input.type === "text") input.value = preferences[key];
        store();
      });
    }

    document.getElementById("settings-import").addEventListener("click", () => fileInput.click());
    fileInput.addEventListener("change", async () => {
      const [file] = fileInput.files;
      fileInput.value = "";
      if (!file) return;
      const request = ++pendingImport;
      try {
        if (file.size > 64_000) throw new Error("The settings file is too large.");
        const next = model.decode(await file.text());
        if (request !== pendingImport) return;
        apply(next);
        store();
        if (!message.textContent) message.textContent = "Settings imported.";
      } catch (error) {
        if (request === pendingImport) message.textContent = error instanceof SyntaxError ? "Choose a valid settings JSON file." : error.message;
      }
    });
    document.getElementById("settings-export").addEventListener("click", () => {
      const url = URL.createObjectURL(new Blob([model.encode(preferences)], { type: "application/json" }));
      const download = element("a");
      download.href = url;
      download.download = "A2Ez-settings.json";
      download.click();
      setTimeout(() => URL.revokeObjectURL(url), 1000);
    });
    reset.addEventListener("click", () => {
      if (!confirm("Restore the default A2Ez settings?")) return;
      pendingImport++;
      apply(model.normalize());
      store();
      if (!message.textContent) message.textContent = "Defaults restored.";
    });
    document.getElementById("settings-close").addEventListener("click", () => dialog.close());
    document.getElementById("settings-version").textContent = mode.version ?? model.version;
    select("meter");
    sync();
    return {
      open() {
        if (!dialog.open) dialog.showModal();
        sections.get(active).tab.focus();
      },
    };
  }

  return { init };
})();
