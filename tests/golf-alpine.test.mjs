import test from 'node:test';
import assert from 'node:assert/strict';
import {alpineHoles} from '../public/golf/v1/alpine/holes.mjs';
import {readFile} from 'node:fs/promises';
import {terrainUrl} from '../public/golf/v1/assets.mjs';
import {createHole,fairwayX,surface,yardsPerUnit} from '../public/golf/v1/course-model.mjs';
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

test('Alpine 1 clears the tee exit and forward tee without altering Augusta',async()=>{
  const load=name=>readFile(terrainUrl(1,name,'alpine'));
  const data=JSON.parse(await load('layout.json'));
  const raw=await load('heights.bin'),lies=await load('lies.bin');
  const heights=new Float32Array(raw.buffer,raw.byteOffset,raw.length/4);
  const augusta=createHole(1,data,heights,lies);
  const alpine=createHole(1,data,heights,lies,'alpine');
  const lie=(hole,yards,offset=0)=>{
    const z=hole.tee[1]-yards/yardsPerUnit;
    return surface(hole,fairwayX(hole,z)+offset/yardsPerUnit,z);
  };
  assert.equal(lie(augusta,36),'tallRough');
  assert.equal(lie(augusta,78),'tee');
  assert.equal(lie(alpine,0),'tee');
  assert.equal(lie(alpine,36,16),'tallRough');
  for(let yard=30;yard<=42;yard++)assert.equal(lie(alpine,yard),'rough');
  for(let yard=70;yard<=90;yard++){
    for(let side=-6;side<=6;side++)assert.equal(lie(alpine,yard,side),'fairway');
  }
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
