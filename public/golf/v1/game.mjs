import {ranked,playUrl,boardUrl,pauseRound} from './ranked.mjs?v=kuroshio-4';
import * as THREE from './vendor/three.module.min.js';
import { hole, terrainTiming, aerialData, lowestTerrainHeight, clubs, clamp, gap, yardsPerUnit, metresPerUnit, yardsToGreen, fairwayX, surface, ground, greenProfile, greenCoverageAt, isFringe, onTee, suggestedClub, lieAdjustment, basePuttFeet, baseCarry, teeSetup, makeShot, flightPoint, flightVelocity, roll, estimatedYards, landingResponse, bounceGravity, cupGravity, rollStopSpeed } from './course.mjs';
import { courses, courseScores, matchSummary, readRound, roundUrl } from './front-nine.mjs';
import { aimStep, beginStrike, fullPullPixels, launchHeading, releaseWindowMs, shotLabel, swipeShot } from './swing.mjs?v=club-lies-1';
import { makeCup } from './cup-physics.mjs';
import {ballRadius,visibleBallRadius,cupOpening,cupDepth,terrainShape,treeShapes} from './collision-course.mjs';
import { elevationColors } from './green-contours.mjs';
import { loadRapier, makeGroundPhysics } from './ground-physics.mjs';
import { golfAudio } from './sound.mjs';
import { readGolfer,loadGolfer } from './characters.mjs?v=roster-1';
import { createBag } from './bag.mjs?v=kuroshio-4';
import { clubPlay } from './club-play.mjs';
import { makeGrass } from './grass.mjs';
import { firstTreeHit, intersectTree, treeVelocity } from './tree-physics.mjs';
import { chooseGraphics, createQuality, pixelRatio } from './graphics-quality.mjs';
import { createMinimapCache } from './minimap-cache.mjs';
import { paintTurf } from './turf.mjs';

import {terrainDetail} from './terrain-detail.mjs';
import {treeDetail} from './tree-detail.mjs';
import {warmNext} from './assets.mjs';
const options=new URLSearchParams(location.search);
const landscape=hole.course==='kuroshio'?await import('./kuroshio/index.mjs'):
  hole.course==='alpine'?await import('./alpine/index.mjs'):null;
const {name:courseName,holes:courseHoles}=courses[hole.course];
const frontNine=courseHoles.slice(0,9),backNine=courseHoles.slice(9);
const hazardName=hole.feature==='caldera'?'Lava':'Water';
const debugPerformance=options.get('debug')==='performance';
const benchmarkMode=debugPerformance&&options.get('benchmark')==='1';
const labMode=benchmarkMode&&options.get('lab')==='1';
let monitor;
let benchmarkMotion;
let benchmarkWatch;
let benchmarkCourseViewPaused=false;
const startup=[];
const startupMark=(name,start)=>{ if(debugPerformance)startup.push({name,start,end:performance.now()}); };
const $=id=>document.getElementById(id);
const compact=matchMedia('(max-width: 720px), (pointer: coarse)').matches;
function progress(step,text){
  $('load-progress').value=step;
  $('load-status').textContent=text;
}
progress(1,'Preparing graphics and physics…');
const canvas=$('course');
const pinIndicator=$('pin-indicator');
const pinProjection=new THREE.Vector3();
const aimDistance=$('aim-distance');
const aimValue=$('aim-value');
const aimMax=$('aim-max');
const swipeGuide=$('swipe-guide');
const pullGuide=$('pull-guide');
const shotFeedback=$('shot-feedback');
let guideTimer,feedbackTimer;
const minimap=$('map');
const map=minimap.getContext('2d');
let turfPreview;
let mapPaintKey='';
const mapCache=createMinimapCache(buildMap,()=>{mapPaintKey='';scheduleFrame();},(name,start)=>monitor?.mark(name,start),
  ()=>!document.hidden&&!contextLost);
let courseReuses=0, shadowDisposals=0;
let contextLost=false, frameRequest=0, recoveryTimer;
let resizeObserver;
const recoveryHistory=[];
const quality=createQuality({
  compact,selected:chooseGraphics(options,benchmarkMode),locked:benchmarkMode,isolated:benchmarkMode,apply:applyQuality,
});
let qualitySettings=quality.settings();
const scene=new THREE.Scene();
const holeResources=new Set();
scene.background=new THREE.Color('#b5c9d2');
scene.fog=new THREE.Fog('#c4d6d5',10,78);
const angledCamera=new THREE.OrthographicCamera(-1,1,1,-1,.1,160);
const followCamera=new THREE.PerspectiveCamera(48,1,.025,160);
let camera=followCamera;
let cameraMode='follow',tour,impactView;
let viewHeading=0;
const cameraPosition=new THREE.Vector3();
const cameraLook=new THREE.Vector3();
const shotAudio=golfAudio({persistent:!benchmarkMode,muted:labMode,ambience:benchmarkMode?null:landscape?.ambience});
const cameraTarget=new THREE.Vector3();
const cup=makeCup(hole.cup,cupOpening,visibleBallRadius,cupDepth,cupGravity);
const contourOverlay={value:false};

const greenTerrain=greenProfile(hole);
const practicePutting=options.get('practice')==='putting';
const round=readRound(options);
const matchScores=round.scores;
let rapier,groundPhysics,groundPhysicsRunning=false;
const rapierStart=debugPerformance?performance.now():0;
let rapierError;
const rapierReady=ranked||options.get('physics')==='classic'?null:loadRapier()
  .then(engine=>{rapier=engine;startupMark('Rapier import and startup',rapierStart);})
  .catch(error=>{
    rapierError=error;
    console.warn('Ground physics failed to load. Using classic ball physics.',error);
  });
const step=1/120;
const labels={tee:'Tee box',fairway:'Fairway',firstCut:'First cut',rough:'Rough',tallRough:'Tall rough',green:'Green',sand:'Bunker',water:hazardName};
const mapViews={
  hole:{x:0,z:0,depth:Math.max(hole.length+.8,(hole.width+.6)*minimap.height/minimap.width),upX:0,upZ:-1},
  green:{x:hole.cup[0],z:hole.cup[1],depth:6.6,upX:0,upZ:-1},
};
for(const view of Object.values(mapViews))view.width=view.depth*minimap.width/minimap.height;
const state={x:0,z:0,vx:0,vz:0};
let renderer, course, terrainMesh, cupLiner, cupFloor, ballMesh, shadow, flag, groundMaterial, grass;
let strokes=0, clubIndex=0;
let teeMesh, teeHeight=0;
const teeControl=$('tee-control');
const teeLevel=()=>Number(teeControl.querySelector('input:checked').value);
const {key:scorecardKey,bestKey,previousKey}=courseScores(options);
let scorecard=ranked?.round.card??{};
if(!ranked)try {
  const saved=benchmarkMode?{}:JSON.parse(localStorage.getItem(scorecardKey)||'{}');
  if(saved&&typeof saved==='object'&&!Array.isArray(saved))scorecard=saved;
} catch { /* Browser storage is optional. */ }

function saveScorecard(completed=false) {
  if(ranked){
    scorecard=ranked.round.card;
    ranked.saved();
    for(const option of $('select-hole').options)option.disabled=Boolean(scorecard[option.value]?.completed);
    return;
  }
  if(practicePutting||benchmarkMode)return;
  scorecard[hole.number]={strokes,x:state.x,z:state.z,completed};
  try {localStorage.setItem(scorecardKey,JSON.stringify(scorecard));} catch { /* Browser storage is optional. */ }
}

function clearCurrentScore() {
  if(ranked||practicePutting||benchmarkMode)return;
  delete scorecard[hole.number];
  try {localStorage.setItem(scorecardKey,JSON.stringify(scorecard));} catch { /* Browser storage is optional. */ }
}

const resetDialog=$('reset-dialog');
for(const button of document.querySelectorAll('.reset-score')){
  button.hidden=benchmarkMode||Boolean(ranked);
  button.addEventListener('click',()=>{
    turnHold=null;
    resetDialog.showModal();
  });
}
$('confirm-reset').addEventListener('click',()=>{
  if(ranked||benchmarkMode)return;
  // Stop an in-flight shot from saving again while the next page loads.
  suspendFrame();
  try{
    localStorage.removeItem(scorecardKey);
    if(landscape)localStorage.removeItem(previousKey);
    for(const {number} of courseHoles){
      localStorage.removeItem(bestKey(number));
    }
  }catch{ /* Scores exist only in memory when browser storage is unavailable. */ }
  scorecard={};
  location.replace(roundUrl(options,matchScores?{scores:[]}:{number:1}));
});

function showScorecard() {
  stopFlyover(false);
  turnHold=null;
  const entries=courseHoles.map(({number})=>{
    if(number===hole.number&&!practicePutting)return {strokes,completed:phase==='holed',current:true};
    const entry=scorecard[number];
    return entry&&Number.isSafeInteger(entry.strokes)&&entry.strokes>0?entry:null;
  });
  const cardColumns=!backNine.length?[...courseHoles,'Total']:[...frontNine,'Out',...backNine,'In','Total'];
  const totals={Out:frontNine,In:backNine,Total:courseHoles};
  const rows=[
    ['Hole',...cardColumns.map(column=>column.number??column)],
    ...['yards','par','score','status'].map(metric=>[
      metric[0].toUpperCase()+metric.slice(1),
      ...cardColumns.map(column=>{
        const entry=entries[column.number-1];
        if(typeof column!=='string'){
          if(metric==='score')return entry?.strokes??'—';
          if(metric==='status')return entry?(entry.completed?'Done':entry.current?'Playing':'In progress'):'—';
          return column[metric];
        }
        if(metric==='status')return '';
        if(metric==='score'){
          const total=totals[column].reduce((sum,h)=>sum+(entries[h.number-1]?.strokes??0),0);
          return total||'—';
        }
        return totals[column].reduce((sum,h)=>sum+h[metric],0);
      }),
    ]),
  ];
  $('scorecard-body').replaceChildren(...rows.map((values,rowIndex)=>{
    const row=document.createElement('tr');
    if(values[0]==='Score')row.className='score-row';
    values.forEach((value,index)=>{
      const cell=document.createElement(index===0||rowIndex===0?'th':'td');
      if(index===0)cell.scope='row';
      else if(rowIndex===0)cell.scope='col';
      if(cardColumns[index-1]?.number===hole.number)cell.classList.add('current-hole');
      if(rowIndex===4&&value==='Playing')cell.classList.add('in-progress');
      cell.textContent=String(value);
      row.append(cell);
    });
    return row;
  }));
  const completed=entries.filter(e=>e?.completed).length;
  $('scorecard-summary').textContent=practicePutting?'Practice shots are not saved.':`${completed} of ${courseHoles.length} holes complete. Score total includes holes in progress. Restart hole clears that hole’s score.`;
  const cardNext=$('card-next');
  if(landscape){
    const complete=completed===courseHoles.length;
    $('card-courses').hidden=false;
    $('card-courses').href=$('course-return').href;
    if(!ranked){
      $('new-round').hidden=!complete;
      if(complete)$('scorecard-summary').textContent='Round complete · '+entries.reduce((sum,h)=>sum+h.strokes,0)+' strokes · Saved on this device';
    }
  }
  cardNext.hidden=phase!=='holed'||practicePutting||(finalHole&&!matchScores);
  cardNext.textContent=finalHole&&matchScores?'Match results':'Next hole →';
  if(landscape)cardNext.hidden=phase!=='holed'||practicePutting||!nextOpenHole();
  if(ranked){
    const total=ranked.round.total;
    $('scorecard-summary').textContent=total?
      'Round saved · '+total+(total===1?' stroke':' strokes')+' · '+scoreText(total-courseHoles.reduce((sum,h)=>sum+h.par,0))+'. Your best round counts on the leaderboard.':
      completed+' of '+courseHoles.length+' complete · Every shot saves automatically.';
    $('new-round').hidden=!total;
    cardNext.hidden=phase!=='holed';
    cardNext.textContent=total?'Leaderboard →':'Next hole →';
  }
  if(!$('scorecard-dialog').open)$('scorecard-dialog').showModal();
  if(!cardNext.hidden)cardNext.focus({preventScroll:true});
  const current=$('scorecard-body').querySelector('.current-hole');
  const scroll=current.closest('.scorecard-scroll');
  scroll.scrollLeft+=current.getBoundingClientRect().left-scroll.getBoundingClientRect().left+(current.offsetWidth-scroll.clientWidth)/2;
}
let mapView='hole';
let phase='ready', angle=0, power=0, drag=null, charging=false;
let time=0, previousTime, accumulated=0, shot, shotAge=0, origin;
let cameraDirty=true, snapCamera=true, cameraZoom=1;
let orbitDrag=null, orbitYaw=0;
let shotYardage=0;
let swing=null;
let treeMeshes, treeNotice='', deflected=null, landedOnce=false;
const canopiesHit=new Set();
let terrainView;
const shotFrustum=new THREE.Frustum();
const shotViewMatrix=new THREE.Matrix4();
const cameraForward=new THREE.Vector3();
const canopyVolume=new THREE.Sphere();
const rollAxis=new THREE.Vector3();
const material=(color,options={})=>new THREE.MeshStandardMaterial({color,roughness:.91,...options});
const makeShared=(color,options)=>{
  const value=material(color,options);
  return value;
};
const cream=makeShared('#f3e9c8');
const coral=landscape?new THREE.MeshBasicMaterial({color:'#fff8d4',side:THREE.DoubleSide}):makeShared('#ec724f',{side:THREE.DoubleSide});
const cupMaterial=makeShared('#111613',{side:THREE.DoubleSide});
const cupLinerMaterial=new THREE.MeshBasicMaterial({vertexColors:true,side:THREE.DoubleSide});
const trunk=makeShared('#534136');
const leaves=makeShared('#fff', {flatShading:true});
const ballSurface=makeShared('#fffdf2',{roughness:.43});
const golferId=readGolfer(options);
const golfer=await loadGolfer(golferId,metresPerUnit);
canvas.dataset.golfer=golferId;
scene.add(golfer.root);
// Soft contact under shoes and ball, independent of the course shadow resolution.
const contactCanvas=document.createElement('canvas');
contactCanvas.width=contactCanvas.height=64;
const contactContext=contactCanvas.getContext('2d');
const falloff=contactContext.createRadialGradient(32,32,3,32,32,32);
falloff.addColorStop(0,'#ffffff');
falloff.addColorStop(1,'#ffffff00');
contactContext.fillStyle=falloff;
contactContext.fillRect(0,0,64,64);
const contactMaterial=new THREE.MeshBasicMaterial({
  map:new THREE.CanvasTexture(contactCanvas),transparent:true,color:'#102016',opacity:.66,depthWrite:false,
});
const feet=golfer.stationary?disk(golfer.root,.57,contactMaterial,0,.012,.045):
  disk(golfer.root,golfer.stance ? .34 : .42,contactMaterial,-.81,.009,.27);
