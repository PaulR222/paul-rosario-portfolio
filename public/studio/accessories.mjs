import * as T from '../golf/v1/vendor/three.module.min.js'
import { coasterHeight } from './layout.mjs'

export const lampCenter = new T.Vector3(6.86,1.27,-2.36)

// Use the same vertex palette as the exported models. Each accessory has
// one mesh for rendering, picking and inspection.
function assemble(parts) {
  const position = [], normal = [], uv = [], albedo = [], finish = [], index = []
  for (const [part, rgb, material] of parts) {
    const start = position.length / 3
    const {attributes, index: triangles} = part
    position.push(...attributes.position.array)
    normal.push(...attributes.normal.array)
    uv.push(...attributes.uv.array)
    for (let i=0; i<attributes.position.count; i++) {
      albedo.push(...rgb)
      finish.push(...material)
    }
    for (const i of triangles.array) index.push(start+i)
  }
  const mesh = new T.BufferGeometry()
  mesh.setAttribute('position',new T.Float32BufferAttribute(position,3))
  mesh.setAttribute('normal',new T.Float32BufferAttribute(normal,3))
  mesh.setAttribute('uv',new T.Float32BufferAttribute(uv,2))
  mesh.setAttribute('albedo',new T.Uint8BufferAttribute(albedo,3,true))
  mesh.setAttribute('finish',new T.Uint8BufferAttribute(finish,4))
  mesh.setIndex(index)
  mesh.computeBoundingBox()
  mesh.computeBoundingSphere()
  return mesh
}

function turned(profile) {
  return new T.LatheGeometry(profile.map(([r,y])=>new T.Vector2(r,y)),48)
}

// The handle shifts the mug's bounding box. Align the coaster with the
// circular foot in the original mesh, including its 0.003-unit clearance.
export function coffeeCoaster() {
  const h = coasterHeight + .003
  const cork = turned([
    [0,0],[.75,0],[.78,.012],[.79,.028],[.79,h-.012],[.78,h+.01],
    [.764,h+.02],[.715,h+.02],[.70,h+.012],[.69,h],[.66,h],[0,h],
  ])
  return assemble([[cork,[162,117,72],[222,0,0,7]]]).translate(4.2,-coasterHeight,-.5)
}

// A 32:9 panel bent along a circular arc. Both 16:9 views use the same
// radius and meet at the middle of the glass, without a center bezel.
function ultrawide() {
  const width = 12, height = width*9/32, radius = 9.6
  const x = -.32, y = 3.31, z = -2.68
  function curve(part) {
    const {position,normal} = part.attributes
    for (let i=0; i<position.count; i++) {
      const angle = position.getX(i)/radius
      const s = Math.sin(angle), c = Math.cos(angle)
      const r = radius-position.getZ(i)
      const nx = normal.getX(i), nz = normal.getZ(i)
      position.setXYZ(i,x+r*s,y+position.getY(i),z+radius-r*c)
      normal.setXYZ(i,nx*c-nz*s,normal.getY(i),nx*s+nz*c)
    }
    return part
  }
  const shell = [21,23,27], graphite = [47,51,57], satin = [99,116,0,0]
  const parts = []
  for (const [w,h,d,dy,dz,color] of [
    [width+.16,height+.22,.16,-.03,-.11,graphite],
    [width+.13,height+.19,.04,-.03,-.03,shell],
    [width-.38,height-.2,.19,0,-.26,shell],
    [width+.08,.095,.034,-height/2-.078,-.012,graphite],
  ]) {
    parts.push([curve(new T.BoxGeometry(w,h,d,128).translate(0,dy,dz)),color,satin])
  }
  for (const side of [-1,1]) {
    const panel = new T.PlaneGeometry(width/2,height,64).translate(side*width/4,0,0)
    parts.push([curve(panel),[255,255,255],[0,0,0,side===-1 ? 2 : 3]])
  }
  const led = new T.BoxGeometry(.12,.016,.012).translate(width/2-.26,-height/2-.08,.009)
  parts.push([curve(led),[156,215,245],[64,0,80,0]])

  // A rear-edge clamp and hinged arm keep the desktop clear.
  const mount = new T.Vector3(-2.22,0,-3.69)
  function box(w,h,d,cx,cy,cz,color=shell) {
    parts.push([new T.BoxGeometry(w,h,d).translate(cx,cy,cz),color,satin])
  }
  function joint(cx,cy,cz,r,h) {
    parts.push([new T.CylinderGeometry(r,r,h,32).translate(cx,cy,cz),graphite,satin])
  }
  box(.72,.09,.59,mount.x,.045,mount.z)
  box(.65,.53,.075,mount.x,-.18,-3.99)
  box(.65,.07,.45,mount.x,-.445,-3.8)
  joint(mount.x,.16,mount.z,.25,.17)
  joint(mount.x,1.13,mount.z,.138,1.92)
  joint(mount.x,1.99,mount.z,.207,.52)
  const start = new T.Vector3(mount.x,1.99,mount.z)
  const end = new T.Vector3(x,y,z-.68)
  const link = end.clone().sub(start)
  const arm = new T.BoxGeometry(link.length(),.3,.24)
  arm.applyQuaternion(new T.Quaternion().setFromUnitVectors(new T.Vector3(1,0,0),link.normalize()))
  arm.translate((start.x+end.x)/2,(start.y+end.y)/2,(start.z+end.z)/2)
  parts.push([arm,shell,satin])
  joint(x,y,z-.68,.21,.4)
  box(.42,.38,.34,x,y,z-.49,graphite)
  box(1.15,1.15,.14,x,y,z-.39)
  const display = assemble(parts)
  display.userData.mount = mount
  return display
}

