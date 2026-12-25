import * as T from '/golf/v1/vendor/three.module.min.js'
import {texture,fade,paper,landscape,random,walnutGrain} from './textures.mjs'
const PI=Math.PI,rand=random(81)
// Rosewood Veneer 02 by Poly Haven (CC0).
export const wood=new T.TextureLoader().load('/studio/wood.webp')
wood.colorSpace=T.SRGBColorSpace;wood.anisotropy=8
const palette=new Map()
export function paint(color,options={}){
  return new T.MeshStandardMaterial({color,roughness:.74,...options})
}
export function flat(color,map){return new T.MeshBasicMaterial({color,map:map||null})}
function material(c){
  if(c.isMaterial)return c
  if(!palette.has(c))palette.set(c,paint(c))
  return palette.get(c)
}
export const dark=paint(0x614737,{map:wood})
const ink=0x191e20,cream=0xeae1c9,black=0x101416,brass=paint(0xca934d,{metalness:.42,roughness:.39}),metal=paint(0xb6b5ae,{metalness:.27,roughness:.36})
function add(parent,o,x,y,z){o.position.set(x,y,z);parent.add(o);return o}
export function group(p,x=0,y=0,z=0){return add(p,new T.Group(),x,y,z)}
export function mesh(p,g,m,x,y,z){
  const o=new T.Mesh(g,material(m));o.castShadow=!o.material.isMeshBasicMaterial;o.receiveShadow=true;return add(p,o,x,y,z)
}
const unit=new T.BoxGeometry()
export function box(p,m,x,y,z,w,h,d,r=0){
  if(!r){const o=mesh(p,unit,m,x,y,z);o.scale.set(w,h,d);return o}
  r=Math.min(r,w/2,h/2,d/2)
  const g=new T.BoxGeometry(w,h,d,5,5,5),pos=g.attributes.position,norm=g.attributes.normal
  const a=new T.Vector3(),b=new T.Vector3(),hw=new T.Vector3(w/2,h/2,d/2),limit=hw.clone().subScalar(r)
  const low=limit.clone().negate()
  for(let i=0;i<pos.count;i++){
    a.fromBufferAttribute(pos,i)
    for(const k of ['x','y','z'])a[k]=Math.sign(a[k])*(limit[k]+r*(Math.abs(a[k])/hw[k]-.2)/.8)
    b.copy(a).clamp(low,limit)
    a.sub(b).normalize();norm.setXYZ(i,a.x,a.y,a.z)
    a.multiplyScalar(r).add(b);pos.setXYZ(i,a.x,a.y,a.z)
  }
  return mesh(p,g,m,x,y,z)
}
export function cyl(p,m,x,y,z,r,h,rb=r,n=36){return mesh(p,new T.CylinderGeometry(r,rb,h,n),m,x,y,z)}
export function ball(p,m,x,y,z,a,b=a,d=a,seg=20){
  const o=mesh(p,new T.SphereGeometry(1,seg,Math.max(6,seg/2)),m,x,y,z);o.scale.set(a,b,d);return o
}
export function ring(p,m,x,y,z,r,t){
  const o=mesh(p,new T.TorusGeometry(r,t,8,56),m,x,y,z);o.rotation.x=PI/2;return o
}
export function rod(p,m,a,b,r,r2=r){
  const start=new T.Vector3(...a),end=new T.Vector3(...b),mid=start.clone().lerp(end,.5)
  const o=cyl(p,m,...mid.toArray(),r2,start.distanceTo(end),r,12)
  o.quaternion.setFromUnitVectors(new T.Vector3(0,1,0),end.sub(start).normalize());return o
}
export function tube(p,m,points,r){
  return mesh(p,new T.TubeGeometry(new T.CatmullRomCurve3(points.map(a=>new T.Vector3(...a))),36,r,9,false),m,0,0,0)
}
export function plane(p,m,x,y,z,w,h){
  const o=mesh(p,new T.PlaneGeometry(w,h),m,x,y,z);o.castShadow=false;return o
}
export function top(p,m,x,y,z,w,h){const o=plane(p,m,x,y,z,w,h);o.rotation.x=-PI/2;return o}
export function shadow(p,x,z,w,d,y=.006,strength=.68){
  const m=new T.MeshBasicMaterial({color:0x1c0e07,transparent:true,opacity:strength,map:fade,depthWrite:false})
  const o=top(p,m,x,y,z,w,d);o.userData.contact=true;return o
}
const graphite=paint(0x25282a,{metalness:.22,roughness:.45})
const satin=paint(0x484b4c,{metalness:.31,roughness:.34})
const walnut=paint(0xfff5ef,{map:walnutGrain(),roughness:.51})
export const floorY=-5.4
export function table(base,desk){
  box(desk,walnut,0,-.098,0,8.35,.196,3.94,.044)
  box(desk,graphite,0,-.385,0,6.98,.258,.56,.04)
  const stages=[]
  for(const x of [-3.39,3.39]){
    box(desk,graphite,x,-.285,0,.45,.19,3.16,.045)
    box(desk,satin,x,-1.34,0,.312,2.04,.402,.014)
    const middle=group(base,x,-2.73,0)
    stages.push(middle)
    box(middle,graphite,0,0,0,.363,1.98,.458,.018)
    box(middle,black,0,.96,0,.38,.065,.477,.01)
    box(base,graphite,x,-4.187,0,.419,2.02,.513,.024)
    box(base,black,x,-3.21,0,.432,.073,.523,.014)
    box(base,graphite,x,-5.242,0,.565,.211,3.46,.082)
    for(const z of [-1.41,1.41])cyl(base,black,x,-5.355,z,.17,.09)
    shadow(base,x,0,1.46,5,floorY+.01,.72)
  }
  shadow(base,0,0,10,6.4,floorY+.003,.34)
  return drop=>{for(const post of stages)post.position.y=-2.73-drop*.5}
}
export function controller(p){
  const panel=group(p);panel.rotation.x=-.33
  box(panel,graphite,0,0,0,1,.21,.32,.05)
  const screen=flat(0xffffff)
  plane(panel,screen,-.192,.002,.162,.48,.149)
  for(const sign of [-1,1]){
    const x=.26+.104*sign
    box(panel,satin,x,0,.162,.17,.134,.036,.013)
    for(const a of [-1,1])rod(panel,cream,[x+a*.04,-sign*.016,.182],[x,sign*.018,.182],.008)
  }
  return standing=>{
    screen.map?.dispose()
    screen.map=texture(240,74,c=>{
      c.fillStyle='#121719';c.fillRect(0,0,240,74)
      c.fillStyle='#ceeff8';c.font='bold 58px monospace';c.fillText(standing?'108':' 74',26,58)
      c.font='27px monospace';c.fillText('cm',148,54)
    })
    screen.needsUpdate=true
  }
}

