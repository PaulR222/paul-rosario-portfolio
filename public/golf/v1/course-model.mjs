import {clubConditions,clubPlay} from './club-play.mjs';
import { courses } from './front-nine.mjs';

export const yardsPerUnit = 14;
export const metresPerUnit = yardsPerUnit*.9144;

const surfaces=['tee','fairway','firstCut','rough','tallRough','green','sand','water'];
const greenCode=surfaces.indexOf('green');
const sandCode=surfaces.indexOf('sand');
// Club name, abbreviation, full carry (yards), flight time, loft, typical launch angle, and rollout speed.
const clubGroups = [
  ['Driver and woods', [
    ['Driver','DR',285,2.00,10.5,12,5.80],
    ['3 Wood','3W',255,1.90,15,14.5,4.60],
    ['5 Wood','5W',235,1.87,18,16.5,4.25],
  ]],
  ['Hybrids', [
    ['3 Hybrid','3H',220,1.85,19,15.5,4.13],
    ['4 Hybrid','4H',205,1.80,22,17.5,3.86],
  ]],
  ['Irons', [
    ['4 Iron','4I',195,1.79,24,16,3.90],
    ['5 Iron','5I',185,1.76,27,18,3.60],
    ['6 Iron','6I',172,1.72,30,20,3.31],
    ['7 Iron','7I',160,1.69,34,22,3.05],
    ['8 Iron','8I',147,1.65,38,25,2.80],
    ['9 Iron','9I',135,1.56,42,27,2.45],
  ]],
  ['Wedges', [
    ['Pitching Wedge','PW',120,1.45,46,29,1.95],
    ['Gap Wedge','GW',105,1.33,50,31,1.70],
    ['Sand Wedge','SW',85,1.20,56,34,1.45],
    ['Lob Wedge','LW',65,1.12,60,37,1.12],
  ]],
  ['Putter', [
    ['Putter','PT',0,0,3,0,0],
  ]],
];

export const clubs=clubGroups.flatMap(([group,options])=>
  options.map(([name,label,carry,flight,loft,launch,roll])=>({group,name,label,carry,flight,loft,launch,roll})));

export const clamp = (n,lo,hi) => Math.max(lo,Math.min(hi,n));
export const gap = (x,z,[px,pz]) => Math.hypot(x-px,z-pz);
const blend = (a,b,t) => a+(b-a)*t;
const flightPace=2.43;
const descentBias=.65;
const carryEase=.22;
const rollPace=.49;
export const rollStopSpeed=.059*rollPace;
export const bounceGravity=9.81/metresPerUnit;
export const cupGravity=bounceGravity*rollPace**2;

export function fairwayX(hole,z) {
  const points=hole.aimPoints;
  if(z>=points[0][1])return points[0][0];
  for(let i=1;i<points.length;i++){
    const [x1,z1]=points[i-1], [x2,z2]=points[i];
    if(z>=z2)return blend(x1,x2,clamp((z-z1)/(z2-z1),0,1));
  }
  return hole.cup[0];
}

// Augusta paints the bunker outlines directly, while the exported lie grid
// has half-metre cells. Index only nearby edges for each row of the grid.
// Count contact right on the line, allowing about one displayed ball radius
// for the soft texture transition on either side of the lip.
const lip=.04/metresPerUnit;
function bunkerRows(hole) {
  const rows=new Array(hole.maskHeight);
  const row=z=>Math.floor((z/hole.length+.5)*hole.maskHeight);
  for(const ring of hole.bunkers){
    let prev=ring.at(-1);
    for(const point of ring){
      const [ax,az]=prev,[bx,bz]=point;
      prev=point;
      const dx=bx-ax,dz=bz-az;
      if(!dx&&!dz)continue;
      const edge={ax,az,dx,dz,bz,ring};
      const end=Math.min(rows.length-1,row(Math.max(az,bz)+lip));
      for(let i=Math.max(0,row(Math.min(az,bz)-lip));i<=end;i++)(rows[i]??=[]).push(edge);
    }
  }
  return rows;
}

