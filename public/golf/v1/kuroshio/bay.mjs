import * as T from '../vendor/three.module.min.js';
import {hole} from '../course.mjs';
import {TAU,Batch,tint} from './geometry.mjs';
import {cottage} from './hamlets.mjs';
import {boulder} from './reefs.mjs';

const wood=tint('#543b2b'),paper=tint('#fff7da'),steel=tint('#33404a');
const red=tint('#e8431e');
const {sin,cos}=Math;

function craft(sail,paint){
  const boat=new Batch();
  boat.bands([[-.07,.76],[.067,1],[.094,1],[.111,1]].map(([y,r])=>Array.from({length:18},(_,j)=>{
    const a=TAU*j/18;
    return [r*cos(a)*.57,y+.058*Math.max(0,cos(a))**4,r*sin(a)*.14*(1-.32*cos(a))];
  })),j=>[paint,paint,paper,wood][j],true);
  boat.pole([.07,.09,0],[.07,sail?1.11:.692,0],.014,.008,steel,6);
  if(sail){
    boat.tri([.11,.19,.005],[.534,.19,.006],[.11,1.04,0],paper);
    boat.tri([.05,.236,0],[.05,1.089,0],[-.432,.237,0],paper);
    boat.tri([.04,1.112,0],[-.154,1.079,0],[.04,1.038,0],red);
    boat.pole([.04,.232,0],[-.451,.232,0],.013,.011,wood,4);
  }else{
    boat.box([.126,.178,0],[.351,.18,.233],paper);
    boat.box([.126,.273,0],[.284,.087,.209],steel);
    boat.box([.126,.33,0],[.38,.035,.274],paint);
    boat.box([-.33,.203,0],[.21,.108,.213],paint);
    boat.pole([-.48,.091,.088],[-.428,.47,.086],.012,.008,wood,5);
    boat.pole([-.428,.47,.086],[.071,.633,0],.004,.003,steel,4);
    for(const s of [-1,1])for(const d of [-.27,-.03,.21]){
      const y=.096+.04*sin(d);
      boat.pole([d,y,.141*s],[d,y,.16*s],.036,.036,red,7);
    }
  }
  const material=new T.MeshLambertMaterial({vertexColors:true,side:T.DoubleSide,emissive:'#252121'});
  return boat.build(sail?'Sailboat':'Fishing boat',material);
}

const boats={
  4:[[3.05,.5,.67,-.27],[4.49,-.64,.73,2.23],[6.29,1.94,.85,-.16]],
  8:[[9.34,-14.4,1.32,.58],[-9.04,-11.9,1.01,2.72]],
  9:[[-8.13,-6.12,.94,-.73],[-12.27,-12.93,1.38,.19]],
  11:[[9.48,-.38,.89,.38]],
  14:[[6.58,5.8,.66,-.52],[7.06,4.68,.57,.76]],
  18:[[8.42,-10.38,.92,.28]],
};

export function harbor(scene,g,movement,random){
  const port=hole.number===4;
  if(port){
    // A slipway, stone seawall and boathouses on the far side of the inlet.
    const village=cottage();
    for(let j=0;j<9;j++){
      const z=-13.3+j*1.86,x=10.76+cos(.93*j)*1.76;
      const h=.69+.237*sin(j*1.85);
      boulder(g,random,x,0,z,2.18,h,'#48563c');
      boulder(g,random,x+1.69,0,z,2.38,1+random()*.68,'#39512d');
      g.append(village,[x-.48,h*.78,z],.86+.32*random(),-1.32+.3*random());
    }
    g.box([7.93,.139,-.4],[.33,.078,6.54],wood);
    g.box([8.95,.132,-1.33],[2.37,.11,.36],wood);
    for(let j=0;j<4;j++){
      const z=-3.6+j*1.82;
      for(const x of [6.15,6.49,6.83,7.17,7.51,7.84]){
        g.box([x,.134,z],[.346,.074,.266],tint('#905f3b',.76+random()*.39));
        g.pole([x,-.04,z+.122],[x,.263,z+.122],.032,.028,wood,7);
      }
      g.box([7.81,.288,z],[.22,.22,.22],j%2?red:steel);
    }
  }
  for(const [j,[x,z,scale,yaw]] of (boats[hole.number]??[]).entries()){
    const boat=craft(!port&&hole.number!==14,tint(['#126178','#ac4722','#435257'][j]));
    boat.scale.setScalar(scale);
    scene.add(boat);
    const phase=random()*TAU;
    movement.push(t=>{
      const swell=sin(phase+t*1.85);
      boat.rotation.set(.047*cos(phase+t*1.41),yaw+.063*sin(.39*t),.045*swell);
      boat.position.set(x+.059*cos(t*.46+phase),.027*swell,z+.076*sin(t*.62+phase));
    });
  }
}
