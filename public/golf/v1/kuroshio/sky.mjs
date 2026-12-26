import * as T from '../vendor/three.module.min.js';
import {hole} from '../course.mjs';
import {Batch,TAU,tint,sat} from './geometry.mjs';
import {seedRandom} from './pines.mjs';

const {sin,cos,pow}=Math;
export function sky(scene,uniforms){
  const crater=hole.feature==='caldera';
  // Moving from the eastern promontory to the last beacon brings warmer skies.
  const dusk=(hole.number-1)/17;
  const dome=new T.Mesh(new T.SphereGeometry(130,48,24),new T.ShaderMaterial({
    side:T.BackSide,depthWrite:false,uniforms:{...uniforms,ash:{value:crater?1:0},dusk:{value:dusk},weather:{value:Math.sin(hole.seed)}},
    vertexShader:`
      varying vec3 direction;
      void main(){
        direction=position;
        gl_Position=projectionMatrix*vec4(mat3(viewMatrix)*position,1.);
      }`,
    fragmentShader:`
      varying vec3 direction;
      uniform float uGold,tide,ash,dusk,weather;
      uniform vec3 sunward;
      uniform vec2 gust;
      uniform sampler2D noiseMap;
      void main(){
        vec3 dir=normalize(direction);
        float h=max(0.,dir.y);
        float sun=max(0.,dot(dir,sunward));
        float glow=pow(sun,6.);
        vec3 horizon=mix(vec3(.69,.83,.92),mix(vec3(1.,.766,.524),vec3(1.,.444,.274),dusk),uGold);
        vec3 zenith=mix(vec3(.028,.27,.64),mix(vec3(.052,.31,.58),vec3(.098,.107,.39),dusk),uGold);
        vec3 day=mix(horizon,zenith,1.-exp(-5.33*h));
        day+=uGold*vec3(.19,.021,.021)*exp(-15.*abs(h-.09));
        day+=uGold*dusk*vec3(.151,.026,.055)*exp(-12.*abs(h-.17));
        vec2 uv=dir.xz/(h+.109)*.104+weather*1.731;
        vec2 breeze=gust*tide*.0017;
        vec3 cover=texture2D(noiseMap,uv-breeze).rgb;
        vec3 curl=texture2D(noiseMap,uv*2.61+cover.rg*.076-breeze*2.28).rgb;
        vec3 detail=texture2D(noiseMap,uv*6.94-breeze*6.44).rgb;
        float body=.64*cover.g+.28*curl.g+.126*detail.g+.03*weather;
        body+=.18*(detail.r-.5)*smoothstep(.012,.25,h);
        float cloud=smoothstep(.488,.627,body+.089*ash)*smoothstep(.015,.16,h);
        float edge=smoothstep(.47,.57,body)*(1.-smoothstep(.57,.63,body));
        vec3 shade=mix(vec3(.53,.676,.84),vec3(.28,.26,.45),uGold*.89);
        vec3 lit=mix(vec3(1.12),mix(vec3(1.16,.925,.741),vec3(1.34,.676,.444),dusk),uGold);
        vec3 billow=mix(lit,shade,smoothstep(.52,.78,body+.14*curl.b-.063));
        billow+=edge*pow(sun,5.)*vec3(.62,.48,.24);
        vec2 high=vec2(uv.x*.67,uv.y*4.9);
        float wisps=smoothstep(.53,.77,texture2D(noiseMap,high-breeze).g)*smoothstep(.10,.30,h);
        vec3 col=mix(day,lit,wisps*.29);
        col=mix(col,billow,cloud*.83);
        col+=vec3(1.,.68,.32)*(.17*glow+.46*pow(sun,92.))*(1.-cloud*.54);
        col+=vec3(1.,.92,.68)*(5.*smoothstep(.99988,.99995,sun)+.64*pow(sun,940.))*(1.-cloud*.79);
        col=mix(col,vec3(.25,.138,.187)+vec3(.59,.09,.021)*exp(-3.8*h)+.16*billow,.68*ash);
        gl_FragColor=vec4(col,1.);
        #include <tonemapping_fragment>
        #include <colorspace_fragment>
      }`,
  }));
  dome.frustumCulled=false;dome.renderOrder=-100;
  scene.add(dome);
  if(!crater)horizon(scene,uniforms);
}

