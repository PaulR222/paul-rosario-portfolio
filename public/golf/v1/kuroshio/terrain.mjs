import * as T from '../vendor/three.module.min.js';
import {ground,hole} from '../course.mjs';
import {sat,mix} from './geometry.mjs';

const {abs,min,max,sin,cos,hypot}=Math;
export function shadeHeadland(shader,uniforms){
  const lava=hole.feature==='caldera';
  const dunes=hole.feature==='dunes';
  const terraces=hole.feature==='terraces';
  Object.assign(shader.uniforms,uniforms);
  // The original turf shader handles fringe, contour overlays and moving shadows.
  // Cut out the wet cells before the water pass. Rock outcrops are part of the
  // actual slope, not extra collision obstacles hidden under the grass.
  shader.vertexShader='varying float turfSlope;\n'+shader.vertexShader.replace('groundPoint=position;','groundPoint=position; turfSlope=abs(normal.y);');
  shader.fragmentShader=`
    varying float turfSlope;
    uniform sampler2D coast,noiseMap;
    uniform float tide;
  `+shader.fragmentShader.replace('vec4 lo=texture2D(map,vMapUv);',`
    vec4 coastData=texture2D(coast,vMapUv);
    if(coastData.a>=.5&&groundPoint.y<.0025)discard;
    vec4 lo=texture2D(map,vMapUv);
  `).replace('vec2 contact=(groundPoint.xz-playerContact)*12.8016;',`
    vec3 marbling=texture2D(noiseMap,metres*.019).rgb;
    vec3 fleck=texture2D(noiseMap,metres*.17).rgb;
    float brush=smoothstep(.33,.7,marbling.g+.09*(fleck.b-.5));
    float bank=1.-smoothstep(1.,8.,coastData.g*32.);
    float drop=1.-smoothstep(.72,.959,turfSlope+.038*(fleck.g-.5));
    float basalt=clamp(max(drop,bank*(1.-smoothstep(.08,.44,groundPoint.y))),0.,1.);
    basalt*=clamp(hi.r+lo.a+min(1.,bank*2.9)*(lo.g+lo.b+hi.g),0.,1.);
    float rough=hi.r+.32*lo.a;
    vec3 dry=vec3(.383,.28,.095)*(.58+.74*fleck.r);
    diffuseColor.rgb=mix(diffuseColor.rgb,dry,rough*brush*${dunes?'.92':'.45'});
    diffuseColor.rgb*=vec3(.97,1.03,.97);
    diffuseColor.rgb*=1.+(marbling.r-.5)*.135;
    vec2 faceCoord=vec2(metres.x+metres.y*.68,groundPoint.y*12.8)+.63*(marbling.gr-.5);
    vec3 cliff=texture2D(noiseMap,faceCoord*vec2(.063,.13)).rgb;
    float vein=smoothstep(.37,.69,cliff.g+.08*sin(faceCoord.y*5.+marbling.b*3.));
    vec3 rock=mix(vec3(.037,.034,.048),vec3(.225,.193,.161),vein);
    float joints=texture2D(noiseMap,vec2(faceCoord.x*.192,faceCoord.y*.027)).a;
    rock*=.65+.48*smoothstep(.0,.37,joints)+.18*fleck.b;
    diffuseColor.rgb=mix(diffuseColor.rgb,rock*(.64+.69*fleck.b),basalt);
    diffuseColor.rgb*=mix(vec3(1.),vec3(1.2,1.13,1.03),hi.a);
    ${terraces?`
      float farm=rough*smoothstep(.43,.89,groundPoint.y)*(1.-smoothstep(.1,1.7,max(extra.x,extra.y)));
      float tread=fract((groundPoint.y*14.+1.28)/2.55);
      float barley=sin(metres.y*1.61+.36*metres.x);
      float edge=1.-smoothstep(.32,.48,abs(tread-.5));
      vec3 rice=mix(vec3(.236,.35,.061),vec3(.531,.455,.119),.4+.26*barley+.33*marbling.g);
      vec3 ledge=mix(vec3(.14,.173,.046),rice,edge);
      diffuseColor.rgb=mix(diffuseColor.rgb,ledge*(.8+.42*fleck.b),farm*(1.-.73*drop));`:''}
    ${lava?`
      float scoria=clamp(hi.r+lo.a*.95+hi.a+basalt,0.,1.);
      diffuseColor.rgb=mix(diffuseColor.rgb,rock*.57,scoria);
      diffuseColor.rgb+=vec3(.46,.042,.002)*bank*bank;`:''}
    vec2 contact=(groundPoint.xz-playerContact)*12.8016;
  `);
}

// Continue the exact border vertices, then roll the outer land down to the sea.
// Surfaces beyond the play boundary are scenery only.
const inland=['lake','forest','terraces','falls','ash'].includes(hole.feature);
const ease=t=>sat(t)**2*(3-2*sat(t));
export function outerHeight(x,z){
  const dx=max(0,abs(x)-hole.width*.5),dz=max(0,abs(z)-hole.length*.5);
  const d=hypot(dx,dz),edge=ground(hole,x,z);
  const swell=.32+.311*sin(x*.44+z*.46)+.136*cos(z*1.1+x*.62)+.074*sin(x*2.7-z*1.3);
  const hill=edge<.002?-.05:edge+min(d*.53,1)*swell;
  if(inland){
    const rise=.67+.41*sin(.67*z+.37*x)+.38*cos(.73*x-.16*z);
    let plateau=.81+.84*rise+swell;
    if(hole.feature==='terraces')plateau+=1.06-.063*z;
    if(hole.feature==='falls'||hole.number===16){
      const shift=sin(.62*dx)*.58+sin(.33*dx)*.79;
      const stream=z+shift;
      const upper=abs(stream+(x>0?8.82:10.42));
      const lower=hole.feature==='falls'?abs(stream-4.61):Infinity;
      plateau=mix(-.047,plateau,ease((min(upper,lower)-.68)/2.37));
    }
    return mix(hill,plateau,ease(d/3.26));
  }
  const wash=sat((d-3.4+3*swell)/5.4);
  return mix(hill,-.35,wash*wash);
}

export function apron(scene,material){
  const W=hole.width/2,L=hole.length/2;
  const pos=[],uv=[],ids=[];
  for(const [axis,s,extent,len] of [[0,1,W,L],[0,-1,W,L],[1,1,L,W],[1,-1,L,W]]){
    const n=(axis?hole.elevationWidth:hole.elevationHeight)-1,base=pos.length/3;
    const rows=inland?39:26;
    for(let row=0;row<=rows;row++)for(let j=0;j<=n;j++){
      const d=.15*row+.021*row**2,p=(2*j/n-1)*(len+d);
      const x=axis?p:s*(extent+d),z=axis?s*(extent+d):p;
      pos.push(x,row?outerHeight(x,z):ground(hole,x,z),z);
      uv.push(x/(2*W)+.5,.5-z/(2*L));
      const id=base+row*(n+1)+j;
      if(row&&j){
        if((axis?-s:s)>0)ids.push(id,id-1,id-n-2,id,id-n-2,id-n-1);
        else ids.push(id,id-n-2,id-1,id,id-n-1,id-n-2);
      }
    }
  }
  const geometry=new T.BufferGeometry();
  geometry.setAttribute('position',new T.Float32BufferAttribute(pos,3));
  geometry.setAttribute('uv',new T.Float32BufferAttribute(uv,2));
  geometry.setIndex(ids);geometry.computeVertexNormals();
  const land=new T.Mesh(geometry,material);land.name='Outer coast';land.receiveShadow=true;
  scene.add(land);
}
