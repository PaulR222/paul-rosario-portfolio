import * as THREE from './vendor/three.module.min.js';
import {clubs} from './course-model.mjs';

// Atlas coordinates use a top-left origin. The bag and the playing club use
// the same score lines, fine metal grain, composite weave and sole numbers.
export const tiles={
  wood:[0,0,512,246],iron:[512,0,512,246],carbon:[0,254,512,488],
  satin:[512,256,512,222],milled:[512,486,512,116],grip:[512,610,320,130],
  white:[874,644,64,64],
};
clubs.forEach(({label},i)=>{tiles[label]=[i%4*256,752+Math.floor(i/4)*68,256,68];});

function canvasTexture(w,h,paint){
  const canvas=document.createElement('canvas');
  canvas.width=w;canvas.height=h;
  paint(canvas.getContext('2d'),w,h);
  const texture=new THREE.CanvasTexture(canvas);
  texture.colorSpace=THREE.SRGBColorSpace;
  texture.anisotropy=4;
  return texture;
}

// Three reflection maps simulate a softbox, tall windows and black
// studio flags. The polished shafts reflect sharp strips, whereas the
// rolled steel of the head averages the same lights over a wide area.
function studio(){
  const n=256;
  const surface=()=>new Uint8Array(n*n*4);
  const alloy=surface(),polish=surface(),graphite=surface();
  function pixel(bytes,p,energy,cool){
    bytes[p]=Math.min(255,energy-cool);
    bytes[p+1]=Math.min(255,energy);
    bytes[p+2]=Math.min(255,energy+cool+1);
    bytes[p+3]=255;
  }
  const bell=x=>Math.exp(-x*x);
  const panel=(x,s)=>.5+.5*Math.tanh(x/s);
  for(let j=0;j<n;j++)for(let i=0;i<n;i++){
    const u=(2*i+1)/n-1,v=(2*j+1)/n-1;
    const r=Math.min(1,Math.hypot(u,v)),nz=Math.sqrt(1-r*r);
    const x=2*nz*u,y=2*nz*v,z=2*nz*nz-1;
    const k=y+.16*x-.06*z;
    const a=x-.035*y;
    const sky=bell((k-.43)/.49),floor=bell((k+.66)/.37);
    const edge=bell((r-.956)/.027);
    const strip=bell((x-.84)/.14)*bell((k-.04)/.76);
    const glint=bell((a+.56)/.13)*bell((k-.04)/.81);
    const box=panel(a+.40,.033)-panel(a-.18,.037);
    const rim=panel(a-.64,.018)-panel(a-.91,.023);
    const back=panel(-a-.674,.018)-panel(-a-.963,.013);
    const chrome=26+218*box+214*rim+218*back+24*sky
      +66*bell((k-.68)/.05)+59*bell((k+.56)/.032)+155*edge;
    const satin=90+104*sky+105*floor+73*glint+71*strip+71*edge
      +67*bell((k+.01)/.24)*bell((x+.13)/.74)
      +45*bell((k+.76)/.09)-45*bell((k+.27)/.068);
    // A lacquered composite has a dark diffuse base with bright, narrow
    // reflections at grazing angles, even over almost black graphite.
    const carbon=41+33*sky+24*floor+28*glint+27*strip+87*edge
      +96*bell((a-.74)/.063)*bell((k-.01)/.59)
      +64*bell((a+.79)/.045)*bell((k-.16)/.63)
      +34*bell((k-.48)/.132)*bell((x+.1)/.64);
    const cool=(sky+edge+strip-floor*.72)*4;
    const p=4*(j*n+i);
    pixel(alloy,p,satin,cool);
    pixel(polish,p,chrome,cool);
    pixel(graphite,p,carbon,cool);
  }
  function texture(bytes){
    const map=new THREE.DataTexture(bytes,n,n);
    map.colorSpace=THREE.SRGBColorSpace;
    map.minFilter=THREE.LinearMipmapLinearFilter;
    map.magFilter=THREE.LinearFilter;
    map.generateMipmaps=true;map.needsUpdate=true;
    return map;
  }
  return {alloy:texture(alloy),polish:texture(polish),graphite:texture(graphite)};
}

function carbon(c,w,h){
  c.fillStyle='#dadada';c.fillRect(0,0,w,h);
  c.save();c.translate(w/2,h/2);c.rotate(-Math.PI/4);
  // Light and dark tows cross at right angles. Keep the contrast low so it
  // reads as a smooth clear-coated finish at small sizes.
  for(let j=-87;j<87;j++)for(let i=-87;i<87;i++){
    const x=i*4.25,y=j*4.25;
    const across=(i+j+176)%4<2;
    c.fillStyle=across?'#eeeeee':'#b8b8b8';
    c.fillRect(x,y,4.4,4.4);
    c.fillStyle='#ffffff48';
    if(across)c.fillRect(x,y+.6,4.25,.9);
    else c.fillRect(x+.6,y,.9,4.25);
  }
  c.restore();
}

