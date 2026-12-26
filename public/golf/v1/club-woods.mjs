import * as THREE from './vendor/three.module.min.js';
import {section,steps,weight} from './club-geometry.mjs?v=clubs-2';

// A shallow face with horizontal bulge and vertical roll, a high toe and
// a deep, asymmetric crown. Sections run from the strike face to the tail.
export function woodHead(body,polish,carbon,club,w,h,d,detail){
  const driver=club.label==='DR',hybrid=club.group==='Hybrids';
  const loft=Math.tan(club.loft*Math.PI/180);
  const n=detail?48:16;
  const width=hybrid?.406:driver?.391:.402;
  // Depth, half-width, sole, crown, toe shift and influence of face loft.
  const front=[-.488,width,-.419,.34,0,1];
  const stations=[
    [-.434,width+.056,-.46,.412,0,.92],
    [-.332,.484,-.485,.456,.008,.62],
    [-.226,hybrid?.498:.496,-.499,.489,.012,.34],
    [-.106,hybrid?.494:.49,-.488,.498,.024,.1],
    [.045,hybrid?.467:.47,-.46,.46,hybrid?.026:.043,0],
    [.18,hybrid?.419:.43,-.416,.357,hybrid?.039:.067,0],
    [.304,hybrid?.345:.363,-.358,.23,hybrid?.051:.084,0],
    [.406,hybrid?.254:.274,-.302,.088,hybrid?.059:.094,0],
    [.473,.151,-.237,-.037,hybrid?.065:.096,0],
    [.5,.011,-.16,-.135,hybrid?.066:.096,0],
  ];
  const signed=(x,p)=>Math.sign(x)*Math.abs(x)**p;
  function point([z,rx,b,t,offset,slope],q,side,scale=1){
    const angle=q*Math.PI/2;
    const u=signed(Math.sin(angle),.94)*scale;
    const v=signed(Math.cos(angle),.82)*side*scale;
    const y=(b+t+(t-b)*v)*.5;
    const x=u*rx*(1+v*(.091+slope*.14));
    return [w*(offset+x),h*(y+.046*u),d*(z+slope*(.046*u*u+.027*v*v))+h*loft*y*slope];
  }
  const across=steps(n,t=>t*2-1);
  const ring=(station,scale=1)=>[
    ...across.slice(0,-1).map(q=>point(station,q,-1,scale)),
    ...across.slice(0,-1).map(q=>point(station,-q,1,scale)),
  ];
  const face={tile:'wood',uv:([x,y])=>[.5-x/(w*width*2.09),.46-y/(h*.793)]};
  const zones=(detail?[.12,.25,.39,.52,.65,.77,.88,.96,1]:[.28,.63,1]).map(f=>ring(front,f));
  body.cap(zones[0],'#e7e8ea',{...face,flip:true});
  body.skin(zones,'#e7e8ea',face);
  const rim=ring([-.483,width+.010,-.431,.35,0,1]);
  const nose=ring([-.466,width+.036,-.452,.396,0,.984]);
  body.skin([ring(front),rim],'#14161a');
  polish.skin([rim,nose],'#84868a');
  body.skin([nose,ring(stations[0])],'#34363b');

  const shell=(q,t,side)=>point(section(stations,t),q,side);
  const uv=([x,,z])=>[.50+x/(w*1.08),.5+z/(d*1.045)];
  const rows=steps(detail?32:11,s=>section(stations,9*s));
  const band=side=>rows.map(row=>across.map(q=>point(row,q*side,-side)));
  carbon.skin(band(-1),driver?'#e9e9ee':hybrid?'#dde3e5':'#dee1e2',{open:true,tile:'carbon',uv});
  body.skin(band(1),(_row,_i,[x,,z])=>z<-.30*d?'#3b3e42':x<0?'#505256':'#45494f',{open:true});
  body.cap(ring(stations.at(-1)),'#383d43');

  // The carbon sole fits into a rolled titanium frame. Offsetting a point
  // along its local section keeps the insets flush with the curved shell.
  function sole(q,t,relief=0){
    const p=shell(q,t,-1);
    p[0]+=relief*Math.sin(q*1.57);
    p[1]-=relief*Math.cos(q*1.57);
    p[2]+=relief*(t-2)*.08;
    return p;
  }
  const arch=q=>hybrid?2.67-.83*q*q:
    2.4+.58*Math.exp(-(((Math.abs(q)-.36)/.14)**2))-1.13*q*q;
  const edge=(q,t,offset=0)=>sole(q*(.88-.08*t),arch(q)*(1-t)+8.05*t,offset);
  const insert=(start,end,delta)=>steps(detail?21:9,t=>
    across.map(q=>edge(q*(1-delta),start+t*(end-start),.66)));
  body.skin(insert(0,1,0),'#1d2025',{open:true});
  const middle=insert(.016,.982,.014);
  for(const row of middle)for(const p of row)p[1]-=.21;
  carbon.skin(middle,driver?'#f6f6f8':hybrid?'#ebf6f8':'#e6ebf1',{open:true,tile:'carbon',uv});

  // A narrow slot just behind the face. The two rounded ends taper into
  // the frame. Shorter hybrids carry a narrower slot and one rear weight.
  const groove=(a,rise)=>steps(detail?34:14,t=>{
    const q=(t*2-1)*(hybrid?.34:.42);
    return sole(q,.66+.15*q*q+a*Math.min(1,.11+Math.sin(t*Math.PI)*4),rise);
  });
  body.skin([groove(-.24,0),groove(-.19,.58),groove(.19,.58),groove(.24,0)],'#74787c',{open:true});
  body.skin([groove(-.176,.66),groove(.176,.66)],'#141619',{open:true});
  for(const sign of [-1,1]){
    // Tapered ribs stiffen the rear skirt where it meets the weight ports.
    const rib=(r,lift)=>steps(detail?19:7,t=>{
      const width=.002+.099*Math.min(1,t*3.7,(1-t)*6.7);
      const track=hybrid?.293-.086*t:.47-.28*t+.09*Math.sin(Math.PI*t);
      const q=track+width*r;
      return sole(sign*q,3.13+t*(driver?3.52:4.14),.76+lift*.025+lift*.975*Math.min(1,t*6,(1-t)*8));
    });
    const profile=[rib(-1,-.9),rib(-.84,.65),rib(-.41,1.85),rib(.52,2.04),rib(.88,.26),rib(1,-.84)];
    body.skin(profile,'#343941',{open:true,flip:sign>0});
    polish.skin([rib(-.5,1.81),rib(-.34,1.98)],'#878e94',{open:true,flip:sign>0});
  }
  function port(q,t,r,y){
    const p=sole(q,t,y);
    const tangent=(a,b)=>new THREE.Vector3(...sole(q+a,t+b)).sub(new THREE.Vector3(...sole(q-a,t-b)));
    const normal=tangent(.018,0).cross(tangent(0,.025)).normalize();
    weight(body,p,r,normal.toArray(),'#3a3c42',detail);
  }
  if(!hybrid){
    port(-.353,1.83,driver?6.85:5.44,.55);
    port(.353,1.83,driver?6.85:5.44,.55);
  }
  if(driver)for(const side of [-1,1])port(side*.188,7.47,6.10,1.42);
  else port(0,7.28,5.66,1.37);
  if(detail){
    // Indicate the actual loft next to the hosel, on the heel of the sole.
    const marking=steps(12,t=>steps(6,u=>sole(-.811+u*.169,.24+t*1.65,.41)));
    body.skin(marking,'#fff',{tile:club.label,open:true,uv:(_,i,row)=>[1-row/12,1-i/6]});
  }
}
