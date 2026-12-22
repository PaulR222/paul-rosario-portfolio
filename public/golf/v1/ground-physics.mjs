import { Vector3 } from './vendor/three.module.min.js';
import { flightAcceleration, flightVelocity, ground, metresPerUnit, sandDrag, slopeAt, surface } from './course-model.mjs';

import { firstTreeHit, treeVelocity } from './tree-physics.mjs';

const gravity=9.81;
const ballMass=.046;
const tick=1/120;
const pace=.28;
const restSpeed=.085;
// Braking uses metres per second squared and increases with ground speed.
const turf={
  green:{bounce:.21,release:1,impactFriction:.19,braking:.63,speedBraking:.12},
  tee:{bounce:.24,release:1,impactFriction:.23,braking:.97,speedBraking:.22},
  fairway:{bounce:.24,release:1,impactFriction:.23,braking:1.05,speedBraking:.22},
  firstCut:{bounce:.16,release:.72,impactFriction:.32,braking:1.48,speedBraking:.30},
  rough:{bounce:.10,release:.57,impactFriction:.38,braking:2.20,speedBraking:.42},
  tallRough:{bounce:.04,release:.44,impactFriction:.40,braking:3.0,speedBraking:.56},
  sand:{bounce:0,release:0,impactFriction:.45,braking:16,speedBraking:0},
};

export async function loadRapier() {
  const {default:Rapier}=await import('./vendor/rapier-0.19.3.mjs');
  await Rapier.init();
  return Rapier;
}

function dragFactor(lie,speed,dt) {
  const {braking,speedBraking}=turf[lie]??turf.sand;
  const deceleration=braking+speedBraking*Math.max(0,speed-1);
  return speed>0?Math.max(0,1-deceleration*dt/speed):0;
}