// Sculpt the Aeron-style seat and back as tensioned mesh inside a continuous rim.
export function chair(p){
  const fabric=texture(512,512,(c,w,h)=>{
    c.clearRect(0,0,w,h)
    for(let x=0;x<w;x+=5){c.fillStyle='#313539';c.fillRect(x,0,2.5,h)}
    for(let y=0;y<h;y+=5){c.fillStyle=y%40?'#171a1c':'#46494a';c.fillRect(0,y,w,2.7)}
  })
  const weave=paint(0xffffff,{map:fabric,side:T.DoubleSide,transparent:true,opacity:.95,depthWrite:false})
  const shell=paint(0x242729,{roughness:.4})
  function sling(point){
    const g=new T.PlaneGeometry(1,1,46,40),pos=g.attributes.position
    for(let i=0;i<pos.count;i++)pos.setXYZ(i,...point(pos.getX(i)*2,pos.getY(i)*2))
    g.computeVertexNormals()
    const skin=mesh(p,g,weave,0,0,0);skin.castShadow=false
    const rim=[]
    for(let i=0;i<112;i++){
      const t=i/112*4,n=2*(t%1)-1
      const uv=[[n,-1],[1,n],[-n,1],[-1,-n]][Math.floor(t)]
      rim.push(new T.Vector3(...point(...uv)))
    }
    mesh(p,new T.TubeGeometry(new T.CatmullRomCurve3(rim,true),160,.083,10,true),shell,0,0,0)
  }
  // Five-star caster base and pneumatic column
  for(let i=0;i<5;i++){
    const spoke=group(p);spoke.rotation.y=i*PI*.4
    rod(spoke,graphite,[0,.52,0],[0,.34,1.44],.148,.079)
    cyl(spoke,satin,0,.309,1.44,.076,.168)
    for(const x of [-.075,.075]){
      cyl(spoke,black,x,.14,1.50,.137,.103).rotation.z=PI/2
      cyl(spoke,satin,x*1.71,.14,1.5,.059,.01).rotation.z=PI/2
    }
  }
  cyl(p,graphite,0,1.02,0,.149,1.28)
  cyl(p,metal,0,1.75,0,.103,.66)
  box(p,shell,0,1.96,0,1.13,.426,1.25,.167)
  sling((u,v)=>[1.17*u*(1-.14*v**8),2.286+.173*u*u-.18*Math.max(0,-v)**7,-1.042*v*(1-.107*u**8)])
  const back=(u,v)=>[
    u*(1.134+.153*v-.162*v**6),
    3.863+v*(1.206-.27*u**8)+.073*(1-u*u),
    1.109+.252*v+.14*v*v-.335*u*u-.14*Math.exp(-((v+.38)**2)*7)
  ]
  sling(back)
  for(const sign of [-1,1]){
    const x=sign*1.185
    tube(p,shell,[[sign*.346,2,.42],[x*.87,2.19,.65],[x,2.86,.693],[x,3.09,.386]],.104)
    box(p,0x191b1c,x,3.184,.046,.34,.203,1.086,.096)
    tube(p,satin,[[x*.32,2.019,-.19],[x*.81,2.31,.21],[x*.86,2.668,.616],back(sign,-.38)],.093)
    cyl(p,graphite,x*.92,2.75,.608,.164,.182).rotation.z=PI/2
    tube(p,graphite,[[0,2.09,.45],[x*.38,2.54,.97],[x*.67,2.78,.98],back(sign,-.6)],.074)
  }
  // Lumbar brace, spine and tilt paddle
  tube(p,shell,[back(-1,-.28),[-.55,3.5,1.02],[0,3.49,1.135],[.55,3.5,1.02],back(1,-.28)],.068)
  tube(p,graphite,[[0,2.04,.53],[0,2.67,1.12],[0,3.44,1.16],[0,3.83,1.162]],.086)
  for(const [y,w] of [[3.66,.262],[3.182,.196]])ball(p,shell,0,y,1.015,w,.25,.117)
  cyl(p,graphite,0,3.53,1.227,.153,.086).rotation.x=PI/2
  const badge=texture(128,128,c=>{
    c.fillStyle='#292c30';c.fillRect(0,0,128,128);c.strokeStyle='#999b9b';c.lineWidth=7
    c.beginPath();c.moveTo(33,27);c.lineTo(33,82);c.quadraticCurveTo(64,42,95,82);c.lineTo(95,27);c.stroke()
  })
  cyl(p,flat(0xffffff,badge),0,3.53,1.276,.119,.008).rotation.x=PI/2
  rod(p,graphite,[.315,1.932,.1],[.987,1.891,.11],.039)
  box(p,black,1.03,1.89,.11,.28,.098,.23,.043)
}
export function display(p){
  box(p,walnut,0,.264,0,3.55,.125,.98,.038)
  for(const x of [-1.45,1.45])box(p,dark,x,.11,0,.135,.22,.81,.02)
  box(p,metal,0,.355,0,1.04,.057,.7,.027)
  box(p,metal,0,.745,-.12,.28,.8,.15,.045)
  const arm=group(p,0,1.61,.015);arm.rotation.x=-.1
  box(arm,ink,0,0,0,3.42,1.98,.138,.067)
  box(arm,metal,0,0,-.061,3.39,1.97,.065,.03)
  const home=new T.TextureLoader().load('/studio/home.webp')
  home.colorSpace=T.SRGBColorSpace;home.anisotropy=8
  const screen=plane(arm,flat(0xffffff,home),0,.024,.071,3.31,1.862)
  screen.name='homepage'
  ball(arm,flat(0xfdf2ca),1.55,-.946,.078,.012)
  box(p,ink,0,.08,0,1.36,.14,.72,.043)
  box(p,metal,0,.082,.365,1.29,.11,.021,.008)
  box(p,black,.44,.08,.378,.27,.014,.006)
}
export function keyboard(p){
  // ANSI Pok3r. Key widths are multiples of one switch pitch.
  const pitch=.16
  const rows=[
    [['Esc',1],...'1234567890-=', ['Backspace',2]],
    [['Tab',1.5],...'QWERTYUIOP[]',['\\',1.5]],
    [['Caps Lock',1.75],..."ASDFGHJKL;'",['Enter',2.25]],
    [['Shift',2.25],...'ZXCVBNM,./',['Shift',2.75]],
    [['Ctrl',1.25],['Win',1.25],['Alt',1.25],['',6.25],['Alt',1.25],['Fn',1.25],['Pn',1.25],['Ctrl',1.25]]
  ]
  const caseMat=paint(0x191b1e,{metalness:.36,roughness:.38})
  const cap=paint(0x292b2e,{roughness:.62})
  box(p,caseMat,0,.05,0,2.466,.088,.877,.021)
  box(p,black,0,.096,0,2.406,.02,.81,.009)
  for(const x of [-1.08,1.08])for(const z of [-.35,.35])cyl(p,ink,x,.006,z,.061,.012)
  box(p,black,-.978,.053,-.438,.092,.038,.006,.003)
  const legends=texture(2100,700,c=>{
    c.fillStyle='#000';c.fillRect(0,0,2100,700)
    c.fillStyle='#fff';c.textAlign='center';c.textBaseline='middle'
    rows.forEach((row,i)=>{
      let left=0
      for(const key of row){
        const [label,size]=Array.isArray(key)?key:[key,1]
        const mid=left+size/2,x=(mid-7.5)*pitch,z=(i-2)*pitch
        const w=size*pitch-.009
        const keytop=box(p,cap,x,.144,z,w,.087,pitch-.009,.012)
        const geo=keytop.geometry,pos=geo.attributes.position
        for(let j=0;j<pos.count;j++){
          const t=pos.getY(j)/.087+.5
          pos.setX(j,pos.getX(j)*(1-.032*t/w))
          pos.setZ(j,pos.getZ(j)*(1-.21*t))
        }
        geo.computeVertexNormals()
        c.font=label.length>1?'600 21px sans-serif':'600 33px sans-serif'
        c.fillText(label,mid*140,(i+.5)*140,140*size-40)
        left+=size
      }
    })
  })
  legends.colorSpace=T.NoColorSpace
  top(p,new T.MeshBasicMaterial({color:0xe7e7e7,alphaMap:legends,transparent:true,depthWrite:false}),0,.188,0,pitch*15,pitch*5)
}

