import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
import {fileURLToPath} from 'node:url';
import {gunzipSync} from 'node:zlib';
import {kuroshioHoles} from '../../public/golf/v1/front-nine.mjs';
import {terrainUrl} from '../../public/golf/v1/assets.mjs';
import {clubs,createHole,gap,ground,surface,makeShot,flightPoint,suggestedClub,fairwayX,yardsPerUnit} from '../../public/golf/v1/course-model.mjs';
import {terrainShape} from '../../public/golf/v1/collision-course.mjs';
import {shoreField} from '../../public/golf/v1/kuroshio/fields.mjs';
import {blackPines} from '../../public/golf/v1/kuroshio/pines.mjs';
import {routes} from './routes.mjs';

const distance=(a,b)=>gap(a[0],a[1],b)*yardsPerUnit;

function checkGreen(hole){
  const {greenBoundary,greenCells,maskWidth:w,lies,cup,name}=hole;
  const connected=new Set([lies.indexOf(5)]);
  for(const i of connected){
    for(const j of [i-1,i+1,i-w,i+w])if(lies[j]===5)connected.add(j);
  }
  assert.equal(connected.size,greenCells.length,name+' green must be connected');
  assert.ok(greenBoundary.every(point=>distance(point,cup)>8),name+' cup clearance');
  for(const [x,z] of greenCells){
    const y=ground(hole,x,z),dx=.02;
    const grade=Math.hypot(ground(hole,x+dx,z)-y,ground(hole,x,z+dx)-y)/dx;
    assert.ok(grade<.062,name+' unsustainable putting slope '+grade);
  }
  const {geometry,liner}=terrainShape(hole);
  assert.ok(liner.index.count&&geometry.index.count);
  geometry.dispose();liner.dispose();
}

function checkWater(hole){
  const {lies,maskWidth:w,maskHeight:h,cup,tee,name}=hole;
  assert.equal(lies.includes(7),hole.water);
  const field=shoreField(hole);
  // Texture coordinates run from bottom to top. The game indexes the lie
  // grid north to south. A transposition would paint hazards on dry ground.
  for(let i=0;i<lies.length;i++){
    const p=4*((h-1-Math.floor(i/w))*w+i%w);
    if(field.image.data[p+3]!==Number(lies[i]===7)*255)assert.fail(name+' shoreline mismatch');
  }
  field.dispose();
  if(!routes[hole.id].islands)return;
  const land=new Set([Math.floor((cup[1]/hole.length+.5)*h)*w+Math.floor((cup[0]/hole.width+.5)*w)]);
  for(const i of land){
    assert.ok(i>=w&&i<lies.length-w&&i%w&&i%w<w-1,name+' island joined to shore');
    for(const j of [i-1,i+1,i-w,i+w])if(lies[j]!==7)land.add(j);
  }
  assert.ok(!land.has(Math.floor((tee[1]/hole.length+.5)*h)*w+Math.floor((tee[0]/hole.width+.5)*w)));
}

function checkSand(hole){
  // A dry bunker can still straddle the lip of a cliff. Measure across a
  // club length to catch sand spilling down a rock wall or a waterfall.
  const {lies,maskWidth:w,maskHeight:h,width,length,name}=hole;
  const radius=.04;
  for(let i=0;i<lies.length;i++){
    if(lies[i]!==6)continue;
    const x=((i%w+.5)/w-.5)*width,z=((Math.floor(i/w)+.5)/h-.5)*length;
    const dx=ground(hole,x+radius,z)-ground(hole,x-radius,z);
    const dz=ground(hole,x,z+radius)-ground(hole,x,z-radius);
    assert.ok(Math.hypot(dx,dz)<2*radius,name+' sand on a cliff');
  }
  for(const ring of hole.bunkers){
    const center=[0,1].map(k=>ring.reduce((sum,p)=>sum+p[k]/ring.length,0));
    assert.equal(surface(hole,...center),'sand',name+' bunker');
    assert.ok(ring.every(p=>!['water','green'].includes(surface(hole,...p))),name+' clipped bunker');
  }
}