feet.scale.x=.7;
const windCount=22;
const windStreakCycleMs=3200;
const windVertices=new Float32Array(windCount*6);
const windGeometry=new THREE.BufferGeometry();
windGeometry.setAttribute('position',new THREE.BufferAttribute(windVertices,3).setUsage(THREE.DynamicDrawUsage));
const windStreaks=new THREE.LineSegments(windGeometry,new THREE.LineBasicMaterial({
  color:'#d8f6ed',transparent:true,opacity:.40,depthWrite:false,
}));
windStreaks.frustumCulled=false;
scene.add(windStreaks);
const screenWind=new THREE.Vector3();
const cameraInverse=new THREE.Quaternion();
const trailPositions=new Float32Array(180*3);
const trailGeometry=new THREE.BufferGeometry();
trailGeometry.setAttribute('position',new THREE.BufferAttribute(trailPositions,3).setUsage(THREE.DynamicDrawUsage));
trailGeometry.setDrawRange(0,0);
const trail=new THREE.Line(trailGeometry,new THREE.LineBasicMaterial({color:'#fff',transparent:true,opacity:.72}));
trail.frustumCulled=false;
scene.add(trail);
let trailCount=0, trailSample=0;
function augustaLight(){
  const sun=new THREE.DirectionalLight('#ffebc6',2.38);
  sun.position.set(-13,21,1);
  sun.castShadow=true;
  sun.shadow.mapSize.set(2048,2048);
  Object.assign(sun.shadow.camera,{left:-22,right:22,top:25,bottom:-25,near:.1,far:66});
  sun.shadow.normalBias=.014;
  sun.shadow.radius=1.7;
  sun.shadow.bias=-.00018;
  scene.add(new THREE.HemisphereLight('#dbeaff','#8d966d',1.78),sun);
  return sun;
}
const sun=landscape?landscape.setup(scene,golfer,ballSurface):augustaLight();

function mesh(parent,shape,finish,x,y,z) {
  const result=new THREE.Mesh(shape,finish);
  result.position.set(x,y,z);
  parent.add(result);
  return result;
}

function disk(parent,radius,finish,x,y,z) {
  const result=mesh(parent,new THREE.CircleGeometry(radius,32),finish,x,y,z);
  result.rotation.x=-Math.PI/2;
  return result;
}

function makeBallGeometry() {
  const geometry=new THREE.SphereGeometry(visibleBallRadius,112,76);
  const positions=geometry.attributes.position;
  const dimples=Array.from({length:290},(_,i)=>{
    const y=1-2*(i+.5)/290;
    const radius=Math.sqrt(1-y*y);
    const azimuth=i*Math.PI*(3-Math.sqrt(5));
    return [Math.cos(azimuth)*radius,y,Math.sin(azimuth)*radius];
  });
  const rim=.9967;
  for(let i=0;i<positions.count;i++){
    const x=positions.getX(i)/visibleBallRadius,y=positions.getY(i)/visibleBallRadius,z=positions.getZ(i)/visibleBallRadius;
    let alignment=rim;
    for(const [dx,dy,dz] of dimples) alignment=Math.max(alignment,x*dx+y*dy+z*dz);
    const dimple=clamp((alignment-rim)/(1-rim),0,1);
    const radius=visibleBallRadius*(1-.061*dimple*dimple*(3-2*dimple));
    positions.setXYZ(i,x*radius,y*radius,z*radius);
  }
  geometry.computeVertexNormals();
  return geometry;
}

function buildTerrain() {
  const started=monitor?performance.now():0;
  const {geometry,liner,floorY,segments}=terrainShape(hole);
  monitor?.mark('Terrain and cup mesh generation',started);
  terrainMesh=new THREE.Mesh(geometry,groundMaterial); // Physics only, never decimated.
  terrainView=terrainDetail(geometry,hole);
  mesh(course,terrainView.geometry,groundMaterial,0,0,0).receiveShadow=true;

  const [tx,tz]=hole.tee;
  // A single reusable shaft with a flared cup. The base stays on the turf.
  const teeProfile=[[.10,0],[.13,.68],[.22,.89],[.39,1.06],[.27,1.06],[0,1]];
  const teeShape=new THREE.LatheGeometry(teeProfile.map(([r,y])=>new THREE.Vector2(r*visibleBallRadius,y)),16);
  teeMesh=mesh(course,teeShape,cream,tx,ground(hole,tx,tz),tz);
  const markerRadius=.05/metresPerUnit,markerHeight=.07/metresPerUnit;
  for(const x of [tx-.21,tx+.21]){
    mesh(course,new THREE.CylinderGeometry(markerRadius*.86,markerRadius,markerHeight,12),cream,x,ground(hole,x,tz)+markerHeight/2,tz+.04).castShadow=true;
  }
  const [cx,cz]=hole.cup,cy=ground(hole,cx,cz);
  cupLiner=mesh(course,liner,cupLinerMaterial,0,0,0);
  cupFloor=mesh(course,new THREE.CircleGeometry(cupOpening,segments),cupMaterial,cx,floorY,cz);
  cupFloor.rotation.x=-Math.PI/2;
  flag=(landscape?.flagstick??standardFlag)(course,cx,cy,cz);
  if(monitor){
    const treeStart=performance.now();
    monitor.measure('Tree initialization',addTrees);
    monitor.mark('Tree initialization',treeStart);
  }else addTrees();
}

function standardFlag(parent,cx,cy,cz){
  const pinHeight=2.13/metresPerUnit,pinRadius=.008/metresPerUnit;
  mesh(parent,new THREE.CylinderGeometry(pinRadius,pinRadius,pinHeight,9),cream,cx,cy+pinHeight/2,cz);
  const flagWidth=.46/metresPerUnit,flagHeight=.32/metresPerUnit;
  const flagShape=new THREE.BufferGeometry();
  flagShape.setAttribute('position',new THREE.Float32BufferAttribute([0,0,0,flagWidth,-flagHeight*.32,.003,0,-flagHeight,0],3));
  flagShape.computeVertexNormals();
  return mesh(parent,flagShape,coral,cx,cy+pinHeight,cz);
}

function addTrees() {
  if(landscape){
    treeMeshes=landscape.forest(course);
    return;
  }
  const transform=new THREE.Object3D();
  const trunks=new THREE.InstancedMesh(new THREE.CylinderGeometry(.017,.038,1.0,8),trunk,hole.trees.length);
  const crownGeometry=new THREE.IcosahedronGeometry(1,1);
  const coordinates=crownGeometry.attributes.position;
  for(let i=0;i<coordinates.count;i++){
    const x=coordinates.getX(i),y=coordinates.getY(i),z=coordinates.getZ(i);
    const roughness=1+.105*Math.sin(x*39+y*22+z*31)+.072*Math.sin(z*31-y*15+x*28);
    coordinates.setXYZ(i,x*roughness,y*roughness,z*roughness);
  }
  crownGeometry.computeVertexNormals();
  // A tint gradient across each cluster adds depth without extra geometry.
  const shades=[];
  for(let i=0;i<coordinates.count;i++){
    const light=.87+.26*coordinates.getY(i);
    shades.push(light,light,light);
  }
  crownGeometry.setAttribute('color',new THREE.Float32BufferAttribute(shades,3));
  leaves.vertexColors=true;
  const crown=new THREE.InstancedMesh(crownGeometry,leaves,hole.trees.length*7);
  const palette=['#32513c','#4c7048','#597c4a','#607744','#395f47','#677f4b','#486d4f'].map(color=>new THREE.Color(color));
  const collisionTrees=treeShapes(hole,(cluster,i,n)=>{
    cluster.updateMatrix();
    crown.setMatrixAt(i*7+n,cluster.matrix);
    const foliage=palette[(i+n*3)%palette.length].clone();
    crown.setColorAt(i*7+n,foliage.multiplyScalar(n===0?1.17:.72+n*.063));
  });
  trunks.count=collisionTrees.length;
  crown.count=collisionTrees.length*7;
  collisionTrees.forEach((tree,i)=>{
    const {x,y,z,scale}=tree;
    transform.position.set(x,y+.49*scale,z);
    transform.rotation.set(Math.sin(i*41)*.058,i*.81,Math.sin(i*9)*.04);
    transform.scale.set(scale,scale,scale);
    transform.updateMatrix();
    trunks.setMatrixAt(i,transform.matrix);
    tree.overhangsGreen=tree.crowns.some(volume=>{
      const reach=Math.max(volume.rx,volume.rz)*1.18;
      return volume.x+reach>=greenTerrain.left&&volume.x-reach<=greenTerrain.right
        &&volume.z+reach>=greenTerrain.north&&volume.z-reach<=greenTerrain.south
        &&yardsToGreen(hole,volume.x,volume.z)<=reach*yardsPerUnit;
    });
  });
  trunks.castShadow=crown.castShadow=true;
  trunks.receiveShadow=crown.receiveShadow=true;
  course.add(trunks,crown);
  treeMeshes=treeDetail(course,trunks,crown,collisionTrees);
}

function setTreeVisibility(index,hideTrunk,hideCrown) {
  treeMeshes.visibility(index,hideTrunk,hideCrown);
}

function canopyInForeground(tree,cameraDepth,maxDepth) {
  const depth=tree.x*cameraForward.x+(tree.y+1.42*tree.scale)*cameraForward.y+tree.z*cameraForward.z-cameraDepth;
  if(depth-.93*tree.scale>maxDepth)return false;
  return tree.crowns.some(crown=>{
    canopyVolume.center.set(crown.x,crown.y,crown.z);
    canopyVolume.radius=Math.max(crown.rx,crown.ry,crown.rz)*1.18;
    const nearest=canopyVolume.center.dot(cameraForward)-cameraDepth-canopyVolume.radius;
    return nearest<=maxDepth&&shotFrustum.intersectsSphere(canopyVolume);
  });
}

function overheadView() {
  return cameraMode==='overhead'||cameraMode==='green-overhead';
}

const treeCameraPosition=new THREE.Vector3(), treeBallPosition=new THREE.Vector3();
const treeCameraRotation=new THREE.Quaternion(), treeProjection=new THREE.Matrix4();
let treeVisibilityKey;
function clearTreeSightline() {
  const address=(phase==='ready'||phase==='swing')&&!overheadView();
  const exposeGreen=cameraMode==='green-overhead'&&contourOverlay.value;
  const clearForeground=address&&cameraMode==='follow';
  const sightEnd=ballMesh.position;
  const key=[address,exposeGreen,clearForeground,cameraMode].join('/');
  const sameView=key===treeVisibilityKey&&(!address||
    (treeCameraPosition.equals(camera.position)&&treeCameraRotation.equals(camera.quaternion)&&
      treeProjection.equals(camera.projectionMatrix)&&treeBallPosition.equals(sightEnd)));
  if(sameView)return;
  treeVisibilityKey=key;
  treeCameraPosition.copy(camera.position);
  treeCameraRotation.copy(camera.quaternion);
  treeProjection.copy(camera.projectionMatrix);
  treeBallPosition.copy(sightEnd);
  let cameraDepth=0,maxDepth=0;
  if(clearForeground){
    camera.getWorldDirection(cameraForward);
    shotViewMatrix.multiplyMatrices(camera.projectionMatrix,camera.matrixWorldInverse);
    shotFrustum.setFromProjectionMatrix(shotViewMatrix);
    cameraDepth=camera.position.dot(cameraForward);
    maxDepth=sightEnd.dot(cameraForward)-cameraDepth+(surface(hole,state.x,state.z)==='green'?.55:.21);
  }
  for(const tree of treeMeshes.collisionTrees){
    const blocking=address?intersectTree(tree,camera.position,sightEnd,.18):null;
    const hideTrunk=blocking?.type==='trunk'||(blocking?.type==='canopy'&&Boolean(intersectTree(tree,camera.position,sightEnd,.18,false)));
    const hideCrown=(exposeGreen&&tree.overhangsGreen)||Boolean(blocking)||(clearForeground&&canopyInForeground(tree,cameraDepth,maxDepth));
    setTreeVisibility(tree.index,hideTrunk,hideCrown);
  }
}

function groundDetail() {
  const textureCanvas=document.createElement('canvas');
  textureCanvas.width=textureCanvas.height=128;
  const ctx=textureCanvas.getContext('2d');
  ctx.fillStyle='#888';
  ctx.fillRect(0,0,128,128);
  let seed=27131;
  const random=()=>((seed=(Math.imul(seed,1664525)+1013904223)>>>0)/4294967296);
  for(let i=0;i<4300;i++){
    const x=random()*128,y=random()*128, shade=Math.round(73+random()*119);
    ctx.strokeStyle='rgba('+shade+','+shade+','+shade+',.44)';
    ctx.beginPath();
    ctx.moveTo(x,y);
    ctx.lineTo(x+(random()-.52)*3,y-1-random()*3.2);
    ctx.stroke();
  }
  const profiles=ctx.getImageData(0,0,128,128);
  // Pack fine strokes, sand grit and broader clumps into a single mipmapped texture.
  // Wrap the smoothing kernel so the coarse pattern tiles without visible seams.
  const noise=new Float32Array(128*128);
  for(let i=0;i<noise.length;i++)noise[i]=random()-.5;
  for(let pixel=0;pixel<profiles.data.length;pixel+=4){
    profiles.data[pixel+1]=Math.round(46+170*random());
    const x=(pixel>>2)&127,y=pixel>>9;
    const at=(dx,dy)=>noise[((y+dy)&127)*128+((x+dx)&127)];
    profiles.data[pixel+2]=128+92*(at(0,0)+.5*(at(-1,0)+at(1,0)+at(0,1)+at(0,-1)));
  }
  ctx.putImageData(profiles,0,0);
  const texture=new THREE.CanvasTexture(textureCanvas);
  texture.wrapS=texture.wrapT=THREE.RepeatWrapping;
  texture.repeat.set(135,395);
  texture.anisotropy=Math.min(renderer.capabilities.getMaxAnisotropy(),4);
  return texture;
}

function sandCoverage(width,height) {
  const mask=document.createElement('canvas');
  mask.width=width;
  mask.height=height;
  const ctx=mask.getContext('2d');
  for(const outline of hole.bunkers){
    ctx.beginPath();
    for(const [x,z] of outline)ctx.lineTo((x/hole.width+.5)*width,(z/hole.length+.5)*height);
    ctx.fill();
  }
  return ctx.getImageData(0,0,width,height).data;
}

