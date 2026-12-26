import {hole} from '../course.mjs';
import {outerHeight} from './terrain.mjs';
import {Batch,tint,TAU} from './geometry.mjs';
import {bridge,pagoda,roof} from './shrines.mjs';
import {particles} from './particles.mjs';
import {seedRandom} from './pines.mjs';
import {boulder} from './reefs.mjs';

const {sin,cos,abs}=Math;
const beam=tint('#502e20'),plaster=tint('#f4ddac'),shingles=tint('#263a42');

export function cottage(thatch=false){
  const g=new Batch();
  g.box([0,-.116,0],[1.12,.416,.71],tint('#615548'));
  g.box([0,.098,0],[1.26,.095,.79],beam);
  g.box([0,.343,0],[1,.429,.616],plaster);
  for(const side of [-1,1]){
    for(let j=-2;j<=2;j++)g.box([j*.24,.344,.31*side],[.033,.465,.037],beam);
    for(let j=-2;j<2;j++){
      const x=.24*j+.12;
      g.box([x,.316,.313*side],[.185,.262,.02],thatch?tint('#925636'):shingles);
      g.box([x,.346,.335*side],[.015,.26,.013],beam);
    }
    g.box([side*.5,.343,0],[.022,.206,.39],shingles);
    g.box([side*.52,.343,0],[.028,.244,.034],beam);
    for(const y of [.19,.462])g.box([0,y,side*.341],[1.087,.04,.047],beam);
  }
  roof(g,.54,.702,.478,thatch?.646:.35,.288,thatch?tint('#a27946'):shingles);
  return g;
}

function cedar(g,x,y,z,s,random){
  const n=5,c=tint(random()<.6?'#254834':'#344f34',.72+random()*.58);
  const rings=[[.01,.055],[.21,.217],[.49,.186],[.75,.118],[1,.006]];
  g.bands(rings.map(([h,r])=>Array.from({length:n},(_,i)=>{
    const a=i*TAU/n;
    const d=s*r*(.68+.57*random());
    return [x+cos(a)*d,y+s*h,z+sin(a)*d];
  })),j=>tint(c,.62+j*.146));
}

// The outer forest is beyond the OB line. All trees on the course itself
// are rendered and simulated together in grove.mjs and pines.mjs.
export function hamlets(scene,g,uniforms){
  const random=seedRandom(hole.seed+529);
  const W=hole.width*.5,L=hole.length*.5;
  if(hole.feature==='caldera')return;
  const inland=['lake','forest','terraces','falls','ash'].includes(hole.feature);
  for(let j=0;j<(inland?690:207);j++){
    const d=.6+random()*(inland?11:4);
    const i=j%6,sign=j%2===0?1:-1;
    const x=i>=4?(random()*2-1)*(W+d):sign*(W+d);
    const z=i>=4?sign*(L+d):(random()*2-1)*(L+d);
    const y=outerHeight(x,z);
    if(y<.27||Math.abs(y-outerHeight(x-.19,z+.19))>.25)continue;
    const scale=.43+random()*(hole.feature==='forest'?1.78:1);
    cedar(g,x,y-.25,z,scale,random);
  }
  if(hole.number===2){
    g.append(pagoda(3),[W+1.34,outerHeight(W+1.34,-9.7),-9.7],1.43,-.7);
  }
  if(hole.number===16){
    g.append(bridge(2.28,.253),[-4.3,.074,-9.69],1,1.46);
  }
  if(hole.feature==='ash'){
    const mist=[[-2.45,.02,-6.93,.47,1.048,48],[-2.63,.02,-2.2,.43,1.63,69],
      [-1.62,.02,-1.2,.33,.63,42]];
    particles(scene,uniforms,'mist',mist);
    for(const [x,,z] of mist){
      for(let i=0;i<9;i++){
        const a=TAU*i/9;
        boulder(g,random,x+cos(a)*.391,0,z+sin(a)*.29,.09+.083*random(),.14*random(),'#4a4647');
      }
    }
    const x=-W-1.24,z=-7.5;
    g.append(cottage(),[x,outerHeight(x,z),z],1.6,.67);
  }
  if(hole.feature==='terraces'){
    const farm=cottage(true);
    for(const [x,z,s] of [[W+1,-7.3,1.43],[W+.88,-11,1.12],[-W-1.1,-2.16,1.46],
      [-W-.85,-4.31,1.06],[-3.16,-L-1.24,1.24],[.72,-L-.81,1.12]]){
      const base=outerHeight(x,z);
      g.append(farm,[x,base,z],s,-Math.sign(x)*(.31+random()*.38));
      if(abs(z)>L)continue;
      for(let i=0;i<7;i++){
        const r=.53+.46*random();
        boulder(g,random,x+1.16*cos(i*.9),base-.6,z+sin(i*.9)*.67,r,.64,'#535039');
      }
    }
  }
}
