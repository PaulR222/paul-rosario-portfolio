import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
import test from 'node:test';
import {terrainUrl} from '../public/golf/v1/assets.mjs';
import {clubs,createHole,landingResponse,makeShot,metresPerUnit,roll,surface} from '../public/golf/v1/course-model.mjs';
import {visibleBallRadius} from '../public/golf/v1/collision-course.mjs';
import {loadRapier,makeGroundPhysics} from '../public/golf/v1/ground-physics.mjs';
import {Mesh,PlaneGeometry} from '../public/golf/v1/vendor/three.module.min.js';
import {simulate} from '../src/golf/simulate.mjs';

async function loadHole(course,number){
  const get=file=>readFile(terrainUrl(number,file,course));
  const heights=await get('heights.bin');
  return createHole(number,JSON.parse(await get('layout.json')),
    new Float32Array(heights.buffer,heights.byteOffset,heights.length/4),await get('lies.bin'),course);
}

test('Augusta 1 classifies the painted lip inside a fairway cell as sand',async()=>{
  const hole=await loadHole('augusta',1);
  const x=-.624731,z=-6.183648;
  const row=Math.floor((z/hole.length+.5)*hole.maskHeight);
  const col=Math.floor((x/hole.width+.5)*hole.maskWidth);
  assert.equal(hole.lies[row*hole.maskWidth+col],1);
  assert.equal(surface(hole,x,z),'sand');
  for(const [edgeX,edgeZ] of hole.bunkers[0])assert.equal(surface(hole,edgeX,edgeZ),'sand');
  assert.equal(surface(hole,x,z-.02),'fairway');
});

const layout={width:60,length:10,cup:[25,2],tee:[-10,0],
  maskWidth:1200,maskHeight:20,elevationWidth:6,elevationHeight:4};
function flatHole(edge,course='augusta'){
  const lies=new Uint8Array(layout.maskWidth*layout.maskHeight);
  for(let i=0;i<lies.length;i++)lies[i]=(i%layout.maskWidth-600)/20>=edge?6:1;
  return createHole(2,layout,new Float32Array(24),lies,course);
}

test('Alpine catches the blended sand edge and leaves the adjacent grass alone',()=>{
  const hole=flatHole(0,'alpine');
  assert.equal(surface(hole,-.025,0),'fairway');
  assert.equal(surface(hole,-.004,0),'sand');
  assert.equal(surface(hole,.025,0),'sand');
});

test('Rapier arrests a fast roll and a second landing after a fairway bounce',async t=>{
  const engine=await loadRapier();
  const plane=y=>new Mesh(new PlaneGeometry(60,10).rotateX(-Math.PI/2).translate(0,y,0));
  for(const [label,edge] of [['PT',0],['DR',10.6]]){
    const hole=flatHole(edge);
    const physics=makeGroundPhysics(engine,hole,plane(0),plane(-1),plane(-2),.0084,.008,visibleBallRadius);
    t.after(()=>physics.dispose());
    const state={x:label==='PT'?-.1:-10,z:0};
    const shot=makeShot(hole,clubs.find(c=>c.label===label),state,0,1);
    if(label==='PT')physics.startPutt(shot);
    else physics.startFlight(shot);
    let entry,landing;
    for(let i=0;i<1200;i++){
      const result=physics.advance(state);
      if(result==='landed')landing=surface(hole,state.x,state.z);
      const height=(physics.pose.y-visibleBallRadius)*metresPerUnit;
      if(!entry&&state.x>=edge&&height<.01)entry={x:state.x,tick:i};
      if(entry)assert.ok(height<.01,'no rebound');
      if(result==='stopped'){
        assert.ok(entry);
        assert.ok((state.x-entry.x)*metresPerUnit<.10);
        assert.ok((i-entry.tick)/120<.15);
        assert.equal(surface(hole,state.x,state.z),'sand');
        break;
      }
      assert.ok(i<1199,'ball must settle');
    }
    if(label==='DR')assert.equal(landing,'fairway');
  }
});

test('classic solver kills bounce and spin on sand and brakes a fast roll',()=>{
  const hole=flatHole(0);
  const hit=landingResponse(hole,.1,0,{vx:3,vy:-2,vz:0},{landingSpin:1},false);
  assert.deepEqual(hit,{vx:0,vy:0,vz:0,hop:0});
  const ball={x:0,z:0,vx:1,vz:0};
  for(let i=0;i<15;i++)roll(hole,ball,1/120);
  assert.equal(ball.vx,0);
  assert.ok(ball.x*metresPerUnit<.1);
});

test('server shots settle at first sand contact and a wedge can escape on both courses',async t=>{
  t.mock.method(Math,'random',()=>.5);
  for(const [course,number,power] of [['augusta',1,.99],['alpine',5,.84]]){
    const hole=await loadHole(course,number);
    const {entry,animation}=await simulate(number,null,{label:'DR',direction:-1.61,power,curve:0,tee:0},course);
    assert.equal(surface(hole,entry.x,entry.z),'sand');
    assert.ok(animation.landing>0);
    assert.ok((animation.frames.length/3-1)/60-animation.landing<.04);
    const recovery=await simulate(number,entry,{label:'SW',direction:-1.57,power:.7,curve:0,tee:0},course);
    assert.ok(Math.hypot(recovery.entry.x-entry.x,recovery.entry.z-entry.z)*metresPerUnit>30);
  }
});
