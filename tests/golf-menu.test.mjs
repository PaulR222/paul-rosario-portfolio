import assert from 'node:assert/strict';
import test from 'node:test';
import {readFile} from 'node:fs/promises';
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

test('Alpine has nine holes with independent saves and terrain',async()=>{
  const {alpineHoles,isAlpine,courseScores}=await import('../public/golf/v1/front-nine.mjs');
  const alpine=new URLSearchParams('course=alpine&quality=high&physics=classic');
  const augusta=new URLSearchParams('hole=1');
  assert.equal(startsRound(alpine),true);
  assert.equal(isAlpine(augusta),false);
  assert.equal(alpineHoles.length,9);
  assert.equal(alpineHoles.reduce((n,h)=>n+h.par,0),36);
  assert.equal(alpineHoles.reduce((n,h)=>n+h.yards,0),3532);
  assert.equal(courseHoles.length,18);
  const {terrainUrl}=await import('../public/golf/v1/assets.mjs');
  assert.equal(terrainUrl(1,'layout.json','alpine').href,terrainUrl(1,'layout.json').href);
  assert.ok(terrainUrl(7,'layout.json','alpine').pathname.endsWith('alpine/terrain/hole-7-layout.json'));
  assert.ok(terrainUrl(7,'layout.json').pathname.endsWith('terrain/pampas-layout.json'));
  assert.equal(courseScores(alpine).bestKey(1),'landing-spot-alpine-best-1');
  for(const {number} of alpineHoles){
    const next=new URLSearchParams(roundUrl(alpine,{number}));
    assert.deepEqual(readRound(next),{number,scores:null});
  }
  for(const extra of ['&mode=match&scores=5,6','&hole=10','&hole=18','&ranked=1&leaders=1&resume=1']){
    const current=new URLSearchParams(alpine.toString()+extra);
    assert.deepEqual(readRound(current),{number:1,scores:null});
    const next=new URLSearchParams(roundUrl(current,{number:2,scores:[5]}));
    assert.equal(next.toString(),'course=alpine&quality=high&physics=classic&hole=2');
  }
  assert.notEqual(courseScores(alpine).key,courseScores(augusta).key);
  for(const {number} of courseHoles){
    assert.notEqual(courseScores(alpine).bestKey(1),courseScores(augusta).bestKey(number));
  }
  assert.equal(courseScores(augusta).bestKey(7),'landing-spot-pampas-best');
});

test('Alpine opens at golden hour and daylight can be reversed without adding lights',async()=>{
  const {Scene,FogExp2}=await import('../public/golf/v1/vendor/three.module.min.js');
  const {golden,installLight,setLight}=await import('../public/golf/v1/alpine/light.mjs');
  const scene=new Scene();
  scene.fog=new FogExp2();
  const sun=installLight(scene);
  const look=()=>({position:sun.position.clone(),intensity:sun.intensity,color:sun.color.getHex(),
    fog:scene.fog.color.getHex(),shadowTop:sun.shadow.camera.top});
  const sunset=look();
  assert.equal(golden.value,1);
  setLight(scene,false);
  assert.equal(golden.value,0);
  assert.ok(sun.position.y>sunset.position.y);
  assert.notEqual(scene.fog.color.getHex(),sunset.fog);
  setLight(scene,true);
  assert.equal(golden.value,1);
  assert.deepEqual(look(),sunset);
  assert.equal(scene.children.length,2);
});

test('Alpine keeps the same tee shot and 4 mph wind in both lighting modes',async t=>{
  const {Scene,FogExp2}=await import('../public/golf/v1/vendor/three.module.min.js');
  const {installLight,setLight}=await import('../public/golf/v1/alpine/light.mjs');
  const scene=new Scene();
  scene.fog=new FogExp2();
  installLight(scene);
  globalThis.location=new URL('http://localhost/golf/?course=alpine&hole=1');
  t.after(()=>{delete globalThis.location;});
  t.mock.method(globalThis,'fetch',async url=>new Response(await readFile(url)));
  const {hole,clubs,makeShot}=await import('../public/golf/v1/course.mjs?test=alpine');
  const [x,z]=hole.tee;
  const drive=()=>makeShot(hole,clubs[0],{x,z},-Math.PI/2,1,0,0);
  assert.deepEqual(hole.wind,[.8,-.6]);
  const sunset=drive();
  setLight(scene,false);
  assert.deepEqual(drive(),sunset);
  assert.deepEqual(hole.wind,[.8,-.6]);
  setLight(scene,true);
});
