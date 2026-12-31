// Read the embedded maps using the game's SVG parser and PIXI point-in-polygon test.
import { readFileSync } from "node:fs";
import { runInNewContext } from "node:vm";
import { fileURLToPath } from "node:url";
import assert from "node:assert/strict";

const game = readFileSync(new URL("../../private/tower-defense/game.html", import.meta.url), "utf8");
function section(start, end) {
  const from = game.indexOf(start), to = game.indexOf(end, from);
  assert.ok(from >= 0 && to > from);
  return game.slice(from, to);
}
const Levels = runInNewContext(section("var ShipApproach;", "/***/ }),") + "Levels",
  { exports: {}, helper_1: { deepcopy: structuredClone } });
const Graphics = runInNewContext(section("class VectorGraphics extends", "exports.VectorGraphics =") + "VectorGraphics", {
  pixi: { Graphics: class {} }, log_1: { Log: { assert } },
  helper_1: { vec2: { add: (a,b) => [a[0]+b[0],a[1]+b[1]] } },
});
const contains = runInNewContext("(" + section("function contains(x, y) {\n        var inside = false;", "};\n\n    return Polygon;") + "})");

export const boards = Levels.getRosterFlatPaths().map(path => {
  const id = Levels.getLevelId(path);
  const { floorplan, cellsize, pavilionEntryCell: [vr, vc], ships } = Levels.getLevelDef(path);
  const polygons = Graphics.parsePathData(floorplan).map(p => ({ points: p.flat(), contains }));
  const floor = (x,y) => polygons.every((p,i) => p.contains(x*cellsize,y*cellsize) === (i===0));
  const grid = Array.from({ length: 1100/cellsize }, (_,r) =>
    Array.from({ length: 1900/cellsize }, (_,c) => {
      if (r===vr && c===vc) return "V";
      if (r>=vr && r<vr+3 && c>=vc && c<vc+3) return "#";
      return [.25,.75].every(x => [.25,.75].every(y => floor(c+x,r+y))) ? "." : "#";
    }));
  for (const { spawnCell: [r,c] } of ships) {
    assert.equal(grid[r][c], ".", id);
    grid[r][c] = "S";
  }
  return { id, grid: grid.map(row => row.join("")) };
});

// Only used offline. The order changes memory use, never which paths are considered.
if (fileURLToPath(import.meta.url) === process.argv[1]) {
  const orders = JSON.parse(readFileSync(new URL("orders.json", import.meta.url)));
  const routes = JSON.parse(readFileSync(new URL("routes.json", import.meta.url)));
  for (const { id, grid } of boards) {
    if (process.argv[2] && process.argv[2] !== id) continue;
    const width = grid[0].length;
    const cells = [...grid.join("")].flatMap((cell, i) => cell === "#" ? [] : [i]);
    const order = orders[id] ?? cells.toSorted((a,b) => a % width - b % width);
    assert.deepEqual(new Set(order), new Set(cells), id);
    assert.equal(order.length, cells.length);
    // Each route starts at the vault. Its length supplies a feasible lower bound.
    const target = (routes[id]?.length ?? 0) + 1;
    const split = { blueport: 11, aldmoor: 13, corinth: 11, olivalley: 11 }[id] ?? 0;
    console.log(id, grid.length, width, cells.length, target, split);
    console.log(grid.join("\n"));
    console.log(order.join(" "));
  }
}
