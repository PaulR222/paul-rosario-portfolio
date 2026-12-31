import assert from "node:assert/strict";
import { readdirSync, readFileSync } from "node:fs";
import test from "node:test";
import { gunzipSync } from "node:zlib";
import { Vector3 } from "../public/golf/v1/vendor/three.core.min.js";
import { accessories, coffeeCoaster } from "../public/studio/accessories.mjs";
import { roadSurvey } from "../public/studio/expressway.mjs";
import { flightSchedule } from "../public/studio/flights.mjs";
import { bindPowerLead, ceilingY, deskOffsets, expandRoom, floorY, limitZoom, orbit, seatedDrop } from "../public/studio/layout.mjs";
import { decode, readMeshes } from "../public/studio/mesh.mjs";
import { circuit, traffic } from "../public/studio/traffic.mjs";

function compareMeshes(name) {
  const file = name => readFileSync(new URL(`../public/studio/${name}`, import.meta.url));
  const original = file(name + ".bin"), packed = file(name + ".pack");
  assert.ok(packed.length < original.length * (name === "studio" ? .8 : 1), name);
  const source = gunzipSync(original), restored = gunzipSync(packed);
  const before = readMeshes(source), after = readMeshes(restored);
  assert.deepEqual(after.materials, before.materials);
  assert.equal(after.models.length, before.models.length);
  for (const [i, model] of after.models.entries()) {
    const expected = before.models[i];
    for (const key of ["xyz", "normals", "finish", "index"]) {
      assert.deepEqual(model[key], expected[key], `${expected.info.id} ${key}`);
    }
  }
  assert.deepEqual(decode(restored), decode(source), name);
}

test("the smaller room preserves every Blender vertex, material and triangle in order", () => {
  compareMeshes("studio");
});

test("flights cross in either direction, wait between passes and reset at night", () => {
  for (const value of [.2, .8]) {
    const advance = flightSchedule(() => value);
    assert.equal(advance(120, false), null);
    assert.equal(advance(13, true), null);
    const first = advance(18, true);
    const direction = value < .5 ? -1 : 1;
    assert.equal(first.direction, direction);
    const start = first.bearing;
    assert.ok(direction * (advance(1, true).bearing - start) > 0);
    assert.equal(advance(0, false), null);
    assert.equal(advance(13, true), null);
    assert.ok(advance(18, true));
    assert.equal(advance(24, true), null);
    assert.equal(advance(69, true), null);
    assert.ok(advance(1 + 70 * value, true));
  }
});

test("both Tacoma meshes sit on the left behind the notebook", () => {
  const meshes = file => decode(gunzipSync(readFileSync(new URL(`../public/studio/${file}.pack`, import.meta.url))));
  const studio = meshes("studio");
  const notebook = studio.find(mesh => mesh.id === "notebook");
  const room = studio.find(mesh => mesh.id === "tacoma");
  const [detail] = meshes("details/tacoma");
  assert.ok(detail.index.length > room.index.length);
  for (const truck of [room, detail]) {
    assert.equal(truck.id, "tacoma");
    assert.ok(truck.low[0] > -8.35 && truck.high[0] < -5);
    assert.ok(Math.abs(truck.low[1]) < .001);
    assert.ok(truck.low[2] > -3.95 && truck.high[2] < notebook.low[2] + deskOffsets.notebook[2]);
  }
});

test("the spare assets and all inspection meshes are lossless", () => {
  compareMeshes("objects");
  for (const file of readdirSync(new URL("../public/studio/details/", import.meta.url))) {
    if (file.endsWith(".bin")) compareMeshes("details/" + file.slice(0, -4));
  }
});

test("the salt lamp and ultrawide monitor have finite geometry and fit the desk", () => {
  const { lamp, display } = accessories();
  for (const model of [lamp, display]) {
    const { min, max } = model.boundingBox;
    assert.ok(min.x > -8.35 && max.x < 8.35 && max.z < 3.95);
    const { position, normal, albedo, finish, uv } = model.attributes;
    for (const attribute of [position, normal, albedo, finish, uv]) {
      assert.equal(attribute.count, position.count);
      assert.ok(attribute.array.every(Number.isFinite));
    }
    assert.ok(model.index.array.every(i => i < position.count));
  }
  assert.equal(lamp.boundingBox.min.y, 0);
  assert.ok(display.boundingBox.max.x < lamp.boundingBox.min.x);
  assert.ok(display.userData.mount.z > -3.95 && display.boundingBox.min.z < -3.95);
});

