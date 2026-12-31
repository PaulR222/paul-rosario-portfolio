import * as T from '../golf/v1/vendor/three.module.min.js'
import { carBody, lightPosition } from './cars.mjs'
import { circuit, models, traffic } from './traffic.mjs'

// Survey of the Minato panorama in its original 3460 x 1730 coordinates.
// Sample the near rail and apparent deck width every 40 pixels. The lamps
// give the distance scale around the bends, including foreshortening.
const rail = [
  1138.5,1148.5,1158,1166.5,1173.5,1179.5,1184,1188.5,1194.5,1202.5,1213.5,
  1227.5,1244,1261.5,1281,1300.5,1321,1341.5,1360.5,1378.5,1394.5,1408.5,
  1419.5,1428,1434,1438,1440,1441.5,1441.5,1441,1440,1439,1438,1437.5,
  1436.5,1436.5,1436,1436,1435.5,1435.5,1435,1434,1432,1429.5,1427,1423.5,
  1418.5,1412.5,1407,1400.5,1394.5,1388.5,1382.5,1377.5,1373,1371,1370,
  1370.5,1372.5,1376,1381,1387,1392,1397.5,1401.5,1404,1404.5,1403,1398.5,
  1391.5,1381,1367,1349.5,1329.5,1307.5,1285.5,1265,1248,1234,1222,1210,
  1197,1181,1161.5,1138,1112.5,1091.5,1079,
]
const width = [
  25.5,26,25.5,25.5,24.5,23,22,23.5,25,28.5,33,37.5,41,43.5,45.5,47,48,49,
  49,49,48,46.5,44,41.5,39.5,39,38.5,38,38,38,38.5,39,39.5,39,40,40,40,
  40.5,40.5,40.5,41,40.5,40.5,41,41.5,41.5,41.5,42,42.5,42.5,42,41.5,41,
  41,39.5,38,37,35.5,33,31.5,31,29.5,29.5,30,31,33,34,36,38.5,41,44.5,47,
  50,50.5,49,46,41.5,37,34,32.5,33.5,36,39,42,43,35,25.8,12,
]
const poles = [
  -15,60,138,218,291,366,450,549,656,764,873,989,1119,1262,1412,1561,1709,
  1858,2005,2147,2284,2416,2550,2681,2801,2900,2987,3066,3148,3230,3304,3367,3420,
]
// At the right window the city texture folds back on itself. Reflect the
// bridge survey there, but continue measuring forward along the road.
const edge = 3460, lastPixel = 5380
// Round the two joins over the short spans between the outermost lamps.
// Match the corresponding samples in the skyline shader.
function panoramaX(x) {
  const u = edge - Math.abs(edge - x)
  if (u < 40) return 20 + u*u/80
  if (u > edge-40) return edge-20 - (edge-u)*(edge-u)/80
  return u
}
const lamps = poles.concat(poles.slice().reverse().map(x=>2*edge-x))
const { clamp, lerp } = T.MathUtils
function sample(list, u) {
  const i = clamp(Math.floor(u),0,list.length - 2), t = u - i
  const a = list[i], b = list[i+1]
  const m = i ? (b - list[i-1]) / 2 : b - a
  const n = i+2 < list.length ? (list[i+2] - a) / 2 : b - a
  return lerp(a,b,t) + t*(1-t)*lerp(m-(b-a), (b-a)-n, t)
}
function poleIndex(x) {
  let a=0, b=lamps.length-1
  for (let j=0; j<20; j++) {
    const mid = (a+b)/2
    if (sample(lamps,mid) < x) a=mid
    else b=mid
  }
  return (a+b)/2
}
// The west view wraps to the east, so the ends must be exactly one lap
// apart. Leave room for headlights and bumpers beyond the final sample.
const spacing = circuit / (poleIndex(edge)-poleIndex(0)), offset = 33
const extent = 3*Math.ceil((offset+spacing*poleIndex(lastPixel)+24)/3)

