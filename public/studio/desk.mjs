import * as T from '/golf/v1/vendor/three.module.min.js'
import { loadGeometry } from './geometry.mjs'
import { bindPowerLead, ceilingY, expandRoom, floorY, limitZoom, orbit, seatedDrop } from './layout.mjs'
import { city, contact, fade, rainfall, readout, studioSurface, windowLayer } from './room.mjs'
import { imageFor, stone } from './textures.mjs'
import { announce as say, connect, inspect } from './controls.mjs'

const canvas = document.getElementById('scene')
const tools = document.getElementById('desk-tools')
const reduced = matchMedia('(prefers-reduced-motion: reduce)')
const portrait = () => matchMedia('(max-aspect-ratio: 9/10)').matches
const pixelRatio = () => Math.min(devicePixelRatio,1.75,Math.sqrt(3000000/(innerWidth*innerHeight)))
const { clamp, lerp, smoothstep } = T.MathUtils
function texture(name) {
  const map = new T.Texture()
  map.anisotropy = 4
  const ready = imageFor(name).then(image => {
    map.image = image
    map.flipY = image instanceof HTMLImageElement
    map.needsUpdate = true
    return map
  })
  return {map, ready}
}

// The ray-traced opening view stays visible during download and on devices
// without WebGL. The two camera positions match the desktop and phone renders.
if (typeof WebGL2RenderingContext !== 'undefined' && typeof DecompressionStream === 'function') {
  start().catch(fallback)
} else fallback()
function fallback(error) {
  if (error) console.error(error)
  canvas.hidden = tools.hidden = true
  say('Still view of the Tokyo studio. Interactive 3D is unavailable.')
}

