import * as T from '/golf/v1/vendor/three.module.min.js'
import { random } from './textures.mjs'
import { ceilingY, floorY } from './layout.mjs'

function texture(w,h,draw){
  const c=document.createElement('canvas');c.width=w;c.height=h
  const ctx=c.getContext('2d'); draw(ctx,w,h)
  const map=new T.CanvasTexture(c);map.colorSpace=T.SRGBColorSpace;map.anisotropy=4;return map
}
export const fade=texture(128,128,c=>{
  const g=c.createRadialGradient(64,64,0,64,64,64)
  g.addColorStop(0,'white');g.addColorStop(.44,'#ffffff99');g.addColorStop(1,'#ffffff00')
  c.fillStyle=g;c.fillRect(0,0,128,128)
})

// Layer zero draws the complete room. This extra layer contains the
// skyline and everything translucent that can overlap a window pixel.
export const windowLayer = 1

// The Blender assets share world coordinates (one unit = 10 cm). Retain the
// material palette in the geometry so each prop needs just one draw call.
export function studioSurface(wood, home, floor) {
  const stone = new T.CanvasTexture(floor)
  stone.colorSpace = T.SRGBColorSpace
  stone.anisotropy = 4
  stone.wrapS = stone.wrapT = T.RepeatWrapping
  return new T.ShaderMaterial({
    side: T.DoubleSide,
    uniforms: {
      walnut: { value: wood }, monitor: { value: home }, concrete: { value: stone },
      lamp: { value: 1 }, weather: { value: 0 }, height: { value: 0 },
      study: { value: false }, photo: { value: null }, secondPrint: { value: false },
    },
    vertexShader: `
      attribute vec3 albedo;
      attribute vec4 finish;
      varying vec3 color, pos, world, n;
      varying vec4 surface;
      void main() {
        color = albedo;
        surface = finish;
        pos = position;
        world = (modelMatrix * vec4(position, 1.)).xyz;
        n = mat3(modelMatrix) * normal;
        gl_Position = projectionMatrix * viewMatrix * vec4(world, 1.);
      }`,
    fragmentShader: `
      uniform sampler2D walnut, monitor, concrete, photo;
      uniform float lamp, height;
      uniform int weather;
      uniform bool study, secondPrint;
      varying vec3 color, pos, world, n;
      varying vec4 surface;

      float lobe(vec3 r, vec3 dir, float falloff) {
        return pow(max(0., dot(r, normalize(dir))), falloff);
      }
      void main() {
        int kind = int(surface.w + .5);
        vec3 base = color;
        float rough = surface.x / 255.;
        float metal = surface.y / 255.;
        float emission = surface.z / 64.;
        vec3 N = normalize(n);
        vec3 V = normalize(cameraPosition - world);
        if (dot(N,V) < 0.) N = -N;
        if (kind == 1) {
          vec2 grain = vec2(pos.x / 16.7 + .5, .5 - pos.z / 7.9 + pos.y * .72);
          vec3 oak = texture2D(walnut, grain).rgb;
          base = oak * vec3(.71, .545, .455);
        } else if (kind == 2) {
          vec2 uv = vec2(.5 + pos.x / 6.68, .5 + (pos.y - 3.29) / 3.7575);
          gl_FragColor = vec4(texture2D(monitor, uv).rgb * .845 + .026, 1.);
          return;
        } else if (kind == 3) {
          vec2 p = pos.xz;
          vec2 uv = secondPrint
            ? vec2(dot(p, vec2(.565332, -.099683)) + 2.620666, dot(p, vec2(-.14766, -.837422)) + .906645)
            : vec2(dot(p, vec2(.565332, .099683)) + 2.694825, dot(p, vec2(.14766, -.837422)) + 1.134956);
          base = texture2D(photo, uv).rgb;
        } else if (kind == 4) {
          base = mix(vec3(.28), vec3(1., .955, .844), lamp);
          emission = lamp * 1.45;
        } else if (kind == 5) {
          float mottling = texture2D(concrete, pos.xz * .076).r;
          float spill = exp(-.012 * dot(pos.xz, pos.xz));
          vec3 tint = weather == 2 ? vec3(.64,.52,.45) : vec3(.31,.355,.47);
          vec3 light = tint * (.42 + .52 * spill) + lamp * vec3(.25,.09,.015) * exp(-.044 * dot(pos.xz-vec2(6.,0.),pos.xz-vec2(6.,0.)));
          gl_FragColor = vec4(light * (.38 + mottling * .77), 1.);
          return;
        }
        // Broad softbox reflections in the brass and a warm task light at right.
        vec3 L = vec3(5.99, 2.8 - height, -1.95) - world;
        float bulb = study ? 0. : lamp * 1.32 / (1. + dot(L,L) * .21);
        vec3 key = normalize(vec3(-.54,.85,.5));
        vec3 rim = normalize(vec3(.15,.68,-.98));
        vec3 ambient = study ? vec3(.48,.48,.5) : vec3(.39,.38,.425);
        vec3 fill = ambient + vec3(.44,.405,.395) * max(0., dot(N,key))
                           + vec3(.135,.21,.33) * max(0., dot(N,rim))
                           + vec3(.14,.138,.139) * max(0., dot(N,V));
        fill += vec3(.98,.60,.23) * bulb * max(0., dot(normalize(L),N));
        if (!study && weather == 2) fill += vec3(.19,.118,.047);
        vec3 reflection = reflect(-V,N);
        float shininess = mix(130.,6.,rough);
        float specular = lobe(reflection,key,shininess) + .84*lobe(reflection,rim,shininess)
                       + .81*lobe(reflection,vec3(.87,.4,.36),shininess)
                       + bulb*lobe(reflection,L,shininess*.38);
        float edge = pow(1.-max(dot(N,V),0.),4.);
        float strip = smoothstep(.43,1., abs(sin(reflection.x*3.9+reflection.z*1.95)));
        vec3 polished = base * (.25 + .37 * (reflection.y+.55) + strip*.25 + .25*abs(reflection.z));
        polished += base * .16 * max(0., N.y);
        vec3 shaded = mix(base*fill,polished,metal);
        shaded += mix(vec3(.155,.153,.173),base*.80+.27,metal)*specular*pow(1.-rough,1.45);
        shaded += vec3(.16,.2,.28)*edge*(1.-rough);
        if (study) {
          // Fine roughness and a cool rim keep the black finishes legible.
          float grain = fract(52.982 * fract(dot(gl_FragCoord.xy, vec2(.06711, .005837)))) - .5;
          float dark = 1. - smoothstep(.05,.38,max(max(base.r,base.g),base.b));
          shaded += vec3(.07,.087,.11) * dark * (.18 + .47*max(0.,dot(N,key)) + edge);
          shaded += grain * (.012 + rough * .034);
        }
        if (kind == 1) shaded = shaded * vec3(.86,.78,.72) + vec3(.016,.020,.047)*(.5+.5*N.y);
        vec3 lit = mix(shaded,base*min(1.17,.84+emission*.15),min(1.,emission));
        gl_FragColor = vec4(lit,1.);
      }`
  })
}

