import { Vector3 } from './vendor/three.module.min.js';
import { ground, metresPerUnit, rollingResistance, slopeAt, surface, yardsPerUnit } from './course.mjs';

const gravity=9.81;
const tick=1/120;
// The old roll runs at an arcade pace. Scale its launch speed and drag together
// so the same power still covers a similar distance on flat turf.
const pace=.28;
const speedScale=metresPerUnit*pace;
const dragScale=metresPerUnit*pace**2;
const restSpeed=.085;

export async function loadRapier() {
  const {default:Rapier}=await import('./vendor/rapier-0.19.3.mjs');
  await Rapier.init();
  return Rapier;
}

function dragFactor(lie,speed,dt) {
  return speed>0?Math.max(0,1-rollingResistance(lie)*dragScale*dt/speed):0;
}

export function estimatePuttYards(hole,shot) {
  let {x,z,vx,vz}=shot;
  vx*=speedScale;
  vz*=speedScale;
  const dt=1/40;
  for(let i=0;i<600;i++){
    const lie=surface(hole,x,z);
    if(lie==='out'||lie==='water')break;
    const speed=Math.hypot(vx,vz);
    if(speed<restSpeed)break;
    const factor=dragFactor(lie,speed,dt);
    const slope=slopeAt(hole,x,z);
    const acceleration=gravity/(1.4*(1+slope.x*slope.x+slope.z*slope.z));
    vx=vx*factor-slope.x*acceleration*dt;
    vz=vz*factor-slope.z*acceleration*dt;
    x+=vx*dt/metresPerUnit;
    z+=vz*dt/metresPerUnit;
  }
  return Math.hypot(x-shot.x,z-shot.z)*yardsPerUnit;
}

