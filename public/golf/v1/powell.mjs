/**
 * The Landing Spot   ·   No. 02
 * Dwight Powell, Dallas. Metres, +Y up, +Z forward.
 * The menu portrait and the playable golfer share the same sculpt and uniforms.
 */
import * as T from './vendor/three.module.min.js';
import {makeSwingRig} from './swing-rig.mjs?v=swing-1';
const {PI,sin,cos,abs,sqrt,max,min,pow,exp}=Math, TAU=2*PI;
const V=(...s)=>new T.Vector3(...s),Q=()=>new T.Quaternion(),E=(...a)=>new T.Euler(...a);
const v=a=>a.isVector3?a.clone():V(...a);
const X=V(1,0,0),Y=V(0,1,0),Z=V(0,0,1);
const sat=a=>max(0,min(1,a)),mix=(x,y,t)=>x+t*(y-x),smooth=t=>(t=sat(t),t*t*(3-2*t));
const range=(n,f)=>Array.from({length:n},(_,i)=>f(i)),clamp=(x,a,b)=>min(b,max(a,x));
const signedPow=(x,k)=>Math.sign(x)*pow(abs(x),k);
const S=[-1,1], g=(x,d)=>exp(-((x/d)**2));
const pal={
  skin:0xb67a59, skinLit:0xc68360, skinWarm:0xb27655,skinHalf:0x995839,
  skinLow:0x8d4b36,skinDark:0x703a28,ear:0xad6149,cheek:0xc57453,
  lip:0xb56258,lipLo:0xc77162, lipHi:0x9f4d45,mouth:0x572323,tooth:0xf7eddf,
  shade:0x49211e, nostril:0x54261e,freckle:0x915036,
  eyes:0xddd9ce, eyeWhite:0xfffefa,iris:0x41201b,pupil:0x1b1012,irisRim:0x301b1a,
  hair:0x291b1a, curl:0x211717, dark:0x191319, hairLight:0x372521,
  hairWarm:0x452d23,fade:0x52352c, beard:0x5e392b,beardMid:0x77432f, beardLow:0x895139,stubble:0x9d6041,
  navy:0x0b2250,midnight:0x071732,deep:0x092d67,royal:0x075fc3,sky:0x288fe0,
  blueHi:0x50bfff,blueLo:0x064996,blueMid:0x0c72d3, denim:0x4b7099,
  satin:0xd7e2ec,white:0xf0f4f8,snow:0xffffff,crystal:0xe4ebf0,ice:0xb2c2d5,
  graphite:0x202e40,black:0x0d1527,sole:0x172139,orange:0xe76d2d,rust:0xc84b15,
  leather:0xd55a21,copper:0xb54a1a,peach:0xf78645, seam:0x331d19,
  steel:0x8497ac,silver:0xb8c6d3,chrome:0xdde8f0,brass:0xc99b59,
  carbon:0x13213a,crown:0x1c3355,groove:0x3c4e63,
};
const colour=Object.fromEntries(Object.entries(pal).map(([k,c])=>[k,new T.Color(c)]));
const finish=(name,r,m=0)=>new T.MeshStandardMaterial({name,vertexColors:true,roughness:r,metalness:m});
const std=finish('Textiles',.77),skinMat=finish('Portrait',.64),hairMat=finish('Curls',.67),
 lens=finish('Eyes',.225),synthetic=finish('Court leather',.54),brushed=finish('Titanium',.28,.58);
// Retain the portrait's midtones under the dimmer outdoor hemisphere lights.
skinMat.color.setScalar(1.43);
synthetic.color.setScalar(1.16);
std.color.setScalar(1.13);
lens.color.setScalar(1.22);
// Small closed parametric solids. Rings run clockwise as seen from above.
// Normals are split at hard creases and shared on selected curved surfaces.
class Part{
  constructor(parent,name,mat=std){
    this.name=name;this.group=new T.Group();this.group.name=name;
    parent.add(this.group);this.mat=mat;
    this.pos=[];this.norm=[];this.rgb=[];this.index=[];
    this.pool=new Map();this.mx=new T.Matrix4();this.flip=false;
  }
  local(pos,rot,scale,fn){
    const q=rot?.isQuaternion?rot:Q().setFromEuler(E(...(rot||[0,0,0])));
    const m=new T.Matrix4().compose(v(pos),q,v(scale||[1,1,1]));
    const prev=this.mx;this.mx=prev.clone().multiply(m);this.flip=this.mx.determinant()<0;
    fn();this.mx=prev;this.flip=prev.determinant()<0;
  }
  at(p){return v(p).applyMatrix4(this.mx)}
  vertex(p,n,key){
    const hash=[p.x,p.y,p.z,n.x,n.y,n.z].map(x=>Math.round(x*1e6)).join('/')+key;
    let i=this.pool.get(hash);
    if(i===undefined){
      i=this.pos.length/3;this.pool.set(hash,i);
      const c=colour[key];if(!c)throw Error('Invalid colour '+key);
      this.pos.push(p.x,p.y,p.z);this.norm.push(n.x,n.y,n.z);this.rgb.push(c.r,c.g,c.b);
    }
    return i;
  }
  face(points,key,ns){
    let ps=points.map(a=>this.at(a));
    if(this.flip){ps.reverse();if(ns)ns=ns.slice().reverse()}
    if(ns)ns=ns.map(n=>v(n).applyNormalMatrix(new T.Matrix3().getNormalMatrix(this.mx)));
    let normal;
    for(let i=1;i<ps.length-1;i++){
      const ab=ps[i].clone().sub(ps[0]),ac=ps[i+1].clone().sub(ps[0]),cross=ab.cross(ac);
      if(cross.lengthSq()<1e-21)continue;
      normal??=cross.normalize();
      const ids=[0,i,i+1].map(j=>this.vertex(ps[j],ns?ns[j]:normal,key));
      if(new Set(ids).size===3){this.index.push(...ids);}
    }
  }
  // A grid whose increasing coordinates cross toward the exterior.
  grid(fn,n,m,key,rev=false){
    const rows=range(m+1,j=>range(n+1,i=>fn(i/n,j/m)));
    for(let j=0;j<m;j++)for(let i=0;i<n;i++){
      const quad=[rows[j][i],rows[j][i+1],rows[j+1][i+1],rows[j+1][i]];
      this.face(rev?quad.reverse():quad,typeof key==='function'?key(i,j):key);
    }
  }
  loft(rows,n=12,k=1,offset=0,warp){
    // Rows are [elevation, radius x, radius z, material ABOVE row, cx, cz].
    const sliced=rows.map(([y,a,b,,x=0,z=0],j)=>range(n,i=>{
      const t=TAU*(i+offset)/n;
      let p=[x+a*signedPow(sin(t),k),y,z+b*signedPow(cos(t),k)];
      if(warp)p=warp(p,t,j,i);
      return p;
    }));
    const tag=(row,i)=>{const c=rows[row][3]||rows[row-1][3];return typeof c==='function'?c(i,row):c};
    for(let j=0;j<rows.length-1;j++){
      const r=sliced[j],r2=sliced[j+1];
      for(let i=0;i<n;i++)this.face([r[i],r[(i+1)%n],r2[(i+1)%n],r2[i]],tag(j,i));
    }
    this.face(sliced[0].slice().reverse(),tag(0,0));
    this.face(sliced.at(-1),tag(rows.length-1,0));
  }
  ell(c,r,tint,n=10,m=6,sm=false){
    const at=(i,j)=>{
      const t=TAU*i/n,h=PI*(j/m-.5);
      const p=[sin(t)*cos(h),sin(h),cos(t)*cos(h)];
      return [p.map((a,k)=>a*r[k]+c[k]),v(p.map((a,k)=>a/r[k])).normalize()];
    };
    const pts=range(m+1,j=>range(n,i=>at(i,j)));
    for(let j=0;j<m;j++)for(let i=0;i<n;i++){
      let p=[pts[j][i],pts[j][(i+1)%n],pts[j+1][(i+1)%n],pts[j+1][i]];
      if(j===0)p.splice(1,1);
      if(j===m-1)p.pop();
      this.face(p.map(a=>a[0]),tint,sm?p.map(a=>a[1]):null);
    }
  }
  tube(path,r,key,n=6){
    const verts=path.map(v),rings=[];let ref;
    verts.forEach((p,i)=>{
      const axis=verts[min(i+1,verts.length-1)].clone().sub(verts[max(i-1,0)]).normalize();
      if(!ref)ref=abs(axis.y)<.85?Y:X;
      const u=ref.clone().addScaledVector(axis,-ref.dot(axis)).normalize(),w=axis.clone().cross(u);
      ref=u;const rad=Array.isArray(r)?r[i]:r;
      const ring=range(n,j=>p.clone().addScaledVector(u,rad*cos(TAU*j/n)).addScaledVector(w,rad*sin(TAU*j/n)));
      if(i){
        const prev=rings[i-1];
        for(let j=0;j<n;j++)this.face([prev[j],prev[(j+1)%n],ring[(j+1)%n],ring[j]],Array.isArray(key)?key[i-1]:key);
      }rings.push(ring);
    });
    this.face(rings[0].slice().reverse(),Array.isArray(key)?key[0]:key);
    this.face(rings.at(-1),Array.isArray(key)?key.at(-1):key);
  }
  // Extruded profile, optionally folded across a curved surface.
  badge(poly,z,depth,key,side=key,map=null){
    if(T.ShapeUtils.area(poly.map(([x,y])=>new T.Vector2(x,y)))<0)poly=poly.slice().reverse();
    const pts=poly.map(([x,y])=>new T.Vector2(x,y));
    const front=poly.map(([x,y,d=0])=>map?map(x,y,z+d):[x,y,z+d]);
    const back=poly.map(([x,y,d=0])=>map?map(x,y,z+d-depth):[x,y,z+d-depth]);
    for(const f of T.ShapeUtils.triangulateShape(pts,[])){
      this.face(f.map(i=>front[i]),key);this.face(f.map(i=>back[i]).reverse(),side);
    }
    for(let i=0;i<poly.length;i++){
      let j=(i+1)%poly.length;this.face([back[i],back[j],front[j],front[i]],side);
    }
  }
  disc(x,y,z,r,d,key,n=12,side=key){
    this.badge(range(n,i=>[x+r*cos(i*TAU/n),y+r*sin(i*TAU/n)]),z,d,key,side);
  }
  box(c,r,key,b=.002){
    const [x,y,z]=c,[w,h,d]=r,t=min(b,w/2,h/2,d/2);
    this.loft([[y-h,w-t,d-t,key,x,z],[y-h+t,w,d,key,x,z],[y+h-t,w,d,key,x,z],[y+h,w-t,d-t,key,x,z]],8,.12,.5);
  }
  done(){
    if(!this.pos.length)return this.group;
    const geo=new T.BufferGeometry();
    geo.setAttribute('position',new T.Float32BufferAttribute(this.pos,3));
    geo.setAttribute('normal',new T.Float32BufferAttribute(this.norm,3));
    geo.setAttribute('color',new T.Float32BufferAttribute(this.rgb,3));
    geo.setIndex(this.index);geo.computeBoundingSphere();
    const mesh=new T.Mesh(geo,this.mat);mesh.name=this.name+' · surface';
    mesh.receiveShadow=true;
    this.group.add(mesh);return this.group;
  }
}

