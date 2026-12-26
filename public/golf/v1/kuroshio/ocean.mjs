import * as T from '../vendor/three.module.min.js';
import {hole} from '../course.mjs';
import {splash} from './particles.mjs';
import {vector} from './geometry.mjs';

// Denser facets cover the active shoreline. Outer rings carry the Pacific
// to the horizon without paying for a mile of high-resolution geometry.
function surfaceMesh(){
  const n=120;
  const mesh=new T.PlaneGeometry(2,2,n,n);
  mesh.rotateX(-Math.PI/2);
  const p=mesh.attributes.position;
  const expand=(v,d)=>v*(d+5)*1.2+Math.sign(v)*122*Math.max(0,(Math.abs(v)-.82)/.18)**3;
  for(let i=0;i<p.count;i++)p.setXYZ(i,expand(p.getX(i),hole.width*.5),0,expand(p.getZ(i),hole.length*.5));
  mesh.computeBoundingSphere();
  return mesh;
}

const shared=`
  uniform float tide, uGold, sheltered;
  uniform vec2 span, gust;
  uniform vec3 sunward;
  uniform sampler2D coast, noiseMap;
  varying vec3 worldPos;
  varying vec3 swellNormal;
  vec2 shoreUV(vec2 p){return p/span*vec2(1.,-1.)+.5;}
`;
const waves=`
  void swell(inout vec3 elevation, vec2 p, vec2 direction, float k, float a, float speed){
    float phase=k*dot(p,direction)-speed*tide;
    elevation+=vec3(a*sin(phase),a*k*direction*cos(phase));
  }
  void main(){
    vec3 point=position;
    vec2 metres=point.xz*12.8016;
    vec2 uv=shoreUV(point.xz);
    float dist=texture2D(coast,uv).b*32.;
    float offshore=length(max(abs(point.xz)-span*.5,0.));
    float strength=smoothstep(0.,12.,dist+offshore*7.)*(1.-.89*sheltered);
    vec3 wave=vec3(0.);
    swell(wave,metres,vec2(.84,.542),.31,.205,1.34);
    swell(wave,metres,vec2(-.6,.8),.52,.107,1.63);
    swell(wave,metres,gust,.81,.062,2.07);
    point.y=.0002+wave.x*strength/12.8016;
    swellNormal=vec3(-wave.y*strength,1.,-wave.z*strength);
    worldPos=point;
    gl_Position=projectionMatrix*viewMatrix*vec4(point,1.);
  }
`;
const water=`
  uniform sampler2D reflected;
  ${hole.feature==='lake'?'uniform vec3 ring;':''}
  uniform mat4 reflectionMatrix;
  uniform float liveReflection;
  uniform vec3 impact;
  void main(){
    vec2 p=worldPos.xz*12.8016;
    vec4 mask=texture2D(coast,shoreUV(worldPos.xz));
    float offshore=length(max(abs(worldPos.xz)-span*.5,0.));
    float shore=mask.b*32.+offshore*5.;
    float coastDist=mask.r*32.+offshore*5.;
    vec3 eye=cameraPosition-worldPos;
    float range=length(eye);
    vec3 v=normalize(eye);
    float overhead=isOrthographic?1.:0.;
    float detail=1.-smoothstep(.19,1.35,length(fwidth(p)));
    vec2 wind=gust*tide;
    vec2 drift=vec2(.23,.13)*tide;
    // Bend the short ripples around longer currents. Keep the two trains
    // of waves out of phase even on a long view across the open ocean.
    vec3 current=texture2D(noiseMap,p*.00279-wind*.00085).rgb-.5;
    vec2 local=p+current.rg*vec2(9.3,6.7);
    vec2 counter=mat2(.906,.423,-.423,.906)*(p.yx-7.8*current.gr);
    vec3 chop=texture2D(noiseMap,(local-wind*.52)*vec2(.042,.128)).rgb;
    vec3 crosswave=texture2D(noiseMap,(counter+drift)*vec2(.12,.051)).rgb;
    vec3 fine=texture2D(noiseMap,(local-wind*.31+chop.rg*.28)*vec2(.095,.31)).rgb;
    vec2 ripples=(chop.rg+crosswave.gr-1.)*.32+(fine.rb-.5)*(.16*detail);
    ripples+=.03*sin(vec2(p.x*5.+p.y*3.+chop.r*6.,p.y*12.+fine.b*7.)-tide*1.7)*detail;
    float farSea=smoothstep(7.,31.,range);
    vec2 running=mat2(gust.x,-gust.y,gust.y,gust.x)*(p-1.75*wind+4.7*current.gr);
    vec2 lines=texture2D(noiseMap,running*vec2(.036,.0049)).rg-.5;
    ripples=mix(ripples,.25*ripples+.08*current.gr+.098*lines,farSea);
    vec3 N=normalize(mix(swellNormal,vec3(0.,1.,0.),smoothstep(.4,11.,offshore))+
                     vec3(ripples.x,0.,ripples.y)*(1.-sheltered*.55));
    ${hole.feature==='lake'?`
    float age=tide-ring.z;
    if(age>=0. && age<2.7){
      vec2 delta=p-ring.xy*12.8016;
      float d=length(delta),radius=d-age*.76;
      float envelope=smoothstep(0.,.38,age)*(1.-smoothstep(.02,.33,abs(radius+.09)));
      float ripple=.158*sin(48.*radius)*envelope*exp(-.82*age);
      N.xz+=ripple*delta/max(d,.01);
      N=normalize(N);
    }`:''}
    float facing=max(0.,dot(N,v));
    float fresnel=.084+mix(.63,.85,sheltered)*pow(1.-facing,3.);
    vec3 ray=reflect(-v,N);
    float glitter=max(0.,dot(sunward,ray));
    vec3 horizon=mix(vec3(.58,.79,.96),vec3(1.,.75,.47),uGold*.76);
    vec3 reflection=mix(horizon,vec3(.18,.44,.71),smoothstep(-.05,.5,ray.y));
    if(liveReflection>.5 && !isOrthographic){
      vec4 proj=reflectionMatrix*vec4(worldPos,1.);
      vec2 uv=.5+.5*proj.xy/proj.w;
      float fit=smoothstep(.0,.09,min(.5-abs(uv.x-.5),.5-abs(uv.y-.5)));
      uv+=N.xz*vec2(.086,.178)*min(1.,shore*.42)*min(1.,8./range);
      reflection=mix(reflection,texture2D(reflected,clamp(uv,.002,.998)).rgb,fit*.86*(1.-farSea*.92));
    }
    float deep=smoothstep(0.,33.,coastDist+chop.g*4.);
    vec3 shelf=mix(vec3(.021,.54,.49),vec3(.011,.23,.23),sheltered);
    vec3 depth=mix(shelf,mix(vec3(.004,.098,.20),vec3(.006,.112,.127),sheltered),deep);
    float caustic=1.-smoothstep(.015,.18,abs(chop.r-crosswave.g+.22*(fine.g-.5)));
    depth+=vec3(.059,.137,.104)*(1.-deep)*caustic*detail;
    depth*=.97+.16*current.r+mix(.27*(chop.r-.5),lines.g*.16,farSea);
    vec3 sea=mix(depth,reflection,fresnel*(1.-overhead*.89));
    vec3 sunColor=mix(vec3(.94,.99,1.),vec3(1.,.72,.34),uGold);
    float glint=pow(glitter,92.)*.31+pow(glitter,640.)*2.1+pow(glitter,2100.)*4.;
    sea+=sunColor*glint*(1.-overhead);
    // Rolling lines slide up the bathymetry and break into lacy wash.
    float d=shore+1.58*(chop.r+crosswave.r-1.)+.42*(fine.g-.5);
    float crest=sin(d*1.49+tide*1.92+chop.g*3.7+crosswave.g*3.);
    float lace=smoothstep(.34,.62,chop.r*.32+crosswave.r*.51+fine.b*.29);
    float foam=(1.-smoothstep(.0,2.4,d))*.93;
    foam+=smoothstep(.16,.97,crest)*(.28+.53*lace)*(1.-smoothstep(1.,11.,shore));
    foam+=smoothstep(.77,.98,crosswave.b+.16*chop.g)*.29;
    foam*=smoothstep(.23,.62,chop.b*.46+crosswave.b*.42+fine.b*.26);
    foam=max(foam,(.56+.32*lace)*(1.-smoothstep(.05,1.48,shore)));
    float elapsed=tide-impact.z;
    if(elapsed>=0.&&elapsed<2.1){
      float rad=length(p-impact.xy*12.8016);
      foam+=exp(-1.2*elapsed)*(1.-smoothstep(.02,.46,abs(rad-elapsed*2.6)))*1.7;
    }
    sea=mix(sea,vec3(.88,.975,.957),clamp(foam,0.,.98)*(1.-.81*sheltered)*(1.-.28*overhead));
    float mist=smoothstep(15.,87.,range)*(1.-overhead);
    vec3 dusk=mix(vec3(1.,.766,.524),vec3(1.,.444,.274),${((hole.number-1)/17).toFixed(4)});
    vec3 air=mix(vec3(.69,.83,.92),dusk,uGold);
    sea=mix(sea,mix(horizon,air,mist*.76),.88*mist);
    gl_FragColor=vec4(sea,1.);
    #include <tonemapping_fragment>
    #include <colorspace_fragment>
  }
`;

