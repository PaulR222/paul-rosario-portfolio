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

test('the bag opens automatically except on the green and fringe',async t=>{
  t.mock.method(globalThis,'fetch',async url=>new Response(await readFile(url)));
  const {autoOpenBag}=await import('../public/golf/v1/bag.mjs');
  assert.equal(autoOpenBag('tee',400),true);
  assert.equal(autoOpenBag('green',0),false);
  for(const lie of ['fairway','firstCut']){
    assert.equal(autoOpenBag(lie,1.5),false);
    assert.equal(autoOpenBag(lie,1.51),true);
  }
  assert.equal(autoOpenBag('rough',.3),true);
  assert.equal(autoOpenBag('sand',.3),true);
});

test('bag measures each leg through an off-line target in whole yards or feet',async t=>{
  t.mock.method(globalThis,'fetch',async url=>new Response(await readFile(url)));
  const {planDistances}=await import('../public/golf/v1/bag.mjs');
  const ball={x:0,z:0},target=[3,4],pin=[3,6];
  assert.deepEqual(planDistances(ball,target,pin,false),['70 yd','28 yd']);
  assert.deepEqual(planDistances(ball,target,pin,true),['210 ft','84 ft']);
  assert.deepEqual(planDistances(ball,[0,.13],[0,.16],true),['5 ft','1 ft']);
});

test('bag labels fit a narrow map near the flag, edges and clear button',async t=>{
  t.mock.method(globalThis,'fetch',async url=>new Response(await readFile(url)));
  const {tagPosition}=await import('../public/golf/v1/bag.mjs');
  const w=142,h=226,px=71,py=21;
  for(const [x,y] of [[72,23],[1,1],[140,80],[80,186],[15,220]]){
    const occupied=[[px-2,py-18,px+14,py+2],[65,199,77,211],[78,190,w,h],[x-7,y-7,x+7,y+7]];
    for(const [cx,cy,width] of [[x,y,48],[(x+px)/2,(y+py)/2,61]]){
      const box=tagPosition(cx,cy,width,20,w,h,occupied);
      const [left,top,right,bottom]=box;
      assert.ok(left>=0&&top>=0&&right<=w&&bottom<=h);
      for(const [a,b,c,d] of occupied)assert.ok(right<=a||bottom<=b||left>=c||top>=d);
      occupied.push(box);
    }
  }
});

test('bag limits off-axis targets to each club while preserving direction and short shots',async t=>{
  t.mock.method(globalThis,'fetch',async url=>new Response(await readFile(url)));
  const {limitTarget,planDistances}=await import('../public/golf/v1/bag.mjs');
  const {clubs,gap,yardsPerUnit}=await import('../public/golf/v1/course.mjs');
  const ball={x:2,z:11},near=[2.2,10],far=[32,-29];
  const driver=clubs.find(c=>c.label==='DR');
  const drive=limitTarget(ball,far,driver);
  assert.equal(planDistances(ball,drive,far,false)[0],'285 yd');
  for(const club of clubs){
    const spot=limitTarget(ball,drive,club);
    const yards=club.flight?club.carry:100/3;
    assert.ok(Math.abs(gap(ball.x,ball.z,spot)*yardsPerUnit-yards)<1e-9);
    assert.ok(Math.abs((spot[0]-ball.x)*4+(spot[1]-ball.z)*3)<1e-9);
    assert.ok(spot[0]>ball.x);
    assert.deepEqual(limitTarget(ball,near,club),near);
    assert.deepEqual(limitTarget(ball,spot,driver),spot);
  }
});

test('dragging the target selects for the new yardage in both directions',async t=>{
  t.mock.method(globalThis,'fetch',async url=>new Response(await readFile(url)));
  const {planTarget}=await import('../public/golf/v1/bag.mjs');
  const {clubs,gap,yardsPerUnit}=await import('../public/golf/v1/course.mjs');
  const {clubPlay}=await import('../public/golf/v1/club-play.mjs');
  const ball={x:2,z:11};
  const plays=lie=>clubs.map(club=>clubPlay(lie,club,lie==='tee'));
  const tee=plays('tee');
  assert.equal(planTarget(ball,[ball.x,ball.z],tee),null);
  for(const [yards,label] of [[40,'LW'],[160,'7I'],[165,'6I'],[172,'6I'],[173,'5I'],
    [205,'4H'],[275,'DR'],[165,'6I'],[80,'SW'],[165,'6I']]){
    const point=[ball.x+.6*yards/yardsPerUnit,ball.z-.8*yards/yardsPerUnit];
    const {index,target}=planTarget(ball,point,tee);
    assert.equal(clubs[index].label,label);
    assert.ok(gap(...point,target)<1e-9);
  }
  for(const [lie,yards,label,reach] of [
    ['tee',350,'DR',285],['fairway',280,'3W',255],['rough',165,'4I',165],
    ['tallRough',140,'6I',140],['tallRough',200,'3H',220*.85],['sand',150,'6I',172*.70],
    ['green',12,'PT',12],['fairway',12,'LW',12],
  ]){
    const point=[ball.x,ball.z-yards/yardsPerUnit];
    const {index,target}=planTarget(ball,point,plays(lie),lie==='green');
    assert.equal(clubs[index].label,label,lie);
    assert.ok(Math.abs(gap(ball.x,ball.z,target)*yardsPerUnit-reach)<1e-8);
  }
});

