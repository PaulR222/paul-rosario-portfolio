import * as THREE from './vendor/three.module.min.js';

// Local coordinates are metres. The hitting face points down -Z, heel on -X.
// The bag and swing rig share the casting, hosel, inserts and metal finishes.
export function headSize(club){
  if(club.label==='DR')return [.122,.060,.100];
  if(club.group==='Driver and woods')return [.103,.045,.078];
  if(club.group==='Hybrids')return [.093,.040,.056];
  if(club.label==='PT')return [.108,.027,.061];
  if(club.group==='Wedges')return [.084,.053,.021];
  return [.085,.038+.00033*club.loft,.022];
}

function paintTexture(width,height,paint){
  const canvas=document.createElement('canvas');
  canvas.width=width;canvas.height=height;
  paint(canvas.getContext('2d'));
  const texture=new THREE.CanvasTexture(canvas);
  texture.colorSpace=THREE.SRGBColorSpace;
  return texture;
}

// A small studio reflection map gives readable metal edges in both renderers
// without a second environment capture or a downloaded HDR file.
const reflection=paintTexture(192,192,c=>{
  const shine=c.createLinearGradient(16,0,120,192);
  for(const [t,col] of [[0,'#8596a4'],[.24,'#fdffff'],[.35,'#bbccda'],[.46,'#f3f9ff'],[.49,'#596974'],[.63,'#a7a69f'],[.81,'#d6d8d4'],[1,'#44585f']])shine.addColorStop(t,col);
  c.fillStyle=shine;c.fillRect(0,0,192,192);
  c.fillStyle='#ffffffaa';c.beginPath();c.ellipse(43,97,8,65,.33,0,Math.PI*2);c.fill();
});
function metal(tint){
  return new THREE.MeshMatcapMaterial({color:tint,matcap:reflection});
}
const chrome=metal('#ffffff'),bronze=metal('#ffbf86'),titanium=metal('#929fad');
const carbon=new THREE.MeshPhongMaterial({color:'#14222c',shininess:48,specular:'#98adbc'});
const black=new THREE.MeshPhongMaterial({color:'#091718',shininess:28,specular:'#364445'});
const gold=new THREE.MeshBasicMaterial({color:'#ebc07c'});
const white=new THREE.MeshBasicMaterial({color:'#fcffe8'});
const jade=new THREE.MeshBasicMaterial({color:'#6fdec5'});

function shape(points,depth,bevel){
  const outline=new THREE.Shape();
  points.forEach(([x,y],i)=>i?outline.lineTo(x,y):outline.moveTo(x,y));
  outline.closePath();
  return new THREE.ExtrudeGeometry(outline,{depth,bevelSize:bevel,bevelThickness:bevel,bevelSegments:3}).translate(0,0,-depth/2);
}
function plate(width,height,depth,bevel=.001){
  const x=width/2-bevel,y=height/2-bevel;
  return shape([[-x,-y],[x,-y],[x,y],[-x,y]],depth-2*bevel,bevel);
}
function add(parent,geometry,material,x=0,y=0,z=0){
  const mesh=new THREE.Mesh(geometry,material);
  mesh.position.set(x,y,z);parent.add(mesh);return mesh;
}

