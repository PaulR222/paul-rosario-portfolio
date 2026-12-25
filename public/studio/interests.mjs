import * as T from '/golf/v1/vendor/three.module.min.js'
import { group, mesh, paint, flat, ball, rod, tube, box, cyl, top, ring, golf, dark } from './models.mjs'
import { texture, random, fade } from './textures.mjs'

export const collection = [
  {id:'bull', size:0.99, label:'Miniature brass bull', build:bull},
  {id:'gpu', size:0.985, label:'Glowing GPU chip', build:chip},
  {id:'crt', size:0.97, label:'Mini CRT with a low-poly driving game', build:crt},
  {id:'matcha', size:0.96, label:'Matcha bowl and bamboo whisk', build:matcha},
  {id:'tee', size:0.955, label:'Titleist Pro V1 on a wooden tee', build:tee},
  {id:'denim', size:0.925, label:'Folded Japanese selvedge denim', build:denim},
  {id:'tablet', size:0.91, label:'Analytics tablet', build:tablet},
  {id:'shoe', size:0.89, label:'Muddy trail-running shoe', build:runner},
  {id:'knight', size:0.88, label:'Ebony chess knight', build:knight},
  {id:'boots', size:0.865, label:'Cowboy boots', build:boots},
]

const pi=Math.PI, ink=0x1b2028
const gold=paint(0xe8a849,{metalness:.48,roughness:.28})
const bronze=paint(0xa15c21,{metalness:.42,roughness:.35})
const bone=0xf4e1b5
function lathe(p,m,profile){
  return mesh(p,new T.LatheGeometry(profile.map(pt=>new T.Vector2(...pt)),56),m,0,0,0)
}
function taper(p,m,points){
  for(let i=1;i<points.length;i++){
    const a=points[i-1], b=points[i]
    rod(p,m,a,b,a[3],b[3])
    if(i<points.length-1)ball(p,m,b[0],b[1],b[2],b[3],b[3],b[3],12)
  }
}

function bull(p){
  // Cast statuette, broad shoulders and a head lowered into a charge.
  const b=group(p); b.rotation.y=-.4
  ball(b,gold,-.06,.325,0,.322,.161,.144)
  ball(b,gold,-.263,.327,0,.154,.177,.152)
  ball(b,gold,.105,.36,0,.193,.212,.18)
  ball(b,gold,.225,.335,0,.135,.163,.151)
  ball(b,gold,.32,.299,0,.132,.122,.132)
  ball(b,bronze,.426,.23,0,.082,.064,.097)
  for(const side of [-1,1]){
    const d=side*.105
    ball(b,gold,-.245,.259,d,.108,.136,.081)
    ball(b,gold,.131,.287,d,.099,.131,.081)
    for(const x of [-.27,.146]){
      const rear=x<0
      const hoof=x+(rear?-.062:.071)+side*(rear?.04:-.056)
      taper(b,gold,[[x,.277,d,.077],[x+(rear?-.058:-.018),.132,d*1.16,.041],[hoof,.037,d*1.24,.025]])
      cyl(b,bronze,hoof,.024,d*1.24,.029,.047,.046,12)
    }
    taper(b,gold,[[.31,.36,d*.67,.05],[.328,.375,d*1.56,.037],[.365,.418,d*2.06,.025],[.396,.5,d*2.28,.002]])
    ball(b,bronze,.264,.324,side*.153,.05,.018,.056).rotation.y=side*.64
    ball(b,ink,.378,.318,side*.108,.013)
    ball(b,ink,.49,.251,side*.043,.01)
  }
  tube(b,gold,[[-.32,.409,0],[-.47,.385,.01],[-.46,.246,.015],[-.43,.208,.11]],.012)
  ball(b,bronze,-.428,.192,.11,.022,.047,.025)
}

