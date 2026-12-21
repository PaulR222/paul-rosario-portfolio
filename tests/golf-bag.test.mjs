import assert from 'node:assert/strict';
import test from 'node:test';
import {readFile} from 'node:fs/promises';

test('bag map preserves distance and direction for hole and rotated green views',async t=>{
  t.mock.method(globalThis,'fetch',async url=>new Response(await readFile(url)));
  const {planProjection}=await import('../public/golf/v1/bag.mjs');
  const {hole,yardsPerUnit}=await import('../public/golf/v1/course.mjs');
  for(const [width,height] of [[279,429],[135,192],[220,144]]){
    for(const angle of [-Math.PI/2,0,Math.PI/2,Math.PI,.73,-2.15]){
      const upX=Math.cos(angle),upZ=Math.sin(angle);
      const pin=hole.cup;
      const ball={x:pin[0]-upX*1.4,z:pin[1]-upZ*1.4};
      const green=planProjection({upX,upZ,depth:8},ball,pin,width,height);
      const [px,py]=green.point(...pin);
      const [bx,by]=green.point(ball.x,ball.z);
      assert.ok(Math.abs(px-bx)<1e-8&&py<by&&py>=0&&by<=height);
      // A target right of the flag must stay to the golfer's right on the course.
      const [x,z]=green.world(px+green.scale*.3,py);
      assert.ok(Math.abs(x-(pin[0]-upZ*.3))<1e-8);
      assert.ok(Math.abs(z-(pin[1]+upX*.3))<1e-8);
    }
    const [x,z]=hole.tee;
    const plan=planProjection({upX:0,upZ:-1,depth:hole.length+.8},{x,z},hole.cup,width,height);
    const [a,b]=plan.world(width/2,height/2);
    assert.ok(Math.abs(Math.hypot(x-a,z-b)*yardsPerUnit-hole.distance*yardsPerUnit/2)<1e-8);
    for(const target of [hole.tee,hole.cup,[1,-5],[-.73,9]]){
      const [tx,tz]=plan.world(...plan.point(...target));
      assert.ok(Math.hypot(tx-target[0],tz-target[1])<1e-8);
    }
  }
});

test('automatic bag modes skip the green and fringe and respect the exact teeing spot',async t=>{
  t.mock.method(globalThis,'fetch',async url=>new Response(await readFile(url)));
  const {autoOpenBag}=await import('../public/golf/v1/bag.mjs');
  const tee=[2,11],start={x:2,z:11},nearby={x:2,z:10.99};
  for(const mode of ['on','tee','off']){
    assert.equal(autoOpenBag(mode,start,tee,'tee',400),mode!=='off');
    assert.equal(autoOpenBag(mode,nearby,tee,'tee',400),mode==='on');
    const approach={x:0,z:-8};
    assert.equal(autoOpenBag(mode,approach,tee,'green',0),false);
    for(const lie of ['fairway','firstCut']){
      assert.equal(autoOpenBag(mode,approach,tee,lie,1.5),false);
      assert.equal(autoOpenBag(mode,approach,tee,lie,1.51),mode==='on');
    }
    assert.equal(autoOpenBag(mode,approach,tee,'rough',.3),mode==='on');
  }
});