export function roadSurvey() {
  // Invert the distance curve once. The same lookup fits both resolutions
  // of the skyline, regardless of camera position, device or pixel ratio.
  const profile = new Float32Array(lastPixel+4)
  const skew = new Float32Array(extent+1), rise = new Float32Array(extent+1)
  const centre = x => sample(rail,panoramaX(x)/40) - .5*sample(width,panoramaX(x)/40)
  const seam = offset + spacing*poleIndex(0)
  for (let s=0; s<=extent; s++) {
    const x = clamp(sample(lamps,(s-offset)/spacing),0,lastPixel)
    const phi = (centre(x) - 551.3) / 1901
    const slope = (centre(x+25) - centre(x-25)) / 50
    // Keep steering continuous through a join, and prevent foreshortening
    // on the tightest bend from stacking neighbouring cars on screen.
    const approach = s - seam - circuit*Math.round((s-seam)/circuit)
    const limit = Math.abs(approach)*.04
    skew[s] = s<seam ? approach*.04 : clamp(slope / (Math.sin(phi) * Math.cos(phi)),-limit,limit)
    rise[s] = Math.min(2.2,1 / (Math.tan(phi) * Math.hypot(1,skew[s])))
  }
  for (let x=0; x<=lastPixel; x+=4) {
    const u = panoramaX(x)
    profile[x] = (offset + spacing*poleIndex(x))/extent
    profile[x+1] = sample(rail,u/40)
    profile[x+2] = 17.25/sample(width,u/40)
    // Four tall vehicles in the original render crossed the far railing.
    for (const [left,right,extra] of [[460,484,1],[976,1012,2],[1412,1456,2],[2788,2816,1]]) {
      if (u>=left && u<=right) profile[x+3] = extra
    }
  }
  const map = new T.DataTexture(profile,profile.length/4,1,T.RGBAFormat,T.FloatType)
  map.needsUpdate = true
  return {map, skew, rise}
}

// Render the road unrolled into a narrow strip. The panorama shader wraps
// it back onto the bridge. No second camera pass over the room is needed.
const pavement = `
  uniform bool sunny;
  varying vec2 road;
  varying float shear;
  void main() {
    float l = road.y;
    float s = road.x + l * shear;
    float bulb = mod(s - ${offset}. + ${spacing/2},${spacing}) - ${spacing/2};
    float across = abs(l)-3.4;
    float light = exp(-.115*bulb*bulb - .045*across*across);
    float grit = fract(52.982*fract(dot(gl_FragCoord.xy,vec2(.06711,.005838))))-.5;
    float track = abs(mod(l,3.86)-1.93);
    vec3 col = sunny ? vec3(.33,.35,.39) : vec3(.058,.078,.11) + vec3(.33,.165,.063)*light;
    col += grit*(.048+.06*light) - .023*exp(-8.*(track-.75)*(track-.75));
    float edge = min(abs(abs(l)-.59),abs(abs(l)-7.48));
    float dash = smoothstep(4.1,4.5,mod(s,8.)) * (1.-smoothstep(.05,.19,abs(abs(l)-4.)));
    col += (.3*dash + .31*(1.-smoothstep(.04,.19,edge))) * vec3(.87,.89,.91);
    col += vec3(.58,.44,.31)*step(7.57,mod(s,8.))*step(7.02,l);
    // Rear barrier and its two reflecting edges.
    if (l < -7.9) {
      col = vec3(.15,.19,.24)+grit*.09;
      col += vec3(.22,.2,.16) * (1.-smoothstep(.05,.36,abs(l+8.64)));
      col += vec3(.12) * (1.-smoothstep(.05,.23,abs(l+9.35)));
      col *= .32+.68*smoothstep(-9.75,-9.5,l);
    }
    if (sunny && abs(l)>7.5) col = vec3(.69,.71,.72)+grit*.05;
    gl_FragColor = vec4(col,1.);
  }`

const divider = `
  varying vec2 road;
  void main() {
    float pole = abs(mod(road.x - ${offset}. + ${spacing/2},${spacing}) - ${spacing/2});
    vec3 col = vec3(.15,.19,.23);
    if (road.y < -1.26) {
      if (pole>.23) discard;
      col += vec3(.25,.24,.21) * (1.-smoothstep(.04,.23,pole));
    } else if (road.y < -.06) {
      col += .16 * (1.-smoothstep(.05,.39,abs(road.y+.98)));
    } else discard;
    gl_FragColor = vec4(col,1.);
  }`