function brush(c,w,h){
  const light=c.createLinearGradient(0,0,w,h*.33);
  for(const [t,v] of [[0,222],[.13,252],[.48,222],[.64,239],[.88,253],[1,220]]){
    light.addColorStop(t,'rgb('+[v,v,v]+')');
  }
  c.fillStyle=light;c.fillRect(0,0,w,h);
  let seed=31;
  const rand=()=>(seed=seed*16807%2147483647)/2147483647;
  for(let i=0;i<1800;i++){
    c.fillStyle=rand()<.5?'#38383713':'#ffffff50';
    c.fillRect(rand()*(w+110)-110,rand()*h,9+rand()*110,.35+rand()*.54);
  }
}

function sheet(){
  return canvasTexture(1024,1024,c=>{
    c.fillStyle='#fff';c.fillRect(0,0,1024,1024);
    function tile(id,draw){
      const [x,y,w,h]=tiles[id];
      c.save();c.translate(x,y);c.beginPath();c.rect(0,0,w,h);c.clip();
      draw(c,w,h);c.restore();
    }
    tile('satin',brush);
    tile('carbon',carbon);
    tile('iron',(c,w,h)=>{
      brush(c,w,h);
      c.fillStyle='#78787860';c.fillRect(78,0,349,h);
      c.fillStyle='#ffffffcb';c.fillRect(76,0,1.5,h);c.fillRect(428,0,1.5,h);
      for(let i=0;i<15;i++){
        const y=h-19-i*15.8;
        const len=Math.max(24,342-Math.max(0,i-7)*48);
        c.fillStyle='#ffffffea';c.fillRect(83,y+1.75,len,1.75);
        c.fillStyle='#28282a';c.fillRect(83,y,len,2.05);
      }
    });
    tile('wood',(c,w,h)=>{
      c.fillStyle='#34373b';c.fillRect(0,0,w,h);
      c.fillStyle='#0e1114';
      for(let y=0;y<h;y+=6)c.fillRect(0,y,w,2.8);
      for(let i=0;i<w;i+=5)for(let y=0;y<h;y+=6){
        const span=137-y*.26;
        if(Math.abs(i-w/2)<span){
          c.fillStyle='#989ca339';c.fillRect(i,y+3,2.5,2.6);
        }
      }
      for(const sign of [-1,1]){
        c.save();c.translate(w/2,0);c.scale(sign,1);
        c.strokeStyle='#b3b7ba88';c.lineWidth=2.4;
        c.beginPath();c.moveTo(141,0);c.lineTo(76,h);c.stroke();
        for(const y of [44,56,110,122,176,188]){
          const start=153-y*.26;
          const end=254-Math.abs(y-100)*.42-y*.14;
          c.fillStyle='#e5e7e8';c.fillRect(start,y,end-start,2.75);
        }
        c.restore();
      }
    });
    tile('milled',(c,w,h)=>{
      brush(c,w,h);
      // Overlapping circular cuts leave fine, interlaced tool marks.
      for(let i=-h;i<w+h;i+=6.5){
        c.beginPath();c.ellipse(i,h*.51,40,h*.62,0,0,Math.PI*2);
        c.strokeStyle='#5b6066a6';c.lineWidth=1.83;c.stroke();
        c.beginPath();c.ellipse(i,h*.51,38.71,h*.617,0,0,Math.PI*2);
        c.strokeStyle='#ffffffd9';c.lineWidth=1.17;c.stroke();
      }
    });
    tile('grip',(c,w,h)=>{
      c.fillStyle='#aaa';c.fillRect(0,0,w,h);
      c.strokeStyle='#252525';c.lineWidth=2.6;
      for(let i=-h;i<w+h;i+=14)for(const sign of [-1,1]){
        c.beginPath();c.moveTo(i,0);c.lineTo(i+sign*h,h);c.stroke();
      }
    });
    for(const {label,loft,group} of clubs){
      if(label==='PT')continue;
      const iron=group==='Irons',wedge=group==='Wedges';
      const text=iron?label[0]:loft+'°';
      tile(label,(c,w,h)=>{
        c.fillStyle=iron||wedge?'#fff':'#383b40';c.fillRect(0,0,w,h);
        c.font='600 48px Arial, sans-serif';c.textAlign='center';
        c.fillStyle=iron||wedge?'#65676b':'#111';c.fillText(text,w/2,50);
        c.fillStyle=iron||wedge?'#16171a':'#fff';c.fillText(text,w/2,52);
      });
    }
  });
}

// Reuse the immutable pixel data between the course and bag. Each renderer
// has its own texture handles, so closing the bag can dispose of its copies.
let reflections,atlas;
export function clubMaterials(){
  reflections??=studio();
  const map=typeof document==='undefined'?null:(atlas??=sheet()).clone();
  const finish=name=>new THREE.MeshMatcapMaterial({
    matcap:reflections[name].clone(),map,vertexColors:true,
    toneMapped:name!=='graphite',
  });
  return {alloy:finish('alloy'),polish:finish('polish'),graphite:finish('graphite'),
    enamel:new THREE.MeshBasicMaterial({map,vertexColors:true})};
}
