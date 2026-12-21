import assert from 'node:assert/strict';
import test from 'node:test';
import {courseHoles,readRound,roundUrl,startsRound} from '../public/golf/v1/front-nine.mjs';

test('ordinary visits show the course menu and Augusta starts on Hole 1',()=>{
  for(const query of ['', 'quality=performance','utm_source=share','hole=0','hole=19','hole=bad']){
    const options=new URLSearchParams(query);
    assert.equal(startsRound(options),false);
    const selected=new URLSearchParams(roundUrl(options,{number:1}));
    assert.equal(startsRound(selected),true);
    assert.equal(readRound(selected).number,1);
    assert.equal(selected.get('quality'),options.get('quality'));
  }
});

test('hole changes, matches, putting practice and diagnostics bypass course selection',()=>{
  for(const {number} of courseHoles){
    const options=new URLSearchParams(roundUrl(new URLSearchParams(),{number}));
    assert.equal(startsRound(options),true);
    assert.equal(readRound(options).number,number);
  }
  for(const query of ['mode=match','mode=match&scores=4,5','practice=putting','debug=performance&benchmark=1']){
    assert.equal(startsRound(new URLSearchParams(query)),true);
  }
});
