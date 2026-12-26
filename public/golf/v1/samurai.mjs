/**
 * Samurai · The Landing Spot
 * The public entry point matches public/golf/v1/golfer.mjs.
 * Model space is metres, +Y up, +Z forward, +X toward the target.
 * Parts are batched at build time. Motion only updates joint transforms.
 */
import * as T from './vendor/three.module.min.js';
import {clubParts,makeClubHead} from './club-models.mjs?v=clubs-2';

const {PI,sin,cos,abs,sqrt,max,min,pow}=Math, TAU=PI*2;
const V=(...v)=>new T.Vector3(...v),Q=()=>new T.Quaternion(),E=(...a)=>new T.Euler(...a);
const v=a=>a.isVector3?a.clone():V(...a);
const X=V(1,0,0),Y=V(0,1,0),Z=V(0,0,1);
const sat=a=>max(0,min(a,1)),mix=(x,y,t)=>x+(y-x)*t,smooth=t=>(t=sat(t),t*t*(3-2*t));
const clamp=(t,a,b)=>min(b,max(a,t));
const range=(n,fn)=>Array.from({length:n},(_,i)=>fn(i));
const signedPow=(x,k)=>Math.sign(x)*pow(abs(x),k);
const S=[-1,1], size=1.83/1.35;
const pal={
 void:0x0c101b, ink:0x141b2d, coal:0x202838, navy:0x253448, lacquer:0x31435a,
 blue:0x435b74,steel:0x62788b,edge:0x94a7af,linen:0xeee3c8,white:0xfff6de,
 light:0xf6f3e9,grey:0xc6c8bd,glove:0xf6ebd4,leather:0x582331,
 wine:0x721e2c,damask:0xa32829,red:0xd73925,hot:0xf9552d,orange:0xff8750,
 umber:0x92512a,bronze:0xc27a34,gold:0xeeb34e,sun:0xffd773,shine:0xffedaa,
 eye:0xffe477,shadow:0x100e17,rubber:0x2c2831,silver:0xbbc8ce,
};
const colour=Object.fromEntries(Object.entries(pal).map(([k,c])=>[k,new T.Color(c)]));
const std=new T.MeshStandardMaterial({name:'Lacquer and cloth',vertexColors:true,roughness:.51,metalness:.065,emissive:0x111622,emissiveIntensity:.70});
const glow=new T.MeshStandardMaterial({name:'Amber',vertexColors:true,roughness:.32,emissive:0xffae2b,emissiveIntensity:1.45});
const gold=new T.MeshStandardMaterial({name:'Gilt',vertexColors:true,roughness:.34,metalness:.27,emissive:0x8e5316,emissiveIntensity:.61});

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

// The same three tee marks appear on the shoulder, glove and waist clasp.
function mon(p,x,y,z,r,fill='gold',back='ink',ring='bronze'){
  p.disc(x,y,z,r,.005,ring,16,'umber');
  p.disc(x,y,z+.0013,r*.87,.002,back,16);
  for(let i=0;i<3;i++){
    const a=i*TAU/3;
    p.disc(x+r*.394*sin(a),y+r*.394*cos(a),z+.0027,r*.248,.0018,fill,8);
  }
}

