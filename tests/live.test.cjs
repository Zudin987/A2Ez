"use strict";

const assert = require("node:assert/strict");
const { test } = require("node:test");
require("../settings.js");
require("../desktop/live-model.js");
const live = globalThis.A2EzLive;

const snapshot = {
  v: 1, target: "Ludra", timeMs: 38500, hp: 34.5, hpLeft: 34500, hpMax: 100000,
  rows: [
    { name: "Aster", cls: "cleric", stat: "240k", dps: 2000, dmg: 77000, hps: 3900 },
    { name: "MrEz", cls: "ranger", you: true, dps: 4000, dmg: 154000, hps: 120 },
  ],
};

test("read a live A2Tools snapshot and keep empty or unknown fields safe", () => {
  const data = live.read(snapshot);
  assert.equal(data.elapsed, 38500);
  assert.equal(data.target, "Ludra");
  assert.equal(data.hp, 34.5);
  assert.deepEqual(data.hpExact, { left: 34500, max: 100000 });
  assert.equal(data.rows[0].cp, "240k");
  assert.equal(live.read({ ...snapshot, v: 2 }), null);
  assert.equal(live.read({ ...snapshot, hp: null, rows: [] }).hp, null);
  assert.equal(live.read({ v: 1, rows: [{ cls: "<script>", dps: "10000" }] }).rows[0].dps, 0);
  assert.equal(live.read({ v: 1, rows: [{ cls: "<script>" }] }).rows[0].job, "other");
});

test("rank by DPS or HPS, pin the local row, and calculate totals from the supplied rows", () => {
  const data = live.read(snapshot);
  assert.equal(live.rank(data, "dps", 10, false).visible[0].player.name, "MrEz");
  const healing = live.rank(data, "hps", 1, true);
  assert.equal(healing.visible[0].player.name, "MrEz");
  assert.equal(healing.visible[0].rank, 2);
  assert.equal(healing.max, 3900);
  assert.equal(healing.total, 4020);
});