export function makePuttingPhysics(Rapier,hole,terrain,liner,floor,opening,depth,radius,trees=[]) {
  const [cx,cz]=hole.cup;
  const base=ground(hole,cx,cz);
  const mouth=opening*metresPerUnit;
  const cupFloor=-depth*metresPerUnit;
  const ballRadius=radius*metresPerUnit;
  const world=new Rapier.World({x:0,y:-gravity,z:0});
  world.timestep=tick;
  world.lengthUnit=.10;
  world.numSolverIterations=8;
  world.maxCcdSubsteps=4;

  const meshes=[terrain,liner,floor];
  const vertices=new Float32Array(meshes.reduce((size,mesh)=>size+mesh.geometry.attributes.position.count*3,0));
  const indices=new Uint32Array(meshes.reduce((size,mesh)=>size+mesh.geometry.index.count,0));
  const point=new Vector3();
  const round=value=>Math.round(value*100000)*.00001;
  let vertexOffset=0,indexOffset=0;
  for(const mesh of meshes){
    mesh.updateWorldMatrix(true,false);
    const source=mesh.geometry.attributes.position;
    for(let i=0;i<source.count;i++){
      point.fromBufferAttribute(source,i).applyMatrix4(mesh.matrixWorld);
      const index=(vertexOffset+i)*3;
      vertices[index]=round((point.x-cx)*metresPerUnit);
      vertices[index+1]=round((point.y-base)*metresPerUnit);
      vertices[index+2]=round((point.z-cz)*metresPerUnit);
    }
    const reverse=mesh===liner;
    const sourceIndices=mesh.geometry.index.array;
    for(let i=0;i<sourceIndices.length;i+=3){
      indices[indexOffset+i]=vertexOffset+sourceIndices[i];
      indices[indexOffset+i+1]=vertexOffset+sourceIndices[i+(reverse?2:1)];
      indices[indexOffset+i+2]=vertexOffset+sourceIndices[i+(reverse?1:2)];
    }
    vertexOffset+=source.count;
    indexOffset+=sourceIndices.length;
  }
  // Weld the green and cup into a single collider so the sphere can't slip between their rims.
  const groundCollider=world.createCollider(Rapier.ColliderDesc.trimesh(vertices,indices,Rapier.TriMeshFlags.FIX_INTERNAL_EDGES)
    .setFriction(.66).setRestitution(.08));
  const rimStart=terrain.geometry.index.count/3;
  const rimEnd=rimStart+liner.geometry.index.count/3;
  const trunks=new Set();
  for(const tree of trees){
    const halfHeight=.495*tree.scale;
    const x=(tree.x-cx)*metresPerUnit,z=(tree.z-cz)*metresPerUnit;
    const y=(tree.y+halfHeight-base)*metresPerUnit;
    const trunk=world.createCollider(Rapier.ColliderDesc.cylinder(halfHeight*metresPerUnit,.038*tree.scale*metresPerUnit)
      .setTranslation(x,y,z).setRestitution(.45).setFriction(.45));
    trunks.add(trunk.handle);
  }

  const body=world.createRigidBody(Rapier.RigidBodyDesc.dynamic().setCcdEnabled(true).setAngularDamping(.10).setCanSleep(false));
  const ball=world.createCollider(Rapier.ColliderDesc.ball(ballRadius).setMass(.046).setFriction(.64).setRestitution(.12),body);
  body.setEnabled(false);
  let stillTime=0;
  let rimHit=false;
  let trunkHit=false;
  let pose;

  function start(shot) {
    const vx=shot.vx*speedScale,vz=shot.vz*speedScale;
    const y=ground(hole,shot.x,shot.z)+radius;
    body.setEnabled(true);
    body.setTranslation({x:(shot.x-cx)*metresPerUnit,y:(y-base)*metresPerUnit+.0004,z:(shot.z-cz)*metresPerUnit},true);
    body.setRotation({x:0,y:0,z:0,w:1},true);
    body.setLinvel({x:vx,y:0,z:vz},true);
    body.setAngvel({x:vz/ballRadius,y:0,z:-vx/ballRadius},true);
    stillTime=0;
    rimHit=false;
    trunkHit=false;
    pose={x:shot.x,y,z:shot.z,vx:shot.vx*pace,vz:shot.vz*pace};
  }

  function advance(state) {
    const position=body.translation(),velocity=body.linvel();
    const speed=Math.hypot(velocity.x,velocity.z);
    const clearance=position.y-(ground(hole,pose.x,pose.z)-base)*metresPerUnit;
    const onTurf=Math.hypot(position.x,position.z)>mouth&&clearance<ballRadius+.010&&clearance>ballRadius-.012&&Math.abs(velocity.y)<.26;
    if(onTurf){
      const factor=dragFactor(surface(hole,pose.x,pose.z),speed,tick);
      const spin=body.angvel();
      body.setLinvel({x:velocity.x*factor,y:velocity.y,z:velocity.z*factor},true);
      body.setAngvel({x:spin.x*factor,y:spin.y,z:spin.z*factor},true);
    }

    world.step();
    const next=body.translation(),nextVelocity=body.linvel();
    pose={x:cx+next.x/metresPerUnit,y:base+next.y/metresPerUnit,z:cz+next.z/metresPerUnit,
      vx:nextVelocity.x/metresPerUnit,vz:nextVelocity.z/metresPerUnit};
    Object.assign(state,{x:pose.x,z:pose.z,vx:pose.vx,vz:pose.vz});
    const distance=Math.hypot(next.x,next.z);
    world.contactPairsWith(ball,collider=>{
      if(trunks.has(collider.handle))trunkHit=true;
    });
    if(!rimHit&&distance<mouth+ballRadius)world.contactPair(ball,groundCollider,(manifold,flipped)=>{
      const face=flipped?manifold.subshape1():manifold.subshape2();
      if(manifold.numContacts()>0&&face>=rimStart&&face<rimEnd)rimHit=true;
    });
    if(distance<mouth&&next.y<=cupFloor+ballRadius+.006)return 'holed';
    stillTime=onTurf&&speed<restSpeed?stillTime+tick:0;
    if(stillTime>.18)return rimHit?'lip-out':'stopped';
    return 'moving';
  }

  return {start,advance,stop:()=>body.setEnabled(false),get pose(){return pose;},get trunkHit(){return trunkHit;}};
}