// Average only nearby normals on the same surface. Angular edges stay crisp.
function soften(b,k){
  if(!k)return;
  const keys=new Map(),normals=b.norm.slice(),n=normals;
  for(let i=0;i<b.pos.length;i+=3){
    const hash=b.pos.slice(i,i+3).map(x=>Math.round(x*1e5)).join('_');
    if(!keys.has(hash))keys.set(hash,[]);
    keys.get(hash).push(i);
  }
  for(const list of keys.values())for(const i of list){
    const a=V().fromArray(n,i),sum=V();
    for(const j of list){const t=V().fromArray(n,j);if(t.dot(a)>.54)sum.add(t)}
    a.lerp(sum.normalize(),k).normalize().toArray(b.norm,i);
  }
}
function atRow(rows,y){
  if(y<=rows[0][0])return rows[0];
  if(y>=rows.at(-1)[0])return rows.at(-1);
  const i=rows.findIndex(r=>r[0]>=y),l=rows[i-1],h=rows[i];
  return l.map((a,k)=>mix(a,h[k],(y-l[0])/(h[0]-l[0])));
}
function joinRings(p,rings,tag,cap=true){
  for(let j=0;j<rings.length-1;j++){
    const lo=rings[j],hi=rings[j+1];
    for(let i=0;i<lo.length;i++){
      const next=(i+1)%lo.length;
      p.face([lo[i],lo[next],hi[next],hi[i]],typeof tag==='function'?tag(i,j):tag);
    }
  }
  if(cap){
    p.face(rings[0].slice().reverse(),typeof tag==='function'?tag(0,0):tag);
    p.face(rings.at(-1),typeof tag==='function'?tag(0,rings.length-2):tag);
  }
}
const sides=(p,fn)=>{for(const s of S)p.local([0,0,0],null,[s,1,1],()=>fn(s))};
const flat=(p,outline,at,depth,ink,edge=ink)=>p.badge(outline,0,depth,ink,edge,(x,y,z)=>[x,y,at(x,y)+z]);
function star(p,x,y,z,r,tag,edge=tag,depth=2){
  p.badge(range(10,i=>{const a=i*PI/5,q=i%2?.435*r:r;return [x+q*sin(a),y+q*cos(a)]}),z,depth,tag,edge);
}
function random(seed){
  return ()=>{seed=(Math.imul(1664525,seed)+1013904223)>>>0;return seed/4294967296};
}
// The origin of this section lies between the eyes. Each horizontal
// station controls the jaw width, projected front, occiput and temple.
const skull=[
  [-198,22,93,60,79],[-195,31,104,35,67],[-187,51,114,7,58],
  [-177,65,117,-17,45],[-165,80,115,-43,36],[-148,97,112,-70,22],
  [-131,107,114,-94,13],[-116,114,117,-111,5],[-99,117,117,-120,0],
  [-85,119,117,-126,-4],[-71,121,115,-132,-7],[-56,122,113,-136,-9],
  [-41,124,111,-138,-10],[-25,125,111,-139,-11],[-13,124,110,-140,-11],
  [0,124,110,-140,-12],[13,125,113,-140,-12],[25,127,117,-140,-12],
  [37,129,119,-139,-12],[55,130,119,-138,-12],[79,131,117,-136,-12],
  [105,129,110,-130,-12],[129,120,96,-119,-12],[150,103,78,-103,-12],
  [169,77,57,-83,-12],[183,43,29,-55,-12],[188,15,2,-28,-12]
];
function front(x,y){
  const [,w,f,,m]=atRow(skull,y),a=abs(x),t=min(1,a/w),c=sqrt(max(0,1-t*t));
  const eye=-10*g(a-54,32)*g(y,19);
  const cheek=14*g(a-73,31)*g(y+42,28)+3*g(a-58,24)*g(y+91,29);
  const chin=5*g(a,34)*g(y+166,17)-3.8*g(a,26)*g(y+140,10);
  const smile=-4*g(a-55,11)*g(y+107,14)+5*g(a-43,36)*g(y+114,21);
  return mix(m,f,pow(c,y<-130?.8:.72))+c*(eye+cheek+chin+smile+3*g(a-51,31)*g(y-24,12));
}
function faceBase(p){
  const fr=[0,.095,.18,.26,.35,.435,.52,.6,.68,.76,.84,.908,.967,.991,1];
  const rings=skull.map(([y,w,,b,m])=>{
    const half=fr.map(k=>[w*k,y,front(w*k,y)]);
    return [...half,...range(13,i=>{const a=(i+1)*PI/14;return [w*cos(a),y,m+(b-m)*sin(a)]}),
      ...half.slice(1).reverse().map(([x,y,z])=>[-x,y,z])];
  });
  joinRings(p,rings,(i,j)=>j>=23?'hair':'skin');
  // Blend the shaved area into the cheek at the vertices. The shade
  // follows the contour of the jaw rather than individual mesh facets.
  const inv=p.mx.clone().invert();
  for(let i=0;i<p.pos.length;i+=3){
    const point=V().fromArray(p.pos,i).applyMatrix4(inv),x=abs(point.x),y=point.y,z=point.z;
    if(y>-103||z<20)continue;
    const edge= -151+24*g(x-57,30);
    let a=smooth((edge-y+14)/48)*smooth((91-x)/36)*smooth((z-29)/42);
    a=sat(a+.14*smooth((-136-y)/45));
    colour.skin.clone().lerp(colour.beard,a*.96).toArray(p.rgb,i);
  }
  sides(p,()=>{
    // Outer helix, concha, earlobe and tragus.
    p.local([122,-46,-6],[.09,.29,-.11],null,()=>{
      p.loft([[-55,9,6,'skinWarm',1,1],[-50,17,10,'skin',1,2],[-25,23,16,'skin',5,0],
        [15,27,20,'skin',7,0],[42,22,17,'skin',9,1],[55,13,11,'skin',11,0],[58,5,6,'skin',11,0]],10,.88);
      flat(p,[[0,-24],[13,-19],[22,5],[23,33],[14,45],[6,41],[-8,15]],(x,y)=>19.4-.0033*y*y,4,'ear','skinHalf');
      p.tube([[-4,-22,13],[6,-26,15],[19,-16,14],[26,11,17],[26,32,12],[20,45,13],[11,50,12],[0,43,12]],
        [3,5,5,6,5,4,5,3],'skinLit',6);
      p.tube([[4,-13,20],[5,2,21],[15,14,20],[15,29,18]],[5,5,4,2.5],'skinWarm',5);
      p.ell([1,-5,20],[8,11,4],'skinLow',8,4);
      p.ell([-5,-8,23],[8,10,5],'skin',8,4);
    });
  });
}
function nose(p){
  // Bridge and rounded tip. The alae blend into the cheeks.
  const sections=[
    [-80,10,[121,119,117,114,112]],[-76,20,[133,127,124,119,112]],
    [-71,31,[143,139,129,126,112]],[-66,36,[149,145,136,133,111]],
    [-60,37,[152,149,140,134,110]],[-53,33,[151,149,138,128,109]],
    [-43,28,[146,142,134,121,108]],[-23,23,[135,132,126,116,105]],
    [-4,21,[124,122,116,111,104]],[16,23,[117,115,113,111,107]],[28,27,[116,115,113,110,106]]
  ];
  sides(p,()=>{
    for(let i=0;i<sections.length-1;i++){
      const row=([y,w,a],j)=>[w*[0,.34,.57,.81,1][j],y,a[j]];
      for(let j=0;j<4;j++)p.face([row(sections[i],j),row(sections[i],j+1),row(sections[i+1],j+1),row(sections[i+1],j)],i<2?'skinHalf':i==2?'skinWarm':'skin');
    }
    p.local([21,-70,128],[.29,.15,.34],null,()=>{
      p.ell([0,0,0],[9.5,3.1,4],'nostril',10,4);
    });
    p.tube([[32,-62,121],[33,-65,124],[29,-70,123],[21,-74,120]],[2.2,2.7,1.7,.5],'skinHalf',5);
  });
  const rnd=random(318);
  for(let i=0;i<43;i++){
    const x=(rnd()-.5)*177,y=-23-rnd()*25,ax=abs(x);
    if(ax<29||ax>82)continue;
    p.ell([x,y,front(x,y)+.7],[.6+rnd()*.52,.67+rnd()*.48,.8],'skinHalf',5,2);
  }
}
function sockets(p){
  sides(p,s=>{
    const point=(x,y,z)=>[x,y,front(x,y)+z];
    const arch=[[16,17,20],[23,17,29],[36,19,36],[55,23,40],[72,23,40+s],[85,21,36],[96,17,25],[100,14,16]];
    for(let i=0;i<arch.length-1;i++){
      const b=(j,t)=>{const [x,l,h]=arch[j];return point(x,mix(l,h,t),2.25+3.9*sin(PI*t))};
      for(const [l,h,key] of [[0,.5,'hair'],[.5,.85,'hair'],[.85,1,'hairWarm']])
        p.face([b(i,l),b(i+1,l),b(i+1,h),b(i,h)],key);
    }
    // Upper lid and tear line.
    const hi=u=>-5.6+3.6*u+12.2*sin(PI*u)**.77+s*.32,
          lo=u=>-5.6+3.6*u-5.82*sin(PI*u)**.73;
    const curve=(u,t,offset=0)=>{
      const x=26+57*u,y=mix(lo(u),hi(u),t);
      return point(x,y,2.5+offset+5.6*sin(PI*u)*sin(PI*t));
    };
    p.tube(range(10,i=>curve(i/9,1,1)),[.85,1.68,2.21,2.4,2.56,2.72,2.95,2.77,1.95,.84],'hair',6);
    p.tube(range(10,i=>curve(i/9,0,.6)),[.5,1.1,1.1,1.2,1.1,1.1,1.2,1.3,1.45,.8],'skinLow',6);
    p.tube(range(9,i=>{let u=(i+1)/10;return point(26+60*u,hi(u)+6*sin(PI*u)+1,1.6)}),
     [.5,1,1.4,1.5,1.65,1.9,1.6,1,.35],'skinHalf',5);
    p.tube(range(9,i=>{let u=(i+1)/10;return point(27+60*u,lo(u)-6*sin(PI*u)-1,1.1)}),
     [.6,1.1,1.2,1,.9,1,1.16,1,.4],'skinWarm',5);
  });
}
function eyeSurface(p){
  sides(p,s=>{
    const hi=u=>-5.6+3.6*u+12.2*sin(PI*u)**.77+s*.32,lo=u=>-5.6+3.6*u-5.82*sin(PI*u)**.73;
    const map=(u,t,offset=0)=>{
      const x=26+57*u,y=mix(lo(u),hi(u),t);
      return [x,y,front(x,y)+2.5+offset+5.6*sin(PI*u)*sin(PI*t)];
    };
    p.grid(map,14,5,'eyes');
    const cx=54.4-s*.7;
    function section(r,h,col){
      p.grid((a,b)=>{
        const q=(a*2-1)*r,x=cx+q,u=(x-26)/57;
        const m=sqrt(max(0,r*r-q*q)),y=mix(max(lo(u)+.1,-.55-m),min(hi(u)-.45,-.55+m),b);
        return map(u,(y-lo(u))/(hi(u)-lo(u)),h);
      },12,4,col);
    }
    section(12.5,1.05,'irisRim');section(10.2,1.9,'iris');section(8.3,2.7,'pupil');
    const at=(x,y,r)=>{
      const u=(x-26)/57,t=(y-lo(u))/(hi(u)-lo(u));
      p.ell(map(u,t,3.1),[r,r,r*.47],'eyeWhite',7,3);
    };
    at(cx-4.3*s,3.7,2.39);at(cx+3*s,1.4,1.04);
  });
}
function grin(p){
  // A slight lift at one corner keeps the smile off the symmetry axis.
  const lips=u=>{
    const a=abs(u),c=pow(1-a*a,.74),rise=a*a*7+u*1.45;
    const line=-112+rise;
    return [line+6.4*c+10.6*c+2.2*g(a-.19,.16)-1.3*g(a,.1),
      line+4.85*c,line-7.0*c,line-18.95*c];
  };
  const at=(u,y,z)=>[u*51,y,front(u*51,y)+z*(1-.61*abs(u)**2)+2];
  for(const [lo,hi,shade] of [[3,2,'lipLo'],[2,1,'mouth'],[1,0,'lip']])
    p.grid((a,t)=>{
      const u=a*2-1,h=lips(u),y=mix(h[lo],h[hi],t);
      return at(u,y,shade==='mouth'?4.25:(lo===3?t:1-t)*7.7+sin(PI*t)*5.2);
    },22,3,shade);
  const breaks=[-.865,-.735,-.56,-.315,0,.315,.56,.735,.865];
  for(let i=0;i<breaks.length-1;i++){
    p.grid((a,t)=>{
      const u=mix(breaks[i]+.005,breaks[i+1]-.005,a),h=lips(u);
      return at(u,mix(h[2]+.9+pow(2*a-1,4)*.85,h[1]-.4,t),5.94+.45*sin(PI*t)+.23*sin(PI*a));
    },4,2,'tooth');
  }
  sides(p,s=>{
    p.tube(range(8,i=>{let u=.9+i*.013;return at(u*s,lips(u*s)[2]+1,9)}),[.9,1,1.25,1.55,1.8,1.7,1.5,1.15],'lipHi',6);
    p.tube([[48,-90,front(48,-90)+.3],[59,-99,front(59,-99)+.5],[60,-108,front(60,-108)+.4],[56,-113,front(56,-113)+.2]],
      [.25,1.15,1.12,.34],'skinHalf',5);
  });
}
function beard(p){
  sides(p,()=>{
    const xs=[1,7,17,29,40,51,59,63],upper=[-87,-84,-82,-83,-86,-91,-98,-110],
      lower=[-94,-92,-92,-94,-97,-102,-111,-114];
    const hairline=(x,y,z)=>[x,y,front(x,y)+z];
    for(let i=0;i<xs.length-1;i++){
      function edge(k,t){return hairline(xs[k],mix(lower[k],upper[k],t),3.45+.6*(1-t))}
      p.face([edge(i,0),edge(i+1,0),edge(i+1,1),edge(i,1)],i<2?'beard':'beardMid');
    }
    for(let i=0;i<16;i++){
      let f=i*.425,k=Math.floor(f),t=f-k,x=mix(xs[k],xs[k+1],t),y=mix(lower[k],lower[k+1],t);
      p.tube([hairline(x,y+4,3.6),hairline(x+1.5,y+.5,4.4)],i%3?.64:.9,'beard',4);
    }
  });
  // The narrow patch below the lip and the short, rounded chin beard.
  p.grid((a,t)=>{
    const u=a*2-1,x=u*(15+10*t),y=mix(-146+7*u*u,-134+3*u*u,t);
    return [x,y,front(x,y)+3];
  },10,2,'beardMid');
  const rnd=random(7648);
  for(let i=0;i<65;i++){
    let u=rnd()*2-1,a=rnd(),x=u*(47+23*a),y=-179+26*a+u*u*16;
    let r=.65+rnd()*.66;
    const z=front(x,y);
    p.tube([[x,y,z+1.36],[x+u*1.36,y+2.2+rnd(),z+1.25]],r*.41,i%2?'beardLow':'beardMid',4);
  }
}
function curls(p){
  const rnd=random(995);
  // Graduated sides, a soft hairline above the temples and sculpted coils.
  const root=a=>{
    const c=cos(a);
    return -1+129*smooth((c-.27)/.59)-113*max(0,-c)-10*g(c-.30,.084)+1.4*sin(7*a);
  };
  function profile(a,t,off=0){
    const edge=root(a),q=sin(t*PI*.5),y=mix(edge,195,q),h=clamp(y,-119,173);
    const [,w,,b,m]=atRow(skull,h);
    const x=w*sin(a),z=cos(a)>=0?front(x,h):m+(m-b)*cos(a);
    const thick=1+7*smooth(t*4)+off;
    const k=sqrt(max(0,1-sat((y-173)/22)**1.3));
    const R=1+.09*smooth((y-111)/59);
    return [(x*R+thick*sin(a))*k,y,((z-m)*R+thick*cos(a))*k+m];
  }
  const rows=[0,.015,.035,.066,.105,.154,.215,.31,.402,.52,.615,.726,.84,.94,1];
  joinRings(p,rows.map(t=>range(44,i=>profile(TAU*i/44,t))),
    (i,j)=>j===0?'beard':j===1?'fade':j===2?'hairWarm':j<6?'hair':'curl',false);
  // Slight variations in radius and pitch break up the silhouette.
  for(let [j,n] of [32,29,27,24,18,12,6,1].entries()){
    for(let i=0;i<n;i++){
      const a=TAU*(i+(j%2)*.43+rnd()*.3)/n;
      const b=max(root(a)+8,91+40*cos(a));
      const base=acos01(sat((b-root(a))/(195-root(a))));
      const t=mix(base,.982,j/7)+.04*(rnd()-.5);
      const ctr=profile(a,t,-5+rnd()*7);
      const r=(11+rnd()*6)*(j===0?.86:1.17)*(1+.26*(1-cos(a))*.5);
      p.local(ctr,[rnd()*.63,a,rnd()*.9],null,()=>{
        p.ell([0,0,0],[r*1.16,r*.88,r*.98],['hair','curl','hairLight','hair','curl'][Math.floor(rnd()*5)],7,4);
        if(j<4&&i%2===0){
          const path=range(6,k=>[r*.73*cos(.31+k*.93),r*.76*sin(.31+k*.93),r*(.52+k*.046)]);
          p.tube(path,[1,2.5,2.9,2.75,2.1,1.3],i%3?'curl':'hairLight',5);
        }
      });
    }
  }
  function acos01(y){return Math.asin(y)*2/PI}
}
const trunk=[
 [1039,167,124,131],[1061,183,132,138],[1074,188,143,143],[1090,194,148,152],
 [1107,205,147,150],[1120,204,146,146],[1134,198,141,143],[1150,200,143,144],
 [1190,198,141,144],[1270,199,143,148],[1350,213,150,151],[1410,226,157,150],
 [1465,228,158,147]
];
function torsoSurface(x,y,back=false){
  if(y>1465){
    let t=.25,u,s;
    for(let i=0;i<5;i++){
      u=abs(x)/(228-38*t);s=min(1,u/.61);
      const h=(back?1622+34*s*s:1558+92*s**.88)-32*max(0,(u-.61)/.39);
      t=(y-1465)/(h-1465);
    }
    return mix(back?147:158,back?128-35*s:135-38*s,t)*max(0,1-pow(u,2/.79))**(.79*.5);
  }
  const [,w,f,b]=atRow(trunk,y);
  return (back?b:f)*max(0,1-pow(abs(x)/w,2/.79))**(.79*.5);
}
function neck(p){
  p.loft([[1450,192,123,'skin'],[1540,193,124,'skin'],[1590,185,110,'skin'],
    [1628,144,99,'skin'],[1665,108,91,'skin',0,-7],[1710,93,84,'skin',0,-15],
    [1774,92,83,'skin',0,-16],[1822,87,72,'skin',0,-12]],24,.92);
}
function jersey(p,kit){
  const n=64;
  function waist(a,j){
    const [y,w,f,b]=trunk[j],u=signedPow(sin(a),.79),v=signedPow(cos(a),.79);
    const amp=8.7*g(y-1109,55),f1=sin(13*a+.8*j),f2=sin(6*a-.7*j+.2);
    const fold=amp*(.63*f1+.76*f2);
    return [(w+fold)*u,y+amp*(sin(a*2+j*.3)+.6*f1),(v<0?b+fold:f+fold)*v];
  }
  const stripe=(i,j)=>{const k=(i+.5)*TAU/n,side=abs(cos(k));
    return side<.20?kit.stripe:j===1?kit.shadow:kit.main};
  joinRings(p,trunk.map((row,j)=>range(n,i=>waist(i*TAU/n,j))),stripe,false);
  p.face(range(n,i=>waist(i*TAU/n,0)).reverse(),kit.shadow);
  // Shoulder straps converge on a shallow V, then continue around the back.
  function top(a,t){
    const u=signedPow(sin(a),.79),q=abs(u),c=signedPow(cos(a),.79),rear=c<0;
    const s=min(1,q/.61),z=rear?128-35*s:135-38*s;
    const h=(rear?1622+34*s**2:1558+92*s**.88)-32*max(0,(q-.61)/.39);
    return [mix(228,190,t)*u,mix(1465,h,t),mix(rear?147:158,z,t)*c];
  }
  const sets=[0,.36,.68,.9,.954,1];
  const tone=(i,j)=>{
    const a=(i+.5)*TAU/n,s=abs(sin(a)),c=abs(cos(a));
    return c<.71?kit.stripe:j===4&&s<.51?kit.piping:j===3&&s<.51?kit.shadow:kit.main;
  };
  joinRings(p,sets.map(t=>range(n,i=>top(TAU*i/n,t))),tone,false);
  for(let s of S){
    function bridge(i,t){
      const a=PI/2*i/16;
      const f=top(a,1),b=top(PI-a,1);
      return [s*f[0],mix(f[1],b[1],t)+sin(PI*t)*mix(42,5,(i/16)**.6),mix(f[2],b[2],t)];
    }
    p.grid((u,t)=>bridge(u*16,t),16,6,i=>i===5?kit.piping:i<5?'skin':i>7?kit.stripe:kit.main,s<0);
    for(let a of [1,-1]){
      const to=(f,t)=>{const angle=a>0?f:PI-f;
        let [x,y,z]=top(angle,t);return [x*s,y,z+1.5*a]};
      p.tube(range(6,i=>to(i*PI/32,1)),2.65,kit.piping,6);
    }
    // Narrow piping tapers along both flanks.
    for(const w of S){
      p.grid((u,t)=>{
        const a=w*(.196+(.786-.196)*smooth(t))*u;
        const y=1270+197.8*t;
        const [,x,f,b]=atRow(trunk,y);
        return [s*(x+2.6)*signedPow(cos(a),.79),y,(w<0?b+2.6:f+2.6)*signedPow(sin(a),.79)];
      },10,6,kit.stripe,s===w);
    }
    for(let w of S){
      const path=trunk.slice(1).map((row,i)=>{
        const a=PI/2-w*.196;const [x,y,z]=waist(a,i+1);
        return [s*(x+1.1),y,z];
      });
      p.tube(path,2.8,kit.line,5);
    }
  }
}
// Condensed varsity lettering. Outlines and knockouts are ordinary mesh
// geometry, so the name and number stay sharp in every file format.
const letters={
 D:[[[0,0],[0,100],[39,100],[51,93],[56,81],[56,18],[51,7],[40,0]],[[18,11],[34,11],[38,16],[38,84],[34,89],[18,89]]],
 A:[[[0,0],[0,100],[38,100],[51,95],[56,84],[56,0],[38,0],[38,39],[18,39],[18,0]],[[18,50],[38,50],[38,84],[33,89],[18,89]]],
 L:[[[0,0],[0,100],[18,100],[18,12],[46,12],[46,0]]],
 S:[[[0,0],[0,25],[17,25],[17,12],[34,12],[38,17],[38,42],[0,42],[0,83],[5,94],[17,100],[56,100],[56,76],[38,76],[38,89],[23,89],[18,84],[18,56],[56,56],[56,17],[50,6],[39,0]]],
 P:[[[0,0],[0,100],[39,100],[52,93],[56,82],[56,54],[51,43],[39,36],[18,36],[18,0]],[[18,50],[33,50],[38,55],[38,83],[33,88],[18,88]]],
 O:[[[0,16],[0,84],[6,95],[17,100],[39,100],[50,95],[56,84],[56,16],[50,5],[40,0],[17,0],[6,5]],[[18,18],[23,12],[34,12],[38,17],[38,82],[33,88],[23,88],[18,82]]],
 W:[[[10,0],[0,100],[17,100],[21,34],[32,100],[45,100],[55,34],[59,100],[75,100],[65,0],[48,0],[38,55],[27,0]]],
 E:[[[0,0],[0,100],[49,100],[49,87],[18,87],[18,57],[46,57],[46,44],[18,44],[18,13],[49,13],[49,0]]],
 '7':[[[0,78],[0,100],[36,100],[43,97],[47,91],[47,0],[30,0],[30,85],[27,88],[14,88],[14,78]]],
};
function inkPoly(p,patch,loc,tint,side){
  const paths=patch.map(path=>path.map(([x,y])=>new T.Vector2(x,y)));
  paths.forEach((path,i)=>{if((T.ShapeUtils.area(path)>0)===!!i)path.reverse()});
  const verts=paths.flat(),surface=k=>verts.map(pt=>loc(pt.x,pt.y,k));
  const a=surface(0),b=surface(-3);
  for(const tri of T.ShapeUtils.triangulateShape(paths[0],paths.slice(1))){
    p.face(tri.map(i=>a[i]),tint);
    p.face(tri.map(i=>b[i]).reverse(),side);
  }
  let q=0;for(const loop of paths){
    for(let i=0;i<loop.length;i++){
      const l=q+i,r=q+(i+1)%loop.length;
      p.face([b[l],b[r],a[r],a[l]],side);
    }q+=loop.length;
  }
}
function nameplate(p,kit,back){
  const word=back?'POWELL':'DALLAS',h=back?58:87,width=back?298:288;
  const base=back?1466:1372,spacing=back?13:8;
  const sizes=[...word].map(c=>max(...letters[c][0].map(v=>v[0])));
  const k=width/(sizes.reduce((a,b)=>a+b,0)+spacing*(sizes.length-1));
  let offset=-width/2;
  const surface=(x,y,q)=>torsoSurface(x,y,back)+q+4.15;
  for(let i=0;i<word.length;i++){
    const loc=(a,b,q)=>{const x=offset+a*k,y=base+h*b/100-(back?8:1.75)*(x/(width/2))**2;
      return [x,y,surface(x,y,q)];};
    inkPoly(p,letters[word[i]],loc,kit.letter,kit.line);
    offset+=(sizes[i]+spacing)*k;
  }
  const length=back?216:132,cy=back?1317:1284,cx=back?0:105;
  const outline=[[-2,76],[-2,102],[36,102],[44.5,98.5],[49,92],[49,-2],[28,-2],[28,84],[26,86],[16,86],[16,76]];
  for(let under of [true,false]){
    const loc=(a,b,q)=>{
      const x=cx+(a-23.5)*length/100,y=cy+(b-50)*length/100;
      return [x,y,surface(x,y,q)+(under?0:3.2)];
    };
    inkPoly(p,under?[outline]:letters['7'],loc,under?kit.line:kit.number,under?kit.line:kit.number);
  }
}
// A pin flag and a Dallas star replace sponsor patches on the golf edition.
function insignia(p,kit){
  for(let sign of S){
    const pt=(x,y,z)=>[x,y,torsoSurface(x,y)+z+2.9];
    const tag=kit.number;
    if(sign<0){
      p.tube([pt(-124,1493,1),pt(-124,1530,1)],2.15,tag,6);
      p.badge([[-124,1530],[-92,1522],[-124,1510]],2.6,4,tag,tag,pt);
      p.tube([pt(-135,1490,1),pt(-123,1488,1),pt(-106,1491,1)],2.1,tag,5);
    }else{
      p.badge(range(10,i=>{const a=i*PI/5,q=i%2?9:22;return [114+q*sin(a),1509+q*cos(a)]}),2,5,tag,kit.line,pt);
    }
  }
}
// Cross sections are perpendicular to the anatomical centreline, with
// independent radii along and across each muscle.
function limb(p,rows,tag,n=14){
  const rings=rows.map(([x,y,z,w,d,,h],i)=>{
    const c=V(x,y,z),a=rows[max(0,i-1)],b=rows[min(rows.length-1,i+1)];
    let axis=h?V(-h[0],h[1],h[2]):V(...a.slice(0,3)).sub(V(...b.slice(0,3)));
    axis.normalize();
    const side=axis.clone().cross(Z).normalize(),front=side.clone().cross(axis).normalize();
    return range(n,k=>{
      const t=k*TAU/n;
      return c.clone().addScaledVector(side,w*sin(t)).addScaledVector(front,d*cos(t)).toArray();
    });
  });
  joinRings(p,rings.reverse(),(i,j)=>rows[rows.length-j-2][5]||tag);
}
function playerArm(p,right){
  const c=right?
    [[-166,1637,-7,27,26,null,[0,1,0]],[-195,1626,-7,54,62,null,[0,1,0]],[-221,1605,-7,76,82,null,[0,1,0]],[-236,1580,-7,88,98,null,[-.06,1,0]],
     [-250,1544,-3,95,108,null,[-.12,1,0]],[-263,1500,0,96,105,null,[-.18,1,0]],[-274,1466,-3,90,96],
     [-292,1425,-6,82,88],[-307,1383,0,84,90],[-322,1335,-3,78,87],
     [-336,1284,-9,68,73],[-348,1240,-15,62,63],[-360,1203,-2,61,63],
     [-371,1184,20,66,66],[-389,1169,62,68,68],[-410,1153,119,64,61],
     [-430,1143,176,55,51],[-447,1135,230,46,40],[-452,1133,260,46,37],[-455,1137,285,41,34]]:
    [[168,1638,-9,27,31,null,[0,1,0]],[197,1626,-9,57,62,null,[0,1,0]],[221,1607,-9,79,82,null,[.05,1,0]],[243,1577,-9,87,98,null,[.05,1,0]],
     [256,1547,-12,95,107,null,[.105,1,0]],[272,1508,-22,98,104,null,[.205,1,.04]],[294,1481,-35,96,98,null,[.37,1,.09]],
     [316,1451,-49,88,92,null,[.50,1,.15]],[338,1415,-57,85,93,null,[.54,1,.19]],[364,1384,-69,80,88,null,[.59,1,.24]],
     [388,1352,-79,70,73,null,[.63,1,.15]],[409,1325,-81,62,62,null,[.61,1,-.18]],[427,1297,-66,63,61,null,[.58,1,-.84]],
     [440,1278,-37,66,67,null,[.41,1,-1.28]],[449,1253,1,70,67],[457,1225,47,63,60],
     [469,1192,103,54,52],[479,1163,153,47,43],[484,1148,184,43,40]];
  limb(p,c,'skin',18);
}
function ballHand(p){
  p.local([-460,1130,306],[-.08,0,0],null,()=>{
    p.ell([0,0,0],[61,34,75],'skin',14,7);
    p.ell([-32,5,4],[38,34,53],'skin',12,6);
  });
  // Fingers curl around the underside of the basketball.
  for(let [j,xx] of [-47,-15,16,46].entries()){
    const reach=[.78,.86,.82,.68][j],r=[15.7,16,15,13][j],x=-465+xx;
    const path=range(6,i=>{
      const t=i/5,a=mix(-.092,reach,t);
      const rad=sqrt(160*160-(xx*(1+.25*t))**2);
      return [x+xx*.25*t,1303-rad*cos(a),349+rad*sin(a)];
    });
    p.tube(path,[r*1.14,r*1.14,r*1.01,r*.96,r*.86,r*.78],'skin',9);
    p.ell(path.at(-1),[r*.79,r*.80,r*.77],'skin',9,4);
  }
  p.tube([[-502,1131,277],[-528,1155,302],[-558,1179,326],[-578,1199,350],[-585,1221,366]],[28,25,21,18,14],'skin',10);
  p.ell([-585,1221,366],[14,14,14],'skin',8,5);
}
function leatherBall(p){
  const R=147;
  p.local([-465,1303,349],[-.24,.29,-.49],null,()=>{
    p.ell([0,0,0],[R,R,R],'leather',36,22,true);
    const paths=[
      a=>[0,cos(a),sin(a)],
      a=>[sin(a),0,cos(a)],
      s=>a=>{const x=s*(.49+.28*cos(a)**2),h=sqrt(1-x*x);return [x,h*cos(a),h*sin(a)]}
    ];
    for(let f of [paths[0],paths[1],paths[2](-1),paths[2](1)]){
      const path=range(61,i=>f(i*TAU/60).map(q=>q*(R-.75)));
      p.tube(path,3.85,'seam',6);
    }
  });
}
function waistband(p,kit){
  p.loft([[1014,182,137,kit.shadow],[1020,188,141,kit.main],[1039,190,145,kit.high],
    [1059,190,145,kit.shadow],[1065,186,142,kit.main]],32,.83);
  p.loft([[1053,191,145,kit.shadow],[1056,191,145,kit.main]],32,.83);
  star(p,0,1039,150,25,kit.number,kit.stripe,6);
}
function shorts(p,kit,s){
  // The upper half shares a centre seam. Each hem is a separate oval.
  const rows=[
    [598,129,120,117,0,0],[606,128,122,119,0,0],[616,128,122,119,0,0],
    [630,128,121,119,0,0],[637,127,121,119,0,0],[675,125,120,122,0,0],
    [738,123,120,131,.03,-5],[782,121,121,136,.1,-6],[805,120,120,139,.22,-8],
    [835,118,120,147,.88,-10],[898,115,115,150,1,-12],[967,108,108,147,1,-6],
    [1014,95,95,139,1,-3],[1036,92,92,136,1,-2]];
  function at(i,j,offset=0){
    const [y,c,w,d,t,z0]=rows[j];
    const a=PI*(i-4)/16,h=PI*min(i,24)/24,side=sin(a);
    const fold=(3*sin(a*8+.48*j)+4*sin(a*5-.33*j)+3*cos(a*3+.19*j))*smooth(abs(side)*1.14)*(1-t);
    const x0=c+(w+fold)*signedPow(side,.86),z1=(d+fold)*signedPow(cos(a),.85);
    const x1=(c+w)*signedPow(sin(h),.76),z2=i<=24?d*signedPow(cos(h),.82):d*((i-24)/4-1);
    const x=mix(x0,x1,t);
    return [x+offset*side,y+(1-t)*(11*cos(2*a)-7*s*side+5*sin(5*a+.7*s)),z0+mix(z1,z2,t)+offset*cos(a)];
  }
  const rings=rows.map((r,j)=>range(32,i=>at(i,j)));
  joinRings(p,rings,(i,j)=>j===0?kit.shadow:j===1?kit.trim:j===2?kit.stripe:j===3?kit.line:kit.main,false);
  p.face(rings[0].slice().reverse(),kit.shadow);
  p.face(rings.at(-1).slice(0,25),kit.main);
  // Tapered Dallas side inserts, edged with contrast piping.
  const band=(j,f)=>at(12+f*(1.05+2.75*sat((810-rows[j][0])/167)),j,4.6);
  for(let j=0;j<rows.length-1;j++){
    for(let i=-5;i<5;i++){
      p.face([band(j,i/5),band(j,(i+1)/5),band(j+1,(i+1)/5),band(j+1,i/5)],
        i===-5||i===4?kit.trim:kit.stripe);
    }
  }
  for(let side of S)p.tube(range(rows.length,j=>band(j,side)),2.6,kit.line,5);
  // Small shield on the outside of each leg.
  p.local([247,693,9],[0,PI/2-.19,.04],null,()=>{
    p.disc(0,0,1,47,15,kit.line,20,kit.stripe);
    p.disc(0,0,3,42,4,'navy',20,'white');
    p.disc(0,0,4,36,2,'royal',20,'navy');
    star(p,0,1,7,31,'white','ice',3);
  });
  // Star detail on the front hip.
  if(s>0)p.local([143,955,116],[-.04,.40,0],null,()=>star(p,0,0,7,20,kit.number,kit.stripe,5));
}
function leg(p){
  p.loft([[148,47,49,'skin',211,4],[242,53,55,'skin',203,-9],[305,61,67,'skin',200,-14],
    [379,80,92,'skin',194,-21],[431,84,88,'skin',189,-14],[469,79,77,'skin',184,-1],
    [508,75,79,'skin',179,11],[536,79,86,'skin',176,17],[570,84,84,'skin',168,15],
    [624,88,94,'skin',155,3],[703,96,101,'skin',141,0],[758,96,104,'skin',129,-6]],18,.89,0,
    ([x,y,z],a,j)=>[x+5*sin(2*a)*g(j-3,2),y+6*sin(a+.3)*sin(j*.6),z+8*g(j-7,1.12)*max(0,cos(a*2.6))]);
}
function socks(p){
  p.loft([[84,61,68,'crystal',214,5],[159,61,66,'white',210,1],
    [193,63,65,'crystal',207,-4],[202,66,69,'white',206,-6],[214,64,66,'white',205,-7],
    [250,65,68,'navy',202,-9],[261,66,69,'white',201,-10],[267,66,69,'royal',201,-11],
    [279,67,70,'white',200,-12],[296,70,74,'crystal',200,-14],[301,69,73,'white',200,-15]],16,.95);
  p.local([207,228,59],null,null,()=>star(p,0,0,1,15,'navy','navy',3));
}
function courtShoe(p){
  // A high-top golf shoe with a court sole, eight studs and a padded collar.
  const last=([x,y,z])=>[x*(1+.093*sin(.014*(z-20)))+max(0,z)*.025,y+21*sat((z-167)/78)**2,z];
  p.loft([[10,83,163,'sole',0,67],[14,93,173,'navy',0,67],[23,95,175,'sky',0,67],
    [27,96,175,'crystal',0,67],[36,97,177,'white',0,67],[54,97,175,'satin',0,67],
    [59,96,172,'navy',0,67]],24,.72,0,last);
  p.loft([[55,93,170,'royal',0,67],[70,94,169,'royal',0,67],[79,92,163,'white',0,66],
    [94,89,152,'snow',0,57],[106,86,126,'crystal',0,34],
    [129,85,107,'white',0,15],[161,80,88,'navy',0,0],
    [176,79,82,'royal',0,-3],[185,75,78,'navy',0,-2],[188,67,71,'navy',0,-1]],24,.77,0,last);
  for(let sign of S){
    for(const z of [-62,14,104,175])p.tube([[sign*53,15,z],[sign*53,0,z]],[15,11.7],'navy',7);
    p.local([0,0,0],null,[sign,1,1],()=>{
      const side=(pts,x,d,col,edge)=>p.badge(pts.map(([z,y])=>[-z,y]),x,d,col,edge,
        (a,y,k)=>[k+.073*(-a)-.083*(y-54),y,-a]);
      side([[-56,54],[-55,127],[-28,172],[42,167],[128,102],[158,62],[71,58]],95,19,'royal','blueLo');
      side([[-50,61],[-43,119],[-9,150],[51,133],[107,85],[140,64],[62,65]],97,8,'white','sky');
      side([[-42,58],[-1,85],[61,104],[116,89],[83,86],[9,60]],99,8,'navy','navy');
      side([[6,59],[77,83],[110,79],[89,70],[68,58]],100,6,'royal','royal');
      if(sign>0)p.local([93,120,-14],[0,PI/2-.081,.079],null,()=>{
        p.disc(0,0,5,30,12,'navy',16,'ice');
        p.disc(0,0,6,26,3,'royal',16);
        star(p,0,0,8,22,'snow','white',3);
      });
    });
  }
  const tongue=(u,t,b=0)=>{
    const v=2*u-1;
    return [(56-7*t)*v,103+77*t-12*t*(1-t)-17*v*v+b,190-108*t-27*v*v+.64*b];
  };
  p.grid((u,t)=>tongue(u,t,5),8,6,'white');
  p.grid((u,t)=>tongue(u,t,-16),8,6,'satin',true);
  for(const u of [0,1]){
    p.grid((t,h)=>tongue(u,t,mix(5,-16,h)),6,1,'navy',!!u);
    p.tube(range(8,i=>tongue(u,i/7,4)),5.7,'royal',6);
  }
  for(const t of [0,1])p.grid((u,h)=>tongue(u,t,mix(5,-16,h)),8,1,t?'royal':'ice',!t);
  for(let j=0;j<4;j++){
    const t=.102+j*.206;
    for(const sign of S){
      const step=(f,d)=>tongue(.5+sign*(f-.5)*.82,t+.13*f,d);
      p.tube([step(0,2),step(.14,10),step(.5,sign>0?16:10),step(.86,9),step(1,2)],4.65,sign>0?'royal':'blueLo',6);
      p.ell(step(0,4),[7,6,7],'navy',6,3);
    }
  }
  p.tube([[-26,177,88],[0,183,96],[26,177,88]],4,'navy',6);
  // Reinforced heel pull and inset number.
  p.tube([[0,54,-104],[0,98,-97],[0,147,-88],[0,188,-81],[0,193,-74]],
    [15,17,16,15,14],['navy','royal','navy','sky'],6);
  p.local([0,116,-110.3],[.19,PI,0],null,()=>{
    inkPoly(p,letters['7'],(x,y,t)=>[(x-23)*.46,(y-50)*.46,t],'white','navy');
  });
}
// The gloved left hand has a broad loop closure, a padded palm and a
// separate curled path for each digit around the top of the grip.
function glove(p){
  const cuff=V(478,1167,147),axis=V(9,-26,41).normalize();
  const c=t=>cuff.clone().addScaledVector(axis,t).toArray();
  p.tube([-20,-15,-8,11,18,25,31].map(c),[48,52,52,54,54,52,47],['navy','royal','white','navy','sky','white'],16);
  p.local([504,1146,223],[.116,.13,-.10],null,()=>{
    p.ell([-4,-2,-19],[55,52,67],'crystal',14,7);
    p.ell([0,6,19],[67,46,68],'white',16,8);
    p.ell([4,12,34],[65,38,43],'white',14,6);
  });
  p.local([494,1193,208],[-1.25,.06,-.12],null,()=>{
    p.badge([[-34,-21],[37,-21],[42,13],[26,23],[-32,22]],6,13,'navy','ice');
    p.disc(5,1,9,21,6,'royal',14);
    star(p,5,1,11,17,'white','white');
  });
  for(let [i,x] of [-45,-15,15,43].entries()){
    const len=[88,101,91,72][i],r=[15.6,16.7,15.3,13.9][i];
    const at=(offset,k,z)=>[504+x*k,1163-offset*len,262+z-abs(x)*.14];
    const path=[at(.0,1,0),at(.12,1,24),at(.37,.96,35),at(.77,.89,34),at(.96,.73,20),at(1,.54,5)];
    p.tube(path,[r*1.15,r*1.12,r*1.04,r*.95,r*.88,r*.8],['white','snow','white','crystal','satin'],9);
    p.ell(path.at(-1),[r*.78,r*.81,r*.83],'crystal',8,4);
    p.tube([at(.034,1,-26),at(-.24,1,0),at(-.125,1,21)],3.1,'satin',5);
    if(i<3)p.tube([[x+519,1182,268],[x+518,1162,292],[x+518,1135,304],[x*.95+518,1107,302]],1.35,'ice',5);
  }
  p.tube([[476,1153,194],[458,1141,224],[445,1115,244],[448,1093,263],[461,1085,277]],
    [29,26,22,19,16],['white','satin','white','white'],9);
  p.ell([461,1085,277],[16,16,16],'white',8,4);
}
const ferrule=V(588,62,390),endcap=V(504,1134,259);
function driverHead(p){
  p.local([659,0,391],[0,-.55,0],null,()=>{
    p.loft([[0,50,34,'sole',8,8],[4,76,52,'royal',5,4],[11,87,63,'steel',5,2],
      [18,94,70,'carbon',3,-2],[33,98,75,'navy',1,-5],[51,98,76,'crown',1,-6],
      [64,93,71,'carbon',0,-8],[74,82,59,'carbon',0,-10],[81,60,37,'crown',3,-5],
      [85,24,19,'crown',6,-2]],24,.78,0,([x,y,z])=>[x,y+max(0,y-42)*z*.003,min(51-.114*(y-45),z)]);
    p.tube(range(17,i=>{let a=PI*(.36+i*1.28/16);
      return [2+98*signedPow(sin(a),.78),32+6*cos(a),-5+75*signedPow(cos(a),.78)]}),3.5,'sky',6);
    p.local([0,85,10],[-PI/2+.112,0,0],null,()=>{
      star(p,2,0,3,12,'snow','sky',2);
      p.tube([[-34,-38,-6],[0,-51,-9],[36,-38,-6]],2,'royal',5);
    });
  });
}
function shaftAndFace(p){
  const along=t=>ferrule.clone().lerp(endcap,t).toArray();
  p.tube([-.007,.015,.039,.048,.052,.119,.125,.733,.745,.768,.812,.818,.837].map(along),
    [16,15,12,12,8,8,8,10,10,10,10,10,10],['steel','graphite','royal','navy','chrome','sky','silver','navy','royal','graphite','white','navy'],12);
  p.local([659,0,391],[0,-.55,0],null,()=>{
    const shape=[[-77,27],[-62,16],[-35,12],[50,14],[75,23],[81,40],[77,57],[62,67],[26,71],[-42,69],[-64,64],[-76,53]];
    const at=(x,y,z=0)=>[x,y,58.4-.115*(y-45)-.00086*x*x+z];
    p.badge(shape,0,13,'steel','groove',at);
    p.badge(shape.map(([x,y])=>[x*.96,42+(y-42)*.86]),2.1,5,'silver','chrome',at);
    for(let i=0;i<7;i++){
      const y=22+i*6.4,w=i===0?46:i===6?52:64;
      p.tube(range(9,j=>at(w*(j/4-1),y,3)),.96,'groove',4);
    }
  });
}
function handle(p){
  const d=endcap.clone().sub(ferrule).normalize();
  p.local(endcap,Q().setFromUnitVectors(Y,d),null,()=>{
    p.loft([[-248,11,11,'navy'],[-246,16,16,'royal'],[-235,16,16,'silver'],[-231,16,16,'graphite'],
      [-116,18,18,'navy'],[-65,18,18,'royal'],[-52,18,18,'navy'],[-12,20,20,'sky'],[-5,20,20,'navy'],[0,17,17,'navy']],12);
    for(let i=0;i<6;i++){
      p.tube(range(13,j=>[17*cos(j*PI/6),-213+23*i+16*j/12,17*sin(j*PI/6)]),1.55,'navy',5);
    }
  });
}
function uniformKit(blue){
  return blue?{main:'royal',shadow:'blueLo',high:'blueMid',stripe:'navy',trim:'sky',letter:'white',number:'snow',line:'ice',piping:'white'}:
    {main:'white',shadow:'crystal',high:'snow',stripe:'navy',trim:'royal',letter:'navy',number:'royal',line:'ice',piping:'royal'};
}
function piece(parent,name,fn,mat=std,k=0,position=[0,0,0],rotation=null,side=1){
  const b=new Part(parent,name,mat);
  b.local([0,0,0],null,[side*.001,.001,.001],()=>b.local(position,rotation,null,()=>fn(b)));
  soften(b,k);
  return b.done();
}
function sculptHead(parent,eyeY,eyeZ){
  function portrait(name,fn,mat=skinMat,k=.68){
    piece(parent,name,fn,mat,k,[0,eyeY,eyeZ],[-.022,.055,-.016]);
  }
  portrait('Face',faceBase,skinMat,.61);
  portrait('Nose',nose,skinMat,.77);
  portrait('Brows and eyelids',sockets,skinMat,.45);
  portrait('Eyes',eyeSurface,lens,.87);
  portrait('Smile',grin,skinMat,.8);
  portrait('Goatee',beard,hairMat,.64);
  portrait('Hair',curls,hairMat,.68);
}
function dressChest(parent,kit,y){
  piece(parent,'Neck',neck,skinMat,.67,[0,y,0]);
  const shirt=piece(parent,'Jersey',p=>jersey(p,kit),std,.44,[0,y,0]);
  piece(parent,'Dallas 7',p=>nameplate(p,kit,false),std,0,[0,y,0]);
  piece(parent,'Powell 7',p=>nameplate(p,kit,true),std,0,[0,y,0],[0,PI,0]);
  piece(parent,'Chest patches',p=>insignia(p,kit),std,0,[0,y,0]);
  return shirt;
}
export function makePowell({uniform='white'}={}){
  const root=new T.Group();root.name='Dwight Powell';
  const kit=uniformKit(uniform==='blue');
  sculptHead(root,1895,8);
  dressChest(root,kit,0);
  piece(root,'Arm.R',p=>playerArm(p,true),skinMat,.69);
  piece(root,'Arm.L',p=>playerArm(p,false),skinMat,.69);
  piece(root,'Hand.R',ballHand,skinMat,.72);
  piece(root,'Basketball',leatherBall,synthetic,.48);
  piece(root,'Waistband',p=>waistband(p,kit),std,.52);
  for(const s of S){
    const side=s<0?'.R':'.L';
    function mirror(name,fn,m=std,smooth=.58,origin=[0,0,0],angles=[0,0,0]){
      piece(root,name+side,p=>p.local([0,0,0],null,[s,1,1],()=>p.local(origin,angles,null,()=>fn(p,kit,s))),m,smooth);
    }
    mirror('Shorts',shorts,std,.44);
    mirror('Leg',leg,skinMat,.69);
    mirror('Sock',socks);
    mirror('Golf shoes',courtShoe,synthetic,.33,[215,0,s>0?5:-25],[0,s>0?.236:.306,0]);
  }
  piece(root,'Glove.L',glove,synthetic,.68);
  piece(root,'Driver · crown',driverHead,synthetic,.63);
  piece(root,'Driver · titanium',shaftAndFace,brushed,.31);
  piece(root,'Driver · grip',handle,synthetic,.3);
  return root;
}