// Ground-plane shadows and the two pools of light travel and steer with
// the body. Colour values are in the same display space as the panorama.
const reflections = `
  uniform bool sunny;
  varying vec3 local;
  void main() {
    float x = local.x, y = abs(local.y);
    float front = max(x-2.,0.);
    float beam = smoothstep(1.7,2.25,x) * exp(-.095*front*front) *
      (1.-smoothstep(.38,1.12+.075*front,y));
    float tail = exp(-.54*(x+2.5)*(x+2.5)-1.8*y*y);
    float shadow = (1.-smoothstep(1.65,2.7,abs(x))) * (1.-smoothstep(.62,1.3,y));
    float streaks = .77 + .32 * abs(sin(gl_FragCoord.y*1.4+sin(gl_FragCoord.x*.44)));
    vec3 spill = (vec3(.61,.64,.67)*beam + vec3(.63,.035,.014)*tail)*streaks;
    gl_FragColor = sunny ? vec4(0.,0.,0.,shadow*.52) : vec4(spill,shadow*.81);
  }`

// Each lens has a bright core and a wider, soft bloom. Project the core
// with the body while keeping the glow facing the camera on every bend.
function lampsForCars(cars) {
  const geometry = new T.BufferGeometry()
  const points = [], uv = []
  for (const x of [-1,1]) for (const y of [-1,1]) {
    for (const [u,v] of [[-1,-1],[1,-1],[1,1],[-1,-1],[1,1],[-1,1]]) {
      points.push(x,.68*y,.64)
      uv.push(u,v)
    }
  }
  geometry.setAttribute('position',new T.Float32BufferAttribute(points,3))
  geometry.setAttribute('uv',new T.Float32BufferAttribute(uv,2))
  const offsets = cars.flatMap(car=>lightPosition(car.model))
  geometry.setAttribute('ends',new T.InstancedBufferAttribute(new Float32Array(offsets),2))
  const material = new T.ShaderMaterial({
    transparent:true, blending:T.AdditiveBlending, depthWrite:false,
    vertexShader:`
      attribute vec2 ends;
      varying vec2 v;
      varying vec3 tint;
      void main() {
        v = uv;
        bool front = position.x > 0.;
        tint = front ? vec3(.9,.94,1.) : vec3(1.,.13,.055);
        vec4 p = instanceMatrix * vec4(front ? ends.y : ends.x,position.yz,1.);
        p.xy += uv * vec2(.93,1.66);
        float depth = instanceMatrix[3].z+1.72;
        gl_Position = vec4(p.x*(2./${extent}.)-1.,(p.y+2.)*.1,-.05*depth,1.);
      }`,
    fragmentShader:`
      varying vec2 v;
      varying vec3 tint;
      void main() {
        float r = dot(v,v);
        gl_FragColor = vec4(tint,1.45*exp(-r*20.)+.39*exp(-r*3.8));
      }`,
  })
  const pointsOfLight = new T.InstancedMesh(geometry,material,cars.length)
  pointsOfLight.frustumCulled = false
  return pointsOfLight
}

function roadSurface(scene, skew, sunny) {
  const segments = extent/3
  const geometry = new T.PlaneGeometry(2,2,segments,1)
  const shear = new Float32Array(geometry.attributes.position.count)
  for (let i=0; i<shear.length; i++) shear[i] = skew[(i%(segments+1))*3]
  geometry.setAttribute('incline',new T.BufferAttribute(shear,1))
  for (const fragmentShader of [pavement,divider]) {
    const material = new T.ShaderMaterial({
      uniforms:{sunny},
      depthWrite: fragmentShader === divider,
      vertexShader: `
        attribute float incline;
        varying vec2 road;
        varying float shear;
        void main() {
          road = vec2(uv.x*${extent}.,uv.y*20.-12.);
          shear = incline;
          gl_Position = vec4(position.xy,0.,1.);
        }`,
      fragmentShader,
    })
    const mesh = new T.Mesh(geometry,material)
    mesh.frustumCulled = false
    mesh.renderOrder = fragmentShader === pavement ? -2 : 1
    scene.add(mesh)
  }
}

