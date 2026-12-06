"use strict";

window.A2EzDemo = (() => {
  const roster = [
    ["ranger", "MrEz", "Ranger", 240900, 17200, ["Gale Arrow", "Rapid Shot", "Piercing Arrow"]],
    ["assassin", "Vesper", "Assassin", 232800, 16600, ["Ambush", "Swift Edge", "Shadow Strike"]],
    ["sorcerer", "Halcyon", "Sorcerer", 227500, 15200, ["Flame Bolt", "Ice Spear", "Arcane Burst"]],
    ["gladiator", "Riven", "Gladiator", 213600, 12600, ["Overhead Slam", "Rending Blow", "Whirlwind"]],
    ["chanter", "Solane", "Chanter", 211200, 9800, ["Impact Strike", "Sonic Swing", "Resonance"]],
    ["cleric", "Aster", "Cleric", 224700, 7500, ["Earth Retribution", "Bolt", "Condemnation"]],
  ];
  const players = roster.map(([id, name, playerClass, combatPower]) => ({ id, name, class: playerClass, combatPower }));
  const durationMs = 128000;
  const events = [];

  let seed = 187;
  function random() {
    seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0;
    return seed / 4294967296;
  }

  for (const [index, [playerId, , , , baseDamage, skills]] of roster.entries()) {
    for (let timeMs = 450 + index * 75; timeMs < durationMs; timeMs += 480 + Math.round(random() * 420)) {
      if ((timeMs >= 43500 && timeMs < 47500) || (timeMs >= 88000 && timeMs < 92500)) continue;

      const skillIndex = Math.floor(random() * skills.length);
      const critical = random() < 0.38 + (index % 3) * 0.09;
      const burst = 1 + Math.sin(timeMs / 7000 + index * 2) * 0.55;
      const amount = Math.round(baseDamage * (1.5 - skillIndex * 0.28) * burst *
        (0.69 + random() * 0.62) * (critical ? 1.55 : 1));
      events.push({ timeMs, playerId, skill: skills[skillIndex], amount, critical });
    }
  }

  for (const [playerId, spacing, skill] of [
    ["cleric", 1150, "Radiant Recovery"],
    ["cleric", 2450, "Healing Light"],
    ["chanter", 1750, "Recovery Spell"],
    ["chanter", 2960, "Healing Burst"],
    ["ranger", 8100, "Recovery Tonic"],
  ]) {
    for (let timeMs = spacing; timeMs < durationMs; timeMs += spacing) {
      events.push({
        timeMs, playerId, skill, type: "healing",
        amount: Math.round((playerId === "cleric" ? 24000 : 10800) * (0.6 + random() * 0.8)),
        critical: random() < 0.18,
      });
    }
  }

  const targetMaxHp = events.reduce((total, event) => total + (event.type === "healing" ? 0 : event.amount), 0);
  return { encounter: "Ludra · Hard", durationMs, targetMaxHp, players, events };
})();