// The on-course meshes are built around pivots, in millimetres. Each limb
// extends down its local Y axis. The portrait keeps its separate one-hand pose.
function upperArm(p){
  p.loft([[-360,12,14,'skin'],[-345,44,48,'skin'],[-314,60,61,'skin'],
    [-276,62,64,'skin',0,-7],[-230,71,77,'skin',0,-5],[-184,80,86,'skin',0,3],
    [-145,82,89,'skin',1,4],[-108,82,90,'skin',3,1],[-70,90,96,'skin',4,-2],
    [-25,98,104,'skin',0,-2],[11,96,101,'skin',-3,-4],[47,81,88,'skin',-9,-6],
    [78,54,64,'skin',-16,-7],[92,21,27,'skin',-23,-7]],18,.97);
}
function lowerArm(p,gloved){
  p.loft([[-349,28,26,'skin'],[-328,42,39,'skin'],[-292,42,39,'skin'],
    [-235,46,43,'skin',0,2],[-171,54,53,'skin',0,5],[-115,65,63,'skin',0,6],
    [-78,69,68,'skin',0,4],[-46,67,66,'skin',0,1],[-13,62,61,'skin',0,-2],
    [14,58,57,'skin',0,-3],[35,45,41,'skin'],[52,21,19,'skin']],18,.94);
  if(gloved)p.loft([[-340,45,43,'navy'],[-330,49,47,'white'],[-308,50,47,'royal'],
    [-300,50,47,'navy'],[-295,50,47,'white'],[-282,49,46,'ice'],[-279,44,42,'white']],16,.94);
}
function gripHand(p,gloved){
  const main=gloved?'white':'skin',low=gloved?'crystal':'skinWarm',light=gloved?'snow':'skinLit';
  p.ell([37,1,-10],[41,55,52],main,14,8,true);
  p.ell([29,4,-33],[47,48,27],low,12,8,true);
  for(let i=0;i<4;i++){
    const h=36-24*i,r=[14,14.5,14,12.5][i];
    const path=[[53,h,6],[46,h+1,31],[25,h+2,46],[1,h+2,46],[-21,h+1,35],[-30,h,15],[-26,h,5]];
    p.tube(path,[r*1.35,r*1.22,r*1.12,r,r,.91*r,r*.72],[main,main,light,main,main,low],9);
    p.ell(path.at(-1),[r*.8,r*.8,r*.77],low,8,5);
    p.ell([44,h,31],[17,14,16],main,8,5,true);
  }
  p.tube([[54,24,-17],[35,35,-43],[9,33,-51],[-16,20,-45],[-34,0,-26],[-41,-14,-9]],
    [24,23,20,18,17,13],main,10);
  p.ell([-41,-14,-9],[14,14,14],light,9,5,true);
  if(gloved)p.local([73,5,-8],[0,1.79,0],null,()=>{
    p.badge([[-26,-19],[20,-21],[28,0],[20,22],[-26,22]],5,11,'navy','ice');
    p.disc(0,1,7,18,4,'royal',14);
    star(p,0,1,9,14,'snow');
  });
}
function thighMuscle(p){
  p.loft([[-524,25,29,'skin'],[-504,55,58,'skin'],[-477,75,79,'skin',0,3],
    [-448,80,86,'skin',0,5],[-415,84,86,'skin',0,2],[-368,85,88,'skin'],
    [-311,78,84,'skin'],[-266,62,61,'skin'],[-239,27,29,'skin']],18,.94);
}
function calf(p){
  p.loft([[-303,48,52,'skin',0,-8],[-243,59,65,'skin',0,-13],[-184,76,86,'skin',0,-19],
    [-135,80,86,'skin',0,-15],[-80,76,78,'skin',0,-5],[-43,73,78,'skin',0,4],
    [-8,79,85,'skin',0,6],[21,76,79,'skin',0,5],[44,63,66,'skin',0,1],[66,31,33,'skin']],18,.94);
  p.local([-200,-543,1],null,null,()=>socks(p));
}
// Find the supporting point of the rear shoe as it rolls from studs
// to the curved toe. Only the bottom edge can contact the ground.
function soleSupport(foot){
  const pos=foot.children[0].geometry.attributes.position,points=[];
  for(let i=0;i<pos.count;i++){
    if(pos.getY(i)<-.083&&pos.getZ(i)>.15)points.push(V().fromBufferAttribute(pos,i));
  }
  return rotation=>{
    const up=Y.clone().applyQuaternion(rotation.clone().invert());
    let low=0;
    for(const p of points)low=min(low,p.dot(up));
    return -low;
  };
}
function clubGrip(p){
  p.loft([[-149,12,12,'royal'],[-144,17,17,'ice'],[-136,17,17,'graphite'],[-128,17,17,'navy'],
    [-59,18,18,'royal'],[-47,18,18,'navy'],[105,20,20,'sky'],[117,21,21,'navy'],
    [128,21,21,'white'],[133,21,21,'navy'],[137,18,18,'navy']],14);
  for(let j=0;j<8;j++)p.tube(range(13,i=>[18*cos(i*PI/6),-124+27*j+16*i/12,18*sin(i*PI/6)]),1.6,'graphite',5);
}
function clubShaft(p){
  p.loft([[-1000,6,6,'graphite'],[-964,6,6,'royal'],[-949,6,6,'silver'],[-885,7,7,'sky'],
    [-871,7,7,'steel'],[-277,9,9,'navy'],[-251,9,9,'royal'],[-233,10,10,'white'],
    [-225,10,10,'graphite'],[0,10,10,'navy']],12);
}