async function makeGroundMaterial() {
  if(landscape){
    turfPreview=landscape.coursePlan?.();
    groundMaterial=await landscape.makeGroundMaterial(contourOverlay);
    return;
  }
  const aerialStart=debugPerformance?performance.now():0;
  const bytes=await aerialData;
  let aerial;
  if(bytes){
    const url=URL.createObjectURL(bytes);
    try{aerial=await new THREE.TextureLoader().loadAsync(url);}catch{ /* Lie colors work without photography. */ }
    finally{URL.revokeObjectURL(url);}
  }
  if(monitor)monitor.mark('Aerial request and decode',aerialStart);
  const materialStart=debugPerformance?performance.now():0;
  const turf=document.createElement('canvas');
  turf.width=520;
  turf.height=Math.round(turf.width*hole.length/hole.width);
  const ctx=turf.getContext('2d');
  if(aerial)ctx.drawImage(aerial.image,0,0,turf.width,turf.height);
  else{ctx.fillStyle='#9d9d9d';ctx.fillRect(0,0,turf.width,turf.height);}
  const colors=ctx.getImageData(0,0,turf.width,turf.height);
  const strengths=new Uint8Array(turf.width*turf.height*4);
  const sandMask=sandCoverage(turf.width,turf.height);
  const horizontalStep=8,verticalStep=turf.width*horizontalStep;
  for(let row=0;row<turf.height;row++){
    const z=((row+.5)/turf.height-.5)*hole.length;
    for(let column=0;column<turf.width;column++){
      const x=((column+.5)/turf.width-.5)*hole.width;
      const pixel=(row*turf.width+column)*4;
      const lie=surface(hole,x,z);
      const alpha=pixel+3;
      const coverage=sandMask[alpha]/255;
      let sandLip=0;
      let [r,g,b,strength]=paintTurf(lie==='sand'?'rough':lie,x,z,colors.data[pixel],colors.data[pixel+1],colors.data[pixel+2]);
      if(coverage>0){
        const neighbors=sandMask[alpha-horizontalStep]+sandMask[alpha+horizontalStep]
          +sandMask[alpha-verticalStep]+sandMask[alpha+verticalStep];
        sandLip=(1-neighbors/1020)*coverage;
        const [sr,sg,sb,grit]=paintTurf('sand',x,z,colors.data[pixel],colors.data[pixel+1],colors.data[pixel+2],sandLip);
        r=THREE.MathUtils.lerp(r,sr,coverage);
        g=THREE.MathUtils.lerp(g,sg,coverage);
        b=THREE.MathUtils.lerp(b,sb,coverage);
        strength=THREE.MathUtils.lerp(strength,grit,coverage);
      }
      colors.data[pixel]=r;
      colors.data[pixel+1]=g;
      colors.data[pixel+2]=b;
      const texturePixel=((turf.height-1-row)*turf.width+column)*4;
      strengths[texturePixel]=Math.round(strength*255);
      strengths[texturePixel+1]=sandMask[alpha];
      strengths[texturePixel+2]=Math.round(sandLip*255);
      if(x>=greenTerrain.left-.05&&x<=greenTerrain.right+.05&&z>=greenTerrain.north-.05&&z<=greenTerrain.south+.05){
        strengths[texturePixel+3]=Math.round(greenCoverageAt(hole,x,z)*255);
      }
    }
  }
  ctx.putImageData(colors,0,0);
  aerial?.dispose();
  turfPreview=turf;
  const colorMap=new THREE.CanvasTexture(turf);
  colorMap.colorSpace=THREE.SRGBColorSpace;
  colorMap.anisotropy=Math.min(renderer.capabilities.getMaxAnisotropy(),8);
  const grainMap=new THREE.DataTexture(strengths,turf.width,turf.height);
  grainMap.magFilter=THREE.LinearFilter;
  grainMap.minFilter=THREE.LinearMipmapLinearFilter;
  grainMap.generateMipmaps=true;
  grainMap.needsUpdate=true;
  holeResources.add(grainMap);
  const detail=groundDetail();
  groundMaterial=makeShared('#fff',{map:colorMap,bumpMap:detail,bumpScale:.0009});
  groundMaterial.onBeforeCompile=shader=>{
    shader.uniforms.terrainGrain={value:grainMap};
    shader.uniforms.contourOverlay=contourOverlay;
    shader.uniforms.contourInterval={value:.1524/metresPerUnit};
    shader.uniforms.contourBase={value:ground(hole,...hole.cup)};
    shader.uniforms.greenElevation={value:new THREE.Vector2(greenTerrain.low,1/Math.max(.001,greenTerrain.high-greenTerrain.low))};
    shader.uniforms.elevationPalette={value:elevationColors.map(color=>new THREE.Color(color))};
    shader.vertexShader='varying vec3 groundPoint;\n'+shader.vertexShader.replace('#include <begin_vertex>',`
      #include <begin_vertex>
      groundPoint=position;
    `);
    shader.fragmentShader=`
      varying vec3 groundPoint;
      uniform sampler2D terrainGrain;
      uniform bool contourOverlay;
      uniform float contourInterval;
      uniform float contourBase;
      uniform vec2 greenElevation;
      uniform vec3 elevationPalette[5];
    `+shader.fragmentShader.replace('#include <map_fragment>',`
      #include <map_fragment>
      vec2 detail = texture2D( bumpMap, vBumpMapUv ).rg - .5;
      vec4 masks = texture2D( terrainGrain, vMapUv );
      float grooves = (dot(groundPoint.xz, vec2(.54,.84)) + .035 * sin(groundPoint.x * 5.4 - groundPoint.z * 3.3)) * 920.;
      float raking = cos(grooves) * (1. - smoothstep(.45, 2.8, fwidth(grooves))) * (1. - .82 * masks.b);
      float passes = cos(grooves * .22) * (1. - smoothstep(.55, 2.4, fwidth(grooves * .22)));
      // A second, coarser nap survives mip filtering beyond individual blades.
      float roughMask=smoothstep(.42,.76,masks.r)*(1.-masks.g);
      vec2 napUV=groundPoint.xz*vec2(1.72,1.14);
      vec3 napSample=texture2D(bumpMap,napUV).rgb-.5;
      float nap=napSample.r;
      float coarse=texture2D(bumpMap,vec2(napUV.y,-napUV.x)*.236).b-.5;
      float field=smoothstep(.15,.32,masks.r)*(1.-masks.a);
      float fieldGrain=(napSample.b*.55+coarse*.45)*(.18+.64*roughMask)*field;
      float turfGrain = detail.r * masks.r + fieldGrain + nap*(.12+.58*roughMask)*(1.-masks.a);
      // Broad overlapping rake passes remain readable once fine grooves filter out.
      float sweep=grooves*.068+1.8*sin(groundPoint.z*4.+groundPoint.x*2.);
      float ridges=cos(sweep)*(1.-smoothstep(.8,3.,fwidth(sweep)));
      float sandGrain=detail.g*.42+napSample.g*.15+coarse*.21+raking*.065
        +passes*.052+ridges*.058-.26*masks.b;
      float relief = mix(turfGrain, detail.g * .39 + raking * .11, masks.g);
      diffuseColor.rgb *= 1.0 + mix(turfGrain * 1.5, sandGrain, masks.g);
    `).replace('#include <normal_fragment_maps>',`
      normal = perturbNormalArb(-vViewPosition, normal, vec2(dFdx(relief),dFdy(relief)) * bumpScale, faceDirection);
    `).replace('#include <opaque_fragment>',`
      if(contourOverlay){
        float green=smoothstep(.36,.66,masks.a);
        float outline=smoothstep(.24,.43,masks.a)*(1.-smoothstep(.53,.73,masks.a));
        float band=4.*clamp((groundPoint.y-greenElevation.x)*greenElevation.y,0.,1.);
        vec3 heat=band<1.?mix(elevationPalette[0],elevationPalette[1],band):
          band<2.?mix(elevationPalette[1],elevationPalette[2],band-1.):
          band<3.?mix(elevationPalette[2],elevationPalette[3],band-2.):mix(elevationPalette[3],elevationPalette[4],band-3.);
        vec2 grid=(groundPoint.xz+vec2(.075))/.15;
        vec2 gridWidth=max(vec2(.002),fwidth(grid));
        vec2 gridEdge=abs(fract(grid+.5)-.5);
        vec2 gridLines=(1.-smoothstep(gridWidth*.48,gridWidth*1.08,gridEdge))*(1.-smoothstep(vec2(.25),vec2(.65),gridWidth));
        float level=(groundPoint.y-contourBase)/contourInterval;
        float pixel=fwidth(level);
        float edge=abs(fract(level+.5)-.5);
        float width=max(.002,pixel);
        float line=(1.-smoothstep(width*.62,width*1.55,edge))*(1.-smoothstep(.25,.57,pixel));
        outgoingLight=mix(outgoingLight,heat,green*.82);
        outgoingLight=mix(outgoingLight,vec3(.84,.97,.92),green*(max(gridLines.x,gridLines.y)*.27+line*.16));
        outgoingLight=mix(outgoingLight,vec3(.84,.97,.92),outline*.33);
      }
      #include <opaque_fragment>
    `);
  };
  monitor?.mark('Procedural turf and material creation',materialStart);
}

function addSky() {
  const finish=new THREE.ShaderMaterial({
    side:THREE.BackSide,depthWrite:false,
    vertexShader:`
      varying vec3 direction;
      void main(){
        direction=position;
        gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);
      }
    `,
    fragmentShader:`
      varying vec3 direction;
      float hash(vec2 p){return fract(sin(dot(p,vec2(127.1,311.7)))*43758.5453);}
      float noise(vec2 p){
        vec2 i=floor(p),f=fract(p);
        f=f*f*(3.-2.*f);
        return mix(mix(hash(i),hash(i+vec2(1,0)),f.x),mix(hash(i+vec2(0,1)),hash(i+vec2(1,1)),f.x),f.y);
      }
      void main(){
        vec3 d=normalize(direction);
        float altitude=max(d.y,0.);
        vec3 sky=mix(vec3(.76,.84,.85),vec3(.15,.36,.64),smoothstep(0.,.85,altitude));
        float sunlight=max(dot(d,normalize(vec3(-.82,.41,.19))),0.);
        sky+=vec3(.25,.18,.09)*pow(sunlight,7.);
        vec2 p=d.xz/(.28+altitude)*3.2;
        float cloud=.57*noise(p)+.28*noise(p*2.03)+.15*noise(p*4.13);
        sky=mix(sky,vec3(.89,.91,.86),smoothstep(.54,.76,cloud)*smoothstep(.015,.25,altitude)*.67);
        gl_FragColor=vec4(sky,1.);
        #include <tonemapping_fragment>
        #include <colorspace_fragment>
      }
    `,
  });
  const sky=new THREE.Mesh(new THREE.SphereGeometry(102,26,14),finish);
  sky.renderOrder=-20;
  scene.add(sky);
}

function mapPoint(x,z) {
  const view=mapViews[mapView];
  const dx=x-view.x,dz=z-view.z;
  const right=-view.upZ*dx+view.upX*dz;
  const down=-view.upX*dx-view.upZ*dz;
  return [(right/view.width+.5)*minimap.width,(down/view.depth+.5)*minimap.height];
}

function orientGreenMap() {
  const view=mapViews.green;
  const dx=view.x-state.x,dz=view.z-state.z;
  const distance=Math.hypot(dx,dz);
  const upX=distance<1e-4?view.upX:dx/distance,upZ=distance<1e-4?view.upZ:dz/distance;
  const aspect=minimap.width/minimap.height;
  if(view.aspect===aspect&&Math.hypot(upX-view.upX,upZ-view.upZ)<1e-6)return;
  view.aspect=aspect;
  view.upX=upX;
  view.upZ=upZ;

  // Fit the green around the centered pin, regardless of the approach angle.
  let halfWidth=0,halfDepth=0;
  for(const x of [greenTerrain.left,greenTerrain.right]){
    for(const z of [greenTerrain.north,greenTerrain.south]){
      halfWidth=Math.max(halfWidth,Math.abs(-upZ*(x-view.x)+upX*(z-view.z)));
      halfDepth=Math.max(halfDepth,Math.abs(upX*(x-view.x)+upZ*(z-view.z)));
    }
  }
  view.depth=Math.max(6.6,2*(halfDepth+.25),2*(halfWidth+.25)/aspect);
  view.width=view.depth*aspect;
}

function setMapView(next) {
  mapView=next;
}

async function buildMap(view) {
  const camera=new THREE.OrthographicCamera(-view.width/2,view.width/2,view.depth/2,-view.depth/2,.1,110);
  if(landscape)camera.layers.enable(3);
  camera.position.set(view.x,35,view.z);
  camera.up.set(view.upX,0,view.upZ);
  camera.lookAt(view.x,0,view.z);
  const target=new THREE.WebGLRenderTarget(view.pixelWidth,view.pixelHeight,{colorSpace:THREE.SRGBColorSpace});
  const pixels=new Uint8Array(view.pixelWidth*view.pixelHeight*4);
  const greenView=view.kind==='green';
  const overlays=[golfer.root,windStreaks,ballMesh,teeMesh,shadow,trail,grass.group,...(greenView?[treeMeshes.trunks,...treeMeshes.bands]:[])].filter(Boolean);
  const visibility=overlays.map(object=>object.visible);
  const obscuringTrees=treeMeshes.hiddenTrunks.flatMap((trunk,i)=>{
    const crown=treeMeshes.hiddenCrowns[i];
    return trunk||crown?[[i,trunk,crown]]:[];
  });
  for(const [index] of obscuringTrees)setTreeVisibility(index,false,false);
  treeMeshes.update();
  for(const object of overlays)object.visible=false;
  const showContours=contourOverlay.value;
  contourOverlay.value=view.contours;
  const previousTarget=renderer.getRenderTarget();
  const fogProperty=landscape?'density':'near';
  const savedFog=scene.fog[fogProperty];
  scene.fog[fogProperty]=landscape ? .002 : 60;
  let readback;
  try{
    try{
      renderer.setRenderTarget(target);
      renderer.render(scene,camera);
      if(renderer.readRenderTargetPixelsAsync){
        readback=renderer.readRenderTargetPixelsAsync(target,0,0,view.pixelWidth,view.pixelHeight,pixels);
      }else renderer.readRenderTargetPixels(target,0,0,view.pixelWidth,view.pixelHeight,pixels);
    }finally{
      renderer.setRenderTarget(previousTarget);
      scene.fog[fogProperty]=savedFog;
      contourOverlay.value=showContours;
      overlays.forEach((object,i)=>{object.visible=visibility[i];});
      for(const [index,trunk,crown] of obscuringTrees)setTreeVisibility(index,trunk,crown);
      treeMeshes.update();
    }
    await readback;
    const background=document.createElement('canvas');
    background.width=view.pixelWidth;
    background.height=view.pixelHeight;
    const context=background.getContext('2d');
    const image=context.createImageData(background.width,background.height);
    const stride=background.width*4;
    for(let row=0;row<background.height;row++){
      const start=(background.height-row-1)*stride;
      image.data.set(pixels.subarray(start,start+stride),row*stride);
    }
    context.putImageData(image,0,0);
    return background;
  }finally{target.dispose();}
}

function mapKey(kind,view,contours) {
  return [hole.number,kind,view.upX,view.upZ,view.depth,minimap.width,minimap.height,contours].join('/');
}
function drawMap(pinDistance,onGreen) {
  const desiredView=onGreen&&phase!=='flight'?'green':'hole';
  if(desiredView==='green'&&(mapView!=='green'||phase==='ready'))orientGreenMap();
  if(mapView!==desiredView)setMapView(desiredView);
  const view=mapViews[mapView];
  view.width=view.depth*minimap.width/minimap.height;
  const contours=mapView==='green'&&contourOverlay.value;
  const key=mapKey(mapView,view,contours);
  const image=mapCache.get(key,{...view,kind:mapView,contours,pixelWidth:minimap.width,pixelHeight:minimap.height});
  const aiming=phase==='ready'&&clubs[clubIndex].flight;
  const paintKey=[key,Boolean(image),state.x,state.z,pinDistance,clubIndex,aiming?angle:null].join('/');
  if(paintKey===mapPaintKey)return;
  mapPaintKey=paintKey;
  if(image)map.drawImage(image,0,0);
  else{
    map.fillStyle='#243e36';
    map.fillRect(0,0,minimap.width,minimap.height);
    if(turfPreview){
      const scale=minimap.height/view.depth;
      map.save();
      map.translate(minimap.width/2,minimap.height/2);
      map.rotate(Math.atan2(-view.upX,-view.upZ));
      map.scale(scale,scale);
      map.drawImage(turfPreview,-hole.width/2-view.x,-hole.length/2-view.z,hole.width,hole.length);
      map.restore();
    }
  }
  // Reuse the real overhead raster before drawing the small HUD markers.
  if(plannerBase.dataset.key!==key+Boolean(image)){
    plannerBase.getContext('2d').drawImage(minimap,0,0);
    plannerBase.dataset.key=key+Boolean(image);
    planner.setMap(plannerBase,view);
  }
  const [x,z]=mapPoint(state.x,state.z);
  if(aiming){
    const club=clubs[clubIndex];
    const range=club.carry/yardsPerUnit;
    const [endX,endZ]=mapPoint(state.x+range*Math.cos(angle),state.z+range*Math.sin(angle));
    map.save();
    map.strokeStyle='#fff';
    map.lineWidth=4;
    map.lineCap='round';
    map.setLineDash([.1,10]);
    map.beginPath();
    map.moveTo(x,z);
    map.lineTo(endX,endZ);
    map.stroke();
    map.restore();
  }
  const [pinX,pinZ]=mapPoint(...hole.cup);
  map.fillStyle='#fff3cc';
  map.fillRect(pinX-1,pinZ-8,2,10);
  map.fillStyle='#ff946c';
  map.fillRect(pinX+1,pinZ-8,8,5);
  const readout=pinDistance+' to pin';
  if($('map-yardage').textContent!==readout)$('map-yardage').textContent=readout;
  const description=readout+(mapView==='green'?'. Green close-up.':'. Hole map.');
  if($('map-control').getAttribute('aria-label')!==description)$('map-control').setAttribute('aria-label',description);
  map.beginPath();
  map.arc(x,z,4.7,0,Math.PI*2);
  map.fillStyle='#fff3cc';
  map.fill();
  map.lineWidth=1.6;
  map.strokeStyle='#123121';
  map.stroke();
}