// A deeply undercut visor, stepped neck guard and a hammered crescent.
function helmet(p){
  p.loft([[-.153,.105,.094,'void',0,.016],[-.107,.152,.148,'ink'],[-.038,.183,.175,'void',0,.015],
    [.039,.182,.172,'ink',0,.003],[.119,.158,.146,'ink']],16,.75);
  // Dark indigo underhood and turned collar folds
  p.loft([[-.212,.091,.091,'ink'],[-.171,.132,.127,'navy'],[-.145,.154,.134,'coal'],[-.097,.166,.151,'ink']],14,.87);
  const dome=[[.049,.213,.209,'ink'],[.077,.219,.214,'lacquer'],[.118,.210,.205,'lacquer'],
    [.163,.192,.187,'navy'],[.201,.161,.157,'navy'],[.232,.116,.114,'ink'],[.251,.059,.058,'ink'],[.257,.02,.02,'ink']];
  p.loft(dome,32,1,0,([x,y,z])=>[x,y,z-.008]);
  for(let i=0;i<16;i++){
    const t=i*TAU/16;
    const pts=dome.slice(1,-1).map(([y,w,d],j)=>[(w+.0025)*sin(t),y+.0015*j,(d+.0025)*cos(t)-.008]);
    p.tube(pts,[.006,.006,.006,.0055,.005,.0037],i%4===0?'bronze':'blue',5);
    p.ell([.218*sin(t+.18),.101,.212*cos(t+.18)-.008],[.0065,.0065,.0065],'gold',6,3);
  }
  p.loft([[.243,.063,.063,'umber',0,-.008],[.255,.065,.065,'gold',0,-.008],[.262,.057,.057,'ink',0,-.008],
    [.264,.045,.045,'bronze',0,-.008],[.271,.038,.038,'sun',0,-.008],[.273,.025,.025,'void',0,-.008]],16);
  p.loft([[.039,.22,.219,'bronze',0,-.008],[.046,.224,.221,'gold',0,-.008],[.052,.225,.222,'ink',0,-.008],[.077,.224,.220,'blue',0,-.008],[.083,.221,.218,'navy',0,-.008]],28);
  // Shikoro consists of four individual fan-shaped lames.
  for(let j=0;j<4;j++){
    let r=.222+j*.016, y=.068-j*.046,begin=1.255+.035*j;
    const f=(u,t,o=0)=>{
      const a=begin+(TAU-begin*2)*u,curve=cos(a);
      const rad=r+.03*(1-t)+o;
      return [rad*sin(a),y-.060*(1-t)+curve*(.030+.009*j)+.011*pow(abs(2*u-1),9),rad*curve*(.97+.026*j)-.015];
    };
    const bands=[[0,.065,'ink'],[.065,.14,j===3?'gold':'blue'],[.14,.245,j===3?'red':'ink'],[.245,.94,j%2?'navy':'lacquer'],[.94,1,'coal']];
    for(const [a,b,k] of bands)p.grid((u,t)=>f(u,mix(a,b,t)),20,1,k);
    p.grid((u,t)=>f(u,t,-.012),20,1,'ink',true);
    for(let t of [0,1])p.grid((u,m)=>f(u,t,-.012*m),20,1,t?'blue':'void',!t);
    for(let u of [0,1])p.grid((t,m)=>f(u,t,-.012*m),1,1,'bronze',!!u);
    for(let n=0;n<6;n++)for(let h of [-1,1]){
      const u=(n+.5)/6+h*.009;
      p.tube([f(u-.004*h,.82,.0025),f(u+.003*h,.37,.0028)],.0053,j===2?'hot':j===3?'wine':'red',5);
    }
    for(let u of [.015,.985])p.ell(f(u,.53,.002),[.007,.007,.007],'gold',6,3);
  }
  // Brim curls up at the outer ends and dips between the eyes.
  const brow=(u,t,d=0)=>{
    const a=(u*2-1)*1.3,s=sin(a),c=cos(a);
    return [s*mix(.203,.263,t),.069-.016*t+.009*c-.025*pow(max(c,0),7)*t+.018*s*s*t+d,c*mix(.184,.275,t)+.003];
  };
  p.grid((u,t)=>brow(u,t),22,2,'navy',true);
  p.grid((u,t)=>brow(u,t,-.019),22,1,'wine');
  p.grid((u,t)=>brow(u,1,-.018+t*.018),22,1,'ink');
  p.tube(range(23,i=>brow(i/22,1,-.003)),.005,'gold',5);
  p.tube(range(23,i=>brow(i/22,1,-.015)),.004,'red',5);
  for(let side of S)p.local([0,0,0],null,[side,1,1],()=>{
    // Reverse-folded side guards
    p.local([.196,.021,.119],[.14,.69,-.27],null,()=>{
      const shape=[[-.049,-.055],[-.036,-.07],[.026,-.063],[.06,-.046],[.072,.021],[.061,.045],[-.012,.043],[-.043,.021]];
      p.badge(shape,.005,.024,'bronze','ink');
      p.badge(shape.map(([x,y])=>[x*.93,y*.92]),.009,.007,'navy','gold');
      mon(p,.012,-.010,.012,.034,'sun','wine','gold');
    });
    p.tube([[.188,.008,.109],[.165,-.068,.118],[.089,-.157,.153],[.042,-.181,.143]],.011,'damask',7);
    p.tube([[.179,.008,.126],[.153,-.058,.142],[.076,-.140,.174]],.005,'hot',6);
  });
  // Red-lined throat armour under the menpo.
  p.loft([[-.187,.082,.043,'ink',0,.097],[-.166,.114,.058,'wine',0,.103],[-.154,.121,.061,'void',0,.1]],12,.72);
  // Swept cheeks, ridged bridge, deep vents and bronze fangs.
  const shape=[[0,-.018,.025],[.042,-.039,.007],[.097,-.022,-.007],[.146,.002,-.045],[.17,-.023,-.077],
    [.151,-.080,-.036],[.108,-.14,-.005],[.056,-.167,.005],[0,-.17,.006]];
  for(const s of S)p.local([0,0,0],null,[s,1,1],()=>{
    const map=(x,y,z)=>[x,y,z-.18*x];
    p.badge(shape,.195,.050,'damask','wine',map);
    // Multi-plane cheek and jaw.
    const edge=shape.map(([x,y,z])=>map(x,y,.196+z));
    const center=[.082,-.073,.217],nose=[0,-.071,.248];
    for(let i=0;i<edge.length-1;i++)p.face([edge[i+1],edge[i],center],['red','red','hot','damask','wine','damask','red','wine'][i]);
    p.face([nose,center,edge[0]],'damask');p.face([edge[8],center,nose],'wine');
    p.badge([[.018,-.035],[.082,-.056],[.138,-.020],[.095,-.064],[.049,-.07]],.223,.011,'hot','damask',(x,y,z)=>[x,y,z-.60*Math.max(0,x-.075)]);
    p.badge([[0,-.091],[.077,-.078],[.113,-.065],[.085,-.108],[.045,-.122],[0,-.118]],.245,.014,'void','wine',(x,y,z)=>[x,y,z-.46*x]);
    p.tube([[.088,-.118,.196],[.103,-.098,.211],[.118,-.068,.217],[.127,-.048,.214]],[.014,.012,.007,.0005],['bronze','gold','shine'],6);
    for(let j=0;j<3;j++){
      let x=.014+j*.02;
      p.tube([[x,-.093+j*.0035,.248-.46*x],[x+.003,-.111+j*.004,.248-.46*x]],.0035,'bronze',5);
    }
    p.tube([[0,-.123,.236],[.045,-.127,.220],[.082,-.111,.212]],.005,'hot',5);
    // Eye socket under the visor
    p.badge([[.003,.038],[.159,.067],[.162,.012],[.118,-.013],[.048,-.036],[.003,-.017]],.204,.027,'shadow','void',(x,y,z)=>[x,y,z-.32*x]);
    p.tube([[.010,.019,.208],[.075,.039,.191],[.141,.055,.166]],.008,'ink',6);
  });
  p.badge([[-.044,-.025],[0,.007],[.044,-.025],[.028,-.091],[0,-.100],[-.028,-.091]],.218,.031,'red','wine');
  for(let s of S)p.local([0,0,0],null,[s,1,1],()=>{
    p.face([[0,.007,.22],[0,-.066,.259],[.046,-.061,.229],[.033,-.027,.213]],'red');
    p.face([[0,-.066,.259],[0,-.094,.24],[.046,-.061,.229]],'wine');
    p.tube([[.011,-.079,.249],[.029,-.071,.240]],.004,'void',5);
  });
  p.ell([0,-.145,.197],[.063,.027,.029],'damask',10,4);
  p.tube([[-.036,-.146,.218],[0,-.151,.225],[.036,-.146,.218]],.004,'gold',6);
}
function lanternEyes(p){
  for(const s of S)p.local([0,0,0],null,[s,1,1],()=>{
    p.badge([[.018,.005],[.068,.015],[.136,.038],[.111,.001],[.058,-.017],[.034,-.014]],.215,.007,'shine','eye',(x,y,z)=>[x,y,z-.32*x]);
  });
}
function crest(p){
  // Raised centre ridge, convex broad face and a bronze back. The two
  // tips sweep back so that the silhouette works in the downrange view.
  for(let s of S)p.local([0,0,0],null,[s,1,1],()=>{
    const rows=[[0,.084,.168,.254],[.046,.088,.171,.254],[.091,.099,.181,.252],[.14,.118,.197,.248],[.184,.144,.221,.242],
      [.222,.179,.251,.233],[.251,.219,.283,.222],[.276,.267,.315,.209],[.296,.323,.352,.193],[.310,.398,.399,.171]];
    const row=(i,t,d=0)=>{
      const [x,y,h,z]=rows[i],m=1-i/9;
      return [x,mix(y,h,t),z+(d+.010*sin(t*PI))*(.2+.8*m)];
    };
    for(let i=0;i<rows.length-1;i++){
      for(let [a,b,k] of [[0,.07,'bronze'],[.07,.47,'gold'],[.47,.93,'sun'],[.93,1,'shine']]){
        p.face([row(i,a),row(i+1,a),row(i+1,b),row(i,b)],k);
      }
      p.face([row(i,0,-.026),row(i,1,-.026),row(i+1,1,-.026),row(i+1,0,-.026)],'bronze');
      p.face([row(i,1),row(i+1,1),row(i+1,1,-.026),row(i,1,-.026)],'shine');
      p.face([row(i,0,-.026),row(i+1,0,-.026),row(i+1,0),row(i,0)],'umber');
    }
  });
  p.badge([[-.046,.08],[0,.046],[.046,.08],[.041,.16],[0,.19],[-.041,.16]],.245,.075,'bronze','umber');
  p.disc(0,.125,.272,.068,.042,'gold',24,'bronze');
  p.disc(0,.125,.276,.058,.01,'wine',24,'shine');
  p.disc(0,.125,.279,.050,.007,'red',24,'damask');
  // Small ivory golf ball in the sun seal
  p.ell([0,.125,.274],[.035,.035,.023],'white',14,8,true);
  for(let j=-2;j<=2;j++)for(let i=-2;i<=2;i++){
    const a=(i+.5*(j%2))*.011,b=j*.010;
    if(a*a+b*b>.00073)continue;
    const z=.274+.023*sqrt(1-(a*a+b*b)/.035**2);
    p.ell([a,.125+b,z-.0005],[.0033,.0033,.0012],'grey',5,2);
  }
}