test("the homepage and Codex views meet on one curved panel", () => {
  const { position, finish, uv } = accessories().display.attributes;
  const top = kind => Array.from({ length: position.count }, (_, i) => i)
    .filter(i => finish.getW(i) === kind && uv.getY(i) === 1)
    .sort((a,b) => uv.getX(a)-uv.getX(b))
    .map(i => new Vector3().fromBufferAttribute(position,i));
  const left = top(2), right = top(3);
  assert.ok(left.length > 2 && left.length === right.length);
  const seam = left.at(-1);
  assert.ok(seam.distanceTo(right[0]) < 1e-5);
  assert.ok(left[0].x < seam.x && seam.x < right.at(-1).x);
  assert.ok(left[0].z > seam.z + 1 && right.at(-1).z > seam.z + 1);
});

test("the work area stays clear between the keyboard and the monitor", () => {
  const bytes = gunzipSync(readFileSync(new URL("../public/studio/studio.pack", import.meta.url)));
  const models = decode(bytes);
  assert.deepEqual(deskOffsets.notebook, deskOffsets.pen);
  for (const [id, [x,y,z]] of Object.entries(deskOffsets)) {
    const { low, high } = models.find(model => model.id === id);
    assert.ok(low[0]+x > -8.35 && high[0]+x < 8.35, id);
    assert.ok(low[2]+z > -3.95 && high[2]+z < 3.95, id);
    if (id !== "pen" && id !== "coffee") assert.ok(Math.abs(low[1]+y) < .005, id);
    if (id !== "keyboard" && id !== "mouse") {
      assert.ok(high[0]+x < -3.55 || low[0]+x > 3.55, id);
    }
  }
});

test("the mug rests on its coaster on the right, clear of the curved screen", () => {
  const bytes = gunzipSync(readFileSync(new URL("../public/studio/studio.pack", import.meta.url)));
  const { position, low } = decode(bytes).find(m => m.id === "coffee");
  const offset = new Vector3(...deskOffsets.coffee);
  const coaster = coffeeCoaster();
  const box = coaster.boundingBox.clone().translate(offset);
  assert.ok(box.min.x > 3.55);
  assert.ok(box.min.z > accessories().display.boundingBox.max.z);
  assert.ok(Math.abs(box.min.y) < 1e-6);
  const center = box.getCenter(new Vector3());
  const vertices = coaster.attributes.position;
  const surface = Math.max(...Array.from({ length: vertices.count }, (_, i) =>
    Math.hypot(vertices.getX(i)+offset.x-center.x,vertices.getZ(i)+offset.z-center.z) < .5
      ? vertices.getY(i) : -Infinity));
  assert.ok(Math.abs(surface - low[1]) < 1e-5);
  for (let i=0; i<position.length; i+=3) {
    if (position[i+1] > low[1]+.01) continue;
    const foot = new Vector3().fromArray(position,i).add(offset);
    assert.ok(Math.hypot(foot.x-center.x,foot.z-center.z) < .5);
  }
});

test("the power lead stays below the walnut, including when reversing the lift", () => {
  const bytes = gunzipSync(readFileSync(new URL("../public/studio/studio.pack", import.meta.url)));
  const { position } = decode(bytes).find(mesh => mesh.id === "feet");
  const { finish } = readMeshes(bytes).models.find(mesh => mesh.info.id === "feet");
  const original = position.slice();
  const lift = bindPowerLead(position);
  const lead = Array.from(finish.keys()).filter(i => finish[i] === 11);
  assert.ok(lead.length > 0);
  for (const step of [...Array.from({ length: 61 }, (_, i) => i), 41, 16, 24, 58, 0]) {
    const drop = seatedDrop * step / 60;
    lift(drop);
    for (const i of lead) {
      const y = i * 3 + 1;
      assert.ok(position[y] < -.4 - drop, "lead clears the underside");
      if (original[y] > -1.5) assert.ok(Math.abs(position[y] + drop - original[y]) < 1e-5);
    }
    for (let i = 1; i < position.length; i += 3) {
      if (original[i] < -6.85) assert.equal(position[i], original[i], "feet and plug stay fixed");
    }
  }
  assert.deepEqual(position, original);
});

test("the bridge joins across the panorama without mirroring moving traffic", () => {
  const { map, skew, rise } = roadSurvey();
  const survey = map.image.data, extent = skew.length - 1;
  // The two views of the seam should show the same car at the same height.
  assert.ok(Math.abs((survey[3460] - survey[0]) * extent - circuit) < .001);
  assert.ok(Math.abs(survey[1] - survey[3461] - 52) < .1);
  assert.ok(Math.abs(survey[2] - survey[3462]) < .001);
  for (let x = 4; x < survey.length; x += 4) {
    assert.ok(survey[x] > survey[x - 4] && survey[x] < 1);
  }
  for (let s = 1; s <= extent; s++) {
    // Neither outside lane can double back under the perspective transform.
    assert.ok(5.8 * Math.abs(skew[s] - skew[s - 1]) < .25);
    assert.ok(rise[s] > 0 && rise[s] < 2.21);
  }
});

