import * as THREE from './vendor/three.module.min.js';
import {woodHead} from './club-woods.mjs?v=clubs-2';
import {bladeHead} from './club-irons.mjs?v=clubs-2';
import {putterHead} from './club-putter.mjs?v=clubs-2';
import {casting} from './club-geometry.mjs?v=clubs-2';
import {clubMaterials} from './club-finishes.mjs?v=clubs-2';

// Head coordinates are in metres, with the heel on -X and the face towards -Z.
// Width, height and depth describe the main casting before loft is applied.
export function headSize(club){
  if(club.label==='DR')return [.122,.060,.111];
  if(club.group==='Driver and woods')return club.label==='3W'?[.105,.045,.078]:[.101,.044,.072];
  if(club.group==='Hybrids')return club.label==='3H'?[.095,.041,.060]:[.092,.042,.055];
  if(club.label==='PT')return [.113,.0256,.029];
  if(club.group==='Wedges')return [.085,.057,.020];
  return [.084,.038+.00039*club.loft,.0205-.000077*club.loft];
}
const metal='#f7f7f8',steel='#c3c8cc',graphite='#25282e';
const up=new THREE.Vector3(0,1,0);
const isWood=club=>club.group==='Driver and woods'||club.group==='Hybrids';

export function clubParts(lightweight=false){
  return {lightweight,...clubMaterials()};
}

function neck(socket,parts,club,detail){
  const body=casting(socket,parts.alloy,'Hosel and ferrule');
  const n=detail?40:13;
  const ring=(profile,tint)=>body.lathe(0,0,profile,n,tint);
  if(club.label==='PT'){
    ring([[-3.35,2.9],[-2.28,5.74],[-1.2,6.23],[.03,6.3],[9.23,6.30],[10.06,6.03],[10.4,5.51],[10.42,4.27]],metal);
  }else if(isWood(club)){
    ring([[-5,7.5],[3,9.3],[12,8.5],[20,7.48],[24,7.15],[24.45,6.97]],'#393c41');
    ring([[24.45,6.97],[24.8,7],[25.1,7],[25.45,6.62],[29,6.48],[30,6.32]],'#16181b');
    ring([[30,6.32],[30.3,6.35],[30.61,6.35]],'#878a90');
    ring([[30.61,6.35],[31,6.34],[35,5.98],[37.3,4.8],[37.58,4.15]],'#212227');
  }else{
    ring([[-4.22,3.85],[-2.17,5.93],[.02,6.93],[2.5,7.06],[9,6.78],[17,6.47],[27,6.32],[27.49,6.21]],metal);
    ring([[27.49,6.21],[27.72,6.24],[28,6.23],[32,5.86],[41.33,4.97],[41.88,4.78],[42.08,4.3]],'#1b1c1f');
  }
  body.finish();
}

export function makeClubHead(club,mode='swing',parts=clubParts()){
  const head=new THREE.Group();
  const detail=mode==='detail';
  const [w,h,d]=headSize(club).map(v=>v*1000);
  const body=casting(head,parts.alloy,'Casting'),polish=casting(head,parts.polish,'Polished edges');
  const wood=isWood(club),putt=club.label==='PT';
  const ink=casting(head,wood?parts.graphite:parts.enamel,wood?'Carbon shell':'Inlays');
  let mount;
  if(wood)woodHead(body,polish,ink,club,w,h,d,detail);
  else if(putt)mount=putterHead(body,polish,ink,w,h,d,club.loft,detail);
  else bladeHead(body,polish,club,w,h,d,detail);
  body.finish();
  polish.finish();
  ink.finish();
  if(mode==='swing'&&!wood&&!putt){
    for(const mesh of head.children)mesh.rotation.x=club.loft*Math.PI/180;
  }
  const socket=new THREE.Group();
  socket.name='hosel';
  if(mount)socket.position.fromArray(mount).multiplyScalar(.001);
  else if(wood){
    const depth=club.label==='DR'?.306:club.group==='Hybrids'?.209:.258;
    socket.position.set(-.385*w*.001,0,-depth*d*.001);
  }else socket.position.set(-.437*w*.001,0,-.16*d*.001);
  head.add(socket);
  neck(socket,parts,club,detail);
  head.name=club.label;
  head.userData.socket=socket;
  return head;
}

// Build the shaft along the socket's local Y axis. Its origin stays in the heel
// in the bag, in the preview and throughout the golfer's swing.
export function fitShaft(head,club,parts,length,gripped=false){
  const socket=head.userData.socket;
  const wood=isWood(club);
  const n=gripped||parts.lightweight?12:28;
  const body=casting(socket,wood?parts.graphite:parts.polish,'Shaft');
  const tube=(profile,tint,uv)=>body.lathe(0,0,profile,n,tint,uv);
  const top=length*1000,gripStart=top-167;
  const end=gripped?gripStart+4:top;
  const radius=y=>4.33+Math.min(1,y/510)*1.88;
  if(wood){
    tube([[36.6,4.31],[end,radius(end)]],'#9d9fa1');
  }else{
    const stations=[[club.label==='PT'?10.15:41.8,4.42]];
    for(let y=128;y<end-4;y+=54){
      stations.push([y,radius(y)-.16],[y+.8,radius(y)+.04]);
    }
    stations.push([end,radius(end)]);
    tube(stations,metal);
  }
  if(gripped){
    tube([[gripStart,6.42],[gripStart+3,9.55],[gripStart+9,9.64]],graphite);
    tube([[gripStart+9,9.64],[gripStart+10,9.72]],steel);
    tube([[gripStart+10,9.72],[top-9,12.1]],'#515456',{
      tile:'grip',uv:([,y],i)=>[i/n,(y-gripStart)/167],
    });
    tube([[top-9,12.1],[top-6,12.35]],'#5b5b5d');
    tube([[top-6,12.35],[top-1,12.35],[top,10],[top,.02]],graphite);
  }
  return body.finish();
}

export function attachBagShaft(head,club,parts,end){
  head.updateMatrix();
  const socket=head.userData.socket;
  const axis=end.clone().applyMatrix4(head.matrix.clone().invert()).sub(socket.position);
  const shaft=fitShaft(head,club,parts,axis.length());
  socket.quaternion.setFromUnitVectors(up,axis.normalize());
  return shaft;
}

// Tilt a complete club to a catalogue view. The shaft, heel and face retain
// their physical relationship while the user spins the parent group.
export function reviewClub(club,parts){
  const head=makeClubHead(club,'detail',parts);
  const wood=isWood(club),putt=club.label==='PT';
  head.scale.setScalar(1/headSize(club)[0]);
  const axis=new THREE.Vector3(putt?-.29:wood?-.55:-.45,1,wood?.03:0).normalize();
  head.userData.socket.quaternion.setFromUnitVectors(up,axis);
  fitShaft(head,club,parts,wood?1.09:putt?.82:.91,true);
  head.rotation.set(wood?1.466:putt?-.77:.127,wood?-.21:putt?-.19:.13,Math.PI,'YXZ');
  const shaft=axis.applyQuaternion(head.quaternion);
  head.rotateOnWorldAxis(new THREE.Vector3(0,0,1),-Math.atan2(shaft.x,-shaft.y)+.028);
  return head;
}
