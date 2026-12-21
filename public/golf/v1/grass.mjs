import * as THREE from './vendor/three.module.min.js';
import { hole, ground, surface, metresPerUnit } from './course.mjs';

// Blade height and clump width in metres, then coverage and tint.
const grassTypes={
  tee:[.027,.082,.81,'#799950','#a1b373'],
  fairway:[.044,.105,.91,'#77974b','#aabb68'],
  firstCut:[.083,.129,.94,'#618743','#92a955'],
  rough:[.151,.153,.96,'#51763c','#859e50'],
  tallRough:[.269,.179,.97,'#426439','#83964e'],
};
const tileSize=.76;

function bladeGeometry() {
  const points=[],indices=[],colors=[];
  for(let i=0;i<4;i++){
    const angle=i*2.4,dx=Math.cos(angle),dz=Math.sin(angle);
    const x=dx*.25,z=dz*.25;
    const base=points.length/3;
    points.push(
      x-dz*.093,0,z+dx*.093, x+dz*.093,0,z-dx*.093,
      x+dx*.12-dz*.052,.54,z+dz*.12+dx*.052,
      x+dx*.12+dz*.052,.54,z+dz*.12-dx*.052,
      x+dx*.44,1-i*.09,z+dz*.44,
    );
    indices.push(base,base+1,base+2,base+1,base+3,base+2,base+2,base+3,base+4);
    for(const light of [.43,.48,.77,.83,1])colors.push(light,light,light);
  }
  const geometry=new THREE.BufferGeometry();
  geometry.setAttribute('position',new THREE.Float32BufferAttribute(points,3));
  geometry.setAttribute('color',new THREE.Float32BufferAttribute(colors,3));
  geometry.setIndex(indices);
  geometry.computeVertexNormals();
  return geometry;
}

export function makeGrass(compact) {
  const group=new THREE.Group();
  const geometry=bladeGeometry();
  const material=new THREE.MeshStandardMaterial({side:THREE.DoubleSide,vertexColors:true,roughness:.97});
  // A broad upward normal keeps thin blades lit on both faces.
  material.onBeforeCompile=shader=>{
    shader.vertexShader=shader.vertexShader.replace('#include <beginnormal_vertex>',`
      #include <beginnormal_vertex>
      objectNormal=vec3(objectNormal.x*.24,1.0,objectNormal.z*.24);
    `);
    shader.fragmentShader=shader.fragmentShader.replace('#include <normal_fragment_begin>',
      THREE.ShaderChunk.normal_fragment_begin.replace('normal *= faceDirection;', ''));
  };
  const types=Object.fromEntries(Object.entries(grassTypes).map(([lie,[height,width,density,base,tip]])=>[
    lie,{height:height/metresPerUnit,width:width/metresPerUnit,density,base:new THREE.Color(base),tip:new THREE.Color(tip)},
  ]));
  const fullCells=compact?30:40;
  let cells=fullCells;
  const slots=Array.from({length:9},()=>{
    const mesh=new THREE.InstancedMesh(geometry,material,fullCells*fullCells);
    mesh.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
    mesh.count=0;
    mesh.receiveShadow=true;
    group.add(mesh);
    return {mesh,x:Infinity,z:Infinity};
  });
  const transform=new THREE.Object3D(),color=new THREE.Color();
  let anchorX,anchorZ;

  function populate(slot,tileX,tileZ) {
    const {mesh}=slot;
    slot.x=tileX;
    slot.z=tileZ;
    let seed=(Math.imul(tileX,73856093)^Math.imul(tileZ,19349663)^53557)>>>0;
    const random=()=>((seed=(Math.imul(seed,1664525)+1013904223)>>>0)/4294967296);
    const spacing=tileSize/cells;
    let count=0;
    for(let row=0;row<cells;row++){
      for(let col=0;col<cells;col++){
        const x=tileX*tileSize+(col+.09+random()*.82)*spacing;
        const z=tileZ*tileSize+(row+.09+random()*.82)*spacing;
        const style=types[surface(hole,x,z)];
        if(!style||random()>style.density)continue;
        transform.position.set(x,ground(hole,x,z)-.00035,z);
        transform.rotation.y=random()*Math.PI*2;
        const width=style.width*(.72+random()*.66);
        transform.scale.set(width,style.height*(.56+random()*.85),width);
        transform.updateMatrix();
        mesh.setMatrixAt(count,transform.matrix);
        color.copy(style.base).lerp(style.tip,random()**1.7);
        mesh.setColorAt(count++,color);
      }
    }
    mesh.count=count;
    mesh.instanceMatrix.needsUpdate=true;
    if(mesh.instanceColor)mesh.instanceColor.needsUpdate=true;
    mesh.computeBoundingSphere();
  }

  function update(x,z,visible) {
    group.visible=visible;
    if(!visible)return;
    const tileX=Math.floor(x/tileSize),tileZ=Math.floor(z/tileSize);
    if(tileX===anchorX&&tileZ===anchorZ)return;
    anchorX=tileX;
    anchorZ=tileZ;
    const available=slots.filter(slot=>Math.abs(slot.x-tileX)>1||Math.abs(slot.z-tileZ)>1);
    for(let row=tileZ-1;row<=tileZ+1;row++){
      for(let col=tileX-1;col<=tileX+1;col++){
        if(!slots.some(slot=>slot.x===col&&slot.z===row))populate(available.pop(),col,row);
      }
    }
  }

  return {group,update,setDensity(density){
    const next=Math.max(1,Math.round(fullCells*Math.sqrt(density)));
    if(next===cells)return;
    cells=next;
    anchorX=anchorZ=undefined;
    for(const slot of slots)slot.x=slot.z=Infinity;
  }};
}
