import * as THREE from './vendor/three.module.min.js';
import {makeClubHead,headSize,clubParts} from './club-models.mjs';

// The cart has its own small on-demand viewport. Nothing animates when closed.
export function createCart(canvas,clubs,choose,hover,lightweight=false){
  const parts=clubParts(lightweight);
  const renderer=new THREE.WebGLRenderer({canvas,antialias:true,alpha:true});
  const scene=new THREE.Scene(),cart=new THREE.Group();
  scene.add(cart);
  const camera=new THREE.OrthographicCamera(-2,2,2.7,-2.7,.1,60);
  camera.position.set(0,3.5,10);camera.lookAt(0,1.97,0);
  const mat=color=>new THREE.MeshStandardMaterial({color,roughness:.7});
  const pine=mat('#174838'),seam=mat('#0c2924'),leather=mat('#21563f');
  const cream=mat('#f1e6bd'),tan=mat('#c3ad7d'),dark=mat('#17212a');
  const gold=mat('#e7b359'),steel=mat('#b7c6cc'),rubber=mat('#101e20'),red=mat('#ad462c');
  const light=new THREE.DirectionalLight('#fff1d5',2.15);
  light.position.set(-4,7,4);
  const rim=new THREE.DirectionalLight('#efffff',2.3);
  rim.position.set(2,3,-4);
  scene.add(light,rim,new THREE.HemisphereLight('#f1fbff','#b7aa8c',1.65));

  const cube=new THREE.BoxGeometry(),sphere=parts.oval;
  const cylinder=new THREE.CylinderGeometry(1,1,1,lightweight?16:32);
  const rod=new THREE.CylinderGeometry(1,1,1,lightweight?6:10);
  function mesh(parent,geo,finish,x,y,z,w=1,h=1,d=1){
    const m=new THREE.Mesh(geo,finish);
    m.position.set(x,y,z);m.scale.set(w,h,d);parent.add(m);return m;
  }
  const box=(mat,...v)=>mesh(cart,cube,mat,...v);
  const oval=(mat,...v)=>mesh(cart,sphere,mat,...v);
  const tube=(mat,...v)=>mesh(cart,cylinder,mat,...v);
  function cushion(mat,x,y,z,w,h,d,r){
    const path=new THREE.Shape();
    const a=w/2-r,b=h/2-r;
    path.moveTo(-a,-b);path.lineTo(a,-b);path.lineTo(a,b);path.lineTo(-a,b);path.closePath();
    const geo=new THREE.ExtrudeGeometry(path,{depth:d-2*r,bevelThickness:r,bevelSize:r,bevelSegments:lightweight?2:5});
    geo.translate(0,0,-d/2+r);
    return mesh(cart,geo,mat,x,y,z);
  }
  // Distant fairway, bands of trees, and a pale morning sky.
  scene.fog=new THREE.Fog('#e3f0d7',12,28);
  for(let i=0;i<4;i++){
    mesh(scene,sphere,mat(['#80a450','#92b759','#668f4b','#7ca451'][i]),
      i%2?4:-3,.1-i*.09,-5-i*2.7,14,1.15,4);
  }
  const bark=mat('#665339'),trees=[mat('#2d6040'),mat('#326b46'),mat('#538344')];
  const crown=new THREE.IcosahedronGeometry(1,1);
  for(let i=0;i<(lightweight?16:32);i++){
    const x=(i%2?1:-1)*(.8+(i%8)*.55),z=-6-i%7;
    const y=1.65+.54*Math.sin(i*15.3);
    mesh(scene,rod,bark,x,y*.5,z,.045,y,.045);
    mesh(scene,crown,trees[i%3],x,y+.33,z,.51,.68,.49);
  }

  // Rear bench, canopy with rolled edging, uprights, fenders and tail lamps.
  cushion(tan,0,4.09,-1.38,4.94,.18,2.45,.075);
  cushion(cream,0,4.19,-1.37,5.04,.13,2.5,.057);
  cushion(seam,0,4.014,-.27,4.55,.066,.16,.024);
  cushion(pine,0,.08,-1,4.36,1.48,1.9,.20);
  cushion(cream,0,1.02,-1.23,3.7,.27,1.18,.11);
  cushion(tan,0,1.66,-1.07,3.7,1.06,.32,.14);
  cushion(cream,0,1.68,-.98,3.65,.97,.34,.14);
  for(const side of [-1,1]){
    box(dark,side*1.58,2.2,-.60,.095,3.68,.12).rotation.z=side*.04;
    box(steel,side*1.58,2.2,-.53,.022,3.68,.012).rotation.z=side*.04;
    box(dark,side*1.60,2,-2.28,.085,4,.095).rotation.z=-side*.09;
    cushion(cream,side*1.62,.47,-.18,1.15,.46,.87,.14);
    cushion(dark,side*1.6,.21,.21,.60,.28,.21,.07);
    cushion(red,side*1.6,.24,.30,.50,.15,.08,.036);
    box(gold,side*1.6,.198,.347,.40,.020,.01);
    const tire=tube(rubber,side*1.73,-.56,-.52,.60,.5,.60);
    tire.rotation.z=Math.PI/2;
    // Two chrome uprights for the bag rack.
    tube(steel,side*1.29,.30,.38,.04,1.8,.04);
    tube(dark,side*1.29,1.14,.38,.06,.16,.06);
  }
  cushion(dark,0,1.22,.02,2.84,.17,.32,.06);
  cushion(rubber,0,-.38,.22,4.44,.3,.58,.10);

  // Tour bag with contrasting piping, retaining strap, brass buckle and crest.
  const bagZ=.32;
  tube(pine,0,.05,bagZ,.94,2.64,.67);
  const band=(mat,y,r,h)=>tube(mat,0,y,bagZ,r,h,r*.72);
  band(cream,1.24,.962,.35);band(gold,1.08,.97,.038);
  band(seam,1.438,1.005,.18);band(gold,1.375,1.013,.026);
  band(rubber,1.53,.957,.02);
  band(dark,.87,.973,.19);band(tan,.92,.975,.012);
  cushion(gold,.58,.86, .94,.27,.24,.10,.03);
  box(dark,.58,.86,1.0,.19,.15,.028);
  cushion(seam,0,-.10,.907,1.44,1.59,.39,.18);
  cushion(tan,0,-.10,.928,1.39,1.53,.40,.17);
  cushion(leather,0,-.10,.96,1.33,1.47,.38,.16);
  for(const side of [-1,1]){
    oval(pine,side*.84,-.18,.67,.28,.85,.33);
    oval(cream,side*.93,-.16,.77,.19,.66,.27);
  }
  // Leather crest with a tiny pennant.
  oval(gold,0,.25,1.15,.282,.282,.035);
  oval(seam,0,.25,1.17,.251,.251,.035);
  box(cream,-.046,.24,1.211,.016,.30,.012);
  const pennant=new THREE.Shape();
  pennant.moveTo(-.04,.39);pennant.lineTo(.13,.33);pennant.lineTo(-.04,.27);pennant.closePath();
  mesh(cart,new THREE.ShapeGeometry(pennant),gold,0,0,1.22);
  const holeMark=mesh(cart,new THREE.TorusGeometry(.10,.009,6,32),cream,-.04,.1,1.22);
  holeMark.scale.y=.3;
  // A folded, striped towel clipped to the left side.
  mesh(cart,new THREE.TorusGeometry(.106,.021,8,24),gold,-.84,1.14,.92);
  for(let i=0;i<5;i++){
    const x=-1.09+i*.092;
    const fold=cushion(i%2?tan:cream,x,.53-i*.022,.975+.08*Math.sin(i),.15,1.13,.11,.05);
    fold.rotation.z=-.10;
    for(const offset of [.03,.1])box(pine,x-.046,offset-i*.022,fold.position.z+.057,.151,.028,.007);
  }

  const heads=[];
  const muted=new THREE.MeshStandardMaterial({color:'#38433e',roughness:1});
  // Bring the selected head into the foreground. Reuse its casting and metals.
  const detail=new THREE.Group();
  detail.position.set(.95,.66,2.35);
  scene.add(detail);
  let offset=0;
  // A staggered rack lets the shorter clubs sit in front of the long woods.
  for(let row=0;offset<clubs.length;row++){
    const count=Math.min(4,clubs.length-offset);
    for(let j=0;j<count;j++){
      const index=offset++,club=clubs[index],group=new THREE.Group();
      const [width]=headSize(club);
      const side=j-(count-1)/2;
      const x=side*.69+(row%2?.12:-.12);
      const y=3.45-row*.43-.028*side*side;
      const z=-.13+row*.238;
      const model=makeClubHead(club,true,parts);
      model.scale.setScalar((row===0?.586:.514)/width);
      model.rotation.order='YXZ';
      model.rotation.z=Math.PI+.09*side-.10;
      model.rotation.y=-side*.13+.16;
      model.rotation.x=-.15;
      group.add(model);
      model.updateMatrix();
      const top=new THREE.Vector3(width*-.37-.004,.025,0).applyMatrix4(model.matrix);
      const bottom=new THREE.Vector3(x*.26-x,-y+1.21,(bagZ-z)*.83);
      const delta=top.clone().sub(bottom);
      const shaft=mesh(group,rod,row===0?dark:steel,0,0,0,.022,delta.length(),.022);
      shaft.position.copy(top).lerp(bottom,.5);
      shaft.quaternion.setFromUnitVectors(new THREE.Vector3(0,1,0),delta.normalize());
      group.position.set(x,y,z);
      cart.add(group);
      const close=new THREE.Group();
      // Clone the meshes only. Textures and materials stay shared.
      for(const part of model.children){
        const piece=part.clone();
        if(piece.material===model.userData.label){
          // A smaller, enamel club number on the enlarged back of the head.
          piece.material=piece.material.clone();
          piece.material.map=model.userData.normal;
          piece.scale.multiplyScalar(.76);
        }
        close.add(piece);
      }
      close.scale.setScalar(1.44/width);
      close.rotation.order='YXZ';
      close.rotation.set(club.label==='PT'?-.69:-.36,-.39,Math.PI+.28);
      detail.add(close);
      close.updateMatrix();
      const joint=new THREE.Vector3(width*-.37-.004,.025,0).applyMatrix4(close.matrix);
      const stem=new THREE.Vector3(.32,-1,.04).normalize();
      const grip=mesh(detail,rod,row===0?dark:steel,0,0,0,.049,3,.049);
      grip.position.copy(joint).addScaledVector(stem,1.5);
      grip.quaternion.setFromUnitVectors(new THREE.Vector3(0,1,0),stem);
      // The rack shares metal finishes with the close-up. Swap materials on
      // the rack meshes only, so dimming one club never changes another.
      const finishes=[];
      group.traverse(part=>{
        if(part.isMesh&&part.material!==model.userData.label)finishes.push([part,part.material]);
      });
      heads.push({group,model,x,y,z,close,grip,finishes,hit:new THREE.Vector3()});
    }
  }
  let selected,preview,frame=0,active=false,motion=false;
  let entryStart,shiftStart,width,height;
  // The heads are laid out in rows. Pick the nearest visible head without
  // raycasting every triangle in the model on each mouse move.
  function pick(event){
    let closest,best=1;
    const unit=width*camera.zoom/(camera.right-camera.left);
    for(const [i,{hit}] of heads.entries()){
      const dx=(event.offsetX-(hit.x+1)*width/2)/Math.max(13,.32*unit);
      const dy=(event.offsetY-(1-hit.y)*height/2)/Math.max(10,.21*unit);
      const d=dx*dx+dy*dy;
      if(d<best){closest=i;best=d;}
    }
    return closest;
  }
  function progress(now,start,duration){
    if(!motion||start===undefined)return 1;
    return Math.min(1,Math.max(0,(now-start)/duration));
  }
  function draw(now){
    frame=0;
    if(!active)return;
    const entry=progress(now,entryStart,215);
    const shift=progress(now,shiftStart,145);
    const approach=(1-entry)**3;
    camera.position.set(-1.2*approach,3.5+.75*approach,10);
    camera.lookAt(0,1.97,0);
    camera.zoom=1-.12*approach;
    camera.updateProjectionMatrix();
    camera.updateMatrixWorld();
    const current=preview??selected;
    const nudge=Math.sin(shift*Math.PI);
    detail.rotation.y=-.28*(1-shift);
    for(const [i,{group,model,x,y,z,close,grip,hit}] of heads.entries()){
      const chosen=i===selected,over=i===preview&&!heads[i].blocked;
      close.visible=grip.visible=i===current;
      const lift=over?.10:chosen?.075:0;
      const side=Math.sign(x-heads[current].x);
      const neighbor=Math.abs(i-current)===1&&Math.abs(y-heads[current].y)<.2;
      group.position.set(x+(neighbor?side*.038*nudge:0),
        y+lift+(i===current?.055*nudge:0),z+lift);
      model.userData.label.map=over||chosen?model.userData.highlight:model.userData.normal;
      hit.copy(group.position).project(camera);
    }
    renderer.render(scene,camera);
    if(entry<1||shift<1)request();
  }
  function request(){if(active&&!frame)frame=requestAnimationFrame(draw);}
  canvas.onpointermove=e=>{
    if(e.pointerType!=='mouse'||!active)return;
    const index=pick(e);
    canvas.style.cursor=index===undefined?'default':heads[index].blocked?'not-allowed':'pointer';
    hover(index);
  };
  canvas.onpointerleave=()=>hover(undefined);
  canvas.onclick=e=>{
    const index=pick(e);
    if(index!==undefined)choose(index,e);
  };
  return {
    resize(){
      const w=canvas.clientWidth,h=canvas.clientHeight;
      if(!active||!w||!h)return;
      const ratio=Math.min(lightweight?1.25:2,window.devicePixelRatio);
      if(w===width&&h===height&&ratio===renderer.getPixelRatio())return;
      width=w;height=h;
      const zoom=Math.min(w/3.72,h/5.4)*2;
      camera.left=-w/zoom;camera.right=w/zoom;camera.top=h/zoom;camera.bottom=-h/zoom;
      renderer.setDrawingBufferSize(w,h,ratio);
      request();
    },
    show(index,over,animate,plays){
      heads.forEach((head,i)=>{
        head.blocked=Boolean(plays[i].blocked);
        for(const [part,finish] of head.finishes)part.material=head.blocked?muted:finish;
        head.model.userData.label.color.setScalar(head.blocked?.42:1);
      });
      active=true;
      selected=index;preview=over;motion=animate;
      entryStart=shiftStart=performance.now();
      this.resize();
      request();
    },
    setMotion(animate){
      motion=animate;
      entryStart=shiftStart=undefined;
      request();
    },
    highlight(index,over){
      if(!active||(index===selected&&over===preview))return;
      if((over??index)!==(preview??selected))shiftStart=performance.now();
      selected=index;preview=over;
      request();
    },
    pause(){active=false;cancelAnimationFrame(frame);frame=0;},
    dispose(){
      this.pause();
      const resources=new Set([muted]);
      for(const {model} of heads){
        resources.add(model.userData.normal);
        resources.add(model.userData.highlight);
      }
      scene.traverse(item=>{
        if(item.geometry)resources.add(item.geometry);
        if(item.material){
          resources.add(item.material);
          if(item.material.map)resources.add(item.material.map);
          if(item.material.matcap)resources.add(item.material.matcap);
        }
      });
      for(const resource of resources)resource.dispose();
      renderer.dispose();
    },
  };
}
