import * as T from '../golf/v1/vendor/three.module.min.js'

// The expressway models share a local frame, with +X through the nose,
// Y across the axles and Z up. Each profile is a set of body cross-sections
// [distance from centre, half-width, height] in metres.
const shapes = {
  supra: {
    body: [[-2.26,.74,.88],[-2,.9,.96],[-1.35,.94,.98],[.25,.88,.91],[1.32,.94,.86],[1.96,.86,.73],[2.26,.61,.59]],
    cabin: [[-1.86,.81,.94],[-.83,.68,1.28],[-.14,.65,1.31],[.81,.8,.9]],
    axles: [-1.33,1.26],
  },
  civic: {
    body: [[-2.05,.73,.96],[-1.83,.84,.99],[-1.26,.86,.97],[.87,.85,.91],[1.76,.84,.82],[2.04,.67,.72]],
    cabin: [[-2,.76,.97],[-1.62,.71,1.41],[-.13,.68,1.44],[.89,.8,.9]],
    axles: [-1.31,1.3],
  },
  wrx: {
    body: [[-2.22,.78,.95],[-1.93,.87,1.01],[-1.28,.92,.99],[.88,.88,.98],[1.38,.92,.92],[2.03,.85,.81],[2.22,.74,.74]],
    cabin: [[-1.61,.8,.99],[-.94,.69,1.43],[.02,.68,1.46],[.94,.84,.94]],
    axles: [-1.3,1.3],
  },
}

export function lightPosition(model) {
  const body = shapes[model].body
  return [body[0][0]+.05, body.at(-1)[0]-.04]
}

export function carBody(model) {
  const {body, cabin, axles} = shapes[model]
  const vertices = [], finish = []
  // The last component controls how much of the instance's paint shows
  // through the fixed, cool reflections from the surrounding buildings.
  const paint = [9,14,21,.83], side = [4,8,14,.6], sill = [4,6,10,.33]
  const glass = [17,32,48,0], rubber = [4,7,11,0], trim = [51,68,85,.18]
  const white = [328,320,297,0], red = [340,49,35,0]
  const vertex = (point, color) => {
    vertices.push(...point)
    finish.push(color[0]/255, color[1]/255, color[2]/255, color[3])
  }
  function quad(a,b,c,d,color) {
    for (const point of [a,b,c, a,c,d]) vertex(point,color)
  }
  function panel(x0,x1,w,z0,z1,color) {
    quad([x0,-w,z0],[x0,w,z0],[x1,w,z1],[x1,-w,z1],color)
  }
  function strip(points, index, color) {
    for (let i=1; i<points.length; i++) {
      const a=points[i-1], b=points[i]
      quad(a[index],a[index+1],b[index+1],b[index],color)
    }
  }
  const rear = body[0][0], nose = body.at(-1)[0]
  panel(rear,rear,body[0][1],.17,body[0][2],side)
  panel(nose,nose,body.at(-1)[1],.16,body.at(-1)[2],side)
  panel(nose+.01,nose+.01,.45,.23,.49,rubber)
  panel(rear-.01,rear-.01,.21,.33,.47,trim)
  const wingX = model==='civic' ? -1.83 : -2.08
  const wingZ = model==='civic' ? 1.45 : model==='supra' ? 1.34 : 1.42
  panel(wingX-.15,wingX+.12,.87,wingZ,wingZ+.04,paint)
  panel(wingX-.15,wingX-.15,.87,wingZ-.08,wingZ,side)
  for (const sign of [-1,1]) {
    const shell = body.map(([x,w,z]) => [
      [x,0,z], [x,sign*w*.89,z-.015], [x,sign*w,z-.12],
      [x,sign*w,.34], [x,sign*w*.96,.13],
    ])
    for (const [i,color] of [paint,[36,44,51,.82],side,sill].entries()) strip(shell,i,color)
    const roof = cabin.map(([x,w,z]) => [
      [x,0,z+.02],[x,sign*w,z],[x,sign*(Math.abs(x) > 1.7 ? .8 : .84),.93],
    ])
    strip(roof.slice(0,2),0,[34,48,67,0])
    strip(roof.slice(1,3),0,[24,33,44,.91])
    strip(roof.slice(2),0,[42,60,79,0])
    strip(roof,1,glass)
    const [back,top,front,hood] = cabin
    const pillar = (a,b,w,color) => {
      const [x,y,z]=a, [u,v,h]=b
      quad([x-w,sign*y,z],[x+w,sign*y,z],[u+w,sign*v,h],[u-w,sign*v,h],color)
    }
    pillar(top,back,model==='civic' ? .13 : .085,paint)
    pillar(front,hood,.055,paint)
    const divider = model==='wrx' ? -.35 : -.7
    pillar([divider,.71,top[2]],[divider-.1,.86,.92],.045,rubber)
    if (model!=='civic') pillar([wingX,.68,wingZ],[wingX+.09,.71,.92],.072,paint)

    // Wheel faces are small even close to the window. Keep the rim
    // separate from the tyre so the gold WRX wheels catch the light.
    for (const axle of axles) {
      const rim = model==='wrx' ? [179,137,65,0] : [102,119,136,0]
      for (const [r,y,color] of [[.345,.95,rubber],[.22,.96,rim],[.105,.97,rubber]]) {
        const at = a => [axle+r*Math.cos(a),sign*y,.34+r*Math.sin(a)]
        for (let i=0; i<10; i++) {
          vertex([axle,sign*y,.34],color)
          vertex(at(i*Math.PI/5),color)
          vertex(at((i+1)*Math.PI/5),color)
        }
      }
    }
    const light = (x,u,y,z,h,color) => {
      const a=sign*y, b=sign*.89
      quad([x,a,z],[u,b,z],[u,b,z+h],[x,a,z+h],color)
    }
    light(nose+.015,nose-.34,.39,.46,.25,white)
    if (model==='supra') {
      light(rear-.02,rear-.02,.38,.52,.22,rubber)
      for (const y of [.5,.74]) {
        quad([rear-.04,sign*(y-.09),.56],[rear-.04,sign*(y+.09),.56],
          [rear-.04,sign*(y+.09),.76],[rear-.04,sign*(y-.09),.76],red)
      }
      light(rear-.02,rear+.2,.8,.56,.19,red)
    } else light(rear-.02,rear+.24,.46,.52,model==='civic' ? .42 : .32,red)
  }
  if (model==='wrx') {
    panel(1,1.59,.37,.98,1.15,paint)
    panel(1.59,1.59,.36,.91,1.14,rubber)
  }
  const geometry = new T.BufferGeometry()
  geometry.setAttribute('position',new T.Float32BufferAttribute(vertices,3))
  geometry.setAttribute('finish',new T.Float32BufferAttribute(finish,4))
  return geometry
}