function insideBunker(edges,x,z) {
  if(!edges)return false;
  let ring,inside=false;
  for(const edge of edges){
    if(edge.ring!==ring){
      if(inside)return true;
      ring=edge.ring;
    }
    const {ax,az,dx,dz,bz}=edge;
    const u=x-ax,v=z-az;
    if(Math.abs(u)<=Math.abs(dx)+lip){
      const t=clamp((u*dx+v*dz)/(dx*dx+dz*dz),0,1);
      if((u-t*dx)**2+(v-t*dz)**2<=lip*lip)return true;
    }
    if((az>z)!==(bz>z)&&u<v*dx/dz)inside=!inside;
  }
  return inside;
}

export function surface(hole,x,z) {
  const u=x/hole.width+.5,v=z/hole.length+.5;
  if(u<0||u>=1||v<0||v>=1)return 'out';
  const row=Math.floor(v*hole.maskHeight);
  const lie=surfaces[hole.lies[row*hole.maskWidth+Math.floor(u*hole.maskWidth)]];
  if(hole.bunkerRows){
    if(insideBunker(hole.bunkerRows[row],x,z))return 'sand';
    // Outside the painted outline game.mjs uses rough for leftover sand cells.
    return lie==='sand'?'rough':lie;
  }
  // Generated courses blend the lie texture. Include the sand side of the transition
  // without expanding the mask itself or overriding water and green cells.
  if(hole.course!=='augusta'&&lie!=='sand'&&lie!=='water'&&lie!=='green'&&
    coverageAt(hole,x,z,sandCode)>=.35)return 'sand';
  return lie;
}

export function greenCoverageAt(hole,x,z) {
  return coverageAt(hole,x,z,greenCode);
}

function coverageAt(hole,x,z,code) {
  const w=hole.maskWidth,h=hole.maskHeight;
  const u=clamp((x/hole.width+.5)*w-.5,0,w-1.0001);
  const v=clamp((z/hole.length+.5)*h-.5,0,h-1.0001);
  const col=Math.floor(u),row=Math.floor(v),index=row*w+col;
  const weight=i=>Number(hole.lies[i]===code);
  return blend(blend(weight(index),weight(index+1),u-col),
    blend(weight(index+w),weight(index+w+1),u-col),v-row);
}

export function yardsToGreen(hole,x,z) {
  if(surface(hole,x,z)==='green')return 0;
  const {greenBoundary,greenCellWidth,greenCellDepth}=hole;
  let nearestSquared=Infinity;
  for(const [edgeX,edgeZ] of greenBoundary){
    const dx=Math.max(0,Math.abs(x-edgeX)-greenCellWidth/2);
    const dz=Math.max(0,Math.abs(z-edgeZ)-greenCellDepth/2);
    nearestSquared=Math.min(nearestSquared,dx*dx+dz*dz);
  }
  return Math.sqrt(nearestSquared)*yardsPerUnit;
}

// Alpine shares Augusta's opening terrain. Keep the original mask intact
// and repair only the approach to the first fairway in Alpine's copy.
function alpineOpeningLies(hole) {
  const lies=new Uint8Array(hole.lies);
  const {maskWidth,maskHeight,width,length,tee}=hole;
  for(let row=0;row<maskHeight;row++){
    const z=((row+.5)/maskHeight-.5)*length;
    const forward=(tee[1]-z)*yardsPerUnit;
    if(forward<20||forward>90)continue;
    const center=fairwayX(hole,z);
    for(let col=0;col<maskWidth;col++){
      const index=row*maskWidth+col;
      const x=((col+.5)/maskWidth-.5)*width;
      const side=(x-center)*yardsPerUnit;
      // Blend the strip across the tee exit into the surrounding short rough.
      if(surfaces[lies[index]]==='tallRough'&&(side/10)**2+((forward-36)/16)**2<1)
        lies[index]=surfaces.indexOf('rough');
      // The unused forward tee is entirely surrounded by fairway.
      if(surfaces[lies[index]]==='tee'&&forward>70&&Math.abs(side)<10)
        lies[index]=surfaces.indexOf('fairway');
    }
  }
  return lies;
}

