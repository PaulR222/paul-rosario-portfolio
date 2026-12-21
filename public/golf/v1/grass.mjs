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
// A 3x3 pool guarantees one full tile of coverage in every direction.
const nearSize=.90, midSize=3.65;

function bladeGeometry(mid) {
  const points=[],indices=[],colors=[];
  for(let i=0;i<(mid?3:4);i++){
    const angle=i*2.4,dx=Math.cos(angle),dz=Math.sin(angle);
    const x=dx*.25,z=dz*.25;
    const base=points.length/3;
    if(mid){
      // Three silhouettes per tuft instead of twelve close-up triangles.
      points.push(x-dz*.19,0,z+dx*.19, x+dz*.19,0,z-dx*.19, x+dx*.34,1-i*.14,z+dz*.34);
      indices.push(base,base+1,base+2);
      colors.push(.52,.52,.52,.6,.6,.6,1,1,1);
      continue;
    }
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
  const breeze={value:0};
  const still=globalThis.matchMedia?.('(prefers-reduced-motion: reduce)').matches;
  const near=makeLayer(group,compact,false,breeze);
  const mid=makeLayer(group,compact,true,breeze);
  return {group,
    update(x,z,visible,altitude=0,now=0){
      breeze.value=still?0:now*.001;
      group.visible=visible&&altitude<1.35;
      if(!group.visible)return;
      near.update(x,z,altitude);
      mid.update(x,z,altitude);
    },
    setDensity(density){
      near.setDensity(density);
      mid.setDensity(density);
    },
  };
}

function makeLayer(group,compact,mid,breeze){
  const tileSize=mid?midSize:nearSize;
  const fadeEnd=tileSize-.02;
  const geometry=bladeGeometry(mid);
  const material=new THREE.MeshStandardMaterial({side:THREE.DoubleSide,vertexColors:true,roughness:.97});
  const focus=new THREE.Vector2();
  const heightFade={value:1};
  // A broad upward normal keeps thin blades lit on both faces.
  material.onBeforeCompile=shader=>{
    shader.uniforms.breeze=breeze;
    shader.uniforms.grassBand={value:new THREE.Vector3(mid?2.1:.10,fadeEnd*fadeEnd,mid?1:0)};
    shader.uniforms.grassFocus={value:focus};
    shader.uniforms.grassHeightFade=heightFade;
    // Collapse each clump at its root before its tile is recycled. Opaque
    // geometry keeps depth writes and avoids transparent sorting or dithering.
    shader.vertexShader='uniform float breeze; uniform vec3 grassBand; uniform vec2 grassFocus; uniform float grassHeightFade;\n'+shader.vertexShader.replace('#include <begin_vertex>',`
      #include <begin_vertex>
      vec2 grassDelta=instanceMatrix[3].xz-grassFocus;
      float d2=dot(grassDelta,grassDelta);
      float grassFade=1.0-smoothstep(grassBand.x,grassBand.y,d2);
      grassFade*=mix(1.0,smoothstep(.18,.78,d2),grassBand.z);
      // Only the tips of longer blades move. This is purely cosmetic.
      if(breeze>0. && instanceMatrix[1].y>.006){
        float wave=sin(breeze*1.55+dot(instanceMatrix[3].xz,vec2(6.,3.)));
        transformed.x+=wave*.065*position.y*position.y;
      }
      transformed*=grassFade*grassHeightFade;
    `).replace('#include <beginnormal_vertex>',`
      #include <beginnormal_vertex>
      objectNormal=vec3(objectNormal.x*.24,1.0,objectNormal.z*.24);
    `);
    shader.fragmentShader=shader.fragmentShader.replace('#include <normal_fragment_begin>',
      THREE.ShaderChunk.normal_fragment_begin.replace('normal *= faceDirection;', ''));
  };
  const types=Object.fromEntries(Object.entries(grassTypes).map(([lie,[height,width,density,base,tip]])=>[
    lie,{height:height/metresPerUnit,width:width/metresPerUnit,density,base:new THREE.Color(base),tip:new THREE.Color(tip)},
  ]));
  const fullCells=mid?(compact?24:37):(compact?30:40);
  const capacity=fullCells*fullCells;
  let budget=capacity;
  const slots=Array.from({length:9},()=>{
    const mesh=new THREE.InstancedMesh(geometry,material,fullCells*fullCells);
    mesh.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
    mesh.count=0;
    mesh.boundingSphere=new THREE.Sphere();
    mesh.receiveShadow=true;
    group.add(mesh);
    return {mesh,x:Infinity,z:Infinity};
  });
  const transform=new THREE.Matrix4(),color=new THREE.Color();
  let anchorX,anchorZ;

  function populate(slot,tileX,tileZ) {
    const {mesh}=slot;
    slot.x=tileX;
    slot.z=tileZ;
    let seed=(Math.imul(tileX,73856093)^Math.imul(tileZ,19349663)^53557)>>>0;
    const random=()=>((seed=(Math.imul(seed,1664525)+1013904223)>>>0)/4294967296);
    const spacing=tileSize/fullCells;
    let count=0,low=Infinity,high=-Infinity;
    // Visit the same scattered cells first at every quality level. 617 is
    // coprime to both grid capacities, so the sequence never repeats a cell.
    for(let i=0;i<budget;i++){
      const cell=i*617%capacity;
      const x=tileX*tileSize+(cell%fullCells+.09+random()*.82)*spacing;
      const z=tileZ*tileSize+(Math.floor(cell/fullCells)+.09+random()*.82)*spacing;
      const lie=surface(hole,x,z);
      const style=types[lie];
      if(!style||random()>style.density)continue;
      const y=ground(hole,x,z)-.00035;
      low=Math.min(low,y);
      high=Math.max(high,y+style.height*1.5);
      const yaw=random()*Math.PI*2;
      const width=style.width*(.83+random()*.78)*(mid?2.25:1);
      const height=style.height*(.56+random()*.85);
      // Combine yaw, scale and translation without a quaternion per clump.
      const c=Math.cos(yaw)*width,s=Math.sin(yaw)*width;
      transform.set(c,0,s,x, 0,height,0,y, -s,0,c,z, 0,0,0,1);
      mesh.setMatrixAt(count,transform);
      color.copy(style.base).lerp(style.tip,random()**1.7);
      mesh.setColorAt(count++,color);
    }
    mesh.count=count;
    mesh.instanceMatrix.needsUpdate=true;
    if(mesh.instanceColor)mesh.instanceColor.needsUpdate=true;
    // Bound the tile directly instead of walking every instance twice.
    const sphere=mesh.boundingSphere;
    if(!count){sphere.makeEmpty();return;}
    sphere.center.set((tileX+.5)*tileSize,(low+high)/2,(tileZ+.5)*tileSize);
    sphere.radius=Math.hypot(tileSize*Math.SQRT1_2+.04,(high-low)/2);
  }

  function update(x,z,altitude) {
    focus.set(x,z);
    heightFade.value=1-THREE.MathUtils.smoothstep(altitude,.32,1.35);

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

  return {update,setDensity(density){
    const next=Math.max(1,Math.round(capacity*Math.min(1,density)));
    if(next===budget)return;
    budget=next;
    anchorX=anchorZ=undefined;
    for(const slot of slots)slot.x=slot.z=Infinity;
  }};
}
