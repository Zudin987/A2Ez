"use strict";

window.A2EzGameData = (() => {
  // A2Tools job class names, skill prefixes, and observed roster ID ranges.
  const classes = [
    { name: "Gladiator", file: "검성", prefix: 11, rosterStart: 5 },
    { name: "Templar", file: "수호성", prefix: 12, rosterStart: 9 },
    { name: "Assassin", file: "살성", prefix: 13, rosterStart: 17 },
    { name: "Ranger", file: "궁성", prefix: 14, rosterStart: 13, aliases: ["Marksman"] },
    { name: "Sorcerer", file: "마도성", prefix: 15, rosterStart: 25 },
    { name: "Spiritmaster", file: "정령성", prefix: 16, rosterStart: 21, aliases: ["Elementalist"] },
    { name: "Cleric", file: "치유성", prefix: 17, rosterStart: 29 },
    { name: "Chanter", file: "호법성", prefix: 18, rosterStart: 33 },
    { name: "Brawler", file: "권성", prefix: 19, aliases: ["Fighter", "拳星"] },
  ];
  const normalize = (label) => label.normalize("NFC").toLowerCase().replace(/[\s_-]+/g, "");
  const classNames = new Map(classes.flatMap((job) =>
    [job.name, job.file, ...(job.aliases ?? [])].map((label) => [normalize(label), job])));
  const prefixes = new Map(classes.map((job) => [job.prefix, job]));
  const catalogPaths = {
    skills: "i18n/skills/en.json",
    npcs: "i18n/npcs/en.json",
    skillIcons: "skill_icons.json",
  };

  let catalog;
  const urls = new Map();

  function numericId(value) {
    const id = typeof value === "string" && /^\d+$/.test(value) ? Number(value) : value;
    return Number.isSafeInteger(id) && id > 0 ? id : undefined;
  }

  function classKey(label) {
    const job = classNames.get(normalize(label));
    return job ? normalize(job.name) : "other";
  }

  function classLabel(prefix, rosterId) {
    const job = prefixes.get(prefix) ?? classes.find(({ rosterStart }) =>
      rosterId >= rosterStart && rosterId < rosterStart + 4);
    return job?.name ?? "Unknown class";
  }

  async function readCatalog(file) {
    if (!file) return new Map();
    let entries;
    try {
      const raw = JSON.parse(await file.text());
      if (!raw || Array.isArray(raw) || typeof raw !== "object") throw new Error("Invalid catalog");
      entries = Object.entries(raw);
    } catch {
      throw new Error("Couldn't read " + (file.webkitRelativePath || file.name) + ".");
    }
    const values = new Map();
    for (const [key, value] of entries) {
      const id = numericId(key);
      const text = typeof value === "string" ? value : value?.name;
      if (id && typeof text === "string" && text.trim()) values.set(id, text.trim());
    }
    return values;
  }

  function pathOf(file) {
    return (file.webkitRelativePath || file.name).normalize("NFC").toLowerCase();
  }

  async function readFolder(files) {
    const artwork = new Map();
    const catalogs = {};
    for (const file of files) {
      const path = pathOf(file);
      for (const [type, suffix] of Object.entries(catalogPaths)) {
        if (path === suffix || path.endsWith("/" + suffix)) catalogs[type] = file;
      }
      const stem = file.name.match(/^(.+)\.(?:png|webp|jpe?g)$/i)?.[1];
      if (!stem) continue;
      const imageKey = normalize(stem);
      if (!artwork.has(imageKey) || path.includes("/public/src/assets/")) artwork.set(imageKey, file);
    }

    const badges = new Map();
    for (const [key, job] of classNames) {
      const png = artwork.get(job.file) ?? artwork.get(key);
      if (png) badges.set(normalize(job.name), png);
    }
    if (badges.size === 0 && !Object.keys(catalogs).length) {
      throw new Error("Choose the A2Tools source folder or its class assets folder.");
    }

    const [skills, npcs, skillIcons] = await Promise.all([
      readCatalog(catalogs.skills), readCatalog(catalogs.npcs), readCatalog(catalogs.skillIcons),
    ]);
    if (!badges.size && !skills.size && !npcs.size && !skillIcons.size) {
      throw new Error("No recognized A2Tools entries found.");
    }
    return { badges, artwork, skills, npcs, skillIcons };
  }

  function use(next) {
    for (const url of urls.values()) URL.revokeObjectURL(url);
    urls.clear();
    catalog = next;
  }

  function imageUrl(file) {
    if (!file) return undefined;
    if (!urls.has(file)) urls.set(file, URL.createObjectURL(file));
    return urls.get(file);
  }

  function classIcon(key) {
    return imageUrl(catalog?.badges.get(key));
  }

  function skillName(id, label) {
    const npcVariant = id >= 3000000 && id < 3100000 ? catalog?.skills.get(id * 10 + 1) : undefined;
    return label ?? catalog?.skills.get(id) ?? npcVariant ?? "Skill " + id;
  }

  function skillIcon(id) {
    if (!catalog || !id) return undefined;
    const prefix = Number(String(id).padEnd(4, "0").slice(0, 4));
    const icon = catalog.skillIcons.get(id) ?? catalog.skillIcons.get(prefix);
    return icon ? imageUrl(catalog.artwork.get(normalize(icon))) : undefined;
  }

  function targetName(id, label) {
    return label ?? catalog?.npcs.get(id) ?? "NPC " + id;
  }

  return { numericId, classKey, classLabel, readFolder, use, classIcon, skillName, skillIcon, targetName };
})();