// Share immutable castings, including across different numbered woods and
// wedges. Keep per-club badges independent so only one number lights up.
export function clubParts(lightweight=false){
  const oval=new THREE.SphereGeometry(1,lightweight?12:24,lightweight?8:14);
  const crown=oval.clone();
  const pos=crown.attributes.position;
  for(let i=0;i<pos.count;i++){
    const z=pos.getZ(i);
    pos.setXYZ(i,pos.getX(i)*(1-.13*z),pos.getY(i)-.10*z,Math.max(-.79,z));
  }
  crown.computeVertexNormals();
  const plates=new Map();
  return {
    lightweight,oval,crown,box:new THREE.BoxGeometry(),badge:new THREE.PlaneGeometry(),
    stud:new THREE.IcosahedronGeometry(1,0),
    socket:new THREE.CylinderGeometry(.92,1,1,lightweight?8:12),
    plate(...size){
      const key=size.join('/');
      if(!plates.has(key))plates.set(key,plate(...size));
      return plates.get(key);
    },
  };
}
let swingParts;
export function makeClubHead(club,closeUp=false,parts=(swingParts??=clubParts())){
  const head=new THREE.Group();
  const [w,h,d]=headSize(club);
  const putt=club.label==='PT',wood=club.group==='Driver and woods',hybrid=club.group==='Hybrids';
  const wedge=club.group==='Wedges',driver=club.label==='DR';
  const finish=wedge?bronze:chrome;
  const trim=hybrid?jade:gold;
  const heel=-w*.37;
  const bar=(material,x,y,z,sx,sy,sz)=>{
    const item=add(head,parts.box,material,x,y,z);
    item.scale.set(sx,sy,sz);
    return item;
  };
  const oval=(material,x,y,z,sx,sy,sz)=>{
    const item=add(head,parts.oval,material,x,y,z);
    item.scale.set(sx,sy,sz);
    return item;
  };
  if(wood||hybrid){
    // A wide, deep driver crown, more compact woods and shallow hybrid soles.
    add(head,parts.crown,carbon).scale.set(w/2,h/2,d/2);
    oval(titanium,0,-h*.25,0,w*.46,h*.22,d*.49);
    oval(black,0,-h*.26,.002,w*.43,h*.18,d*.49);
    oval(trim,0,-h*.22,.002,w*.475,h*.035,d*.49);
    add(head,parts.plate(w*.69,h*.68,.004,.0015),titanium,0,0,-d*.40);
    if(closeUp&&!parts.lightweight){
      for(const side of [-1,1]){
        const stripe=bar(trim,side*w*.273,-h*.04,d*.415,.0025,h*.39,.001);
        stripe.rotation.z=side*.44;
        stripe.rotation.y=side*.6;
        add(head,parts.stud,chrome,side*w*.36,-h*.18,d*.29).scale.setScalar(.004);
      }
    }
  }else if(putt){
    // Mallet with a two-prong back, face insert and alignment stripe.
    add(head,parts.plate(w,h,d*.54,.003),titanium,0,0,-d*.23);
    for(const side of [-1,1]){
      add(head,parts.plate(.024,h*.89,d*.78,.003),carbon,side*.041,-.001,d*.11);
      bar(white,side*.04,h*.42,0,.002,.001,d*.60);
    }
    add(head,parts.plate(.060,.024,.032,.002),black,0,0,.003);
    bar(white,0,h*.49,0,.004,.001,d*.72);
    bar(black,0,0,-d*.5,.081,.018,.002);
  }else{
    // Forged toe, sloping topline and a recessed cavity. The face tilts with loft.
    const blade=new THREE.Group();
    head.add(blade);
    const outline=wedge?
      [[-.45,-.28],[-.34,-.42],[.17,-.43],[.34,-.38],[.44,-.24],[.46,.08],[.42,.30],[.33,.41],[.19,.44],[-.28,.18],[-.45,.08]]:
      [[-.45,-.28],[-.36,-.43],[.28,-.43],[.43,-.31],[.46,.16],[.41,.37],[.31,.44],[-.29,.19],[-.45,.09]];
    const face=add(blade,shape(outline.map(([x,y])=>[x*w,y*h]),d*.64,.0025),finish);
    face.position.z=-.001;
    add(blade,parts.plate(w*.75,h*.49,.005,.0015),wedge?titanium:black,.004,-.003,d*.35);
    add(blade,parts.plate(w*.72,.006,.008),finish,.002,-h*.34,d*.34);
    if(closeUp&&!parts.lightweight){
      // Inlaid sole stripe and two polished weights on the cavity back.
      bar(trim,.004,-.011,.0115,.046,.001,.001);
      for(const side of [-1,1])add(head,parts.stud,finish,.004+side*.026,-.003,.010).scale.set(.0026,.0026,.0013);
    }
    blade.rotation.x=closeUp?0:club.loft*Math.PI/180;
  }
  // Socket, dark ferrule and a narrow trim ring connect the shaft to the heel.
  const socket=new THREE.Group();
  socket.name='hosel';
  socket.position.x=heel;
  socket.rotation.z=.16;
  head.add(socket);
  for(const [y,r,length,mat] of [[.011,.006,.035,wood?carbon:finish],[.031,.005,.009,black],[.034,.0051,.0014,trim]]){
    if(parts.lightweight&&mat===trim)continue;
    const ring=add(socket,parts.socket,mat,0,y,0);
    ring.scale.set(r,length,r);
  }
  if(closeUp){
    const badge=active=>paintTexture(160,80,c=>{
      c.fillStyle=active?'#daff86':'#102423';c.beginPath();c.roundRect(0,0,160,80,18);c.fill();
      c.font='bold 66px sans-serif';c.textAlign='center';c.textBaseline='middle';
      c.fillStyle=active?'#173422':'#fff7df';c.fillText(club.label,80,44);
    });
    const label=new THREE.MeshBasicMaterial({map:badge(false),transparent:true,alphaTest:.2});
    const size=driver?.059:wood?.053:.046;
    const tag=add(head,parts.badge,label,0,-.002,d*.51+.001);
    tag.scale.set(size,size/2,1);
    tag.rotation.z=Math.PI;
    if(!wood&&!hybrid&&!putt){
      tag.position.set(.004,-.005,.013);
    }else if(putt)tag.position.z=.020;
    head.userData.label=label;
    head.userData.normal=label.map;
    head.userData.highlight=badge(true);
  }
  return head;
}

// The endpoint is in the rack or detail view's coordinates. Build the shaft
// on the hosel's own axis so the joint stays straight as the head moves.
export function attachBagShaft(head,end,geometry,material){
  head.updateMatrix();
  const socket=head.getObjectByName('hosel');
  const axis=end.clone().applyMatrix4(head.matrix.clone().invert()).sub(socket.position);
  const inset=.03; // Start inside the ferrule.
  const length=axis.length()-inset;
  socket.quaternion.setFromUnitVectors(new THREE.Vector3(0,1,0),axis.normalize());
  const shaft=add(socket,geometry,material,0,inset+length/2,0);
  shaft.scale.set(.0039,length,.0039);
  return shaft;
}
