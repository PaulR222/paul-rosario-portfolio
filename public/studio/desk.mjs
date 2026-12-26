import * as T from '/golf/v1/vendor/three.module.min.js'
import { loadGeometry } from './geometry.mjs'
import { city, contact, rainfall, readout, studioSurface } from './room.mjs'
import { fade } from './textures.mjs'

const canvas = document.getElementById('scene')
const controls = document.getElementById('objects')
const say = message => { document.getElementById('status').textContent = message }
const reduced = matchMedia('(prefers-reduced-motion: reduce)').matches
const portrait = () => matchMedia('(max-aspect-ratio: 9/10)').matches
const { clamp, lerp, smoothstep } = T.MathUtils
const loader = new T.TextureLoader()
async function texture(name) {
  const map = await loader.loadAsync(new URL(name + '.webp', import.meta.url).href)
  map.anisotropy = 4
  return map
}

// The ray-traced opening view stays visible during download and on devices
// without WebGL. The two camera positions match the desktop and phone renders.
const context = canvas.getContext('webgl2', { antialias: true, alpha: false })
if (context && typeof DecompressionStream === 'function') {
  start().catch(fallback)
} else fallback()
function fallback(error) {
  if (error) console.error(error)
  canvas.hidden = controls.hidden = true
  say('Still view of the Tokyo studio. Interactive 3D is unavailable.')
}