function chip(p){
  const board=paint(0x12363d,{roughness:.36}),glow=flat(0x58ffdf)
  const foil=texture(512,512,c=>{
    c.fillStyle='#092126'; c.fillRect(0,0,512,512)
    const rnd=random(34)
    for(let s=0;s<4;s++){
      for(let i=0;i<28;i++){
        const x=12+i*18, y=40+rnd()*48
        c.strokeStyle=i%4?'#3d817e':'#a9e1c6'; c.lineWidth=2
        c.beginPath(); c.moveTo(x,5); c.lineTo(x,y)
        c.lineTo(x*.7+77,y+56); c.lineTo(x*.7+77,178); c.stroke()
        c.fillStyle='#f9c172'; c.fillRect(x-5,4,10,19)
        c.fillStyle='#dab88d'; c.fillRect(x-3,y-3,6,6)
      }
      c.translate(512,0);c.rotate(pi/2)
    }
  })
  const die=texture(256,256,c=>{
    const rnd=random(9)
    c.fillStyle='#05454d';c.fillRect(0,0,256,256)
    for(let x=3;x<256;x+=21)for(let y=3;y<256;y+=14){
      c.fillStyle=['#027781','#31e5cf','#3ba4ad','#0b536b'][Math.floor(rnd()*4)]
      c.fillRect(x,y,19,12)
      c.fillStyle='#8bfff5';c.fillRect(x+1,y+1,1,10)
    }
    c.fillStyle='#80ffed'; c.fillRect(78,83,100,90)
    c.fillStyle='#092e39'; c.fillRect(82,87,92,82)
    c.fillStyle='#acfff9'; c.textAlign='center';c.font='bold 36px monospace';c.fillText('GPU',128,140)
  })
  box(p,board,0,.032,0,.74,.06,.74,.023)
  top(p,paint(0xffffff,{map:foil}),0,.063,0,.717,.717)
  for(const s of [-1,1])for(const d of [-1,1])cyl(p,gold,.316*s,.069,.316*d,.019,.014)
  box(p,glow,0,.082,0,.464,.024,.464,.011)
  box(p,ink,0,.108,0,.451,.036,.451,.015)
  box(p,glow,0,.127,0,.364,.007,.364)
  top(p,flat(0xffffff,die),0,.132,0,.347,.347)
  const bloom=top(p,new T.MeshBasicMaterial({map:fade,color:0x18ffed,transparent:true,
    opacity:.27,blending:T.AdditiveBlending,depthWrite:false}),0,.139,0,.99,.99)
  bloom.castShadow=false
}

