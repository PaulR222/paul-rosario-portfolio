import * as THREE from './vendor/three.module.min.js';
import { hole, aerialUrl, lowestTerrainHeight, clubs, clamp, gap, yardsPerUnit, metresPerUnit, yardsToGreen, fairwayX, surface, ground, greenProfile, greenCoverageAt, isFringe, suggestedClub, lieStrength, makeShot, flightPoint, flightVelocity, roll, estimatedYards, landingResponse, bounceGravity, cupGravity, rollStopSpeed } from './course.mjs';
import { frontNine, matchSummary, readRound, roundUrl } from './front-nine.mjs';
import { makeCup } from './cup-physics.mjs';
import { cutCup } from './cup-geometry.mjs';
import { elevationColors } from './green-contours.mjs';
import { estimatePuttYards, loadRapier, makeGroundPhysics } from './ground-physics.mjs';
import { golfAudio } from './sound.mjs';
import { makeGolfer } from './golfer.mjs';
import { makeGrass } from './grass.mjs';
import { firstTreeHit, intersectTree, treeVelocity } from './tree-physics.mjs';
import { paintTurf } from './turf.mjs';

const $=id=>document.getElementById(id);
const canvas=$('course');
const pinIndicator=$('pin-indicator');
const pinProjection=new THREE.Vector3();
const aimDistance=$('aim-distance');
const aimProjection=new THREE.Vector3();
const minimap=$('map');
const map=minimap.getContext('2d');
const scene=new THREE.Scene();
scene.background=new THREE.Color('#b5c9d2');
scene.fog=new THREE.Fog('#b5c9d2',38,106);
const angledCamera=new THREE.OrthographicCamera(-1,1,1,-1,.1,160);
const followCamera=new THREE.PerspectiveCamera(48,1,.025,160);
let camera=followCamera;
let cameraMode='follow';
let viewHeading=0;
const cameraPosition=new THREE.Vector3();
const cameraLook=new THREE.Vector3();
const shotAudio=golfAudio();
const cameraTarget=new THREE.Vector3();
const ray=new THREE.Raycaster();
const ballRadius=.04267/2/metresPerUnit;
const visibleBallRadius=ballRadius*2;
// Match the regulation cup-to-ball ratio at the displayed ball size.
const cupOpening=visibleBallRadius*(.10795/.04267);
const cupDepth=.1016/metresPerUnit;
const cup=makeCup(hole.cup,cupOpening,visibleBallRadius,cupDepth,cupGravity);
const contourOverlay={value:false};
const reducedMotion=matchMedia('(prefers-reduced-motion: reduce)');
const greenTerrain=greenProfile(hole);
const options=new URLSearchParams(location.search);
const practicePutting=options.get('practice')==='putting';
const round=readRound(options);
const matchScores=round.scores;
let rapier,groundPhysics,groundPhysicsRunning=false;
const rapierReady=options.get('physics')==='classic'?null:loadRapier()
  .then(engine=>{rapier=engine;})
  .catch(error=>console.warn('Ground physics failed to load. Using classic ball physics.',error));
const step=1/120;
const labels={tee:'Tee box',fairway:'Fairway',firstCut:'First cut',rough:'Rough',tallRough:'Tall rough',green:'Green',sand:'Bunker',water:'Water'};
const mapViews={
  hole:{x:0,z:0,depth:hole.length+.8,image:null},
  green:{x:hole.cup[0],z:hole.cup[1]+.22,depth:6.6,image:null},
};
for(const view of Object.values(mapViews))view.width=view.depth*minimap.width/minimap.height;
const state={x:0,z:0,vx:0,vz:0};
let renderer, course, terrainMesh, cupLiner, cupFloor, ballMesh, shadow, flag, groundMaterial, grass;
let strokes=0, clubIndex=0;
const scorecardKey='landing-spot-front-nine-scorecard-v1';
let scorecard={};
try {
  const saved=JSON.parse(localStorage.getItem(scorecardKey)||'{}');
  if(saved&&typeof saved==='object'&&!Array.isArray(saved))scorecard=saved;
} catch { /* Browser storage is optional. */ }

function saveScorecard(completed=false) {
  if(practicePutting)return;
  scorecard[hole.number]={strokes,x:state.x,z:state.z,completed};
  try {localStorage.setItem(scorecardKey,JSON.stringify(scorecard));} catch { /* Browser storage is optional. */ }
}

function clearCurrentScore() {
  if(practicePutting)return;
  delete scorecard[hole.number];
  try {localStorage.setItem(scorecardKey,JSON.stringify(scorecard));} catch { /* Browser storage is optional. */ }
}