const magma=`
  void main(){
    vec2 p=worldPos.xz*12.8016;
    float shore=texture2D(coast,shoreUV(worldPos.xz)).r*32.;
    vec2 t=tide*vec2(.006,-.003);
    vec2 flow=texture2D(noiseMap,p*.0032+t*.19).rg;
    p+=27.*flow;
    vec3 swell=texture2D(noiseMap,p*.023+t).rgb;
    vec2 warp=(swell.rg-.5)*.052;
    vec4 fine=texture2D(noiseMap,p*.041-t+warp);
    vec4 plate=texture2D(noiseMap,mat2(.89,.45,-.45,.89)*p*.0126+t*.29+warp*.32);
    float edge=1.-smoothstep(.0,.29,plate.a);
    float glow=smoothstep(.36,.73,plate.g+.16*swell.r-.14*fine.r);
    float crack=1.-smoothstep(.04,.28,fine.a);
    float heat=.65*edge+.44*crack*glow+.54*glow+.11*fine.b+.16*(flow.x-.5);
    heat+=.18*(1.-smoothstep(.1,3.,shore));
    float cool=smoothstep(.25,.67,heat);
    vec3 color=mix(vec3(.029,.018,.026),vec3(.22,.033,.019),heat);
    color=mix(color,vec3(1.54,.106,.006),cool);
    color=mix(color,vec3(2.5,1.3,.066),smoothstep(.54,1.14,heat));
    color+=vec3(.17,.031,.014)*swell.r;
    gl_FragColor=vec4(color,1.);
    #include <tonemapping_fragment>
    #include <colorspace_fragment>
  }
`;

