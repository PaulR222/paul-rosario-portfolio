import {mkdir,writeFile} from 'node:fs/promises';
import {alpineHoles} from '../../public/golf/v1/alpine/holes.mjs';
import {routes} from './routes.mjs';

const {sin,cos,PI,hypot,abs,min,max}=Math;
const lerp=(a,b,t)=>a+(b-a)*t;
const smooth=t=>t<=0?0:t>=1?1:t*t*(3-2*t);
const round=n=>Math.round(n*1e6)/1e6;
const root=new URL('../../public/golf/v1/',import.meta.url);
await mkdir(new URL('alpine/terrain/',root),{recursive:true});

// A rounded, scalloped outline. The same radius function defines the
// exported bunker perimeter, lie cells, shoreline and excavation depth.
function shape([x,d,w,h,degrees],phase){
  const a=degrees*PI/180,c=cos(a),s=sin(a);
  const radius=t=>1+.115*sin(3*t+phase)+.055*cos(5*t-phase)+.023*sin(8*t);
  return {
    ring:Array.from({length:80},(_,i)=>{
      const t=2*PI*i/80,u=w*cos(t)*radius(t),v=h*sin(t)*radius(t);
      return [x+c*u-s*v,d+s*u+c*v];
    }),
    edge(X,D){
      const dx=X-x,dz=D-d;
      const u=(c*dx+s*dz)/w,v=(c*dz-s*dx)/h;
      return (hypot(u,v)-radius(Math.atan2(v,u)))*min(w,h);
    },
  };
}
function interpolate(points,d,index=1,station=0,rounded=true){
  if(d<=points[0][station])return points[0][index];
  for(let i=1;i<points.length;i++){
    const a=points[i-1],b=points[i];
    if(d>b[station])continue;
    const f=(d-a[station])/(b[station]-a[station]);
    return lerp(a[index],b[index],rounded?smooth(f):f);
  }
  return points.at(-1)[index];
}