export function createHole(number,data,heights,lies,course='augusta') {
  if(heights.length!==data.elevationWidth*data.elevationHeight||lies.length!==data.maskWidth*data.maskHeight)
    throw Error('Incomplete terrain for hole '+number);
  const greenCellWidth=data.width/data.maskWidth;
  const greenCellDepth=data.length/data.maskHeight;
  const greenBoundary=[];
  const greenCells=[];
  for(let row=1;row<data.maskHeight-1;row++){
    for(let col=1;col<data.maskWidth-1;col++){
      const index=row*data.maskWidth+col;
      if(lies[index]!==greenCode)continue;
      const point=[(col+.5)*greenCellWidth-data.width/2,(row+.5)*greenCellDepth-data.length/2];
      greenCells.push(point);
      if(lies[index-1]===greenCode&&lies[index+1]===greenCode&&
        lies[index-data.maskWidth]===greenCode&&lies[index+data.maskWidth]===greenCode)continue;
      greenBoundary.push(point);
    }
  }

  const hole={
    lies,greenCells,greenBoundary,greenCellWidth,greenCellDepth,
    ...data,course,wind:courses[course].wind,...courses[course].holes[number-1],
    distance:Math.hypot(data.tee[0]-data.cup[0],data.tee[1]-data.cup[1]),
  };
  if(course==='augusta'&&hole.bunkers?.length)hole.bunkerRows=bunkerRows(hole);
  if(course==='alpine'&&number===1)hole.lies=alpineOpeningLies(hole);
  function sampleHeight(hole,x,z) {
    const {elevationWidth:w,elevationHeight:h}=hole;
    const u=clamp((x/hole.width+.5)*w-.5,0,w-1.0001);
    const v=clamp((z/hole.length+.5)*h-.5,0,h-1.0001);
    const ix=Math.floor(u), iz=Math.floor(v);
    const a=blend(heights[iz*w+ix],heights[iz*w+ix+1],u-ix);
    const b=blend(heights[(iz+1)*w+ix],heights[(iz+1)*w+ix+1],u-ix);
    return blend(a,b,v-iz);
  }

  // Firethorn's elevation grid climbs almost five metres along the tee box.
  // Extend the level front of the box back to the markers, feathering the edges
  // into the hillside before building either the visual or collision mesh.
  function firethornTee() {
    const [tx,tz]=hole.tee;
    const front=tz-20/yardsPerUnit;
    const level=sampleHeight(hole,tx,front);
    return (x,z,height)=>{
      const yards=Math.hypot(x-tx,z-clamp(z,front,tz))*yardsPerUnit;
      const t=clamp((yards-4)/15,0,1);
      return blend(level,height,t*t*(3-2*t));
    };
  }
  const levelTee=course==='augusta'&&hole.number===15?firethornTee():null;

  // Ground contact uses the same triangles as the rendered terrain.
  const terrainVertices=new Float32Array(heights.length);
  let lowestTerrainVertex=Infinity;
  for(let row=0;row<hole.elevationHeight;row++){
    for(let col=0;col<hole.elevationWidth;col++){
      const x=(col/(hole.elevationWidth-1)-.5)*hole.width;
      const z=(row/(hole.elevationHeight-1)-.5)*hole.length;
      let height=sampleHeight(hole,x,z);
      if(levelTee)height=levelTee(x,z,height);
      terrainVertices[row*hole.elevationWidth+col]=height;
      lowestTerrainVertex=Math.min(lowestTerrainVertex,height);
    }
  }
  return {...hole,terrainVertices,lowestTerrainHeight:lowestTerrainVertex};
}

export function ground(hole,x,z) {
  const {elevationWidth:w,elevationHeight:h}=hole;
  const u=clamp((x/hole.width+.5)*(w-1),0,w-1);
  const v=clamp((z/hole.length+.5)*(h-1),0,h-1);
  const ix=Math.min(w-2,Math.floor(u)),iz=Math.min(h-2,Math.floor(v));
  const fx=u-ix,fz=v-iz;
  const index=iz*w+ix;
  const {terrainVertices}=hole;
  const a=terrainVertices[index],b=terrainVertices[index+1];
  const c=terrainVertices[index+w],d=terrainVertices[index+w+1];
  return fx+fz<=1?a+fx*(b-a)+fz*(c-a):d+(1-fx)*(c-d)+(1-fz)*(b-d);
}