export function oceanSurface(scene,uniforms){
  const lava=hole.feature==='caldera';
  const matrix=new T.Matrix4();
  const mirror=new T.PerspectiveCamera();
  const live={value:0},impact={value:vector(0,0,-10)},reflection={value:null};
  const burst=hole.water?splash(scene,uniforms,impact,lava):null;
  const surface=new T.Mesh(surfaceMesh(),new T.ShaderMaterial({
    // The koi blend over the water in the transparent pass. Keep the
    // shoreline's depth buffer intact so rocks and lily pads occlude them.
    depthWrite:hole.feature!=='lake',
    uniforms:{...uniforms,liveReflection:live,impact,reflected:reflection,reflectionMatrix:{value:matrix},
      sheltered:{value:lava?1.124:['lake','falls','terraces','ash','forest'].includes(hole.feature)?1:0}},
    vertexShader:shared+waves,fragmentShader:shared+(lava?magma:water),
  }));
  surface.name=lava?'Lava lake':hole.feature==='lake'?'Mirror Lake':'Pacific';
  surface.renderOrder=2;
  scene.add(surface);
  let target,last=-1;
  const lastPose=new T.Matrix4(),forward=vector();
  return {
    // Context restoration recreates the render target with no image in it.
    invalidate(){live.value=0;},
    impact(x,z,t){impact.value.set(x,z,t);},
    // Planar reflection with a slightly wider field of view for distorted UVs.
    // Only refresh on a changed view. Normal animation stays at the game rate.
    prepare(renderer,camera,quality){
      if(burst)burst.visible=uniforms.tide.value-impact.value.z<.9;
      if(lava||!hole.water||!camera.isPerspectiveCamera||!quality.effects||camera.position.y<.02){
        live.value=0;return;
      }
      const now=performance.now();
      if(live.value&&last===uniforms.uGold.value&&lastPose.equals(camera.matrixWorld)&&
        camera.aspect===mirror.aspect&&camera.fov+7===mirror.fov)return;
      if(live.value&&last===uniforms.uGold.value&&now-(target?.stamp??0)<85)return;
      if(!target){
        target=new T.WebGLRenderTarget(512,320);
        reflection.value=target.texture;
      }
      target.stamp=now;
      mirror.position.copy(camera.position);mirror.position.y*=-1;
      mirror.up.set(0,-1,0);
      camera.getWorldDirection(forward);forward.y*=-1;
      mirror.lookAt(forward.add(mirror.position));
      mirror.fov=camera.fov+7;mirror.aspect=camera.aspect;mirror.near=.025;mirror.far=160;
      mirror.updateProjectionMatrix();mirror.updateMatrixWorld();
      matrix.multiplyMatrices(mirror.projectionMatrix,mirror.matrixWorldInverse);
      const rt=renderer.getRenderTarget(),update=renderer.shadowMap.needsUpdate;
      surface.visible=false;
      try{
        renderer.shadowMap.needsUpdate=false;
        renderer.setRenderTarget(target);
        renderer.render(scene,mirror);
      }finally{
        surface.visible=true;
        renderer.setRenderTarget(rt);
        renderer.shadowMap.needsUpdate=update;
      }
      live.value=1;last=uniforms.uGold.value;lastPose.copy(camera.matrixWorld);
    },
    dispose(){target?.dispose();},
  };
}