export function makeGroundPhysics(Rapier,hole,terrain,liner,floor,opening,depth,radius,trees=[],monitor) {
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
  const onlyGround=collider=>collider.handle===groundCollider.handle;
  const rimStart=terrain.geometry.index.count/3;
  const rimEnd=rimStart+liner.geometry.index.count/3;
  const trunks=new Set();
  for(const tree of trees){
    const halfHeight=(tree.trunkHeight??(.99*tree.scale))/2;
    const x=(tree.x-cx)*metresPerUnit,z=(tree.z-cz)*metresPerUnit;
    const y=(tree.y+halfHeight-base)*metresPerUnit;
    const trunk=world.createCollider(Rapier.ColliderDesc.cylinder(halfHeight*metresPerUnit,(tree.trunkRadius??(.038*tree.scale))*metresPerUnit)
      .setTranslation(x,y,z).setRestitution(.45).setFriction(.45));
    trunks.add(trunk.handle);
  }

  const body=world.createRigidBody(Rapier.RigidBodyDesc.dynamic().setCcdEnabled(true).setAngularDamping(.10).setCanSleep(false));
  const ball=world.createCollider(Rapier.ColliderDesc.ball(ballRadius).setMass(ballMass).setFriction(.64).setRestitution(.12),body);
  body.setEnabled(false);
  let stillTime=0;
  let buried=false;
  let rimHit=false;
  let trunkHit=false;
  let pose, flight, lastImpact;
  let canopyHit=false;
  const canopiesHit=new Set();

  function startBall(shot,{vx,vy,vz},spin,restitution) {
    const {x,z,startY}=shot;
    const y=startY+radius;
    ball.setRestitution(restitution);
    ball.setRestitutionCombineRule(restitution===0?Rapier.CoefficientCombineRule.Min:Rapier.CoefficientCombineRule.Average);
    // Flush contacts while the ball is disabled. Otherwise a previous trunk
    // impact can affect an identical shot after restarting the hole.
    world.step();
    body.setEnabled(true);
    body.resetForces(true);
    flight=null;
    lastImpact=undefined;
    canopyHit=false;
    canopiesHit.clear();
    body.setTranslation({x:(x-cx)*metresPerUnit,y:(y-base)*metresPerUnit+.0004,z:(z-cz)*metresPerUnit},true);
    body.setRotation({x:0,y:0,z:0,w:1},true);
    body.setLinvel({x:vx,y:vy,z:vz},true);
    body.setAngvel({x:vz*spin/ballRadius,y:0,z:-vx*spin/ballRadius},true);
    stillTime=0;
    buried=false;
    rimHit=false;
    trunkHit=false;
    pose={x,y,z,vx:vx/metresPerUnit,vz:vz/metresPerUnit};
  }

  function startPutt(shot) {
    // Level-green launch speed in m/s, calibrated against the 120 Hz solver.
    // The linear term compensates for stronger braking at higher speeds.
    const speed=(.55*Math.sqrt(shot.puttFeet)+.0363*shot.puttFeet)*shot.lieFactor;
    startBall(shot,{
      vx:Math.cos(shot.heading)*speed,vy:0,vz:Math.sin(shot.heading)*speed,
    },1,.12);
  }

  function startFlight(shot) {
    const launch=flightVelocity(shot,0);
    startBall(shot,{vx:launch.vx*metresPerUnit,vy:launch.vy*metresPerUnit,vz:launch.vz*metresPerUnit},0,.12);
    body.setAngvel({x:-launch.vz*10,y:0,z:launch.vx*10},true);
    flight={shot,age:0,deflected:false};
  }

  function applyAirForces(position,velocity) {
    const {shot,age,deflected}=flight;
    body.resetForces(true);
    if(!deflected){
      const acceleration=flightAcceleration(shot,age+tick/2);
      body.addForce({
        x:acceleration.x*metresPerUnit*ballMass,
        y:(acceleration.y*metresPerUnit+gravity)*ballMass,
        z:acceleration.z*metresPerUnit*ballMass,
      },true);
    }

    const x=cx+(position.x+velocity.x*tick)/metresPerUnit;
    const z=cz+(position.z+velocity.z*tick)/metresPerUnit;
    const y=pose.y+velocity.y*tick/metresPerUnit;
    monitor?.begin('Tree collision queries');
    const hit=firstTreeHit(trees,pose,{x,y,z},radius,canopiesHit,false);
    monitor?.end();
    if(hit){
      canopiesHit.add(hit.tree.index);
      canopyHit=true;
      flight.deflected=true;
      body.resetForces(true);
      const damped=treeVelocity(hit,velocity.x,velocity.y,velocity.z);
      body.setLinvel({x:damped.vx,y:damped.vy,z:damped.vz},true);
    }

    const profile=turf[surface(hole,x,z)]??turf.sand;
    const bounce=.76*profile.bounce*shot.landingSpin;
    // The terrain and cup share a collider. Finish the first contact with the
    // restitution of the approaching turf, while solid trunks can still rebound.
    ball.setRestitution(bounce);
    ball.setRestitutionCombineRule(bounce===0?Rapier.CoefficientCombineRule.Min:Rapier.CoefficientCombineRule.Max);
    flight.age+=tick;
  }

  function finishLanding(normal,incoming,position,velocity) {
    const x=cx+position.x/metresPerUnit,z=cz+position.z/metresPerUnit;
    const profile=turf[surface(hole,x,z)]??turf.sand;
    const {landingSpin}=flight.shot;
    flight=null;
    body.resetForces(true);
    ball.setRestitution(profile.bounce);
    ball.setRestitutionCombineRule(profile.bounce===0?Rapier.CoefficientCombineRule.Min:Rapier.CoefficientCombineRule.Average);

    // Lip and liner contacts are resolved entirely by the cup geometry.
    if(Math.hypot(position.x,position.z)<=mouth+ballRadius)return;

    const dot=(v)=>v.x*normal.x+v.y*normal.y+v.z*normal.z;
    const inward=Math.min(0,dot(incoming));
    const outgoing=dot(velocity);
    const tangentSpeed=Math.hypot(
      incoming.x-inward*normal.x,incoming.y-inward*normal.y,incoming.z-inward*normal.z,
    );
    const spinGrip=1+1.3*(1-landingSpin);
    const speedLoss=profile.impactFriction*spinGrip*(Math.max(0,outgoing)-inward);
    const targetSpeed=profile.release*Math.max(0,tangentSpeed*pace-speedLoss*pace);
    const tangent={
      x:velocity.x-outgoing*normal.x,y:velocity.y-outgoing*normal.y,z:velocity.z-outgoing*normal.z,
    };
    const retention=Math.min(1,targetSpeed/Math.max(.001,Math.hypot(tangent.x,tangent.y,tangent.z)));
    const vx=tangent.x*retention,vy=tangent.y*retention,vz=tangent.z*retention;
    body.setLinvel({x:vx+outgoing*normal.x,y:vy+outgoing*normal.y,z:vz+outgoing*normal.z},true);
    const spin=(1-(1-landingSpin)*6)/ballRadius;
    body.setAngvel({
      x:(normal.y*vz-normal.z*vy)*spin,
      y:(normal.z*vx-normal.x*vz)*spin,
      z:(normal.x*vy-normal.y*vx)*spin,
    },true);
  }

  // A bunker absorbs both the rebound and spin. Use the actual point of
  // contact so a fast shot cannot skip over the lip in a single solver tick.
  function bury(state,x,z) {
    const first=Boolean(flight);
    flight=null;
    buried=true;
    const y=ground(hole,x,z)+radius;
    body.resetForces(true);
    body.setTranslation({x:(x-cx)*metresPerUnit,y:(y-base)*metresPerUnit,z:(z-cz)*metresPerUnit},true);
    body.setLinvel({x:0,y:0,z:0},true);
    body.setAngvel({x:0,y:0,z:0},true);
    pose={x,y,z,vx:0,vz:0};
    Object.assign(state,{x,z,vx:0,vz:0});
    return first?'landed':'stopped';
  }

  function advance(state) {
    if(buried)return 'stopped';
    const position=body.translation(),velocity=body.linvel();
    const speed=Math.hypot(velocity.x,velocity.z);
    const clearance=position.y-(ground(hole,pose.x,pose.z)-base)*metresPerUnit;
    const nearTurf=Math.hypot(position.x,position.z)>mouth&&clearance<ballRadius+.010&&clearance>ballRadius-.012;
    const slope=nearTurf?slopeAt(hole,pose.x,pose.z):null;
    const onTurf=slope&&Math.abs(velocity.y-velocity.x*slope.x-velocity.z*slope.z)<.26;
    const lie=!flight&&nearTurf?surface(hole,pose.x,pose.z):null;
    if(flight)applyAirForces(position,velocity);
    else if(lie==='sand'){
      // Steep bunker walls can fail the normal rolling slope test.
      const factor=sandDrag(speed,tick);
      const vx=velocity.x*factor,vz=velocity.z*factor;
      if(!factor||surface(hole,pose.x+vx*tick/metresPerUnit,pose.z+vz*tick/metresPerUnit)!=='sand')
        return bury(state,pose.x,pose.z);
      ball.setRestitution(0);
      ball.setRestitutionCombineRule(Rapier.CoefficientCombineRule.Min);
      body.setLinvel({x:vx,y:vx*slope.x+vz*slope.z,z:vz},true);
      body.setAngvel({x:vz/ballRadius,y:0,z:-vx/ballRadius},true);
    }else if(onTurf){
      const factor=dragFactor(lie,speed,tick);
      const spin=body.angvel();
      body.setLinvel({x:velocity.x*factor,y:velocity.y,z:velocity.z*factor},true);
      body.setAngvel({x:spin.x*factor,y:spin.y,z:spin.z*factor},true);
    }

    // CCD can resolve and separate in one step. Keep sweeping after a grass
    // bounce too, since the next contact can be on a narrow bunker lip.
    const incoming=flight?body.linvel():nearTurf?null:velocity;
    const sweep=incoming&&clearance-ballRadius<Math.hypot(incoming.x,incoming.y,incoming.z)*tick+.08
      ? world.castShape(position,body.rotation(),incoming,ball.shape,0,tick,true,
        undefined,undefined,ball,body,onlyGround)
      : null;
    monitor?.begin('Rapier solver');
    world.step();
    monitor?.end();
    const next=body.translation();
    const resolved=body.linvel();
    const distance=Math.hypot(next.x,next.z);
    let impactNormal;
    if(flight||(!rimHit&&distance<mouth+ballRadius))world.contactPair(ball,groundCollider,(manifold,flipped)=>{
      if(!manifold.numContacts())return;
      const face=flipped?manifold.subshape1():manifold.subshape2();
      if(face>=rimStart&&face<rimEnd)rimHit=true;
      if(flight&&manifold.numSolverContacts()){
        const normal=manifold.normal();
        // The solver reports the normal from its first collider to its second.
        const sign=flipped?1:-1;
        const outward={x:normal.x*sign,y:normal.y*sign,z:normal.z*sign};
        if(incoming.x*outward.x+incoming.y*outward.y+incoming.z*outward.z<0)impactNormal=outward;
      }
    });
    if(!impactNormal&&sweep){
      const normal=sweep.normal1;
      const sign=normal.y<0?-1:1;
      const impulse=(resolved.x-incoming.x)*normal.x+(resolved.y-incoming.y)*normal.y+(resolved.z-incoming.z)*normal.z;
      if(sign*impulse>.12)impactNormal={x:normal.x*sign,y:normal.y*sign,z:normal.z*sign};
    }
    const landed=Boolean(flight&&impactNormal);
    if(impactNormal){
      if(landed&&monitor)lastImpact={vx:incoming.x/metresPerUnit,vy:incoming.y/metresPerUnit,vz:incoming.z/metresPerUnit};
      if(sweep){
        const x=cx+sweep.witness1.x/metresPerUnit,z=cz+sweep.witness1.z/metresPerUnit;
        if(surface(hole,x,z)==='sand')return bury(state,x,z);
      }
      const x=cx+next.x/metresPerUnit,z=cz+next.z/metresPerUnit;
      if(surface(hole,x,z)==='sand')return bury(state,x,z);
      if(landed)finishLanding(impactNormal,incoming,next,resolved);
    }
    const nextVelocity=body.linvel();
    pose={x:cx+next.x/metresPerUnit,y:base+next.y/metresPerUnit,z:cz+next.z/metresPerUnit,
      vx:nextVelocity.x/metresPerUnit,vz:nextVelocity.z/metresPerUnit};
    Object.assign(state,{x:pose.x,z:pose.z,vx:pose.vx,vz:pose.vz});
    world.contactPairsWith(ball,collider=>{
      if(trunks.has(collider.handle)){
        trunkHit=true;
        if(flight)flight.deflected=true;
      }
    });
    if(distance<mouth&&next.y<=cupFloor+ballRadius+.006)return 'holed';
    if(landed)return 'landed';
    stillTime=!flight&&onTurf&&speed<restSpeed?stillTime+tick:0;
    if(stillTime>.18)return rimHit?'lip-out':'stopped';
    return 'moving';
  }

  return {
    dispose:()=>world.free(),
    startPutt,startFlight,advance,
    get lastImpact(){return lastImpact;},
    diagnostics:()=>({bodies:world.bodies.len(),colliders:world.colliders.len()}),
    get canopyHit(){return canopyHit;},
    stop:()=>body.setEnabled(false),
    get pose(){return pose;},
    get rotation(){return body.rotation();},
    get trunkHit(){return trunkHit;},
  };
}
