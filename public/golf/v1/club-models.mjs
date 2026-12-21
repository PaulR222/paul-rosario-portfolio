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
function metal(tint){
  const matcap=paintTexture(192,192,c=>{
    const shine=c.createLinearGradient(16,0,120,192);
    for(const [t,col] of [[0,'#8596a4'],[.24,'#fdffff'],[.35,'#bbccda'],[.46,'#f3f9ff'],[.49,'#596974'],[.63,'#a7a69f'],[.81,'#d6d8d4'],[1,'#44585f']])shine.addColorStop(t,col);
    c.fillStyle=shine;c.fillRect(0,0,192,192);
    c.fillStyle='#ffffffaa';c.beginPath();c.ellipse(43,97,8,65,.33,0,Math.PI*2);c.fill();
  });
  return new THREE.MeshMatcapMaterial({color:tint,matcap});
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

export function makeClubHead(club,closeUp=false){
  const head=new THREE.Group();
  const [w,h,d]=headSize(club);
  const putt=club.label==='PT',wood=club.group==='Driver and woods',hybrid=club.group==='Hybrids';
  const wedge=club.group==='Wedges',driver=club.label==='DR';
  const finish=wedge?bronze:chrome;
  const trim=hybrid?jade:gold;
  const heel=-w*.37;
  const bar=(material,x,y,z,sx,sy,sz)=>add(head,new THREE.BoxGeometry(sx,sy,sz),material,x,y,z);
  const oval=(material,x,y,z,sx,sy,sz)=>{
    const item=add(head,new THREE.SphereGeometry(1,24,14),material,x,y,z);
    item.scale.set(sx,sy,sz);
    return item;
  };
  if(wood||hybrid){
    // A wide, deep driver crown, more compact woods and shallow hybrid soles.
    const shell=oval(carbon,0,0,0,w/2,h/2,d/2);
    const pos=shell.geometry.attributes.position;
    for(let i=0;i<pos.count;i++){
      const z=pos.getZ(i);
      pos.setXYZ(i,pos.getX(i)*(1-.13*z),pos.getY(i)-.10*z,Math.max(-.79,z));
    }
    shell.geometry.computeVertexNormals();
    oval(titanium,0,-h*.25,0,w*.46,h*.22,d*.49);
    oval(black,0,-h*.26,.002,w*.43,h*.18,d*.49);
    oval(trim,0,-h*.22,.002,w*.475,h*.035,d*.49);
    add(head,plate(w*.69,h*.68,.004,.0015),titanium,0,0,-d*.40);
    if(closeUp){
      for(const side of [-1,1]){
        const stripe=bar(trim,side*w*.273,-h*.04,d*.415,.0025,h*.39,.001);
        stripe.rotation.z=side*.44;
        stripe.rotation.y=side*.6;
        oval(chrome,side*w*.36,-h*.18,d*.29,.004,.004,.004);
      }
    }
  }else if(putt){
    // Mallet with a two-prong back, face insert and alignment stripe.
    add(head,plate(w,h,d*.54,.003),titanium,0,0,-d*.23);
    for(const side of [-1,1]){
      add(head,plate(.024,h*.89,d*.78,.003),carbon,side*.041,-.001,d*.11);
      bar(white,side*.04,h*.42,0,.002,.001,d*.60);
    }
    add(head,plate(.060,.024,.032,.002),black,0,0,.003);
    bar(white,0,h*.49,0,.004,.001,d*.72);
    bar(black,0,0,-d*.5,.081,.018,.002);
  }else{
    // Forged toe, sloping topline and a recessed cavity. The face tilts with loft.
    const blade=new THREE.Group();
    head.add(blade);
    const outline=[[-.45,-.28],[-.36,-.43],[.28,-.43],[.43,-.31],[.46,.16],[.41,.37],[.31,.44],[-.29,.19],[-.45,.09]];
    const face=add(blade,shape(outline.map(([x,y])=>[x*w,y*h]),d*.64,.0025),finish);
    face.position.z=-.001;
    add(blade,plate(w*.75,h*.49,.005,.0015),wedge?titanium:black,.004,-.003,d*.35);
    add(blade,plate(w*.72,.006,.008),finish,.002,-h*.34,d*.34);
    if(closeUp){
      bar(trim,.006,-.011,.0115,.046,.001,.001);
      for(let i=-4;i<=3;i++)bar(titanium,.005,i*.003,-d*.32-.0036,.058,.00065,.0004);
    }
    blade.rotation.x=closeUp?0:club.loft*Math.PI/180;
  }
  // Socket, dark ferrule and a narrow trim ring connect the shaft to the heel.
  for(const [y,r,length,mat] of [[.011,.006,.035,wood?carbon:finish],[.031,.005,.009,black],[.034,.0051,.0014,trim]]){
    add(head,new THREE.CylinderGeometry(r*.92,r,length,12),mat,heel-y*.16,y,0).rotation.z=.16;
  }
  if(closeUp){
    const badge=active=>paintTexture(160,80,c=>{
      c.fillStyle=active?'#daff86':'#102423';c.beginPath();c.roundRect(0,0,160,80,18);c.fill();
      c.font='bold 66px sans-serif';c.textAlign='center';c.textBaseline='middle';
      c.fillStyle=active?'#173422':'#fff7df';c.fillText(club.label,80,44);
    });
    const label=new THREE.MeshBasicMaterial({map:badge(false),transparent:true,alphaTest:.2});
    const size=driver?.059:wood?.053:.046;
    const tag=add(head,new THREE.PlaneGeometry(size,size/2),label,0,-.002,d*.51+.001);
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
