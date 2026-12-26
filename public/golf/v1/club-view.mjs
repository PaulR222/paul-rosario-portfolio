import * as THREE from './vendor/three.module.min.js';
import {reviewClub} from './club-models.mjs?v=clubs-2';

// Let the cart fade into a dark green backdrop behind the larger club.
// This uses the cart's existing WebGL context and only draws on demand.
function background(full){
  const surface=document.createElement('canvas');
  surface.width=256;surface.height=384;
  const c=surface.getContext('2d');
  const wash=c.createRadialGradient(110,full?133:260,4,132,full?159:290,full?248:169);
  wash.addColorStop(0,full?'#466255':'#38544a');
  wash.addColorStop(.6,'#18392f');
  wash.addColorStop(1,'#0b251f');
  c.fillStyle=wash;c.fillRect(0,0,256,384);
  if(!full){
    const fade=c.createLinearGradient(0,0,0,384);
    for(const [at,alpha] of [[0,0],[.414,0],[.51,.3],[.581,.88],[.65,1],[1,1]]){
      fade.addColorStop(at,'rgba(0,0,0,'+alpha+')');
    }
    c.globalCompositeOperation='destination-in';
    c.fillStyle=fade;c.fillRect(0,0,256,384);
  }
  const texture=new THREE.CanvasTexture(surface);
  texture.colorSpace=THREE.SRGBColorSpace;
  return texture;
}

export function createClubView(clubs,parts){
  const scene=new THREE.Scene();
  const lens=new THREE.OrthographicCamera(-.5,.5,.5,-.5,.01,30);
  lens.position.z=10;
  const group=new THREE.Group();
  group.rotation.order='XYZ';
  const normal=background(false),full=background(true);
  const backdrop=new THREE.Mesh(new THREE.PlaneGeometry(),new THREE.MeshBasicMaterial({
    map:normal,transparent:true,depthWrite:false,
  }));
  backdrop.position.z=-6;
  scene.add(backdrop,group);
  const models=new Map();
  let current;
  function build(club){
    const head=reviewClub(club,parts);
    const wood=club.group==='Driver and woods'||club.group==='Hybrids';
    const putt=club.label==='PT';
    group.add(head);
    return {head,span:wood?.32:putt?.39:.385};
  }
  function render(renderer,index,aspect,expanded,yaw,pitch){
    const club=clubs[index];
    if(!models.has(club))models.set(club,build(club));
    if(current)current.head.visible=false;
    current=models.get(club);
    current.head.visible=true;
    group.position.set(expanded?-.02:aspect*.072,expanded?.044:-.208,0);
    group.rotation.set(pitch,yaw,0);
    group.scale.setScalar(expanded?Math.min(.79*aspect,.62):Math.min(.56*aspect,current.span));
    backdrop.material.map=expanded?full:normal;
    backdrop.scale.x=aspect;
    lens.left=-aspect*.5;lens.right=aspect*.5;
    lens.updateProjectionMatrix();
    renderer.autoClear=false;
    if(expanded)renderer.clear();
    else renderer.clearDepth();
    renderer.render(scene,lens);
    renderer.autoClear=true;
  }
  return {render,scene,normal,full};
}
