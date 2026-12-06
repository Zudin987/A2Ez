"use strict";

globalThis.A2EzLive = (() => {
  const metrics = { dps: "dps", damage: "dmg", hps: "hps" };
  const jobs = new Set(["gladiator", "templar", "ranger", "assassin", "sorcerer", "cleric", "spiritmaster", "chanter", "brawler"]);
  const amount = value => typeof value === "number" && Number.isFinite(value) && value > 0 ?
    Math.min(value, Number.MAX_SAFE_INTEGER) : 0;
  const label = (text, max = 96) => typeof text === "string" ? text.trim().slice(0, max) : "";

  function read(snapshot) {
    if (snapshot?.v !== 1 || !Array.isArray(snapshot.rows)) return null;
    const rows = snapshot.rows.slice(0, 128).filter(row => row && typeof row === "object").map((row, index) => {
      const name = label(row.name) || (row.others ? "Other players" : "Unknown player");
      const job = jobs.has(row.cls) ? row.cls : "other";
      return {
        id: row.you ? "local-player" : JSON.stringify([job, name, row.others === true]),
        name,
        job,
        cp: label(row.stat, 32),
        local: row.you === true,
        dps: amount(row.dps),
        dmg: amount(row.dmg),
        hps: amount(row.hps),
        displayNumber: index + 1,
      };
    });
    const left = amount(snapshot.hpLeft);
    const max = amount(snapshot.hpMax);
    const hp = typeof snapshot.hp === "number" && Number.isFinite(snapshot.hp) ?
      Math.min(100, Math.max(0, snapshot.hp)) : null;
    return {
      rows,
      target: label(snapshot.target),
      elapsed: amount(snapshot.timeMs),
      hp,
      hpExact: max ? { left, max } : null,
    };
  }

  function rank(snapshot, metric, limit, pinLocal) {
    const column = metrics[metric] ?? "dps";
    const ranked = snapshot.rows.map(player => ({ player, value: player[column] }))
      .sort((a, b) => b.value - a.value || a.player.displayNumber - b.player.displayNumber);
    ranked.forEach((row, i) => { row.rank = i + 1; });
    const total = ranked.reduce((sum, row) => sum + row.value, 0);
    const max = ranked[0]?.value || 0;
    const visible = globalThis.A2EzSettings.visibleRanks(ranked, limit,
      pinLocal ? snapshot.rows.find(player => player.local)?.id : undefined);
    return { visible, total, max };
  }

  return { read, rank };
})();
