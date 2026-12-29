// Prepare the room's maps alongside the 3D engine, without importing Three.
function imageElement(url) {
  const image = new Image()
  image.src = url
  return image.decode().then(() => image)
}

async function loadImage(name) {
  const url = new URL(name + '.webp', import.meta.url).href
  if (typeof createImageBitmap !== 'function') return imageElement(url)
  const response = await fetch(url)
  if (!response.ok) throw new Error('Studio texture unavailable')
  const file = await response.blob()
  try {
    // WebGL ignores unpack flags for ImageBitmap sources. Flip during decoding.
    return await createImageBitmap(file,{
      imageOrientation:'flipY', premultiplyAlpha:'none', colorSpaceConversion:'none',
    })
  } catch {
    const local = URL.createObjectURL(file)
    try { return await imageElement(local) }
    finally { URL.revokeObjectURL(local) }
  }
}

const images = new Map()
export function imageFor(name) {
  if (!images.has(name)) {
    const loading = loadImage(name)
    images.set(name, loading)
    loading.catch(() => images.delete(name))
  }
  return images.get(name)
}

export function random(seed=7) {
  return ()=>((seed=Math.imul(1664525,seed)+1013904223>>>0)/4294967296)
}

// Draw the same seeded surface in a short-lived worker when supported.
const offscreen = typeof document === 'undefined'
function canvasOf(size) {
  if (offscreen) return new OffscreenCanvas(size, size)
  const canvas = document.createElement('canvas')
  canvas.width = canvas.height = size
  return canvas
}

function concrete() {
  const w = 1024, h = 1024
  const canvas = canvasOf(w)
  const c = canvas.getContext('2d')
  const rnd = random(919)
  c.fillStyle='#a6a6a3'
  c.fillRect(0,0,w,h)
  for (const size of [6,14,29,87,237,512,1024]) {
    const sheet = canvasOf(size)
    const ctx = sheet.getContext('2d')
    const image = ctx.createImageData(size,size)
    for (let k=0;k<image.data.length;k+=4) {
      image.data[k]=image.data[k+1]=image.data[k+2]=rnd()*255
      image.data[k+3]=255
    }
    ctx.putImageData(image,0,0)
    c.globalAlpha=size===1024?.18:.08
    c.drawImage(sheet,0,0,w,h)
  }
  c.globalAlpha=1
  for (let i=0;i<110;i++) {
    const x=rnd()*w,y=rnd()*h
    c.fillStyle='rgba(33,34,33,.042)'
    c.fillRect(x,y,rnd()*5,150+rnd()*530)
  }
  for (let i=0;i<3200;i++) {
    const x=rnd()*w,y=rnd()*h,r=.4+2.6*rnd()**7
    for (const [off,color] of [[.85,'#ffffff47'],[0,'#28242760']]) {
      c.fillStyle=color
      c.beginPath()
      c.arc(x,y+off,r,0,7)
      c.fill()
    }
  }
  return canvas
}

if (offscreen) {
  const bitmap = concrete().transferToImageBitmap()
  self.postMessage(bitmap, [bitmap])
}

async function floorMap() {
  if (typeof OffscreenCanvas !== 'function') return concrete()
  let worker
  try {
    worker = new Worker(import.meta.url, {type:'module'})
    const bitmap = await new Promise((resolve,reject) => {
      worker.onmessage = event => resolve(event.data)
      worker.onerror = event => { event.preventDefault(); reject(event.error) }
    })
    const canvas = canvasOf(bitmap.width)
    canvas.getContext('2d').drawImage(bitmap,0,0)
    bitmap.close()
    return canvas
  } catch {
    return concrete()
  } finally {
    worker?.terminate()
  }
}

const interactive = !offscreen && typeof WebGL2RenderingContext !== 'undefined' && typeof DecompressionStream === 'function'
export const stone = interactive ? floorMap() : null
if (interactive) {
  // Prioritize getting the original opening render on screen on a cold visit.
  const poster = document.querySelector('picture img')
  const prepare = () => {
    imageFor('wood')
    imageFor('home')
    imageFor(innerWidth < 800 ? 'minato-sm' : 'minato')
  }
  if (poster?.complete) prepare()
  else poster?.addEventListener('load',prepare,{once:true})
}