// Curved cuirass. Chest and sash have independent pivots.
function cuirass(p){
  p.loft([[-.048,.138,.124,'coal'],[.09,.17,.136,'ink'],[.239,.194,.147,'navy'],[.324,.224,.155,'ink'],[.394,.226,.132,'navy'],
    [.445,.18,.11,'coal'],[.478,.118,.107,'coal'],[.57,.107,.11,'coal']],16,.82);
  for(let i=0;i<4;i++){
    let h=.01+i*.057,a=.174+i*.01,b=.153+i*.007;
    p.loft([[h,a,b,'ink'],[h+.007,a+.012,b+.008,i===0?'bronze':'blue'],
      [h+.016,a+.011,b+.007,i===2?'lacquer':'navy'],[h+.06,a+.004,b,'coal'],[h+.076,a,b-.002,'ink']],20,.76,0,
      ([x,y,z],t)=>[x,y+.027*abs(sin(t))**1.6,z]);
    for(const s of S)for(const sign of S)for(let j=0;j<2;j++){
      let x=.105+i*.0075+j*.031;
      const at=(u,y)=>[s*(x+u),h+y+.01,sign*((b+.01)*pow(1-pow((x+u)/(a+.012),2.63),.38)+.003)];
      p.tube([at(-.002,.023),at(.003,.051)],.006,i%2?'red':'damask',5);
    }
  }
  // Front and rear breast plates, folded over the rib cage
  for(let sign of S)p.local([0,0,0],sign<0?[0,PI,0]:null,null,()=>{
    const map=(x,y,z)=>[x,y,z+.19-.058*(abs(x)/.207)**2-.045*max(0,(y-.326)/.11)];
    let plate=[[-.208,.313],[-.19,.359],[-.162,.414],[-.128,.434],[0,.398],[.128,.434],[.162,.414],[.19,.359],[.208,.313],[.189,.254],[.116,.238],[0,.213],[-.116,.238],[-.189,.254]];
    const apex=[0,.312,.211];
    p.badge(plate,-.008,.053,'ink','ink',map);
    for(let i=0;i<plate.length;i++){
      p.face([map(...plate[(i+1)%plate.length],0),map(...plate[i],0),apex],
        ['navy','navy','navy','lacquer','lacquer','navy','navy','navy','ink','navy','lacquer','lacquer','navy','ink'][i]);
    }
    const edge=plate.map(([x,y])=>map(x,y,.002));
    p.tube([...edge,edge[0]],.0068,'bronze',6);
    p.tube(edge.slice(9,14),.004,'sun',6);
    for(let s of S){
      p.tube([[s*.139,.365,.170],[s*.135,.424,.15],[s*.135,.463,.086],[s*.14,.467,0]],.026,'leather',8);
      p.tube([[s*.137,.368,.194],[s*.133,.427,.175],[s*.133,.482,.093],[s*.14,.491,0]],.010,'red',6);
      p.disc(s*.135,.36,.187,.023,.026,'gold',10,'bronze');p.disc(s*.135,.36,.190,.013,.005,'ink',8);
      p.tube([[s*.038,.249,.200],[s*.112,.266,.187],[s*.178,.281,.157]],.004,'blue',5);
      p.tube([[s*.066,.354,.204],[s*.093,.32,.199],[s*.16,.307,.176]],.004,'gold',5);
    }
    mon(p,0,.315,.218,.064,'sun','ink','gold');
  });
  // High neck wrap. Each band overlaps the previous one at an angle.
  p.loft([[.399,.121,.112,'wine'],[.419,.159,.151,'damask'],[.456,.166,.151,'red'],[.503,.155,.151,'wine'],[.52,.134,.123,'damask']],18,.9,0,
    ([x,y,z],t)=>[x,y+.017*sin(t)+.012*cos(t*2+.5),z+.017]);
  p.loft([[.426,.155,.16,'damask'],[.453,.177,.168,'red'],[.462,.173,.166,'hot'],[.479,.167,.159,'red'],[.50,.147,.138,'wine']],18,.94,0,
    ([x,y,z],t)=>[x,y-.027*sin(t)-.022*cos(t)+.005*cos(3*t),z+.022]);
  p.ell([.116,.468,-.114],[.073,.063,.061],'damask',9,5);
  p.tube([[.159,.445,-.134],[.123,.463,-.165],[.086,.497,-.148]],.023,'red',6);
}
// Twin silk ends have a folded cross section, a contrast selvage and cut tips.
function streamer(p,short=false){
  let knots=short?[[0,0,0,.025],[.058,-.041,-.050,.054],[.135,-.107,-.108,.066],[.212,-.159,-.203,.057],[.3,-.169,-.286,.049],[.401,-.137,-.34,.052],[.468,-.172,-.362,.045]]:
    [[0,0,0,.027],[.055,-.01,-.042,.051],[.141,.014,-.114,.075],[.24,.052,-.168,.069],[.353,.061,-.229,.056],[.453,.025,-.289,.057],[.548,.019,-.36,.062],[.632,.037,-.397,.062],[.726,.086,-.412,.054]];
  const pt=(i,t,b=0)=>{
    const [x,y,z,w]=knots[i],twist=sin(i*.83+(short?2:0))*.75,s=t*2-1;
    const end=i===knots.length-1;
    return [x+.017*s*twist+(end?-.032*(1-abs(s))+.011*s:0),y+s*w*(1-.21*abs(twist)),z+twist*w*s*.84+.013*(1-s*s)+b];
  };
  for(let i=0;i<knots.length-1;i++){
    for(let [a,b,k] of [[0,.115,'wine'],[.115,.45,short?'damask':'red'],[.45,.84,short?'red':'hot'],[.84,.926,short?'hot':'orange'],[.926,1,'red']]){
      p.face([pt(i,a),pt(i+1,a),pt(i+1,b),pt(i,b)],k);
      p.face([pt(i,a,-.006),pt(i,b,-.006),pt(i+1,b,-.006),pt(i+1,a,-.006)],short?(a<.45?'damask':'red'):(a<.45?'red':'hot'));
    }
    for(let t of [0,1]){
      const pts=[pt(i,t,-.006),pt(i+1,t,-.006),pt(i+1,t),pt(i,t)];
      p.face(t?pts.reverse():pts,'red');
    }
  }
  for(let i of [0,knots.length-1])for(const [a,b] of [[0,.115],[.115,.45],[.45,.84],[.84,.926],[.926,1]]){
    const quad=[pt(i,a,-.006),pt(i,b,-.006),pt(i,b),pt(i,a)];p.face(i?quad:quad.reverse(),'damask');
  }
}
function obi(p){
  p.loft([[-.121,.163,.117,'coal'],[-.083,.205,.144,'ink'],[.003,.201,.154,'void'],[.072,.171,.143,'coal']],18,.76);
  p.loft([[-.024,.192,.17,'ink'],[-.015,.204,.184,'bronze'],[-.007,.204,.185,'wine'],[.028,.202,.181,'red'],[.065,.202,.182,'damask'],[.076,.195,.179,'gold'],[.085,.19,.172,'ink']],20,.79,0,
    ([x,y,z],a)=>[x,y+.01*sin(a),z]);
  for(let k of [0,1]){
    const path=range(37,i=>{
      const a=i*TAU/36;
      return [.204*signedPow(sin(a),.82),.021+.009*sin(a)+.019*k+.006*cos(a*3),.188*signedPow(cos(a),.82)];
    });
    p.tube(path,.011,k?'hot':'red',6);
  }
  for(let s of S)p.local([0,0,0],null,[s,1,1],()=>{
    p.tube([[.016,.032,.192],[.071,.063,.204],[.101,.055,.196],[.108,.032,.195],[.078,.014,.205],[.026,.031,.218]],.012,'damask',7);
    p.tube([[.009,.023,.210],[.052,-.014,.209],[.068,-.07,.231],[.087,-.111,.248]],.011,'red',7);
    p.tube([[.087,-.102,.247],[.090,-.119,.25],[.10,-.159,.267]],[.014,.014,.022],['gold','damask'],8);
  });
  mon(p,0,.031,.244,.043,'white','wine','gold');
}

