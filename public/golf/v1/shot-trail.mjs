import * as THREE from './vendor/three.module.min.js';

const capacity=180;

export function createShotTrail(){
  const points=new THREE.BufferAttribute(new Float32Array(capacity*3),3).setUsage(THREE.DynamicDrawUsage);
  const path=new THREE.BufferGeometry().setAttribute('position',points);
  const line=new THREE.Line(path,new THREE.LineBasicMaterial({color:'#fff',transparent:true,opacity:.72}));
  line.frustumCulled=false;

  // WebGL lines are only one device pixel wide. Reinforce just the iron
  // bounce and rollout with a camera-facing strip sharing the same samples.
  const edges=new THREE.BufferAttribute(new Float32Array(capacity*6),3).setUsage(THREE.DynamicDrawUsage);
  const strip=new THREE.BufferGeometry().setAttribute('position',edges);
  const indices=[];
  for(let i=0;i<2*(capacity-1);i+=2)indices.push(i,i+1,i+2,i+2,i+1,i+3);
  strip.setIndex(indices);
  const roll=new THREE.Mesh(strip,new THREE.MeshBasicMaterial({
    color:'#fff',transparent:true,opacity:.85,side:THREE.DoubleSide,depthWrite:false,
  }));
  roll.material.forceSinglePass=true;
  roll.frustumCulled=false;
  line.add(roll);
  const center=new THREE.Vector3(),next=new THREE.Vector3(),side=new THREE.Vector3();
  const eye=new THREE.Vector3(),forward=new THREE.Vector3();

  let count,nextSample,firstGround;
  function clear(){
    count=nextSample=0;
    firstGround=-1;
    path.setDrawRange(0,0);
    strip.setDrawRange(0,0);
    roll.visible=false;
  }
  clear();

  function sample(point,age,phase,club,landedOnce=false){
    const iron=club?.group==='Irons';
    if(phase!=='flight'&&!(phase==='rolling'&&(iron||club?.label==='DR')))return;
    // Classic physics stays in flight during hops. Rapier and replay switch to rolling.
    if(iron&&(phase==='rolling'||landedOnce)&&firstGround<0)firstGround=Math.max(0,count-1);
    // Keep one live endpoint on the ball even between samples and when
    // the oldest point has to be recycled during a long roll.
    if(age>=nextSample){
      nextSample=age+.044;
      if(count===capacity-1){
        points.array.copyWithin(0,3);
        count--;
        if(firstGround>0)firstGround--;
      }
      point.toArray(points.array,count*3);
      count++;
    }
    point.toArray(points.array,count*3);
    points.needsUpdate=true;
    path.setDrawRange(0,count+1);
  }

  function faceCamera(camera,height){
    if(firstGround<0||!height)return;
    camera.getWorldDirection(forward);
    // Half-width in world units for a two CSS pixel stroke at unit depth.
    const scale=2/(height*camera.projectionMatrix.elements[5]);
    let pairs=0;
    center.fromBufferAttribute(points,firstGround);
    for(let i=firstGround+1;i<=count;i++){
      next.fromBufferAttribute(points,i);
      if(next.equals(center))continue;
      if(camera.isPerspectiveCamera)eye.subVectors(center,camera.position);
      else eye.copy(forward);
      const width=scale*eye.dot(forward);
      side.subVectors(next,center).cross(eye).normalize().multiplyScalar(width);
      writePair(center,pairs++);
      center.copy(next);
    }
    if(pairs)writePair(center,pairs++);
    edges.needsUpdate=true;
    strip.setDrawRange(0,Math.max(0,pairs-1)*6);
    roll.visible=pairs>1;
  }

  function writePair({x,y,z},i){
    edges.setXYZ(2*i,x-side.x,y-side.y,z-side.z);
    edges.setXYZ(2*i+1,x+side.x,y+side.y,z+side.z);
  }

  return {line,clear,sample,faceCamera};
}
