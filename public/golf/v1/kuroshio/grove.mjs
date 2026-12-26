import * as T from '../vendor/three.module.min.js';
import {hole} from '../course.mjs';
import {air} from '../alpine/light.mjs';
import {Batch,TAU,tint} from './geometry.mjs';
import {blackPines,variants,seedRandom} from './pines.mjs';

const {sin,cos}=Math;
function pine({height,lean,crowns},kind,bloom,distant){
  const wood=new Batch(),needles=new Batch(),random=seedRandom(521+kind);
  const bark=tint('#4d352c'),shaded=tint('#362b29');
  const starts=[[0,-.035,0],[.004,.32*height,0],[-.015,.53*height,.024],[lean*.67,.81*height,0],[lean,height,0]];
  starts.slice(1).forEach((p,j)=>wood.pole(starts[j],p,.03-.0058*j,.024-.0058*j,bark,distant?4:7));
  if(!distant)for(let i=0;i<5;i++){
    const a=i*1.257;
    wood.pole([.09*cos(a),-.008,.09*sin(a)],[0,.11,0],.013,.022,shaded,4);
  }
  // Jagged pads of needles grow along each of the branches.
  for(const [i,crown] of crowns.entries()){
    const {x,y,z,rx,ry,rz}=crown;
    const base=starts[i<3?1:i<6?2:3];
    const bend=[x*.58,y-.135,z*.58];
    if(distant)wood.pole(base,[x,y,z],.014,.008,bark,3);
    else{
      wood.pole(base,bend,.015,.009,bark,5);
      wood.pole(bend,[x,y,z],.01,.006,shaded,5);
    }
    const color=bloom?tint(['#ff9aad','#ffb5be','#ffd7d3'][i%3],.75+random()*.5):
      tint(['#415f37','#365b46','#526e3e'][kind],.78+random()*.4+i*.03);
    if(distant){
      needles.bands([[-.71,.5],[0,1.071],[.77,.64]].map(([h,r])=>
        Array.from({length:6},(_,j)=>{
          const t=j*TAU/6+i;
          const size=r*(.91+.18*random());
          return [x+rx*size*cos(t),y+ry*h,z+rz*size*sin(t)];
        })),row=>tint(color,[.48,.88,1.38][row]),true);
      continue;
    }
    for(let j=0;j<5;j++){
      const a=j*TAU/4+i*.85;
      const extent=(j===4?.72:.57)*(bloom?1.14:1);
      const cx=x+(j===4?0:.48*rx*cos(a)),cz=z+(j===4?0:.48*rz*sin(a));
      const cy=y+(j===4?.26:-.13)*ry+ry*(random()-.5)*.3;
      const rows=[[-.84,.33],[-.20,1],[.55,.75],[1,.19]].map(([h,r])=>
        Array.from({length:8},(_,k)=>{
          const t=k*TAU/8+.31*j;
          const length=extent*r*(.78+.44*random());
          return [cx+rx*length*cos(t),cy+ry*(h*extent+random()*.17),cz+rz*length*sin(t)];
        }));
      needles.bands(rows,r=>tint(color,[.52,.82,1.2,1.52][r]*(.89+.22*random())),true);
    }
  }
  const group=new T.Group();
  for(const [part,batch] of [['Trunk',wood],['Canopy',needles]]){
    const mat=new T.MeshLambertMaterial({vertexColors:true});
    mat.onBeforeCompile=shader=>{
      air(shader,'forest');
      if(part==='Canopy')shader.fragmentShader=shader.fragmentShader.replace('#include <opaque_fragment>',`
        outgoingLight+=diffuseColor.rgb*${bloom?'.27':'.069'};
        #include <opaque_fragment>
      `);
    };
    mat.customProgramCacheKey=()=>part+String(bloom);
    group.add(batch.build(part,mat));
  }
  return group;
}
function blossom({index:i,x,z}){
  if(hole.number===7)return z<2?i%5!==0:i%2===0;
  if(hole.number===6)return i%6===0&&x<0;
  if(hole.number===2)return z<0&&i%5===0;
  if(hole.number===15)return i%3===0;
  if(hole.number===13)return z<0&&i%4===0;
  return false;
}
// Change only the drawing detail. Both models use the same branch positions,
// root transform and hit volumes, even when the camera hides the foliage.
export function forest(parent){
  const trees=blackPines(hole);
  const trunks=new T.Group(),crown=new T.Group();
  parent.add(trunks,crown);
  const buffers=[],models=new Map();
  const hiddenTrunks=trees.map(()=>false),hiddenCrowns=trees.map(()=>false);
  const tr=new T.Object3D();
  const refs=trees.map(tree=>{
    const {index,x,y,z,kind,spin,scale}=tree;
    const bloom=blossom(tree),key=kind+':'+bloom;
    if(!models.has(key)){
      models.set(key,[false,true].map(distant=>{
        const model=pine(variants[kind],kind,bloom,distant);
        return model.children.map((child,i)=>{
          const mesh=new T.InstancedMesh(child.geometry,child.material,trees.length);
          mesh.instanceMatrix.setUsage(T.DynamicDrawUsage);
          mesh.castShadow=mesh.receiveShadow=true;
          (i?crown:trunks).add(mesh);
          buffers.push(mesh);
          return mesh;
        });
      }));
    }
    tr.position.set(x,y,z);tr.rotation.y=spin;tr.scale.setScalar(scale);tr.updateMatrix();
    return {bands:models.get(key),matrix:tr.matrix.clone(),color:tint('#ffffff',.97+.14*cos(index*19)),band:-1};
  });
  let dirty=true;
  function visibility(i,trunk,canopy){
    if(hiddenTrunks[i]===trunk&&hiddenCrowns[i]===canopy)return;
    hiddenTrunks[i]=trunk;hiddenCrowns[i]=canopy;
    dirty=true;
  }
  let eyeX,eyeZ,high;
  function update(x=eyeX,z=eyeZ,detail=high??true){
    eyeX=x;eyeZ=z;high=detail;
    for(const {index:i,x:px,z:pz} of trees){
      const band=(x-px)**2+(z-pz)**2<(detail?56:21)?0:1;
      if(refs[i].band!==band){dirty=true;refs[i].band=band;}
    }
    if(!dirty)return;
    dirty=false;
    for(const mesh of buffers)mesh.count=0;
    for(const {index:i} of trees){
      const {bands,matrix,color,band}=refs[i];
      for(let j=0;j<2;j++){
        if(j?hiddenCrowns[i]:hiddenTrunks[i])continue;
        const mesh=bands[band][j];
        mesh.setMatrixAt(mesh.count,matrix);
        mesh.setColorAt(mesh.count++,color);
      }
    }
    for(const mesh of buffers){
      mesh.visible=mesh.count>0;
      if(!mesh.visible)continue;
      mesh.instanceMatrix.needsUpdate=true;mesh.instanceColor.needsUpdate=true;
      mesh.computeBoundingSphere();
    }
  }
  update(...hole.tee);
  return {trunks,bands:[crown],collisionTrees:trees,hiddenTrunks,hiddenCrowns,visibility,update};
}
