import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import test from "node:test";
import { runInNewContext } from "node:vm";
import { mergeRecords } from "../src/lib/tower-records.ts";

// Exercise the shipped engine inside its self-contained bundle without PIXI or a live site.
const game = readFileSync(new URL("../private/tower-defense/game.html", import.meta.url), "utf8");
function section(start, end, after = "") {
  const offset = game.indexOf(after);
  assert.ok(offset >= 0, after);
  const from = game.indexOf(start, offset);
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
  t = 800;
  score.countGhostKill(800, { type: "virus" });
  score.countGhostEscape(970, { type: "walker" });
  t = 1000;
  const during = score.recordFrame();
  assert.equal(start.layout.length, 0);
  assert.equal(start.ghosts.all[0], 0);
  assert.equal(during.towers.gun, 1);
  assert.deepEqual([...during.ghosts.all], [6, 1, 1]);
  assert.deepEqual([...during.gold], [8, 1, 0]);
  t = 1500;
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
  assert.equal(score.peakFrame.t, 1500);
  assert.equal(score.peakFrame.kps, 2);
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

test("accelerated frames preserve weapon and wave cadence at 30, 60 and 120 fps", async () => {
  const Timer = runInNewContext(section("class Timer {", "exports.Timer = Timer;") + "Timer");
  const Clock = runInNewContext("(class {" + section("    async advanceFrame(dt)", "    getGameTime() {") + "})");
  for (const fps of [30, 60, 120]) {
    for (const speed of [1, 2, 4, 8]) {
      const counts = [0, 0, 0, 0, 0, 0, 0];
      const timers = [1000, 500, 2000, 1000, 100, 50, 8000 / 256]
        .map((period, i) => new Timer(period, () => counts[i]++));
      const clock = Object.assign(new Clock(), {
        pendingTime: 0, timeScale: speed, curInstant: 0, simulationTicks: 0,
        simulateStep(time) { timers.forEach(timer => timer.tick(time)); },
      });
      for (let i = 0; i < 8 * fps / speed; i++) await clock.advanceFrame(1000 / fps);
      assert.deepEqual(counts, [8, 16, 4, 8, 80, 160, 256], fps + " fps at " + speed + "x");
      for (let i = 8 * fps / speed; i < 60 * fps / speed; i++) await clock.advanceFrame(1000 / fps);
      assert.equal(clock.curInstant, 60000);
      assert.deepEqual(counts, [60, 120, 30, 60, 600, 1200, 1920], fps + " fps at " + speed + "x");
    }
  }
  // A ship resolves its arrival, clears the path and opens its door before deployment.
  let ready = false;
  const transition = Object.assign(new Clock(), {
    pendingTime: 0, timeScale: 8, curInstant: 0, simulationTicks: 0,
    simulateStep() {
      if (this.simulationTicks === 1) {
        Promise.resolve().then(() => Promise.resolve()).then(() => { ready = true; });
      } else {
        assert.ok(ready, "a fast-forward step overtook the ship transition");
      }
    },
  });
  await transition.advanceFrame(1000 / 60);
  assert.equal(transition.simulationTicks, 8);
  const shots = [];
  const timer = new Timer(50, n => {
    shots.push(n);
    if (n === 2) timer.freezeTrigger();
  });
  timer.tick(0);
  timer.tick(500);
  timer.unfreezeTrigger();
  timer.tick(2000);
  assert.deepEqual(shots, [0, 1, 2, 3]);
});

test("overlapping Virus effects retain new enemies and recover only at the last expiry", () => {
  const Impairments = runInNewContext(section("class TowerImpairmentService", "class AttackDeliveryService") + "TowerImpairmentService");
  const Tower = runInNewContext("(class {" + section("    impair() {", "    setRangeGraphics() {") +
    section("    onVisibilityStart(other) {", "    setFiringTarget(ghost)", "class Tower extends actor_1.Actor") + "})");
  let now = 0;
  const effects = new Impairments({ getGameTime: () => now });
  const tower = Object.assign(new Tower(), {
    sprTowerImpaired: {}, sprTowerActive: {}, fireTimer: { freezeTrigger() {} },
    ghostsInRange: [], lastActivityBeginInstant: NaN,
    retarget() { this.track = this.ghostsInRange[0]; },
  });
  const enemy = { uid: 9 };
  effects.impairTower(tower, 10);
  now = 5000;
  effects.impairTower(tower, 10);
  tower.onVisibilityStart(enemy);
  effects.tick(10001);
  assert.equal(tower.impaired, true);
  assert.equal(tower.track, undefined);
  effects.tick(15000);
  assert.equal(tower.impaired, false);
  assert.equal(tower.track, enemy);
});

test("right-click reclaims once without opening upgrades or placing a replacement", () => {
  const handlers = {};
  const Level = runInNewContext(section("var TowerAction;", "class AutoPlayer") +
    "(class {" + section("    getUnderConstructionTowerAt(cell)", "    isTowerAt(cell)") +
    section("    refundFor(tower)", "    removeTower(tower,") +
    section("    registerMouseInteraction()", "    startUpgrade(tower, key)") + "})",
    { exports: {}, model_1: { spec: { reclaimFraction: 0.8 } } });
  const listen = (name, fn) => { handlers[name] = fn; };
  const tower = { cell: [2, 3], health: 5, spec: { maxhealth: 5, construction: { cost: 20 } } };
  let credits = 0, reclaims = 0;
  const level = Object.assign(new Level(), {
    app: { stage: { on: listen }, view: { addEventListener: listen }, ticker: { started: true } },
    terra: { resolveCell: point => point, isValidCell: () => true },
    cursor: { adjustCoord: point => point }, viewportToDocument: point => point,
    towers: [tower], underConstructionTowers: [],
    removeTower() { this.towers.pop(); }, removeUnderConstructionTower() { this.underConstructionTowers.pop(); },
    score: { active: true, countTowerReclaim() { reclaims++; } },
    economy: { reclaim(amount) { credits += amount; } }, getGameTime: () => 0, getEBL: () => 0,
  });
  level.registerMouseInteraction();
  const click = () => handlers.rightclick({ data: { originalEvent: { offsetX: 2, offsetY: 3 } } });
  level.pauseScheduled = true;
  click();
  assert.equal(reclaims, 0);
  level.pauseScheduled = false;
  click();
  click();
  assert.deepEqual([level.towers.length, reclaims, credits], [0, 1, 16]);
  level.underConstructionTowers.push(tower);
  click();
  assert.deepEqual([level.underConstructionTowers.length, reclaims, credits], [0, 2, 32]);
});

test("hover lists only remaining upgrades, tracks credit and buys directly on the hovered tower", () => {
  const makeButton = upgrade => ({ dataset: { upgrade }, querySelector: () => ({}) });
  const rate = makeButton("rate"), range = makeButton("range");
  const panel = {
    hidden: true, children: [rate, range], style: { setProperty() {} }, classList: { toggle() {} },
    offsetWidth: 200, offsetHeight: 90, querySelector: selector => selector.includes("rate") ? rate : range,
    addEventListener(name, handler) { this[name] = handler; },
  };
  const tower = {
    type: "gun", spec: { upgrade: { rate: { cost: 15 }, range: { cost: 15 } } },
    isRateUpgradable: () => false, isRangeUpgradable: () => true,
  };
  let credits = 10;
  const purchases = [];
  const level = {
    score: { active: true }, towers: [tower], underConstructionTowers: [], isPlaying: () => true,
    app: { view: { getBoundingClientRect: () => ({ left: 0, top: 0 }) }, stage: { scale: { y: 1 } } },
    terra: { cellsize: 60 }, documentToViewport: () => [300, 240],
    economy: { canAfford: cost => credits >= cost }, performTowerAction: (...args) => purchases.push(args),
  };
  const { hoverTower, refreshQuickUpgrades } = runInNewContext(
    section("const quickUpgrades =", "function upgrade(tower)") + "({hoverTower,refreshQuickUpgrades})", {
      player: { level }, view: "playing", document: { querySelector: () => panel },
      innerWidth: 800, innerHeight: 480, clearTimeout, TowerAction: { UPGRADE_INC_RANGE: "range" },
    });
  hoverTower(tower);
  assert.ok(panel.hidden);
  level.towerUpgradeSupport = true;
  hoverTower(tower);
  assert.ok(!panel.hidden && rate.hidden && !range.hidden && range.disabled);
  const click = () => panel.click({ target: { closest: () => range } });
  click();
  assert.equal(purchases.length, 0);
  credits = 15;
  refreshQuickUpgrades();
  assert.equal(range.disabled, false);
  click();
  assert.deepEqual(purchases, [[tower, "range"]]);
  level.towers.pop();
  click();
  assert.ok(panel.hidden);
  assert.equal(purchases.length, 1);
});

test("the tower menu pauses and restores speed on upgrades, reclaim and cancel", () => {
  const spec = runInNewContext(section("exports.spec = {", "/***/ }),") + "exports.spec", { exports: {} });
  const tower = { type: "gun", spec: spec.towers.gun, health: 5, setFocus() {}, unsetFocus() {}, isImpaired: () => false };
  const level = {
    economy: { resources: 100, canAfford: () => true }, towerUpgradeSupport: true, refundFor: () => 16,
    getTimeScale() { return this.speed; }, setTimeScale(speed) { this.speed = speed; },
    pause() { this.paused = true; this.speed = 1; },
    performTowerAction(target) { assert.equal(target, tower); assert.ok(this.paused); },
  };
  const { upgrade, dismissTower, TowerAction } = runInNewContext(section("var TowerAction;", "class AutoPlayer") +
    section("function upgrade(tower)", "function launch()") + "({upgrade, dismissTower, TowerAction})", {
    exports: {}, player: { level }, towerNames: { gun: "Gun" }, button() {}, show() {},
    resume() { level.paused = false; },
  });
  for (const speed of [1, 2, 4, 8]) {
    level.speed = speed;
    for (const action of [TowerAction.UPGRADE_INC_RATE, TowerAction.UPGRADE_INC_RANGE, TowerAction.RECLAIM, undefined]) {
      upgrade(tower);
      assert.ok(level.paused);
      dismissTower(action);
      assert.equal(level.paused, false);
      assert.equal(level.speed, speed);
    }
  }
});

test("upgrade purchases require unlock and credit, charge once, and finish independently", () => {
  const Animation = runInNewContext(section("class Animation {", "exports.Animation =") + "Animation");
  const Animator = runInNewContext(section("class Animator {", "exports.Animator =") + "Animator");
  const ctx = { exports: {}, animation_1: { Animation } };
  const Level = runInNewContext(section("var TowerAction;", "class AutoPlayer") +
    "(class {" + section("    performTowerAction(tower, action)", "    handleKeyUp(ev)") + "})", ctx);
  const { UPGRADE_INC_RATE: rate, UPGRADE_INC_RANGE: range } = ctx.exports.TowerAction;
  const Tower = runInNewContext("(class {" + section("    completeRangeUpgrade() {", "    get isdead()") + "})",
    { log_1: { Log: { info() {} } } });
  const spec = runInNewContext(section("exports.spec = {", "/***/ }),") + "exports.spec", { exports: {} });
  for (const type of ["gun", "canon", "laser", "block"]) {
    const tower = Object.assign(new Tower(), {
      type, spec: spec.towers[type], rateMultiplier: 1, rangeMultiplier: 1,
      sprRangeBadge: {}, sprRateBadge: {}, updateUpgradeClock() {}, setRangeGraphics() {}, setFireTimer() {},
    });
    let now = 0, balance = 100, purchases = 0;
    const level = Object.assign(new Level(), {
      towers: [tower], animator: new Animator(), getGameTime: () => now,
      score: { installedUpgrades: 0, countTowerRateUpgrade() { purchases++; }, countTowerRangeUpgrade() { purchases++; } },
      economy: { canAfford: cost => balance >= cost, consume(cost) { balance -= cost; } },
      collsys: { rebuild() {} },
    });
    level.performTowerAction(tower, rate);
    assert.equal(purchases, 0);
    level.towerUpgradeSupport = true;
    balance = 0;
    level.performTowerAction(tower, rate);
    assert.equal(purchases, 0);
    balance = 100;
    level.performTowerAction(tower, rate);
    level.performTowerAction(tower, rate);
    now = 1000;
    level.performTowerAction(tower, range);
    if (type === "block") {
      assert.equal(purchases, 0);
      continue;
    }
    assert.equal(balance, type === "gun" ? 70 : 40);
    level.animator.tick(2999);
    assert.equal(tower.rateMultiplier, 1);
    level.animator.tick(3000);
    assert.equal(tower.rateMultiplier, 2);
    assert.equal(tower.rangeMultiplier, 1);
    level.animator.tick(4000);
    assert.equal(tower.rangeMultiplier, 2);
    level.performTowerAction(tower, rate);
    assert.equal(purchases, 2);
    assert.equal(level.score.installedUpgrades, 2);
  }
});

test("old progress preserves campaign access and only proven Zero Hour wins", () => {
  const restore = runInNewContext(`(function(value,mask,records) {
    const paths=Array(24), view='', won=i=>!!(wins & (1<<i));
    let wins=0, cleared=0, selected=0;
    ${section("function syncProgress(value, mask)", "function save() {")}
    syncProgress(value,mask);
    return [wins,selected];
  })`);
  assert.deepEqual([...restore(4, 0, {})], [15, 4]);
  assert.deepEqual([...restore(24, 1 << 17, { "14:easy": { bestGold: 1 }, "13:hard": { bestGold: 0 } })],
    [4095 | 1 << 23 | 1 << 17 | 1 << 14, 12]);
});

const Levels = runInNewContext(section("var ShipApproach;", "/***/ }),") + "Levels",
  { exports: {}, helper_1: { deepcopy: structuredClone } });

test("all maps expose Kills and zero overrides wave income", () => {
  const maps = Levels.getRosterFlatPaths().map(path => Levels.getLevelDef(path));
  assert.equal(maps.length, 24);
  assert.ok(maps.every(m => m.killsWidgetPos || m.killsTotalPos));
  const Level = runInNewContext("(class {" + section("    announceWave(wave) {", "    finish() {") + "})");
  const level = new Level();
  let production = 2;
  level.economy = { setProductionRate(rate) { production = rate; } };
  level.announceWave({});
  assert.equal(production, 2);
  level.announceWave({ res: 0 });
  assert.equal(production, 0);
});

test("every tower, enemy and new rule has one introduction at its campaign debut", () => {
  const { briefings, lessons } = runInNewContext(
    section("function planBriefings()", "const portraitLayers =") + "({briefings,lessons})",
    { Levels, paths: Levels.getRosterFlatPaths() });
  const spec = runInNewContext(section("exports.spec = {", "/***/ }),") + "exports.spec", { exports: {} });
  const expected = [...Object.keys(spec.towers), ...Object.keys(spec.ghosts), "upgrade", "recap"];
  assert.deepEqual(Array.from(briefings.flat(), card => card.id).sort(), expected.sort());
  // Paired cards teach the threat first. The ship's wave number starts at one.
  assert.deepEqual(Array.from(briefings, cards => Array.from(cards, c => c.wave ? c.id + "@" + c.wave : c.id)), [
    ["walker@1", "gun"], ["bouncer@1", "canon"], ["sprinter@1", "laser"], ["block"],
    ["upgrade"], ["flyer@1"], [], ["recap@5"], ["virus@2"], ["aegis@2"], ["hitman@3"], ["wagon@2"],
    ...Array.from({ length: 12 }, () => []),
  ]);
  briefings.forEach((cards, i) => {
    for (const { id, level } of cards) {
      assert.equal(level, i);
      assert.ok(lessons[id].description && lessons[id].tip, id);
      if (spec.towers[id] || spec.ghosts[id]) assert.ok(lessons[id].summary, id);
    }
  });
});

test("a new level opens its briefing, while replays and maps without new units go to setup", () => {
  const menu = runInNewContext(`
    let selected=0, briefed=0, briefing=null, view='';
    const setup=()=>view='setup', showBriefing=()=>view='briefing', help=tab=>view=tab;
    const screenPane={querySelector:()=>({focus(){}})}, embedded=false;
    ${section("function planBriefings()", "const lessons =")}
    ${section("function restoreBriefings(mask)", "function adoptProgress()")}
    ${section("function enterLevel(index)", "function showBriefing(")}
    ${section("function endBriefing()", "function setup(){")}
    ({
      enter(i){ enterLevel(i); return view; },
      close(fromGuide){ briefing={fromGuide}; endBriefing(); return view; },
      state(){ return { selected, briefed }; }
    })`, { Levels, paths: Levels.getRosterFlatPaths() });
  assert.equal(menu.enter(0), "briefing");
  assert.equal(menu.close(), "setup");
  assert.equal(menu.enter(0), "setup");
  assert.equal(menu.close({id:"bouncer",level:1}), "field");
  assert.deepEqual(structuredClone(menu.state()), { selected: 0, briefed: 1 });
  assert.equal(menu.enter(1), "briefing");
  assert.equal(menu.close(), "setup");
  assert.equal(menu.enter(6), "setup");
  assert.equal(menu.enter(12), "setup");
});

test("the planner includes Wagon passengers and deduplicates repeated waves and unlocks", () => {
  const wave = { typ: "wagon", pass: ["walker", "virus", "virus"] };
  const maps = [
    { ships: [{ waves: [wave, wave] }] },
    { towerTypes: ["gun", "canon"], ships: [{ waves: [wave] }, { waves: [{ typ: "virus" }] }] },
  ];
  const plan = runInNewContext(section("function planBriefings()", "const briefings =") + "planBriefings()",
    { Levels: { getLevelDef: path => path }, paths: maps });
  assert.deepEqual(Array.from(plan, cards => Array.from(cards, card => card.id)),
    [["wagon", "walker", "virus", "gun"], ["canon"]]);
});

test("briefing history is independent of wins, merges on restore and works without storage", () => {
  const history = runInNewContext(`(function(embedded,localStorage,parent) {
    let briefed=0, selected=0;
    const paths=Array(24), briefingsKey='briefings';
    ${section("function restoreBriefings(mask)", "function adoptProgress()")}
    return { restoreBriefings, see(i) { selected=i; rememberBriefing(); }, mask:()=>briefed };
  })`);
  const messages = [];
  const frame = history(true, undefined, { postMessage: msg => messages.push(msg) });
  for (const invalid of ["12", -1, 1.5, 2 ** 24]) frame.restoreBriefings(invalid);
  assert.equal(frame.mask(), 0);
  frame.restoreBriefings(1);
  frame.see(2);
  frame.restoreBriefings(2);
  frame.see(2);
  assert.equal(frame.mask(), 7);
  assert.deepEqual(structuredClone(messages), [{ type: "fold-wars:briefed", briefed: 5 }]);
  const standalone = history(false, { getItem() { throw new Error("storage blocked"); } });
  standalone.see(1);
  assert.equal(standalone.mask(), 2);
});

test("Replace checks the live refund, keeps the cell blocked and records one reclaim and build", () => {
  const spec = runInNewContext(section("exports.spec = {", "/***/ }),") + "exports.spec", { exports: {} });
  const context = {
    exports: {}, model_1: { spec },
    helper_1: { arrayRemoveStrict(list, tower) { assert.ok(list.includes(tower)); list.splice(list.indexOf(tower), 1); } },
  };
  const Economy = runInNewContext(section("class Economy {", "exports.Economy =") + "Economy", context);
  const Level = runInNewContext(section("var TowerAction;", "class AutoPlayer") +
    "(class {" + section("    getUnderConstructionTowerAt(cell)", "    isTowerAt(cell)") +
    section("    removeUnderConstructionTower(tower,", "    startUpgrade(tower, key)") +
    section("    buildTower(name, gridcell)", "    startTowerConstruction(tower)") + "})", context);
  const gun = { uid: 0, type: "gun", cell: [2, 3], health: 5, spec: spec.towers.gun };
  const events = [], handlers = {};
  const level = Object.assign(new Level(), {
    app: { stage: { on(key, handler) { handlers[key] = handler; } }, view: { addEventListener() {} }, ticker: { started: true } },
    terra: { resolveCell: p => p, isValidCell: () => true, removeWallAt: () => assert.fail("opened route") },
    cursor: { adjustCoord: p => p }, viewportToDocument: p => p,
    economy: new Economy(), towerTypes: ["gun", "canon", "block"], towerMenu: { getCurrentTower: () => "canon" },
    towers: [gun], underConstructionTowers: [], towerMap: { 0: gun }, towerImpairmentService: { expiries: new Map() },
    layers: { towers: { addChild() {}, removeChild() {} } }, collsys: { rebuild() {} },
    createTower: (type, cell) => ({ type, cell, uid: 1, health: spec.towers[type].maxhealth, spec: spec.towers[type] }),
    startTowerConstruction(tower) { this.underConstructionTowers.push(tower); },
    reconstructWalls() {}, recycleTowerId() {}, updateBlineWidget() {}, showReplacement() {},
    getGameTime: () => 100, getEBL: () => 30, trigger(name) { events.push(name); },
    score: { active: true, countTowerReclaim(t) { events.push("-"+t.type); }, countTowerBuild(t) { events.push("+"+t.type); } },
    outOfResources() { events.push("short"); },
  });
  level.registerMouseInteraction();
  const click = () => handlers.mouseup({ data: { originalEvent: { offsetX: 2, offsetY: 3 } } });
  level.economy.produce(24);
  click();
  assert.deepEqual(events.splice(0), ["tower-upgrade"]);
  level.replaceMode = true;
  level.replaceTower(gun, "laser"); // locked
  level.replaceTower(gun, "gun");
  gun.health = 2;
  click();
  assert.deepEqual(events.splice(0), ["short"]);
  assert.equal(level.towers[0], gun);
  assert.equal(level.economy.resources, 24);
  assert.equal(level.economy.reclaimed, 0);
  gun.health = 5;
  click();
  click(); // same type under construction
  level.replaceTower(gun, "block"); // stale reference
  assert.deepEqual(events.splice(0), ["-gun", "+canon"]);
  assert.equal(level.economy.resources, 0);
  assert.equal(level.economy.reclaimed, 16);
  assert.equal(level.towers.length, 0);
  const cannon = level.underConstructionTowers[0];
  assert.deepEqual(cannon.cell, gun.cell);
  level.replaceTower(cannon, "block");
  assert.equal(level.economy.resources, 22);
  assert.deepEqual(events, ["-canon", "+block"]);
  assert.equal(level.underConstructionTowers.length, 1);
});

test("each map's maximum can be reached using the shipped round-trip pathfinder", async () => {
  const { boards } = await import("../scripts/tower-defense/boards.mjs");
  const routes = JSON.parse(readFileSync(new URL("../scripts/tower-defense/routes.json", import.meta.url)));
  const ctx = { exports: {}, log_1: { Log: { assert } } };
  ctx.grid_1 = runInNewContext(section("class GridBit {", "exports.Grid = Grid;") + "({Grid,GridBit})", ctx);
  const Terra = runInNewContext(section("const INVALID_CELLIDX_UINT16 =", "exports.RectTerra =") + "RectTerra", ctx);
  const Scheduler = runInNewContext("(class {" + section("    getEBL() {", "    adjustBeatVolume()", "class ShipScheduler {") + "})");
  for (const { id, grid } of boards) {
    const def = Levels.getLevelDefById(id);
    const terra = new Terra({ nrows: grid.length, ncols: grid[0].length, cellsize: def.cellsize });
    const [vr, vc] = def.pavilionEntryCell;
    let r = vr, c = vc;
    const path = new Set([r+","+c]);
    for (const step of routes[id]) {
      const [dr, dc] = { L:[0,-1], R:[0,1], U:[-1,0], D:[1,0] }[step];
      r += dr; c += dc;
      assert.ok(grid[r]?.[c] && grid[r][c] !== "#", id);
      path.add(r+","+c);
    }
    assert.equal(grid[r][c], "S", id);
    grid.forEach((row, y) => [...row].forEach((_, x) => {
      if (!path.has(y+","+x)) terra.setWallAt([y,x]);
    }));
    const scheduler = new Scheduler();
    scheduler.level = { pavilion: { entryCell: [vr,vc] } };
    scheduler.deployedShips = [{ spawnCell: [r,c], route: terra.createRoute([r,c],[vr,vc]), isDeparted: () => false }];
    assert.equal(scheduler.getEBL(), def.maxEbl, id);
    assert.equal(routes[id].length * 2, def.maxEbl, id);
  }
});

test("the results show path progress and distinguish a perfect route", () => {
  const report = runInNewContext(section("function routeResult(", "function openCharts(") + "routeResult");
  assert.match(report(126, 172), /126 \/ 172 cells · 73.3%.*46 short/);
  assert.match(report(840, 840), /100%.*Map maximum!/);
  assert.match(report(0, 150), /0%.*150 short/);
});
