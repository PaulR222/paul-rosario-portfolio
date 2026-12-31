import assert from 'node:assert/strict';
import test from 'node:test';
import {readFile} from 'node:fs/promises';
import {simulate} from '../src/golf/simulate.mjs';

test('server playback launches along the chosen aim for every club type',async()=>{
  for(const label of ['DR','5W','3H','4I','9I','SW','PT']){
    for(const direction of [-1.57,-1.45]){
      const result=await simulate(1,null,{label,direction,power:.5,curve:0,tee:0});
      assert.equal(result.animation.heading,direction,label);
    }
  }
});

test('changing aim rotates a straight shot, draw or fade without changing carry or spin',async t=>{
  t.mock.method(globalThis,'fetch',async url=>new Response(await readFile(url)));
  const {clubs,hole,makeShot,flightPoint}=await import('../public/golf/v1/course.mjs');
  const start={x:hole.tee[0],z:hole.tee[1]};
  const aim=-Math.PI/2;
  for(const curve of [-.5,0,.5]){
    const center=makeShot(hole,clubs[0],start,aim,1,curve);
    for(const side of [-1,1]){
      const heading=aim+side*.008;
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
