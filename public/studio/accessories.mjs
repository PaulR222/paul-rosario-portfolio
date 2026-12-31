import * as T from '../golf/v1/vendor/three.module.min.js'
import { coasterHeight } from './layout.mjs'

export const lampCenter = new T.Vector3(6.63,1.27,-2.36)

// Use the same vertex palette as the exported models. Each accessory has
// one mesh for rendering, picking and (for the flags) inspection.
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

function flag(x,z,american) {
  const pole = turned([
    [0,0],[.41,0],[.44,.025],[.44,.065],[.43,.08],[.36,.1],[.35,.13],
    [.32,.15],[.14,.17],[.11,.2],[.087,.27],[.083,.34],[.04,.36],
    [.035,3.49],[.067,3.5],[.067,3.54],[.045,3.56],
  ])
  const finial = new T.SphereGeometry(.085,24,16).translate(0,3.62,0)
  const height = 1.08, width = height * (american ? 1.9 : 1.5)
  const cloth = new T.PlaneGeometry(width,height,48,16)
  const {position,uv} = cloth.attributes
  for (let i=0; i<position.count; i++) {
    const u = uv.getX(i), v = uv.getY(i)
    const wave = 8*u + .55*v + (american ? 0 : .7)
    position.setXYZ(i,.025 + u*width*.96,
      3.46 - (1-v)*height - .19*u*u + .04*u*Math.sin(wave),
      .14*Math.sin(wave)*Math.sqrt(u) + .035*u*Math.cos(15*u-2*v))
    // The two designs occupy the upper and lower halves of one map.
    uv.setY(i, (v + (american ? 1 : 0))*.5)
  }
  cloth.computeVertexNormals()
  const steel = [188,198,211], brushed = [94,218,0,0]
  const mesh = assemble([
    [pole,steel,brushed], [finial,steel,brushed],
    [cloth,[255,255,255],[220,0,0,3]],
  ])
  mesh.rotateY(.26).translate(x,0,z)
  mesh.userData.pole = new T.Vector3(x,0,z)
  return mesh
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
  return {lamp:saltLamp(), usa:flag(-7.81,-2.82,true), japan:flag(-5.52,-2.82,false)}
}
