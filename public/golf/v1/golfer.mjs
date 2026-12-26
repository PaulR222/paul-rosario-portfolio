import {makeClubHead,fitShaft,clubParts} from './club-models.mjs?v=clubs-2';
import * as THREE from './vendor/three.module.min.js';

const vector=(x,y,z)=>new THREE.Vector3(x,y,z);
const up=vector(0,1,0);
const material=(color)=>new THREE.MeshStandardMaterial({color,roughness:.76});
const clubInches={
  DR:45.5,'3W':43.25,'5W':42.5,'3H':40.5,'4H':40,
  '4I':38.5,'5I':38,'6I':37.5,'7I':37,'8I':36.5,'9I':36,
  PW:35.75,GW:35.5,SW:35.25,LW:35,PT:34,
};

// Fit the visible ball to the actual rolled face or leading edge. The box
// alone leaves a gap for lofted irons. Compute this only when a model is
// created, before it is attached to the rig. No collision data is changed.
function address(model,radius){
  const face=model.getObjectByName('Casting');
  const {index,attributes:{position}}=face.geometry;
  const bounds=new THREE.Box3().setFromObject(model,true);
  const centre=vector(0,bounds.min.y+radius,bounds.min.z-radius);
  const inverse=face.matrix.clone().invert();
  const triangle=new THREE.Triangle(),local=new THREE.Vector3(),point=new THREE.Vector3();
  for(let pass=0;pass<12;pass++){
    local.copy(centre).applyMatrix4(inverse);
    let nearest=Infinity;
    for(let i=0;i<index.count;i+=3){
      triangle.setFromAttributeAndIndices(position,index.getX(i),index.getX(i+1),index.getX(i+2));
      triangle.closestPointToPoint(local,point);
      nearest=Math.min(nearest,local.distanceToSquared(point));
    }
    const gap=Math.sqrt(nearest)-radius;
    if(gap<.000002)break;
    centre.z+=gap;
  }
  return {height:-bounds.min.y,offset:-centre.z};
}

