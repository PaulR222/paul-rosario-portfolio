import assert from 'node:assert/strict';
import test from 'node:test';
import {readFile} from 'node:fs/promises';
import {Mesh,PlaneGeometry} from '../public/golf/v1/vendor/three.module.min.js';

test('tee height changes launch and rollout only at the teeing spot',async t=>{
  // Level fairway, no wind or trees. Only the starting cell is tee turf.
  const layout={width:20,length:40,cup:[4,-15],tee:[0,14],
    maskWidth:20,maskHeight:40,elevationWidth:20,elevationHeight:40};
  const lies=new Uint8Array(800).fill(1);
  lies[34*20+10]=0;
  t.mock.method(globalThis,'fetch',async url=>{
    if(url.pathname.endsWith('layout.json'))return Response.json(layout);
    if(url.pathname.endsWith('lies.bin'))return new Response(lies);
    if(url.pathname.endsWith('heights.bin'))return new Response(new Float32Array(800));
    throw new Error('Unexpected course asset');
  });
  const {clubs,hole,makeShot,flightPoint,flightVelocity,metresPerUnit,yardsPerUnit}=await import('../public/golf/v1/course.mjs');
  const {makeGroundPhysics,loadRapier}=await import('../public/golf/v1/ground-physics.mjs');
  const tee={x:0,z:14};
  const shoot=(club,level,position=tee)=>makeShot(hole,club,position,-Math.PI/2,1,0,level);
  const launch=shot=>{
    const {vx,vy,vz}=flightVelocity(shot,0);
    return Math.atan2(vy,Math.hypot(vx,vz))*180/Math.PI;
  };
  for(const club of clubs){
    for(const start of [{x:.1,z:14},{x:0,z:7}]){
      assert.deepEqual(shoot(club,1,start),shoot(club,-1,start));
    }
    const [low,mid,high]=[-1,0,1].map(level=>shoot(club,level));
    if(!club.flight){
      assert.deepEqual(low,high);
      assert.equal(mid.startY,0);
      continue;
    }
    assert.ok(Math.abs(launch(mid)-club.launch)<1e-8);
    assert.ok(launch(low)<launch(mid)&&launch(mid)<launch(high));
    assert.ok(low.startY<mid.startY&&mid.startY<high.startY);
    assert.ok(low.duration<mid.duration&&mid.duration<high.duration);
    for(const shot of [low,mid,high]){
      assert.equal(shot.carry,club.carry/yardsPerUnit);
      assert.equal(flightPoint(shot,0).y,shot.startY);
      assert.equal(flightPoint(shot,shot.duration).y,0);
    }
  }

  const plane=y=>new Mesh(new PlaneGeometry(20,40).rotateX(-Math.PI/2).translate(0,y,0));
  const radius=.04267/metresPerUnit;
  const physics=makeGroundPhysics(await loadRapier(),hole,plane(0),plane(-1),plane(-2),.0084,.008,radius);
  t.after(()=>physics.dispose());
  const driver=clubs.find(club=>club.label==='DR');
  const drives=[-1,0,1].map(level=>{
    const shot=shoot(driver,level);
    assert.ok(Math.abs(launch(shot)-(12+level*4))<1e-8);
    const state={...tee};
    physics.startFlight(shot);
    assert.equal(physics.pose.y,shot.startY+radius);
    let apex=0,carry,result;
    for(let tick=0;tick<3000&&result!=='stopped';tick++){
      result=physics.advance(state);
      apex=Math.max(apex,(physics.pose.y-radius)*metresPerUnit);
      if(result==='landed')carry=(tee.z-state.z)*yardsPerUnit;
    }
    physics.stop();
    assert.equal(result,'stopped');
    assert.ok(Math.abs(carry-driver.carry)<1);
    return {apex,carry,roll:(tee.z-state.z)*yardsPerUnit-carry};
  });
  const [low,mid,high]=drives;
  assert.ok(low.apex<mid.apex&&mid.apex<high.apex);
  assert.ok(low.roll>mid.roll&&mid.roll>high.roll);
});

test('all 18 holes clear the tee with the suggested club at every height',async t=>{
  t.mock.method(globalThis,'fetch',async url=>new Response(await readFile(url)));
  t.after(()=>{delete globalThis.location;});
  for(let number=1;number<=18;number++){
    globalThis.location={search:'?hole='+number};
    const {hole,ground,surface,clubs,suggestedClub,fairwayX,makeShot,flightPoint,yardsPerUnit}=
      await import('../public/golf/v1/course.mjs?hole='+number);
    const [x,z]=hole.tee;
    assert.equal(surface(hole,x,z),'tee');
    const club=clubs[suggestedClub(hole,x,z)];
    const far=hole.distance*yardsPerUnit>clubs[0].carry+35;
    const targetZ=far?z-Math.min(16,hole.distance*.55):hole.cup[1];
    const targetX=far?fairwayX(hole,targetZ):hole.cup[0];
    const heading=Math.atan2(targetZ-z,targetX-x);
    for(const level of [-1,0,1]){
      const shot=makeShot(hole,club,{x,z},heading,1,0,level);
      for(let tick=1;tick<shot.duration*60;tick++){
        const point=flightPoint(shot,tick/120);
        assert.ok(point.y>ground(hole,point.x,point.z),
          'Hole '+number+', tee level '+level+' struck terrain before mid-flight');
      }
    }
  }
});
