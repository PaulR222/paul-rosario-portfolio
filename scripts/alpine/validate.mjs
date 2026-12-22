import {fileURLToPath} from 'node:url';
import {routes} from './routes.mjs';
import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
import {alpineHoles} from '../../public/golf/v1/front-nine.mjs';
import {createHole,surface,ground,clubs,suggestedClub,makeShot,flightPoint,fairwayX} from '../../public/golf/v1/course-model.mjs';
import {terrainShape,cupOpening} from '../../public/golf/v1/collision-course.mjs';
import {waterMask} from '../../public/golf/v1/alpine/water.mjs';
import {terrainUrl} from '../../public/golf/v1/assets.mjs';

export async function validate({id,number,yards,name}){
  const load=file=>readFile(terrainUrl(number,file,'alpine'));
  const data=JSON.parse(await load('layout.json'));
  const raw=await load('heights.bin'),lies=await load('lies.bin');
  const {maskWidth:w,maskHeight:h,tee,cup,aimPoints,trees}=data;
  assert.equal(raw.length,data.elevationWidth*data.elevationHeight*4);
  assert.equal(lies.length,w*h);
  const heights=new Float32Array(raw.buffer,raw.byteOffset,raw.length/4);
  assert.ok(heights.every(Number.isFinite)&&lies.every(lie=>lie<=7));
  const hole=createHole(number,data,heights,lies,'alpine');
  assert.equal(hole.name,name);
  assert.equal(surface(hole,...tee),'tee');
  assert.equal(surface(hole,...cup),'green');
  const distance=(a,b)=>Math.hypot(a[0]-b[0],a[1]-b[1]);
  assert.ok(hole.greenBoundary.every(p=>distance(p,cup)>cupOpening+3/14));
  const connected=new Set([lies.indexOf(5)]);
  for(const i of connected){
    for(const j of [i-1,i+1,i-w,i+w])if(lies[j]===5)connected.add(j);
  }
  assert.equal(connected.size,hole.greenCells.length);
  const {geometry,liner}=terrainShape(hole);
  assert.ok(liner.index.count&&geometry.index.count);
  geometry.dispose();liner.dispose();
  let total=0;
  for(let i=1;i<aimPoints.length;i++){
    assert.ok(aimPoints[i-1][1]>aimPoints[i][1]);
    total+=distance(aimPoints[i-1],aimPoints[i])*14;
  }
  if(number>1){
    assert.ok(Math.abs(total-yards)<.1);
    for(const point of data.targets){
      assert.equal(surface(hole,...point),'fairway',name+' landing '+point);
      assert.ok(trees.every(t=>distance(t,point)>.9));
    }
    const paths=routes[id].split?data.targets.map(point=>[tee,point,cup]):[[tee,...data.targets,cup]];
    for(const stops of paths){
      for(let i=1;i<stops.length;i++)assert.ok(distance(stops[i-1],stops[i])*14<=(i===1?285:255));
    }
    for(const [x,z,size] of trees){
      assert.ok(size>0&&[x,z,size].every(Number.isFinite));
      assert.ok(['rough','tallRough'].includes(surface(hole,x,z)),name+' tree '+[x,z]);
      assert.ok(distance([x,z],tee)>1.8);
    }
    for(const ring of data.bunkers){
      const center=[0,1].map(k=>ring.reduce((sum,p)=>sum+p[k]/ring.length,0));
      assert.equal(surface(hole,...center),'sand',name+' bunker '+center);
    }
  }
  assert.equal(lies.includes(7),Boolean(hole.water));
  if(hole.water){
    for(let row=0;row<h;row++){
      assert.notEqual(lies[row*w],7);
      assert.notEqual(lies[row*w+w-1],7);
    }
    const mask=waterMask(hole);
    for(let i=0;i<lies.length;i++){
      assert.equal(mask.image.data[(h-1-Math.floor(i/w))*w+i%w],lies[i]===7?255:0);
    }
    mask.dispose();
  }
  const [x,z]=tee,club=clubs[suggestedClub(hole,x,z)];
  const far=hole.distance*14>320;
  const tz=far?z-Math.min(16,hole.distance*.55):cup[1];
  const angle=Math.atan2(tz-z,(far?fairwayX(hole,tz):cup[0])-x);
  for(const level of [-1,0,1]){
    const shot=makeShot(hole,club,{x,z},angle,1,0,level);
    for(let tick=1;tick<shot.duration*60;tick++){
      const pos=flightPoint(shot,tick/120);
      assert.ok(pos.y>ground(hole,pos.x,pos.z),name+' tee clearance');
    }
  }
  return hole;
}
if(fileURLToPath(import.meta.url)===process.argv[1]){
  for(const entry of alpineHoles){
    await validate(entry);
    console.log('OK',entry.number,entry.name);
  }
}