function formatShotDistance(yards) {
  return clubs[clubIndex].flight?Math.round(yards)+' yd':Math.round(yards*3)+' ft';
}

const mapPanel=$('map-panel');
const touchAim=$('touch-aim');
const stageControls=canvas.parentElement.querySelector('.stage-controls');
function updatePinIndicator(distance) {
  pinIndicator.hidden=phase==='holed';
  if(pinIndicator.hidden)return;

  // Pick the turn direction before perspective projection mirrors points behind us.
  pinProjection.copy(flag.position).applyMatrix4(camera.matrixWorldInverse);
  const behind=camera.isPerspectiveCamera&&pinProjection.z>=-camera.near;
  const w=canvas.clientWidth,h=canvas.clientHeight;
  let x,y;
  if(behind){
    x=pinProjection.x<0?-1:w+1;
    y=h*.36;
  }else{
    pinProjection.applyMatrix4(camera.projectionMatrix);
    x=(1+pinProjection.x)*w/2;
    y=(1-pinProjection.y)*h/2;
  }
  // Reserve room for the widest label, wind, playback controls and minimap.
  const left=clamp(x,42,w-42);
  let minY=left<116?82:38;
  if(stageControls.offsetWidth&&left+42>stageControls.offsetLeft){
    minY=Math.max(minY,stageControls.offsetTop+stageControls.offsetHeight+36);
  }
  if(!speedHint.hidden&&left>w-188)minY=Math.max(minY,speedHint.offsetTop+speedHint.offsetHeight+42);
  let maxY=left+42>mapPanel.offsetLeft?mapPanel.offsetTop-6:h-8;
  if(left-42<touchAim.offsetLeft+touchAim.offsetWidth&&touchAim.offsetHeight){
    maxY=Math.min(maxY,touchAim.offsetTop-6);
  }
  const top=clamp(y,minY,maxY);
  const side=x<42?'left':x>w-42?'right':y<minY?'up':'down';
  if(pinIndicator.dataset.side!==side)pinIndicator.dataset.side=side;
  pinIndicator.style.left=left+'px';
  pinIndicator.style.top=top+'px';
  if(pinIndicator.textContent!==distance)pinIndicator.textContent=distance;
}

function aimAt(targetX,targetZ) {
  angle=Math.atan2(targetZ-state.z,targetX-state.x);
  viewHeading=angle;
}

function resetHeading() {
  const range=gap(state.x,state.z,hole.cup)*yardsPerUnit;
  if(range>clubs[0].carry+35){
    const z=state.z-Math.min(16,hole.distance*.55);
    aimAt(fairwayX(hole,z),z);
  }else aimAt(...hole.cup);
}

function lieLabel(lie,x=state.x,z=state.z) {
  return isFringe(lie,yardsToGreen(hole,x,z))?'Fringe':labels[lie];
}

const speedHint=$('shot-speed');
let speedPointer=null, speedKey=false;
function updateSpeed(){
  const fast=speedPointer!==null||speedKey;
  speedHint.dataset.fast=String(fast);
  speedHint.textContent=fast?'3× speed':'Hold for 3× speed';
}
function resetSpeed(){
  const id=speedPointer;
  speedPointer=null;
  speedKey=false;
  if(id!==null&&canvas.hasPointerCapture(id))canvas.releasePointerCapture(id);
  updateSpeed();
}
function releaseSpeed(event){
  if(event.pointerId!==speedPointer)return;
  speedPointer=null;
  updateSpeed();
}
for(const type of ['pointerup','pointercancel','lostpointercapture']){
  canvas.addEventListener(type,releaseSpeed);
}

const finalHole=hole.number===(matchScores?frontNine:courseHoles).length;
function nextOpenHole(){
  const open=courseHoles.filter(h=>!scorecard[h.number]?.completed);
  return open.find(h=>h.number>hole.number)??open[0];
}
function advanceRound(){
  if(phase!=='holed'||practicePutting)return;
  if(landscape&&!ranked){
    const next=nextOpenHole();
    if(next)location.assign(roundUrl(options,{number:next.number}));
    return;
  }
  if(ranked){
    const next=nextOpenHole();
    location.assign(next?playUrl(ranked.round.course,next.number,ranked.round.id):boardUrl(ranked.round.course));
    return;
  }
  if(finalHole){
    $('scorecard-dialog').close();
    if(matchScores)showMatchResults();
    return;
  }
  location.assign(roundUrl(options,matchScores?{scores:[...matchScores,strokes]}:{number:hole.number+1}));
}
$('new-round').onclick=()=>{
  if(ranked)return location.assign(playUrl(ranked.round.course,1,'new'));
  if(!landscape||nextOpenHole())return;
  try{
    localStorage.setItem(previousKey,JSON.stringify(scorecard));
    localStorage.removeItem(scorecardKey);
  }catch{/* Storage is optional. */}
  location.assign(roundUrl(options,{number:1}));
};
$('card-next').addEventListener('click',advanceRound);
$('next').addEventListener('click',advanceRound);

let showBagNextFrame=false;
const plannerBase=document.createElement('canvas');
plannerBase.width=minimap.width;
plannerBase.height=minimap.height;
const planner=createBag({
  state,teeControl,lieLabel,updateTee,
  lightweight:()=>!qualitySettings.effects||navigator.deviceMemory<=4,
  rattle(){shotAudio.unlock();shotAudio.play('clubs');},
  choose(index){clubIndex=index;orbitYaw=0;updatePanel();},
  aim:aimAt,
  focusCourse(animate){
    if(animate)canvas.animate([{transform:'scale(1.045)'},{transform:'scale(1)'}],
      {duration:145,easing:'ease-out'});
    canvas.focus({preventScroll:true});
    cameraDirty=snapCamera=true;
    previousTime=undefined;
    wakeView();
    scheduleFrame();
  },
});

function openBag(){
  stopFlyover();
  if(impactView){impactView=null;showBagNextFrame=false;}
  if(phase!=='ready'||charging||drag||contextLost||document.querySelector('dialog[open]'))return;
  turnHold=null;
  stopOrbit();
  planner.show(clubIndex,angle,strokes+1);
}
$('open-bag').onclick=openBag;
document.addEventListener('keydown',event=>{
  if(event.key.toLowerCase()!=='b'||event.repeat||event.altKey||event.ctrlKey||event.metaKey||
    event.target.closest('input,select,textarea,[contenteditable],dialog,nav'))return;
  openBag();
});

function lockShotControls(locked) {
  $('flyover').hidden=locked||!landscape?.flyover;
  touchAim.hidden=locked;
  $('open-bag').disabled=locked;
  $('club').disabled=locked;
  teeControl.disabled=locked;
}

function updateTee(index=clubIndex) {
  const addressing=phase==='ready'||phase==='swing';
  const tee=addressing?teeSetup(hole,clubs[index],state,teeLevel()):null;
  teeHeight=tee?.height??0;
  teeControl.hidden=!tee;
  teeMesh.visible=Boolean(tee);
  if(tee)teeMesh.scale.y=teeHeight;
}

function updatePanel() {
  $('next').hidden=phase!=='holed'||practicePutting||(ranked?Boolean(ranked.round.total):landscape?!nextOpenHole():finalHole);
  speedHint.hidden=phase!=='flight'&&phase!=='rolling';
  if(speedHint.hidden)resetSpeed();
  $('hole-label').textContent=courseName+' · Hole '+hole.number;
  $('hole-details').textContent='Par '+hole.par+' · '+hole.yards+' yd';
  $('hole-name').textContent=hole.name;
  const lie=surface(hole,state.x,state.z);
  $('lie').textContent=lieLabel(lie)??'–';
  const windMph=Math.round(Math.hypot(...hole.wind)*4);
  const arrow=$('course-wind-direction');
  $('course-wind-value').textContent=windMph+' mph';
  arrow.hidden=!windMph;
  // One pass per second at 4 mph. Cap the animation rate in strong winds.
  if(windMph)arrow.style.setProperty('--wind-duration',Math.max(.3,4/windMph)+'s');
  if(phase==='ready'){
    const atTee=onTee(hole,state.x,state.z);
    for(const [i,club] of clubs.entries()){
      const option=$('club').options[i];
      const {blocked,risky}=clubPlay(lie,club,atTee);
      option.disabled=Boolean(blocked);
      const distance=club.flight?club.carry+' yd carry':basePuttFeet(1)+' ft roll';
      option.textContent=club.name+' · '+(blocked||distance+(risky?' · Risky':''));
    }
    if($('club').options[clubIndex].disabled)clubIndex=suggestedClub(hole,state.x,state.z);
    golfer.equip?.(clubs[clubIndex]);
  }
  $('club-spread').hidden=phase!=='ready'||!clubPlay(lie,clubs[clubIndex],onTee(hole,state.x,state.z)).risky;
  $('lie-strength').textContent=lieAdjustment(lie,clubs[clubIndex])||'0%';
  $('club').value=String(clubIndex);
  lockShotControls(phase!=='ready'||Boolean(drag)||charging);
  updateTee();
  if(phase==='ready'&&rapier)prepareGroundPhysics();
}

function restartHole({restore=false}={}) {
  if(ranked&&!restore)return;
  turnHold=null;
  stopFlyover(false);
  impactView=null;
  delete canvas.parentElement.dataset.late;
  const start=monitor?performance.now():0;
  const saved=restore&&!practicePutting?scorecard[hole.number]:null;
  if(!restore)clearCurrentScore();
  stopGroundPhysics();
  cup.reset();
  cancelAim();
  stopOrbit();
  swing=null;
  deflected=null;
  landedOnce=false;
  treeNotice='';
  canopiesHit.clear();
  clearTrail();
  if(!course){
    course=new THREE.Group();
    scene.add(course);
    if(monitor)monitor.measure('Terrain creation',buildTerrain);
    else buildTerrain();
    renderer.shadowMap.needsUpdate=true;
    setMapView('hole');
    shadow=disk(course,visibleBallRadius*1.85,contactMaterial,0,0,0);
    const ballStart=monitor?performance.now():0;
    ballMesh=mesh(course,makeBallGeometry(),ballSurface,0,0,0);
    monitor?.mark('Dimpled ball geometry',ballStart);
  }else{
    courseReuses++;
    mapCache.reuse(mapKey('hole',mapViews.hole,false));
    ballMesh.quaternion.identity();
  }
  orbitYaw=0;
  cameraZoom=1;
  setMapView('hole');
  [state.x,state.z]=practicePutting?[hole.cup[0]-.22,hole.cup[1]-.22]:hole.tee;
  state.vx=state.vz=0;
  strokes=0;
  teeControl.querySelector('input[value="0"]').checked=true;
  accumulated=0;
  phase='ready';
  if(saved&&Number.isSafeInteger(saved.strokes)&&saved.strokes>0&&Number.isFinite(saved.x)&&Number.isFinite(saved.z)&&Math.abs(saved.x)<=hole.width/2&&Math.abs(saved.z)<=hole.length/2){
    state.x=saved.x;
    state.z=saved.z;
    strokes=saved.strokes;
    if(saved.completed===true)phase='holed';
  }
  clearTrail();
  clubIndex=suggestedClub(hole,state.x,state.z);
  resetHeading();
  placeStaticGolfer();
  updatePanel();
  snapCamera=cameraDirty=true;
  showBagNextFrame=phase==='ready';
  monitor?.mark(restore?'Initial hole setup':'Hole restart',start);
  $('message').textContent=phase==='holed'?'Hole complete. View the scorecard or choose another hole.':'Pull down on the course, then swipe up and release to hit.';
}

function setPower(value) {
  power=clamp(value,0,1);
}

function placeLabel(label,text,x,y,above=false){
  const value=label===aimDistance?aimValue:label;
  if(value.textContent!==text)value.textContent=text;
  label.hidden=false;
  const w=label.offsetWidth,h=label.offsetHeight;
  const left=above?x-w/2:x-w-14;
  const top=above?y-h-16:y-h/2;
  label.style.left=clamp(left,4,canvas.clientWidth-w-4)+'px';
  label.style.top=clamp(top,4,canvas.clientHeight-h-4)+'px';
}

function showShotDistance(){
  if(phase!=='ready'||(!drag&&!charging)||power<=0){
    aimDistance.hidden=true;
    return;
  }
  const rect=canvas.getBoundingClientRect();
  const x=drag?drag.lastX-rect.left:rect.width/2;
  const y=drag?drag.lastY-rect.top:rect.height*.75;
  const club=clubs[clubIndex];
  const adjustment=lieAdjustment(surface(hole,state.x,state.z),club);
  if(adjustment)aimDistance.dataset.adjustment=adjustment;
  else delete aimDistance.dataset.adjustment;
  // Rounded yardage can reach the displayed limit before the pull is full.
  aimMax.hidden=power<1;
  const yards=club.flight?baseCarry(club,power):basePuttFeet(power)/3;
  placeLabel(aimDistance,formatShotDistance(yards),x,y);
}

function prepareGroundPhysics() {
  // Course geometry is fixed, so the collider world can be reused after resets.
  if(!groundPhysics){
    const worldStart=debugPerformance?performance.now():0;
    try{
      groundPhysics=makeGroundPhysics(rapier,hole,terrainMesh,cupLiner,cupFloor,cupOpening,cupDepth,visibleBallRadius,treeMeshes.collisionTrees,monitor);
      monitor?.mark('Physics world and colliders',worldStart);
    }catch(error){
      rapier=null;
      monitor?.failure('physicsFallbacks',error);
      console.warn('Could not prepare the course collider. Using classic ball physics.',error);
    }
  }
  return groundPhysics;
}

function stopGroundPhysics() {
  if(!groundPhysicsRunning)return;
  groundPhysics.stop();
  groundPhysicsRunning=false;
}

function shotDirection() {
  return angle;
}

function clearTrail() {
  trailCount=0;
  trailSample=0;
  trailGeometry.setDrawRange(0,0);
}

function sampleTrail(point) {
  // Keep one live endpoint on the ball between samples. Recycle the oldest
  // point on long shots so the line never freezes before the ball stops.
  if(shotAge>=trailSample){
    trailSample=shotAge+.044;
    if(trailCount===trailPositions.length/3-1){
      trailPositions.copyWithin(0,3);
      trailCount--;
    }
    point.toArray(trailPositions,trailCount*3);
    trailCount++;
  }
  point.toArray(trailPositions,trailCount*3);
  trailGeometry.attributes.position.needsUpdate=true;
  trailGeometry.setDrawRange(0,trailCount+1);
}

function clearSwipe(){
  clearTimeout(guideTimer);
  clearTimeout(feedbackTimer);
  pullGuide.hidden=swipeGuide.hidden=shotFeedback.hidden=aimDistance.hidden=true;
}

