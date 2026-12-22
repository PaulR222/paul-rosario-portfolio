import * as THREE from './vendor/three.module.min.js';
import {ground,metresPerUnit,fairwayX} from './course-model.mjs';
import {cutCup} from './cup-geometry.mjs';

export const ballRadius=.04267/2/metresPerUnit;
export const visibleBallRadius=ballRadius*2;
// Match the regulation cup-to-ball ratio at the displayed ball size.
export const cupOpening=visibleBallRadius*(.10795/.04267);
export const cupDepth=.1016/metresPerUnit;

export function terrainShape(hole){
  const geometry=new THREE.PlaneGeometry(hole.width,hole.length,hole.elevationWidth-1,hole.elevationHeight-1);
  geometry.rotateX(-Math.PI/2);
  const points=geometry.getAttribute('position');
  for(let i=0;i<points.count;i++){
    const x=points.getX(i),z=points.getZ(i);
    points.setY(i,ground(hole,x,z));
  }
  const {liner,floorY,segments}=cutCup(geometry,hole.cup,cupOpening,cupDepth,(x,z)=>ground(hole,x,z));
  return {geometry,liner,floorY,segments};
}

export function treeShapes(hole,renderCrown){
  // The exported Azalea grove covers the tee and the middle of its launch lane.
  // Filter once before building both instanced trees and colliders.
  const places=hole.number!==13?hole.trees:hole.trees.filter(([x,z,scale])=>{
    const ahead=hole.tee[1]-z;
    if(ahead<-.6||ahead>6)return true;
    return Math.abs(x-fairwayX(hole,z))>.54*scale+.32+Math.max(0,ahead)*.13;
  });
  const transform=new THREE.Object3D();
  return places.map(([x,z,scale],i)=>{
    const y=ground(hole,x,z);
    const tree={index:i,x,y,z,scale,crowns:[]};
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
      renderCrown?.(transform,i,n);
    }
    return tree;
  });
}
