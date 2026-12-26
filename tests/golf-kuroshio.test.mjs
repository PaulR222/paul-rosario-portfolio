import assert from 'node:assert/strict';
import test from 'node:test';
import {readFile} from 'node:fs/promises';
import {courseScores,kuroshioHoles,readRound,roundUrl,selectedCourse,startsRound} from '../public/golf/v1/front-nine.mjs';
import {ground,surface,gap,yardsPerUnit} from '../public/golf/v1/course-model.mjs';
import {PerspectiveCamera} from '../public/golf/v1/vendor/three.module.min.js';
import {flyover} from '../public/golf/v1/kuroshio/flyover.mjs';
import {terrainUrl} from '../public/golf/v1/assets.mjs';
import {validate} from '../scripts/kuroshio/validate.mjs';
import {simulate} from '../src/golf/simulate.mjs';

test('Kuroshio menu, isolated guest cards and links to both nines',async()=>{
  const page=await readFile('public/golf/index.html','utf8');
  assert.match(page,/id="kuroshio"/);
  assert.match(page,/id="kuroshio-stats"/);
  assert.match(page,/id="kuroshio-guide" href="\/golf\/kuroshio\.html"/);
  const guide=await readFile('public/golf/kuroshio.html','utf8');
  assert.match(guide,/id="hole-template"/);
  assert.match(guide,/id="gallery"/);
  assert.equal(kuroshioHoles.length,18);
  const sums=holes=>[holes.reduce((n,h)=>n+h.par,0),holes.reduce((n,h)=>n+h.yards,0)];
  assert.deepEqual(sums(kuroshioHoles.slice(0,9)),[36,3468]);
  assert.deepEqual(sums(kuroshioHoles.slice(9)),[36,3503]);
  const start=new URLSearchParams('course=kuroshio&quality=high&flyover=1&mode=match&scores=4,4');
  assert.equal(startsRound(start),true);
  assert.deepEqual(readRound(start),{number:1,scores:null});
  for(const {number} of kuroshioHoles){
    const photo=await readFile('public/golf/v1/kuroshio/views/hole-'+number+'.webp');
    assert.equal(photo.toString('ascii',8,12),'WEBP');
    const next=new URLSearchParams(roundUrl(start,{number}));
    assert.equal(selectedCourse(next),'kuroshio');
    assert.equal(next.get('quality'),'high');
    assert.equal(next.has('flyover'),false);
    assert.equal(next.has('scores'),false);
    assert.deepEqual(readRound(next),{number,scores:null});
    assert.ok(terrainUrl(number,'heights.bin','kuroshio').pathname.endsWith('/kuroshio/terrain/hole-'+number+'-heights.bin'));
  }
  assert.equal(readRound(new URLSearchParams('course=kuroshio&hole=19')).number,1);
  assert.equal(selectedCourse(new URLSearchParams('course=constructor')),'augusta');
  for(const id of ['alpine','augusta']){
    const other=courseScores(new URLSearchParams({course:id}));
    assert.notEqual(other.key,courseScores(start).key);
    assert.notEqual(other.bestKey(7),courseScores(start).bestKey(7));
    assert.notEqual(other.previousKey,courseScores(start).previousKey);
  }
});

test('Kuroshio terrain exports, hazards, routes and flyovers agree',async()=>{
  const camera=new PerspectiveCamera();
  const signatures=[];
  for(const entry of kuroshioHoles){
    const hole=await validate(entry);
    const tour=flyover(hole);
    assert.ok(tour.guide&&tour.duration>0);
    for(let tick=0;tick<=120;tick++){
      tour.render(camera,tick%2?.46:1.8,tick/120);
      const {x,y,z}=camera.position;
      const pond=hole.feature==='lake'&&tick/120<.34&&surface(hole,x,z)==='water';
      assert.ok(y-ground(hole,x,z)>(pond?.45:.9),entry.name+' flyover clearance');
      for(const [u,v,s] of hole.trees){
        if(Math.hypot(x-u,z-v)<.8)assert.ok(y>ground(hole,u,v)+1.38*s,entry.name+' canopy');
      }
    }
    if(['lake','caldera','stack'].includes(hole.feature))signatures.push(entry.number);
    if(hole.feature==='fork'){
      assert.equal(hole.paths.length,2);
      const [[a],[b]]=hole.paths;
      assert.ok(a[0]<0&&b[0]>0);
      assert.equal(surface(hole,(a[0]+b[0])/2,(a[1]+b[1])/2),'water');
    }
    if(hole.id==='comb')assert.equal(hole.bunkers.length,15);
  }
  assert.deepEqual(signatures,[7,12,17]);
});

