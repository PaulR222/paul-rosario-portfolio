import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import test from "node:test";
import { runInNewContext } from "node:vm";
import { mergeRecords } from "../src/lib/tower-records.ts";

// Exercise the shipped engine inside its self-contained bundle without PIXI or a live site.
const game = readFileSync(new URL("../private/tower-defense/game.html", import.meta.url), "utf8");
function section(start, end) {
  const from = game.indexOf(start);
  const to = game.indexOf(end, from);
  assert.ok(from >= 0 && to > from, start);
  return game.slice(from, to);
}

test("records keep independent per-stat maxima and reject invalid level/difficulty data", () => {
  const first = { bestScore: -40, bestEbl: 28, bestKps: 2, bestGold: 0 };
  const next = { bestScore: 200, bestEbl: 22, bestKps: 1, bestGold: 9 };
  const records = mergeRecords({ "0:easy": first }, {
    "0:easy": next, "0:hard": first, "23:unlhard": next,
    "24:easy": next, "0:other": first, "0:normal": { ...first, bestGold: 10 },
    "1:easy": { ...first, bestScore: "100" },
  });
  assert.deepEqual(records, {
    "0:easy": { ...next, bestEbl: 28, bestKps: 2 }, "0:hard": first, "23:unlhard": next,
  });
});

test("battle history retains layouts, support units, gold transitions and rolling KPS", () => {
  const Score = runInNewContext(section("var TowerOperation;", "exports.Score = Score;") + "\nScore", {
    exports: {}, pavilion_1: { Pavilion: { MAXGOLD: 9 } },
    constants_1: { TOWER_BUILD_PENALTY: -40, TOWER_RECLAIM_BOUNTY: 20 },
  });
  let t = 0;
  const level = {
    getGameTime: () => t, getEBL: () => 18, towers: [], underConstructionTowers: [],
    terra: { nrows: 11, ncols: 19 }, floorPlan: {},
    pavilion: { getCenterCell: () => [4, 8], numSafeGold: 9 },
    shipScheduler: { deployedShips: [], getTotalDuration: () => 10,
      getGhostCountFromAllShips: () => 8, getTotalWaves: () => 2 },
  };
  const score = new Score(level);
  const start = score.recordFrame();
  const tower = { uid: 0, type: "gun", cell: [3, 5], health: 0, spec: { maxhealth: 4 } };
  level.underConstructionTowers.push(tower);
  score.countTowerBuild(tower, 200, 22);
  level.pavilion.numSafeGold--;
  for (const type of Object.keys(score.units)) score.countGhostEntry(250, { type });
  score.countGhostKill(800, { type: "virus" });
  score.countGhostEscape(970, { type: "walker" });
  t = 1000;
  const during = score.recordFrame();
  assert.equal(start.layout.length, 0);
  assert.equal(start.ghosts.all[0], 0);
  assert.equal(during.towers.gun, 1);
  assert.deepEqual([...during.ghosts.all], [6, 1, 1]);
  assert.deepEqual([...during.gold], [8, 1, 0]);
  score.countGhostKill(1500, { type: "hitman" });
  score.countGoldLoss(1600);
  t = 2000;
  assert.equal(score.recordFrame().layout, during.layout);
  level.underConstructionTowers.pop();
  score.countTowerDestroy(tower, t, 18);
  const end = score.recordFrame();
  assert.equal(score.battle.length, 3);
  assert.equal(end.towers.total, 0);
  assert.equal(during.layout.length, 1);
  assert.deepEqual([...end.gold], [8, 0, 1]);
  assert.equal(end.kps, 1);
  assert.equal(score.maxkps, 2);
  assert.equal(score.maxebl, 22);
  assert.equal(end.score, -40);
});

test("active towers reassess gold pickups and always prefer live Hitmen", () => {
  class Hitman {}
  class GoldCarrierGhost {}
  class Wagon { getNumGoldPassengers() { return 1; } }
  const Tower = runInNewContext("(class {" + section("    priority(ghost) {", "    toString() {") + "})",
    { ghost_1: { Hitman, GoldCarrierGhost, Wagon } });
  for (const type of ["gun", "canon", "laser"]) {
    const tower = new Tower();
    const carrier = new GoldCarrierGhost(), ordinary = new GoldCarrierGhost(), hitman = new Hitman();
    tower.type = type;
    tower.ghostsInRange = [carrier, ordinary];
    tower.setFiringTarget = ghost => { tower.track = ghost; };
    tower.retarget();
    assert.equal(tower.track, ordinary);
    carrier.gold = {};
    tower.retarget();
    assert.equal(tower.track, type === "gun" ? ordinary : carrier);
    tower.ghostsInRange.push(hitman);
    tower.retarget();
    assert.equal(tower.track, hitman);
    hitman.isdead = true;
    const wagon = new Wagon();
    tower.ghostsInRange = [hitman, wagon, ordinary];
    tower.retarget();
    assert.equal(tower.track, type === "gun" ? ordinary : wagon);
  }
});

test("preview measures round trip and rejects sealing even the longer of two routes", () => {
  const ctx = { exports: {}, log_1: { Log: { assert } } };
  ctx.grid_1 = runInNewContext(section("class GridBit {", "exports.Grid = Grid;") + "({Grid,GridBit})", ctx);
  const Terra = runInNewContext(section("const INVALID_CELLIDX_UINT16 =", "exports.RectTerra =") + "RectTerra", ctx);
  const Scheduler = runInNewContext("(class {" + section("    previewRoute(cell) {", "    updateAllShipPaths()") + "})");
  const terra = new Terra({ nrows: 3, ncols: 7, cellsize: 100 });
  const scheduler = new Scheduler();
  scheduler.level = { terra, pavilion: { entryCell: [1, 2] } };
  const ship = col => ({ spawnCell: [1, col], isDeparted: () => false });
  scheduler.deployedShips = [ship(0)];
  assert.equal(scheduler.previewRoute([1, 1]), 8);
  assert.equal(terra.isWallAt(1, 1), false);
  scheduler.deployedShips.push(ship(6));
  terra.setWallAt(0, 4);
  terra.setWallAt(2, 4);
  assert.equal(scheduler.previewRoute([1, 4]), null);
  scheduler.deployedShips[1].isDeparted = () => true;
  assert.equal(scheduler.previewRoute([1, 4]), 4);
});
