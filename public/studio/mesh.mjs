// The Blender export and the smaller download share the same material table
// and quantization. Both paths return the original integer attributes in order.
export function readMeshes(bytes) {
  const header = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength)
  let offset = 4 + header.getUint32(0, true)
  const { materials, meshes, packed } = JSON.parse(new TextDecoder().decode(bytes.subarray(4, offset)))
  const take = size => {
    const chunk = bytes.subarray(offset, offset + size)
    offset += size
    return chunk
  }
  // Each plane spans the entire room. Slice it into views without copying.
  const spans = size => meshes.map(info => take(size(info)))
  const planes = packed === 1 && {
    reuse: spans(m => m.count),
    delta: Array.from({length: 6}, () => spans(m => m.points)),
    copies: spans(m => m.count),
    normal: Array.from({length: 3}, () => spans(m => m.directions)),
    finish: spans(m => m.count),
    edges: spans(m => m.indices / 3),
    codes: spans(m => m.codes),
  }
  const models = meshes.map((info, i) => {
    const { count, indices } = info
    const xyz = new Uint16Array(count * 3)
    const normals = new Int8Array(count * 3)
    const index = count > 65535 ? new Uint32Array(indices) : new Uint16Array(indices)
    let finish
    if (planes) {
      readPoints(planes, i, xyz, normals)
      finish = planes.finish[i]
      readTriangles(planes.edges[i], planes.codes[i], index)
    } else {
      for (let axis = 0; axis < 3; axis++) {
        const low = take(count), high = take(count)
        let value = 0
        for (let i = 0; i < count; i++) {
          value = (value + low[i] + 256 * high[i]) & 65535
          xyz[3 * i + axis] = value
        }
      }
      for (let axis = 0; axis < 3; axis++) {
        const values = take(count)
        for (let i = 0; i < count; i++) normals[3 * i + axis] = values[i]
      }
      finish = take(count)
      const deltas = take(indices * index.BYTES_PER_ELEMENT)
      let value = 0
      for (let i = 0; i < indices; i++) {
        for (let j = 0; j < index.BYTES_PER_ELEMENT; j++) value += deltas[j * indices + i] << (8 * j)
        index[i] = value
        value = index[i]
      }
    }
    return { info, xyz, normals, finish, index }
  })
  if (offset !== bytes.byteLength) throw new Error('Invalid studio geometry')
  return { materials, models }
}

function unzig(value) {
  return (value >>> 1) ^ -(value & 1)
}

function readPoints(planes, model, xyz, normals) {
  const reuse = planes.reuse[model], copies = planes.copies[model]
  const delta = planes.delta.map(axis => axis[model])
  const [nx, ny, nz] = planes.normal.map(axis => axis[model])
  const last = [0, 0, 0]
  let p = 0, d = 0
  for (let i = 0; i < reuse.length; i++) {
    const j = 3 * i
    if (reuse[i]) {
      const source = j - 3 * reuse[i]
      for (let k = 0; k < 3; k++) xyz[j+k] = xyz[source+k]
    } else {
      for (let k = 0; k < 3; k++) {
        last[k] = (last[k] + unzig(delta[k][p] + 256 * delta[k + 3][p])) & 65535
        xyz[j+k] = last[k]
      }
      p++
    }
    if (copies[i]) {
      const source = j - 3 * copies[i]
      for (let k = 0; k < 3; k++) normals[j+k] = normals[source+k]
    } else {
      normals[j] = nx[d]
      normals[j+1] = ny[d]
      // The stored residual restores even non-unit normals exactly.
      const z = predictZ(normals[j], normals[j+1])
      normals[j+2] = unzig((nz[d] + 2 * z) & 255)
      d++
    }
  }
}

export function predictZ(x, y) {
  return Math.round(Math.sqrt(Math.max(0, 127 * 127 - x * x - y * y)))
}

function readTriangles(edges, values, index) {
  let cursor = 0, next = 0
  for (let i = 0; i < index.length; i += 3) {
    const tag = edges[i / 3] - 1
    let slot = 0
    if (tag >= 0) {
      // Reuse a reversed edge without rotating the original triangle.
      const edge = i - 1 - Math.floor(tag / 3)
      slot = tag % 3
      index[i + slot] = index[edge % 3 === 2 ? edge - 2 : edge + 1]
      index[i + (slot + 1) % 3] = index[edge]
      slot = (slot + 2) % 3
    }
    for (let n = tag >= 0 ? 1 : 3; n > 0; n--, slot++) {
      let value = 0, shift = 0, byte
      do {
        byte = values[cursor++]
        value |= (byte & 127) << shift
        shift += 7
      } while (byte & 128)
      index[i + slot] = next - value
      if (!value) next++
    }
  }
}

// Expand the integer planes off the UI thread, including bounds for picking
// and inspection. Float32 rounding here matches BufferAttribute positions.
export function decode(bytes) {
  const { materials, models } = readMeshes(bytes)
  return models.map(({info: {id, count, min, range}, xyz, normals, finish, index}) => {
    const position = new Float32Array(3 * count)
    const albedo = new Uint8Array(3 * count)
    const surface = new Uint8Array(4 * count)
    const low = [Infinity, Infinity, Infinity], high = [-Infinity, -Infinity, -Infinity]
    for (let i = 0; i < count; i++) {
      const material = materials[finish[i]]
      for (let k = 0; k < 3; k++) {
        const j = 3*i + k
        position[j] = min[k] + range[k] * xyz[j] / 65535
        low[k] = Math.min(low[k], position[j])
        high[k] = Math.max(high[k], position[j])
        albedo[j] = material[k]
      }
      for (let k = 0; k < 4; k++) surface[4*i+k] = material[3+k]
    }
    const center = low.map((value, k) => (value + high[k]) / 2)
    let maxSq = 0
    for (let j = 0; j < position.length; j += 3) {
      const x = position[j] - center[0], y = position[j+1] - center[1], z = position[j+2] - center[2]
      maxSq = Math.max(maxSq, x*x + y*y + z*z)
    }
    return { id, position, normals, albedo, surface, index, low, high, radius: Math.sqrt(maxSq) }
  })
}

if (typeof WorkerGlobalScope !== 'undefined' && self instanceof WorkerGlobalScope) {
  self.onmessage = ({ data: { id, bytes } }) => {
    try {
      const meshes = decode(bytes)
      const buffers = meshes.flatMap(m => [m.position.buffer, m.normals.buffer, m.albedo.buffer, m.surface.buffer, m.index.buffer])
      self.postMessage({ id, meshes }, buffers)
    } catch (error) {
      self.postMessage({ id, error: error.message })
    }
  }
}