export function greenProfile(hole) {
  const {greenCells,greenCellWidth,greenCellDepth}=hole;
  let low=Infinity,high=-Infinity,left=Infinity,right=-Infinity,north=Infinity,south=-Infinity;
  for(const [x,z] of greenCells){
    const y=ground(hole,x,z);
    low=Math.min(low,y);
    high=Math.max(high,y);
    left=Math.min(left,x-greenCellWidth/2);
    right=Math.max(right,x+greenCellWidth/2);
    north=Math.min(north,z-greenCellDepth/2);
    south=Math.max(south,z+greenCellDepth/2);
  }
  return {low,high,left,right,north,south};
}

export function onTee(hole,x,z) {
  return x===hole.tee[0]&&z===hole.tee[1];
}

export function lieStrength(lie,club) {
  return clubConditions(lie,club).strength;
}

export function isFringe(lie,distanceToGreen) {
  // Only short-cut turf directly bordering the green counts as the fringe.
  return (lie==='fairway'||lie==='firstCut')&&distanceToGreen<=1.5;
}

export function suggestedClub(hole,x,z) {
  const lie=surface(hole,x,z);
  if(lie==='sand') return clubs.findIndex(club=>club.label==='SW');
  const distanceToGreen=yardsToGreen(hole,x,z);
  if(lie==='green'||isFringe(lie,distanceToGreen)) return clubs.findIndex(club=>club.label==='PT');
  if(distanceToGreen<19) return clubs.findIndex(club=>club.label==='LW');
  const range=gap(x,z,hole.cup)*yardsPerUnit;
  const tee=onTee(hole,x,z);
  return clubForDistance(range,clubs.map(club=>clubPlay(lie,club,tee)));
}

export function clubForDistance(range,plays,putting=false) {
  if(putting&&range<=maxPuttFeet/3)return clubs.findIndex(club=>!club.flight);
  // Prefer the shortest safe club that can reach. When out of range, take
  // the longest safe option and leave riskier recovery shots to the player.
  let best,reach=0;
  for(const [index,club] of clubs.entries()){
    const play=plays[index];
    if(!club.flight||play.blocked||play.risky)continue;
    const carry=club.carry*play.strength;
    if(reach<range?carry>reach:carry>=range&&carry<reach){
      best=index;
      reach=carry;
    }
  }
  return best;
}

export const maxPuttFeet=100;
export function basePuttFeet(power) {
  // Leave room for short strokes, then build up to long lag putts.
  const pull=clamp(power,0,1)**2;
  return maxPuttFeet*pull*(1+pull)/2;
}

export function baseCarry(club,power) {
  return club.carry*power**1.15;
}

export function lieAdjustment(lie,club) {
  const percent=Math.round((lieStrength(lie,club)-1)*100);
  return percent===0?'':(percent<0?'−':'+')+Math.abs(percent)+'%';
}

// Only the actual teeing spot allows a tee, including a replay after a penalty.
// Heights use the same 2x display scale as the ball. Irons sit closer to the turf.
export function teeSetup(hole,club,start,level=0) {
  if(!club.flight||!onTee(hole,start.x,start.z))return null;
  const driver=club.label==='DR';
  const wood=club.group==='Driver and woods'||club.group==='Hybrids';
  const step=driver ? 4 : wood ? 3 : 2;
  const midHeight=driver ? .048 : wood ? .032 : .020;
  const setting=clamp(level,-1,1);
  return {
    height:midHeight*(1+setting*.7)/metresPerUnit,
    launch:club.launch+setting*step,
    // Keep rated carry, trading a faster, running shot for more time aloft.
    timeScale:1+setting*step*.0225,
  };
}

