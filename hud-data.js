"use strict";

globalThis.A2EzHudData = (() => {
  const { rolling, sample } = globalThis.A2EzHudMetrics;
  const MAX_RADAR_RANGE = 120;
  const regular = { name: "Hidden Cube", keys: 1 };
  const large = { name: "Large Hidden Cube", keys: 5 };
  const cubeTypes = new Map([
    [1200039, regular], [1200040, regular], [1200041, regular], [1301199, regular],
    [1201756, large],
  ]);

  const list = value => Array.isArray(value) ? value : [];
  const name = value => typeof value === "string" ? value.trim().slice(0, 100) : "";
  const count = value => Number.isSafeInteger(value) && value >= 0 ? value : undefined;

  function radar(input) {
    const keys = count(input?.keys) ?? 0;
    const cubes = [];
    for (const cube of list(input?.cubes)) {
      const type = cubeTypes.get(cube?.templateId);
      if (!type || keys < type.keys || !Number.isFinite(cube.x) || !Number.isFinite(cube.y)) continue;
      const distance = Math.hypot(cube.x, cube.y);
      if (distance <= MAX_RADAR_RANGE) cubes.push({ ...type, x: cube.x, y: cube.y, distance });
    }
    return { keys, cubes: cubes.sort((a, b) => a.distance - b.distance).slice(0, 20) };
  }

  function merchant(input) {
    const cards = list(input?.cards).filter(card => name(card?.name)).slice(0, 10).map(card => ({
      name: name(card.name), kind: name(card.kind), price: count(card.price), oldPrice: count(card.oldPrice),
      souls: count(card.souls), needed: count(card.needed), owned: card.owned === true,
      maxed: card.maxed === true, soldOut: card.soldOut === true,
    }));
    return { cards, refreshAtMs: count(input?.refreshAtMs) };
  }

  function callout(input, at) {
    const text = name(input?.text);
    return text ? { text, endsAt: at + Math.min(count(input.durationMs) ?? 4500, 30_000) } : null;
  }

  function heal(input) {
    return list(input?.party).filter(player => name(player?.name) && Number.isFinite(player.hpPercent))
      .slice(0, 12).map(player => ({ name: name(player.name), cleanse: name(player.cleanse),
        hp: Math.min(100, Math.max(0, player.hpPercent)) }));
  }

  function read(raw, durationMs) {
    const snapshot = (event, key, parse) =>
      Object.hasOwn(event, key) ? (event[key] === null ? null : parse(event[key])) : undefined;
    const events = list(raw?.samples).filter(event =>
      count(event?.timeMs) !== undefined && event.timeMs <= durationMs).map(event => ({
      at: event.timeMs, ping: sample(event.pingMs, 60_000), fps: sample(event.fps, 2000),
      radar: snapshot(event, "radar", radar),
      merchant: snapshot(event, "merchant", merchant),
      callout: Object.hasOwn(event, "callout") ? callout(event.callout, event.timeMs) : undefined,
      heal: snapshot(event, "heal", heal),
    })).sort((a, b) => a.at - b.at);
    const timers = list(raw?.timers).filter(timer => name(timer?.name) && count(timer?.startMs) !== undefined)
      .map(timer => ({ name: name(timer.name), startMs: timer.startMs,
        endMs: Math.max(timer.startMs, count(timer.endMs) ?? timer.startMs + 60_000) }))
      .sort((a, b) => a.startMs - b.startMs);
    return { events, timers };
  }

  function cursor(data) {
    let index, position, ping, fps, nearby, shop, action, party;

    function reset() {
      index = 0;
      position = -1;
      ping = rolling();
      fps = rolling();
      nearby = shop = action = party = null;
    }

    reset();
    return {
      seek(at) {
        if (at < position) reset();
        position = at;
        while (index < data.events.length && data.events[index].at <= at) {
          const event = data.events[index++];
          if (event.ping !== undefined) ping.add(event.ping, event.at);
          if (event.fps !== undefined) fps.add(event.fps, event.at);
          if (event.radar !== undefined) nearby = event.radar;
          if (event.merchant !== undefined) shop = event.merchant;
          if (event.callout !== undefined) action = event.callout;
          if (event.heal !== undefined) party = event.heal;
        }
        return {
          at, ping: ping.read(at), fps: fps.read(at), radar: nearby,
          merchant: shop && (shop.refreshAtMs === undefined || shop.refreshAtMs > at) ? shop : null,
          callout: action && action.endsAt > at ? action : null,
          heal: party,
          timers: data.timers.filter(timer => timer.endMs > at).slice(0, 8),
        };
      },
    };
  }

  return { read, cursor, MAX_RADAR_RANGE };
})();