test("both directions have moving JDM traffic and pairs that weave and trade the lead", () => {
  const frame = traffic();
  const cars = frame(0);
  for (const side of [0, 1]) {
    const lane = cars.filter(car => car.side === side);
    assert.deepEqual(new Set(lane.map(car => car.model)), new Set(["supra", "civic", "wrx"]));
    const [a, b] = lane.filter(car => car.challenger !== undefined);
    const positions = new Set(), leaders = new Set();
    let previous;
    for (let i = 0; i <= 900; i++) {
      frame(i / 15);
      positions.add(Math.round(a.lane));
      leaders.add(a.s > b.s);
      if (previous) {
        for (const [j, car] of lane.entries()) {
          const delta = (car.distance - previous[j]) * (side ? -1 : 1);
          const metres = (delta + circuit) % circuit;
          assert.ok(metres > 0 && metres < 2.5, "continuous forward travel, including at wrap");
        }
      }
      previous = lane.map(car => car.distance);
    }
    assert.ok(positions.has(2) && positions.has(6));
    assert.equal(leaders.size, 2);
  }
});

test("cars have room to pass even when steering across a lane", () => {
  const frame = traffic();
  // Project a box enclosing each car onto both cars' local axes.
  const radius = (car, x, y) =>
    2.31 * Math.abs(x * car.cos + y * car.sin) + .98 * Math.abs(y * car.cos - x * car.sin);
  for (let i = 0; i < 1500; i++) {
    const cars = frame(i / 10);
    for (const car of cars) {
      car.cos = Math.cos(car.turn) * (car.side ? -1 : 1);
      car.sin = Math.sin(car.turn);
      assert.ok(car.lane >= 2.14 && car.lane <= 5.81);
    }
    const ordered = cars.slice().sort((a, b) => a.distance - b.distance);
    for (const [j, a] of ordered.entries()) {
      for (let k = 1; k < cars.length; k++) {
        const b = ordered[(j + k) % cars.length];
        const dx = b.distance - a.distance + (j + k >= cars.length ? circuit : 0);
        if (dx > 5.2) break;
        if (a.side !== b.side) continue;
        const dy = b.lane - a.lane;
        const clear = (x, y) => Math.abs(dx * x + dy * y) > radius(a,x,y) + radius(b,x,y);
        assert.ok(clear(a.cos,a.sin) || clear(-a.sin,a.cos) || clear(b.cos,b.sin) || clear(-b.sin,b.cos));
      }
    }
  }
});

test("raising the studio ceiling leaves the floor and opening views in place", () => {
  const shell = { position: new Vector3(), scale: new Vector3(1, 1, 1) };
  expandRoom(shell);
  const height = (y) => y * shell.scale.y + shell.position.y;
  assert.ok(Math.abs(height(-10.8) - floorY) < 1e-6);
  assert.ok(Math.abs(height(17.8) - ceilingY) < 1e-6);
  assert.ok(ceilingY > 17.8);

  const eye = new Vector3(), target = new Vector3();
  orbit(eye, target, false, 1, 0, 0, 0);
  assert.ok(eye.distanceTo(new Vector3(3.2, 6.1, 19.2)) < 1e-6);
  orbit(eye, target, true, 1, 0, 0, 0);
  assert.ok(eye.distanceTo(new Vector3(19.5, 6.3, 37)) < 1e-6);
});

test("the full orbit stays inside the room at both desk heights and after rotation", () => {
  const eye = new Vector3(), target = new Vector3();
  for (const portrait of [true, false]) {
    orbit(eye, target, portrait, 1, 0, 0, 0);
    const radius = eye.distanceTo(target);
    for (const drop of [0, 1.7, 3.4]) {
      for (const zoom of [.48, .76, 1, 1.5, 2.15, 3.3]) {
        const actual = limitZoom(zoom, portrait);
        for (const yaw of [-1.25, -.49, 0, .6]) {
          for (const pitch of [-.1, 0, .4, .9]) {
            orbit(eye, target, portrait, actual, yaw, pitch, drop);
            assert.ok(eye.y <= ceilingY - 1 + 1e-6);
            assert.ok(eye.z < 56 && eye.z > -6 && Math.abs(eye.x) < 53);
            assert.ok(Math.abs(eye.distanceTo(target) - radius / actual) < 1e-6);
          }
        }
      }
    }
  }
});

test("dragging back down from the ceiling responds immediately", () => {
  const eye = new Vector3(), target = new Vector3();
  for (const portrait of [false, true]) {
    const zoom = limitZoom(0, portrait);
    const pitch = orbit(eye, target, portrait, zoom, 0, .9, 0);
    const top = eye.y;
    orbit(eye, target, portrait, zoom, 0, pitch - .01, 0);
    assert.ok(eye.y < top);
  }
});
