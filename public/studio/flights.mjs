import * as T from '../golf/v1/vendor/three.module.min.js'

// Use elapsed time in the visible, sunny room. A night or reduced-motion
// frame clears the route, so a jet can't reappear halfway across the window.
export function flightSchedule(random = Math.random) {
  let wait, route
  return (dt, daylight) => {
    if (!daylight) {
      wait = route = undefined
      return null
    }
    if (!route) {
      wait ??= 14 + 19*random()
      wait -= dt
      if (wait > 0) return null
      dt = -wait
      const direction = random() < .5 ? -1 : 1
      route = {
        direction, bearing: -1.25*direction,
        speed: .113 + .045*random(),
        heading: .38*random() - .19,
        height: .084 + .035*random(),
        climb: .024*random() - .012,
        span: .084 + .023*random(),
      }
    }
    route.bearing += route.direction*route.speed*dt
    if (route.direction*route.bearing > 1.25) {
      route = undefined
      wait = 70 + 70*random()
      return null
    }
    return route
  }
}

// Side markings in the model's local coordinates. Keep the lettering
// readable on both sides of the tail and fuselage.
function livery() {
  const canvas = document.createElement('canvas')
  canvas.width = 1024
  canvas.height = 320
  const ctx = canvas.getContext('2d')
  ctx.setTransform(16,0,0,-16,512,224)
  ctx.fillStyle = '#fcfdff'
  ctx.fillRect(-32,-6,64,20)
  const paint = (color,points) => {
    ctx.fillStyle = color
    ctx.beginPath()
    for (const [x,y] of points) ctx.lineTo(x,y)
    ctx.closePath()
    ctx.fill()
  }
  paint('#054caa',[[-32,-1.8],[25,-1.8],[29,-.7],[-11,-.7],[-19,2],[-32,2]])
  paint('#05b8ec',[[-30,-2.6],[22,-2.4],[26,-1.8],[-30,-1.8]])
  paint('#034399',[[-32,.4],[-15,1.2],[-22,14],[-32,14]])
  paint('#15314d',[[25,.38],[29,.25],[28.1,1.3],[25.7,1.5]])
  ctx.fillStyle = '#172e51'
  for (let x=-19; x<24; x+=.78) {
    if (Math.abs(x)%12<1) continue
    ctx.fillRect(x,-.09,.42,.62)
  }
  for (const [x,y,size,color] of [[-24.8,6,3.5,'white'],[17,1,2.35,'#003987']]) {
    ctx.save()
    ctx.translate(x,y)
    ctx.scale(1,-1)
    ctx.fillStyle = color
    ctx.textAlign = 'center'
    ctx.font = 'italic 1000 '+size+'px Arial'
    ctx.fillText('ANA',0,0)
    ctx.restore()
  }
  return new T.CanvasTexture(canvas)
}

function airliner() {
  const jet = new T.Group()
  const paint = new T.ShaderMaterial({
    side:T.DoubleSide,
    uniforms:{ markings:{value:livery()} },
    vertexShader:`
      varying vec3 local, n;
      void main() {
        local = position;
        n = normalMatrix*normal;
        gl_Position = projectionMatrix*modelViewMatrix*vec4(position,1.);
      }`,
    fragmentShader:`
      varying vec3 local, n;
      uniform sampler2D markings;
      void main() {
        vec2 p = local.xy;
        if (local.z<0.) {
          if (p.y>3.) p.x = -49.6-p.x;
          else if (abs(p.x-17.)<4.) p.x = 34.-p.x;
        }
        vec3 color = texture2D(markings,(p+vec2(32.,6.))/vec2(64.,20.)).rgb;
        float sun = max(0.,dot(normalize(n),normalize(vec3(-.25,1.,.28))));
        gl_FragColor = vec4(color*(.64+.55*sun)+vec3(.02,.04,.08),1.);
      }`,
  })
  function part(geometry,material) {
    const mesh = new T.Mesh(geometry,material)
    jet.add(mesh)
    return mesh
  }
  function body(profile) {
    return new T.LatheGeometry(profile.map(([x,r])=>new T.Vector2(r,x)),24).rotateZ(-Math.PI/2)
  }
  const fuselage = body([[-31,.05],[-27,1.2],[-21,2.4],[-15,2.95],[21,2.95],[25,2.7],[28,2.2],[30,1.4],[31,.6],[31.2,0]])
  const pos = fuselage.attributes.position
  for (let i=0; i<pos.count; i++) {
    const x = pos.getX(i)
    pos.setY(i,pos.getY(i)+Math.max(-x-15,0)*.117-Math.max(x-25,0)*.15)
  }
  fuselage.computeVertexNormals()
  part(fuselage,paint)
  const alloy = new T.MeshBasicMaterial({color:0x899db1,side:T.DoubleSide})
  const white = new T.MeshBasicMaterial({color:0xe7f2ff})
  const intake = new T.MeshBasicMaterial({color:0x182c45})
  const tail = new T.Shape([[-29,1],[-16,1],[-25,12.6],[-29.5,12.6]].map(([x,y])=>new T.Vector2(x,y)))
  part(new T.ExtrudeGeometry(tail,{depth:.42,bevelEnabled:false}).translate(0,0,-.21),paint)
  for (const sign of [-1,1]) {
    function wing(points) {
      const geo = new T.BufferGeometry()
      geo.setAttribute('position',new T.Float32BufferAttribute(points.flatMap(([x,y,z])=>[x,y,z*sign]),3))
      geo.setIndex([0,1,2,0,2,3,0,3,4])
      part(geo,alloy)
    }
    wing([[7,-1.3,1],[-13,2.8,28],[-17,4.3,31],[-13.5,2,23],[-7,-1.7,1]])
    wing([[-21,1,0],[-28,2.2,11],[-31,2.3,12],[-30,2.1,9],[-27,1,0]])
    part(new T.BoxGeometry(4,2.1,.65),alloy).position.set(1,-1.4,sign*10)
    part(body([[-3,1.25],[-1,1.9],[3.2,2.05],[3.65,1.85]]),white).position.set(2,-3,sign*10)
    part(body([[-4,.01],[-3.5,1.3],[3.6,1.65],[3.62,0]]),intake).position.set(2,-3,sign*10)
  }
  return jet
}

// Resolve self-occlusion in a small depth buffer. The skyline can then
// redraw the moving aircraft without disturbing the room's retained depth.
export function renderFlight(renderer,sky) {
  const scene = new T.Scene(), jet = airliner()
  scene.add(jet)
  const camera = new T.OrthographicCamera(-40,40,20,-20,1,160)
  camera.position.z = 80
  const target = new T.WebGLRenderTarget(256,128,{samples:2,generateMipmaps:true,minFilter:T.LinearMipmapLinearFilter})
  sky.aircraft.value = target.texture
  return ({direction,bearing,heading,height,climb,span}) => {
    const yaw = bearing + heading
    const scale = .65 + .35*Math.cos(yaw)
    const altitude = height*scale + climb*bearing*direction
    jet.rotation.set(-altitude,yaw+(direction<0 ? Math.PI : 0),climb+.025)
    sky.flight.value.set(bearing,altitude,span*scale,T.MathUtils.smoothstep(1.25-Math.abs(bearing),0,.23))
    const previous = renderer.getRenderTarget(), alpha = renderer.getClearAlpha()
    try {
      renderer.setClearAlpha(0)
      renderer.setRenderTarget(target)
      renderer.render(scene,camera)
    } finally {
      renderer.setRenderTarget(previous)
      renderer.setClearAlpha(alpha)
    }
  }
}