function racing(){
  return texture(640,480,(c,w,h)=>{
    function poly(color,...xy){
      c.fillStyle=color;c.beginPath()
      for(let i=0;i<xy.length;i+=2)c.lineTo(xy[i],xy[i+1])
      c.closePath();c.fill()
    }
    const sky=c.createLinearGradient(0,0,0,258)
    sky.addColorStop(0,'#472769');sky.addColorStop(.63,'#ff725a');sky.addColorStop(1,'#ffd787')
    c.fillStyle=sky;c.fillRect(0,0,w,h)
    c.fillStyle='#fff2a2';c.beginPath();c.arc(398,152,99,0,pi*2);c.fill()
    for(let i=0;i<8;i++){c.fillStyle='#ff9357';c.fillRect(291,144+14*i,210,i+2)}
    for(const [x,y] of [[-12,61],[192,133],[563,82],[697,112]]){
      poly('#622d64',x-202,261,x,y,x+180,261)
      poly('#252653',x-202,261,x,y,x-47,219,x+41,261)
      poly('#efa383',x-38,y+39,x,y,x+32,y+31,x-4,y+20)
    }
    poly('#173244',0,251,640,251,640,480,0,480)
    for(const s of [-1,1]){
      for(let i=0;i<8;i++){
        const x=320+s*(57+41*i),y=252+i*i*3,r=16+i*10
        poly('#101e34',x-r*.42,y,x,y-r*1.7,x+r*.42,y)
      }
    }
    poly('#ffc393',300,251,345,251,650,480,-10,480)
    poly('#473a59',306,251,340,251,618,480,20,480)
    for(let i=0;i<5;i++){
      const y=255+9*i*i,r=2+i
      poly('#ffe899',320-r,y,320+r,y,320+r*1.35,y+3+i*8,320-r*1.35,y+3+i*8)
    }
    c.fillStyle='#150e27';c.fillRect(213,370,213,72)
    poly('#ff5640',204,422,213,362,257,320,390,320,426,362,437,422)
    poly('#281d3c',235,359,264,326,380,326,406,359)
    c.fillStyle='#93204c';c.fillRect(213,380,215,38)
    c.fillStyle='#ffd773';for(const x of [219,358])c.fillRect(x,387,61,18)
    c.fillStyle='#fee7da';c.fillRect(298,390,44,18)
    c.fillStyle='#27133633';for(let y=0;y<h;y+=5)c.fillRect(0,y,w,2)
  })
}
function crt(p){
  const shell=0xe2d2ae
  box(p,ink,0,.044,0,.71,.088,.54,.034)
  box(p,0xb29d80,0,.468,-.121,.769,.7,.551,.085)
  box(p,shell,0,.485,.164,.95,.84,.364,.061)
  box(p,0x726556,0,.539,.352,.84,.623,.044,.021)
  box(p,0x161729,0,.539,.378,.799,.591,.05,.024)
  const glass=new T.PlaneGeometry(.735,.54,24,18), pos=glass.attributes.position
  for(let i=0;i<pos.count;i++){
    const x=pos.getX(i)/.368,y=pos.getY(i)/.27
    pos.setXYZ(i,x*(.365-.012*y*y),y*(.27-.009*x*x),.035*(1-x*x)*(1-y*y))
  }
  mesh(p,glass,flat(0xffffff,racing()),0,.539,.405)
  box(p,0x473e37,-.195,.149,.352,.356,.024,.014)
  for(let i=0;i<6;i++)box(p,0x53473c,.034+i*.033,.15,.348,.015,.065,.012)
  for(const x of [.275,.376])cyl(p,ink,x,.15,.361,.036,.029).rotation.x=pi/2
  ball(p,flat(0x5fffbc),-.42,.15,.35,.014)
  for(let i=0;i<10;i++)box(p,0x493e34,-.263+i*.058,.82,-.19,.025,.005,.193)
}
function tee(p){
  cyl(p,dark,0,.026,0,.156,.052,.166)
  cyl(p,0xdeac66,0,.14,0,.029,.192,.018)
  lathe(p,0xf1cb88,[[.029,.22],[.042,.25],[.085,.275],[.085,.29],[.06,.29],[0,.252]])
  golf(group(p,0,.274,0))
}

// Hundreds of flecks of mud and bubbles take two draw calls on the desk.
function flecks(parent,count,point){
  const dots=new T.InstancedMesh(new T.SphereGeometry(1,7,6),paint(0xffffff),count)
  const m=new T.Matrix4()
  for(let i=0;i<count;i++){
    const [color,x,y,z,w,h,d]=point(i)
    dots.setMatrixAt(i,m.makeScale(w,h,d).setPosition(x,y,z))
    dots.setColorAt(i,new T.Color(color))
  }
  parent.add(dots)
}

