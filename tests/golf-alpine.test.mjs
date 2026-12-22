import test from 'node:test';
import assert from 'node:assert/strict';
import {alpineHoles} from '../public/golf/v1/alpine/holes.mjs';
import {surface,yardsPerUnit} from '../public/golf/v1/course-model.mjs';
import {validate} from '../scripts/alpine/validate.mjs';
import {simulate} from '../src/golf/simulate.mjs';

test('Alpine terrain, trees, hazards and landing zones agree with the nine-hole roster',async()=>{
  const wet=[];
  for(const entry of alpineHoles){
    const hole=await validate(entry);
    if(hole.water)wet.push(entry.number);
    if(entry.id==='alpenglow'){
      // The two fairways should merge around the grove, without a tall-rough strip.
      for(let yard=180;yard<=268;yard++){
        const z=hole.tee[1]+(hole.cup[1]-hole.tee[1])*yard/entry.yards;
        for(let x=-9;x<=9;x++)assert.notEqual(surface(hole,x/yardsPerUnit,z),'tallRough');
      }
    }
    if(entry.id==='quarry')assert.equal(hole.bunkers.length,15);
  }
  assert.deepEqual(wet,[4,6,7,9]);
});

test('Alpine lake and stream shots cost a stroke and replay from the tee',async t=>{
  t.mock.method(Math,'random',()=>.5);
  for(const [number,label,power,direction] of [[4,'7I',.72,-1.45],[6,'DR',.85,-.99],[7,'9I',.85,-1.87]]){
    const hole=await validate(alpineHoles[number-1]);
    const shot=await simulate(number,null,{label,direction,power,tee:0,curve:0},'alpine');
    assert.equal(shot.animation.penalty,'water');
    assert.ok(shot.animation.landing>0);
    assert.deepEqual(shot.entry,{x:hole.tee[0],z:hole.tee[1],strokes:2,completed:false});
  }
});