export function makeShot(hole,club,start,heading,power,curve=0,teeLevel=0) {
  const tee=teeSetup(hole,club,start,teeLevel);
  const timeScale=tee?.timeScale??1;
  const lie=surface(hole,start.x,start.z);
  const lieFactor=lieStrength(lie,club);
  const direction={x:Math.cos(heading),z:Math.sin(heading)};
  const carry=baseCarry(club,power)/yardsPerUnit*lieFactor;
  const launchRise=(1+carryEase)*carry*Math.tan((tee?.launch??club.launch)*Math.PI/180);
  const flightTime=club.flight*(.52+.48*power)*timeScale;
  const duration=flightTime*flightPace;
  const windFactor=flightTime*power*.43;
  // Approximate Magnus lift by turning the air-relative velocity, keeping
  // the existing drag along the flight path. Short chips get less time to turn.
  const turn=duration>0 ? .78*clamp(curve,-1,1)*duration/(2*flightPace)*Math.sqrt(power) : 0;
  const windX=hole.wind[0]*windFactor, windZ=hole.wind[1]*windFactor;
  const path={heading,turn,carry,duration,windX,windZ};
  const offset=horizontalOffset(path,1);
  const endX=start.x+offset.x;
  const endZ=start.z+offset.z;
  const puttFeet=club.flight?0:basePuttFeet(power);
  // The classic solver has constant deceleration on a level green.
  const rollSpeed=club.flight?club.roll*power**1.17*rollPace/timeScale
    :Math.sqrt(2*rollingResistance('green')*puttFeet/(3*yardsPerUnit));
  return {
    x:start.x,z:start.z,endX,endZ,
    startY:ground(hole,start.x,start.z)+(tee?.height??0),
    endY:ground(hole,endX,endZ),
    ...path,launchRise,puttFeet,lieFactor,
    airGravity:duration>0?(2+descentBias)*launchRise/duration**2:0,
    landingSpin:club.group==='Wedges'?.58:club.group==='Irons'?.83:1,
    vx:direction.x*rollSpeed*lieFactor,
    vz:direction.z*rollSpeed*lieFactor,
  };
}

// Integrate the decaying spin rate to get the bearing at fraction p of flight.
const spinDecay=.055; // per second
function bearing(shot,p){
  if(!shot.turn)return shot.heading;
  const decay=spinDecay*shot.duration;
  return shot.heading-shot.turn*Math.expm1(-decay*p)/decay;
}

function travelRate(shot,p){
  return shot.carry*(1+carryEase*(1-2*p));
}

// Four-point Gauss integration of horizontal velocity, for the Classic
// trajectory and the landing elevation used by both engines.
const nodes=[.0694318442,.3300094782,.6699905218,.9305681558];
const weights=[.1739274226,.3260725774,.3260725774,.1739274226];
function horizontalOffset(shot,p){
  let x=shot.windX*p*p,z=shot.windZ*p*p;
  if(!shot.turn){
    const distance=shot.carry*p*(1+carryEase*(1-p));
    return {x:x+distance*Math.cos(shot.heading),z:z+distance*Math.sin(shot.heading)};
  }
  for(let i=0;i<nodes.length;i++){
    const u=p*nodes[i],angle=bearing(shot,u);
    const distance=p*weights[i]*travelRate(shot,u);
    x+=distance*Math.cos(angle);
    z+=distance*Math.sin(angle);
  }
  return {x,z};
}

export function flightPoint(shot,t) {
  const progress=clamp(t/shot.duration,0,1);
  const offset=horizontalOffset(shot,progress);
  const x=shot.x+offset.x,z=shot.z+offset.z;
  const gradeProgress=progress*progress*(3-2*progress);
  const lift=shot.launchRise*progress*(1-progress)*(1+descentBias*progress);
  const y=blend(shot.startY,shot.endY,gradeProgress)+lift;
  return {x,y,z};
}

export function flightVelocity(shot,t) {
  const progress=clamp(t/shot.duration,0,1);
  const angle=bearing(shot,progress),rate=travelRate(shot,progress);
  const gradeRate=6*progress*(1-progress);
  const liftRate=1+2*(descentBias-1)*progress-3*descentBias*progress**2;
  return {
    vx:(rate*Math.cos(angle)+2*shot.windX*progress)/shot.duration,
    vy:((shot.endY-shot.startY)*gradeRate+shot.launchRise*liftRate)/shot.duration,
    vz:(rate*Math.sin(angle)+2*shot.windZ*progress)/shot.duration,
  };
}

// Calibrated drag, wind, and lift for the club's airborne trajectory.
export function flightAcceleration(shot,t) {
  const p=clamp(t/shot.duration,0,1);
  const grade=shot.endY-shot.startY;
  const tSquared=shot.duration**2;
  const angle=bearing(shot,p),dx=Math.cos(angle),dz=Math.sin(angle);
  const drag=-2*carryEase*shot.carry;
  const lift=travelRate(shot,p)*shot.turn*Math.exp(-spinDecay*p*shot.duration);
  return {
    x:(drag*dx-lift*dz+2*shot.windX)/tSquared,
    y:(grade*(6-12*p)+shot.launchRise*(2*(descentBias-1)-6*descentBias*p))/tSquared,
    z:(drag*dz+lift*dx+2*shot.windZ)/tSquared,
  };
}

