import {ground} from '../course-model.mjs';

// Japanese black pines have layered, irregularly spreading boughs. Both the
// scoring service and the 3D canopy use these same lobes, rotated at the root.
const {cos,sin}=Math;
export function seedRandom(seed){
  return ()=>((seed=(Math.imul(seed,1664525)+1013904223)>>>0)/4294967296);
}

export const variants=[.92,1.18,.74].map((height,i)=>{
  const random=seedRandom(7546+i);
  const crowns=[];
  const lean=[.12,.07,.22][i];
  const count=8+i;
  for(let j=0;j<count;j++){
    const t=j/(count-1),a=j*2.39996+i*.7;
    const radius=(.225+.048*random())*(1-.32*t);
    const arm=(.21+.089*random())*(1-t**2.9);
    const x=cos(a)*arm+t*lean,z=sin(a)*arm;
    const y=height*(.49+.51*t+random()*.052);
    crowns.push({x,y,z,rx:radius,ry:radius*(.34+.23*random()+t*.13),rz:radius*.92});
  }
  return {height,lean,crowns};
});

export function blackPines(hole){
  return hole.trees.map(([x,z,scale],index)=>{
    const kind=(index*7%11)%3;
    const tree=variants[kind];
    const spin=2.39996*index,y=ground(hole,x,z)-.008;
    return {index,x,y,z,scale,kind,spin,sz:scale,trunkRadius:.024*scale,
      trunkHeight:tree.height*scale*.83,overhangsGreen:false,
      crowns:tree.crowns.map(c=>({
        x:x+scale*(c.x*cos(spin)+c.z*sin(spin)),y:y+scale*c.y,
        z:z+scale*(c.z*cos(spin)-c.x*sin(spin)),
        rx:c.rx*scale,ry:c.ry*scale,rz:c.rz*scale,
      })),
    };
  });
}
