import {circle,steps} from './club-geometry.mjs?v=clubs-2';

const steel='#fafafa';
const soleHeight=x=>-12.8+.09*Math.max(0,Math.abs(x)-16);
const mount=[-32.6,43.3,-19.7];

// Two flush heel and toe weights, each with five pin-spanner holes. The
// outer lip follows the slope of the three-plane sole.
function soleWeight(body,polish,side,detail){
  const x=side*40,y=soleHeight(x);
  const loop=(r,h,dx=0,dz=0,n=detail?48:14)=>circle(n,t=>{
    const u=dx+r*Math.cos(t);
    return [x+u,y+.09*side*u-h,dz+r*Math.sin(t)];
  });
  body.skin([loop(11.14,-.45),loop(11.01,.04),loop(10.74,.18),loop(10.27,.21)],'#475058');
  polish.skin([loop(10.27,.21),loop(9.85,.42),loop(9.71,.43)],steel);
  body.skin([loop(9.71,.43),loop(5.62,.43),loop(5.45,.28)],'#e3e6e9');
  body.skin([loop(5.45,.28),loop(5.17,.22),loop(4.87,.48)],'#858a90');
  body.cap(loop(4.87,.48),steel);
  for(let i=0;i<5;i++){
    const a=i*2*Math.PI/5;
    const hole=(r,h)=>loop(r,h,Math.cos(a)*7.45,Math.sin(a)*7.45,detail?14:6);
    body.skin([hole(1.43,.45),hole(1.28,.55),hole(1.13,.46)],'#787e84');
    body.cap(hole(1.13,.46),'#151719');
  }
}

// A fixed, offset plumbing neck seats on the heel. Sweep its recessed
// I-section along the bend to the circular shaft socket.
function offsetNeck(body,detail){
  const path=[
    [8.6,-9.56,0,7.7,3.3],[11.6,-9.56,0,7.1,3.29],[12.4,-9.56,0,5.38,3.08],
    [14.6,-9.56,0,4.82,2.96],[32.5,-9.56,0,4.69,2.89],[35.1,-9.56,0,5.17,3.31],
    [37.1,-9.8,.28,5.78,3.57],[38.7,-10.73,.68,6.12,3.71],
    [39.78,-12.21,1.12,6.22,3.88],[40.3,-14.25,1.41,6.24,3.88],
    [40.72,-19.86,Math.PI/2,5.83,3.07],[40.88,-22,Math.PI/2,5.34,2.82],
    [41.14,-24.33,Math.PI/2,3.44,2.36],[41.37,-24.8,Math.PI/2,1.64,1.96],
  ];
  const cross=[[-.86,1],[-.99,.86],[-1,-.8],[-.86,-1],[-.68,-1],[-.56,-.75],
    [.56,-.75],[.68,-1],[.86,-1],[1,-.8],[.99,.86],[.86,1],[.65,1],[.54,.74],[-.54,.74],[-.65,1]];
  const rings=path.map(([y,z,a,w,d],i)=>cross.map(([u,v])=>{
    const depth=d*v*(Math.abs(v)<.8&&i>=5?1.29:1);
    return [mount[0]+u*w,y+Math.sin(a)*depth,z+Math.cos(a)*depth];
  }).reverse());
  body.skin(rings,(row,i)=>detail&&row>=2&&row<6&&[1,2,9,10].includes(i)?'#c2c6ca':steel);
  body.cap(rings.at(-1),steel);
  return mount;
}

export function putterHead(body,polish,ink,w,h,d,loft,detail){
  const bevels=[0,9,16,18.2,20.1,21.2,22,22.7,23.35,24,24.8,26.3,29,39,47,51,53,54.6,55.64,56.07,56.37,56.5];
  const xs=detail?bevels:[0,16,19.5,22,23.35,24.8,28,47,53,55.64,56.5];
  const slope=Math.tan(loft*Math.PI/180);
  const profiles=[...xs.slice(1).reverse().map(x=>-x),...xs].map(x=>{
    const s=Math.abs(x),k=Math.max(0,(s-51)/5.5);
    const radius=1-Math.sqrt(1-k*k);
    const front=-d*.5+radius*3;
    const rear=d*.5-radius*4.45;
    const bottom=soleHeight(x)+radius*2.9;
    const top=h*.5-.66-.00043*x*x-radius*1.7;
    const blend=Math.min(1,Math.max(0,(s-18)/8.3));
    const shoulder=blend*blend*(3-2*blend);
    const flange=-5.37+shoulder*9.65-radius*.76;
    const back=-6.28+1.47*shoulder+.082*Math.max(s-47,0);
    const face=(y,step)=>[x,y,front+slope*y+step];
    const p=(y,z)=>[x,y,z];
    return [
      face(bottom+1.57,0),face(bottom+.6,.32),face(bottom+.10,1.14),
      p(bottom,-10.6+3*radius),p(bottom,rear-2.2),
      p(bottom+.19,rear-.9),p(bottom+.68,rear-.23),p(bottom+1.45,rear),
      p(flange-1.25,rear),p(flange-.52,rear-.16),p(flange-.1,rear-.78),
      p(flange,rear-1.58),p(flange+.08,5.54),
      p(flange+.15+shoulder*.45,4.98),p(flange+.19+shoulder*1.03,4.4),
      p(flange+.21+shoulder*1.67,3.37),p(flange+.29+shoulder*2.31,.56),
      p(flange+.54+shoulder*2.50,back+3.61),
      p(flange+1.02+shoulder*2.29,back+2.02),
      p(flange+2.25+shoulder*1.89,back+.69),
      p(flange+4.0+shoulder*.39,back+.11),
      p(top-1.11,back),p(top-.36,back-.22),p(top,back-.97),
      face(top,1.36),face(top-.13,.64),face(top-.52,.17),face(top-1.10,0),
    ];
  });
  const rows=profiles[0].map((_,i)=>profiles.map(p=>p[i]));
  const band=(a,b,color,opts={})=>body.skin(rows.slice(a,b+1),color,{open:true,...opts});
  const satin={tile:'satin',uv:([x,,z])=>[.50-x/w,.5+z/d]};
  band(0,3,steel);
  band(3,4,steel,satin);
  band(4,7,steel);
  band(7,11,steel);
  band(11,16,(_,i)=>Math.abs(rows[11][i][0])>23?'#f3f4f6':'#dddee1',satin);
  band(16,21,(r,i)=>Math.abs(rows[16][i][0])>23?steel:r===5?'#e6e8ea':'#b9bfc5');
  band(21,24,steel,satin);
  band(24,27,steel);
  body.skin([rows[27],rows[0]],steel,{open:true,tile:'milled',uv:([x,y])=>[.5-x/w,.5-y/h]});
  body.cap(profiles[0],steel);
  body.cap(profiles.at(-1),steel,{flip:true});
  for(const side of [-1,1])soleWeight(body,polish,side,detail);

  const sight=rows.slice(10,19).map(row=>steps(1,i=>{
    const [,y,z]=row[xs.length-1];
    return [(i-.5)*1.86,y+.098,z+.06];
  }));
  ink.skin(sight,'#181a1e',{open:true});
  return offsetNeck(body,detail);
}