function matcha(p){
  const stone=texture(512,256,(c,w,h)=>{
    const rnd=random(78)
    c.fillStyle='#dccfb8';c.fillRect(0,0,w,h)
    for(let i=0;i<5400;i++){
      c.fillStyle=i%4?'#442b2359':'#fffedb95'
      c.fillRect(rnd()*w,rnd()*h,1+rnd(),1+rnd()*2)
    }
    c.fillStyle='#355951'
    c.beginPath();c.moveTo(0,h)
    for(let x=0;x<=512;x++)c.lineTo(x,174+12*Math.sin(x*.04)+Math.sin(x*.23)*4+6*rnd())
    c.lineTo(w,h);c.fill()
  })
  const bowl=group(p,-.111,0,0)
  lathe(bowl,paint(0xffffff,{map:stone,roughness:.38}),[[0,.041],[.119,.041],[.126,.005],[.152,.005],[.154,.054],
    [.226,.084],[.283,.143],[.318,.225],[.338,.354],[.334,.373],[.312,.373],[.29,.236],[.235,.153],[.15,.119],[0,.113]])
  ring(bowl,0x526059,0,.37,0,.325,.012)
  cyl(bowl,paint(0x72932e,{roughness:.3}),0,.28,0,.304,.018)
  const rnd=random(198)
  flecks(bowl,68,i=>{
    const a=rnd()*2*pi,r=.287-rnd()**3*.2,s=.004+rnd()*.01
    return [i%2?0xbfd477:0xa0b852,r*Math.cos(a),.289,r*Math.sin(a),s,.003,s]
  })
  const whisk=group(p,.378,0,.04)
  const bamboo=0xe9b96d
  cyl(whisk,bamboo,0,.416,0,.066,.254,.055)
  cyl(whisk,0x986b36,0,.544,0,.051,.002)
  ring(whisk,0xac7a48,0,.438,0,.064,.006)
  cyl(whisk,ink,0,.298,0,.058,.031,.062)
  for(let i=0;i<28;i++){
    const a=i*pi/14
    tube(whisk,bamboo,[[.05,.287],[.123,.155],[.144,.045],[.122,.007],[.104,.036]].map(([r,y])=>[r*Math.cos(a),y,r*Math.sin(a)]),.005)
  }
}

function denim(p){
  const twill=texture(512,512,(c,w,h)=>{
    const rnd=random(39)
    c.fillStyle='#14294b';c.fillRect(0,0,w,h)
    c.strokeStyle='#91a3bc5d'; c.lineWidth=2
    for(let x=-w;x<w;x+=5){c.beginPath();c.moveTo(x,0);c.lineTo(x+w,h);c.stroke()}
    for(let i=0;i<20000;i++){
      c.fillStyle=i%2?'#0513277a':'#adc2cf69';c.fillRect(rnd()*w,rnd()*h,1,rnd()*7)
    }
  })
  const cloth=paint(0xfafcff,{map:twill,bumpMap:twill,bumpScale:.003})
  for(let i=0;i<3;i++)box(p,cloth,.008*i,.063+i*.108,0,1,.127,.899,.062).rotation.y=.02*i-.022
  const cuff=group(p,0,.346,.237)
  box(cuff,paint(0x9bb0ca,{map:twill,emissive:0x334057}),0,.02,0,.974,.055,.303,.022)
  box(cuff,bone,0,.049,0,.964,.008,.057)
  box(cuff,0xc52930,0,.054,0,.965,.003,.013)
  for(const z of [-.129,.132])box(cuff,0xc78942,0,.05,z,.93,.004,.005)
  box(p,cloth,-.16,.348,-.18,.51,.023,.352,.01)
  for(const x of [-.388,.064]){
    cyl(p,bronze,x,.364,-.326,.013,.012)
    box(p,0xd98f43,x,.361,-.155,.005,.003,.287)
  }
  tube(p,0xd98f43,[[-.388,.362,-.238],[-.24,.362,-.18],[-.16,.362,-.116],[0,.362,-.21],[.064,.362,-.238]],.004)
  box(p,0xb57239,.279,.347,-.282,.303,.021,.17,.009)
  for(let i=0;i<4;i++)box(p,0x824420,.276,.359,-.329+i*.027,.211-.016*i,.003,.007)
  box(p,cloth,.105,.36,-.272,.061,.035,.216,.017)
}