export function slopeAt(hole,x,z) {
  return {
    x:(ground(hole,x+.035,z)-ground(hole,x-.035,z))/.07,
    z:(ground(hole,x,z+.035)-ground(hole,x,z-.035))/.07,
  };
}

const impactTurf={
  green:[.12,.77],tee:[.13,.70],fairway:[.14,.69],firstCut:[.087,.53],
  rough:[.054,.39],tallRough:[.028,.28],sand:[0,0],
};

export function landingResponse(hole,x,z,incoming,shot,firstContact) {
  const lie=surface(hole,x,z);
  const [restitution,traction]=impactTurf[lie]??[0,0];
  const slope=slopeAt(hole,x,z);
  const length=Math.hypot(slope.x,1,slope.z);
  const nx=-slope.x/length,ny=1/length,nz=-slope.z/length;
  const inward=Math.min(0,incoming.vx*nx+incoming.vy*ny+incoming.vz*nz);
  const terminal=firstContact?flightVelocity(shot,shot.duration):null;
  // Limit first-contact speed to the club's rollout profile without changing the incoming bearing.
  const clubFactor=terminal?Math.min(1,Math.hypot(shot.vx,shot.vz)/Math.max(.001,Math.hypot(terminal.vx,terminal.vz))):1;
  const grip=traction*clubFactor;
  const hop=Math.min(.32,-inward*restitution*shot.landingSpin);
  return {
    vx:(incoming.vx-inward*nx)*grip+hop*nx,
    vy:(incoming.vy-inward*ny)*grip+hop*ny,
    vz:(incoming.vz-inward*nz)*grip+hop*nz,
    hop,
  };
}

const resistance={green:2.6,tee:3.2,fairway:3.3,firstCut:4.6,rough:6.8,tallRough:9.2,sand:10.4,water:10.4,out:10.4};

export function rollingResistance(lie) {
  return resistance[lie]*rollPace**2;
}

// Loose sand absorbs the entry speed, then arrests the last few centimetres
// of skid. Both solvers use metres per second for this calculation.
export function sandDrag(speed,dt) {
  return speed>0?Math.max(0,Math.min(speed,1.35)-16*dt)/speed:0;
}

export function roll(hole,ball,dt) {
  const lie=surface(hole,ball.x,ball.z);
  const speed=Math.hypot(ball.vx,ball.vz);
  if(lie==='sand'){
    const factor=sandDrag(speed*metresPerUnit,dt);
    ball.vx*=factor;
    ball.vz*=factor;
    const x=ball.x+ball.vx*dt,z=ball.z+ball.vz*dt;
    if(surface(hole,x,z)!=='sand'){
      ball.vx=ball.vz=0;
      return;
    }
    ball.x=x;
    ball.z=z;
    return;
  }
  const slope=slopeAt(hole,ball.x,ball.z);
  const pacedDt=dt*rollPace**2;
  const factor=speed>0 ? Math.max(0,1-rollingResistance(lie)*dt/speed) : 0;
  ball.vx=ball.vx*factor-slope.x*1.3*pacedDt;
  ball.vz=ball.vz*factor-slope.z*1.3*pacedDt;
  ball.x+=ball.vx*dt;
  ball.z+=ball.vz*dt;
}

export function estimatedYards(hole,shot) {
  const {x,z,endX,endZ,duration,vx,vz}=shot;
  if(duration>0)return gap(x,z,[endX,endZ])*yardsPerUnit;
  const ball={x,z,vx,vz};
  for(let i=0;i<480;i++){
    roll(hole,ball,1/120);
    const lie=surface(hole,ball.x,ball.z);
    if(Math.hypot(ball.vx,ball.vz)<rollStopSpeed||lie==='out'||lie==='water')break;
  }
  return gap(x,z,[ball.x,ball.z])*yardsPerUnit;
}