export function makeGolfer(metresPerUnit) {
  const root=new THREE.Group();
  const metresPerRigUnit=1.83/1.35;
  root.scale.setScalar(metresPerRigUnit/metresPerUnit);
  const actor=new THREE.Group();
  root.add(actor);
  const shirt=material('#ce6347');
  const trim=material('#944632');
  const chinos=material('#384a63');
  const shoes=material('#233337');
  const cream=material('#f6edd0');
  const skin=material('#ca8e64');
  const hair=material('#5c3b30');
  const parts=clubParts();

  function mesh(parent,geometry,finish,x=0,y=0,z=0){
    const item=new THREE.Mesh(geometry,finish);
    item.position.set(x,y,z);
    parent.add(item);
    return item;
  }

  function oval(parent,finish,x,y,z,width,height,depth){
    const item=mesh(parent,new THREE.SphereGeometry(1,14,10),finish,x,y,z);
    item.scale.set(width,height,depth);
    return item;
  }

  function joint(parent,finish,radius){
    return mesh(parent,new THREE.CylinderGeometry(radius,radius,1,10),finish);
  }

  const delta=new THREE.Vector3();
  function link(item,start,end){
    delta.subVectors(end,start);
    item.position.copy(start).addScaledVector(delta,.5);
    item.scale.y=delta.length();
    item.quaternion.setFromUnitVectors(up,delta.normalize());
  }

  for(const side of [-1,1]){
    const z=.27+side*.135;
    const ankle=vector(-.84,.083,z);
    const knee=vector(-.82,.36,z+.022*side);
    const hip=vector(-.91,.65,.27+side*.105);
    link(joint(actor,chinos,.085),hip,knee);
    link(joint(actor,chinos,.065),knee,ankle);
    oval(actor,shoes,-.78,.063,z,.132,.059,.076);
    oval(actor,cream,-.777,.029,z,.130,.023,.075);
  }

  const body=new THREE.Group();
  body.position.set(-.91,.65,.27);
  actor.add(body);
  oval(body,shirt,.058,.221,0,.143,.258,.200);
  oval(body,trim,.012,.032,0,.132,.040,.168);
  oval(body,cream,.118,.435,0,.074,.027,.107);
  oval(body,skin,.131,.477,0,.067,.065,.066);
  const head=new THREE.Group();
  body.add(head);
  head.position.set(.164,.585,0);
  oval(head,skin,0,0,0,.114,.125,.111);
  oval(head,hair,-.045,.020,0,.086,.103,.105);
  oval(head,cream,.004,.067,0,.119,.070,.115);
  oval(head,cream,.109,.048,0,.110,.018,.090);
  oval(head,skin,.102,-.013,0,.040,.032,.036);

  const arms=[-.15,.15].map(z=>({
    z,upper:joint(actor,shirt,.067), forearm:joint(actor,skin,.048),
    hand:oval(actor,cream,0,0,0,.046,.049,.044),
  }));
  for(const arm of arms)arm.hand.name='Glove';
  const clubHead=new THREE.Group();
  actor.add(clubHead);
  const headScale=1.6/metresPerRigUnit;
  clubHead.scale.setScalar(headScale);
  const heads=new Map();
  const shoulders=new THREE.Vector3();
  const hand=new THREE.Vector3();
  const elbow=new THREE.Vector3();
  const wrists=new THREE.Vector3();
  const upperGrip=new THREE.Vector3();
  const headPoint=new THREE.Vector3();
  const hosel=new THREE.Vector3();
  const shaftAxis=new THREE.Vector3();
  const localAxis=new THREE.Vector3(),inverse=new THREE.Quaternion();
  let selected,equipped;
  function equip(club,ballRadius){
    if(selected===club)return;
    if(equipped)equipped.model.visible=false;
    selected=club;
    if(!heads.has(club)){
      const model=makeClubHead(club,'swing',parts);
      const {height,offset}=address(model,ballRadius/headScale);
      const shaftLength=(clubInches[club.label]*.0254-height*1.5)*1.12/metresPerRigUnit
        +(height*.55-model.userData.socket.position.y)*headScale;
      fitShaft(model,club,parts,shaftLength/headScale,true);
      heads.set(club,{model,shaftLength,height,offset,socket:model.userData.socket});
      clubHead.add(model);
    }
    equipped=heads.get(club);
    equipped.model.visible=true;
  }

  function pose({x,y,z,direction,ballHeight,ballRadius,sweep,club}) {
    equip(club,ballRadius);
    const {height,offset,socket,shaftLength}=equipped;
    root.position.set(x,y,z);
    root.rotation.y=-direction-Math.PI/2;
    const sin=Math.sin(sweep), lift=1-Math.cos(sweep);
    const putt=club.label==='PT';
    body.rotation.set(0,-sin*.56,-.19+lift*.19);
    body.updateMatrix();
    hand.set(-.50-(putt?.03:.13)*lift,(putt?.68:.76)+lift*.34,.12-sin*.33);
    headPoint.set(-lift*(putt?.08:.54),ballHeight-ballRadius+height*headScale+lift*(putt?.23:1.08),offset*headScale-sin*.97);
    clubHead.position.copy(headPoint);
    clubHead.rotation.set(sin*.56,putt?0:sin*.38,0);
    clubHead.updateMatrix();
    hosel.copy(socket.position).applyMatrix4(clubHead.matrix);
    shaftAxis.subVectors(hand,hosel).normalize();
    upperGrip.copy(hosel).addScaledVector(shaftAxis,shaftLength);
    hand.copy(upperGrip).addScaledVector(shaftAxis,-.11/metresPerRigUnit);
    for(const arm of arms){
      shoulders.set(.063,.348,arm.z).applyMatrix4(body.matrix);
      wrists.copy(hand);
      wrists.z+=arm.z*.17;
      elbow.copy(shoulders).lerp(wrists,.55);
      elbow.x-=.093;
      elbow.y-=.056;
      elbow.z+=arm.z*.29;
      link(arm.upper,shoulders,elbow);
      link(arm.forearm,elbow,wrists);
      arm.hand.position.copy(wrists);
    }
    // Solve the joint in the rotated club head's coordinates. The ferrule,
    // shaft and grip remain coaxial even at the top of the backswing.
    inverse.copy(clubHead.quaternion).invert();
    socket.quaternion.setFromUnitVectors(up,localAxis.copy(shaftAxis).applyQuaternion(inverse));
  }
  return {root,pose};
}
