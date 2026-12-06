"use strict";

const assert = require("node:assert/strict");
const { test } = require("node:test");
require("../settings.js");

const settings = globalThis.A2EzSettings;

test("legacy opacity migrates and invalid values fall back to defaults", () => {
  const data = new Map([["a2ez.windowOpacity", "71"]]);
  const storage = { getItem: key => data.get(key) ?? null, setItem: (key, value) => data.set(key, value) };
  assert.equal(settings.load(storage).opacity, 71);
  assert.equal(settings.save(storage, {
    opacity: 66, metric: "hps", speed: 2, maxPlayers: 7, width: 305, spacing: "6", unknown: true,
  }), true);
  const saved = settings.load(storage);
  assert.equal(saved.opacity, 66);
  assert.equal(saved.metric, "hps");
  assert.equal(saved.speed, 2);
  assert.equal(saved.maxPlayers, 10);
  assert.equal(saved.width, 305);
  assert.equal(saved.spacing, 3);
  assert.equal(Object.hasOwn(saved, "unknown"), false);
  assert.deepEqual(settings.load(undefined), settings.normalize());
  assert.equal(settings.save(undefined, saved), false);
});

test("profile import accepts supported fields and rejects invalid files", () => {
  assert.throws(() => settings.decode("{}"), /A2Ez settings/);
  assert.throws(() => settings.decode('{"schema":1,"preferences":[]}'), /A2Ez settings/);
  assert.throws(() => settings.decode('{"schema":2,"preferences":{}}'), /A2Ez settings/);
  const preferences = settings.normalize({ playerName: "  MrEz ", showCp: false, radar: false });
  assert.equal(preferences.playerName, "MrEz");
  assert.deepEqual(settings.decode(settings.encode(preferences)), preferences);
});

test("ranking limits keep true ranks and include the pinned player within the cap", () => {
  const players = [
    { id: "p1", name: "Aster" },
    { id: "p2", name: "Vesper" },
    { id: "p3", name: "mrez" },
  ];
  const ranked = players.map((player, index) => ({ player, value: 100 - index * 10 }));
  assert.equal(settings.ownPlayer({ players, selfPlayerId: "p2" }, "MrEz"), "p2");
  assert.equal(settings.ownPlayer({ players }, "MrEz"), "p3");
  assert.equal(settings.ownPlayer({ players: [...players, { id: "p4", name: "MrEz" }] }, "MrEz"), undefined);
  assert.deepEqual(settings.visibleRanks(ranked, 2, "p3"), [ranked[2], ranked[0]]);
  assert.deepEqual(settings.visibleRanks(ranked, 0, "p3"), [ranked[2], ranked[0], ranked[1]]);
  assert.deepEqual(settings.visibleRanks(ranked, 2, "unavailable"), ranked.slice(0, 2));
  assert.deepEqual(ranked.map(entry => entry.player.id), ["p1", "p2", "p3"]);
});