// A curved plate with a folded hem. u spans the shield, t runs up the face.
function lame(p,at,base,lip,n=6){
  for(let [a,b,key] of [[0,.085,'ink'],[.085,.18,lip],[.18,.91,base],[.91,1,'blue']])
    p.grid((u,t)=>at(u,mix(a,b,t)),n,1,key);
  p.grid((u,t)=>at(u,t,-.013),n,1,'void',true);
  for(let t of [0,1])p.grid((u,f)=>at(u,t,-.013*f),n,1,t?'blue':'ink',!t);
  for(let u of [0,1])p.grid((t,f)=>at(u,t,-.013*f),1,1,lip,!!u);
}
function board(p){
  // Shoulder shield seen from its outside
  for(let i=0;i<3;i++){
    const at=(u,t,o=0)=>{
      const x=u*2-1,cen=1-x*x;
      return [( .12+i*.006-.008*t)*x,.021-i*.063-(1-t)*.082+.016*x*x,.081+.018*i+.022*(1-t)+.036*cen+o];
    };
    lame(p,at,i===0?'ink':i===1?'navy':'lacquer',i===2?'gold':'red',8);
    for(const u of [.1,.31,.69,.9]){
      for(let s of S)p.tube([at(u+s*.036,.81,.004),at(u-s*.034,.33,.0055)],.0067,i===2?'damask':'hot',5);
    }
    for(let u of [.031,.969])p.ell(at(u,.54,.002),[.005,.006,.005],'bronze',6,3);
  }
  p.loft([[-.051,.107,.089,'ink',0,.022],[.018,.124,.106,'navy',0,.023],[.064,.105,.096,'blue',0,.014],[.088,.077,.069,'navy',0,.008],[.095,.044,.036,'ink']],12,.74);
  p.tube([[-.113,.022,.079],[-.079,.026,.115],[0,.037,.13],[.079,.026,.115],[.113,.022,.079]],.010,'gold',6);
  mon(p,0,-.004,.142,.044,'gold','ink','bronze');
}
function skirt(p){
  // Front, side and rear panels move with each thigh.
  for(const [angle,width,radius] of [[.27,.681,.179],[1.52,.53,.135],[2.815,.825,.168]]){
    for(let j=0;j<3;j++){
      const at=(u,t,o=0)=>{
        const a=angle+(u*2-1)*width;
        const r=radius+.012*j+.022*(1-t)+o;
        return [r*sin(a),.024-j*.067-(1-t)*.088+.018*(u*2-1)**2,r*cos(a)];
      };
      lame(p,at,j===0?'navy':j===1?'lacquer':'navy',j===2?'gold':'blue',5);
      for(let u of [.12,.36,.64,.88]){
        p.tube([at(u-.017,.79,.003),at(u+.012,.32,.003)],.007,j===1?'red':j===0?'damask':'bronze',5);
      }
      if(j===2)p.tube(range(6,i=>at(i/5,.26,.002)),.0045,'red',5);
    }
  }
}
function sleeve(p){
  p.loft([[-.341,.038,.044,'ink'],[-.312,.073,.074,'coal'],[-.284,.081,.083,'navy'],[-.247,.082,.088,'coal'],
    [-.212,.095,.094,'navy'],[-.141,.109,.098,'coal'],[-.039,.099,.10,'navy'],[.024,.091,.085,'ink'],[.062,.042,.043,'coal']],12,.93,0,
    ([x,y,z],t,j,i)=>[x*(1+.065*(i%2)),y+.008*sin(3*t+j),z]);
  p.loft([[-.251,.082,.090,'wine'],[-.237,.09,.096,'red'],[-.227,.091,.096,'ink'],[-.211,.095,.099,'navy']],12);
  p.ell([0,-.288,0],[.083,.068,.081],'ink',10,5);
}
function bracer(p){
  p.loft([[-.299,.044,.044,'ink'],[-.269,.052,.054,'leather'],[-.20,.063,.059,'coal'],[-.127,.071,.068,'navy'],
    [-.052,.076,.075,'ink'],[.008,.070,.069,'coal'],[.039,.051,.049,'ink']],12,.88);
  for(let i=0;i<2;i++){
    let y=-.117-i*.109,r=.077-i*.01;
    p.loft([[y-.023,r-.004,r-.005,'ink'],[y-.015,r+.001,r,'bronze'],[y-.008,r+.002,r+.001,'lacquer'],
      [y+.068,r+.008,r+.006,'navy'],[y+.084,r+.006,r+.005,'ink']],12,.82);
  }
  for(const [y,r] of [[-.252,.061],[-.152,.072],[-.03,.084]]){
    p.loft([[y-.012,r,r,'wine'],[y-.005,r+.002,r+.002,'red'],[y+.007,r+.002,r+.002,'hot'],[y+.012,r,r,'damask']],12,.91);
  }
  p.loft([[-.282,.056,.053,'ink'],[-.275,.063,.061,'linen'],[-.259,.062,.063,'grey'],[-.252,.055,.055,'coal']],12,.78);
  for(let s of S)for(let j=0;j<2;j++){
    let y=-.058-j*.116, r=.081-j*.01;
    p.tube([[s*.027,y,r-.003],[s*.019,y-.064,r-.007]],.0045,'gold',5);
  }
}
function glove(p){
  // Four curled fingers and an opposing thumb around the shared grip axis
  p.ell([.034,.001,-.005],[.043,.057,.055],'glove',10,7,true);
  p.ell([.021,.002,-.035],[.049,.050,.027],'grey',10,5,true);
  for(let j=0;j<4;j++){
    const h=.037-j*.024,d=j===0?.0154:j===3?.013:.0145;
    p.tube([[.051,h,.006],[.046,h+.002,.034],[.024,h+.003,.051],[-.004,h+.002,.051],[-.026,h,.036],[-.027,h,.018]],
      [d*1.3,d*1.22,d*1.06,d,d,.009],j===3?'linen':'light',8);
    p.ell([.04,h,.033],[.021,.016,.018],'glove',7,4,true);
  }
  p.tube([[.052,.024,-.022],[.025,.032,-.047],[-.006,.024,-.049],[-.030,.004,-.033],[-.042,-.013,-.008]], [.022,.022,.02,.019,.014],'glove',8);
  p.ell([-.042,-.011,-.007],[.016,.019,.017],'light',8,4,true);
  p.local([.067,.009,-.006],[0,1.81,0],null,()=>{
    p.badge([[-.023,-.021],[.012,-.022],[.027,-.012],[.023,.022],[-.024,.022]],.007,.014,'ink','grey');
    mon(p,0,.001,.01,.015,'sun','damask','gold');
  });
}
function breeches(p){
  p.loft([[-.466,.072,.079,'ink'],[-.423,.088,.089,'navy'],[-.4,.104,.101,'coal'],[-.372,.114,.111,'navy'],
    [-.344,.127,.123,'coal'],[-.267,.136,.135,'navy'],[-.219,.133,.133,'coal'],[-.112,.125,.135,'navy'],
    [-.035,.125,.129,'ink'],[.047,.103,.112,'coal']],18,.94,.5,
    ([x,y,z],t,j,i)=>{
      let w=1+(i%2?-.079:.036)*sin(PI*j/9),a=.053*sin(j*.97);
      return [w*(x*cos(a)+z*sin(a)),y+.012*sin(3*t+j*.74),w*(z*cos(a)-x*sin(a))];
    });
  p.ell([0,-.398,0],[.093,.093,.094],'coal',10,6);
}
function greave(p){
  p.loft([[-.354,.065,.066,'ink'],[-.314,.071,.075,'coal'],[-.27,.071,.067,'navy'],[-.165,.082,.079,'coal',0,-.011],
    [-.107,.09,.088,'coal',0,-.01],[-.058,.090,.09,'ink'],[.018,.085,.086,'coal'],[.06,.06,.06,'coal']],12,.9);
  for(let [y,w] of [[-.294,.075],[-.224,.082],[-.113,.094],[-.054,.095]]){
    p.loft([[y-.014,w-.003,w+.002,'wine',0,-.005],[y-.009,w+.002,w+.006,'damask',0,-.005],[y+.008,w+.002,w+.007,'red',0,-.005],[y+.014,w,w+.004,'ink',0,-.005]],12);
  }
  const at=(u,t,o=0)=>{
    let a=(u-.5)*2.24;
    return [(mix(.079,.105,t)+o)*sin(a),mix(-.285+.017*abs(a),-.014-.025*abs(a),t),(mix(.082,.105,t)+o)*cos(a)+.009-.009*t];
  };
  p.grid((u,t)=>at(u,t),8,1,(i)=>i===3||i===4?'lacquer':'navy');
  p.grid((u,t)=>at(u,t,-.02),8,1,'ink',true);
  for(let u of [0,1])p.grid((t,b)=>at(u,t,-.02*b),1,1,'bronze',!!u);
  for(let t of [0,1])p.grid((u,b)=>at(u,t,-.02*b),8,1,'ink',!t);
  for(let u of [.035,.485,.965])p.tube([at(u,.048,.0015),at(u,.965,.0015)],.004,'gold',5);
  for(let t of [.04,.89])p.tube(range(9,i=>at(i/8,t,.0015)),.005,'bronze',5);
  // Diamond knee cup
  const pat=[[0,-.092],[.075,-.054],[.087,.016],[.046,.060],[0,.069],[-.046,.060],[-.087,.016],[-.075,-.054]];
  p.badge(pat,.102,.054,'navy','ink',(x,y,z)=>[x,y,z-.42*abs(x)]);
  const edge=pat.map(([x,y])=>[x,y,.104-.42*abs(x)]);
  for(let j=0;j<edge.length;j++)p.face([edge[j],edge[(j+1)%8],[0,-.018,.135]],j>3?'lacquer':'navy');
  p.tube([...edge,edge[0]],.005,'bronze',6);
  p.tube([[-.036,.007,.111],[0,-.018,.136],[.036,.007,.111]],.006,'gold',5);
}
function footwear(p){
  // Armoured tabi. The local +X direction is the outside of either boot.
  // Fold each rim under the plate. Keep the color boundaries stitched
  // to the end faces, with an unbroken inside face for the whole panel.
  function panel(at,n,d,bands,edge,flip=false){
    for(const [lo,hi,key] of bands)
      p.grid((u,t)=>at(u,mix(lo,hi,t)),n,1,key,flip);
    p.grid((u,t)=>at(u,t,-d),n,1,flip?'ink':'void',!flip);
    for(const t of [0,1])p.grid((u,b)=>at(u,t,-d*b),n,1,t?(flip?'lacquer':'blue'):'ink',!!t===flip);
    for(const u of [0,1]){
      const wall=[at(u,0,-d),at(u,0),...bands.map(row=>at(u,row[1])),at(u,1,-d)];
      p.face(!!u!==flip?wall.reverse():wall,edge);
    }
  }
  // Work in millimetres for the split last, sole, counter and soft spikes.
  p.local([0,0,0],null,[.001,.001,.001],()=>{
    // Separate big-toe pocket. The notch runs through the sole as well as
    // the upper, so it stays visible as the rear foot rolls onto its toe.
    const outline=[
      [-28,168],[-24,202],[-17,213],[5,217],[36,215],[63,206],[84,188],[96,159],
      [98,122],[91,70],[83,19],[84,-42],[75,-76],[53,-95],[23,-104],[-23,-104],
      [-52,-95],[-73,-76],[-82,-39],[-79,13],[-84,68],[-94,115],[-96,159],[-91,188],
      [-81,209],[-67,217],[-49,217],[-37,211],[-32,201]
    ];
    const rise=z=>sat((z-163)/55)**2;
    const ring=(y,k,bend)=>outline.map(([x,z])=>{
      const w=sat((z-98)/65),cx=(x<-28?-61:x>-28?28:-28)*w;
      const tuck=sat((y+46)/25),back=sat((-z-15)/46)*sat((y+56)/10);
      return [mix(cx,x,k)*(1-.079*back)-w*tuck*sat((abs(x)-64)/32)*Math.sign(x)*8,
        y+bend*rise(z)-w*tuck*5,mix(55+95*w,z,k)+6*back];
    });
    const layers=[
      [-80,.953,31.1,'rubber'],[-75,1,30,'void'],[-64,1.016,24,'coal'],
      [-60,1.016,23,'bronze'],[-56,1.016,22,'ink'],[-51,.979,21,'ink'],
      [-39,.976,15,'navy'],[-26,.90,7,'navy'],[-15,.695,0,'ink']
    ];
    const rings=layers.map(row=>ring(...row));
    for(let k=0;k<rings.length-1;k++){
      const r=rings[k],t=rings[k+1];
      for(let i=0;i<r.length;i++){
        const j=(i+1)%r.length,slit=i===0||i===r.length-1;
        p.face([r[i],r[j],t[j],t[i]],slit?'void':layers[k][3]);
      }
    }
    for(const k of [0,rings.length-1]){
      const r=rings[k],cap=T.ShapeUtils.triangulateShape(r.map(([x,,z])=>new T.Vector2(x,-z)),[]);
      for(const tri of cap){
        const face=tri.map(i=>r[i]);
        p.face(k?face:face.reverse(),k?'ink':'rubber');
      }
    }
    for(let s of S)for(const z of [-65,0,86,163.7]){
      p.tube([[s*53,-76,z],[s*53,-88,z]],[15,12],'rubber',6);
    }
    // Supple indigo lining, bound at the ankle in the same cord as the shin.
    p.loft([[-29,78,125,'ink',0,31],[-1,83,117,'coal',0,27],
      [21,79,99,'navy',0,9],[36,75,85,'ink',0,1],[52,70,74,'coal',0,-2]],16,.88);
    p.loft([[19,77,87,'wine',0,-2],[24,81,89,'damask',0,-2],[34,80,86,'red',0,-2],
      [40,78,84,'ink',0,-2],[45,74,79,'ink',0,-2]],16,.88);
    // Curved heel cup. Its raised wings protect the ankle clasp.
    const heel=(u,t,o=0)=>{
      const a=(u-.5)*4.86,c=cos(a),d=sin(a);
      return [(95-10*t+o)*d, mix(-52,18+5*c-32*max(0,-c),t),
        -(109-17*t+o)*c-6+2*t];
    };
    panel(heel,14,19,[[0,.18,'ink'],[.18,.89,'navy'],[.89,1,'bronze']],'ink',true);
    p.tube([[0,-39,-111],[0,-4,-104],[0,22,-94],[0,41,-85]],[9,10,10,8],['damask','red','damask'],6);
    // Raked side reinforcements. The brass clasp sits above the red strap.
    for(let s of S)p.local([0,0,0],null,[s,1,1],()=>{
      const side=(points,x,d,c,edge)=>p.badge(points.map(([z,y])=>[-z,y]),x,d,c,edge,
        (u,y,k)=>[k-.092*y+.050*(-u),y,-u]);
      side([[-66,-42],[-56,2],[-26,36],[14,46],[48,16],[97,-30],[74,-46]],90,23,'lacquer','ink');
      side([[-64,-40],[-43,-14],[-5,19],[15,14],[-17,-19],[-45,-40]],92,5,'red','wine');
      side([[-25,-44],[6,-26],[49,4],[61,-7],[25,-33],[12,-44]],93,6,'navy','ink');
      p.tube([[91,-41,-55],[90,-6,-47],[86,29,-24],[87,39,13],[92,11,48],[99,-23,83]],3.5,'bronze',5);
    });
  });
  p.local([.094,.009,.004],[0,PI/2,0],null,()=>mon(p,0,0,0,.026,'gold','wine','gold'));
  // Three overlapping instep plates follow the same folded hems as the
  // shoulder guards. The last plate stops short of the split toe.
  for(let j=0;j<3;j++){
    const at=(u,t,o=0)=>{
      const a=(u-.5)*2.73,c=cos(a),f=1-c;
      return [(.096+j*.0045-.003*t+o)*sin(a),
        .053-j*.029+.023*t-(.101-j*.026+.016*t)*f+o*c,
        .115+j*.037-.047*t-.041*f+.56*o];
    };
    const hem=['bronze','blue','gold'][j];
    panel(at,8,.013,[[0,.085,'ink'],[.085,.18,hem],[.18,.91,j===1?'lacquer':'navy'],[.91,1,'blue']],hem);
    if(j>0){
      for(const s of S){
        const knot=(i,g)=>at(.5+s*mix(-.159,.159,i),mix(.295,.795,i),g);
        p.tube([knot(0,-.003),knot(.13,.007),knot(.5,s>0?.012:.004),knot(.87,.007),knot(1,-.003)],.0062,s>0?'hot':'red',6);
        for(const i of [0,1])p.ell(knot(i,0),[.009,.007,.009],'gold',7,3);
      }
    }
  }
}
std.color.multiplyScalar(1.15);
const lengths={DR:45.5,'3W':43.25,'5W':42.5,'7W':42,'9W':41.5,'3H':40.5,'4H':40,'5H':39.5,
 '1I':40,'2I':39.5,'3I':39,'4I':38.5,'5I':38,'6I':37.5,'7I':37,'8I':36.5,'9I':36,PW:35.75,GW:35.5,SW:35.25,LW:35,PT:34};