function tablet(p){
  const chart=texture(768,486,c=>{
    const rnd=random(3)
    c.fillStyle='#0e1b2b';c.fillRect(0,0,768,486)
    c.fillStyle='#92abc5';c.font='bold 21px sans-serif';c.fillText('CAMPAIGN OVERVIEW',37,48)
    c.fillText('30 DAYS',620,48)
    c.fillStyle='#edeff5';c.font='bold 57px sans-serif'; c.fillText('3.8×',36,122)
    c.font='25px sans-serif';c.fillStyle='#76e3ca';c.fillText('ROAS   +18%',185,115)
    for(let j=0;j<5;j++){c.fillStyle='#22354c';c.fillRect(38,171+45*j,695,2)}
    c.beginPath()
    for(let i=0;i<30;i++){
      const x=42+23.6*i,y=328-i*5-19*Math.sin(i)-rnd()*49
      c.lineTo(x,y)
      c.fillStyle=i<24?'#527ba3':'#72daca'
      c.fillRect(x,444,15,-rnd()*58-14)
    }
    c.lineWidth=6;c.strokeStyle='#71efd4';c.stroke()
    c.lineTo(728,350);c.lineTo(42,350)
    const g=c.createLinearGradient(0,118,0,345)
    g.addColorStop(0,'#4ad7c371');g.addColorStop(1,'#4ad7c300');c.fillStyle=g;c.fill()
  })
  box(p,0x81909b,0,.028,0,1.236,.052,.802,.025)
  box(p,ink,0,.055,0,1.221,.018,.789,.009)
  top(p,flat(0xffffff,chart),0,.066,0,1.13,.713)
  cyl(p,0x394150,.586,.065,0,.012,.003)
}

function knight(p){
  const ebony=paint(0x231e1b,{roughness:.28,metalness:.09})
  lathe(p,ebony,[[0,0],[.179,0],[.19,.023],[.186,.059],[.152,.087],[.16,.103],[.137,.114],[.114,.17],[.14,.181],[.139,.198],[0,.198]])
  ring(p,gold,0,.063,0,.179,.006)
  const shape=new T.Shape()
  shape.moveTo(-.114,.2)
  shape.bezierCurveTo(-.184,.378,-.052,.491,.015,.56)
  shape.lineTo(.032,.488);shape.lineTo(.172,.351);shape.lineTo(.133,.306)
  shape.lineTo(.021,.355);shape.quadraticCurveTo(.015,.274,.112,.2);shape.closePath()
  mesh(p,new T.ExtrudeGeometry(shape,{depth:.105,bevelSegments:4,bevelSize:.012,bevelThickness:.023}),ebony,0,0,-.052)
  for(const side of [-1,1]){
    ball(p,0x80522c,.055,.421,.076*side,.013,.013,.005)
    ball(p,0x0c0a09,.122,.344,.076*side,.009,.006,.003)
  }
  for(let i=0;i<7;i++){
    const y=.247+.036*i
    const x=-.15+.088*(i/6)**2
    rod(p,ebony,[x,y-.015,0],[x+.038,y+.028,0],.025,.042)
  }
}