function showScorecard() {
  const entries=frontNine.map(({number})=>{
    if(number===hole.number&&!practicePutting)return {strokes,completed:phase==='holed',current:true};
    const entry=scorecard[number];
    return entry&&Number.isSafeInteger(entry.strokes)&&entry.strokes>0?entry:null;
  });
  const rows=[
    ['Hole',...frontNine.map(h=>h.number),'Out'],
    ['Yards',...frontNine.map(h=>h.yards),frontNine.reduce((sum,h)=>sum+h.yards,0)],
    ['Par',...frontNine.map(h=>h.par),frontNine.reduce((sum,h)=>sum+h.par,0)],
    ['Score',...entries.map(e=>e?e.strokes:'—'),entries.some(e=>e&&e.strokes>0)?entries.reduce((sum,e)=>sum+(e?.strokes||0),0):'—'],
    ['Status',...entries.map(e=>e?(e.completed?'Done':'Playing'):'—'),''],
  ];
  $('scorecard-body').replaceChildren(...rows.map((values,rowIndex)=>{
    const row=document.createElement('tr');
    values.forEach((value,index)=>{
      const cell=document.createElement(index===0||rowIndex===0?'th':'td');
      if(index===0)cell.scope='row';
      else if(rowIndex===0)cell.scope='col';
      if(index===hole.number)cell.classList.add('current-hole');
      if(rowIndex===4&&value==='Playing')cell.classList.add('in-progress');
      cell.textContent=String(value);
      row.append(cell);
    });
    return row;
  }));
  const completed=entries.filter(e=>e?.completed).length;
  $('scorecard-summary').textContent=practicePutting?'Practice shots are not saved.':`${completed} of 9 holes complete. Score total includes holes in progress. Restart hole clears that hole’s score.`;
  if(!$('scorecard-dialog').open)$('scorecard-dialog').showModal();
}
let mapTarget=null;
let mapView='hole';
let markerDrag=null;
let phase='ready', angle=0, power=0, drag=null, charging=false;
let time=0, previousTime, accumulated=0, shot, shotAge=0, origin;
let cameraDirty=true, snapCamera=true, cameraZoom=1;
let orbitDrag=null, orbitYaw=0;
let shotYardage=0;
let swing=null;
let treeMeshes, treeNotice='', deflected=null, landedOnce=false;
const canopiesHit=new Set();
const hiddenTreeMatrix=new Float32Array(16);
hiddenTreeMatrix[15]=1;
const shotFrustum=new THREE.Frustum();
const shotViewMatrix=new THREE.Matrix4();
const cameraForward=new THREE.Vector3();
const canopyVolume=new THREE.Sphere();
const rollAxis=new THREE.Vector3();
const shared=new Set();
const material=(color,options={})=>new THREE.MeshStandardMaterial({color,roughness:.91,...options});
const makeShared=(color,options)=>{
  const value=material(color,options);
  shared.add(value);
  return value;
};
const cream=makeShared('#f3e9c8');
const coral=makeShared('#ec724f',{side:THREE.DoubleSide});
const cupMaterial=makeShared('#111613',{side:THREE.DoubleSide});
const cupLinerMaterial=new THREE.MeshBasicMaterial({vertexColors:true,side:THREE.DoubleSide});
shared.add(cupLinerMaterial);
const trunk=makeShared('#534136');
const leaves=makeShared('#fff', {flatShading:true});
const ballSurface=makeShared('#fffdf2',{roughness:.43});
const golfer=makeGolfer(metresPerUnit);
scene.add(golfer.root);
const markColor='#7fe5d6';
const courseMark=new THREE.Group();
courseMark.visible=false;
const markMaterial=new THREE.MeshBasicMaterial({color:markColor});
mesh(courseMark,new THREE.CylinderGeometry(.007,.007,.183,10),markMaterial,0,.098,0);
mesh(courseMark,new THREE.OctahedronGeometry(.051),markMaterial,0,.219,0);
const markRing=mesh(courseMark,new THREE.RingGeometry(.092,.119,32),new THREE.MeshBasicMaterial({color:markColor,side:THREE.DoubleSide}),0,.027,0);
markRing.rotation.x=-Math.PI/2;
scene.add(courseMark);
const windCount=22;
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
const guide=new THREE.InstancedMesh(new THREE.SphereGeometry(.014,8,6),new THREE.MeshBasicMaterial({color:'#f6e6ac'}),56);
guide.frustumCulled=false;
const shotGuide=new THREE.Group();
shotGuide.visible=false;
const shotGuideLength=.289;
const guidePositions=new THREE.BufferAttribute(new Float32Array(12),3).setUsage(THREE.DynamicDrawUsage);
const ribbonShape=new THREE.BufferGeometry();
ribbonShape.setAttribute('position',guidePositions);
ribbonShape.setAttribute('uv',new THREE.Float32BufferAttribute([0,0,1,0,0,1,1,1],2));
ribbonShape.setIndex([0,2,1,1,2,3]);
const guideMeter={value:0};
const ribbonMaterial=new THREE.MeshBasicMaterial({
  color:0xffffff,side:THREE.DoubleSide,transparent:true,depthWrite:false,toneMapped:false,forceSinglePass:true,
});
ribbonMaterial.onBeforeCompile=shader=>{
  shader.uniforms.guideMeter=guideMeter;
  shader.vertexShader='varying float ribbonProgress;\n'+shader.vertexShader.replace('#include <uv_vertex>',`
    #include <uv_vertex>
    ribbonProgress=uv.y;
  `);
  shader.fragmentShader='varying float ribbonProgress;\nuniform float guideMeter;\n'+shader.fragmentShader.replace('#include <color_fragment>',`
    #include <color_fragment>
    float fill=1.0-smoothstep(guideMeter-.015,guideMeter,ribbonProgress);
    diffuseColor.a*=mix(.25,.53,fill);
  `);
};
const guideRibbon=mesh(shotGuide,ribbonShape,ribbonMaterial,0,0,0);
guideRibbon.frustumCulled=false;
const arrowLength=.034;
const arrowShape=new THREE.BufferGeometry();
arrowShape.setAttribute('position',new THREE.Float32BufferAttribute([
  -.014,0,-arrowLength, 0,0,0, .014,0,-arrowLength, 0,0,-arrowLength+.011,
],3));
arrowShape.setIndex([0,1,3,1,2,3]);
const arrowMaterial=new THREE.MeshBasicMaterial({
  color:0xffffff,side:THREE.DoubleSide,transparent:true,opacity:.77,depthWrite:false,toneMapped:false,forceSinglePass:true,
});
const powerArrow=mesh(shotGuide,arrowShape,arrowMaterial,0,0,0);
powerArrow.renderOrder=1;
scene.add(guide,shotGuide);
const dot=new THREE.Object3D();
const trailPositions=new Float32Array(180*3);
const trailGeometry=new THREE.BufferGeometry();
trailGeometry.setAttribute('position',new THREE.BufferAttribute(trailPositions,3).setUsage(THREE.DynamicDrawUsage));
trailGeometry.setDrawRange(0,0);
const trail=new THREE.Line(trailGeometry,new THREE.LineBasicMaterial({color:'#fff',transparent:true,opacity:.72}));
trail.frustumCulled=false;
scene.add(trail);
let trailCount=0, trailSample=0;
const sun=new THREE.DirectionalLight('#fff0cd',2.5);
sun.position.set(-13,21,1);
sun.castShadow=true;
sun.shadow.mapSize.set(2048,2048);
Object.assign(sun.shadow.camera,{left:-22,right:22,top:25,bottom:-25,near:.1,far:66});
sun.shadow.normalBias=.018;
sun.shadow.bias=-.00018;
scene.add(new THREE.HemisphereLight('#dbeaff','#7c8660',1.60),sun);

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

function disposeCourse() {
  if (!course) return;
  course.traverse(object=>{
    object.geometry?.dispose();
    if(object.material && !shared.has(object.material)){
      object.material.map?.dispose();
      object.material.dispose();
    }
  });
  scene.remove(course);
}

function buildTerrain() {
  const geometry=new THREE.PlaneGeometry(hole.width,hole.length,hole.elevationWidth-1,hole.elevationHeight-1);
  geometry.rotateX(-Math.PI/2);
  const points=geometry.getAttribute('position');
  for(let i=0;i<points.count;i++){
    const x=points.getX(i),z=points.getZ(i);
    points.setY(i,ground(hole,x,z));
  }
  const {liner,floorY,segments}=cutCup(geometry,hole.cup,cupOpening,cupDepth,(x,z)=>ground(hole,x,z));
  terrainMesh=mesh(course,geometry,groundMaterial,0,0,0);
  terrainMesh.receiveShadow=true;

  const [tx,tz]=hole.tee;
  const markerRadius=.05/metresPerUnit,markerHeight=.07/metresPerUnit;
  for(const x of [tx-.21,tx+.21]){
    mesh(course,new THREE.CylinderGeometry(markerRadius*.86,markerRadius,markerHeight,12),cream,x,ground(hole,x,tz)+markerHeight/2,tz+.04).castShadow=true;
  }
  const [cx,cz]=hole.cup,cy=ground(hole,cx,cz);
  cupLiner=mesh(course,liner,cupLinerMaterial,0,0,0);
  cupFloor=mesh(course,new THREE.CircleGeometry(cupOpening,segments),cupMaterial,cx,floorY,cz);
  cupFloor.rotation.x=-Math.PI/2;
  const pinHeight=2.13/metresPerUnit,pinRadius=.008/metresPerUnit;
  mesh(course,new THREE.CylinderGeometry(pinRadius,pinRadius,pinHeight,9),cream,cx,cy+pinHeight/2,cz);
  const flagWidth=.46/metresPerUnit,flagHeight=.32/metresPerUnit;
  const flagShape=new THREE.BufferGeometry();
  flagShape.setAttribute('position',new THREE.Float32BufferAttribute([0,0,0,flagWidth,-flagHeight*.32,.003,0,-flagHeight,0],3));
  flagShape.computeVertexNormals();
  flag=mesh(course,flagShape,coral,cx,cy+pinHeight,cz);
  addTrees();
}