function drawSwipe(line,start,end,rect){
  const dx=end.x-start.x,dy=end.y-start.y;
  line.hidden=false;
  line.style.left=start.x-rect.left+'px';
  line.style.top=start.y-rect.top+'px';
  line.style.width=Math.hypot(dx,dy)+'px';
  line.style.transform='rotate('+Math.atan2(dy,dx)+'rad)';
}

function cancelAim() {
  if(drag){
    const old=drag;
    if(old.strike)$('message').textContent='Swing canceled. Pull down to try again.';
    drag=null;
    angle=old.angle;
    if(canvas.hasPointerCapture(old.id)) canvas.releasePointerCapture(old.id);
  }
  charging=false;
  delete canvas.dataset.aiming;
  clearSwipe();
  setPower(0);
  lockShotControls(phase!=='ready');
}

let playbackShot;
async function shoot(direction,curve=0) {
  const lie=surface(hole,state.x,state.z);
  if(phase!=='ready'||power<=0||clubPlay(lie,clubs[clubIndex],onTee(hole,state.x,state.z)).blocked){
    setPower(0);
    updatePanel();
    return;
  }
  delete canvas.parentElement.dataset.late;
  shotAudio.unlock();
  clearTrail();
  deflected=null;
  landedOnce=false;
  treeNotice='';
  canopiesHit.clear();
  viewHeading=direction;
  orbitYaw=0;
  origin={x:state.x,z:state.z};
  const club=clubs[clubIndex];
  const putt=!club.flight;
  if(ranked){
    phase='saving';
    swing=null;
    turnHold=null;
    lockShotControls(true);
    $('select-hole').disabled=true;
    $('view-scorecard').disabled=true;
    $('message').textContent='Saving shot…';
    try{
      playbackShot=await ranked.strike({hole:hole.number,label:club.label,direction,power,curve,tee:teeLevel()});
    }catch(error){
      pauseRound(error.message);
      return;
    }
    $('sync-status').textContent='Shot saved';
    previousTime=undefined;
    scheduleFrame();
  }
  swing={club,direction,teeHeight,age:0,contact:putt?.16:.25,end:putt?.44:.84,power};
  const heading=ranked?playbackShot.heading:benchmarkMode?direction:launchHeading(direction,lie,club);
  shot=makeShot(hole,club,state,heading,power,curve,teeLevel());
  shotYardage=club.flight?estimatedYards(hole,shot):0;
  phase='swing';
  $('message').textContent=putt?'Putting…':'Swinging…';
  updatePanel();
}

function swingAmount(club,strength) {
  return club.flight?.15+1.61*strength:.085+.41*strength;
}

function advanceSwing(dt) {
  if(!swing)return dt;
  const previous=swing.age;
  swing.age=Math.min(swing.end,swing.age+dt);
  if(phase!=='swing')return dt;
  if(swing.age<swing.contact)return 0;
  const {club,power}=swing;
  const chip=(club.group==='Wedges'||club.group==='Irons')&&power<=.62&&shotYardage<=35;
  const sound=!club.flight?'putt':club.group==='Driver and woods'?'drive':chip?'chip':'strike';
  shotAudio.play(sound,swing.power);
  state.vx=shot.vx;
  state.vz=shot.vz;
  phase=shot.duration>0?'flight':'rolling';
  if(rapier&&prepareGroundPhysics()){
    if(swing.club.flight)groundPhysics.startFlight(shot);
    else groundPhysics.startPutt(shot);
    groundPhysicsRunning=true;
  }
  shotAge=0;
  accumulated=0;
  strokes++;
  $('message').textContent=shot.duration>0?'Ball in flight…':'Ball rolling…';
  updatePanel();
  return Math.max(0,dt-(swing.contact-previous));
}

// Place the static Dallas model once at each new lie, independent of
// the swing, charge meter, club selection and ball flight.
function placeStaticGolfer(){
  if(!golfer.stationary)return;
  const x=state.x+(.96*Math.sin(angle)-.23*Math.cos(angle))/metresPerUnit;
  const z=state.z-(.96*Math.cos(angle)+.23*Math.sin(angle))/metresPerUnit;
  golfer.root.position.set(x,ground(hole,x,z),z);
  golfer.root.rotation.y=-angle-Math.PI/2+.66;
  if(landscape)landscape.playerContact.value.set(x,z);
}
function drawGolfer() {
  if(golfer.stationary){
    if(landscape)landscape.playerShadow(renderer,scene,golfer.root,golfer.root.position.toArray().join('/')+'/'+clubIndex);
    return;
  }
  const finishing=swing&&(swing.age<swing.end||phase!=='ready');
  const position=finishing?origin:state;
  const club=finishing?swing.club:clubs[clubIndex];
  const direction=finishing?swing.direction:angle;
  const ballGround=ground(hole,position.x,position.z);
  const golferScale=golfer.root.scale.x;
  const stance=golfer.stance?.(club);
  const side=stance?.lateral??.84,back=stance?.behind??.27;
  if(stance)feet.position.set(-side,.009,back);
  const bodyX=position.x+(Math.sin(direction)*side-Math.cos(direction)*back)*golferScale;
  const bodyZ=position.z-(Math.cos(direction)*side+Math.sin(direction)*back)*golferScale;
  const bodyGround=ground(hole,bodyX,bodyZ);
  let sweep=-swingAmount(club,phase==='ready'?power:0);
  if(finishing){
    if(swing.age<swing.contact){
      const fraction=swing.age/swing.contact;
      sweep=-swingAmount(club,swing.power)*(1-fraction*fraction);
    }else{
      const fraction=(swing.age-swing.contact)/(swing.end-swing.contact);
      const follow=club.flight?.44+1.44*swing.power:.11+.56*swing.power;
      sweep=follow*Math.sin(fraction*Math.PI*.62);
    }
  }
  if(landscape)landscape.playerContact.value.set(bodyX,bodyZ);
  golfer.pose({
    x:position.x,y:bodyGround,z:position.z,direction,club,sweep,
    ballHeight:(ballGround-bodyGround+visibleBallRadius+(finishing?swing.teeHeight:teeHeight))/golferScale,
    ballRadius:visibleBallRadius/golferScale,
  });
  if(landscape)landscape.playerShadow(renderer,scene,golfer.root,[position.x,position.z,direction,club.label,sweep,teeHeight].join('/'));
}

function finishShot(note) {
  stopGroundPhysics();
  cup.reset();
  phase='ready';
  saveScorecard();
  clearTrail();
  clubIndex=suggestedClub(hole,state.x,state.z);
  aimAt(...hole.cup);
  placeStaticGolfer();
  stopOrbit();
  orbitYaw=0;
  cameraDirty=true;
  if(cameraMode==='follow')snapCamera=true;
  setPower(0);
  updatePanel();
  showBagNextFrame=true;
  $('message').textContent=treeNotice?treeNotice+' '+note:note;
  treeNotice='';
  deflected=null;
}

function finishHole() {
  stopGroundPhysics();
  phase='holed';
  clearTrail();
  saveScorecard(true);
  shotAudio.play('cup');
  updatePanel();
  if(practicePutting){
    $('message').textContent='Putt made. Restart to try again.';
    return;
  }
  $('message').textContent=strokes===1?'Hole in one!':scoreText(strokes-hole.par)+' on this hole.';
  if(benchmarkMode)return;
  if(landscape&&!ranked){
    try{
      const key=bestKey(hole.number);
      localStorage.setItem(key,String(Math.min(Number(localStorage.getItem(key))||strokes,strokes)));
    }catch{/* Storage is optional. */}
  }
  showScorecard();
}

// Commit the penalty immediately. Hold the landing view only for the short
// visual effect, then return to the already-saved lie and the club picker.
function showImpact(x,z){
  shotAudio.play(hole.feature==='caldera'?'sizzle':'splash');
  const hold=landscape?.impact?.(x,z,time);
  if(hold&&cameraMode==='follow'&&!benchmarkMode)impactView={x,z,end:time+hold};
}

function checkHazard() {
  const lie=surface(hole,state.x,state.z);
  if(lie!=='water'&&lie!=='out') return false;
  if(lie==='water')showImpact(state.x,state.z);
  state.x=origin.x;
  state.z=origin.z;
  state.vx=state.vz=0;
  strokes++;
  snapCamera=true;
  finishShot((lie==='water'?hazardName:'Out of bounds')+'. One penalty stroke. Replay from your last lie.');
  return true;
}

function stopOrbit() {
  if(!orbitDrag)return;
  const {id}=orbitDrag;
  orbitDrag=null;
  delete canvas.dataset.orbiting;
  if(canvas.hasPointerCapture(id))canvas.releasePointerCapture(id);
}

canvas.addEventListener('pointerdown',event=>{
  if(tour){event.preventDefault();stopFlyover();return;}
  if(impactView){event.preventDefault();impactView=null;return;}
  // Programmatic focus can leave a keyboard outline around the entire touch surface.
  canvas.toggleAttribute('data-touch',event.pointerType==='touch');
  turnHold=null;
  if(event.button===0&&!speedHint.hidden&&speedPointer===null){
    event.preventDefault();
    canvas.focus({preventScroll:true});
    canvas.setPointerCapture(event.pointerId);
    speedPointer=event.pointerId;
    updateSpeed();
    return;
  }
  if(event.button===2){
    if(overheadView()||drag||charging||orbitDrag)return;
    event.preventDefault();
    canvas.focus({preventScroll:true});
    canvas.setPointerCapture(event.pointerId);
    orbitDrag={id:event.pointerId,x:event.clientX};
    canvas.dataset.orbiting='';
    return;
  }
  if(phase!=='ready'||drag||charging||orbitDrag||event.button!==0) return;
  const rect=canvas.getBoundingClientRect();
  event.preventDefault();
  canvas.focus({preventScroll:true});
  canvas.setPointerCapture(event.pointerId);
  clearSwipe();
  canvas.dataset.aiming='';
  delete canvas.parentElement.dataset.late;
  drag={
    id:event.pointerId,x:event.clientX,y:event.clientY,angle,
    lastX:event.clientX,lastY:event.clientY,lastTime:event.timeStamp,
    fullPull:fullPullPixels(rect.height,rect.bottom-event.clientY),
    strike:null,moved:false,
  };
  lockShotControls(true);
  $('message').textContent='Adjust distance, then swipe up and release quickly.';
});
for(const target of [canvas,touchAim]){
  target.addEventListener('contextmenu',event=>event.preventDefault());
  target.addEventListener('selectstart',event=>event.preventDefault());
}

$('expand-course').addEventListener('click',event=>{
  const hidden=canvas.closest('.game').classList.toggle('expanded');
  const button=event.currentTarget;
  button.setAttribute('aria-expanded',String(!hidden));
  button.title=hidden?'Show shot panel':'Hide shot panel';
  button.setAttribute('aria-label',button.title);
  canvas.focus({preventScroll:true});
});

function expireSwipe(){
  cancelAim();
  $('message').textContent='Too late. Swipe up and release quickly.';
  canvas.parentElement.dataset.late='Too late. Try again.';
}

function sampleDrag(event) {
  if(!drag||event.pointerId!==drag.id) return;
  const {clientX:x,clientY:y,timeStamp}=event;
  // Commit once. Reversing again cannot restart the release window.
  if(drag.strike){
    if(timeStamp-drag.strike.time>=releaseWindowMs){
      expireSwipe();
      return;
    }
  }else{
    drag.strike=beginStrike(drag,y,timeStamp,power);
    if(drag.strike){
      setPower(drag.strike.power);
      const current=drag;
      // Delayed pointer events should not shorten the visible release window.
      drag.strike.time=performance.now();
      // Releasing early keeps the guides only until the original deadline.
      guideTimer=setTimeout(()=>{
        if(drag===current)expireSwipe();
        else pullGuide.hidden=swipeGuide.hidden=true;
      },releaseWindowMs);
      $('message').textContent='Release now!';
    }
  }
  if(!drag.strike)setPower((y-drag.y-3)/drag.fullPull);
  drag.moved ||= Math.hypot(x-drag.x,y-drag.y)>=5;
  drag.lastX=x;
  drag.lastY=y;
  drag.lastTime=timeStamp;
}

function moveDrag(event){
  if(!drag||event.pointerId!==drag.id)return;
  // Recover reversals that happen between rendered frames.
  for(const sample of event.getCoalescedEvents?.()??[])sampleDrag(sample);
  sampleDrag(event);
  if(!drag?.moved)return;
  const {clientX:x,clientY:y}=event;
  const rect=canvas.getBoundingClientRect();
  drawSwipe(pullGuide,drag,drag.strike??{x,y},rect);
  if(drag.strike)drawSwipe(swipeGuide,drag.strike,{x,y},rect);
  showShotDistance();
}

canvas.addEventListener('pointermove',event=>{
  if(orbitDrag?.id===event.pointerId){
    orbitYaw=THREE.MathUtils.euclideanModulo(orbitYaw-(event.clientX-orbitDrag.x)*.007+Math.PI,2*Math.PI)-Math.PI;
    orbitDrag.x=event.clientX;
    return;
  }
  moveDrag(event);
});
canvas.addEventListener('pointerup',event=>{
  if(orbitDrag?.id===event.pointerId){stopOrbit();return;}
  if(!drag||event.pointerId!==drag.id) return;
  moveDrag(event);
  if(!drag)return;
  const result=swipeShot(drag,event.clientX,event.clientY,clubs[clubIndex].flight);
  if(!result){
    const moved=drag.moved;
    cancelAim();
    if(moved){
      $('message').textContent='Swipe up until the solid line appears, then release quickly.';
      canvas.parentElement.dataset.late='Swipe up until the line is solid.';
    }
    return;
  }
  drag=null;
  delete canvas.dataset.aiming;
  aimDistance.hidden=true;
  const rect=canvas.getBoundingClientRect();
  placeLabel(shotFeedback,shotLabel(result,angle,clubs[clubIndex].flight),
    event.clientX-rect.left,event.clientY-rect.top,true);
  feedbackTimer=setTimeout(clearSwipe,1600);
  shoot(result.direction,result.curve);
});
function releasePointer(event) {
  if(orbitDrag?.id===event.pointerId)stopOrbit();
  if(drag?.id===event.pointerId)cancelAim();
}
canvas.addEventListener('pointercancel',releasePointer);
canvas.addEventListener('lostpointercapture',releasePointer);
canvas.addEventListener('wheel',event=>{
  if(tour||overheadView()||drag||charging||event.ctrlKey)return;
  event.preventDefault();
  const units=event.deltaMode===1?16:event.deltaMode===2?canvas.clientHeight:1;
  cameraZoom=clamp(cameraZoom*Math.exp(clamp(event.deltaY*units,-180,180)*.0026),.74,4.2);
},{passive:false});
// A tap always gives one precise step. Holding ramps up independently of OS repeat.
let turnHold=null;
function turnBy(amount){
  angle+=amount;
  if(!charging)viewHeading=angle;
}
function advanceTurn(now){
  if(!turnHold)return;
  if(phase!=='ready'||drag||orbitDrag||document.querySelector('dialog[open]')){
    turnHold=null;
    return;
  }
  const seconds=Math.max(0,(now-turnHold.start-160)/1000);
  const ramp=Math.min(seconds,.55);
  const steps=12*seconds+40*ramp*(seconds-ramp/2);
  turnBy((steps-turnHold.steps)*turnHold.step);
  turnHold.steps=steps;
}
// Start with a fine nudge, then use the keyboard's normal turn acceleration.
for(const button of touchAim.querySelectorAll('button')){
  const direction=Number(button.dataset.turn);
  button.addEventListener('pointerdown',event=>{
    if(event.button!==0||!event.isPrimary||turnHold||touchAim.hidden||orbitDrag)return;
    event.preventDefault();
    button.setPointerCapture(event.pointerId);
    turnHold={pointerId:event.pointerId,start:performance.now(),steps:0,step:direction*aimStep(false)};
    turnBy(direction*aimStep(true));
  });
  for(const type of ['pointerup','pointercancel','lostpointercapture']){
    button.addEventListener(type,event=>{
      if(event.pointerId!==turnHold?.pointerId)return;
      if(type==='pointerup')advanceTurn(performance.now());
      turnHold=null;
    });
  }
  // Keyboard and assistive clicks have no preceding pointer press.
  button.addEventListener('click',event=>{
    if(event.detail===0&&!touchAim.hidden&&!orbitDrag)turnBy(direction*aimStep(true));
  });
}
document.addEventListener('keydown',event=>{
  if(tour||!['ArrowLeft','ArrowRight'].includes(event.code)||event.altKey||event.ctrlKey||event.metaKey||
     phase!=='ready'||drag||orbitDrag||event.target.closest('select,input,textarea,[contenteditable],dialog,nav'))return;
  event.preventDefault();
  if(event.repeat)return;
  const step=(event.code==='ArrowLeft'?-1:1)*aimStep(event.shiftKey);
  turnHold={code:event.code,start:performance.now(),steps:0,step};
  turnBy(step);
});
document.addEventListener('keyup',event=>{
  if(event.code===turnHold?.code){
    advanceTurn(performance.now());
    turnHold=null;
  }
});