function generate({id,yards}){
  const spec=routes[id];
  const {width,route,elevation,green,split}=spec;
  let seed=spec.seed;
  const random=()=>((seed=(Math.imul(seed,1664525)+1013904223)>>>0)/4294967296);
  const tx=route[0][0],gx=route.at(-1)[0];
  // Preserve the listed distance along doglegs by solving for the Z scale.
  let lo=0,hi=1;
  for(let k=0;k<30;k++){
    const r=(lo+hi)/2;
    let length=0;
    for(let i=1;i<route.length;i++)length+=hypot(route[i][0]-route[i-1][0],r*(route[i][1]-route[i-1][1]));
    if(length<yards)lo=r;else hi=r;
  }
  const scale=hi,length=scale*yards+86;
  const point=([x,d])=>[round(x/14),round((yards/2-d)*scale/14)];
  const sand=spec.sand.map(args=>shape(args,random()*2*PI));
  const lake=spec.lake&&shape(spec.lake,random()*2*PI);
  const putting=shape([gx,yards,...green.slice(0,3)],random()*2*PI);
  const aimPoints=route.map(point),tee=aimPoints[0],cup=aimPoints.at(-1);
  const maskWidth=Math.ceil(width*1.85),maskHeight=Math.ceil(length*1.85);
  const elevationWidth=Math.ceil(width*.9),elevationHeight=Math.ceil(length*.9);
  const lies=new Uint8Array(maskWidth*maskHeight),heights=new Float32Array(elevationWidth*elevationHeight);

  // Precompute each cross-section, then sample it at both grid resolutions.
  function section(d){
    const center=interpolate(route,d,0,1,false),base=interpolate(elevation,d);
    const radius=interpolate(route,d,2,1)+2.6*sin(d*.071+spec.seed)+1.5*sin(d*.146);
    const fork=split&&d>=split[0][1]&&d<=split.at(-1)[1];
    const secondary=fork&&interpolate(split,d,0,1,false);
    const secondaryWidth=fork&&interpolate(split,d,2,1);
    const hazards=sand.filter((_,i)=>abs(d-spec.sand[i][1])<max(...spec.sand[i].slice(2,4))*1.4+4);
    return x=>{
      const side=x-center;
      const lateral=fork?min(abs(side)-radius,abs(x-secondary)-secondaryWidth):abs(side)-radius;
      const approach=max(lateral,((spec.route.length===3?57:76)-d)*.5,d-yards+4);
      const pin=putting.edge(x,d);
      const edge=min(approach,pin-7);
      const pad=max(abs(x-tx)-5.6,abs(d)-7);
      let lie=pad<0?0:pin<0?5:edge<0?1:edge<4?2:edge<17?3:4;
      let y=base+.48*sin(x*.099+d*.025)+.36*cos(d*.086-x*.074)
        +smooth((lateral-4)/55)*(6+3*sin(d*.045)+2*cos(x*.1+d*.018));
      if(spec.rollers)y+=spec.rollers*(.69*sin(x*.08+d*.055)+.31*cos(d*.12-x*.047));
      if(fork&&abs(x)<10&&d>180&&d<268)lie=4;
      const slope=((x-gx)*green[3]+(d-yards)*green[4])*.01;
      const plateau=elevation.at(-1)[1]+slope+.055*sin((x-gx)*.26)*sin((d-yards)*.17);
      y=lerp(plateau,y,smooth((pin-1)/23));
      y=lerp(elevation[0][1],y,smooth(pad/36));
      for(const bunker of hazards){
        const r=bunker.edge(x,d);
        if(r<0&&pin>2)lie=6;
        y-=smooth((2-r)/5)*smooth((pin-1)/4)*1.12;
      }
      function shore(r,level){
        if(r<0)lie=7;
        if(r<16)y=lerp(level,lerp(max(y,level+.65),y,smooth((r-6)/10)),smooth(r/6));
        if(r<1.4&&r>=0)lie=3;
      }
      if(lake)shore(lake.edge(x,d),spec.waterLevel);
      for(const [cross,amp,r,level,phase] of spec.streams??[]){
        const band=cross+amp*(.78*sin(.051*x+phase)+.22*sin(.12*x-phase));
        // Round the channel into pools in the pines, clear of the clamped
        // border heights used to mesh the surrounding mountains.
        const bank=width/2-abs(x);
        const pool=1+.72*smooth(1-abs(bank-24)/16);
        const shoreDistance=hypot(d-band,max(0,24-bank))-r*pool*(1+.24*sin(.16*x+phase));
        shore(shoreDistance,level-.003*x);
      }
      return {lie,y};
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
  // Seed groves on the banks and outside the playing corridors. Leave a
  // clear line through every intended landing zone, including the fork.
  const trees=[];
  const targetCount=Math.round(width*length/610);
  for(let i=0;i<targetCount*30&&trees.length<targetCount;i++){
    const x=(random()-.5)*(width-9),d=yards/2+(random()-.5)*(length-9)/scale;
    const delta=abs(x-interpolate(route,d,0,1,false));
    const island=split&&d>193&&d<259&&abs(x)<8;
    if(!island&&delta<interpolate(route,d,2,1)+12)continue;
    if(split&&!island&&d>113&&d<320&&abs(x-interpolate(split,d,0,1,false))<interpolate(split,d,2,1)+12)continue;
    if(hypot(x-tx,d)<30||putting.edge(x,d)<14)continue;
    const sample=section(d);
    if(![3,4].includes(sample(x).lie)||[x-4,x+4].some(u=>sample(u).lie===7))continue;
    const [X,Z]=point([x,d]);
    if(trees.some(([a,b])=>hypot(a-X,b-Z)<.52))continue;
    trees.push([X,Z,round(.69+.54*random())]);
  }
  return {layout:{width:width/14,length:length/14,elevationWidth,elevationHeight,maskWidth,maskHeight,
    tee,cup,aimPoints,trees,bunkers:sand.map(b=>b.ring.map(point)),targets:spec.targets.map(point),
    water:Boolean(lake||spec.streams),seed:spec.seed},heights,lies};
}

for(const hole of alpineHoles.slice(1)){
  const {layout,heights,lies}=generate(hole);
  const save=(suffix,data)=>writeFile(new URL(hole.terrain+'-'+suffix,root),data);
  await Promise.all([save('layout.json',JSON.stringify(layout)+'\n'),save('lies.bin',lies),save('heights.bin',heights)]);
  console.log(hole.name,layout.trees.length,'pines,',layout.bunkers.length,'bunkers');
}
