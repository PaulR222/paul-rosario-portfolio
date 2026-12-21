import * as THREE from './vendor/three.module.min.js';

// Repack only when a tree changes bands or the camera hides a hazard.
// Share the original cluster transforms to keep the silhouettes and hit volumes aligned.
export function treeDetail(course,trunks,crown,trees){
  const matrices=crown.instanceMatrix.array.slice(),colors=crown.instanceColor.array.slice();
  const middle=new THREE.InstancedMesh(new THREE.IcosahedronGeometry(1,0),crown.material,crown.count);
  const low=middle.geometry;
  const colorsByHeight=[];
  for(let i=0;i<low.attributes.position.count;i++){
    const v=.87+.26*low.attributes.position.getY(i);
    colorsByHeight.push(v,v,v);
  }
  low.setAttribute("color",new THREE.Float32BufferAttribute(colorsByHeight,3));
  const far=new THREE.InstancedMesh(middle.geometry,crown.material,trees.length);
  const bands=[crown,middle,far];
  const proxy=new THREE.Matrix4();
  const tint=new THREE.Color();
  for(const mesh of bands){
    mesh.castShadow=mesh.receiveShadow=true;
    mesh.frustumCulled=false;
    mesh.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
    mesh.instanceColor=new THREE.InstancedBufferAttribute(new Float32Array(mesh.count*3),3).setUsage(THREE.DynamicDrawUsage);
    mesh.count=0;
  }
  course.add(middle,far);
  const hiddenTrunks=trees.map(()=>false),hiddenCrowns=trees.map(()=>false);
  const original=trunks.instanceMatrix.array.slice();
  let dirty=true,px=Infinity,pz=Infinity;
  function visibility(i,hideTrunk,hideCrown){
    if(hiddenTrunks[i]!==hideTrunk){
      hiddenTrunks[i]=hideTrunk;
      const start=i*16;
      if(hideTrunk)trunks.instanceMatrix.array.fill(0,start,start+15);
      else trunks.instanceMatrix.array.set(original.subarray(start,start+16),start);
      trunks.instanceMatrix.needsUpdate=true;
    }
    if(hiddenCrowns[i]!==hideCrown){hiddenCrowns[i]=hideCrown;dirty=true;}
  }
  function update(x=px,z=pz){
    if(!dirty&&(px-x)**2+(pz-z)**2<.25)return;
    px=x;pz=z;
    for(const tree of trees){
      const d=(tree.x-x)**2+(tree.z-z)**2;
      const band=d<36?0:d<576?1:2;
      if(tree.band!==band){tree.band=band;dirty=true;}
    }
    if(!dirty)return;
    dirty=false;
    for(const mesh of bands)mesh.count=0;
    for(const tree of trees){
      const {index:i,scale:s,band}=tree;
      if(hiddenCrowns[i])continue;
      const mesh=bands[band],start=mesh.count;
      if(band===2){
        proxy.makeScale(.47*s,.52*s,.47*s).setPosition(tree.x,tree.y+1.32*s,tree.z);
        mesh.setMatrixAt(start,proxy);
        mesh.setColorAt(start,tint.fromArray(colors,i*21));
        mesh.count++;
      }else{
        mesh.instanceMatrix.array.set(matrices.subarray(i*112,i*112+112),start*16);
        mesh.instanceColor.array.set(colors.subarray(i*21,i*21+21),start*3);
        mesh.count+=7;
      }
    }
    for(const mesh of bands){
      if(!mesh.count)continue;
      for(const attr of [mesh.instanceMatrix,mesh.instanceColor]){
        attr.clearUpdateRanges();
        attr.addUpdateRange(0,mesh.count*attr.itemSize);
        attr.needsUpdate=true;
      }
    }
  }
  return {trunks,crown,bands,hiddenTrunks,hiddenCrowns,collisionTrees:trees,visibility,update};
}
