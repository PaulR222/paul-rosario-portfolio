// Start the worker while the scene is downloading. A blocked worker should
// still allow the exact same geometry to load on the main thread.
let worker, sequence = 0
const jobs = new Map()
const decodeHere = async bytes => (await import('./mesh.mjs')).decode(bytes)
try {
  worker = new Worker(new URL('./mesh.mjs', import.meta.url), {type:'module'})
  worker.onmessage = ({data: {id, meshes, error}}) => {
    const job = jobs.get(id)
    jobs.delete(id)
    if (error) job.reject(new Error(error))
    else job.resolve(meshes)
  }
  worker.onerror = event => {
    event.preventDefault()
    worker?.terminate()
    worker = null
    for (const job of jobs.values()) job.resolve(decodeHere(job.bytes))
    jobs.clear()
  }
} catch {
  worker = null
}

function decode(bytes) {
  if (!worker) return decodeHere(bytes)
  return new Promise((resolve, reject) => {
    const id = sequence++
    jobs.set(id, {resolve, reject, bytes})
    worker.postMessage({id, bytes})
  })
}

async function download(file, priority = 'auto') {
  const url = new URL(file, import.meta.url)
  if (file.startsWith('studio.')) url.searchParams.set('v','3')
  const response = await fetch(url, {priority})
  if (!response.ok) throw new Error('Studio geometry unavailable')
  const stream = response.body.pipeThrough(new DecompressionStream('gzip'))
  const bytes = new Uint8Array(await new Response(stream).arrayBuffer())
  return decode(bytes)
}

const packed = (name, priority) => download(name + '.pack', priority).catch(() => null)

// Start before Three and React finish loading. Sharing the module's promise
// also avoids WebKit downloading an as="fetch" preload a second time.
const studio = typeof WebGL2RenderingContext !== 'undefined' && typeof DecompressionStream === 'function'
  ? packed('studio', 'low')
  : null

export async function loadGeometry(file) {
  const T = await import('/golf/v1/vendor/three.module.min.js')
  const optimized = file === 'studio' ? await studio : await packed(file)
  const meshes = optimized ?? await download(file + '.bin')
  const result = {}
  for (const {id, position, normals, albedo, surface, index, low, high, radius} of meshes) {
    const geometry = new T.BufferGeometry()
    geometry.setAttribute('position', new T.BufferAttribute(position, 3))
    geometry.setAttribute('normal', new T.BufferAttribute(normals, 3, true))
    geometry.setAttribute('albedo', new T.BufferAttribute(albedo, 3, true))
    geometry.setAttribute('finish', new T.BufferAttribute(surface, 4))
    geometry.setIndex(new T.BufferAttribute(index, 1))
    geometry.boundingBox = new T.Box3(new T.Vector3(...low), new T.Vector3(...high))
    geometry.boundingSphere = new T.Sphere(geometry.boundingBox.getCenter(new T.Vector3()), radius)
    result[id] = geometry
  }
  return result
}