function checkRoutes(hole){
  const {aimPoints,paths,cup,tee,trees,name}=hole;
  let yardage=0;
  for(let i=1;i<aimPoints.length;i++){
    assert.ok(aimPoints[i-1][1]>aimPoints[i][1]);
    yardage+=distance(aimPoints[i-1],aimPoints[i]);
  }
  assert.ok(Math.abs(yardage-hole.yards)<.01,name+' yardage mismatch');
  assert.equal(paths.length,routes[hole.id].paths.length);
  for(const path of paths){
    assert.equal(path.length,hole.par-3);
    for(const p of path)assert.equal(surface(hole,...p),'fairway',name+' landing area');
    const points=[tee,...path,cup];
    for(let i=1;i<points.length;i++){
      const a=points[i-1],b=points[i];
      assert.ok(distance(a,b)<=(i===1?285:255),name+' unreachable carry');
      for(const [x,z] of trees){
        const progress=(z-a[1])/(b[1]-a[1]);
        if(progress>=0&&progress<=1){
          const at=a[0]+(b[0]-a[0])*progress;
          assert.ok(Math.abs(x-at)*yardsPerUnit>12.9,name+' blocked route');
        }
      }
    }
  }
  for(const tree of blackPines(hole)){
    assert.ok(tree.scale>0&&[tree.x,tree.y,tree.z,tree.scale].every(Number.isFinite));
    assert.ok(['rough','tallRough'].includes(surface(hole,tree.x,tree.z)),name+' tree on playable lane');
    assert.ok(distance([tree.x,tree.z],tee)>23);
    assert.ok(tree.crowns.every(c=>c.y>tree.y&&c.rx>0&&c.ry>0&&c.rz>0));
  }
  const [x,z]=tee,club=clubs[suggestedClub(hole,x,z)];
  const far=hole.distance*yardsPerUnit>320;
  const tz=far?z-Math.min(16,hole.distance*.55):cup[1];
  const angle=Math.atan2(tz-z,(far?fairwayX(hole,tz):cup[0])-x);
  for(const level of [-1,0,1]){
    const shot=makeShot(hole,club,{x,z},angle,1,0,level);
    for(let tick=1;tick<shot.duration*60;tick++){
      const pos=flightPoint(shot,tick/120);
      assert.ok(pos.y>ground(hole,pos.x,pos.z),name+' tee clearance');
    }
  }
}

export async function validate(entry){
  const {number,id,name}=entry;
  const load=file=>readFile(terrainUrl(number,file,'kuroshio'));
  const [layout,raw,lies,compressed]=await Promise.all(['layout.json','heights.bin','lies.bin','lies.bin.gz'].map(load));
  const data=JSON.parse(layout);
  assert.equal(data.seed,routes[id].seed);
  assert.equal(data.feature,routes[id].feature);
  assert.equal(raw.length,data.elevationWidth*data.elevationHeight*4);
  assert.equal(lies.length,data.maskWidth*data.maskHeight);
  assert.ok(gunzipSync(compressed).equals(lies),name+' stale compression');
  const heights=new Float32Array(raw.buffer,raw.byteOffset,raw.length/4);
  assert.ok(heights.every(y=>Number.isFinite(y)&&y>=0)&&lies.every(v=>v<=7));
  const hole=createHole(number,data,heights,lies,'kuroshio');
  assert.equal(surface(hole,...hole.tee),'tee');
  assert.equal(surface(hole,...hole.cup),'green');
  checkSand(hole);
  checkGreen(hole);
  checkWater(hole);
  checkRoutes(hole);
  return hole;
}

if(fileURLToPath(import.meta.url)===process.argv[1]){
  for(const entry of kuroshioHoles){
    const hole=await validate(entry);
    console.log('OK',entry.number,hole.name,'· par',entry.par,'·',entry.yards,'yd');
  }
}