canvas.addEventListener('keydown',event=>{
  if(tour){if(event.code==='Space'){event.preventDefault();stopFlyover();}return;}
  canvas.removeAttribute('data-touch');
  if(event.code==='Space'&&!speedHint.hidden){
    event.preventDefault();
    if(!event.repeat){speedKey=true;updateSpeed();}
    return;
  }
  if(!overheadView()&&!drag&&!charging&&(event.key==='+'||event.key==='='||event.key==='-')){
    event.preventDefault();
    cameraZoom=clamp(cameraZoom*(event.key==='-'?1.23:1/1.23),.74,4.2);
    return;
  }
  if(event.code==='Escape'){
    if(orbitDrag)stopOrbit();
    else if(drag||charging)cancelAim();
    return;
  }
  if(phase!=='ready'||drag||orbitDrag||event.altKey||event.ctrlKey||event.metaKey)return;
  if(event.code==='Space'){
    event.preventDefault();
    if(!event.repeat){
      charging=true;
      lockShotControls(true);
      setPower(.044);
    }
  }
});
canvas.addEventListener('keyup',event=>{
  if(event.code==='Space'&&speedKey){speedKey=false;updateSpeed();return;}
  if(event.code!=='Space'||!charging) return;
  event.preventDefault();
  const direction=shotDirection();
  charging=false;
  clearSwipe();
  shoot(direction);
});
canvas.addEventListener('blur',()=>{
  canvas.removeAttribute('data-touch');
  resetSpeed();
  if(charging)cancelAim();
});

function setFlyoverDisplay(active){
  const button=$('flyover');
  shotAudio.flyover(active);
  button.setAttribute('aria-pressed',String(active));
  button.querySelector('span').textContent=active?'Exit flyover':'Flyover';
  button.setAttribute('aria-label',active?'Exit flyover':'Flyover');
  button.title=active?'Exit flyover (Esc)':'Fly over this hole (F)';
  canvas.parentElement.classList.toggle('touring',active);
  $('flyover-info').hidden=!active;
  if(active){
    $('flyover-title').textContent=hole.name;
    $('flyover-hole').textContent='Hole '+hole.number+' · Par '+hole.par+' · '+hole.yards+' yd';
    $('flyover-guide').textContent=tour.guide;
  }
  cameraDirty=snapCamera=true;
  scheduleFrame();
}

function stopFlyover(resumeBag=true){
  if(!tour)return;
  const returnToBag=tour.returnToBag;
  cameraMode=tour.previous;
  camera=cameraMode==='follow'?followCamera:angledCamera;
  tour=null;
  setFlyoverDisplay(false);
  returnToBag?.(resumeBag&&!contextLost&&!document.querySelector('dialog[open]'));
}

function toggleFlyover(){
  if(tour){stopFlyover();return;}
  if(!landscape?.flyover||phase!=='ready'||impactView||drag||charging||contextLost||document.querySelector('dialog[open]:not(#bag)'))return;
  stopOrbit();
  turnHold=null;
  clearSwipe();
  tour={...landscape.flyover(hole),previous:cameraMode,returnToBag:planner.preview(),started:performance.now()};
  cameraMode='flyover';
  camera=followCamera;
  setFlyoverDisplay(true);
  canvas.focus({preventScroll:true});
}

function setupLandscapeControls(){
  $('round').classList.add('alpine');
  $('alpine-camera').hidden=false;
  if(landscape.flyover){
    landscape.reduced.addEventListener('change',event=>{
      if(event.matches)stopFlyover();
    });
    $('flyover').onclick=toggleFlyover;
    const preview=$('bag-preview');
    preview.prepend($('flyover').querySelector('svg').cloneNode(true));
    preview.hidden=false;
    preview.onclick=toggleFlyover;
    document.addEventListener('keydown',event=>{
      if(event.repeat||event.altKey||event.ctrlKey||event.metaKey||
        event.target.closest('input,select,textarea,[contenteditable],dialog:not(#bag),nav'))return;
      if(event.key.toLowerCase()==='f'||(tour&&event.key==='Escape')){
        event.preventDefault();
        toggleFlyover();
      }
    });
  }
  $('scorecard-title').textContent=courseName+' · '+courseHoles.length+' holes';
  $('scorecard-dialog').querySelector('table').setAttribute('aria-label',courseName+' scorecard');
  $('reset-title').textContent='Reset '+courseName+'?';
  $('reset-note').textContent='Clear all '+courseName+' shots, scores and personal bests on this device. Your other courses will stay saved.';
  $('confirm-reset').textContent='Reset '+courseName;
  const light=$('alpine-light');
  light.hidden=false;
  light.onclick=()=>{
    const on=!landscape.golden.value;
    landscape.setLight(scene,on);
    golfer.root.traverse(o=>{if(o.isMesh&&o.material.isMeshStandardMaterial)o.receiveShadow=on;});
    light.setAttribute('aria-pressed',String(on));
    light.querySelector('span').textContent=on?'Golden hour':'Daylight';
    light.title=on?'Switch to daylight (L)':'Switch to golden hour (L)';
    renderer.shadowMap.needsUpdate=true;
    mapCache.clear();
    mapPaintKey='';
    cameraDirty=true;
    canvas.focus({preventScroll:true});
    scheduleFrame();
  };
  document.addEventListener('keydown',event=>{
    if(event.key.toLowerCase()!=='l'||event.repeat||event.altKey||event.ctrlKey||event.metaKey||
       event.target.closest('input,select,textarea,[contenteditable],dialog,nav')||document.querySelector('dialog[open]'))return;
    event.preventDefault();
    light.click();
  });
  $('alpine-camera').onchange=event=>{
    cameraMode=event.target.value;
    camera=cameraMode==='follow'?followCamera:angledCamera;
    cameraZoom=1;
    orbitYaw=0;
    cameraDirty=snapCamera=true;
    canvas.focus({preventScroll:true});
    scheduleFrame();
  };
}

function applyQuality(settings) {
  qualitySettings=settings;
  const resolution=Math.min(settings.shadow,renderer.capabilities.maxTextureSize);
  if(sun.shadow.mapSize.x!==resolution){
    for(const field of ['map','mapPass']){
      if(sun.shadow[field]){
        sun.shadow[field].dispose();
        sun.shadow[field]=null;
        shadowDisposals++;
      }
    }
    sun.shadow.mapSize.set(resolution,resolution);
    renderer.shadowMap.needsUpdate=true;
  }
  grass?.setDensity(settings.grass);
  resize(false);
  $('graphics-quality').value=quality.snapshot().selected;
}

let drawingWidth,drawingHeight,drawingRatio;
function resize(resetTiming=true) {
  const w=canvas.clientWidth,h=canvas.clientHeight;
  if(!w||!h||contextLost)return;
  const ratio=pixelRatio(qualitySettings,w,h,window.devicePixelRatio,
    Math.min(...renderer.getContext().getParameter(renderer.getContext().MAX_VIEWPORT_DIMS)));
  if(w===drawingWidth&&h===drawingHeight&&ratio===drawingRatio)return;
  drawingWidth=w;drawingHeight=h;drawingRatio=ratio;
  renderer.setDrawingBufferSize(w,h,ratio);
  cameraDirty=true;
  if(resetTiming)quality.reset(performance.now());
}

// Keep input listeners active at full speed. Skip expensive redraws once the view settles.
let lastActivity=performance.now(),lastPaint=0;
function wakeView(){lastActivity=performance.now();}
for(const event of ['pointerdown','pointerup','keydown','wheel','change','click','resize','pageshow'])
  window.addEventListener(event,wakeView,{capture:true,passive:true});
function scheduleFrame(){
  if(!labMode&&!frameRequest&&!document.hidden&&!contextLost)frameRequest=requestAnimationFrame(now=>{
    frameRequest=0;
    if(!debugPerformance){
      if((phase!=='ready'&&phase!=='holed')||tour||turnHold||drag||charging||orbitDrag||cameraDirty||snapCamera)lastActivity=now;
      if(now-lastActivity>2200&&now-lastPaint<100){
        previousTime=now;
        scheduleFrame();
        return;
      }
    }
    lastPaint=now;
    try{frame(now);}
    catch(error){
      console.error(error);
      $('course-loading').hidden=true;
      $('graphics-message').textContent='Graphics stopped. Retry this hole or use Performance graphics.';
      $('graphics-error').hidden=false;
    }
  });
}

function suspendFrame(){
  turnHold=null;
  resetSpeed();
  cancelAnimationFrame(frameRequest);
  frameRequest=0;
  previousTime=undefined;
  quality.reset(performance.now());
  cancelAim();
  stopOrbit();
}

function disposeHole(){
  scene.traverse(object=>{
    if(object.isInstancedMesh)object.dispose();
    if(object.geometry)holeResources.add(object.geometry);
    if(object.shadow)holeResources.add(object.shadow);
    const materials=Array.isArray(object.material)?object.material:[object.material];
    for(const material of materials){
      if(!material)continue;
      for(const value of Object.values(material)){
        if(value?.isTexture)holeResources.add(value);
      }
      holeResources.add(material);
    }
  });
  for(const resource of holeResources)resource.dispose();
  holeResources.clear();
  groundPhysics?.dispose();
  shotAudio.dispose();
  landscape?.dispose?.();
  renderer.dispose();
}

function recordRecovery(type){
  if(recoveryHistory.length===16)recoveryHistory.shift();
  recoveryHistory.push({type,at:Math.round(performance.now()),phase,strokes});
}

let orbitFloorKey, orbitFloor;
function view(dt) {
  const aspect=canvas.clientWidth/canvas.clientHeight;
  if(impactView){
    if(time<impactView.end&&cameraMode==='follow'&&phase==='ready'&&!drag&&!charging){
      camera.lookAt(impactView.x,.063,impactView.z);
      camera.updateMatrixWorld();
      return;
    }
    impactView=null;
  }
  if(tour){
    const fraction=(performance.now()-tour.started)/(1000*tour.duration);
    if(fraction<1){
      tour.render(camera,aspect,fraction);
      $('flyover-progress').style.transform='scaleX('+fraction+')';
      return;
    }
    stopFlyover();
  }
  if(cameraMode==='follow'){
    if((drag||charging)&&!cameraDirty)return;
    // Hold the camera steady as the player moves the ball up and down.
    const focusY=ballMesh.position.y-teeHeight;
    const lift=Math.max(0,focusY-ground(hole,state.x,state.z)-visibleBallRadius);
    const usingPutter=phase==='ready'?!clubs[clubIndex].flight:shot?.duration===0;
    const putting=usingPutter&&surface(hole,state.x,state.z)==='green';
    const tracking=!putting&&(phase==='flight'||phase==='rolling'||phase==='sinking');
    const headingX=Math.cos(viewHeading+orbitYaw),headingZ=Math.sin(viewHeading+orbitYaw);
    // Leave room for the golfer beside the ball on tall phone screens.
    const minAspect=putting
      ? (golferId==='samurai' ? .89 : golfer.stationary ? .86 : .78)
      : (golferId==='samurai' ? .70 : .60);
    const teeView=!tracking&&!putting&&landscape?.teeView&&gap(state.x,state.z,hole.tee)<.01
      ? landscape.teeView : null;
    const verticalFov=landscape?.fieldOfView?.(aspect)??(aspect<.83?58:49);
    const framing=aspect<.83&&teeView?Math.tan(29*Math.PI/180)/Math.tan(verticalFov*Math.PI/360):1;
    const zoom=cameraZoom*(tracking?1:Math.max(1,minAspect*framing/aspect));
    const back=(tracking?1.65:putting?.26:teeView?.back??.40)*zoom;
    const ahead=(tracking?.82:putting?.24:.54)*Math.sqrt(zoom);
    const cameraX=state.x-headingX*back;
    const cameraZ=state.z-headingZ*back;
    const eyeHeight=(tracking?.65:putting ? .135 : teeView?.height??(landscape ? .19 : .21))*zoom;
    // Keep the same height at every bearing, even if one side of the ball is uphill.
    const floorKey=[state.x,state.z,back].join('/');
    if(orbitFloorKey!==floorKey){
      orbitFloorKey=floorKey;
      orbitFloor=-Infinity;
      for(let i=0;i<16;i++){
        const bearing=i*Math.PI/8;
        orbitFloor=Math.max(orbitFloor,ground(hole,state.x+Math.cos(bearing)*back,state.z+Math.sin(bearing)*back));
      }
    }
    const cameraY=Math.max(orbitFloor+.075,ground(hole,state.x,state.z)+eyeHeight+lift*.83);
    cameraPosition.set(cameraX,cameraY,cameraZ);
    const aimHeight=tracking ? .09 : putting ? .022 : teeView?.aim??(landscape ? .075 : .052);
    cameraLook.set(state.x+headingX*ahead,focusY+aimHeight,state.z+headingZ*ahead);
    // Leave room for a curved shot to move across the screen instead of
    // locking the ball to the centre. Bound the framing shift on narrow screens.
    if(tracking&&shot?.turn){
      const lateral=(state.z-shot.z)*Math.cos(shot.heading)-(state.x-shot.x)*Math.sin(shot.heading);
      const limit=.36*back*Math.min(1,aspect);
      const shift=limit*Math.tanh(.24*lateral/limit);
      cameraLook.x+=headingZ*shift;
      cameraLook.z-=headingX*shift;
    }
    const motion=1-Math.exp(-8*dt);
    if(snapCamera){
      camera.position.copy(cameraPosition);
      cameraTarget.copy(cameraLook);
    }else{
      camera.position.lerp(cameraPosition,motion);
      cameraTarget.lerp(cameraLook,motion);
    }
    camera.aspect=aspect;
    camera.fov=verticalFov;
    camera.lookAt(cameraTarget);
    camera.updateProjectionMatrix();
    camera.updateMatrixWorld();
    cameraDirty=snapCamera=false;
    return;
  }
  const overhead=overheadView();
  if(landscape){if(overhead)camera.layers.enable(3);else camera.layers.disable(3);}
  const greenOverhead=cameraMode==='green-overhead';
  let halfHeight;
  if(overhead){
    if(!cameraDirty)return;
    const x=greenOverhead?(greenTerrain.left+greenTerrain.right)/2:0;
    const z=greenOverhead?(greenTerrain.north+greenTerrain.south)/2:0;
    camera.up.set(0,0,-1);
    camera.position.set(x,39,z);
    camera.lookAt(x,0,z);
    halfHeight=greenOverhead
      ? Math.max((greenTerrain.south-greenTerrain.north)/2+.38,((greenTerrain.right-greenTerrain.left)/2+.28)/aspect)
      : Math.max(hole.length/2+1,hole.width/(2*aspect)+.3);
  } else {
    const destination=new THREE.Vector3(state.x,0,state.z-2.55);
    if(snapCamera) cameraTarget.copy(destination);
    // Do not drift under the pointer while setting a putt or a full swing.
    else if(!drag&&!charging) cameraTarget.lerp(destination,1-Math.exp(-7*dt));
    const yaw=Math.atan2(4.9,11)+orbitYaw;
    const radius=Math.hypot(4.9,11);
    cameraPosition.set(Math.sin(yaw)*radius,9.4,Math.cos(yaw)*radius);
    camera.position.copy(cameraTarget).add(cameraPosition);
    camera.up.set(0,1,0);
    camera.lookAt(cameraTarget);
    halfHeight=Math.max(6.45,4.7/aspect)*cameraZoom;
  }
  camera.left=-halfHeight*aspect;
  camera.right=-camera.left;
  camera.top=halfHeight;
  camera.bottom=-halfHeight;
  camera.updateProjectionMatrix();
  camera.updateMatrixWorld();
  cameraDirty=snapCamera=false;
}