test('Kuroshio island carries, water and lava penalties, and replays use ranked physics',async t=>{
  t.mock.method(Math,'random',()=>.5);
  for(const [n,label,direction,power] of [[7,'7I',-1.69515,.924],[12,'4I',-1.37851,.94873],[17,'4H',-1.8428,.95082]]){
    const hole=await validate(kuroshioHoles[n-1]);
    const input={label,direction,power,curve:0,tee:0};
    const missed=await simulate(n,null,{...input,power:.62},'kuroshio');
    // Lava uses the shared water hazard in physics, with its own effect and sound.
    assert.equal(missed.animation.penalty,'water');
    assert.equal(missed.entry.strokes,2);
    assert.deepEqual([missed.entry.x,missed.entry.z],hole.tee);
    const landed=await simulate(n,missed.entry,input,'kuroshio');
    assert.equal(landed.animation.penalty,null);
    assert.ok(landed.animation.landing>0);
    assert.equal(landed.entry.strokes,3);
    assert.equal(surface(hole,landed.entry.x,landed.entry.z),'green');
  }
  assert.equal(await simulate(19,null,{},'kuroshio'),null);
});

// Centered strikes from a test round. Accept the whole area around the pin
// instead of relying on exact bounces or a particular putt dropping.
const approaches=[
  [1, [['3W',-1.60045,.84178],['7I',-1.31520,.88235]]],
  [2, [['3W',-1.37099,.91854],['5I',-1.82607,.93414]]],
  [3, [['6I',-1.27975,.96843]]],
  [4, [['5W',-1.88835,.86586],['5I',-1.28661,.86756],['PW',-1.36758,.84465]]],
  [5, [['4I',-1.73744,.91609],['6I',-1.55781,.93815]]],
  [6, [['3W',-1.33215,.88899],['5I',-1.63264,.85394]]],
  [7, [['7I',-1.69515,.92394]]],
  [8, [['5W',-1.72561,.93218],['5I',-1.17419,1],['8I',-1.74741,.93483]]],
  [9, [['3W',-1.56718,.81024],['6I',-1.99411,.85313]]],
  [10, [['5W',-1.83074,.89645],['8I',-1.40348,.84591]]],
  [11, [['5W',-1.59417,.83703],['5I',-1.08658,.89582],['9I',-1.85436,.81161]]],
  [12, [['4I',-1.37851,.94873]]],
  [13, [['4I',-1.37475,.85636],['PW',-1.99539,.90992]]],
  [14, [['3W',-1.69853,.90437],['4H',-1.19430,.93297]]],
  [14, [['3W',-1.35610,.89237],['4H',-1.62621,.90713]]],
  [15, [['3W',-1.45558,.94156],['6I',-1.85552,.98058]]],
  [16, [['3W',-1.69281,.94963],['5I',-1.15411,.97743]]],
  [17, [['4H',-1.84280,.95082]]],
  [18, [['5W',-1.87073,.86834],['6I',-1.24354,.89624],['PW',-.99102,.87189]]],
];

test('every green is reachable in regulation, including both routes on Twin Tides',async t=>{
  t.mock.method(Math,'random',()=>.5);
  const lanes=new Set();
  assert.equal(new Set(approaches.map(([n])=>n)).size,kuroshioHoles.length);
  for(const [n,shots] of approaches){
    const {cup}=JSON.parse(await readFile(terrainUrl(n,'layout.json','kuroshio')));
    const {name,par}=kuroshioHoles[n-1];
    let lie=null;
    for(const [label,direction,power] of shots){
      const {entry,animation}=await simulate(n,lie,{label,direction,power,curve:0,tee:0},'kuroshio');
      assert.equal(animation.penalty,null,name+' '+label);
      if(n===14&&!lie)lanes.add(Math.sign(entry.x));
      lie=entry;
    }
    assert.equal(lie.strokes,par-2);
    assert.ok(gap(lie.x,lie.z,cup)*yardsPerUnit<8,name+' approach off line');
  }
  assert.deepEqual(lanes,new Set([-1,1]));
});
