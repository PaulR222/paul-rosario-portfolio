import * as T from '../vendor/three.module.min.js';
import {hole,metresPerUnit} from '../course.mjs';
import {Batch,tint} from './geometry.mjs';

let pole,flag;
const h=2.13/metresPerUnit;
export function flagstick(parent,x,y,z){
  const r=.009/metresPerUnit;
  const staff=new Batch();
  for(let j=0;j<4;j++){
    staff.pole([0,h*j*.25,0],[0,h*(j+1)*.25,0],r,r,tint(j%2?'#fffcdf':'#242328'),8);
  }
  pole=staff.build('Flagstick',new T.MeshBasicMaterial({vertexColors:true}));
  pole.position.set(x,y,z);
  flag=new T.Mesh(new T.PlaneGeometry(.53/metresPerUnit,.34/metresPerUnit,12,3),
    new T.MeshBasicMaterial({color:'#fa3120',side:T.DoubleSide}));
  flag.position.set(x,y+h,z);
  flag.name='Kuroshio pennant';
  parent.add(flag,pole);
  return flag;
}

// Maintain a readable pennant from a distant tee. The pole returns to
// regulation height up close and the cloth follows the hole's wind.
export function flutter(t,camera){
  const dist=camera.isPerspectiveCamera?camera.position.distanceTo(flag.position):0;
  flag.scale.setScalar(Math.max(1,Math.min(5.85,dist*.28)));
  const thickness=Math.max(1,Math.min(41,dist*1.49));
  pole.scale.set(thickness,Math.max(1,Math.min(3.2,dist*.128)),thickness);
  flag.position.y=pole.position.y+h*pole.scale.y;
  const [wx,wz]=hole.wind;
  flag.rotation.y=Math.atan2(-wz,wx)+.12*Math.sin(t*3.24);
  const {position,uv}=flag.geometry.attributes;
  for(let i=0;i<position.count;i++){
    const u=uv.getX(i),v=uv.getY(i);
    const fold=u*6.73-t*(4.7+Math.hypot(wx,wz))+.37*v;
    position.setXYZ(i,.041*u,(v-1)*.026+.003*u*Math.sin(fold)-u*.004,
      u*(.005*Math.cos(fold)+.002*Math.cos(fold*1.86)));
  }
  position.needsUpdate=true;
}