// Weight the cloth between the two joints so the shirt tucks in and the
// centre seam stays closed as the hips turn independently of the shoulders.
function bindCloth(group,hips,joint,weight){
  const surface=group.children[0],geometry=surface.geometry;
  const position=geometry.attributes.position;
  const indices=new Uint16Array(4*position.count),weights=new Float32Array(4*position.count);
  for(let i=0;i<position.count;i++){
    const w=weight(position.getX(i),position.getY(i));
    indices[4*i+1]=1;
    weights[4*i]=1-w;weights[4*i+1]=w;
  }
  geometry.setAttribute('skinIndex',new T.Uint16BufferAttribute(indices,4));
  geometry.setAttribute('skinWeight',new T.Float32BufferAttribute(weights,4));
  const mesh=new T.SkinnedMesh(geometry,surface.material);
  mesh.name=surface.name;mesh.receiveShadow=true;
  group.remove(surface);group.add(mesh);
  mesh.bind(new T.Skeleton([hips,joint]));
}

export function makeGolfer(metresPerUnit=1,id='powell'){
  const kit=uniformKit(id==='powell-blue');
  const model=new T.Group();model.name='Dwight Powell';
  function bone(parent,name){
    const b=new T.Bone();b.name=name;parent.add(b);return b;
  }
  const hips=bone(model,'Pelvis'),chest=bone(hips,'Chest'),head=bone(chest,'Head');
  chest.position.y=.041;
  const shirt=dressChest(chest,kit,-1041);
  sculptHead(head,164,22);
  piece(hips,'Waistband',p=>waistband(p,kit),std,.52,[0,-1000,0]);
  const limbs=S.map(s=>{
    const suffix=s<0?'.R':'.L',gloved=s>0;
    const upper=piece(chest,'Arm'+suffix,upperArm,skinMat,.72,[0,0,0],null,s);
    const fore=piece(upper,'Forearm'+suffix,p=>lowerArm(p,gloved),skinMat,.71);
    const hand=piece(fore,gloved?'Glove.L':'Hand.R',p=>gripHand(p,gloved),
      gloved?synthetic:skinMat,.67,[0,0,0],null,s);
    const thigh=bone(hips,'Thigh'+suffix);
    thigh.position.set(s*.117,-.014,0);
    piece(thigh,'Quadriceps'+suffix,thighMuscle,skinMat,.74);
    const cloth=piece(hips,'Shorts'+suffix,p=>shorts(p,kit,s),std,.44,[0,-1000,0],null,s);
    const shin=piece(thigh,'Shin'+suffix,calf,skinMat,.68,[0,0,0],null,s);
    const foot=piece(shin,'Shoe'+suffix,courtShoe,synthetic,.33,[0,-118,0],null,s);
    return {s,upper,fore,hand,thigh,shin,foot,cloth,supportHeight:s<0?soleSupport(foot):null};
  });
  model.updateMatrixWorld(true);
  bindCloth(shirt,hips,chest,(_,y)=>smooth((y-.008)/.153));
  for(const {cloth,thigh} of limbs){
    bindCloth(cloth,hips,thigh,(x,y)=>smooth((-.052-y)/.195)*smooth((abs(x)-.059-y*.40)/.083));
  }
  const grip=piece(model,'Grip',clubGrip,synthetic,.34);
  const shaft=piece(grip,'Shaft',clubShaft,brushed,.43);
  // Retain the taller stance and fold the club behind the shoulders at
  // full power. Both uniforms use the game's normal shot and putt timing.
  return makeSwingRig(metresPerUnit,{model,hips,chest,head,limbs,grip,shaft},{
    hipHeight:.952,thighLength:.452,shinLength:.425,ankleHeight:.118,toeDepth:.209,
    neckPivot:[0,.690,-.014],shoulderX:.222,shoulderY:.510,armLength:.383,foreLength:.365,
    headTilt:.241,stanceExtra:.048,handRise:.257,handDepth:.205,wristSet:1.28,
    extension:.071,addressLean:.11,
  });
}
