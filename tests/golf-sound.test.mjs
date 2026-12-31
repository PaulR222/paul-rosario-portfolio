import assert from 'node:assert/strict';
import test from 'node:test';
import {readFile} from 'node:fs/promises';
import {clubs} from '../public/golf/v1/course-model.mjs';
import {impactSound} from '../public/golf/v1/sound.mjs';

test('the bag and club impacts have playable recordings for every club',async()=>{
  const expected={
    'Driver and woods':'drive',Hybrids:'hybrid',Irons:'iron',Wedges:'strike',Putter:'putt',
  };
  for(const club of clubs){
    const sound=expected[club.group];
    assert.equal(impactSound(club,1,club.carry),sound,club.label);
    assert.equal(impactSound(club,.4,20),club.group==='Wedges'?'chip':sound,club.label);
  }
  for(const name of ['clubs','chip',...Object.values(expected)]){
    const bytes=await readFile(new URL('../public/golf/v1/audio/'+name+'.wav',import.meta.url));
    assert.equal(bytes.toString('ascii',8,12),'WAVE',name);
    assert.ok(bytes.length>44,name);
  }
});
