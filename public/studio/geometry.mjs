import * as T from '/golf/v1/vendor/three.module.min.js'

// Each file is a gzip-compressed set of indexed meshes exported from Blender.
// A little-endian uint32 gives the byte length of the JSON material and mesh
// table. The remaining bytes are planes of delta XYZ, normal, finish and index.
export async function loadGeometry(file) {
  const response = await fetch(new URL(file + '.bin', import.meta.url))
  if (!response.ok) throw new Error('Studio geometry unavailable')
  const stream = response.body.pipeThrough(new DecompressionStream('gzip'))
  const bytes = new Uint8Array(await new Response(stream).arrayBuffer())
  const end = 4 + new DataView(bytes.buffer).getUint32(0, true)
  const { materials, meshes } = JSON.parse(new TextDecoder().decode(bytes.subarray(4, end)))
  let offset = end
  const result = {}
  for (const { id, count, indices, min, range } of meshes) {
    const positions = new Float32Array(count * 3)
    const normals = new Int8Array(count * 3)
    const colors = new Uint8Array(count * 3)
    const finish = new Uint8Array(count * 4)
    for (let axis = 0; axis < 3; axis++) {
      let value = 0
      for (let i = 0; i < count; i++) {
        value = (value + bytes[offset + i] + bytes[offset + count + i] * 256) & 65535
        positions[i * 3 + axis] = min[axis] + range[axis] * value / 65535
      }
      offset += 2 * count
    }
    for (let i = 0; i < count; i++) {
      const m = materials[bytes[offset + 3 * count + i]]
      // RGB albedo, roughness, metalness, emissive strength, texture selector.
      for (let j = 0; j < 3; j++) {
        normals[3 * i + j] = bytes[offset + j * count + i]
        colors[3 * i + j] = m[j]
      }
      for (let j = 0; j < 4; j++) finish[4 * i + j] = m[j + 3]
    }
    offset += count * 4
    const index = count > 65535 ? new Uint32Array(indices) : new Uint16Array(indices)
    let value = 0
    for (let i = 0; i < indices; i++) {
      for (let j = 0; j < index.BYTES_PER_ELEMENT; j++) {
        value += bytes[offset + j * indices + i] << (8 * j)
      }
      index[i] = value
      value = index[i]
    }
    offset += index.byteLength
    const geometry = new T.BufferGeometry()
    geometry.setAttribute('position', new T.BufferAttribute(positions, 3))
    geometry.setAttribute('normal', new T.BufferAttribute(normals, 3, true))
    geometry.setAttribute('albedo', new T.BufferAttribute(colors, 3, true))
    geometry.setAttribute('finish', new T.BufferAttribute(finish, 4))
    geometry.setIndex(new T.BufferAttribute(index, 1))
    geometry.computeBoundingBox()
    geometry.computeBoundingSphere()
    result[id] = geometry
  }
  return result
}
