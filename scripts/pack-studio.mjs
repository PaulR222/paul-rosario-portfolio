// Run "node scripts/pack-studio.mjs" after replacing the Blender studio export.
// Leave the source and all inspection models intact. Verify the entire round trip.
import assert from "node:assert/strict";
import { readdirSync, readFileSync, writeFileSync } from "node:fs";
import { gzipSync, gunzipSync } from "node:zlib";
import { predictZ, readMeshes } from "../public/studio/mesh.mjs";

const base = new URL("../public/studio/", import.meta.url);
const zig = x => x < 0 ? -2 * x - 1 : 2 * x;

function packVectors(values, count, position) {
  const recent = new Map();
  const reuse = Buffer.alloc(count);
  const planes = Array.from({length: position ? 6 : 3}, () => []);
  const previous = [0, 0, 0];
  for (let i = 0; i < count; i++) {
    const [x, y, z] = values.subarray(3 * i, 3 * i + 3);
    const id = x + 65536 * y + 4294967296 * z;
    const distance = i - (recent.get(id) ?? -Infinity);
    recent.set(id, i);
    if (distance <= 255) {
      reuse[i] = distance;
    } else if (position) {
      for (let k = 0; k < 3; k++) {
        const value = values[3*i+k];
        const delta = zig(((value - previous[k]) << 16) >> 16);
        previous[k] = value;
        planes[k].push(delta & 255);
        planes[k+3].push(delta >>> 8);
      }
    } else {
      planes[0].push(x);
      planes[1].push(y);
      planes[2].push((zig(z) - 2 * predictZ(x, y)) & 255);
    }
  }
  return [reuse, ...planes.map(plane => Buffer.from(plane))];
}

function packTriangles(index, count) {
  const edges = Buffer.alloc(index.length / 3), codes = [];
  const recent = new Map();
  let next = 0;
  for (let i = 0; i < index.length; i += 3) {
    const a = j => index[i + j % 3];
    // One byte has 85 backward edges × three possible triangle slots, plus zero.
    let distance = 86, slot = -1;
    for (let j = 0; j < 3; j++) {
      const back = i - (recent.get(a(j+1) * count + a(j)) ?? -Infinity);
      if (back < distance) {
        distance = back;
        slot = j;
      }
    }
    if (slot >= 0) edges[i/3] = 1 + (distance - 1) * 3 + slot;
    for (let j = 0; j < 3; j++) {
      recent.set(a(j) * count + a(j+1), i + j);
      if (slot >= 0 && j !== (slot + 2) % 3) continue;
      let delta = next - a(j);
      assert.ok(delta >= 0, "Vertices must be ordered by first use");
      if (delta === 0) next++;
      while (delta >= 128) {
        codes.push((delta & 127) | 128);
        delta >>>= 7;
      }
      codes.push(delta);
    }
  }
  return [edges, Buffer.from(codes)];
}

function pack(file) {
  const source = readFileSync(new URL(file + ".bin", base));
  const { materials, models } = readMeshes(gunzipSync(source));
  // Store like attributes together across all models to improve compression.
  const blocks = [];
  const meshes = models.map(({info, xyz, normals, finish, index}) => {
    const positions = packVectors(xyz, info.count, true);
    const vectors = packVectors(normals, info.count, false);
    const [edges, codes] = packTriangles(index, info.count);
    blocks.push([...positions, ...vectors, finish, edges, codes]);
    return { ...info, points: positions[1].length, directions: vectors[1].length, codes: codes.length };
  });
  const chunks = blocks[0].flatMap((_, i) => blocks.map(block => block[i]));
  const json = Buffer.from(JSON.stringify({packed: 1, materials, meshes}));
  const length = Buffer.alloc(4);
  length.writeUInt32LE(json.length);
  const packed = gzipSync(Buffer.concat([length, json, ...chunks]), {level: 9});
  const restored = readMeshes(gunzipSync(packed));
  assert.deepEqual(restored.materials, materials);
  for (const [i, model] of models.entries()) {
    for (const field of ["xyz", "normals", "finish", "index"]) {
      assert.deepEqual(restored.models[i][field], model[field]);
    }
  }
  assert.ok(packed.length < source.length);
  writeFileSync(new URL(file + ".pack", base), packed);
  console.log(`${file}: verified ${models.length} meshes. ${source.length} → ${packed.length} bytes.`);
}

pack("studio");
pack("objects");
for (const file of readdirSync(new URL("details/", base))) {
  if (file.endsWith(".bin")) pack("details/" + file.slice(0, -4));
}
