"use strict";

globalThis.A2EzSettings = (() => {
  const version = "0.1.0-beta.1";
  const key = "a2ez.settings";
  const legacyOpacityKey = "a2ez.windowOpacity";
  const themes = {
    ice: "#70c3de",
    gold: "#e5bd76",
  };
  const tools = {
    timers: "Event Timers",
    radar: "Hidden Cube Radar",
    merchant: "Black Cloud Cards",
    callout: "Boss Telegraph",
    heal: "Heal Alert",
  };
  const sections = {
    meter: {
      label: "Meter",
      groups: [
        ["Rankings", {
          metric: ["Starting metric", "dps", { dps: "DPS", damage: "Damage", hps: "HPS" }],
          maxPlayers: ["Max players shown", 10, { 5: "5", 8: "8", 10: "10", 12: "12", 20: "20", 0: "All" }],
          pinSelf: ["Keep my row at the top", false],
          playerName: ["My character name", "", "Use this when the replay has no local player ID."],
          partyOnly: ["Show rankings only for a group", false],
          idleDelay: ["Hide rankings after inactivity", 0, { 0: "Off", 5: "5 seconds", 15: "15 seconds", 30: "30 seconds" }],
        }],
        ["Display", {
          anonymous: ["Anonymize replay player names", false],
          showCp: ["Combat Power beside names", true],
          showShare: ["Party share per player", true],
          showHp: ["Target HP bar", true],
          compactNumbers: ["Shorten large numbers", true],
          rateSuffix: ["Show /s after rates", true],
          showPlay: ["Play and pause button in header", true],
        }],
      ],
    },
    appearance: {
      label: "Appearance",
      groups: [
        ["Layout", {
          anchor: ["Vertical position", "top", { top: "Top", center: "Center", bottom: "Bottom" }],
          details: ["Details and tools", "side", { side: "Beside meter", below: "Below meter" }],
          density: ["Player row density", "standard", { standard: "Standard", compact: "Compact" }],
          width: ["Meter width", 350, [300, 460, 5, " px"]],
          spacing: ["Bar spacing", 3, [0, 8, 1, " px"]],
          skillIconSize: ["Skill icon size", 16, [14, 28, 2, " px"]],
          titleSize: ["Title size", 14, [12, 18, 1, " px"]],
        }],
        ["Style", {
          font: ["Font", "meter", { meter: "Meter font", system: "System", serif: "Serif titles" }],
          palette: ["Settings colors", "slate", { slate: "Slate", midnight: "Midnight" }],
          opacity: ["Window opacity", 88, [50, 100, 1, "%"]],
          barTheme: ["Bar colors", "class", { class: "Class colors", ice: "Ice", gold: "Gold" }],
          texture: ["Bar texture", "beveled", { beveled: "Beveled", flat: "Flat", satin: "Satin" }],
          offsetTexture: ["Offset satin texture per row", false],
          selfTexture: ["Apply texture only to my bar", false],
          barStrength: ["Bar color strength", 75, [25, 100, 5, "%"]],
          boldNames: ["Bold player names", true],
          boldRates: ["Bold meter values", true],
          reduceMotion: ["Reduce animation", false],
        }],
      ],
    },
    tools: {
      label: "Tools",
      groups: [
        ["HUD", {
          showMeter: ["Show rankings and totals", true],
          showDock: ["Show Tools button", true],
          openTools: ["Open Tools at startup", false],
          showPing: ["Show game ping", true],
          showFps: ["Show average game FPS", true],
        }],
        ["Replay tools", Object.fromEntries(Object.entries(tools).map(([id, name]) => [id, [name, true]]))],
      ],
    },
    advanced: {
      label: "Advanced",
      groups: [
        ["Playback", {
          loop: ["Loop completed replays", false],
          autoPlay: ["Play demo on startup", true],
          speed: ["Playback speed", 1, { 0.5: "½×", 1: "1×", 1.5: "1½×", 2: "2×" }],
          updateMs: ["Meter update interval", 125, { 60: "60 ms", 125: "125 ms", 200: "200 ms", 500: "500 ms" }],
          shortcuts: ["Enable keyboard shortcuts", true],
        }],
      ],
    },
  };
  const fields = Object.fromEntries(Object.values(sections).flatMap(({ groups }) =>
    groups.flatMap(([, group]) => Object.entries(group))));

  function normalize(raw) {
    return Object.fromEntries(Object.entries(fields).map(([id, [, fallback, options]]) => {
      const value = raw && Object.hasOwn(raw, id) ? raw[id] : undefined;
      if (typeof value !== typeof fallback) return [id, fallback];
      if (Array.isArray(options)) {
        const [min, max, step] = options;
        const valid = Number.isFinite(value) && value >= min && value <= max && (value - min) % step === 0;
        return [id, valid ? value : fallback];
      }
      if (options && typeof options === "object") return [id, Object.hasOwn(options, value) ? value : fallback];
      if (typeof value === "string") return [id, value.trim().slice(0, 60)];
      return [id, value];
    }));
  }

  function decode(text) {
    const file = JSON.parse(text);
    if (file?.schema !== 1 || !file.preferences ||
        typeof file.preferences !== "object" || Array.isArray(file.preferences)) {
      throw new Error("Choose an A2Ez settings file.");
    }
    return normalize(file.preferences);
  }

  function encode(preferences) {
    return JSON.stringify({ schema: 1, preferences: normalize(preferences) }, null, 2) + "\n";
  }

  function load(storage) {
    try {
      const data = storage.getItem(key);
      if (data !== null) return decode(data);
      return normalize({ opacity: Number(storage.getItem(legacyOpacityKey)) });
    } catch {
      return normalize();
    }
  }

  function save(storage, preferences) {
    try {
      storage.setItem(key, encode(preferences));
      return true;
    } catch {
      return false;
    }
  }

  function ownPlayer(fight, playerName) {
    if (fight.selfPlayerId) return fight.selfPlayerId;
    if (!playerName) return undefined;
    const name = playerName.toLowerCase();
    const matches = fight.players.filter(player => player.name.trim().toLowerCase() === name);
    return matches.length === 1 ? matches[0].id : undefined;
  }

  function visibleRanks(ranked, maxPlayers, pinnedId) {
    const visible = ranked.slice(0, maxPlayers || ranked.length);
    const pinned = pinnedId && ranked.find(entry => entry.player.id === pinnedId);
    if (!pinned || visible[0] === pinned) return visible;
    return [pinned, ...visible.filter(entry => entry !== pinned)].slice(0, visible.length);
  }

  return { version, themes, tools, sections, fields, normalize, encode, decode, load, save, ownPlayer, visibleRanks };
})();