function drawWind(now) {
  const [windX,windZ]=hole.wind;
  windStreaks.visible=!tour&&!landscape?.reduced?.matches&&qualitySettings.effects&&Boolean(windX||windZ);
  if(!windX&&!windZ)return;
  if(windStreaks.visible){
    const speed=Math.hypot(windX,windZ);
    const dx=windX/speed,dz=windZ/speed;
    // Use real time so idle frame skipping and shot playback don't change streak speed.
    const cycle=now/windStreakCycleMs;
    for(let i=0;i<windCount;i++){
      const progress=(cycle+i*.381966)%1;
      const travel=(progress-.5)*(3.2+speed*.97);
      const x=state.x+Math.sin(i*37.8)*3.2+dx*travel;
      const z=state.z-1.65+Math.cos(i*17.3)*5.4+dz*travel;
      const y=ground(hole,x,z)+.19+(i%6)*.17;
      const length=.24*Math.sin(progress*Math.PI);
      const index=i*6;
      windVertices[index]=x;
      windVertices[index+1]=y;
      windVertices[index+2]=z;
      windVertices[index+3]=x+dx*length;
      windVertices[index+4]=y;
      windVertices[index+5]=z+dz*length;
    }
    windGeometry.attributes.position.needsUpdate=true;
  }
  screenWind.set(windX,0,windZ).applyQuaternion(cameraInverse.copy(camera.quaternion).invert());
  if(Math.hypot(screenWind.x,screenWind.y)>.02){
    const direction=$('course-wind-direction');
    const transform='rotate('+Math.atan2(-screenWind.y,screenWind.x)+'rad)';
    if(direction.style.transform!==transform)direction.style.transform=transform;
  }
}

function scoreText(toPar) {
  return toPar===0?'Even par':Math.abs(toPar)+(toPar<0?' under par':' over par');
}

function showMatchResults() {
  const scores=[...matchScores,strokes];
  const final=scores.length===frontNine.length;
  $('results-title').textContent=final?'Match complete':'Hole '+hole.number+' complete';
  $('total').textContent=matchSummary(scores)+' · '+scores.length+' of '+frontNine.length+' holes played';
  $('best').hidden=true;
  const rows=frontNine.map(({number,par},index)=>{
    const result=scores[index];
    const outcome=result===undefined?'—':result<par?'Won':result===par?'Halved':'Lost';
    const row=document.createElement('tr');
    for(const value of [number,par,result??'—',outcome]){
      const cell=document.createElement('td');
      cell.textContent=String(value);
      row.append(cell);
    }
    return row;
  });
  $('match-scorecard').tBodies[0].replaceChildren(...rows);
  $('match-scorecard').hidden=false;
  $('continue-match').textContent=final?'Play another match':'Play hole '+(hole.number+1);
  $('continue-match').href=roundUrl(options,{scores:final?[]:scores});
  $('continue-match').hidden=false;
  $('play-again').textContent='Close scorecard';
  $('results').showModal();
}

function treeContact(hit,from,to,vx,vy,vz) {
  benchmarkWatch?.contact(hit.type);
  if(hit.type==='canopy'){
    canopiesHit.add(hit.tree.index);
    treeNotice='The canopy slowed the ball.';
  }else{
    treeNotice='The ball bounced off a trunk.';
  }
  $('message').textContent=treeNotice;
  return {
    x:THREE.MathUtils.lerp(from.x,to.x,hit.t)+(hit.nx??0)*.0035,
    y:THREE.MathUtils.lerp(from.y,to.y,hit.t),
    z:THREE.MathUtils.lerp(from.z,to.z,hit.t)+(hit.nz??0)*.0035,
    ...treeVelocity(hit,vx,vy,vz),
  };
}

function advanceFlight(dt) {
  const startAge=Math.max(0,shotAge-dt);
  const start=deflected;
  const interval=start?dt:Math.min(dt,Math.max(0,shot.duration-startAge));
  const windRate=landedOnce?0:2/shot.duration**2;
  const ax=shot.windX*windRate,az=shot.windZ*windRate;
  const gravity=landedOnce?bounceGravity:shot.airGravity;
  function pointAt(t) {
    if(start){
      return {
        x:start.x+(start.vx+ax*t/2)*t,
        y:start.y+(start.vy-gravity*t/2)*t,
        z:start.z+(start.vz+az*t/2)*t,
      };
    }
    const point=flightPoint(shot,startAge+t);
    point.y+=ballRadius;
    return point;
  }
  function velocityAt(t) {
    return start?{vx:start.vx+ax*t,vy:start.vy-gravity*t,vz:start.vz+az*t}:flightVelocity(shot,startAge+t);
  }
  const from=pointAt(0);
  let contactTime=interval,end=pointAt(interval);
  const reachedEnd=!start&&shotAge>=shot.duration;
  const clearance=point=>point.y-ground(hole,point.x,point.z)-ballRadius;
  const endClearance=clearance(end);
  const landed=reachedEnd||(interval>0&&endClearance<=0&&endClearance<=clearance(from));
  if(landed&&endClearance<=0){
    let low=0,high=interval;
    for(let i=0;i<10;i++){
      const middle=(low+high)/2;
      if(clearance(pointAt(middle))>0)low=middle;
      else high=middle;
    }
    contactTime=high;
    end=pointAt(contactTime);
  }
  monitor?.begin('Tree collision queries');
  const hit=contactTime>0?firstTreeHit(treeMeshes.collisionTrees,from,end,ballRadius,canopiesHit):null;
  monitor?.end();
  if(hit){
    const velocity=velocityAt(contactTime*hit.t);
    deflected=treeContact(hit,from,end,velocity.vx,velocity.vy,velocity.vz);
    state.x=deflected.x;
    state.z=deflected.z;
    return {height:deflected.y};
  }
  state.x=end.x;
  state.z=end.z;
  const velocity=velocityAt(contactTime);
  if(landed){
    deflected=null;
    return {impact:velocity};
  }
  if(start)deflected={...end,...velocity};
  return {height:end.y};
}

function startRoll() {
  phase='rolling';
  $('message').textContent='Ball rolling…';
}

// Ranked shots come from the server. Interpolate the same 60 Hz track for
// both normal and accelerated playback, then restore the exact saved lie.
function advanceRanked(){
  const {frames,landing,penalty,trunk,canopy}=playbackShot;
  const last=frames.length/3-1;
  const tick=Math.min(last,shotAge*60);
  const i=Math.min(last-1,Math.floor(tick)),t=tick-i;
  const sample=axis=>(frames[i*3+axis]*(1-t)+frames[i*3+3+axis]*t)/1e6;
  state.x=sample(0);
  state.z=sample(2);
  if(phase==='flight'&&landing&&shotAge>=landing){
    startRoll();
    const lie=surface(hole,state.x,state.z);
    if(lie!=='water')shotAudio.play(lie==='sand'?'sand':'land');
  }
  if(tick<last)return sample(1)+ballRadius-visibleBallRadius;
  const entry=ranked.round.card[hole.number];
  Object.assign(state,{x:entry.x,z:entry.z,vx:0,vz:0});
  strokes=entry.strokes;
  $('select-hole').disabled=false;
  $('view-scorecard').disabled=false;
  playbackShot=null;
  if(entry.completed)finishHole();
  else if(penalty){
    if(penalty==='water')showImpact(frames.at(-3)/1e6,frames.at(-1)/1e6);
    snapCamera=true;
    finishShot((penalty==='water'?hazardName:'Out of bounds')+'. One penalty stroke. Replay from your last lie.');
  }else{
    if(trunk)treeNotice='The ball bounced off a trunk.';
    else if(canopy)treeNotice='The canopy slowed the ball.';
    finishShot(lieLabel(surface(hole,state.x,state.z))+'. Pick your club and aim the next shot.');
  }
  return ground(hole,state.x,state.z)+ballRadius;
}

function advance(dt) {
  shotAge+=dt;
  if(ranked)return advanceRanked();
  if(groundPhysicsRunning){
    accumulated+=dt;
    while(accumulated>=step&&groundPhysicsRunning){
      accumulated-=step;
      const result=monitor?monitor.physics(()=>groundPhysics.advance(state)):groundPhysics.advance(state);
      if(groundPhysics.trunkHit&&!treeNotice)treeNotice='The ball bounced off a trunk.';
      if(groundPhysics.canopyHit&&!treeNotice)treeNotice='The canopy slowed the ball.';
      if(result==='landed'){
        startRoll();
        if(benchmarkWatch)benchmarkWatch.land(state,groundPhysics.lastImpact,shotAge);
        const lie=surface(hole,state.x,state.z);
        if(lie!=='water')shotAudio.play(lie==='sand'?'sand':'land');
      }
      const outside=Math.abs(state.x)>=hole.width/2||Math.abs(state.z)>=hole.length/2;
      if((phase!=='flight'||outside)&&checkHazard())return;
      if(result==='holed'){
        finishHole();
      }else if(result==='stopped'||result==='lip-out'){
        const lie=lieLabel(surface(hole,state.x,state.z))??'Ball stopped';
        const note=result==='lip-out'?'The ball lipped out. '+lie:lie;
        finishShot(note+'. Pick your club and aim the next shot.');
      }
    }
    return groundPhysics.pose.y+ballRadius-visibleBallRadius;
  }
  if(phase==='flight'){
    const {height,impact}=advanceFlight(dt);
    if(height!==undefined)return height;
    if(checkHazard())return;
    const lie=surface(hole,state.x,state.z);
    if(cup.enterFromAir(state,impact)){
      phase='sinking';
      speedHint.hidden=true;
      resetSpeed();
      return ground(hole,...hole.cup)+ballRadius;
    }
    if(!landedOnce&&benchmarkWatch)benchmarkWatch.land(state,impact,shotAge);
    const response=landingResponse(hole,state.x,state.z,impact,shot,!landedOnce);
    state.vx=response.vx;
    state.vz=response.vz;
    if(!landedOnce)shotAudio.play(lie==='sand'?'sand':'land');
    landedOnce=true;
    if(response.hop>=.085){
      deflected={
        x:state.x,z:state.z,y:ground(hole,state.x,state.z)+ballRadius,
        vx:state.vx,vy:response.vy,vz:state.vz,
      };
      return deflected.y;
    }
    startRoll();
    accumulated=0;
    return;
  }
  if(phase==='rolling'){
    accumulated+=dt;
    while(accumulated>=step&&phase==='rolling'){
      monitor?.countStep();
      accumulated-=step;
      const from={x:state.x,y:ground(hole,state.x,state.z)+ballRadius,z:state.z};
      if(cup.active){
        state.x+=state.vx*step;
        state.z+=state.vz*step;
      }else roll(hole,state,step);
      const to={x:state.x,y:ground(hole,state.x,state.z)+ballRadius,z:state.z};
      monitor?.begin('Tree collision queries');
      const hit=firstTreeHit(treeMeshes.collisionTrees,from,to,ballRadius,canopiesHit);
      monitor?.end();
      if(hit){
        const pos=treeContact(hit,from,to,state.vx,0,state.vz);
        state.x=pos.x;
        state.z=pos.z;
        state.vx=pos.vx;
        state.vz=pos.vz;
      }
      if(checkHazard()) return;
      if(cup.rollAcross(state,from,step)){
        phase='sinking';
        speedHint.hidden=true;
        resetSpeed();
        return ground(hole,...hole.cup)+ballRadius-cup.drop;
      }
      if(!cup.active&&Math.hypot(state.vx,state.vz)<rollStopSpeed){
        finishShot((lieLabel(surface(hole,state.x,state.z))??'Ball stopped')+'. Pick your club and aim the next shot.');
      }
    }
    return ground(hole,state.x,state.z)+ballRadius-cup.drop;
  }
  if(phase==='sinking'){
    if(cup.fall(state,dt))finishHole();
    return ground(hole,...hole.cup)+ballRadius-cup.drop;
  }
}

function diagnosticState(){
  const shadowLight=scene.children.find(object=>object.isDirectionalLight&&object.castShadow);
  const physics=groundPhysics?.diagnostics();
  return {
    hole:hole.number,camera:cameraMode,phase,club:clubs[clubIndex]?.name,
    engine:rapier?'Rapier':'Classic',stepHz:120,bodies:physics?.bodies??null,colliders:physics?.colliders??null,
    ball:[state.x.toFixed(3),state.z.toFixed(3)],lie:surface(hole,state.x,state.z),
    grassInstances:grass?.group.children.reduce((sum,mesh)=>sum+(mesh.count??0),0)??null,
    treeInstances:treeMeshes?(landscape?treeMeshes.collisionTrees.length:treeMeshes.trunks.count+treeMeshes.bands.reduce((n,m)=>n+m.count,0)):null,
    shadowResolution:shadowLight?[shadowLight.shadow.mapSize.x,shadowLight.shadow.mapSize.y]:null,
    antialias:renderer.getContext().getContextAttributes()?.antialias,
    minimap:mapCache.snapshot(),courseReuses,shadowDisposals,recoveryHistory:[...recoveryHistory],
    graphics:{...quality.snapshot(),grassDensity:qualitySettings.grass},
    contours:contourOverlay.value,sessionSeconds:Math.round(performance.now()/1000),
  };
}

async function setupBenchmark(){
  const {setupGameBenchmark}=await import('./diagnostics/game-benchmark.mjs');
  const api=setupGameBenchmark({
    monitor,options,labMode,hole,clubs,ground,surface,metresPerUnit,yardsPerUnit,state,
    trees:()=>treeMeshes.collisionTrees,
    pauseCourseView(paused){benchmarkCourseViewPaused=paused;},
    restart:()=>restartHole(),
    setView(mode){cameraMode=mode; camera=mode==='follow'?followCamera:angledCamera; resize(); snapCamera=cameraDirty=true;},
    setMotion(fn){benchmarkMotion=fn;},
    moveCamera(yaw,zoom){orbitYaw=yaw;cameraZoom=zoom;cameraDirty=true;},
    setContours(enabled){if(contourOverlay.value!==enabled)$('green-contours').click();},
    place(x,z,club,target,powerValue){
      state.x=x;state.z=z;state.vx=state.vz=0;
      clubIndex=club;
      aimAt(...target);
      setPower(powerValue);
      updatePanel();
      snapCamera=cameraDirty=true;
    },
    strike(){shoot(angle);},
    watch(watcher){benchmarkWatch=watcher;},
    resetClock(){previousTime=0;},
    stepFrame(now){frame(now,false);},
    renderInitial(){frame(performance.now(),true,false);},
    settled:()=>phase==='ready'||phase==='holed',
    outcome:()=>({phase,strokes,lie:surface(hole,state.x,state.z),message:$('message').textContent,
      trunk:Boolean(groundPhysics?.trunkHit),canopy:Boolean(groundPhysics?.canopyHit)}),
  });
  window.landingSpotBenchmark=api;
}