// Equirectangular sector of the rendered Minato skyline, behind the actual
// curtain wall. The camera may move independently of the window and mullions.
export function city(scene, sky) {
  const material = new T.ShaderMaterial({
    uniforms: {
      sky: { value: sky }, weather: { value: 0 }, time: { value: 0 },
      profile: { value: null }, road: { value: null }, driving: { value: false },
    },
    depthWrite: false,
    vertexShader: `
      varying vec3 ray;
      void main() {
        ray = vec3(position.x / projectionMatrix[0][0],position.y / projectionMatrix[1][1],-1.) * mat3(viewMatrix);
        gl_Position = vec4(position.xy,1.,1.);
      }`,
    fragmentShader: `
      uniform sampler2D sky, profile, road;
      uniform bool driving;
      uniform float time;
      uniform int weather;
      varying vec3 ray;

      vec3 expressway(vec3 col, vec2 pixel) {
        if (!driving || pixel.y < 1040. || pixel.y > 1448.) return col;
        float x = pixel.x*.25;
        int i = int(x);
        if (i < 0 || i+1 >= textureSize(profile,0).x) return col;
        vec4 path = mix(texelFetch(profile,ivec2(i,0),0),
                        texelFetch(profile,ivec2(i+1,0),0),fract(x));
        float lane = (pixel.y-path.y)*path.z+7.6;
        // Average over the screen pixel so subpixel headlights don't
        // sparkle in and out as they cross a narrow phone viewport.
        vec2 st = vec2(path.x,(lane+12.)*.05);
        vec2 dx = dFdx(st)*.25, dy = dFdy(st)*.25;
        if (lane < -10.-path.w || lane > 7.5) return col;
        float coverage = smoothstep(-10.,-9.4,lane+path.w)*(1.-smoothstep(6.9,7.5,lane));
        vec3 asphalt = .25*(texture2D(road,st-dx-dy).rgb + texture2D(road,st+dx-dy).rgb +
                            texture2D(road,st-dx+dy).rgb + texture2D(road,st+dx+dy).rgb);
        if (path.w>0. && lane < -9.5) {
          vec3 above = textureLod(sky,vec2(pixel.x/3460.,1.-(pixel.y-6.)/1730.),0.).rgb;
          asphalt = mix(above,asphalt,smoothstep(-10.,-9.5,lane));
        }
        return mix(col,asphalt,coverage);
      }

      vec3 tokyoTower(vec3 col, vec2 pixel) {
        vec2 q = pixel - vec2(552.7,384.);
        if (abs(q.x)>77. || q.y < -24. || q.y > 572.) return col;
        // Follow the warm lattice and the two observation decks, leaving
        // the skyline visible through the spaces between the beams.
        float width = q.y<160. ? 6.+.047*q.y : 25.+.24*max(0.,q.y-400.);
        if (abs(q.y-177.)<20.) width = 29.;
        if (abs(q.y-389.)<19.) width = 50.;
        float lit = (1.-smoothstep(width,width+3.,abs(q.x))) *
          smoothstep(.34,.77,col.r) * smoothstep(.02,.18,col.r-col.b);
        float wave = .5+.5*cos(.68*time+.014*q.y);
        col *= 1.+lit*(wave-.5)*vec3(.11,.23,.19);
        float beacon = pow(.5+.5*cos(1.69*time),6.);
        float r = dot(q,q);
        col += vec3(1.,.42,.24)*beacon*(.42*exp(-.04*r)+.14*exp(-.0045*r));
        return col;
      }
      void main() {
        vec3 d = normalize(ray);
        vec3 p = normalize(d * 64. + cameraPosition - vec3(3.2,6.1,19.2));
        vec2 uv = vec2(.5 + atan(p.x,-p.z)/1.82,(asin(p.y)+.62)/.91);
        // The two bridge ends in the panorama are 52 pixels apart in
        // height. Align them in the west view without repeating the tower.
        vec2 pixel = vec2(uv.x,1.-uv.y)*vec2(3460.,1730.);
        if (uv.x < 0.) {
          pixel.x += 3460.;
          pixel.y -= 52.*smoothstep(500.,1000.,pixel.y);
        }
        float x = 3460.-abs(3460.-pixel.x);
        if (x < 40.) x = mix(20.+x*x/80.,x,smoothstep(17.,26.,abs(pixel.y-1131.)));
        if (x > 3420.) x = mix(3440.-(3460.-x)*(3460.-x)/80.,x,smoothstep(17.,26.,abs(pixel.y-1079.)));
        vec3 col = texture2D(sky,vec2(x/3460.,1.-pixel.y/1730.)).rgb;
        if (uv.x<0. && uv.x>-.002) {
          vec3 start = texture2D(sky,vec2((3460.-x)/3460.,uv.y)).rgb;
          col = mix(start,col,smoothstep(0.,.002,-uv.x));
        }
        col = tokyoTower(col,pixel);
        col = expressway(col,pixel);
        col = mix(col,vec3(.009,.025,.052),max(smoothstep(.915,1.03,uv.y),1.-smoothstep(-.05,.058,uv.y)));
        if (weather == 1) col *= vec3(.73,.85,1.);
        if (weather == 2) {
          float dusk = smoothstep(.14,.82,uv.y);
          col = col * vec3(1.21,.94,.83) + vec3(.34,.18,.084)*dusk;
        }
        gl_FragColor = vec4(col,1.);
      }`
  })
  sky.wrapS = T.MirroredRepeatWrapping
  const outside = new T.Mesh(new T.PlaneGeometry(2,2),material)
  outside.frustumCulled = false
  outside.renderOrder = -10
  outside.layers.enable(windowLayer)
  scene.add(outside)
  return material.uniforms
}