// Multiple ridgelines give a changing silhouette as the player turns toward
// the mainland. The summit and snow line are geometry, visible in reflections.
function horizon(scene,uniforms){
  const ridges=new Batch(),random=seedRandom(hole.seed);
  const yaw=hole.view;
  const distance=hole.feature==='dunes'?104:hole.feature==='forest'?98:88;
  const fx=distance*sin(yaw),fz=-distance*cos(yaw);
  const height=hole.feature==='ash'?21:16.4;
  const snow=tint('#fffce9'),stone=tint('#476582'),haze=tint('#a1bed1');
  const cone=[],palette=[];
  for(let layer=0;layer<=48;layer++){
    const t=layer/48;
    const ring=[],colors=[];
    for(let i=0;i<288;i++){
      const a=TAU*i/288;
      const fold=.54*sin(32*a+.53*sin(70*a)+t*2.5)+.31*cos(62*a-t*4.1)+.23*sin(122*a+t*7);
      const cut=.065*sin(4*a)+.074*cos(a*9)+.043*sin(19*a)+.06*fold;
      const r=1.82+17*t+15*t*t*t+1.44*fold*t*(1-t)+.14*random();
      const y=height*(1-pow(t,.954))+.27*fold+.19*sin(6*a)-.46*random()*t;
      ring.push([fx+r*cos(a),y,fz+r*sin(a)]);
      const light=sat(.48+.39*cos(a+.21)+.35*fold);
      const white=t>.243+cut+.07*random()?0:sat(1-(t-.14)*1.94);
      const c=tint(stone,.62+.49*light).lerp(tint(snow,.49+.89*light),white);
      colors.push(c.lerp(haze,.065+.73*t));
    }
    cone.push(ring);palette.push(colors);
  }
  ridges.bands(cone.reverse(),(r,j)=>palette[48-r][j]);
  for(let k=0;k<3;k++){
    const radius=68-k*16;
    const layers=Array.from({length:7},()=>[]),hues=[];
    const tone=tint(['#889fae','#627f91','#416575'][k]);
    const freq=random()*TAU;
    const seaSide=hole.number===3||hole.number===9?-1:1;
    for(let i=0;i<960;i++){
      const a=i/960*TAU;
      const r=radius+3*cos(6*a+freq)+4*sin(3*a-k);
      const x=sin(a)*r,z=-cos(a)*r;
      const profile=1.64+1.62*sin(4*a+freq)+1.78*cos(8*a-freq)+.85*sin(19*a+k)+.42*cos(41*a+freq)+random()*.4;
      const horizon=['lake','forest','terraces'].includes(hole.feature)?1:0;
      const low=sat(.9-.9*seaSide*sin(a)+.41*horizon-.3*cos(a));
      const y=Math.max(-1.1,(profile+1.7*horizon)*(1.23-.12*k)*low-.76);
      const facet=.8*sin(a*36+freq)+.3*sin(a*122)+.16*cos(a*231);
      for(let j=0;j<layers.length;j++){
        const t=j/6;
        const feet=(1-t)*(1-.046*Math.max(0,y))*.161;
        const fold=facet+.48*cos(a*50+5*t);
        const spread=1-feet*(1+fold*.44);
        const base=-1+Math.max(0,(y+1)*t);
        const h=base+Math.min(1.,Math.max(0,y))*(1-t)*fold*.61;
        layers[j].push([x*spread,h,z*spread]);
      }
      hues.push(tint(tone,.88+.086*random()+.091*facet));
    }
    ridges.bands(layers,(row,i)=>hues[i].clone().lerp(haze,(1-row/6)*.39));
  }
  const mat=new T.MeshBasicMaterial({vertexColors:true,side:T.DoubleSide,fog:false});
  mat.onBeforeCompile=shader=>{
    shader.uniforms.uGold=uniforms.uGold;
    shader.uniforms.noiseMap=uniforms.noiseMap;
    shader.uniforms.tide=uniforms.tide;
    shader.vertexShader='varying vec3 ridge;\n'+shader.vertexShader.replace('#include <begin_vertex>',`
      #include <begin_vertex>
      ridge=position;
      if(isOrthographic)transformed.y=-2.;
    `);
    shader.fragmentShader='uniform float uGold,tide; uniform sampler2D noiseMap; varying vec3 ridge;\n'+shader.fragmentShader.replace('#include <opaque_fragment>',`
      vec2 p=vec2(ridge.x+ridge.z*.7,ridge.y);
      float grain=texture2D(noiseMap,p*.134).g;
      float lift=smoothstep(.15,.95,grain);
      float low=1.-smoothstep(-3.,9.,ridge.y);
      float wisp=texture2D(noiseMap,p*vec2(.013,.104)+vec2(.0024*tide,0.)).g;
      float highMist=smoothstep(.49,.76,wisp)*smoothstep(40.,75.,length(ridge.xz))*(1.-smoothstep(4.,10.,ridge.y));
      outgoingLight*=.953+lift*.095;
      outgoingLight=mix(outgoingLight,outgoingLight*vec3(1.22,.94,1.01)+vec3(.049,.031,.022),uGold);
      vec3 glow=mix(vec3(.65,.82,1.),vec3(1.,.614,.386),uGold);
      outgoingLight=mix(outgoingLight,glow,low*.18+highMist*.53);
      #include <opaque_fragment>
    `);
  };
  scene.add(ridges.build('Fuji and the coastal ranges',mat));
}