function addTrees() {
  const places=hole.trees;
  const transform=new THREE.Object3D();
  const trunks=new THREE.InstancedMesh(new THREE.CylinderGeometry(.017,.038,1.0,8),trunk,places.length);
  const crownGeometry=new THREE.IcosahedronGeometry(1,1);
  const coordinates=crownGeometry.attributes.position;
  for(let i=0;i<coordinates.count;i++){
    const x=coordinates.getX(i),y=coordinates.getY(i),z=coordinates.getZ(i);
    const roughness=1+.105*Math.sin(x*39+y*22+z*31)+.072*Math.sin(z*31-y*15+x*28);
    coordinates.setXYZ(i,x*roughness,y*roughness,z*roughness);
  }
  crownGeometry.computeVertexNormals();
  const crown=new THREE.InstancedMesh(crownGeometry,leaves,places.length*7);
  const palette=['#345238','#466940','#537649','#5b7441','#3c6043'].map(color=>new THREE.Color(color));
  const collisionTrees=[];
  places.forEach(([x,z,scale],i)=>{
    const y=ground(hole,x,z);
    const tree={index:i,x,y,z,scale,crowns:[]};
    collisionTrees.push(tree);
    transform.position.set(x,y+.49*scale,z);
    transform.rotation.set(Math.sin(i*41)*.058,i*.81,Math.sin(i*9)*.04);
    transform.scale.set(scale,scale,scale);
    transform.updateMatrix();
    trunks.setMatrixAt(i,transform.matrix);
    for(let n=0;n<7;n++){
      const a=i*2.17+n*2.399, spread=(n===0?.02:.12+.18*Math.abs(Math.sin(n*81+i)))*scale;
      transform.position.set(x+Math.cos(a)*spread,y+(n===0?1.55:1.02+n*.073)*scale,z+Math.sin(a)*spread);
      transform.scale.set((n===0?.24:.19+.09*Math.abs(Math.sin(a)))*scale,(n===0?.31:.12+.10*Math.abs(Math.cos(a)))*scale,(.17+.11*Math.abs(Math.sin(a+1)))*scale);
      transform.rotation.set(.16*Math.sin(a),a,.17*Math.cos(a));
      const c=Math.cos(a),s=Math.sin(a);
      const {x:rx,y:ry,z:rz}=transform.scale;
      tree.crowns.push({
        x:transform.position.x,y:transform.position.y,z:transform.position.z,
        rx:Math.hypot(rx*c,rz*s),ry,rz:Math.hypot(rx*s,rz*c),
      });
      transform.updateMatrix();
      crown.setMatrixAt(i*7+n,transform.matrix);
      crown.setColorAt(i*7+n,palette[(i+n*3)%palette.length]);
    }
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
  treeMeshes={
    trunks,crown,collisionTrees,
    hiddenTrunks:Array(places.length).fill(false),hiddenCrowns:Array(places.length).fill(false),
    trunkMatrices:trunks.instanceMatrix.array.slice(),crownMatrices:crown.instanceMatrix.array.slice(),
  };
}

function setTreeVisibility(index,hideTrunk,hideCrown) {
  const {trunks,crown,trunkMatrices,crownMatrices,hiddenTrunks,hiddenCrowns}=treeMeshes;
  if(hiddenTrunks[index]!==hideTrunk){
    hiddenTrunks[index]=hideTrunk;
    const offset=index*16;
    trunks.instanceMatrix.array.set(hideTrunk?hiddenTreeMatrix:trunkMatrices.subarray(offset,offset+16),offset);
    trunks.instanceMatrix.needsUpdate=true;
  }
  if(hiddenCrowns[index]!==hideCrown){
    hiddenCrowns[index]=hideCrown;
    for(let i=0;i<7;i++){
      const offset=(index*7+i)*16;
      crown.instanceMatrix.array.set(hideCrown?hiddenTreeMatrix:crownMatrices.subarray(offset,offset+16),offset);
    }
    crown.instanceMatrix.needsUpdate=true;
  }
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

function clearTreeSightline() {
  const address=(phase==='ready'||phase==='swing')&&!overheadView();
  const exposeGreen=cameraMode==='green-overhead'&&contourOverlay.value;
  const clearForeground=address&&cameraMode==='follow';
  const sightEnd=ballMesh.position;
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
  // Pack the grass strokes and sand speckles into separate texture channels.
  for(let pixel=0;pixel<profiles.data.length;pixel+=4){
    profiles.data[pixel+1]=Math.round(46+170*random());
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
  const aerial=await new THREE.TextureLoader().loadAsync(aerialUrl.href);
  const turf=document.createElement('canvas');
  turf.width=520;
  turf.height=Math.round(turf.width*hole.length/hole.width);
  const ctx=turf.getContext('2d');
  ctx.drawImage(aerial.image,0,0,turf.width,turf.height);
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
  aerial.dispose();
  const colorMap=new THREE.CanvasTexture(turf);
  colorMap.colorSpace=THREE.SRGBColorSpace;
  colorMap.anisotropy=Math.min(renderer.capabilities.getMaxAnisotropy(),8);
  const grainMap=new THREE.DataTexture(strengths,turf.width,turf.height);
  grainMap.magFilter=THREE.LinearFilter;
  grainMap.minFilter=THREE.LinearMipmapLinearFilter;
  grainMap.generateMipmaps=true;
  grainMap.needsUpdate=true;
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
      float turfGrain = detail.r * masks.r;
      float sandGrain = detail.g * .42 + raking * .052 + passes * .024;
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
        vec3 sky=mix(vec3(.63,.74,.80),vec3(.22,.42,.66),smoothstep(0.,.85,altitude));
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
  return [((x-view.x)/view.width+.5)*minimap.width,((z-view.z)/view.depth+.5)*minimap.height];
}

function setMapView(next) {
  mapView=next;
  const view=mapViews[next];
  if(!view.image)buildMap(view);
  $('map-control').title=next==='green'
    ? 'Tap to place the blue marker on or around the green.'
    : 'Tap a spot to place the blue marker.';
}

function setMapTarget(point) {
  mapTarget=point;
  courseMark.visible=Boolean(point);
  if(point)courseMark.position.set(point[0],ground(hole,...point),point[1]);
}

function measureMap(event) {
  if(event.detail===0){
    const middle=(state.z+hole.cup[1])/2;
    setMapTarget(mapTarget?null:mapView==='green'?[...hole.cup]:[fairwayX(hole,middle),middle]);
    return;
  }
  const bounds=minimap.getBoundingClientRect();
  if(event.clientY>bounds.bottom) {setMapTarget(null);return;}
  const px=(event.clientX-bounds.left)/bounds.width*minimap.width;
  const pz=(event.clientY-bounds.top)/bounds.height*minimap.height;
  const view=mapViews[mapView];
  const x=clamp(view.x+(px/minimap.width-.5)*view.width,-hole.width/2,hole.width/2);
  const z=clamp(view.z+(pz/minimap.height-.5)*view.depth,-hole.length/2,hole.length/2);
  const tapRadius=view.depth*.019;
  setMapTarget(mapTarget&&gap(x,z,mapTarget)<tapRadius?null:[x,z]);
}

function buildMap(view) {
  const camera=new THREE.OrthographicCamera(-view.width/2,view.width/2,view.depth/2,-view.depth/2,.1,110);
  camera.position.set(view.x,35,view.z);
  camera.up.set(0,0,-1);
  camera.lookAt(view.x,0,view.z);
  const target=new THREE.WebGLRenderTarget(minimap.width,minimap.height,{colorSpace:THREE.SRGBColorSpace});
  const pixels=new Uint8Array(minimap.width*minimap.height*4);
  const greenView=view===mapViews.green;
  const overlays=[guide,shotGuide,golfer.root,courseMark,windStreaks,ballMesh,shadow,trail,grass.group,...(greenView?[treeMeshes.trunks,treeMeshes.crown]:[])].filter(Boolean);
  const visibility=overlays.map(object=>object.visible);
  const obscuringTrees=treeMeshes.hiddenTrunks.flatMap((trunk,i)=>{
    const crown=treeMeshes.hiddenCrowns[i];
    return trunk||crown?[[i,trunk,crown]]:[];
  });
  for(const [index] of obscuringTrees)setTreeVisibility(index,false,false);
  for(const object of overlays)object.visible=false;
  const showContours=contourOverlay.value;
  contourOverlay.value=greenView&&showContours;
  renderer.setRenderTarget(target);
  renderer.render(scene,camera);
  renderer.readRenderTargetPixels(target,0,0,minimap.width,minimap.height,pixels);
  renderer.setRenderTarget(null);
  contourOverlay.value=showContours;
  overlays.forEach((object,i)=>{object.visible=visibility[i];});
  for(const [index,trunk,crown] of obscuringTrees)setTreeVisibility(index,trunk,crown);
  view.image=document.createElement('canvas');
  view.image.width=minimap.width;
  view.image.height=minimap.height;
  const context=view.image.getContext('2d');
  const image=context.createImageData(minimap.width,minimap.height);
  const stride=minimap.width*4;
  for(let row=0;row<minimap.height;row++){
    const start=(minimap.height-row-1)*stride;
    image.data.set(pixels.subarray(start,start+stride),row*stride);
  }
  context.putImageData(image,0,0);
  target.dispose();
}

function drawMap(pinDistance,onGreen) {
  const desiredView=onGreen&&phase!=='flight'?'green':'hole';
  if(mapView!==desiredView)setMapView(desiredView);
  map.drawImage(mapViews[mapView].image,0,0);
  const [x,z]=mapPoint(state.x,state.z);
  const [pinX,pinZ]=mapPoint(...hole.cup);
  map.fillStyle='#fff3cc';
  map.fillRect(pinX-1,pinZ-8,2,10);
  map.fillStyle='#ff946c';
  map.fillRect(pinX+1,pinZ-8,8,5);
  const target=mapTarget??hole.cup;
  const [targetX,targetZ]=mapPoint(...target);
  if(mapTarget){
    map.beginPath();
    map.arc(targetX,targetZ,5.2,0,Math.PI*2);
    map.fillStyle=markColor;
    map.fill();
    map.lineWidth=1.4;
    map.strokeStyle='#183b31';
    map.stroke();
  }
  const readout=mapTarget?Math.round(gap(state.x,state.z,target)*yardsPerUnit)+' yd to mark':pinDistance+' to pin';
  if($('map-yardage').textContent!==readout)$('map-yardage').textContent=readout;
  const description=readout+(mapView==='green'?'. Green close-up.':'. Hole map.')+' Tap a spot to place the blue marker.';
  if($('map-control').getAttribute('aria-label')!==description)$('map-control').setAttribute('aria-label',description);
  map.beginPath();
  map.arc(x,z,4.7,0,Math.PI*2);
  map.fillStyle='#fff3cc';
  map.fill();
  map.lineWidth=1.6;
  map.strokeStyle='#123121';
  map.stroke();
}

function pinDistanceText(onGreen) {
  const yards=gap(state.x,state.z,hole.cup)*yardsPerUnit;
  return onGreen?Math.round(yards*3)+' ft':Math.round(yards)+' yd';
}

function updatePinIndicator(distance,onGreen) {
  if(phase==='holed'||(!onGreen&&yardsToGreen(hole,state.x,state.z)>50)){
    pinIndicator.hidden=true;
    return;
  }
  pinProjection.copy(flag.position).project(camera);
  const {x,y,z}=pinProjection;
  pinIndicator.hidden=z<-1||z>1||Math.abs(x)>.95||y<-.98||y>.89;
  if(pinIndicator.hidden)return;
  pinIndicator.style.left=(x+1)*50+'%';
  pinIndicator.style.top=(1-y)*50+'%';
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

function lieLabel(lie) {
  return isFringe(lie,yardsToGreen(hole,state.x,state.z))?'Fringe':labels[lie];
}

function updatePanel() {
  $('hole-label').textContent='Augusta National · Hole '+hole.number;
  $('hole-details').textContent='Par '+hole.par+' · '+hole.yards+' yd';
  $('hole-name').textContent=hole.name;
  const lie=surface(hole,state.x,state.z);
  $('lie').textContent=lieLabel(lie)??'–';
  const penalty=Math.round((1-lieStrength(lie,clubs[clubIndex]))*100);
  $('lie-strength').textContent=(penalty?'−':'')+penalty+'%';
  const [windX,windZ]=hole.wind;
  const windLabel=Math.round(Math.hypot(windX,windZ)*4)+' mph';
  $('course-wind-value').textContent=windLabel;
  $('club').value=String(clubIndex);
  $('club').disabled=phase!=='ready'||Boolean(drag)||charging;
  if(phase==='ready'&&rapier)prepareGroundPhysics();
}

function restartHole({restore=false}={}) {
  const saved=restore&&!practicePutting?scorecard[hole.number]:null;
  if(!restore)clearCurrentScore();
  stopGroundPhysics();
  cup.reset();
  cancelAim();
  stopOrbit();
  stopMarkerDrag();
  setMapTarget(null);
  swing=null;
  deflected=null;
  landedOnce=false;
  treeNotice='';
  canopiesHit.clear();
  clearTrail();
  disposeCourse();
  course=new THREE.Group();
  scene.add(course);
  buildTerrain();
  renderer.shadowMap.needsUpdate=true;
  for(const view of Object.values(mapViews))view.image=null;
  setMapView('hole');
  shadow=disk(course,visibleBallRadius*1.5,new THREE.MeshBasicMaterial({color:'#304831',transparent:true,opacity:.42}),0,0,0);
  ballMesh=mesh(course,makeBallGeometry(),ballSurface,0,0,0);
  [state.x,state.z]=practicePutting?[hole.cup[0]-.22,hole.cup[1]-.22]:hole.tee;
  state.vx=state.vz=0;
  strokes=0;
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
  updatePanel();
  snapCamera=cameraDirty=true;
  $('message').textContent=phase==='holed'?'Hole complete. View the scorecard or choose another hole.':'Pull down on the course, then swipe up and release to hit.';
}

function setPower(value) {
  power=clamp(value,0,1);
}

function showShotDistance(direction) {
  const club=clubs[clubIndex];
  const yards=phase==='ready'
    ? (power>0?estimateShot(club,makeShot(hole,club,state,direction,power)):0)
    : shotYardage;
  const text=club.flight?Math.round(yards)+' yd':Math.round(yards*3)+' ft';
  updateAimDistance(text,club.flight);
}

function updateAimDistance(text,hasFlight) {
  if(phase!=='ready'||(!drag&&!charging)||power<=0||(hasFlight&&!powerArrow.visible)){
    aimDistance.hidden=true;
    return;
  }
  if(hasFlight)powerArrow.getWorldPosition(aimProjection);
  else aimProjection.copy(guide.count?dot.position:ballMesh.position);
  aimProjection.project(camera);
  const {x,y,z}=aimProjection;
  aimDistance.hidden=z<-1||z>1||x<-.98||x>.95||Math.abs(y)>.98;
  if(aimDistance.hidden)return;
  aimDistance.style.left=(x+1)*50+'%';
  aimDistance.style.top=(1-y)*50+'%';
  if(aimDistance.textContent!==text)aimDistance.textContent=text;
}

function prepareGroundPhysics() {
  // Course geometry is fixed, so the collider world can be reused after resets.
  if(!groundPhysics){
    try{
      groundPhysics=makeGroundPhysics(rapier,hole,terrainMesh,cupLiner,cupFloor,cupOpening,cupDepth,visibleBallRadius,treeMeshes.collisionTrees);
    }catch(error){
      rapier=null;
      console.warn('Could not prepare the course collider. Using classic ball physics.',error);
    }
  }
  return groundPhysics;
}

function estimateShot(club,plan) {
  return rapier&&!club.flight?estimatePuttYards(hole,plan):estimatedYards(hole,plan);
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
  if(shotAge<trailSample||trailCount>=trailPositions.length/3)return;
  trailSample=shotAge+.044;
  trailPositions.set([point.x,point.y+visibleBallRadius,point.z],trailCount*3);
  trailCount++;
  trailGeometry.attributes.position.needsUpdate=true;
  trailGeometry.setDrawRange(0,trailCount);
}

function paintAim(direction,dt) {
  guide.count=0;
  shotGuide.visible=false;
  const aiming=phase==='ready'&&Boolean(drag||charging);
  guideMeter.value=aiming
    ? (reducedMotion.matches?power:THREE.MathUtils.damp(guideMeter.value,power,24,dt))
    : 0;
  if(phase!=='ready') return;
  const selected=clubs[clubIndex];
  const dx=Math.cos(direction),dz=Math.sin(direction);
  if(selected.flight){
    const slope=.28+.82*Math.tan(selected.launch*Math.PI/180);
    const rise=shotGuideLength*slope;
    shotGuide.position.set(state.x,ground(hole,state.x,state.z)+visibleBallRadius,state.z);
    shotGuide.rotation.y=Math.atan2(dx,dz);
    guidePositions.setXYZ(0,-.0022,0,0);
    guidePositions.setXYZ(1,.0022,0,0);
    guidePositions.setXYZ(2,-.007,rise,shotGuideLength);
    guidePositions.setXYZ(3,.007,rise,shotGuideLength);
    guidePositions.needsUpdate=true;
    powerArrow.visible=power>=.04&&aiming;
    if(powerArrow.visible){
      const progress=guideMeter.value;
      powerArrow.position.set(0,rise*progress+.005,shotGuideLength*progress);
      powerArrow.rotation.x=-Math.atan2(rise,shotGuideLength);
      powerArrow.scale.setScalar(.53+.47*progress);
    }
    shotGuide.visible=true;
  } else {
    const previewPower=drag||charging ? Math.max(.06,power) : .39;
    const plan=makeShot(hole,selected,state,direction,previewPower);
    const spacing=.026;
    let distance=Math.min(estimateShot(selected,plan)/yardsPerUnit*.4,spacing*8);
    const pinX=hole.cup[0]-state.x,pinZ=hole.cup[1]-state.z;
    const along=pinX*dx+pinZ*dz;
    const across=pinX*dz-pinZ*dx;
    const clearance=cupOpening+visibleBallRadius*2;
    if(along>0&&Math.abs(across)<clearance){
      const cupEdge=along-Math.sqrt(clearance*clearance-across*across);
      distance=Math.min(distance,Math.max(0,cupEdge));
    }
    const count=Math.floor(distance/spacing);
    for(let i=1;i<=count;i++){
      const x=state.x+dx*i*spacing,z=state.z+dz*i*spacing;
      dot.position.set(x,ground(hole,x,z)+.003,z);
      dot.scale.setScalar(.18);
      dot.updateMatrix();
      guide.setMatrixAt(guide.count++,dot.matrix);
    }
  }
  guide.instanceMatrix.needsUpdate=true;
}

function cancelAim() {
  if(drag){
    const old=drag;
    drag=null;
    angle=old.angle;
    if(canvas.hasPointerCapture(old.id)) canvas.releasePointerCapture(old.id);
  }
  charging=false;
  delete canvas.dataset.aiming;
  setPower(0);
  $('club').disabled=phase!=='ready';
}

function shoot(direction) {
  if(phase!=='ready'||power<.035){
    setPower(0);
    updatePanel();
    return;
  }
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
  swing={club,direction,age:0,contact:putt?.16:.25,end:putt?.44:.84,power};
  shot=makeShot(hole,club,state,direction,power);
  shotYardage=estimateShot(club,shot);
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

function drawGolfer() {
  const finishing=swing&&(swing.age<swing.end||phase!=='ready');
  const position=finishing?origin:state;
  const club=finishing?swing.club:clubs[clubIndex];
  const direction=finishing?swing.direction:angle;
  const ballGround=ground(hole,position.x,position.z);
  const golferScale=golfer.root.scale.x;
  const bodyGround=ground(hole,
    position.x+(Math.sin(direction)*.84-Math.cos(direction)*.27)*golferScale,
    position.z-(Math.cos(direction)*.84+Math.sin(direction)*.27)*golferScale);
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
  golfer.pose({
    x:position.x,y:bodyGround,z:position.z,direction,club,sweep,
    ballHeight:(ballGround-bodyGround+visibleBallRadius)/golferScale,
    ballRadius:visibleBallRadius/golferScale,
  });
}

function finishShot(note) {
  stopGroundPhysics();
  cup.reset();
  phase='ready';
  saveScorecard();
  clearTrail();
  clubIndex=suggestedClub(hole,state.x,state.z);
  aimAt(...hole.cup);
  stopOrbit();
  orbitYaw=0;
  cameraDirty=true;
  if(cameraMode==='follow')snapCamera=true;
  setPower(0);
  updatePanel();
  $('message').textContent=treeNotice?treeNotice+' '+note:note;
  treeNotice='';
  deflected=null;
}

function finishHole() {
  stopGroundPhysics();
  phase='holed';
  saveScorecard(true);
  shotAudio.play('cup');
  updatePanel();
  if(practicePutting){
    $('message').textContent='Putt made. Restart to try again.';
    return;
  }
  $('message').textContent=strokes===1?'Hole in one!':scoreText(strokes-hole.par)+' on this hole.';
  $('view-scorecard').focus({preventScroll:true});
}

function checkHazard() {
  const lie=surface(hole,state.x,state.z);
  if(lie!=='water'&&lie!=='out') return false;
  if(lie==='water')shotAudio.play('splash');
  state.x=origin.x;
  state.z=origin.z;
  state.vx=state.vz=0;
  strokes++;
  snapCamera=true;
  finishShot(lie==='water'?'Water. One penalty stroke. Replay from your last lie.':'Out of bounds. One penalty stroke. Replay from your last lie.');
  return true;
}

function pointRay(event) {
  const rect=canvas.getBoundingClientRect();
  ray.setFromCamera(new THREE.Vector2((event.clientX-rect.left)/rect.width*2-1,1-(event.clientY-rect.top)/rect.height*2),camera);
}

function markerHit(event,rect) {
  if(!mapTarget)return false;
  for(const height of [.027,.122,.219]){
    const projected=courseMark.position.clone();
    projected.y+=height;
    projected.project(camera);
    const x=rect.left+(projected.x+1)*rect.width/2;
    const y=rect.top+(1-projected.y)*rect.height/2;
    if(Math.abs(projected.z)<1&&Math.hypot(event.clientX-x,event.clientY-y)<(event.pointerType==='touch'?29:19))return true;
  }
  return false;
}

function markerPoint(event) {
  pointRay(event);
  const hit=ray.intersectObjects([terrainMesh,cupFloor],false)[0];
  return hit?[hit.point.x,hit.point.z]:null;
}

function stopMarkerDrag(revert=false) {
  if(!markerDrag)return;
  const previous=markerDrag;
  markerDrag=null;
  delete canvas.dataset.movingMarker;
  if(revert)setMapTarget(previous.original);
  if(canvas.hasPointerCapture(previous.id))canvas.releasePointerCapture(previous.id);
}

function moveMarker(event) {
  if(!markerDrag.moved&&Math.hypot(event.clientX-markerDrag.x,event.clientY-markerDrag.y)<5)return;
  markerDrag.moved=true;
  if(!markerDrag.movable)return;
  const point=markerPoint(event);
  if(!point)return;
  setMapTarget(point);
}

function stopOrbit() {
  if(!orbitDrag)return;
  const {id}=orbitDrag;
  orbitDrag=null;
  delete canvas.dataset.orbiting;
  if(canvas.hasPointerCapture(id))canvas.releasePointerCapture(id);
}

canvas.addEventListener('pointerdown',event=>{
  if(event.button===2){
    if(overheadView()||drag||charging||orbitDrag||markerDrag)return;
    event.preventDefault();
    canvas.focus({preventScroll:true});
    canvas.setPointerCapture(event.pointerId);
    orbitDrag={id:event.pointerId,x:event.clientX};
    canvas.dataset.orbiting='';
    return;
  }
  if(phase!=='ready'||drag||charging||orbitDrag||markerDrag||event.button!==0) return;
  const rect=canvas.getBoundingClientRect();
  const movable=markerHit(event,rect);
  if(movable){
    event.preventDefault();
    canvas.focus({preventScroll:true});
    canvas.setPointerCapture(event.pointerId);
    markerDrag={id:event.pointerId,x:event.clientX,y:event.clientY,movable,moved:false,original:mapTarget};
    if(movable)canvas.dataset.movingMarker='';
    return;
  }
  event.preventDefault();
  canvas.focus({preventScroll:true});
  canvas.setPointerCapture(event.pointerId);
  canvas.dataset.aiming='';
  drag={id:event.pointerId,x:event.clientX,y:event.clientY,angle,peak:0,peakX:event.clientX,peakY:event.clientY,forward:false};
  $('club').disabled=true;
});
canvas.addEventListener('contextmenu',event=>event.preventDefault());

function moveDrag(event) {
  if(!drag||event.pointerId!==drag.id) return;
  const pixels=Math.max(0,event.clientY-drag.y);
  const forward=drag.peakY-event.clientY;
  if(!drag.forward && drag.peak>=8 && forward>=Math.max(8,drag.peak*.12)) drag.forward=true;
  if(!drag.forward && pixels>drag.peak){
    drag.peak=pixels;
    drag.peakX=event.clientX;
    drag.peakY=event.clientY;
    setPower((pixels-3)/clamp(canvas.clientHeight*.19,61,112));
  }
}

canvas.addEventListener('pointermove',event=>{
  if(markerDrag?.id===event.pointerId){moveMarker(event);return;}
  if(orbitDrag?.id===event.pointerId){
    orbitYaw=THREE.MathUtils.euclideanModulo(orbitYaw-(event.clientX-orbitDrag.x)*.007+Math.PI,2*Math.PI)-Math.PI;
    orbitDrag.x=event.clientX;
    return;
  }
  moveDrag(event);
});
canvas.addEventListener('pointerup',event=>{
  if(markerDrag?.id===event.pointerId){
    moveMarker(event);
    if(!markerDrag.moved&&!markerDrag.movable){
      const point=markerPoint(event);
      if(point)setMapTarget(point);
    }
    stopMarkerDrag();
    return;
  }
  if(orbitDrag?.id===event.pointerId){stopOrbit();return;}
  if(!drag||event.pointerId!==drag.id) return;
  moveDrag(event);
  const swingX=event.clientX-drag.peakX, swingY=event.clientY-drag.peakY;
  const forward=-swingY;
  if(power<.035 || !drag.forward || forward<Math.max(12,drag.peak*.22) || swingY>=-8){
    if(drag.peak<5 && Math.hypot(event.clientX-drag.x,event.clientY-drag.y)<5){
      const point=markerPoint(event);
      if(point&&gap(state.x,state.z,point)>.015)setMapTarget(point);
    }
    cancelAim();
    $('message').textContent='Pull down on the course, then swipe up and release to hit.';
    return;
  }
  const direction=shotDirection()+clamp(Math.atan2(swingX,-swingY)*.35,-.28,.28);
  drag=null;
  delete canvas.dataset.aiming;
  shoot(direction);
});
function releasePointer(event) {
  if(markerDrag?.id===event.pointerId)stopMarkerDrag(event.type==='pointercancel');
  if(orbitDrag?.id===event.pointerId)stopOrbit();
  if(drag?.id===event.pointerId)cancelAim();
}
canvas.addEventListener('pointercancel',releasePointer);
canvas.addEventListener('lostpointercapture',releasePointer);
canvas.addEventListener('wheel',event=>{
  if(overheadView()||drag||charging||markerDrag||event.ctrlKey)return;
  event.preventDefault();
  const units=event.deltaMode===1?16:event.deltaMode===2?canvas.clientHeight:1;
  cameraZoom=clamp(cameraZoom*Math.exp(clamp(event.deltaY*units,-180,180)*.0026),.74,4.2);
},{passive:false});
canvas.addEventListener('keydown',event=>{
  if(!overheadView()&&!drag&&!charging&&!markerDrag&&(event.key==='+'||event.key==='='||event.key==='-')){
    event.preventDefault();
    cameraZoom=clamp(cameraZoom*(event.key==='-'?1.23:1/1.23),.74,4.2);
    return;
  }
  if(event.code==='Escape'){
    if(orbitDrag)stopOrbit();
    else if(markerDrag)stopMarkerDrag(true);
    else if(drag||charging)cancelAim();
    return;
  }
  if(phase!=='ready'||drag||orbitDrag||markerDrag||event.altKey||event.ctrlKey||event.metaKey)return;
  if(event.code==='ArrowLeft'||event.code==='ArrowRight'){
    event.preventDefault();
    angle+=(event.code==='ArrowLeft'?-1:1)*(event.shiftKey?.011:.062);
    if(!charging)viewHeading=angle;
  }
  if(event.code==='Space'){
    event.preventDefault();
    if(!event.repeat){
      charging=true;
      $('club').disabled=true;
      setPower(.044);
    }
  }
});
canvas.addEventListener('keyup',event=>{
  if(event.code!=='Space'||!charging) return;
  event.preventDefault();
  const direction=shotDirection();
  charging=false;
  shoot(direction);
});
canvas.addEventListener('blur',()=>{if(charging)cancelAim();});

function resize() {
  const w=canvas.clientWidth,h=canvas.clientHeight;
  if(!w||!h)return;
  renderer.setSize(w,h,false);
  cameraDirty=true;
}

function view(dt) {
  const aspect=canvas.clientWidth/canvas.clientHeight;
  if(cameraMode==='follow'){
    if((drag||charging||markerDrag)&&!cameraDirty)return;
    const lift=Math.max(0,ballMesh.position.y-ground(hole,state.x,state.z)-visibleBallRadius);
    const usingPutter=phase==='ready'?!clubs[clubIndex].flight:shot?.duration===0;
    const putting=usingPutter&&surface(hole,state.x,state.z)==='green';
    const tracking=!putting&&(phase==='flight'||phase==='rolling'||phase==='sinking');
    const headingX=Math.cos(viewHeading+orbitYaw),headingZ=Math.sin(viewHeading+orbitYaw);
    const back=(tracking?1.65:putting?.26:.40)*cameraZoom;
    const ahead=(tracking?.82:putting?.24:.54)*Math.sqrt(cameraZoom);
    const cameraX=state.x-headingX*back;
    const cameraZ=state.z-headingZ*back;
    const eyeHeight=(tracking?.65:putting?.135:.21)*cameraZoom;
    // Keep the same height at every bearing, even if one side of the ball is uphill.
    let orbitFloor=-Infinity;
    for(let i=0;i<16;i++){
      const bearing=i*Math.PI/8;
      orbitFloor=Math.max(orbitFloor,ground(hole,state.x+Math.cos(bearing)*back,state.z+Math.sin(bearing)*back));
    }
    const cameraY=Math.max(orbitFloor+.075,ground(hole,state.x,state.z)+eyeHeight+lift*.83);
    cameraPosition.set(cameraX,cameraY,cameraZ);
    cameraLook.set(state.x+headingX*ahead,ballMesh.position.y+(tracking?.09:putting?.022:.052),state.z+headingZ*ahead);
    const motion=1-Math.exp(-8*dt);
    if(snapCamera){
      camera.position.copy(cameraPosition);
      cameraTarget.copy(cameraLook);
    }else{
      camera.position.lerp(cameraPosition,motion);
      cameraTarget.lerp(cameraLook,motion);
    }
    camera.aspect=aspect;
    camera.fov=aspect<.83?58:49;
    camera.lookAt(cameraTarget);
    camera.updateProjectionMatrix();
    camera.updateMatrixWorld();
    cameraDirty=snapCamera=false;
    return;
  }
  const overhead=overheadView();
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
    else if(!drag&&!charging&&!markerDrag) cameraTarget.lerp(destination,1-Math.exp(-7*dt));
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

function drawWind() {
  const [windX,windZ]=hole.wind;
  const speed=Math.hypot(windX,windZ);
  const dx=windX/speed,dz=windZ/speed;
  for(let i=0;i<windCount;i++){
    const progress=(time*.23+i*.381966)%1;
    const travel=(progress-.5)*(3.2+speed*.97);
    const x=state.x+Math.sin(i*37.8)*3.2+dx*travel;
    const z=state.z-1.65+Math.cos(i*17.3)*5.4+dz*travel;
    const y=ground(hole,x,z)+.19+(i%6)*.17;
    const length=.24*Math.sin(progress*Math.PI);
    windVertices.set([x,y,z,x+dx*length,y,z+dz*length],i*6);
  }
  windGeometry.attributes.position.needsUpdate=true;
  screenWind.set(windX,0,windZ).applyQuaternion(cameraInverse.copy(camera.quaternion).invert());
  if(Math.hypot(screenWind.x,screenWind.y)>.02){
    $('course-wind-direction').style.transform='rotate('+Math.atan2(-screenWind.y,screenWind.x)+'rad)';
  }
}

function scoreText(toPar) {
  return toPar===0?'Even par':Math.abs(toPar)+(toPar<0?' under par':' over par');
}

function showResults() {
  if(matchScores){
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
    return;
  }
  const noun=strokes===1?' stroke':' strokes';
  $('total').textContent=strokes+noun+' · '+scoreText(strokes-hole.par);
  let best=strokes;
  try{
    const key=hole.number===7?'landing-spot-pampas-best':'landing-spot-best-'+hole.number;
    best=Math.min(Number(localStorage.getItem(key))||strokes,strokes);
    localStorage.setItem(key,String(best));
  }catch{ /* Browser storage is optional. */ }
  $('best').textContent='Best on this device: '+best+(best===1?' stroke':' strokes');
  $('results').showModal();
}

function treeContact(hit,from,to,vx,vy,vz) {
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
  const ax=shot.driftX*windRate,az=shot.driftZ*windRate;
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
  const hit=contactTime>0?firstTreeHit(treeMeshes.collisionTrees,from,end,ballRadius,canopiesHit):null;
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
  sampleTrail({...end,y:end.y-ballRadius});
  return {height:end.y};
}

function advance(dt) {
  shotAge+=dt;
  if(groundPhysicsRunning){
    accumulated+=dt;
    while(accumulated>=step&&groundPhysicsRunning){
      accumulated-=step;
      const result=groundPhysics.advance(state);
      if(groundPhysics.trunkHit&&!treeNotice)treeNotice='The ball bounced off a trunk.';
      if(groundPhysics.canopyHit&&!treeNotice)treeNotice='The canopy slowed the ball.';
      if(result==='landed'){
        phase='rolling';
        const lie=surface(hole,state.x,state.z);
        shotAudio.play(lie==='sand'?'sand':'land');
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
    if(phase==='flight'){
      const point=groundPhysics.pose;
      sampleTrail({x:point.x,y:point.y-visibleBallRadius,z:point.z});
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
      return ground(hole,...hole.cup)+ballRadius;
    }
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
    phase='rolling';
    accumulated=0;
    return;
  }
  if(phase==='rolling'){
    accumulated+=dt;
    while(accumulated>=step&&phase==='rolling'){
      accumulated-=step;
      const from={x:state.x,y:ground(hole,state.x,state.z)+ballRadius,z:state.z};
      if(cup.active){
        state.x+=state.vx*step;
        state.z+=state.vz*step;
      }else roll(hole,state,step);
      const to={x:state.x,y:ground(hole,state.x,state.z)+ballRadius,z:state.z};
      const hit=firstTreeHit(treeMeshes.collisionTrees,from,to,ballRadius,canopiesHit);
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

function frame(now) {
  const dt=Math.min(.070,(now-(previousTime??now))/1000);
  previousTime=now;
  time+=dt;
  if(charging)setPower(power+dt*.63);
  const xBefore=state.x,zBefore=state.z;
  const wasRolling=phase==='rolling';
  const wasUsingGroundPhysics=groundPhysicsRunning;
  let height;
  let elapsed=advanceSwing(dt);
  while(phase==='flight'&&!groundPhysicsRunning&&elapsed>step){
    height=advance(step);
    elapsed-=step;
  }
  if(elapsed>0&&(phase==='flight'||phase==='rolling'||phase==='sinking'))height=advance(elapsed);
  height??=ground(hole,state.x,state.z)+ballRadius;
  if(groundPhysicsRunning||wasUsingGroundPhysics){
    const {x,y,z,w}=groundPhysics.rotation;
    ballMesh.quaternion.set(x,y,z,w);
  }else if(wasRolling){
    const dx=state.x-xBefore,dz=state.z-zBefore;
    const traveled=Math.hypot(dx,dz);
    if(traveled>0&&traveled<.4)ballMesh.rotateOnWorldAxis(rollAxis.set(dz,0,-dx).normalize(),traveled/visibleBallRadius);
  }
  ballMesh.position.set(state.x,height+visibleBallRadius-ballRadius,state.z);
  shadow.position.set(state.x,ground(hole,state.x,state.z)+ballRadius*.4,state.z);
  ballMesh.visible=phase!=='holed';
  shadow.visible=phase!=='holed'&&cup.drop<ballRadius*.15
    &&(!groundPhysicsRunning||ballMesh.position.y>=ground(hole,state.x,state.z)+visibleBallRadius-.001);
  flag.rotation.y=Math.sin(time*2.4)*.13;
  const direction=shotDirection();
  view(dt);
  grass.update(state.x,state.z,cameraMode==='follow'&&phase!=='flight');
  clearTreeSightline();
  const onGreen=surface(hole,state.x,state.z)==='green';
  const pinDistance=pinDistanceText(onGreen);
  updatePinIndicator(pinDistance,onGreen);
  drawGolfer();
  drawWind();
  paintAim(direction,dt);
  drawMap(pinDistance,onGreen);
  showShotDistance(direction);
  renderer.render(scene,camera);
  requestAnimationFrame(frame);
}

try{
  renderer=new THREE.WebGLRenderer({canvas,antialias:true});
  renderer.setPixelRatio(Math.min(devicePixelRatio,1.6));
  renderer.toneMapping=THREE.NeutralToneMapping;
  renderer.toneMappingExposure=.92;
  renderer.shadowMap.enabled=true;
  renderer.shadowMap.type=THREE.PCFShadowMap;
  renderer.shadowMap.autoUpdate=false;
  renderer.shadowMap.needsUpdate=true;
  await Promise.all([makeGroundMaterial(),rapierReady]);
  grass=makeGrass(matchMedia('(max-width: 650px)').matches);
  scene.add(grass.group);
  addSky();
  const backdropHeight=Math.min(-1.2,lowestTerrainHeight-.25);
  const backdrop=mesh(scene,new THREE.PlaneGeometry(250,250),material('#7a8a67'),0,backdropHeight,0);
  backdrop.rotation.x=-Math.PI/2;
  const holePicker=$('select-hole');
  for(const {number,name} of frontNine)holePicker.append(new Option(number+' · '+name,number));
  holePicker.value=String(hole.number);
  holePicker.addEventListener('change',()=>{
    location.assign(roundUrl(options,{number:Number(holePicker.value)}));
  });
  $('hole-picker').addEventListener('submit',event=>{
    event.preventDefault();
    location.assign(roundUrl(options,{number:Number(holePicker.value)}));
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
    clubOptions.get(club.group).append(new Option(club.name+(club.carry?' · '+club.carry+' yd carry':''),i));
  }
  $('club').addEventListener('change',()=>{clubIndex=Number($('club').value);updatePanel();});
  $('restart').addEventListener('click',()=>restartHole());
  if(!matchScores)$('play-again').addEventListener('click',()=>restartHole());
  $('view-scorecard').addEventListener('click',showScorecard);
  $('center-camera').addEventListener('click',()=>{
    orbitYaw=0;
    cameraDirty=snapCamera=true;
  });
  const updateSound=()=>{
    $('sound').textContent=shotAudio.enabled?'Sound on':'Sound off';
    $('sound').setAttribute('aria-pressed',String(shotAudio.enabled));
  };
  $('sound').addEventListener('click',()=>{shotAudio.toggle();updateSound();});
  updateSound();
  $('map-control').addEventListener('click',measureMap);
  $('map-control').addEventListener('keydown',event=>{if(event.key==='Escape')setMapTarget(null);});
  $('green-contours').addEventListener('click',()=>{
    const next=!contourOverlay.value;
    contourOverlay.value=next;
    $('green-contours').setAttribute('aria-pressed',String(next));
    mapViews.green.image=null;
    if(mapView==='green')buildMap(mapViews.green);
  });
  document.addEventListener('keydown',event=>{
    if(event.key.toLowerCase()!=='v'||event.repeat||event.altKey||event.ctrlKey||event.metaKey||(event.target instanceof Element&&event.target.closest('input,select,textarea,[contenteditable="true"],dialog[open]')))return;
    event.preventDefault();
    $('green-contours').click();
  });
  new ResizeObserver(resize).observe(canvas);
  restartHole({restore:true});
  resize();
  requestAnimationFrame(frame);
}catch(error){
  console.error(error);
  $('graphics-error').hidden=false;
  for(const id of ['restart','view-scorecard','center-camera','club','map-control','green-contours','sound']) $(id).disabled=true;
}
