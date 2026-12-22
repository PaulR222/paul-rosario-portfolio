import assert from 'node:assert/strict';
import test from 'node:test';
import {readFile} from 'node:fs/promises';
import {launchHeading} from '../public/golf/v1/swing.mjs';

const samples=(...values)=>()=>values.shift();

test('shot spread is centered, bounded by lie, and never applied to putts',()=>{
  const aim=-1.27;
  const iron={label:'7I',group:'Irons',flight:1.69},putter={label:'PT',group:'Putter',flight:0};
  for(const [lie,limit] of Object.entries({tee:.012,fairway:.015,firstCut:.020,rough:.025,tallRough:.033,sand:.04})){
    assert.equal(launchHeading(aim,lie,putter,assert.fail),aim);
    assert.equal(launchHeading(aim,lie,iron,samples(.5,.5)),aim);
    for(const side of [-1,1]){
      const random=side<0?samples(0,1):samples(1,0);
      const angle=launchHeading(aim,lie,iron,random);
      assert.ok(Math.abs(Math.sin(angle-aim)-side*limit)<1e-12);
    }
  }
  assert.equal(launchHeading(aim,'green',putter,assert.fail),aim);
});

test('a single launch offset rotates a straight shot, draw or fade without changing carry or spin',async t=>{
  t.mock.method(globalThis,'fetch',async url=>new Response(await readFile(url)));
  const {clubs,hole,makeShot,flightPoint}=await import('../public/golf/v1/course.mjs');
  const start={x:hole.tee[0],z:hole.tee[1]};
  const aim=-Math.PI/2;
  for(const curve of [-.5,0,.5]){
    const center=makeShot(hole,clubs[0],start,aim,1,curve);
    for(const side of [-1,1]){
      const heading=launchHeading(aim,'tee',clubs[0],samples(.5+side*.4,.5));
      const shot=makeShot(hole,clubs[0],start,heading,1,curve);
      assert.equal(shot.turn,center.turn);
      assert.equal(shot.carry,center.carry);
      assert.equal(shot.duration,center.duration);
      assert.equal(Math.sign(shot.endX-center.endX),side);
      if(curve)assert.equal(Math.sign(shot.endX-start.x),Math.sign(curve));
      for(const fraction of [.25,.5,1]){
        const time=shot.duration*fraction;
        const {x,z}=flightPoint(center,time);
        const actual=flightPoint(shot,time);
        const angle=heading-aim;
        const expectedX=start.x+(x-start.x)*Math.cos(angle)-(z-start.z)*Math.sin(angle);
        assert.ok(Math.abs(actual.x-expectedX)<1e-10);
      }
    }
  }
});