// Contact shading follows each object's footprint through changes in height
// or collection. No second shadow-map pass is needed on mobile.
export function contact(parent, x, y, z, w, d, angle = 0, alpha = .78) {
  const shadow = new T.Mesh(new T.PlaneGeometry(w,d), new T.MeshBasicMaterial({
    map: fade, color: 0x110e16, transparent: true, depthWrite: false, opacity: alpha,
  }))
  shadow.rotation.set(-Math.PI/2, angle, 0, 'YXZ')
  shadow.position.set(x,y,z)
  shadow.layers.enable(windowLayer)
  parent.add(shadow)
  return shadow
}

export function readout() {
  const numbers = ['108 cm','74 cm'].map(text => texture(256,64,c=>{
    c.fillStyle='#cde7ff'
    c.font='bold 45px monospace'
    c.textAlign='center'
    c.fillText(text,128,47)
  }))
  const mat = new T.MeshBasicMaterial({ map: numbers[0], transparent: true })
  const mesh = new T.Mesh(new T.PlaneGeometry(.93,.245),mat)
  mesh.position.set(5.36,-.62,4.008)
  return { mesh, set(standing) { mat.map = numbers[standing ? 0 : 1] } }
}

export function rainfall(scene) {
  const bottom = floorY - 1.2, span = ceilingY + 1.2 - bottom
  const rand=random(), coords=new Float32Array(Math.round(1800 * span / 31)*6)
  const geo=new T.BufferGeometry()
  for(let i=0;i<coords.length;i+=6){
    coords[i]=rand()*64-32
    coords[i+1]=rand()*span+bottom
    coords[i+2]=coords[i+5]=-6.6-rand()*5
  }
  geo.setAttribute('position',new T.BufferAttribute(coords,3))
  const lines=new T.LineSegments(geo,new T.LineBasicMaterial({
    color:0xcee9ff,transparent:true,opacity:.26,depthWrite:false,
  }))
  lines.frustumCulled=false
  lines.layers.enable(windowLayer)
  // Rain belongs behind the mullions even when a drop intersects the frame.
  lines.onBeforeRender = renderer => renderer.getContext().depthRange(1,1)
  lines.onAfterRender = (renderer, scene, camera) => {
    if (!camera.layers.isEnabled(windowLayer)) renderer.getContext().depthRange(0,1)
  }
  scene.add(lines)
  return (dt,wet)=>{
    lines.visible=wet
    if(!wet)return
    for(let i=0;i<coords.length;i+=6){
      const d=dt*(8+i%7)
      coords[i+1]-=d;coords[i]-=d*.135
      if(coords[i+1]<bottom){coords[i+1]+=span;coords[i]=rand()*64-32}
      const len=.10+.033*(i%11)
      coords[i+3]=coords[i]-.135*len;coords[i+4]=coords[i+1]-len
    }
    geo.attributes.position.needsUpdate=true
  }
}
