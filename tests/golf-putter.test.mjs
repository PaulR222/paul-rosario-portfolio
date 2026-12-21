import assert from 'node:assert/strict';
import test from 'node:test';
import {Mesh, PlaneGeometry} from '../public/golf/v1/vendor/three.module.min.js';

test('putter pullback and both solvers agree on a flat green',async t=>{
  // Isolate the stroke from real course slopes, fringe and the cup.
  const layout={width:20,length:30,cup:[0,0],tee:[0,5],
    maskWidth:16,maskHeight:16,elevationWidth:16,elevationHeight:16};
  t.mock.method(globalThis,'fetch',async url=>{
    if(url.pathname.endsWith('layout.json'))return Response.json(layout);
    if(url.pathname.endsWith('lies.bin'))return new Response(new Uint8Array(256).fill(5));
    if(url.pathname.endsWith('heights.bin'))return new Response(new Float32Array(256));
    throw new Error('Unexpected course asset');
  });
  const {clubs,hole,makeShot,basePuttFeet,metresPerUnit,estimatedYards,yardsPerUnit}=await import('../public/golf/v1/course.mjs');
  const {makeGroundPhysics,loadRapier}=await import('../public/golf/v1/ground-physics.mjs');
  const plane=y=>new Mesh(new PlaneGeometry(20,30).rotateX(-Math.PI/2).translate(0,y,0));
  const physics=makeGroundPhysics(await loadRapier(),hole,plane(0),plane(-1),plane(-2),.0084,.008,.04267/metresPerUnit);
  t.after(()=>physics.dispose());
  const putter=clubs.find(club=>club.label==='PT');
  assert.equal(basePuttFeet(0),0);
  assert.equal(basePuttFeet(1),100);
  assert.equal(basePuttFeet(1.1),100);
  assert.equal(Math.round(basePuttFeet(.25)),3);
  for(const power of [.25,.5,.75,1]){
    const state={x:-2,z:1};
    const shot=makeShot(hole,putter,state,0,power);
    const feet=basePuttFeet(power);
    assert.ok(Math.abs(estimatedYards(hole,shot)*3-feet)<1);
    physics.startPutt(shot);
    let outcome;
    for(let tick=0;tick<1800&&outcome!=='stopped';tick++)outcome=physics.advance(state);
    physics.stop();
    assert.equal(outcome,'stopped');
    const actual=(state.x-shot.x)*yardsPerUnit*3;
    assert.ok(Math.abs(actual-feet)<1,`expected ${feet} ft, rolled ${actual} ft`);
    if(power===1)assert.equal(Math.round(actual),100);
  }
});
