"use strict";

window.A2EzCombat = (() => {
  function readFight(raw) {
    if (!raw || typeof raw.encounter !== "string" || !raw.encounter.trim() ||
        !Number.isSafeInteger(raw.durationMs) || raw.durationMs < 1 ||
        !Array.isArray(raw.players) || raw.players.length === 0 || !Array.isArray(raw.events)) {
      throw new Error("Expected an encounter, durationMs, players and events.");
    }
    if (raw.targetMaxHp !== undefined && (!Number.isSafeInteger(raw.targetMaxHp) || raw.targetMaxHp < 1)) {
      throw new Error("targetMaxHp must be a positive whole number.");
    }

    const playerIds = new Set();
    const players = raw.players.map((player) => {
      if (!player || typeof player.id !== "string" || !player.id.trim() ||
          playerIds.has(player.id) || typeof player.name !== "string" || !player.name.trim() ||
          typeof player.class !== "string" || !player.class.trim()) {
        throw new Error("Each player needs a unique id, a name and a class.");
      }
      playerIds.add(player.id);
      return { id: player.id, name: player.name, class: player.class };
    });

    const events = raw.events.map((event) => {
      if (!event || !Number.isSafeInteger(event.timeMs) || event.timeMs < 0 ||
          event.timeMs > raw.durationMs || !playerIds.has(event.playerId) ||
          typeof event.skill !== "string" || !event.skill.trim() ||
          !Number.isSafeInteger(event.amount) || event.amount <= 0 ||
          (event.type !== undefined && event.type !== "damage" && event.type !== "healing") ||
          (event.critical !== undefined && typeof event.critical !== "boolean")) {
        throw new Error("A combat event has an invalid timestamp, player, skill, amount, type or critical flag.");
      }
      return {
        timeMs: event.timeMs,
        playerId: event.playerId,
        skill: event.skill,
        amount: event.amount,
        type: event.type ?? "damage",
        critical: event.critical ?? false,
      };
    });
    events.sort((left, right) => left.timeMs - right.timeMs);

    return { encounter: raw.encounter, durationMs: raw.durationMs, targetMaxHp: raw.targetMaxHp, players, events };
  }

  function emptyStats() {
    return { total: 0, hits: 0, criticals: 0, skills: new Map() };
  }

  function createReplay(fight) {
    let playerStats;
    let cursor;
    let position;
    let targetDamage;

    function reset() {
      playerStats = new Map(fight.players.map((player) => [
        player.id, { damage: emptyStats(), healing: emptyStats() },
      ]));
      cursor = 0;
      position = -1;
      targetDamage = 0;
    }

    function seek(timeMs) {
      const nextPosition = Math.min(Math.max(timeMs, 0), fight.durationMs);
      if (nextPosition < position) reset();
      position = nextPosition;

      while (cursor < fight.events.length && fight.events[cursor].timeMs <= position) {
        const event = fight.events[cursor++];
        const stats = playerStats.get(event.playerId)[event.type];
        if (!stats.skills.has(event.skill)) {
          stats.skills.set(event.skill, { name: event.skill, total: 0, hits: 0, criticals: 0 });
        }
        const skill = stats.skills.get(event.skill);
        skill.total += event.amount;
        skill.hits++;
        skill.criticals += Number(event.critical);
        stats.total += event.amount;
        stats.hits++;
        stats.criticals += Number(event.critical);
        if (event.type === "damage") targetDamage += event.amount;
      }
    }

    function rank(metric) {
      const type = metric === "hps" ? "healing" : "damage";
      const elapsedSeconds = Math.max(position / 1000, 1);
      return fight.players.map((player, index) => {
        const stats = playerStats.get(player.id)[type];
        const rate = stats.total / elapsedSeconds;
        const value = metric === "damage" ? stats.total : rate;
        return { player, stats, rate, value, index };
      }).sort((left, right) => right.value - left.value || left.index - right.index);
    }

    function targetHp() {
      if (!fight.targetMaxHp) return null;
      return { remaining: Math.max(0, fight.targetMaxHp - targetDamage), max: fight.targetMaxHp };
    }

    reset();
    return { seek, rank, targetHp };
  }

  return { readFight, createReplay };
})();