test('dotted reach follows the pin-facing half of the maximum carry circle',async t=>{
  t.mock.method(globalThis,'fetch',async url=>new Response(await readFile(url)));
  const {drawReach,longestPlay,planTarget}=await import('../public/golf/v1/bag.mjs');
  const {clubPlay}=await import('../public/golf/v1/club-play.mjs');
  const {clubs,yardsPerUnit}=await import('../public/golf/v1/course.mjs');
  const scale=11,x=80,y=112;
  for(const [lie,tee,label,yards] of [
    ['tee',true,'DR',285],['tee',false,'3W',255],['fairway',false,'3W',255],
    ['firstCut',false,'3W',255*.95],['rough',false,'3W',255*.84],
    ['tallRough',false,'3H',220*.85],['sand',false,'6I',172*.70],['green',false,'3W',255],
  ]){
    const plays=clubs.map(club=>clubPlay(lie,club,tee));
    const {index,reach}=longestPlay(plays);
    assert.equal(clubs[index].label,label);
    const ball={x:0,z:0};
    for(const yd of [20,80,165,300,40]){
      const plan=planTarget(ball,[0,-yd/yardsPerUnit],plays,lie==='green');
      if(yd===300)assert.equal(plan.index,index);
      assert.equal(longestPlay(plays).reach,reach);
    }
    for(const [dx,dy] of [[0,-1],[1,0],[0,1],[-1,0],[3,-4],[-4,3]]){
      let arc,dash;
      const ctx={save(){},restore(){},beginPath(){},stroke(){},
        arc(...args){arc=args;},setLineDash(pattern){dash=pattern;}};
      drawReach(ctx,x,y,x+dx,y+dy,reach*scale);
      const [cx,cy,r,start,end]=arc;
      assert.equal(cx,x);
      assert.equal(cy,y);
      assert.ok(Math.abs(r/scale*yardsPerUnit-yards)<1e-8);
      assert.ok(Math.abs(end-start-Math.PI)<1e-8);
      for(let i=0;i<=20;i++){
        const angle=start+(end-start)*i/20;
        assert.ok(dx*Math.cos(angle)+dy*Math.sin(angle)>=-1e-8);
      }
      assert.ok(ctx.lineCap==='round'&&dash[0]===0&&dash[1]>0);
    }
  }
});

test('a short approach keeps the forward boundary and flag fixed as the target moves',async t=>{
  t.mock.method(globalThis,'fetch',async url=>new Response(await readFile(url)));
  const {planProjection}=await import('../public/golf/v1/bag.mjs');
  const ball={x:2,z:5},reach=255/14;
  for(const [w,h] of [[142,208],[310,440],[215,143]]){
    for(const angle of [0,.61,Math.PI/2,-Math.PI/2,Math.PI]){
      const view={depth:7,upX:Math.cos(angle),upZ:Math.sin(angle)};
      for(const [dx,dz] of [[0,1],[0,-1],[1,0],[-.6,.8]]){
        const pin=[ball.x+dx,ball.z+dz],tip=[ball.x+reach*dx,ball.z+reach*dz];
        const map=planProjection(view,ball,pin,w,h,reach);
        const target=map.world(w*.27,h*.59);
        for(const spot of [[ball.x,ball.z],pin,tip,target]){
          const [x,y]=map.point(...spot);
          assert.ok(x>6&&x<w-6&&y>6&&y<h-6);
          const [a,b]=map.world(x,y);
          assert.ok(Math.hypot(a-spot[0],b-spot[1])<1e-8);
        }
      }
    }
  }
});
