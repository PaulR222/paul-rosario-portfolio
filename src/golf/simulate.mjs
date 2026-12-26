import {readFile} from 'node:fs/promises';
import {join} from 'node:path';
import {courses,terrainPrefix} from '../../public/golf/v1/front-nine.mjs';
import {blackPines} from '../../public/golf/v1/kuroshio/pines.mjs';
import {alpineTrees} from '../../public/golf/v1/alpine/collisions.mjs';
import {decodePine,pineNames} from '../../public/golf/v1/alpine/trees.mjs';
import * as THREE from '../../public/golf/v1/vendor/three.module.min.js';
import {loadRapier,makeGroundPhysics} from '../../public/golf/v1/ground-physics.mjs';
import {terrainShape,treeShapes,cupOpening,cupDepth,visibleBallRadius} from '../../public/golf/v1/collision-course.mjs';
import {createHole,clubs,makeShot,surface,onTee} from '../../public/golf/v1/course-model.mjs';
import {clubPlay} from '../../public/golf/v1/club-play.mjs';
import {launchHeading} from '../../public/golf/v1/swing.mjs';

let engine;
const worlds=new Map();

async function loadHole(number,course){
  const prefix=terrainPrefix(course,number);
  const asset=name=>readFile(join(process.cwd(),'public/golf/v1',prefix+'-'+name));
  const [layout,heights,lies]=await Promise.all([asset('layout.json'),asset('heights.bin'),asset('lies.bin')]);
  const hole=createHole(number,JSON.parse(layout),new Float32Array(heights.buffer,heights.byteOffset,heights.length/4),lies,course);
  if(course==='kuroshio')return {hole,trees:blackPines(hole)};
  if(course==='alpine'){
    const models=await Promise.all(pineNames.map(async name=>{
      const data=await readFile(join(process.cwd(),'public/golf/v1/alpine/assets',name+'-Far.glb'));
      return decodePine(THREE,name,data.buffer.slice(data.byteOffset,data.byteOffset+data.byteLength));
    }));
    return {hole,trees:alpineTrees(hole,models)};
  }
  return {hole,trees:treeShapes(hole)};
}

// Keep only two collision meshes warm. No user data or rendering contexts.
// A simulation runs synchronously from start to stop, never across an await.
function world(rapier,key,{hole,trees}){
  if(worlds.has(key))return worlds.get(key).physics;
  if(worlds.size>=2){
    const oldest=worlds.keys().next().value;
    worlds.get(oldest).physics.dispose();
    worlds.delete(oldest);
  }
  const {geometry,liner,floorY,segments}=terrainShape(hole);
  const floor=new THREE.Mesh(new THREE.CircleGeometry(cupOpening,segments));
  floor.position.set(hole.cup[0],floorY,hole.cup[1]);
  floor.rotation.x=-Math.PI/2;
  const physics=makeGroundPhysics(rapier,hole,new THREE.Mesh(geometry),new THREE.Mesh(liner),floor,
    cupOpening,cupDepth,visibleBallRadius,trees);
  worlds.set(key,{hole,trees,physics});
  return physics;
}

export async function simulate(number,previous,input,course='augusta'){
  if(!Object.hasOwn(courses,course)||!courses[course].holes.some(h=>h.number===number))return null;
  const {label,power,direction,curve,tee}=input;
  const club=clubs.find(c=>c.label===label);
  if(!club||!Number.isFinite(power)||power<=0||power>1||!Number.isFinite(direction)||
     !Number.isFinite(curve)||Math.abs(curve)>1||(!club.flight&&curve!==0)||![-1,0,1].includes(tee))return null;
  const key=course+':'+number;
  const terrain=worlds.get(key)??await loadHole(number,course);
  const {hole}=terrain;
  const start=previous??{x:hole.tee[0],z:hole.tee[1]};
  const lie=surface(hole,start.x,start.z);
  if(clubPlay(lie,club,onTee(hole,start.x,start.z)).blocked)return null;
  const heading=launchHeading(direction,lie,club);
  const shot=makeShot(hole,club,start,heading,power,curve,tee);
  const rapier=await (engine??=loadRapier());
  const physics=world(rapier,key,terrain);
  const state={x:start.x,z:start.z};
  const frames=[];
  let landing=0,penalty=null,completed=false;
  try{
    if(club.flight)physics.startFlight(shot);
    else physics.startPutt(shot);
    // Retain positions at 60 Hz in fixed-point course units for smooth playback.
    const sample=()=>{
      const {x,y,z}=physics.pose;
      frames.push(Math.round(x*1e6),Math.round(y*1e6),Math.round(z*1e6));
    };
    sample();
    for(let step=1;step<=3600;step++){
      const result=physics.advance(state);
      if(result==='landed')landing=step/120;
      const turf=surface(hole,state.x,state.z);
      if(turf==='out'||(turf==='water'&&(!club.flight||landing)))penalty=turf;
      completed=result==='holed';
      const done=penalty||completed||result==='stopped'||result==='lip-out';
      if(step%2===0||done)sample();
      if(done)break;
      if(step===3600)throw new Error('Shot did not settle');
    }
    const {x,z}=penalty?start:state;
    if(!Number.isFinite(x)||!Number.isFinite(z))throw new Error('Invalid landing');
    return {
      entry:{x,z,strokes:(previous?.strokes??0)+(penalty?2:1),completed},
      animation:{frames,landing,penalty,heading,trunk:physics.trunkHit,canopy:physics.canopyHit},
    };
  }finally{physics.stop();}
}