// Vary the width, sole and instep along a last from heel to toe.
function last(p,m,rows){
  const points=[],indices=[], n=24
  for(const [i,[x,r,bottom,top]] of rows.entries()){
    for(let j=0;j<n;j++){
      const a=2*pi*j/n, square=t=>Math.sign(t)*Math.pow(Math.abs(t),.64)
      points.push(x,(bottom+top)/2+square(Math.sin(a))*(top-bottom)/2,square(Math.cos(a))*r)
      if(!i)continue
      const k=i*n+j,l=i*n+(j+1)%n
      indices.push(k-n,k,l,l,l-n,k-n)
    }
  }
  const g=new T.BufferGeometry()
  g.setAttribute('position',new T.Float32BufferAttribute(points,3))
  g.setIndex(indices);g.computeVertexNormals()
  return mesh(p,g,m,0,0,0)
}
function runner(p){
  const mud=0x6b4226,orange=0xed5d22
  const profile=[[-.567,.001,.075,.13],[-.546,.122,.055,.147],[-.445,.184,.032,.155],[-.285,.183,.028,.149],
    [-.087,.144,.05,.14],[.115,.192,.034,.135],[.307,.206,.024,.114],[.486,.166,.049,.121],[.557,.09,.077,.138],[.573,.001,.12,.128]]
  last(p,0xddcb99,profile)
  last(p,0x252424,profile.map(([x,r,b])=>[x,r,b-.013,b+.032]))
  const heights=[.13,.326,.41,.365,.362,.262,.207,.18,.143,.124]
  last(p,0x667067,profile.map(([x,r,,t],i)=>[x*.973,r*.934,t-.03,heights[i]]))
  const collar=ring(p,ink,-.326,.388,0,.123,.028)
  collar.scale.x=1.25;collar.rotation.y=.17
  ball(p,0x211d1a,-.323,.39,0,.151,.016,.12)
  for(const s of [-1,1]){
    tube(p,orange,[[-.516,.21,.117*s],[-.41,.29,.161*s],[-.224,.234,.157*s],[.08,.142,.175*s],[.325,.12,.195*s]],.024)
    tube(p,0x26282a,[[-.063,.167,.145*s],[.071,.213,.166*s],[.277,.165,.195*s],[.45,.136,.163*s],[.52,.136,.107*s]],.022)
    for(let i=0;i<5;i++){
      const x=-.137+.084*i,y=.37-.034*i
      tube(p,0xf4b648,[[x,y-.042,.107*s],[x+.035,y+.017,0],[x+.074,y-.071,-.11*s]],.011)
    }
    for(const [x,r,b] of profile.slice(2,8)){
      box(p,ink,x,b-.004,.087*s,.085,.038,.073,.01).rotation.y=.35*s
      rod(p,mud,[x-.014,b+.013,r*s],[x+.02,b+.04,.972*r*s],.016)
    }
  }
  tube(p,orange,[[-.5,.329,-.041],[-.559,.423,0],[-.5,.329,.041]],.017)
  const rnd=random(74)
  flecks(p,92,i=>{
    const j=1+Math.floor(rnd()*7),[x,r,b]=profile[j],t=rnd()
    const [x2,r2]=profile[j+1],size=.003+.025*rnd()**4
    return [i%2?mud:0x946238,x+t*(x2-x),b+.029+.127*rnd()**3,(r+(r2-r)*t)*(i%3?1:-1)*.978,size*1.5,size,size*.65]
  })
}
function boots(p){
  // Select the pair even when a click falls between the two shafts.
  box(p,new T.MeshBasicMaterial({visible:false}),0,.26,0,.235,.489,.316)
  const leather=paint(0x884023,{roughness:.42}),trim=0xe7ae66
  for(const side of [-1,1]){
    const b=group(p,.153*side,0,-.02*side)
    b.rotation.y=-pi/2+.16*side
    const sole=[[-.221,0,.074,.083],[-.206,.089,.062,.093],[-.132,.109,.064,.091],[-.025,.084,.055,.087],
      [.093,.102,.005,.05],[.211,.115,.004,.04],[.315,.081,.019,.057],[.384,0,.065,.074]]
    box(b,0x452719,-.121,.041,0,.17,.081,.18,.014).rotation.z=-.06
    last(b,0x321d17,sole)
    const upper=[.082,.234,.277,.25,.169,.132,.112,.072]
    last(b,leather,sole.map(([x,r,,t],i)=>[x*.97,r*.95,t-.012,upper[i]]))
    const shaft=group(b,-.09,0,0)
    shaft.scale.z=.81
    lathe(shaft,leather,[[0,.123],[.093,.124],[.12,.211],[.104,.29],[.147,.571],[.155,.602],[.14,.602],[.105,.343],[0,.323]])
    cyl(shaft,0x341f16,0,.578,0,.139,.015)
    ring(shaft,trim,0,.599,0,.15,.008)
    for(const s of [-1,1]){
      box(shaft,0x632813,0,.555,s*.15,.038,.164,.024,.009)
      for(const d of [-1,1]){
        tube(shaft,trim,[[s*.123,.537,d*.069],[s*.077,.405,d*.092],[s*.067,.481,d*.117],[0,.32,d*.11]],.005)
        tube(shaft,0xe08839,[[s*.14,.568,d*.025],[s*.097,.5,d*.092],[s*.071,.534,d*.118],[0,.396,d*.126]],.004)
      }
    }
    for(let i=0;i<3;i++){
      const x=.108+.035*i,y=.163-.011*i
      tube(b,trim,[[x,y-.048,-.092],[x+.043,y,0],[x,y-.048,.092]],.004)
    }
  }
}
