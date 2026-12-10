import * as THREE from './vendor/three.module.min.js';

const vector=(x,y,z)=>new THREE.Vector3(x,y,z);
const up=vector(0,1,0);
const material=(color)=>new THREE.MeshStandardMaterial({color,roughness:.76});
const clubInches={
  DR:45.5,'3W':43.25,'5W':42.5,'7W':42,'9W':41.5,'3H':40.5,'4H':40,'5H':39.5,
  '1I':40,'2I':39.5,'3I':39,'4I':38.5,'5I':38,'6I':37.5,'7I':37,'8I':36.5,'9I':36,
  PW:35.75,GW:35.5,SW:35.25,LW:35,PT:34,
};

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
  const steel=material('#bfcbd1');
  const graphite=material('#253340');
  const clubFace=material('#536370');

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
  const shaft=joint(actor,steel,.010/metresPerRigUnit);
  const grip=joint(actor,graphite,.018/metresPerRigUnit);
  const clubHead=new THREE.Group();
  actor.add(clubHead);
  const headScale=1.6/metresPerRigUnit;
  clubHead.scale.setScalar(headScale);
  const woods=oval(clubHead,graphite,0,0,0,.061,.030,.050);
  const iron=new THREE.Group();
  clubHead.add(iron);
  mesh(iron,new THREE.BoxGeometry(.082,.043,.022),steel);
  mesh(iron,new THREE.BoxGeometry(.076,.035,.003),clubFace,0,.003,-.012);
  const putter=mesh(clubHead,new THREE.BoxGeometry(.105,.026,.058),graphite);
  const putterLine=mesh(clubHead,new THREE.BoxGeometry(.004,.001,.043),cream,0,.0135,0);
  const shoulders=new THREE.Vector3();
  const hand=new THREE.Vector3();
  const elbow=new THREE.Vector3();
  const wrists=new THREE.Vector3();
  const upperGrip=new THREE.Vector3();
  const headPoint=new THREE.Vector3();
  const hosel=new THREE.Vector3();
  const shaftAxis=new THREE.Vector3();
  let selected;
  let shaftLength,headHalfHeight,headHalfDepth,hoselOffset;

  function equip(club){
    if(selected===club)return;
    selected=club;
    const isWood=club.group==='Driver and woods'||club.group==='Hybrids';
    const isPutter=club.label==='PT';
    woods.visible=isWood;
    iron.visible=!isWood&&!isPutter;
    putter.visible=putterLine.visible=isPutter;
    woods.scale.set(club.label==='DR'?.061:.049,club.label==='DR'?.030:.021,club.label==='DR'?.050:.036);
    const loft=club.loft*Math.PI/180;
    iron.rotation.x=loft;
    headHalfHeight=isWood?woods.scale.y:isPutter?.013:.0215*Math.cos(loft)+.012*Math.sin(loft);
    headHalfDepth=isWood?woods.scale.z:isPutter?.029:.0215*Math.sin(loft)+.0135*Math.cos(loft);
    hoselOffset=isWood?.041:isPutter?.038:.031;
    shaftLength=(clubInches[club.label]*.0254-headHalfHeight*1.5)*1.12/metresPerRigUnit;
  }

  function pose({x,y,z,direction,ballHeight,ballRadius,sweep,club}) {
    equip(club);
    root.position.set(x,y,z);
    root.rotation.y=-direction-Math.PI/2;
    const sin=Math.sin(sweep), lift=1-Math.cos(sweep);
    const putt=club.label==='PT';
    body.rotation.set(0,-sin*.56,-.19+lift*.19);
    body.updateMatrix();
    hand.set(-.50-(putt?.03:.13)*lift,(putt?.68:.76)+lift*.34,.12-sin*.33);
    headPoint.set(-lift*(putt?.08:.54),ballHeight-ballRadius+headHalfHeight*headScale+lift*(putt?.23:1.08),ballRadius+headHalfDepth*headScale-sin*.97);
    clubHead.position.copy(headPoint);
    clubHead.rotation.set(sin*.56,putt?0:sin*.38,0);
    clubHead.updateMatrix();
    hosel.set(-hoselOffset,headHalfHeight*.55,0).applyMatrix4(clubHead.matrix);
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
    link(shaft,hosel,upperGrip);
    wrists.copy(upperGrip).addScaledVector(shaftAxis,-.25/metresPerRigUnit);
    link(grip,upperGrip,wrists);
  }
  return {root,pose};
}
