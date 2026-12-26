import * as T from '../vendor/three.module.min.js';
import {hole} from '../course.mjs';
import {loadTurf} from '../alpine/landscape.mjs';
import {setup as baseSetup,makeGroundMaterial as turf} from '../alpine/index.mjs';
import {golden,setLight as baseLight} from '../alpine/light.mjs';
import {shoreField,turbulence,plan} from './fields.mjs';
import {sky} from './sky.mjs';
import {apron,shadeHeadland} from './terrain.mjs';
import {oceanSurface} from './ocean.mjs';
import {shoreRocks,landmarks} from './scenery.mjs';
import {flutter} from './flag.mjs';
export {flyover} from './flyover.mjs';
export {flagstick} from './flag.mjs';

export {playerContact} from '../alpine/index.mjs';
export {playerShadow,golden} from '../alpine/light.mjs';
export {forest} from './grove.mjs';
export const ocean=true;
const inland=['forest','lake','terraces','falls','ash'].includes(hole.feature);
export const ambience=new URL(hole.feature==='caldera'?'./audio/crater.mp3':
  inland?'./audio/lake.mp3':'./audio/shore.mp3',import.meta.url);
// Look over the tee lip so the player can see the water under the carry.
export const teeView=hole.par===3?{back:.56,height:.35,aim:.12}:{back:.49,height:.274,aim:.105};
export function fieldOfView(aspect){
  if(aspect>=.83)return 49;
  return Math.max(58,Math.min(76,Math.atan(.34/aspect)*360/Math.PI));
}
export const waterTime={value:0};
export const reduced=matchMedia('(prefers-reduced-motion: reduce)');
const rocks=shoreRocks();
const lake=hole.feature==='lake'?await import('./pond.mjs'):null;
const uniforms={
  uGold:golden,frameHeight:{value:820},tide:{value:0},sunward:{value:new T.Vector3()},
  span:{value:new T.Vector2(hole.width,hole.length)},gust:{value:new T.Vector2(...hole.wind).normalize()},
  noiseMap:{value:turbulence()},coast:{value:shoreField(hole,rocks)},
};
let sun,water,animate,fish;
export function setup(scene,golfer,ballSurface){
  sun=baseSetup(scene,golfer,ballSurface);
  setLight(scene,true);
  return sun;
}
export function setLight(scene,on){
  baseLight(scene,on);
  const lava=hole.feature==='caldera';
  const direction=uniforms.sunward.value;
  const sign=hole.view>.08?-1:1;
  direction.set(...(on?[sign*.369,.208,-1]:[-.54,.65,-.8])).normalize();
  sun.position.copy(direction).multiplyScalar(Math.max(31,hole.length*.96));
  sun.color.set(on?'#ffe2aa':'#fff5d8');
  sun.intensity=on?6.25:2.58;
  scene.fog.color.set(lava?'#9a6863':on?'#c5c0ac':'#a4c9dc');
  const bounce=scene.children.find(o=>o.isHemisphereLight);
  bounce.color.set(lava?'#f0c7b6':on?'#cadfff':'#deefff');
  bounce.groundColor.set(lava?'#ed5622':'#98b291');
  bounce.intensity=on?1.25:1.45;
  const extent=(hole.width*.5+Math.abs(direction.x)*hole.length*.53)+1.5;
  const height=(hole.length*.55+hole.width*.22)*direction.y+5;
  Object.assign(sun.shadow.camera,{left:-extent,right:extent,top:height,bottom:-height,far:sun.position.length()+hole.length});
  sun.shadow.camera.updateProjectionMatrix();
}
export function makeGroundMaterial(contourOverlay){
  return turf(contourOverlay,loadTurf,shader=>shadeHeadland(shader,uniforms));
}
export function coursePlan(){
  return plan(hole,uniforms.coast.value);
}
export function surroundings(scene,material){
  sky(scene,uniforms);
  apron(scene,material);
  if(lake){
    uniforms.ring={value:new T.Vector3(0,0,-10)};
    fish=lake.pond(scene,uniforms,rocks);
  }
  water=oceanSurface(scene,uniforms);
  animate=landmarks(scene,rocks,uniforms);
}
export function prepareView(renderer,scene,camera,quality){
  uniforms.frameHeight.value=renderer.domElement.height;
  uniforms.tide.value=reduced.matches?0:waterTime.value;
  fish?.(uniforms.tide.value);
  flutter(uniforms.tide.value,camera);
  animate?.(uniforms.tide.value,camera);
  water.prepare(renderer,camera,quality);
}
export function impact(x,z,time){
  if(reduced.matches)return 0;
  water?.impact(x,z,time);
  return .82;
}
export function invalidateReflection(){
  water?.invalidate();
}
export function dispose(){
  water?.dispose();
  uniforms.noiseMap.value.dispose();
  uniforms.coast.value.dispose();
}