const vehicleVertex = `
  attribute vec4 finish;
  varying vec3 local, color;
  void main() {
    vec4 p = instanceMatrix*vec4(position,1.);
    gl_Position = vec4(p.x*(2./${extent}.)-1., (p.y+2.)*.1, -.05*p.z, 1.);
    local = position;
    #ifdef USE_INSTANCING_COLOR
      color = finish.rgb + finish.a * instanceColor;
    #endif
  }`

export function expressway(renderer) {
  const {map,skew,rise} = roadSurvey()
  const scene = new T.Scene(), camera = new T.Camera()
  const gl = renderer.getContext()
  const pixels = Math.min(extent*4,renderer.capabilities.maxTextureSize,gl.getParameter(gl.MAX_RENDERBUFFER_SIZE))
  const target = new T.WebGLRenderTarget(pixels,80,{samples:2})
  const advance = traffic(), cars = advance(0)
  // Reuse the same simulation on the continuation, including any car
  // straddling the end of its lap. The two sections share one render pass.
  const all = cars.concat(cars)
  const sunny = {value:false}
  roadSurface(scene,skew,sunny)
  const bodies = new T.ShaderMaterial({
    side: T.DoubleSide, vertexShader:vehicleVertex,
    fragmentShader:'varying vec3 color; void main(){gl_FragColor=vec4(color,1.);}',
  })
  const batches = {}
  for (const model of models) {
    const count = all.filter(car=>car.model===model).length
    const mesh = new T.InstancedMesh(carBody(model),bodies,count)
    mesh.frustumCulled = false
    mesh.setColorAt(0,new T.Color())
    scene.add(mesh)
    batches[model] = mesh
  }
  const lights = new T.InstancedMesh(new T.PlaneGeometry(14,3.6).translate(1,0,.03),
    new T.ShaderMaterial({
      uniforms:{sunny}, vertexShader:vehicleVertex, fragmentShader:reflections, depthWrite:false,
      blending:T.CustomBlending, blendSrc:T.OneFactor, blendDst:T.OneMinusSrcAlphaFactor,
    }),all.length)
  lights.frustumCulled = false
  lights.renderOrder = -1
  const lenses = lampsForCars(all)
  lenses.instanceMatrix = lights.instanceMatrix
  scene.add(lights,lenses)

  const matrix = new T.Matrix4(), tint = new T.Color()
  const hidden = new T.Matrix4().makeTranslation(-30,0,0)
  function draw(time,day = false) {
    sunny.value = day
    lenses.visible = !day
    advance(time)
    for (const name of models) batches[name].count = 0
    for (let index=0; index<all.length; index++) {
      const car = all[index]
      const distance = car.distance + (index<cars.length ? 0 : circuit)
      if (distance > extent + 20) {
        lights.setMatrixAt(index,hidden)
        continue
      }
      const {turn,lane,paint,model} = car
      const dir = car.side ? -1 : 1
      const l = -dir * lane
      const k = sample(skew,Math.min(extent,distance))
      const c = Math.cos(turn)*dir, s = Math.sin(turn)*dir
      // Project the local axles, body height and steering angle into the
      // view from the window. Depth is retained for passing and the median.
      matrix.set(
        c+k*s, s-k*c, 0, distance-l*k,
        -s, c, -sample(rise,Math.min(extent,distance)), l,
        -s, c, .5, l,
        0, 0, 0, 1,
      )
      const mesh = batches[model]
      const lamp = Math.cos((distance-offset)*Math.PI*2/spacing)
      const light = (day ? 1.34 : .79 + .23*Math.pow((lamp+1)*.5,6))/255
      tint.setRGB(paint[0]*light,paint[1]*light,paint[2]*light)
      mesh.setMatrixAt(mesh.count,matrix)
      mesh.setColorAt(mesh.count++,tint)
      lights.setMatrixAt(index,matrix)
    }
    for (const name of models) {
      batches[name].instanceMatrix.needsUpdate = true
      batches[name].instanceColor.needsUpdate = true
    }
    lights.instanceMatrix.needsUpdate = true
    const previous = renderer.getRenderTarget()
    try {
      renderer.setRenderTarget(target)
      renderer.render(scene,camera)
    } finally {
      renderer.setRenderTarget(previous)
    }
  }
  return { draw, scene, camera, profile:map, road:target.texture }
}