function frame(now, renderFrame=true, scheduleNext=true) {
  if(benchmarkCourseViewPaused){
    previousTime=now;
    if(scheduleNext)scheduleFrame();
    return;
  }
  if(renderFrame&&(contextLost||document.hidden))return;
  // Keep the course still behind the cart. A pending map may finish while open.
  if(planner.open){
    drawMap(formatShotDistance(gap(state.x,state.z,hole.cup)*yardsPerUnit),surface(hole,state.x,state.z)==='green');
    return;
  }
  const cpuStart=renderFrame?performance.now():0;
  if(renderFrame)monitor?.beginFrame(now);
  const dt=Math.min(.070,(now-(previousTime??now))/1000);
  previousTime=now;
  const playback=(speedPointer!==null||speedKey)?3:1;
  time+=dt*playback;
  advanceTurn(performance.now());
  if(charging)setPower(power+dt*.63);
  const xBefore=state.x,zBefore=state.z;
  const wasRolling=phase==='rolling';
  const wasUsingGroundPhysics=groundPhysicsRunning;
  let height;
  monitor?.begin('Ball simulation');
  // Advance more simulation time per frame while retaining the 120 Hz solver.
  let elapsed=advanceSwing(dt*playback);
  while(!ranked&&phase==='flight'&&!groundPhysicsRunning&&elapsed>step){
    height=monitor?monitor.physics(()=>advance(step)):advance(step);
    elapsed-=step;
  }
  if(elapsed>0&&(phase==='flight'||phase==='rolling'||phase==='sinking')){
    height=monitor&&!groundPhysicsRunning?monitor.physics(()=>advance(elapsed),phase==='flight'):advance(elapsed);
  }
  height??=ground(hole,state.x,state.z)+ballRadius+teeHeight;
  monitor?.end();
  if(benchmarkWatch)benchmarkWatch.sample(state,height,phase,shotAge);
  if(!renderFrame)return;
  monitor?.begin('Ball animation');
  if(groundPhysicsRunning||wasUsingGroundPhysics){
    const {x,y,z,w}=groundPhysics.rotation;
    ballMesh.quaternion.set(x,y,z,w);
  }else if(wasRolling){
    const dx=state.x-xBefore,dz=state.z-zBefore;
    const traveled=Math.hypot(dx,dz);
    if(traveled>0&&traveled<.4)ballMesh.rotateOnWorldAxis(rollAxis.set(dz,0,-dx).normalize(),traveled/visibleBallRadius);
  }
  ballMesh.position.set(state.x,height+visibleBallRadius-ballRadius,state.z);
  if(landscape)landscape.waterTime.value=time;
  if(landscape)ballSurface.emissive.setScalar(phase==='flight' ? .95 : .25);
  const traceRoll=swing?.club.group==='Irons'||swing?.club.label==='DR';
  if(phase==='flight'||(phase==='rolling'&&traceRoll)){
    sampleTrail(ballMesh.position);
  }
  const groundY=ground(hole,state.x,state.z);
  shadow.position.set(state.x,groundY+.0004,state.z);
  shadow.scale.setScalar(Math.max(.5,1-Math.max(0,height-groundY-ballRadius)*.5));
  ballMesh.visible=phase!=='holed';
  shadow.visible=phase!=='holed'&&cup.drop<ballRadius*.15
    &&(!groundPhysicsRunning||ballMesh.position.y>=ground(hole,state.x,state.z)+visibleBallRadius-.001);
  if(!landscape?.flagstick)flag.rotation.y=hole.wind.some(Boolean)?Math.sin(time*2.4)*.13:0;
  monitor?.end();
  benchmarkMotion?.(now);
  monitor?.begin('Camera updates');
  view(dt*playback);
  if(landscape){
    scene.fog.density=overheadView() ? .003 : cameraMode==='angled'&&landscape.golden.value ? .009 : .020;
    const radius=camera.isOrthographicCamera?4.2*(camera.top-camera.bottom)/Math.max(1,canvas.clientHeight):0;
    ballMesh.scale.setScalar(Math.max(phase==='flight'?2.15:1,radius/visibleBallRadius));
  }
  monitor?.end();
  monitor?.begin('Grass updates');
  // Follow the visible foreground, including takeoff, descent and rollout.
  const eye=camera.position;
  const dx=cameraTarget.x-eye.x,dz=cameraTarget.z-eye.z;
  const ahead=Math.min(.6,.36/Math.max(.001,Math.hypot(dx,dz)));
  grass.update(eye.x+dx*ahead,eye.z+dz*ahead,cameraMode==='follow',eye.y-ground(hole,eye.x,eye.z),qualitySettings.effects?now:0);
  monitor?.end();
  monitor?.begin('Tree visibility');
  clearTreeSightline();
  treeMeshes.update(eye.x,eye.z,qualitySettings.effects&&!overheadView());
  terrainView.update(state.x,state.z);
  monitor?.end();
  monitor?.begin('HUD updates');
  const onGreen=surface(hole,state.x,state.z)==='green';
  const pinDistance=formatShotDistance(gap(state.x,state.z,hole.cup)*yardsPerUnit);
  updatePinIndicator(pinDistance);
  monitor?.end();
  monitor?.begin('Golfer animation');
  drawGolfer();
  monitor?.end();
  monitor?.begin('Wind animation');
  drawWind(now);
  monitor?.end();
  monitor?.begin('Minimap');
  drawMap(pinDistance,onGreen);
  monitor?.end();
  if(charging)showShotDistance();
  landscape?.prepareView?.(renderer,scene,camera,qualitySettings);
  if(monitor){
    const shadows=renderer.shadowMap.needsUpdate;
    monitor.begin(shadows?'Render with shadow refresh':'Render submission');
    monitor.render(()=>renderer.render(scene,camera));
    monitor.end();
    monitor.endFrame(now);
  }else renderer.render(scene,camera);
  if(!$('course-loading').hidden){
    progress(4,'Ready');
    $('course-loading').hidden=true;
    if(!debugPerformance&&!practicePutting)warmNext(hole.number,hole.course);
    if(!benchmarkMode)planner.preload();
    // A returning guest with a full card needs the replay action, not a closed cup.
    if(landscape&&!ranked&&phase==='holed'&&!nextOpenHole())showScorecard();
    if(landscape?.flyover&&options.get('flyover')==='1'&&!benchmarkMode&&!practicePutting&&
       !landscape.reduced.matches){
      toggleFlyover();
      if(tour)showBagNextFrame=false;
    }
  }
  if(showBagNextFrame&&!impactView){
    showBagNextFrame=false;
    if(!benchmarkMode&&planner.automatic())openBag();
  }
  if(scheduleNext){
    quality.sample(now,{eligible:!benchmarkCourseViewPaused&&(debugPerformance||now-lastActivity<=2200),
      safe:phase==='ready'&&!drag&&!charging&&!orbitDrag,
      cpu:performance.now()-cpuStart,gpu:monitor?.recentGraphicsTime()});
    scheduleFrame();
  }
}

try{
  const rendererStart=debugPerformance?performance.now():0;
  renderer=new THREE.WebGLRenderer({canvas,antialias:true});
  const rendererEnd=debugPerformance?performance.now():0;
  if(debugPerformance){
    const {createMonitor}=await import('./diagnostics/monitor.mjs');
    monitor=createMonitor({renderer,canvas,options,state:diagnosticState});
    monitor.mark('Three.js renderer construction',rendererStart,rendererEnd);
    const {terrainStarted,terrainHeaders,terrainDecoded,greenReady}=terrainTiming;
    monitor.mark('Parallel terrain requests to response headers',terrainStarted,terrainHeaders);
    monitor.mark('Terrain body transfer and decoding',terrainHeaders,terrainDecoded);
    monitor.mark('Green mask indexing',terrainDecoded,greenReady);
    monitor.mark('Game module evaluation reached renderer',0,rendererStart);
  }
  renderer.toneMapping=THREE.NeutralToneMapping;
  renderer.toneMappingExposure=landscape?1.02:.92;
  renderer.shadowMap.enabled=true;
  renderer.shadowMap.type=landscape?THREE.PCFSoftShadowMap:THREE.PCFShadowMap;
  renderer.shadowMap.autoUpdate=false;
  renderer.shadowMap.needsUpdate=true;
  const parallelStart=debugPerformance?performance.now():0;
  await Promise.all([makeGroundMaterial(),rapierReady]);
  for(const item of startup)monitor?.mark(item.name,item.start,item.end);
  if(rapierError)monitor?.failure('physicsFallbacks',rapierError);
  monitor?.mark('Aerial / material and Rapier parallel gate',parallelStart);
  const grassStart=debugPerformance?performance.now():0;
  progress(2,'Building the course…');
  grass=makeGrass(compact);
  applyQuality(qualitySettings);
  $('graphics-quality').disabled=benchmarkMode;
  function selectGraphics(value){
    if(benchmarkMode)return;
    quality.select(value,performance.now(),{save:true});
    if(options.has('quality')){
      options.delete('quality');
      const address=new URL(location.href);
      address.searchParams.delete('quality');
      history.replaceState(null,'',address);
    }
  }
  $('graphics-quality').addEventListener('change',event=>selectGraphics(event.target.value));
  document.addEventListener('visibilitychange',()=>{
    if(document.hidden){
      if(tour)tour.pausedAt=performance.now();
      suspendFrame();
    }else{
      if(tour?.pausedAt!=null){
        tour.started+=performance.now()-tour.pausedAt;
        tour.pausedAt=null;
      }
      previousTime=undefined;
      quality.reset(performance.now());
      scheduleFrame();
    }
  });
  window.addEventListener('blur',()=>{
    turnHold=null;
    resetSpeed();
    cancelAim();
    stopOrbit();
  });
  canvas.addEventListener('webglcontextlost',event=>{
    event.preventDefault();
    contextLost=true;
    stopFlyover(false);
    if(planner.open)$('bag-close').click();
    canvas.inert=true;
    suspendFrame();
    mapCache.clear();
    recordRecovery('lost');
    $('graphics-message').textContent='Graphics paused. Your shot and score are safe while the browser recovers.';
    $('graphics-error').hidden=false;
    clearTimeout(recoveryTimer);
    recoveryTimer=setTimeout(()=>{
      $('graphics-message').textContent='Graphics are still unavailable. Retry the hole or reopen with Performance graphics.';
    },5000);
  });
  canvas.addEventListener('webglcontextrestored',()=>{
    clearTimeout(recoveryTimer);
    contextLost=false;
    canvas.inert=false;
    drawingWidth=undefined;
    landscape?.invalidateReflection?.();
    renderer.shadowMap.needsUpdate=true;
    mapCache.clear();
    resize();
    recordRecovery('restored');
    $('graphics-error').hidden=true;
    scheduleFrame();
  });
  window.addEventListener('pagehide',event=>{
    suspendFrame();
    if(!event.persisted){
      mapCache.clear();
      resizeObserver?.disconnect();
      planner.dispose();
      disposeHole();
    }
  });
  window.addEventListener('pageshow',event=>{
    if(!event.persisted)return;
    if(!benchmarkMode){location.reload();return;}
    scheduleFrame();
  });
  scene.add(grass.group);
  monitor?.mark('Grass initialization',grassStart);
  if(hole.course==='kuroshio')$('survey-credit').hidden=true;
  if(landscape){
    landscape.surroundings(scene,groundMaterial);
    setupLandscapeControls();
  }else addSky();
  if(!landscape?.ocean){
    const backdropHeight=Math.min(-1.2,lowestTerrainHeight-.25);
    const backdrop=mesh(scene,new THREE.PlaneGeometry(250,250),material('#7a8a67'),0,backdropHeight,0);
    backdrop.rotation.x=-Math.PI/2;
  }
  const holePicker=$('select-hole');
  for(const [label,holes] of (!backNine.length?[[courseName,courseHoles]]:[['Front nine',frontNine],['Back nine',backNine]])){
    const group=document.createElement('optgroup');
    group.label=label;
    for(const {number,name} of holes)group.append(new Option(number+' · '+name,number));
    holePicker.append(group);
  }
  holePicker.value=String(hole.number);
  if(ranked){
    $('restart').hidden=true;
    for(const option of holePicker.options)option.disabled=Boolean(scorecard[option.value]?.completed);
  }
  function visitHole(){
    location.assign(ranked?playUrl(ranked.round.course,holePicker.value,ranked.round.id):roundUrl(options,{number:Number(holePicker.value)}));
  }
  holePicker.addEventListener('change',visitHole);
  $('hole-picker').addEventListener('submit',event=>{
    event.preventDefault();
    visitHole();
  });
  if(matchScores){
    $('match-status').textContent='Hole '+hole.number+' of 9 · '+matchSummary(matchScores);
    $('match-status').hidden=false;
  }
  const clubOptions=new Map();
  for(const [i,club] of clubs.entries()){
    if(!clubOptions.has(club.group)){
      const group=document.createElement('optgroup');
      group.label=club.group;
      clubOptions.set(club.group,group);
      $('club').append(group);
    }
    clubOptions.get(club.group).append(new Option(club.name,i));
  }
  teeControl.addEventListener('change',()=>updateTee(planner.open?planner.selection:clubIndex));
  $('club').addEventListener('change',()=>{
    const choice=$('club').selectedOptions[0];
    if(choice&&!choice.disabled)clubIndex=Number(choice.value);
    updatePanel();
  });
  $('restart').addEventListener('click',()=>restartHole());
  if(!matchScores)$('play-again').addEventListener('click',()=>restartHole());
  $('view-scorecard').addEventListener('click',showScorecard);
  const updateSound=()=>{
    $('sound').textContent=shotAudio.enabled?'Sound on':'Sound off';
    $('sound').setAttribute('aria-pressed',String(shotAudio.enabled));
  };
  $('sound').addEventListener('click',()=>{shotAudio.toggle();updateSound();});
  updateSound();
  $('green-contours').addEventListener('click',()=>{
    const next=!contourOverlay.value;
    contourOverlay.value=next;
    $('green-contours').setAttribute('aria-pressed',String(next));
  });
  document.addEventListener('keydown',event=>{
    if(planner.open||event.key.toLowerCase()!=='v'||event.repeat||event.altKey||event.ctrlKey||event.metaKey||(event.target instanceof Element&&event.target.closest('input,select,textarea,[contenteditable="true"],dialog[open]')))return;
    event.preventDefault();
    $('green-contours').click();
  });
  resizeObserver=new ResizeObserver(()=>resize());
  resizeObserver.observe(canvas);
  window.addEventListener('resize',()=>resize());
  const initStart=debugPerformance?performance.now():0;
  restartHole({restore:true});
  resize();
  monitor?.mark('Course initialization',initStart);
  progress(3,'Setting up the first view…');
  if(benchmarkMode)await setupBenchmark();
  monitor?.mark('Game ready for input',0);
  quality.reset(performance.now());
  scheduleFrame();
}catch(error){
  monitor?.failure('errors',error);
  console.error(error);
  $('graphics-error').hidden=false;
  for(const id of ['restart','view-scorecard','club','green-contours','sound']) $(id).disabled=true;
}