export function mouse(p){
  const grip=paint(0x313438,{roughness:.8,side:T.DoubleSide})
  const button=paint(0x3e4145,{roughness:.47,side:T.DoubleSide})
  const alloy=paint(0xa1a4a7,{roughness:.36,metalness:.51})
  // A lofted shell with the high point offset towards the thumb. The wing
  // extends out from the left edge below the horizontal scroll wheel.
  const section=new T.CatmullRomCurve3([
    [0,.04,-.352],[.132,.117,-.339],[.172,.152,-.296],[.182,.209,-.17],
    [.19,.257,-.024],[.199,.265,.084],[.186,.235,.21],
    [.14,.166,.302],[.072,.102,.341],[0,.035,.352]
  ].map(v=>new T.Vector3(...v)))
  // u spans the two sides of the body, v goes from nose to palm.
  function surface(u,v,lift=0){
    const {x:r,y:h,z}=section.getPoint(v)
    const edge=Math.sqrt(Math.max(0,1-u*u))
    return new T.Vector3(.019+u*r,.022+(h-.022)*edge**.66*(1-.29*u)+lift,z)
  }
  function patch(mat,point,cols,rows){
    const geo=new T.PlaneGeometry(1,1,cols,rows),pos=geo.attributes.position
    for(let i=0;i<pos.count;i++){
      const v=point(pos.getX(i)+.5,.5-pos.getY(i))
      pos.setXYZ(i,v.x,v.y,v.z)
    }
    geo.computeVertexNormals()
    return mesh(p,geo,mat,0,0,0)
  }
  patch(grip,(s,t)=>surface(Math.sin((s-.5)*PI),t),52,52)
  const edge=(s,t)=>{
    const v=.155+t*.766,start=surface(-1,v)
    const wave=Math.sin(PI*t)
    return new T.Vector3(start.x-.115*wave**1.5*s,.021+wave*(.055*(1-s)**3+.022*s**3),start.z)
  }
  patch(grip,edge,16,36)
  // Thin rubber sole under the shell and thumb rest.
  const sole=paint(0x17181a,{side:T.DoubleSide})
  patch(sole,(s,t)=>surface(2*s-1,t).setY(.003),2,52)
  patch(sole,(s,t)=>edge(s,t).setY(.003),2,36)
  for(const side of [-1,1])patch(sole,(s,t)=>surface(side,t).setY(.003+s*.019),1,52)
  patch(sole,(s,t)=>edge(1,t).lerp(edge(1,t).setY(.003),s),1,36)
  for(let i=1;i<13;i++){
    const pts=Array.from({length:10},(_,j)=>edge(.1+.088*j,.02+.065*i+.112*j/9).toArray())
    tube(p,graphite,pts,.0022)
  }
  for(const sign of [-1,1]){
    patch(button,(s,t)=>{
      const u=sign*(.105+.793*s)
      return surface(u,.127+(.318-sign*.023-s*.062)*t,.006)
    },18,20)
  }
  for(const sign of [-1,1]){
    const seam=Array.from({length:16},(_,i)=>{
      const s=i/15
      return surface(sign*(.105+.793*s),.445-sign*.023-s*.062,.004).toArray()
    })
    tube(p,black,seam,.0037)
  }
  // Machined main wheel and side roller, each with knurled ridges.
  function wheel(x,y,z,r,w,horizontal){
    const g=group(p,x,y,z)
    if(horizontal)g.rotation.y=PI/2
    cyl(g,alloy,0,0,0,r,w,r,48).rotation.z=PI/2
    for(let i=0;i<32;i++){
      const a=2*PI*i/32
      box(g,satin,0,r*Math.cos(a),r*Math.sin(a),w+.001,.0016,.0026).rotation.x=a
    }
  }
  const topWheel=surface(0,.282)
  const bezel=box(p,black,.019,topWheel.y,topWheel.z,.061,.017,.15,.008)
  bezel.rotation.x=-.4
  wheel(.019,topWheel.y-.012,topWheel.z,.052,.037,false)
  box(p,graphite,.019,.254,-.043,.039,.014,.057,.007).rotation.x=-.25
  wheel(-.159,.172,-.092,.035,.093,true)
  for(const z of [-.124,-.047])box(p,ink,-.169,.113,z,.025,.03,.068,.012)
  ball(p,flat(0x80c885),...surface(-.72,.487,.002).toArray(),.005)
  // Lay the logotype directly onto the curved palm rest.
  const logo=texture(256,128,c=>{
    c.fillStyle='#d1d3d2';c.textAlign='center';c.font='bold 109px sans-serif'
    c.fillText('logi',128,94)
  })
  patch(new T.MeshBasicMaterial({map:logo,transparent:true,depthWrite:false}),
    (s,t)=>surface((s-.5)*.49,.661+t*.058,.001),16,8)
}
function decal(p,w,h,draw){
  const map=texture(1024,Math.round(1024*h/w),draw)
  return top(p,new T.MeshBasicMaterial({map,transparent:true,depthWrite:false}),0,0,0,w,h)
}
export function notebook(p){
  const leather=paint(0xffffff,{map:paper('#17191a',9),roughness:.62})
  box(p,leather,0,.016,0,.997,.032,1.426,.016)
  box(p,cream,0,.084,0,.969,.109,1.391,.044)
  for(let j=0;j<8;j++)box(p,0xc5b9a0,.4846,.04+j*.012,0,.002,.002,1.32)
  box(p,leather,0,.151,0,1,.035,1.43,.017)
  box(p,leather,-.482,.085,0,.073,.17,1.417,.036)
  box(p,0x232425,.364,.091,0,.051,.176,1.441,.008)
  for(const x of [-.131,-.069]){
    const ribbon=box(p,x<-.1?0x222323:0x72716a,x,.044,.737,.043,.008,.192)
    ribbon.rotation.y=x<-.1?.12:-.24
  }
  const brand=decal(p,.477,.14,(c,w)=>{
    c.fillStyle='#868580';c.font='bold 95px sans-serif';c.textAlign='center'
    c.fillText('LEUCHTTURM',w/2,134)
    c.font='72px serif';c.fillText('1 9 1 7',w/2,225)
    c.fillRect(140,189,192,4);c.fillRect(692,189,192,4)
  })
  brand.position.set(-.023,.1696,.485)
}
export function pen(p){
  // Pen axis runs along local Z, with the pocket clip facing up.
  const barrel=paint(0x74767a,{transparent:true,opacity:.39,roughness:.15,depthWrite:false})
  const rubber=paint(0x181a1a,{roughness:.87})
  const gloss=paint(0x141617,{roughness:.21})
  const part=(m,a,b,r,s=r)=>rod(p,m,[0,0,a],[0,0,b],r,s)
  part(gloss,-.445,.402,.021)
  part(barrel,-.391,.123,.043)
  part(gloss,-.486,-.381,.046)
  part(satin,-.493,-.475,.04)
  part(gloss,-.547,-.493,.027)
  part(rubber,.115,.413,.049,.046)
  for(let i=0;i<16;i++)part(gloss,.129+i*.017,.135+i*.017,.05)
  part(satin,.405,.462,.046,.036)
  part(metal,.462,.538,.036,.008)
  part(ink,.538,.551,.008)
  box(p,gloss,0,.045,-.429,.067,.048,.083,.014)
  box(p,gloss,0,.066,-.291,.065,.024,.339,.01)
  ball(p,gloss,0,.049,-.133,.025,.019,.022)
  const logo=decal(p,.26,.05,(c,w,h)=>{
    c.fillStyle='#eee';c.font='bold italic 133px sans-serif';c.textAlign='center'
    c.fillText('PILOT   G-2  07',w/2,h*.76)
  })
  logo.position.set(0,.0787,-.291);logo.rotation.z=-PI/2
}
// Inclined floating light ring with a recessed diffuser and touch switch.
export function lamp(p){
  const aluminum=paint(0x3a4044,{roughness:.23,metalness:.36})
  const diffuser=paint(0xebebdf,{emissive:0xffedb6,roughness:.25})
  const indicator=paint(0xffb673,{emissive:0xffaf58})
  cyl(p,black,0,.038,0,.449,.073,.464,64)
  cyl(p,aluminum,0,.097,0,.411,.071,.448,64)
  ring(p,indicator,0,.066,0,.447,.007)
  cyl(p,black,0,.135,0,.375,.011)
  ring(p,diffuser,0,.144,.245,.04,.006)
  const head=group(p,-.123,1.452,-.08)
  head.rotation.x=.995;head.rotation.z=-.23
  const support=[.271,.128,-.174]
  tube(p,aluminum,[support,[.402,.51,-.42],[.425,1.06,-.503],[.31,1.41,-.35]],.047)
  rod(p,satin,[.305,1.41,-.35],[.608,1.51,-.17],.04)
  for(const radius of [.665,.762])ring(head,aluminum,0,0,0,radius,.028)
  ring(head,diffuser,0,.003,0,.713,.048)
  ring(head,indicator,0,-.012,0,.636,.009)
  // Include the empty center of the halo in its hit area.
  const target=mesh(head,new T.CircleGeometry(.68,32),new T.MeshBasicMaterial({visible:false,side:T.DoubleSide}),0,0,0)
  target.rotation.x=PI/2
  return {diffuser,indicator}
}
export function bonsai(p){
  const pot=paint(0x303c38,{roughness:.29})
  cyl(p,pot,0,.22,0,.57,.34,.395,24).scale.z=.76
  cyl(p,pot,0,.396,0,.585,.069,.584,24).scale.z=.76
  cyl(p,0x33251d,0,.436,0,.54,.04).scale.z=.74
  const trunk=0x443121
  const branches=[[0,.39,0],[-.17,.64,.04],[.06,.91,0],[.09,1.08,-.04],[-.12,1.32,0],[.01,1.59,.01]]
  for(let i=1;i<branches.length;i++)rod(p,trunk,branches[i-1],branches[i],.14-.021*i,.115-.019*i)
  for(let i=0;i<16;i++)ball(p,i%3?0x687034:0x808249,(rand()-.5)*.68,.453,(rand()-.5)*.4,.125,.054,.1)
  const green=[0x344724,0x405830,0x6a8039,0x7f913d,0x51662c]
  for(const [x,y,z,s,k] of [[-.62,.99,.08,.51,1],[.54,1.19,.1,.48,2],[-.41,1.44,-.06,.44,3],[.2,1.64,-.07,.47,4],[-.03,1.8,0,.34,5],[.08,1.12,.32,.23,2]]){
    rod(p,trunk,branches[k],[x,y-.075,z],.049,.022)
    for(let i=0;i<35;i++){
      const a=rand()*6.28,r=Math.sqrt(rand())
      const o=ball(p,green[Math.floor(rand()*green.length)],x+s*r*Math.cos(a),y+s*(.26-r*.26+rand()*.14),z+s*r*Math.sin(a)*.76,s*.36,s*.215,s*.35,8)
      o.rotation.y=rand()*3
    }
  }
}
export function cup(p){
  const clay=texture(1024,384,(c,w,h)=>{
    const rnd=random(409)
    c.fillStyle='#c9b596';c.fillRect(0,0,w,h)
    for(let i=0;i<15500;i++){
      c.fillStyle=i%3?'#79573b73':'#fff6df99'
      c.beginPath();c.arc(rnd()*w,rnd()*h,.27+1.17*rnd()**4,0,PI*2);c.fill()
    }
  })
  const glaze=paint(0xffffff,{map:clay,roughness:.88})
  const points=[[0,.033],[.231,.033],[.232,.007],[.259,.007],[.259,.038],[.287,.04],[.29,.05],
    [.29,.51],[.286,.52],[.269,.52],[.262,.515],[.262,.107],[.247,.091],[0,.091]]
  mesh(p,new T.LatheGeometry(points.map(a=>new T.Vector2(...a)),72),glaze,0,0,0)
  // The deep D-shaped handle is flush with the cylinder at its two ends.
  const arc=new T.Shape()
  arc.moveTo(.278,.49);arc.lineTo(.327,.49)
  arc.bezierCurveTo(.59,.49,.59,.075,.327,.075)
  arc.lineTo(.278,.075);arc.lineTo(.278,.147);arc.lineTo(.32,.147)
  arc.bezierCurveTo(.496,.147,.496,.418,.32,.418)
  arc.lineTo(.278,.418);arc.closePath()
  mesh(p,new T.ExtrudeGeometry(arc,{depth:.086,bevelSegments:3,bevelSize:.009,bevelThickness:.009}),glaze,0,0,-.043)
  cyl(p,paint(0x271409,{roughness:.14}),0,.443,0,.263,.016)
  ring(p,0x8b623f,0,.45,0,.256,.005)
  for(let j=0;j<31;j++){
    const a=j*.064+.75
    ball(p,0xaa7844,Math.cos(a)*.247,.451,Math.sin(a)*.247,rand()*.006+.002,.003,.005,8)
  }
  const stamp=decal(p,.29,.17,(c,w)=>{
    c.fillStyle='#513925';c.textAlign='center';c.font='bold 166px sans-serif'
    c.fillText('HASAMI',w/2,216);c.font='106px sans-serif';c.fillText('P O R C E L A I N',w/2,350)
    c.font='80px sans-serif';c.fillText('JAPAN',w/2,458)
  })
  stamp.rotation.x=PI/2;stamp.position.y=.032
}
export function camera(p){
  const leather=paint(0xffffff,{map:paper('#272726',27)})
  box(p,leather,0,.331,0,1.12,.599,.415,.055)
  box(p,metal,0,.614,0,1.135,.146,.425,.039)
  box(p,metal,0,.055,0,1.13,.094,.422,.034)
  box(p,ink,-.368,.626,.218,.224,.096,.026,.012)
  box(p,0x4f726b,-.38,.627,.234,.114,.069,.01)
  box(p,brass,.359,.451,.217,.16,.061,.012)
  for(const x of [-.377,.34]){
    cyl(p,ink,x,.721,0,.124,.076)
    cyl(p,metal,x,.762,0,.112,.022);cyl(p,ink,x,.778,0,.079,.015)
    for(let i=0;i<12;i++)box(p,cream,x+.092*Math.sin(i*.5236),.775,.092*Math.cos(i*.5236),.01,.004,.012)
  }
  cyl(p,brass,.154,.716,.067,.046,.061)
  const lens=group(p,0,.333,.2);lens.rotation.x=PI/2
  for(const [r,y,h,m] of [[.285,.04,.095,metal],[.269,.105,.055,black],[.26,.163,.06,metal],[.28,.244,.11,ink],[.26,.305,.03,brass],[.278,.34,.058,black],[.226,.372,.02,metal],[.204,.387,.02,ink]]){
    cyl(lens,m,0,y,0,r,h)
  }
  for(let i=0;i<50;i++){
    const a=2*PI*i/50;box(lens,0x454542,Math.sin(a)*.28,.245,Math.cos(a)*.28,.013,.092,.013)
  }
  const back=group(p,0,.33,-.211)
  back.rotation.y=PI
  box(back,ink,0,0,0,.83,.393,.034,.017)
  box(back,metal,.274,.298,.021,.191,.106,.042,.019)
  box(back,black,.274,.298,.046,.147,.064,.019)
  box(back,0x847159,0,0,.022,.179,.075,.015)
  for(let i=0;i<5;i++)box(back,black,0,-.023+i*.011,.032,.131,.004,.004)
  const glass=texture(256,256,c=>{
    const g=c.createRadialGradient(107,101,10,128,128,130)
    ;['#061221','#173a43','#080e19','#44455a','#0a1115'].forEach((color,i)=>g.addColorStop(i/4,color))
    c.fillStyle=g;c.fillRect(0,0,256,256)
    c.fillStyle='#98edfc99';c.beginPath();c.ellipse(82,78,40,13,-.6,0,7);c.fill()
    c.fillStyle='#fff';c.fillRect(176,170,11,8)
  })
  cyl(lens,flat(0xffffff,glass),0,.401,0,.168,.006)
  for(let i=0;i<3;i++)ring(lens,0x303036,0,.401,0,.173+i*.011,.003)
}
export function photos(p){
  const loader=new T.TextureLoader()
  for(const [i,src] of ['/studio/print.webp','/studio/building.webp'].entries()){
    const map=loader.load(src)
    map.colorSpace=T.SRGBColorSpace;map.anisotropy=8
    const f=group(p,(i-.5)*.19,.014+i*.023,(i-.5)*.39)
    f.rotation.y=i?-.11:.22
    box(f,cream,0,0,0,.816,.021,.592)
    top(f,paint(0xffffff,{map,polygonOffset:true,polygonOffsetFactor:-1,polygonOffsetUnits:-1}),0,.012,-.012,.744,.5022)
  }
}
let proV1
export function golf(p){
  if(proV1){p.add(proV1.clone());return}
  // Equal-area spiral distributes 388 recessed dimples across the sphere.
  const w=2048,h=1024
  const marks=texture(w,h,c=>{
    c.fillStyle='#fffef9';c.fillRect(0,0,w,h)
    c.textAlign='center';c.fillStyle='#17191a'
    for(const x of [w*.25,w*.75]){
      c.font='italic bold 91px "Brush Script MT", "URW Chancery L", cursive, serif'
      c.fillText('Titleist',x,h*.5,339)
      c.font='bold 72px Arial,sans-serif';c.fillText('1',x,h*.588)
    }
    c.fillStyle='#222';c.font='bold italic 41px Arial,sans-serif'
    c.fillText('PRO V1',w/2,h*.5+15)
    for(const dir of [-1,1]){
      c.beginPath();c.moveTo(w/2+dir*91,h*.5-3)
      c.lineTo(w/2+dir*146,h*.5-3);c.lineTo(w/2+dir*141,h*.5-11)
      c.lineTo(w/2+dir*181,h*.5);c.lineTo(w/2+dir*141,h*.5+11)
      c.lineTo(w/2+dir*146,h*.5+3);c.lineTo(w/2+dir*91,h*.5+3);c.fill()
    }
  })
  const dimples=texture(w,h,c=>{
    // Tangent-space cup normals stay visible when the ball scales up for inspection.
    c.fillStyle='#8080ff';c.fillRect(0,0,w,h)
    const pixels=c.getImageData(0,0,w,h),data=pixels.data,r=26.6
    for(let i=0;i<388;i++){
      const a=Math.acos(1-2*(i+.5)/388),rx=r/Math.sin(a)
      const x=w*((i*.61803398875)%1),y=h*a/PI
      for(let j=Math.max(0,Math.ceil(y-r));j<Math.min(h,y+r);j++){
        for(let k=Math.ceil(x-rx);k<x+rx;k++){
          const dx=(k-x)/rx,dy=(j-y)/r,d=dx*dx+dy*dy
          if(d>=1)continue
          const pos=(j*w+(k+w)%w)*4,tilt=.34*(1-T.MathUtils.smoothstep(d,.65,1))
          data[pos]=128-127*tilt*dx;data[pos+1]=128+127*tilt*dy
          data[pos+2]=255*Math.sqrt(1-d*tilt*tilt)
        }
      }
    }
    c.putImageData(pixels,0,0)
  })
  dimples.colorSpace=T.NoColorSpace;dimples.wrapS=T.RepeatWrapping
  const cover=paint(0xffffff,{map:marks,normalMap:dimples,roughness:.35})
  const sphere=ball(p,cover,0,.153,0,.153,.153,.153,80)
  sphere.rotation.order='YXZ';sphere.rotation.set(-.46,.09,0)
  proV1=sphere
}
export function vinyl(p){
  box(p,0xeac28f,0,.046,0,1.22,.084,1.22,.023)
  top(p,flat(0xffffff,landscape(0,true)),0,.09,0,1.17,1.17)
  cyl(p,ink,.33,.103,.1,.582,.022)
  for(let i=0;i<25;i++)ring(p,0x393639,.33,.117,.1,.22+i*.014,.0025)
  cyl(p,0xc84928,.33,.124,.1,.191,.016)
  cyl(p,cream,.33,.136,.1,.027,.009)
}