async function start() {
  const context = canvas.getContext('webgl2', { antialias: true, alpha: false, preserveDrawingBuffer: true })
  if (!context) return fallback()
  const retainsDepth = context.getContextAttributes()?.preserveDrawingBuffer
  const renderer = new T.WebGLRenderer({ canvas, context, antialias: true })
  const floor = await stone
  const geometryReady = loadGeometry('studio')
  const wood = texture('wood'), home = texture('home')
  const skyline = texture(innerWidth < 800 ? 'minato-sm' : 'minato')
  const room = new T.Scene(), study = new T.Scene()
  const eye = new T.PerspectiveCamera(40,1,.45,260)
  const lens = new T.PerspectiveCamera(34,1,.12,24)
  const desktop = new T.Group(), pivot = new T.Group()
  room.add(desktop)
  study.add(pivot)
  const surface = studioSurface(wood.map, home.map, floor)
  const outside = city(room, skyline.map)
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
  let pending = false, dirty = true, lastTime = 0
  const read = readout()
  desktop.add(read.mesh)

  const glow = new T.Sprite(new T.SpriteMaterial({
    map:fade, color:0xffc478, transparent:true, opacity:.18,
    blending:T.AdditiveBlending,depthWrite:false,
  }))
  glow.scale.set(5.3,5.3,1)
  glow.position.set(6.02,2.8,-1.79)
  glow.layers.enable(windowLayer)
  desktop.add(glow)

  // Start shader compilation and GPU texture uploads during the mesh transfer.
  const sample = new T.Mesh(new T.BufferGeometry(),surface)
  room.add(sample)
  // Prepare the small traffic pass during the room download. A slow or
  // unavailable module must never hold up the desk, rain or controls.
  let traffic
  import('./expressway.mjs').then(async ({expressway})=>{
    const layer = expressway(renderer)
    await renderer.compileAsync(layer.scene,layer.camera)
    layer.draw(0)
    outside.profile.value = layer.profile
    outside.road.value = layer.road
    outside.driving.value = true
    traffic = layer
    // The next window frame already picks up the new road. Only a still
    // view needs an explicit refresh once the room is on screen.
    if (reduced.matches && !selected && canvas.hasAttribute('data-active')) invalidate()
  }).catch(()=>{ /* The original skyline already includes still traffic. */ })
  for (const x of [-6.8,6.8]) contact(room,x,-10.78,0,3.6,10)
  contact(room,-2.3,-10.78,8.3,9.8,8.7,0,.7)
  const [geometry] = await Promise.all([
    geometryReady,
    renderer.compileAsync(room,eye),
    ...[wood,home,skyline].map(async asset => {
      const map = await asset.ready
      renderer.initTexture(map)
    }),
  ])
  room.remove(sample)
  sample.geometry.dispose()

  function add(id, parent=desktop, material=surface) {
    const model = new T.Mesh(geometry[id], material)
    model.name = id
    parent.add(model)
    return model
  }
  expandRoom(add('room',room))
  const slab = add('desk')
  const middle = add('middle',room)
  const basePositions = add('feet',room).geometry.attributes.position
  const moveLead = bindPowerLead(basePositions.array)

  // The inspection angles are relative to the original Blender transforms.
  function place(id,label,tilt,turn,width,depth,material=surface) {
    const model = add(id,id==='chair'?room:desktop,material)
    const center = model.geometry.boundingBox.getCenter(new T.Vector3())
    const shadow = width ? contact(desktop,center.x,.009,center.z,width,depth) : null
    const btn = tools.querySelector(id === 'controller' ? '[data-action="height"]' : '[data-item="'+id+'"]')
    // Keep the name users see in the accessible name for voice controls.
    if (id !== 'controller' && !label.toLowerCase().includes(btn.textContent.trim().toLowerCase())) {
      btn.ariaLabel = btn.textContent.trim() + ' · ' + label
    } else btn.ariaLabel = label
    const item = {id,label,model,center,btn,shadow,tilt,turn}
    props.set(id,item)
    hits.push(model)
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
  function height() {
    priorDrop = drop
    liftStart = performance.now()
    targetDrop = targetDrop ? 0 : seatedDrop
    read.set(!targetDrop)
    control.btn.ariaLabel = targetDrop ? 'Raise desk' : 'Lower desk'
    say(targetDrop ? 'Seated · 74 cm' : 'Standing · 108 cm')
    invalidate()
  }
  function lift(now) {
    const t = reduced.matches ? 1 : smoothstep(now-liftStart,0,940)
    drop = t===1 ? targetDrop : lerp(priorDrop,targetDrop,t)
    desktop.position.y = -drop
    middle.position.y = -drop*.5
    moveLead(drop)
    basePositions.needsUpdate = true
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

  let requestedWeek = 0
  async function nextWeek() {
    if (selected) return
    requestedWeek = (requestedWeek+1)%collections.length
    if (loading) { say(collections[requestedWeek][0]+'…',0); return }
    if (!props.has('camera')) {
      loading = true
      say('Loading collection…',0)
      try {
        const [more, first, second] = await Promise.all([
          loadGeometry('objects'), texture('print').ready, texture('building').ready,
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
        requestedWeek = week
        say('Could not load the collection. Try again.')
        return
      } finally { loading = false }
    }
    week = requestedWeek
    document.getElementById('collection-name').textContent = collections[week][0]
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
  let capture, refreshBackdrop = false
  function invalidate() {
    dirty = true
    if (!pending && !document.hidden) {
      pending = true
      requestAnimationFrame(render)
    }
  }
  const target = new T.Vector3()
  function frame() {
    const aspect = innerWidth / innerHeight
    renderer.setDrawingBufferSize(innerWidth,innerHeight,pixelRatio())
    eye.aspect = lens.aspect = aspect
    zoomLevel = limitZoom(zoomLevel,portrait())
    const focal = portrait() ? 31.5 : 29.2
    const ratio = portrait() ? .5 : 1
    eye.fov = 2*Math.atan((18/focal)*Math.min(1,ratio/Math.min(2.4,aspect)))*180/Math.PI
    eye.updateProjectionMatrix()
    lens.updateProjectionMatrix()
    refreshBackdrop = !!selected
    invalidate()
  }

  function positionCamera() {
    pitch = orbit(eye.position,target,portrait(),zoomLevel,yaw,pitch,drop)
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
      o.x = (project.x+1)*innerWidth/2
      o.y = (1-project.y)*innerHeight/2
      o.inFrame = Math.abs(project.x)<=1 && Math.abs(project.y)<=1 && Math.abs(project.z)<=1
    }
  }

  // The hovered object and its inspection view share one detail download.
  const detailCache = new Map(), downloads = new Map()
  let hoverId, hoverTimer
  function detailFor(id) {
    if (detailCache.has(id)) {
      const detail = detailCache.get(id)
      detailCache.delete(id)
      detailCache.set(id,detail)
      return detail
    }
    if (!downloads.has(id)) {
      downloads.set(id, loadGeometry('details/'+id).then(loaded => {
        if (detailCache.size>=3) {
          const old = [...detailCache.keys()].find(key => key !== selected?.id)
          detailCache.get(old).dispose()
          detailCache.delete(old)
        }
        detailCache.set(id,loaded[id])
        return loaded[id]
      }).finally(()=>downloads.delete(id)))
    }
    return downloads.get(id)
  }
  function hasDetail(id) {
    return props.has(id) && id!=='controller' && id!=='lamp' && id!=='print' && id!=='building'
  }
  function prepare(id) {
    if (id===hoverId) return
    hoverId = id
    clearTimeout(hoverTimer)
    if (!hasDetail(id) || detailCache.has(id) || selected || loading) return
    if (navigator.connection?.saveData || /2g/.test(navigator.connection?.effectiveType)) return
    hoverTimer = setTimeout(async ()=>{
      if (document.hidden || downloads.size) return
      try { await detailFor(id) } catch { /* Retry on selection. */ }
    },350)
  }
  async function refine(item,copy) {
    if (!hasDetail(item.id)) return
    try {
      const detail = await detailFor(item.id)
      if (!copy.parent) return
      copy.geometry = detail
      invalidate()
    } catch {
      // The original room mesh remains usable if a detail file cannot load.
    }
  }
  function select(item) {
    if (!item || !item.model.visible || selected) return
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
    if (loading) requestedWeek = week
    selected = item
    refreshBackdrop = true
    const copy = item.model.clone()
    copy.position.copy(item.center).negate()
    pivot.add(copy)
    pivot.rotation.set(item.tilt,item.turn,0,'YXZ')
    pivot.scale.setScalar(1/item.model.geometry.boundingSphere.radius)
    inspectZoom = 1
    inspect(item)
    refine(item,copy)
    invalidate()
  }
  function captureRoom() {
    // The first action can be an inspection, before any room frame was drawn.
    rain(0,mode===0)
    selected.model.visible = false
    const w = Math.round(320*Math.min(1,eye.aspect))
    const h = Math.max(64,Math.round(w/eye.aspect))
    if (capture) capture.setSize(w,h)
    else capture = new T.WebGLRenderTarget(w,h,{
      generateMipmaps:true, minFilter:T.LinearMipmapLinearFilter,
    })
    renderer.setRenderTarget(capture)
    renderer.render(room,eye)
    renderer.setRenderTarget(null)
    glass.uniforms.sceneMap.value = capture.texture
    selected.model.visible = true
    refreshBackdrop = false
  }
  function releaseBackdrop() {
    capture?.dispose()
    capture = null
    glass.uniforms.sceneMap.value = null
  }
  function exit() {
    pivot.clear()
    releaseBackdrop()
    selected = null
    inspect(null)
    invalidate()
  }
  function step(direction) {
    if (!selected) return
    const items = [...tools.querySelectorAll('[data-item]:not([hidden])')]
      .map(btn=>props.get(btn.dataset.item)).filter(item=>item && item!==halo)
    const next = items[(items.indexOf(selected)+direction+items.length)%items.length]
    pivot.clear()
    selected = null
    select(next)
  }
  const panePlane = new T.Plane(new T.Vector3(0,0,1),6.5)
  function pick(e) {
    if (dirty && !selected) positionCamera()
    pointer.set(2*e.clientX/innerWidth-1,1-2*e.clientY/innerHeight)
    ray.setFromCamera(pointer,selected?lens:eye)
    if (selected) return ray.intersectObjects(pivot.children,false).length>0
    const distance = item => item.inFrame ? Math.hypot(item.x-e.clientX,item.y-e.clientY) : Infinity
    if (e.pointerType==='touch') {
      // Allow a fingertip to reach the narrow pen on top of the notebook.
      if (distance(control)<17) return control
      const pen = props.get('pen')
      if (distance(pen)<8) return pen
    }
    const hit = ray.intersectObjects(hits.filter(m=>m.visible),false)[0]
    if (hit) return props.get(hit.object.name)
    if (distance(halo)<Math.max(14,innerWidth*.031*zoomLevel)) return halo
    if (e.pointerType==='touch' || e.pointerType==='pen') {
      let nearest, limit = 21
      for (const o of props.values()) {
        if (!o.model.visible) continue
        const dist = distance(o)
        if (dist<limit) { nearest=o; limit=dist }
      }
      if (nearest) return nearest
    }
    if (ray.intersectObject(slab,false).some(hit=>Math.abs(hit.point.y+drop)<.05)) return slab
    const pane = ray.ray.intersectPlane(panePlane,project)
    if (pane && pane.y>floorY && pane.y<ceilingY) return outside
  }
  function hover(e) {
    if (selected) return ''
    const hit = pick(e)
    prepare(hit?.id)
    if (!hit || hit===outside) return ''
    if (hit===slab) return 'Next collection'
    if (hit===control) return control.btn.ariaLabel
    if (hit===halo) return lit ? 'Turn lamp off' : 'Turn lamp on'
    return hit.btn.textContent
  }
  function tap(e) {
    const hit = pick(e)
    if (selected) { if (!hit) exit(); return }
    if (hit===slab) nextWeek()
    else if (hit===outside) nextWeather()
    else if (hit) select(hit)
    else return true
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
    else zoomLevel = limitZoom(zoomLevel*factor,portrait())
    invalidate()
  }
  function reset() {
    zoomLevel=1
    yaw=pitch=0
    invalidate()
  }

  // Repaint only the window while the camera is stationary. Depth 1 keeps
  // the previous frame's opaque surfaces and their antialiased edges intact.
  function redrawWindow() {
    renderer.autoClear = false
    eye.layers.set(windowLayer)
    context.depthRange(1,1)
    try {
      renderer.render(room,eye)
    } finally {
      context.depthRange(0,1)
      eye.layers.set(0)
      renderer.autoClear = true
    }
  }

  function render(now) {
    pending = false
    if (document.hidden || context.isContextLost()) return
    const moving = drop!==targetDrop
    if (!dirty && !moving && now-lastTime<32) {
      pending = true
      requestAnimationFrame(render)
      return
    }
    const dt = Math.min(.08,(now-lastTime)/1000)
    lastTime = now
    if (moving) lift(now)
    const changed = dirty || moving
    if (!selected || refreshBackdrop) {
      if (!selected && !reduced.matches) outside.time.value += dt
      traffic?.draw(outside.time.value)
    }
    if (selected && refreshBackdrop) {
      positionCamera()
      captureRoom()
    } else if (!selected && changed) positionCamera()
    dirty = false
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
    } else {
      rain(reduced.matches ? 0 : dt, mode===0)
      if (!changed && retainsDepth) redrawWindow()
      else renderer.render(room,eye)
      if (drop!==targetDrop || !reduced.matches) {
        pending = true
        requestAnimationFrame(render)
      }
    }
    canvas.toggleAttribute('data-active',true)
  }
  window.addEventListener('resize',frame)
  reduced.addEventListener('change',invalidate)
  document.addEventListener('visibilitychange',()=>{ if (!document.hidden) invalidate() })
  canvas.addEventListener('webglcontextlost',()=>{
    canvas.removeAttribute('data-active')
    releaseBackdrop()
  })
  canvas.addEventListener('webglcontextrestored',()=>{
    refreshBackdrop = !!selected
    invalidate()
  })
  frame()
  connect({
    move, zoom, tap, hover, prepare, reset, height,
    back:()=>selected ? exit() : reset(),
    open:id=>select(props.get(id)),
    weather:nextWeather, collection:nextWeek,
    next:()=>step(1), previous:()=>step(-1),
  })
}