// Slice the crystal with inclined planes. Sampling each section more
// finely than the facets leaves room for chipped edges and mineral ridges.
function crystal() {
  const sides = 96, levels = 64
  const planes = [
    // normal angle, distance, taper, height where the cut begins
    [0,.77,.06,.4],[.76,.86,.09,.9],[1.42,.83,.14,1.2],
    [2.09,.78,.07,1.1],[2.8,.83,.12,1],[3.64,.74,.06,.88],
    [4.36,.79,.04,1.5],[5.22,.81,.02,.6],[5.83,.78,.1,1.6],
    [.48,.76,.58,1.61],[1.23,.78,.46,1.35],[2.7,.76,.55,1.78],
    [3.7,.72,.52,2.05],[4.8,.76,.34,1.91],[5.85,.79,.5,1.85],
  ]
  const rock = new T.PlaneGeometry(1,1,sides,levels)
  const {position} = rock.attributes
  for (let i=0; i<=sides; i++) {
    const angle = i*2*Math.PI/sides, x = Math.sin(angle), z = Math.cos(angle)
    for (let j=0; j<=levels; j++) {
      const t = j/levels, h = .27 + 2.37*t
      let radius = .95
      for (const [a,d,slope,start] of planes) {
        const dot = Math.cos(angle-a)
        if (dot>0) radius = Math.min(radius,(d-slope*Math.max(0,h-start))/dot)
      }
      const crown = Math.min(1,(1-t)*12)
      const edge = Math.sin(13*angle + h*3) + .7*Math.cos(21*angle - h*5)
      const chips = Math.sin(42*angle+h*27) * Math.cos(7*angle-h*18)
      const r = crown*(radius + .016*edge + .009*chips - .055*Math.max(0,1-t*9))
      const u = x*r, v = z*r
      const rise = -.37*u + .19*v + .05*Math.sin(13*u+4*v) + .035*Math.sin(19*v)
      position.setXYZ(j*(sides+1)+i,u-.16*t*t,h+t*t*rise,v-.04*t)
    }
  }
  rock.computeVertexNormals()
  const {normal} = rock.attributes
  for (let j=0; j<=levels; j++) {
    const first = j*(sides+1), last = first+sides
    const n = new T.Vector3().fromBufferAttribute(normal,first)
    n.add(new T.Vector3().fromBufferAttribute(normal,last)).normalize()
    normal.setXYZ(first,n.x,n.y,n.z)
    normal.copyAt(last,normal,first)
  }
  return rock
}

function saltLamp() {
  const foot = turned([
    [0,0],[.76,0],[.78,.018],[.78,.042],[.86,.044],[.897,.063],[.914,.092],
    [.914,.112],[.89,.124],[.89,.14],[.915,.154],[.92,.225],[.915,.249],
    [.89,.278],[.86,.29],[0,.29],
  ])
  return assemble([
    [foot,[91,48,32],[105,0,0,6]],
    [crystal(),[255,160,125],[190,0,0,4]],
  ]).translate(lampCenter.x,0,lampCenter.z)
}

export function accessories() {
  return {lamp:saltLamp(), display:ultrawide()}
}
