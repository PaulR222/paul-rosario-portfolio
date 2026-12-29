import assert from "node:assert/strict";
import { readdirSync, readFileSync } from "node:fs";
import test from "node:test";
import { gunzipSync } from "node:zlib";
import { Vector3 } from "../public/golf/v1/vendor/three.core.min.js";
import { ceilingY, expandRoom, floorY, limitZoom, orbit } from "../public/studio/layout.mjs";
import { decode, readMeshes } from "../public/studio/mesh.mjs";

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

test("the additional collections and all inspection meshes are lossless", () => {
  compareMeshes("objects");
  for (const file of readdirSync(new URL("../public/studio/details/", import.meta.url))) {
    if (file.endsWith(".bin")) compareMeshes("details/" + file.slice(0, -4));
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
