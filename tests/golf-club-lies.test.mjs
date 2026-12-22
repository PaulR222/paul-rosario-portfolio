import assert from 'node:assert/strict';
import test from 'node:test';
import {clubPlay} from '../public/golf/v1/club-play.mjs';
import {launchHeading} from '../public/golf/v1/swing.mjs';

test('club choices, auto-selection and shot physics agree across lies',async t=>{
  // A long, flat hole with one row per lie and a green at the far end.
  const layout={width:10,length:40,tee:[0,16],cup:[0,-16],
    maskWidth:10,maskHeight:40,elevationWidth:10,elevationHeight:40};
  const mask=new Uint8Array(400).fill(1);
  for(const [z,code] of [[16,0],[14,2],[13,3],[12,4],[11,6],[-16,5]]){
    mask.fill(code,(z+20)*10,(z+21)*10);
  }
  t.mock.method(globalThis,'fetch',async url=>{
    if(url.pathname.endsWith('layout.json'))return Response.json(layout);
    if(url.pathname.endsWith('lies.bin'))return new Response(mask);
    if(url.pathname.endsWith('heights.bin'))return new Response(new Float32Array(400));
    throw new Error('Unexpected course asset');
  });
  const {clubs,hole,onTee,surface,suggestedClub,makeShot,yardsPerUnit,lieAdjustment}=
    await import('../public/golf/v1/course.mjs');
  const club=label=>clubs.find(c=>c.label===label);
  assert.deepEqual(clubs.map(c=>c.carry),[285,255,235,220,205,195,185,172,160,147,135,120,105,85,65,0]);
  for(const [x,z,suggestion,blocked,risky] of [
    [0,16,'DR',[],[]],
    [.1,16,'3W',['DR'],[]], // still tee turf, but no longer teed up
    [0,15,'3W',['DR'],[]],
    [0,14,'3W',['DR'],[]],
    [0,13,'5W',['DR'],['3W']],
    [0,12,'6I',['DR','3W','5W'],['3H','4H','4I','5I']],
    [0,11,'SW',['DR','3W','5W','3H','4H'],['4I','5I']],
    [0,-14,'LW',['DR'],[]],
    [0,-14.95,'PT',['DR'],[]],
    [0,-16,'PT',['DR'],[]],
  ]){
    const lie=surface(hole,x,z);
    const listed=flag=>clubs.filter(c=>clubPlay(lie,c,onTee(hole,x,z))[flag]).map(c=>c.label);
    assert.deepEqual(listed('blocked'),blocked,lie);
    assert.deepEqual(listed('risky'),risky,lie);
    assert.equal(clubs[suggestedClub(hole,x,z)].label,suggestion,lie);
  }
  for(const [z,label,loss,spread] of [
    [15,'3W',0,.015],[13,'3W',16,.050],[13,'5W',12,.025],[13,'3H',7,.020],
    [12,'4H',15,.045],[12,'4I',24,.055],[12,'6I',18,.033],[11,'5I',40,.065],[11,'SW',30,.040],
  ]){
    const c=club(label),lie=surface(hole,0,z);
    const shot=makeShot(hole,c,{x:0,z},0,1);
    assert.ok(Math.abs(shot.carry*yardsPerUnit-c.carry*(1-loss/100))<1e-8);
    assert.equal(lieAdjustment(lie,c),loss?'−'+loss+'%':'');
    const samples=[1,0];
    assert.ok(Math.abs(Math.sin(launchHeading(0,lie,c,()=>samples.shift()))-spread)<1e-10);
  }
});
