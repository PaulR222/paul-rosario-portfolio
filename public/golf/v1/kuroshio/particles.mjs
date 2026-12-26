import * as T from '../vendor/three.module.min.js';
import {seedRandom} from './pines.mjs';

// One draw per effect. Sources specify the center, horizontal spread, rise
// (negative for falling petals) and particle count in scene units.
export function particles(scene,uniforms,kind,sources){
  if(!sources.length)return;
  const random=seedRandom(807+kind.length);
  const vertices=[],attrs=[];
  for(const [x,y,z,riseRadius,rise,count] of sources){
    for(let i=0;i<count;i++){
      const a=random()*Math.PI*2,r=riseRadius*Math.sqrt(random());
      vertices.push(x+r*Math.cos(a),y,z+r*Math.sin(a));
      attrs.push(random(),random(),random(),rise*(.7+.54*random()));
    }
  }
  const g=new T.BufferGeometry();
  g.setAttribute('position',new T.Float32BufferAttribute(vertices,3));
  g.setAttribute('drift',new T.Float32BufferAttribute(attrs,4));
  const vapor=kind==='smoke'||kind==='mist';
  const material=new T.ShaderMaterial({
    uniforms,transparent:true,depthWrite:false,
    blending:kind==='ember'?T.AdditiveBlending:T.NormalBlending,
    defines:{[kind.toUpperCase()]:1},
    vertexShader:`
      uniform float tide,frameHeight;
      uniform vec2 gust;
      attribute vec4 drift;
      varying float opacity,spin,phase;
      void main(){
        float life=.12+.063*drift.y;
        #ifdef EMBER
          life=.3+.22*drift.y;
        #endif
        #ifdef MIST
          life=.29+.16*drift.y;
        #endif
        phase=fract(drift.x+tide*life);
        spin=drift.z*53.+tide*(.3+drift.y);
        vec3 p=position;
        float growth=abs(drift.w);
        p.y+=drift.w*phase;
        vec2 eddy=vec2(sin(spin*2.+phase*9.),cos(spin*2.1+phase*8.));
        p.xz+=growth*phase*(gust*(.055+.19*phase)+eddy*.046);
        opacity=sin(phase*3.14159);
        float radius;
        #ifdef PETAL
          radius=.003+.003*drift.z;
          p.xz+=gust*phase*growth*.66;
        #elif defined(EMBER)
          radius=.024+.028*drift.z;
        #else
          radius=(.21+.42*phase)*growth;
          opacity*=.083;
        #endif
        vec4 eye=modelViewMatrix*vec4(p,1.);
        gl_Position=projectionMatrix*eye;
        if(isOrthographic)gl_Position.z=gl_Position.w*2.;
        gl_PointSize=clamp(frameHeight*radius*projectionMatrix[1][1]*.5/max(-eye.z,.1),1.,192.);
      }`,
    fragmentShader:`
      varying float opacity,spin,phase;
      uniform sampler2D noiseMap;
      void main(){
        vec2 uv=2.*gl_PointCoord-1.;
        float alpha=opacity;
        vec3 color;
        #ifdef PETAL
          float c=cos(spin),s=sin(spin);
          uv=mat2(c,s,-s,c)*uv;
          uv.x/=max(.26,abs(cos(spin*1.7)));
          color=vec3(1.26,.62+.29*c,.76+.13*c);
          alpha*=1.-smoothstep(.54,1.,length(uv));
        #elif defined(EMBER)
          color=mix(vec3(2.7,1.28,.27),vec3(.97,.07,.004),phase);
          float d=length(uv*vec2(1.7,.96));
          alpha*=.86*(1.-smoothstep(.02,.23,d))+.48*(1.-smoothstep(0.,1.,d));
        #else
          float clouds=texture2D(noiseMap,uv*.16+vec2(spin*.074,phase*.21)).g;
          alpha*=(1.-smoothstep(.0,1.,length(uv)))*smoothstep(.21,.66,clouds);
          #ifdef MIST
            color=vec3(1.);
          #else
            color=mix(vec3(1.23,.16,.022),vec3(.19,.127,.139),smoothstep(0.,.68,phase));
          #endif
        #endif
        gl_FragColor=vec4(color,alpha);
        #include <tonemapping_fragment>
        #include <colorspace_fragment>
      }`,
  });
  const cloud=new T.Points(g,material);
  cloud.frustumCulled=false;
  cloud.renderOrder=vapor?4:5;
  cloud.name=kind;
  scene.add(cloud);
}

// Ball impact. The droplet fan and the rings on the water use the same
// origin and game clock, including accelerated shot playback.
export function splash(scene,uniforms,impact,lava){
  const random=seedRandom(601);
  const data=[];
  for(let i=0;i<104;i++){
    const a=random()*Math.PI*2,speed=.049+.232*random();
    data.push(speed*Math.cos(a),.23+random()*.72,speed*Math.sin(a));
  }
  const g=new T.BufferGeometry();
  g.setAttribute('position',new T.Float32BufferAttribute(data,3));
  const m=new T.ShaderMaterial({
    uniforms:{...uniforms,impact},transparent:true,depthWrite:false,
    blending:lava?T.AdditiveBlending:T.NormalBlending,
    vertexShader:`
      uniform vec3 impact;
      uniform float frameHeight,tide;
      varying float strength;
      void main(){
        float elapsed=tide-impact.z;
        float t=max(0.,elapsed);
        vec3 p=vec3(impact.x,.008,impact.y)+position*t;
        p.y-=1.23*t*t;
        strength=smoothstep(.00,.018,p.y)*(1.-smoothstep(.21,.8,t));
        vec4 eye=modelViewMatrix*vec4(p,1.);
        gl_Position=projectionMatrix*eye;
        if(elapsed<0.||p.y<0.||isOrthographic)gl_Position.z=2.*gl_Position.w;
        gl_PointSize=clamp((.007+.017*position.y)*frameHeight/max(.3,-eye.z),1.,25.);
      }`,
    fragmentShader:`
      varying float strength;
      void main(){
        float d=length(gl_PointCoord-.5)*2.;
        gl_FragColor=vec4(${lava?'2.6,.73,.083':'.76,.953,1.'},strength*(1.-smoothstep(.21,1.,d)));
        #include <tonemapping_fragment>
        #include <colorspace_fragment>
      }`,
  });
  const burst=new T.Points(g,m);
  burst.frustumCulled=false;burst.renderOrder=5;burst.visible=false;
  burst.name='Ball impact';
  scene.add(burst);
  return burst;
}
