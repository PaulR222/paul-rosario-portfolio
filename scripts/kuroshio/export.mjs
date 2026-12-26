import {mkdir,writeFile} from 'node:fs/promises';
import {gzipSync} from 'node:zlib';
import {kuroshioHoles} from '../../public/golf/v1/kuroshio/holes.mjs';
import {routes} from './routes.mjs';

const {sin,cos,PI,hypot,abs,min,max}=Math;
const mix=(a,b,f)=>a+(b-a)*f;
const smooth=t=>t<=0?0:t>=1?1:t*t*(3-2*t);
const round=n=>Math.round(n*1e6)/1e6;
const folder=new URL('../../public/golf/v1/kuroshio/terrain/',import.meta.url);
await mkdir(folder,{recursive:true});

// Allow wide sweeps, narrow waists and off-center pins without jagged edges.
// Use the same boundary to cut the sand, paint its lip and sample the lie.
function oval([x,d,w,h,rotation],phase,texture=.1){
  const c=cos(rotation*PI/180),s=sin(rotation*PI/180);
  const radius=t=>1+texture*(sin(3*t+phase)+.49*cos(5*t-phase)+.28*sin(7*t-phase));
  return {
    inRow:D=>abs(D-d)<max(w,h)*(1+2*texture)+6,
    ring:Array.from({length:84},(_,i)=>{
      const t=2*PI*i/84,u=w*cos(t)*radius(t),v=h*sin(t)*radius(t);
      return [x+c*u-s*v,d+s*u+c*v];
    }),
    edge(X,D){
      const u=(c*(X-x)+s*(D-d))/w,v=(c*(D-d)-s*(X-x))/h;
      return (hypot(u,v)-radius(Math.atan2(v,u)))*min(w,h);
    },
  };
}

function profile(points,d,axis=0,value=1){
  if(d<=points[0][axis])return points[0][value];
  for(let i=1;i<points.length;i++){
    const a=points[i-1],b=points[i];
    if(d<=b[axis]){
      const t=(d-a[axis])/(b[axis]-a[axis]);
      return mix(a[value],b[value],mix(t,smooth(t),.68));
    }
  }
  return points.at(-1)[value];
}

// Center the play area and measure yardage along the scorecard doglegs.
// Map and collision queries use the engine's normal 14 yards per scene unit.
function routeScale(route,yards){
  let lo=0,hi=1;
  for(let k=0;k<32;k++){
    const scale=(lo+hi)/2;
    const distance=route.slice(1).reduce((sum,[x,d],i)=>sum+hypot(x-route[i][0],scale*(d-route[i][1])),0);
    if(distance<yards)lo=scale;else hi=scale;
  }
  return hi;
}