const headScale=1.6;
const turn=Q().setFromAxisAngle(Y,-PI/2);
const group=(p,name)=>{const g=new T.Group();g.name=name;p.add(g);return g};
function part(p,name,fn,mirror=1,mat=std){
  const b=new Part(p,name,mat);
  b.local([0,0,0],null,[mirror,1,1],()=>fn(b));
  return b.done();
}
function handle(p){
  p.loft([[-.152,.014,.014,'gold'],[-.145,.018,.018,'ink'],[-.11,.019,.019,'red'],[-.10,.019,.019,'ink'],
    [.113,.021,.021,'bronze'],[.12,.022,.022,'hot'],[.134,.022,.022,'gold'],[.139,.019,.019,'void']],12);
  for(let i=0;i<7;i++){
    const t=.119-i*.035;
    p.tube(range(11,j=>[.0195*sin(j*TAU/10),t-.033*j/10,.0195*cos(j*TAU/10)]),.002,'wine',4);
  }
}
function rod(p){
  p.loft([[-1,.006,.006,'silver'],[-.928,.0065,.0065,'gold'],[-.91,.0065,.0065,'ink'],[-.81,.007,.007,'bronze'],
    [-.8,.007,.007,'silver'],[-.275,.009,.009,'ink'],[-.24,.010,.010,'red'],[-.225,.01,.01,'navy'],[0,.010,.010,'navy']],10);
}
// Rotation and two-bone helpers work in unscaled character space. The
// elbow/knee pole is projected into the plane normal to the endpoint ray.
const axis=(v,a)=>Q().setFromAxisAngle(v,a);
const spin=(x,y,z,order='ZXY')=>Q().setFromEuler(E(x,y,z,order));
const world=(pt,o,q)=>v(pt).applyQuaternion(q).add(o);
const inv=q=>q.clone().invert();
function setWorld(child,p,q,po,pq,scaleY=1){
  const undo=inv(pq);
  child.position.copy(p).sub(po).applyQuaternion(undo);
  child.quaternion.copy(undo).multiply(q).normalize();
  child.scale.y=scaleY;
}
function twoBone(p,a,pole,l1,l2,bend=.012){
  const line=a.clone().sub(p),d=max(.0001,line.length());
  line.divideScalar(d);
  const along=clamp((l1*l1-l2*l2+d*d)/(2*d),.15*d,.85*d);
  const side=pole.clone().addScaledVector(line,-pole.dot(line)).normalize();
  const height=sqrt(max(0,l1*l1-along*along));
  return p.clone().addScaledVector(line,along).addScaledVector(side,max(bend,height));
}
function limbFrame(start,end,forward){
  const y=start.clone().sub(end).normalize();
  let x=y.clone().cross(forward);
  if(x.lengthSq()<.0001)x=y.clone().cross(X);
  x.normalize(); const z=x.clone().cross(y).normalize();
  return Q().setFromRotationMatrix(new T.Matrix4().makeBasis(x,y,z));
}
function spline(pts,u){
  let m=pts.length-1,a=min(m-1,Math.floor(u*m)),f=u*m-a,g=f*f,h=g*f;
  return V(...pts[a].map((x,i)=>{
    let b=pts[a+1][i],q=pts[min(a+2,m)][i],p=pts[max(a-1,0)][i];
    return (2*g*f-3*g+1)*x+(h-2*g+f)*(b-p)*.5+(-2*h+3*g)*b+(h-g)*(q-x)*.5;
  }));
}
// Fit the club's real striking surface to the displayed ball. The cast
// head includes a crown, bevels and an angled face. Its bounding box alone
// can leave a visible gap. Solve once per casting at the game's ball size.
function fitHead(head,radius){
  head.updateWorldMatrix(true,true);
  const undo=head.matrixWorld.clone().invert();
  const center=V(),closest=V(),tris=[];
  let low=Infinity,front=0;
  head.traverseVisible(o=>{
    if(!o.isMesh)return;
    const local=undo.clone().multiply(o.matrixWorld);
    const {index,attributes}=o.geometry,po=attributes.position,pts=[];
    for(let i=0;i<po.count;i++){
      const p=V().fromBufferAttribute(po,i).applyMatrix4(local).multiplyScalar(headScale);
      low=min(low,p.y);front=max(front,-p.z);pts.push(p);
    }
    const pt=i=>pts[index?index.getX(i):i];
    for(let j=0;j<(index?index.count:po.count);j+=3){
      const a=pt(j),b=pt(j+1),c=pt(j+2);
      if(min(a.x,b.x,c.x)>radius||max(a.x,b.x,c.x)<-radius||min(a.z,b.z,c.z)>0)continue;
      const tri=new T.Triangle(a,b,c);
      if(tri.getArea()>1e-11)tris.push(tri);
    }
  });
  center.y=radius+low;
  let a=front,b=front+radius+.002;
  for(let i=0;i<16;i++){
    const m=(a+b)*.5;center.z=-m;
    if(tris.some(t=>t.closestPointToPoint(center,closest).distanceToSquared(center)<radius*radius))a=m;
    else b=m;
  }
  return {height:-low,face:b-radius};
}
export function makeGolfer(metresPerUnit=1){
  const root=new T.Group();root.name='Samurai golfer';
  root.scale.setScalar(size/metresPerUnit);
  const actor=group(root,'Alignment');actor.rotation.y=PI/2;actor.scale.setScalar(1/size);
  const model=group(actor,'Samurai');
  const hips=part(model,'Pelvis',obi);
  const chest=part(hips,'Chest',cuirass);
  const head=part(chest,'Head',helmet);
  part(head,'Crescent',crest,1,gold);
  part(head,'Eyes',lanternEyes,1,glow);
  const long=part(chest,'Silk.01',p=>streamer(p));
  const short=part(chest,'Silk.02',p=>streamer(p,true));
  long.position.set(.122,.466,-.133);short.position.set(.118,.46,-.132);
  const limbs=S.map(s=>{
    const name=s>0?'.L':'.R';
    const upper=part(chest,'Arm'+name,sleeve,s);
    const fore=part(upper,'Forearm'+name,bracer,s);
    const hand=part(fore,'Glove'+name,glove,s);
    const guard=part(chest,'Guard'+name,board,s);
    const thigh=part(hips,'Thigh'+name,breeches,s);
    const plates=part(hips,'Skirt'+name,skirt,s);
    const shin=part(thigh,'Shin'+name,greave,s);
    const foot=part(shin,'Shoe'+name,footwear,s);
    return {s,upper,fore,hand,guard,thigh,plates,shin,foot};
  });
  const grip=part(model,'Grip',handle);
  const shaft=part(grip,'Shaft',rod);
  const casting=group(model,'Club head');casting.scale.setScalar(headScale);
  const heads=new Map(),contacts=new Map(),parts=clubParts(),positions=new Map();
  // The game uses the same stance for the terrain height and the shadow.
  function stance(club){
    if(!positions.has(club.label)){
      const span=(lengths[club.label]??37)*.0254-.143;
      const putt=club.label==='PT',reach=clamp((span-.72)/.29,0,1);
      const bx=putt?.093:.12+.085*reach,bz=putt?.741:.823+.312*reach;
      positions.set(club.label,{span,putt,reach,bx,bz,lateral:bz/size,behind:bx/size});
    }
    return positions.get(club.label);
  }
  let previousSweep,previousBall,previousRadius,previousClub,previousShow;
  let current,heel,dy,dz,span,shaftLength,reach,putt,guideData={};
  function equip(club,radius){
    if(current===club.label&&contacts.get(current)?.radius===radius)return;
    if(current)heads.get(current).visible=false;
    current=club.label;
    if(!heads.has(current)){
      const clubMesh=makeClubHead(club,'swing',parts);
      clubMesh.name='Head · '+club.label;
      clubMesh.traverse(o=>{if(o.isMesh){o.receiveShadow=true}});
      heads.set(current,clubMesh);casting.add(clubMesh);
    }
    heads.get(current).visible=true;
    ({span,putt,reach}=stance(club));
    // Use the live bag’s socket, including its fore-aft offset on woods and the putter.
    heel=heads.get(current).userData.socket.position.clone().multiplyScalar(headScale).applyQuaternion(turn);
    if(contacts.get(current)?.radius!==radius){
      contacts.set(current,{...fitHead(heads.get(current),radius),radius});
    }
    const contact=contacts.get(current);
    dy=contact.height;dz=contact.face;
    shaftLength=span-.012;shaft.scale.y=shaftLength;
  }
  function pose({x=0,y=0,z=0,direction=0,ballHeight,ballRadius,sweep=0,club,showcase=false}){
    root.position.set(x,y,z);root.rotation.y=-direction-PI/2;
    if(previousSweep===sweep&&previousBall===ballHeight&&previousRadius===ballRadius&&previousClub===club.label&&previousShow===showcase)return;
    previousSweep=sweep;previousBall=ballHeight;previousRadius=ballRadius;previousClub=club.label;previousShow=showcase;
    equip(club,ballRadius*size);
    // The support plane and contact point use the very same scale as game.mjs.
    const radius=ballRadius*size,ground=(ballHeight-ballRadius)*size;
    // The host begins at a small negative sweep even at zero power.
    // Leave a short waggle there and keep the exact contact pose at zero.
    const low=putt?.085:.15;
    if(sweep<0){
      const top=putt?.495:1.76;
      sweep=-sweep<=low?sweep*.282:-(low*.282+(top-low*.282)*sat((-sweep-low)/(top-low)));
    }
    const u=showcase?0:sat(abs(sweep)/(putt?(sweep<0?.495:.67):(sweep<0?1.76:1.88)));
    const sign=sweep<0?-1:1,back=sign<0,amount=sign*u;
    const push=back?0:smooth((u-.12)/.88)*(putt?.064:1),coil=back?smooth(u)*(putt?.01:1):0;
    const {bx,bz,lateral,behind}=stance(club);
    actor.position.set(-lateral,0,behind);
    const ankleWidth=showcase?.248:putt?.192:.216+.044*reach;
    let pelvis,torso,helmet,hipYaw,bend;
    if(showcase){
      pelvis=V(.025,.827,-.031);hipYaw=-.105;
      torso=spin(.008,-.185,-.038);helmet=spin(.055,-.07,-.058);
    }else{
      hipYaw=putt?amount*.016:-.565*coil+1.12*push;
      bend=putt?.512:mix(.445,.356,reach)-.05*coil-.292*push;
      pelvis=V(putt?0:-.047*coil+.103*push,.818-.031*(1-reach)-.009*coil+.031*push,-.118+.061*push-.010*coil);
      const yaw=putt?.168*amount:back?-1.28*(u+.14*sin(PI*u)):1.825*(u+.16*sin(PI*u));
      torso=spin(bend,yaw,putt?amount*.067:back?-.032*coil:.048*push);
      helmet=spin((putt?.564:.491)+.018*coil-.445*push,-.032-.061*coil+1.449*push,putt?0:.035*amount);
    }
    const hipQ=spin(.012,hipYaw,showcase?.033:.032*amount);
    hips.position.copy(pelvis);hips.quaternion.copy(hipQ);
    const origin=world([0,.041,0],pelvis,hipQ);
    setWorld(chest,origin,torso,pelvis,hipQ);
    const neck=world([0,.682,.022],origin,torso);
    setWorld(head,neck,helmet,origin,torso);
    const flutter=putt?u*.085:u;
    long.rotation.set(.034+flutter*.18,(showcase?0:.747*(1-smooth(flutter)))+sign*flutter*.38,.01+flutter*.12);
    short.rotation.set(-.046,-.086+(showcase?0:.712*(1-smooth(flutter)))+sign*flutter*.44,-.018+flutter*.24);
    for(const {s,thigh,plates,shin,foot} of limbs){
      const hip=world([s*.117,-.014,0],pelvis,hipQ);
      const lift=!putt&&s<0?push:0;
      const footQ=spin(.70*lift,.77*lift+s*(showcase?.235:.142)+(s>0?.124:.0),-.12*lift,'YXZ');
      const support=V(s*ankleWidth,0,showcase?s*.044:0);
      const toe=V(0,-.087,.187);
      const ankle=support.add(V(0,.088,0)).add(toe).sub(toe.applyQuaternion(footQ));
      // Keep the outside edge of the spiked toe planted during the pivot.
      ankle.y-=.003*lift;
      const knee=twoBone(hip,ankle,V(s*.26+.45*hipYaw,.05,1),.394,.355,.05);
      const q1=limbFrame(hip,knee,V(.35*hipYaw+s*.16,0,1));
      const q2=limbFrame(knee,ankle,V(.36*hipYaw+s*.13,0,1));
      const r1=hip.distanceTo(knee)/.394,r2=knee.distanceTo(ankle)/.355;
      setWorld(thigh,hip,q1,pelvis,hipQ);thigh.children[0].scale.y=r1;
      shin.position.set(0,-.394*r1,0);shin.quaternion.copy(inv(q1)).multiply(q2);shin.children[0].scale.y=r2;
      foot.position.set(0,-.355*r2,0);foot.quaternion.copy(inv(q2)).multiply(footQ);
      setWorld(plates,hip.clone().add(V(0,.029,0)),hipQ.clone().slerp(q1,.73),pelvis,hipQ);
    }

    // The head is square to the target at address. A full swing arcs in
    // a tilted plane with wrist hinge. The putter rocks on a short pendulum.
    const start=V(bx-radius-dz,ground+dy,bz).add(heel);
    const tilt=putt?.368:mix(.506,.724,reach);
    const gripX=putt?.033:.041;
    const sideOffset=gripX-start.x;
    const rise=sqrt(max(.001,span*span-sideOffset*sideOffset));
    const idle=V(gripX,start.y+rise*cos(tilt),start.z-rise*sin(tilt));
    let held,axisUp,headQ;
    const up0=idle.clone().sub(start).normalize();
    if(showcase){
      held=V(-.481-reach*.049,0,.23+reach*.089);
      axisUp=V(.137,sqrt(1-.137**2-.069**2),-.069);
      held.y=span*axisUp.y+dy;
      headQ=spin(0,-.78,0);
    }else if(putt){
      const angle=sweep*.66;headQ=axis(Z,angle);
      const pivot=idle.clone().add(V(0,.333,-.174));
      held=idle.clone().sub(pivot).applyQuaternion(headQ).add(pivot);
      axisUp=up0.clone().applyQuaternion(headQ);
    }else{
      const points=back?[
        idle.toArray(),[-.217,idle.y+.07,idle.z+.005],[-.46,1.047,.352],[-.539,1.301,.215],[-.468,1.536,.118]
      ]:[
        idle.toArray(),[.267,idle.y+.07,idle.z+.005],[.515,1.082,.342],[.586,1.387,.09],[.426,1.574,-.214]
      ];
      held=spline(points,u);
      const theta=amount*(back?3.468:4.038)*(.715+.285*smooth(u*1.65));
      headQ=axis(X,-tilt).multiply(axis(Z,theta)).multiply(axis(X,tilt));
      axisUp=up0.clone().applyQuaternion(headQ);
    }
    const socket=held.clone().addScaledVector(axisUp,-span);
    const gripQ=headQ.clone().multiply(Q().setFromUnitVectors(Y,showcase?axisUp.clone().applyQuaternion(inv(headQ)):up0));
    grip.position.copy(held);grip.quaternion.copy(gripQ);
    // Reorient the actual socket in the shared head model, leaving the bag intact.
    casting.position.copy(socket).sub(heel.clone().applyQuaternion(headQ));
    casting.quaternion.copy(headQ).multiply(turn);
    const ferrule=heads.get(current).getObjectByName('hosel');
    if(ferrule)ferrule.quaternion.setFromUnitVectors(Y,axisUp.clone().applyQuaternion(inv(casting.quaternion)));

    for(const {s,upper,fore,hand,guard} of limbs){
      const shoulder=world([s*.212,.407,.006],origin,torso);
      const free=showcase&&s>0;
      const palm=free?V(.328,.867,.136):held.clone().addScaledVector(axisUp,showcase?.013:s*.052);
      const handQ=free?spin(.3,-1.08,-.32):gripQ.clone().multiply(axis(Y,showcase?.28:s*.24));
      const wrist=world([s*.039,.002,-.025],palm,handQ);
      const pole=showcase?V(s*.86,-.51,-.95):V(s*.74-.30*amount,-.34-.55*u,-.54).applyQuaternion(axis(Y,hipYaw*.46));
      const elbow=twoBone(shoulder,wrist,pole,.32,.346,.035);
      const q1=limbFrame(shoulder,elbow,V(0,.18,1).applyQuaternion(axis(Y,hipYaw)));
      const q2=limbFrame(elbow,wrist,V(0,1,.245));
      const r1=elbow.distanceTo(shoulder)/.309,r2=wrist.distanceTo(elbow)/.327;
      setWorld(upper,shoulder,q1,origin,torso);upper.children[0].scale.y=r1;
      fore.position.set(0,-.309*r1,0);fore.quaternion.copy(inv(q1)).multiply(q2);fore.children[0].scale.y=r2;
      setWorld(hand,palm,handQ,elbow,q2);
      const relative=elbow.clone().sub(shoulder).normalize().applyQuaternion(inv(torso));
      const roll=clamp(s*relative.x,.032,.88);
      const shield=torso.clone().multiply(spin(-relative.z*.39,s*1.32,s*(.14+roll*.99)));
      setWorld(guard,world([s*.009,.009,.002],shoulder,torso),shield,origin,torso);
    }
    guideData={ball:[bx,ground+radius,bz],radius,origin:pelvis.toArray(),grip:held.toArray(),socket:socket.toArray(),length:span};
  }
  return {root,pose,model,stance,guide:()=>guideData};
}