async function start() {
  const [geometry, wood, home, skyline] = await Promise.all([
    loadGeometry('studio'), texture('wood'), texture('home'),
    texture(innerWidth < 800 ? 'minato-sm' : 'minato'),
  ])
  const renderer = new T.WebGLRenderer({ canvas, context, antialias: true })
  const room = new T.Scene(), study = new T.Scene()
  const eye = new T.PerspectiveCamera(40,1,.45,260)
  const lens = new T.PerspectiveCamera(34,1,.12,24)
  const desktop = new T.Group(), pivot = new T.Group()
  room.add(desktop)
  study.add(pivot)
  const surface = studioSurface(wood, home)
  const outside = city(room, skyline)
  const rain = rainfall(room)
  const props = new Map(), hits = []
  const mainSet = ['bull','jarvis','crt','matcha','tee','denim','tablet','shoe','knight','boots']
  const collections = [
    ['Studio', ...mainSet],
    ['Photography','camera','print','building','golf'],
    ['Music','vinyl','golf'],
    ['Travel','camera','print','building'],
  ]
  const extras = ['camera','print','building','golf','vinyl']
  const pointer = new T.Vector2(), ray = new T.Raycaster(), project = new T.Vector3()
  let lit = true, mode = 0, localTime = false, week = 0, loading = false
  let selected = null, zoomLevel = 1, inspectZoom = 1, yaw = 0, pitch = 0
  let drop = 0, targetDrop = 0, priorDrop = 0, liftStart = 0
  let pending = false, dirty = true, lastTime = 0, slowFrames = 0
  const read = readout()
  desktop.add(read.mesh)

  function add(id, parent=desktop, material=surface) {
    const model = new T.Mesh(geometry[id], material)
    model.name = id
    parent.add(model)
    return model
  }
  add('room',room)
  const slab = add('desk')
  const middle = add('middle',room)
  const feet = add('feet',room)
  for (const x of [-6.8,6.8]) contact(room,x,-10.78,0,3.6,10)
  contact(room,-2.3,-10.78,8.3,9.8,8.7,0,.7)

  // The inspection angles are relative to the original Blender transforms.
  function place(id,label,tilt,turn,width,depth,material=surface) {
    const model = add(id,id==='chair'?room:desktop,material)
    const center = model.geometry.boundingBox.getCenter(new T.Vector3())
    const shadow = width ? contact(desktop,center.x,.009,center.z,width,depth) : null
    const btn = document.createElement('button')
    btn.type = 'button'
    btn.ariaLabel = label
    const item = {id,label,model,center,btn,shadow,tilt,turn}
    props.set(id,item)
    hits.push(model)
    btn.addEventListener('click',()=>select(item))
    btn.addEventListener('focus',()=>say(btn.ariaLabel))
    controls.append(btn)
    return item
  }
  const control = place('controller','Lower desk')
  const halo = place('lamp','Switch halo lamp',0,0,3.7,3.5)
  halo.btn.setAttribute('aria-pressed','true')
  place('display','Monitor and walnut riser',.06,0,10,3.2)
  place('keyboard','Vortex Pok3r · Black 60%',1.08,-.09,6.2,2.9)
  place('mouse','Logitech MX Master 3S',.94,.53,1.7,2.2)
  place('bonsai','Japanese black pine',.24,-.26,4.8,3)
  place('coffee','Black Hasami Porcelain mug',.48,-.25,2.3,1.9)
  place('notebook','LEUCHTTURM1917 · Black A5',1.08,-.17,4,5)
  place('pen','Pilot G-2 07',1.25,1.18)
  const chair = place('chair','Herman Miller Aeron',.17,2.88)
  place('bull','Miniature brass bull',.22,.04,3,1.7)
  place('jarvis','Jarvis with headphones',.06,-.06,1.5,.76)
  place('crt','Mini CRT with a low-poly driving game',.2,-.09,3.3,2.9)
  place('matcha','Matcha bowl and bamboo whisk',.67,-.16,3.1,2.1)
  place('tee','Titleist Pro V1 on a wooden tee',.17,.03,1.25,1.25)
  place('denim','Samurai S0510XXII selvedge jeans',.99,-.17,3.6,3.1)
  place('tablet','Analytics tablet',1.38,-.12,4.3,2.7)
  place('shoe','Cinder trail running shoe',.3,-.22,3.6,1.9)
  place('knight','Ebony chess knight',.18,-.15,1.38,1.38)
  place('boots','Woodland cowboy boots',.24,-.52,2.7,2.6)
  const glow = new T.Sprite(new T.SpriteMaterial({
    map:fade, color:0xffc478, transparent:true, opacity:.18,
    blending:T.AdditiveBlending,depthWrite:false,
  }))
  glow.scale.set(5.3,5.3,1)
  glow.position.set(6.02,2.8,-1.79)
  desktop.add(glow)

  function height() {
    priorDrop = drop
    liftStart = performance.now()
    targetDrop = targetDrop ? 0 : 3.4
    read.set(!targetDrop)
    control.btn.ariaLabel = targetDrop ? 'Raise desk' : 'Lower desk'
    say(targetDrop ? 'Seated · 74 cm' : 'Standing · 108 cm')
    invalidate()
  }
  function lift(now) {
    const t = reduced ? 1 : smoothstep(now-liftStart,0,940)
    drop = t===1 ? targetDrop : lerp(priorDrop,targetDrop,t)
    desktop.position.y = -drop
    middle.position.y = -drop*.5
    // The bottom section and power lead stay anchored to the floor.
    feet.scale.y = 1-drop*.052
    feet.position.y = -10.8*(1-feet.scale.y)
    chair.model.position.x = -drop*.28
    surface.uniforms.height.value = drop
  }
  function weather(next) {
    mode = next
    surface.uniforms.weather.value = outside.weather.value = mode
    say(localTime ? 'Lighting follows your clock' : ['Rain in Tokyo','Moonlight','Dusk'][mode])
    invalidate()
  }
  function timeMode() {
    const hour = new Date().getHours()
    return hour<6 || hour>=19 ? 1 : 2
  }
  function nextWeather() {
    if (localTime) {
      localTime = false
      weather(0)
    } else if (mode===2) {
      localTime = true
      weather(timeMode())
    } else {
      weather(mode+1)
    }
  }
  setInterval(()=>{ if (localTime && timeMode()!==mode) weather(timeMode()) },60000)

  async function nextWeek() {
    if (loading || selected) return
    if (!props.has('camera')) {
      loading = true
      try {
        const [more, first, second] = await Promise.all([
          loadGeometry('objects'), texture('print'), texture('building'),
        ])
        Object.assign(geometry,more)
        place('camera','35 mm rangefinder',.27,-.16,3.8,2.8)
        for (const [id,label,map] of [['print','Riverfront print',first],['building','Apartment building print',second]]) {
          const paper = new T.ShaderMaterial({
            vertexShader:surface.vertexShader, fragmentShader:surface.fragmentShader, side:T.DoubleSide,
            uniforms:{...surface.uniforms,photo:{value:map},secondPrint:{value:id==='building'}},
          })
          place(id,label,1.47,id==='print'?.17:-.17,3.1,2.2,paper)
        }
        place('golf','Titleist Pro V1',.25,-.18,1.2,1.2)
        place('vinyl','Kissa vinyl record',1.16,.15,4.1,3.9)
      } catch {
        say('Could not load the collection. Try again.')
        return
      } finally { loading = false }
    }
    week = (week+1)%collections.length
    for (const id of [...mainSet,...extras]) {
      const {model,btn,shadow} = props.get(id)
      model.visible = shadow.visible = collections[week].includes(id)
      btn.hidden = !model.visible
    }
    const golf = props.get('golf')
    golf.model.position.x = week===2 ? -6.4 : 0
    golf.shadow.position.x = golf.center.x + golf.model.position.x
    say(collections[week][0])
    invalidate()
  }

  const backdrop = new T.Scene(), screenCamera = new T.OrthographicCamera(-1,1,1,-1,0,2)
  const glass = new T.ShaderMaterial({
    uniforms:{ sceneMap:{ value:null } },
    vertexShader:`varying vec2 vUv; void main(){vUv=uv;gl_Position=vec4(position.xy,0.,1.);}`,
    fragmentShader:`uniform sampler2D sceneMap; varying vec2 vUv;
      void main(){
        vec3 sum=vec3(0.);
        for(int x=-2;x<=2;x++)for(int y=-2;y<=2;y++)
          sum+=texture2D(sceneMap,vUv+vec2(float(x),float(y))*.007,3.).rgb;
        gl_FragColor=vec4(sum*.020,1.);
      }`
  })
  backdrop.add(new T.Mesh(new T.PlaneGeometry(2,2),glass))
  let capture
  function invalidate() {
    dirty = true
    if (!pending && !document.hidden) {
      pending = true
      requestAnimationFrame(render)
    }
  }
  const target = new T.Vector3(), offset = new T.Vector3()
  function frame() {
    const aspect = innerWidth / innerHeight
    renderer.setPixelRatio(Math.min(devicePixelRatio,1.75,Math.sqrt(3000000/(innerWidth*innerHeight))))
    renderer.setSize(innerWidth,innerHeight,false)
    eye.aspect = lens.aspect = aspect
    const focal = portrait() ? 31.5 : 29.2
    const ratio = portrait() ? .5 : 1
    eye.fov = 2*Math.atan((18/focal)*Math.min(1,ratio/Math.min(2.4,aspect)))*180/Math.PI
    eye.updateProjectionMatrix()
    lens.updateProjectionMatrix()
    invalidate()
  }

  function positionCamera() {
    if (portrait()) {
      target.set(-.2,-1,0)
      offset.set(19.5,6.3,37)
    } else {
      target.set(-.5,2.25,.8)
      offset.set(3.2,6.1,19.2)
    }
    offset.sub(target)
    const a = clamp(Math.atan2(offset.x,offset.z)+yaw,-.76,.8)
    const h = clamp(Math.asin(offset.y/offset.length())+pitch,.08,1.1)
    const r = offset.length()/zoomLevel
    target.y -= drop*.72
    eye.position.set(Math.sin(a)*Math.cos(h)*r,Math.sin(h)*r,Math.cos(a)*Math.cos(h)*r).add(target)
    eye.lookAt(target)
    eye.updateMatrixWorld()
    room.updateMatrixWorld()
    for (const o of props.values()) {
      if (!o.model.visible) continue
      project.copy(o.center)
      if (o===halo) project.set(6,2.8,-2.15)
      if (o===control) project.z = 4
      if (o===chair) project.y += 2
      project.applyMatrix4(o.model.matrixWorld).project(eye)
      o.btn.style.left = clamp((project.x+1)*50,1,99)+'%'
      o.btn.style.top = clamp((1-project.y)*50,1,99)+'%'
    }
  }

  const detailCache = new Map()
  async function refine(item,copy) {
    if (item.id==='print' || item.id==='building') return
    try {
      let detail = detailCache.get(item.id)
      if (!detail) {
        const loaded = await loadGeometry('details/'+item.id)
        detail = loaded[item.id]
        if (!copy.parent) return detail.dispose()
        if (detailCache.size>=3) {
          const [old,mesh] = detailCache.entries().next().value
          mesh.dispose()
          detailCache.delete(old)
        }
        detailCache.set(item.id,detail)
      }
      copy.geometry = detail
      invalidate()
    } catch {
      // The interactive room mesh remains usable if a detail file cannot load.
    }
  }
  function select(item) {
    if (!item || selected || loading) return
    if (item===control) { height(); return }
    if (item===halo) {
      lit = !lit
      glow.visible = lit
      surface.uniforms.lamp.value = Number(lit)
      halo.btn.setAttribute('aria-pressed',String(lit))
      say(lit ? 'Lamp on' : 'Lamp off')
      invalidate()
      return
    }
    selected = item
    item.model.visible = false
    const w = Math.round(320*Math.min(1,eye.aspect))
    capture = new T.WebGLRenderTarget(w,Math.max(64,Math.round(w/eye.aspect)),{
      generateMipmaps:true, minFilter:T.LinearMipmapLinearFilter,
    })
    renderer.setRenderTarget(capture)
    renderer.render(room,eye)
    renderer.setRenderTarget(null)
    glass.uniforms.sceneMap.value = capture.texture
    item.model.visible = true
    const copy = item.model.clone()
    copy.position.copy(item.center).negate()
    pivot.add(copy)
    pivot.rotation.set(item.tilt,item.turn,0,'YXZ')
    pivot.scale.setScalar(1/item.model.geometry.boundingSphere.radius)
    inspectZoom = 1
    controls.hidden = true
    canvas.focus({preventScroll:true})
    say(item.label+'. Drag to rotate. Tap outside or press Escape to return.')
    refine(item,copy)
    invalidate()
  }
  function exit() {
    pivot.clear()
    capture.dispose()
    glass.uniforms.sceneMap.value = null
    controls.hidden = false
    selected = null
    canvas.focus({preventScroll:true})
    say('Back at the desk')
    invalidate()
  }
  function pick(e) {
    if (dirty && !selected) positionCamera()
    pointer.set(2*e.clientX/innerWidth-1,1-2*e.clientY/innerHeight)
    ray.setFromCamera(pointer,selected?lens:eye)
    if (selected) return ray.intersectObjects(pivot.children,false).length>0
    if (e.pointerType==='touch') {
      for (const [item,r] of [[control,15],[props.get('pen'),7]]) {
        const b = item.btn.getBoundingClientRect()
        if (Math.hypot(b.x-e.clientX,b.y-e.clientY)<r) return item
      }
    }
    const hit = ray.intersectObjects(hits.filter(m=>m.visible),false)[0]
    if (hit) return props.get(hit.object.name)
    const ring = halo.btn.getBoundingClientRect()
    if (Math.hypot(ring.x-e.clientX,ring.y-e.clientY)<Math.max(12,innerWidth*.031)) return halo
    if (e.pointerType==='touch') {
      let nearest, limit=16
      for (const o of props.values()) {
        if (!o.model.visible) continue
        const b = o.btn.getBoundingClientRect()
        const dist = Math.hypot(b.x-e.clientX,b.y-e.clientY)
        if (dist<limit) { nearest=o; limit=dist }
      }
      if (nearest) return nearest
    }
    if (ray.intersectObject(slab,false).some(hit=>Math.abs(hit.point.y+drop)<.05)) return slab
    const pane = ray.ray.intersectPlane(new T.Plane(new T.Vector3(0,0,1),6.5),project)
    if (pane && pane.y>-10.8 && pane.y<17.8) return outside
  }
  function move(dx,dy) {
    if (selected) {
      pivot.rotation.y += dx*.012
      pivot.rotation.x += dy*.012
    } else {
      yaw = clamp(yaw-dx*.004,portrait()?-1.25:-.96,portrait()?.31:.6)
      pitch = clamp(pitch+dy*.004,-.10,.90)
    }
    invalidate()
  }
  function zoom(factor) {
    if (selected) inspectZoom = clamp(inspectZoom*factor,.64,2.6)
    else zoomLevel = clamp(zoomLevel*factor,portrait() ? .76 : .48,portrait() ? 3.3 : 2.15)
    invalidate()
  }
  const fingers = new Map()
  let hoverFrame = 0
  let origin, moved=false, lastEmptyTap=-Infinity
  const span = () => {
    const [a,b] = fingers.values()
    return Math.hypot(a.x-b.x,a.y-b.y)
  }
  canvas.onpointerdown = e => {
    canvas.setPointerCapture(e.pointerId)
    origin = {x:e.clientX,y:e.clientY}
    fingers.set(e.pointerId,origin)
    moved = fingers.size>1
    canvas.style.cursor = 'grabbing'
  }
  canvas.onpointermove = e => {
    if (!fingers.has(e.pointerId)) {
      if (e.pointerType==='mouse' && !hoverFrame) {
        hoverFrame = requestAnimationFrame(()=>{
          hoverFrame = 0
          if (!fingers.size) canvas.style.cursor = selected ? 'grab' : pick(e) ? 'pointer' : 'grab'
        })
      }
      return
    }
    const old = fingers.get(e.pointerId), before = fingers.size===2 ? span() : 0
    fingers.set(e.pointerId,{x:e.clientX,y:e.clientY})
    if (before>0) { zoom(span()/before); return }
    if (Math.hypot(origin.x-e.clientX,origin.y-e.clientY)>5) moved=true
    if (moved) move(e.clientX-old.x,e.clientY-old.y)
  }
  canvas.onpointercancel = e => { fingers.delete(e.pointerId); moved=true; canvas.style.cursor='grab' }
  canvas.onpointerup = e => {
    fingers.delete(e.pointerId)
    canvas.style.cursor = 'grab'
    if (moved || fingers.size) return
    const hit = pick(e)
    if (selected) { if (!hit) exit(); return }
    if (hit===slab) nextWeek()
    else if (hit===outside) nextWeather()
    else if (hit) select(hit)
    else {
      if (e.timeStamp-lastEmptyTap<320) reset()
      lastEmptyTap = e.timeStamp
    }
  }
  canvas.onwheel = e => { e.preventDefault(); zoom(Math.exp(-e.deltaY*.001)) }
  canvas.oncontextmenu = e => e.preventDefault()

  function reset() {
    zoomLevel=1
    yaw=pitch=0
    invalidate()
  }
  window.addEventListener('keydown',e=>{
    if (e.ctrlKey || e.metaKey || e.altKey || e.defaultPrevented) return
    const delta = {ArrowLeft:[34,0],ArrowRight:[-34,0],ArrowUp:[0,34],ArrowDown:[0,-34]}[e.key]
    if (delta) { e.preventDefault(); move(...delta) }
    if (e.key==='Escape') { if (selected) exit(); else reset() }
    if (!selected && !e.repeat) {
      const key = e.key.toLowerCase()
      if (key==='h') height()
      if (key==='w') nextWeather()
      if (key==='n') nextWeek()
    }
    if (e.key==='+' || e.key==='=') zoom(1.17)
    if (e.key==='-') zoom(.85)
  })

  function render(now) {
    pending = false
    if (document.hidden) return
    const moving = drop!==targetDrop
    if (!dirty && !moving && now-lastTime<48) {
      pending = true
      requestAnimationFrame(render)
      return
    }
    if (!dirty && !moving && now-lastTime>180) slowFrames++
    const dt = Math.min(.08,(now-lastTime)/1000)
    lastTime = now
    if (moving) lift(now)
    if (dirty || moving) positionCamera()
    dirty = false
    // At rest use the original Cycles view and stop issuing GPU draws.
    const atStart = !selected && !week && !mode && lit && !drop && !targetDrop &&
      !yaw && !pitch && zoomLevel===1 && eye.aspect<2.4
    canvas.toggleAttribute('data-active',!atStart)
    if (atStart) return
    if (selected) {
      lens.position.z = 4 / Math.min(1,lens.aspect) / inspectZoom
      renderer.autoClear = false
      renderer.clear()
      renderer.render(backdrop,screenCamera)
      renderer.clearDepth()
      surface.uniforms.study.value = true
      renderer.render(study,lens)
      surface.uniforms.study.value = false
      renderer.autoClear = true
      return
    }
    rain(reduced ? 0 : dt, mode===0)
    renderer.render(room,eye)
    if (drop!==targetDrop || (!reduced && !mode && slowFrames<3)) {
      pending = true
      requestAnimationFrame(render)
    }
  }
  window.addEventListener('resize',frame)
  window.addEventListener('blur',()=>{
    fingers.clear()
    moved = true
    canvas.style.cursor = 'grab'
  })
  document.addEventListener('visibilitychange',()=>{ if (!document.hidden) invalidate() })
  canvas.addEventListener('webglcontextlost',()=>canvas.removeAttribute('data-active'))
  canvas.addEventListener('webglcontextrestored',invalidate)
  frame()
}