function generate({id,yards,par}){
  const spec=routes[id];
  const {width,route,high,green,split,feature}=spec;
  let seed=spec.seed;
  const random=()=>((seed=(Math.imul(seed,1664525)+1013904223)>>>0)/4294967296);
  const tx=route[0][0],gx=route.at(-1)[0],island=Boolean(spec.islands);
  const scale=routeScale(route,yards),length=scale*yards+(feature==='lake'?214:island?127:104);
  const point=([x,d])=>[round(x/14),round((yards/2-d)*scale/14)];
  const sand=spec.sand.map(a=>oval(a,random()*PI*2,.147));
  const pools=(spec.pools??[]).map(a=>oval(a,random()*PI*2,.06));
  const islands=(spec.islands??[]).map(a=>oval(a,random()*PI*2,.069));
  const putting=oval([gx+green[5],yards+green[6],...green.slice(0,3)],random()*PI*2,.09);
  const aimPoints=route.map(point),tee=aimPoints[0],cup=aimPoints.at(-1);
  const paths=spec.paths.map(p=>p.map(point));
  const maskWidth=Math.ceil(width*2),maskHeight=Math.ceil(length*2);
  const elevationWidth=Math.ceil(width*.87),elevationHeight=Math.ceil(length*.87);
  const lies=new Uint8Array(maskWidth*maskHeight),heights=new Float32Array(elevationWidth*elevationHeight);
  const steep=['caldera','stack','cape','torii','beacon','rift'].includes(feature);
  const phase=spec.seed*.377;
  function section(d){
    const center=profile(route,d,1,0),base=profile(high,d);
    const radius=profile(route,d,1,2)+2.2*sin(d*.058+phase)+1.37*sin(d*.132);
    const fork=split&&d>=split[0][1]&&d<=split.at(-1)[1];
    const secondary=fork?profile(split,d,1,0):0,secondaryWidth=fork?profile(split,d,1,2):0;
    const hazards=sand.filter(b=>b.inRow(d));
    const scallop=3.1*sin(d*.11+phase)+1.33*cos(d*.25)+.62*sin(d*.49+phase*.6);
    const left=spec.left?profile(spec.left,d)+scallop:-Infinity;
    const right=spec.right?profile(spec.right,d)-scallop:Infinity;
    const ramp=par===3?46:66;
    return x=>{
      const side=x-center;
      const lateral=fork?min(abs(side)-radius,abs(x-secondary)-secondaryWidth):abs(side)-radius;
      const pin=putting.edge(x,d);
      const approach=max(lateral,(ramp-d)*.7+2.8*cos(x*.22),d-yards+6);
      const edge=min(approach,pin-6);
      const pad=max(abs(x-tx)-5.4,abs(d)-7.9);
      let lie=pad<0?0:pin<0?5:edge<0?1:edge<4?2:edge<19?3:4;
      if(d<ramp+1&&lateral<7&&lie===4)lie=3;
      const outer=smooth((lateral-3)/51);
      const swell=.53*sin(x*.087+d*.041+phase)+.39*cos(d*.073-x*.092);
      let y=base+swell+outer*(7.4+3.75*sin(d*.05)+2.76*cos(x*.12+d*.025)+1.24*cos(x*.22-d*.068));
      if(spec.rollers)y+=spec.rollers*(.63*sin(x*.06+d*.051)+.35*cos(d*.112-x*.033));
      if(feature==='terraces'){
        // Broad, nearly level rice paddies climb the two sides of the valley.
        // The narrow risers lie outside both landing lanes and the putting surface.
        const rim=smooth((lateral-6)/31);
        const garden=base+(.5+.34*sin(x*.038+d*.026))*3+outer*(12+3.7*sin(d*.04)+1.4*sin(x*.22-d*.069));
        const step=garden/2.55,level=Math.floor(step);
        const bench=2.55*(level+smooth((step-level-.365)/.27));
        y=mix(y,bench,rim);
      }
      const u=x-gx,v=(d-yards)*scale;
      const slope=(u*green[3]+v*green[4])*.01;
      // Mild shoulders around a smooth, pinnable center. Vary the direction
      // of the secondary break independently of each green's broad tilt.
      const contour=.073*sin(.215*u+phase)*sin(.17*v-phase)+.089*sin(.27*u-.09*v+phase);
      const plateau=high.at(-1)[1]+slope+contour*smooth(hypot(u,v)/9);
      y=mix(plateau,y,smooth((pin-3)/(island?12:21)));
      y=mix(high[0][1],y,smooth((pad-1)/24));
      for(const b of hazards){
        const r=b.edge(x,d);
        if(r<0&&pin>1)lie=6;
        y+=(.25*smooth((4-abs(r))/4)-1.35*smooth((2-r)/5))*smooth((pin-3)/4);
      }
      // The coast can be cut from either side, across the hole, or both.
      // Positive distance is dry. Cut bays before raising the island rims.
      let shore=min(x-left,right-x);
      if(spec.cape)shore=min(shore,spec.cape-d+3.7*sin(x*.128+phase)+sin(x*.39));
      for(const pool of pools)shore=min(shore,pool.edge(x,d));
      for(const [station,meander,r,p] of spec.channels??[]){
        const crossing=station+meander*(.89*sin(x*.042+p)+.19*sin(x*.13-p));
        shore=min(shore,abs(d-crossing)-r*(1+.18*cos(x*.09+p)));
      }
      for(const rock of islands)shore=max(shore,-rock.edge(x,d));
      if(shore<=0)return {lie:7,y:0};
      // Terrain itself forms the cliffs, so a short approach cannot fly
      // through scenery and a putt can run straight off the island.
      if(shore<21){
        const cliff=steep?6.2:feature==='lake'?5:feature==='falls'?17:feature==='terraces'?18:9.8;
        const beach=smooth(shore/cliff);
        y=mix(max(.055,beach*max(.6,y)),y,smooth((shore-cliff)/10));
        if(shore<2.3)lie=3;
        y=mix(plateau,y,smooth((pin-3)/4));
      }
      return {lie,y:max(.055,y)};
    };
  }
  const station=(i,n)=>yards/2+(.5-(i+.5)/n)*length/scale;
  for(const [array,w,h] of [[lies,maskWidth,maskHeight],[heights,elevationWidth,elevationHeight]]){
    for(let i=0;i<h;i++){
      const sample=section(station(i,h));
      for(let j=0;j<w;j++){
        const {lie,y}=sample(((j+.5)/w-.5)*width);
        array[i*w+j]=array===lies?lie:y/14;
      }
    }
  }
  const trees=[];
  const count=Math.round(width*length*(spec.density??.86)/705);
  const lanes=spec.paths.map(path=>[route[0],...path,route.at(-1)]);
  function safeLane(x,d){
    return lanes.some(lane=>lane.slice(1).some(([X,D],i)=>{
      const [x0,d0]=lane[i];
      return d>=d0&&d<=D&&abs(x-mix(x0,X,(d-d0)/(D-d0)))<13;
    }));
  }
  for(let i=0;i<count*40&&trees.length<count;i++){
    const x=(random()-.5)*(width-10),d=yards/2+(random()-.5)*(length-10)/scale;
    if(hypot(x-tx,d)<25||putting.edge(x,d)<15||safeLane(x,d))continue;
    if(abs(x-profile(route,d,1,0))<profile(route,d,1,2)+9)continue;
    if(split&&d>=split[0][1]&&d<=split.at(-1)[1]&&abs(x-profile(split,d,1,0))<profile(split,d,1,2)+10)continue;
    const sample=section(d);
    if(![3,4].includes(sample(x).lie)||[sample(x-4),sample(x+4),section(d-5)(x),section(d+5)(x)].some(p=>p.lie===7))continue;
    const [X,Z]=point([x,d]);
    if(trees.some(([a,b])=>hypot(a-X,b-Z)<.51))continue;
    trees.push([X,Z,round(.61+.54*random())]);
  }
  return {layout:{width:width/14,length:length/14,elevationWidth,elevationHeight,maskWidth,maskHeight,
    tee,cup,aimPoints,trees,bunkers:sand.map(b=>b.ring.map(point)),paths,
    water:lies.includes(7),feature,view:spec.view,seed:spec.seed},heights,lies};
}

for(const hole of kuroshioHoles){
  const {layout,heights,lies}=generate(hole);
  const save=(suffix,data)=>writeFile(new URL('hole-'+hole.number+'-'+suffix,folder),data);
  await Promise.all([save('layout.json',JSON.stringify(layout)+'\n'),save('lies.bin',lies),
    save('lies.bin.gz',gzipSync(lies,{level:9})),save('heights.bin',heights)]);
  console.log(hole.name,layout.trees.length,'pines,',layout.bunkers.length,'bunkers');
}
