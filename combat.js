"use strict";

window.A2EzCombat = (() => {
  const { numericId, classLabel } = window.A2EzGameData;

  function optionalId(raw, field) {
    const id = numericId(raw[field]);
    if (raw[field] !== undefined && !id) throw new Error(field + " must be a positive whole number.");
    return id;
  }

  function label(value) {
    return typeof value === "string" ? value.trim() || undefined : undefined;
  }

  function readFight(raw) {
    if (!raw || !Number.isSafeInteger(raw.durationMs) || raw.durationMs < 1 ||
        !Array.isArray(raw.players) || raw.players.length === 0 || !Array.isArray(raw.events)) {
      throw new Error("Expected durationMs, players and events.");
    }
    if (raw.targetMaxHp !== undefined && (!Number.isSafeInteger(raw.targetMaxHp) || raw.targetMaxHp < 1)) {
      throw new Error("targetMaxHp must be a positive whole number.");
    }

    const encounter = label(raw.encounter);
    const targetId = optionalId(raw, "targetId");
    if (!encounter && !targetId) throw new Error("Expected an encounter name or targetId.");

    const playerIds = new Set();
    const players = raw.players.map((player) => {
      if (!player || typeof player.id !== "string" || !player.id.trim() ||
          playerIds.has(player.id) || typeof player.name !== "string" || !player.name.trim()) {
        throw new Error("Each player needs a unique id and a name.");
      }
      const job = label(player.class);
      const prefix = optionalId(player, "classPrefix");
      const rosterId = optionalId(player, "rosterClassId");
      if (!job && !prefix && !rosterId) throw new Error("Each player needs a class, classPrefix or rosterClassId.");
      playerIds.add(player.id);
      return {
        id: player.id,
        name: player.name,
        class: job ?? classLabel(prefix, rosterId),
        combatPower: numericId(player.combatPower) ?? numericId(player.cp),
      };
    });

    const events = raw.events.map((event) => {
      if (!event || !Number.isSafeInteger(event.timeMs) || event.timeMs < 0 ||
          event.timeMs > raw.durationMs || !playerIds.has(event.playerId) ||
          !Number.isSafeInteger(event.amount) || event.amount <= 0 ||
          (event.type !== undefined && event.type !== "damage" && event.type !== "healing") ||
          (event.critical !== undefined && typeof event.critical !== "boolean")) {
        throw new Error("A combat event has an invalid timestamp, player, skill, amount, type or critical flag.");
      }
      const skillName = label(event.skill);
      const skillId = optionalId(event, "skillId");
      if (!skillName && !skillId) throw new Error("Each combat event needs a skill name or skillId.");
      return {
        timeMs: event.timeMs,
        playerId: event.playerId,
        skillName,
        skillId,
        amount: event.amount,
        type: event.type ?? "damage",
        critical: event.critical ?? false,
      };
    });
    events.sort((left, right) => left.timeMs - right.timeMs);

    const selfPlayerId = raw.selfPlayerId;
    if (selfPlayerId !== undefined && !playerIds.has(selfPlayerId)) {
      throw new Error("selfPlayerId must match a player id in the recording.");
    }
    const hud = window.A2EzHudData.read(raw.hud, raw.durationMs);
    return { encounter, targetId, durationMs: raw.durationMs, targetMaxHp: raw.targetMaxHp, players, events, hud, selfPlayerId };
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
        const key = event.skillId ?? event.skillName;
        if (!stats.skills.has(key)) {
          stats.skills.set(key, { id: event.skillId, name: event.skillName, total: 0, hits: 0, criticals: 0 });
        }
        const skill = stats.skills.get(key);
        skill.name ??= event.skillName;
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

    function lastEventTime() {
      return fight.events[cursor - 1]?.timeMs ?? 0;
    }

    reset();
    return { seek, rank, targetHp, lastEventTime };
  }

  return { readFight, createReplay };
})();
