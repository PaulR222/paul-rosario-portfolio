import * as T from '../vendor/three.module.min.js';
import {TAU,Batch,tint} from './geometry.mjs';
import {boulder} from './reefs.mjs';
import {roof} from './shrines.mjs';

const {sin,cos}=Math;
const white=tint('#fff6e3',1.22),red=tint('#de3723'),black=tint('#16292e');
const gray=tint('#9b9889'),gold=tint('#ffbe53');

export const beaconIslet={
  1:[15.8,-29.4,1.32,.97],
  18:[7.13,-19.1,1.22,.84],
};

export function lighthouse(scene,g,[x,z,r,height],random,uniforms){
  const tower=new Batch();
  const column=(a,b,lo,hi,col)=>tower.pole([0,a,0],[0,b,0],lo,hi,col,28);
  boulder(g,random,x,0,z,r,height*1.04);
  // Broad foundation, keeper's cottage and a stair down to the rocks.
  column(-.36,0,.694,.63,gray);
  column(0,.06,.67,.67,white);
  for(let j=0;j<7;j++)tower.box([-.43,-.047*j,.42+.055*j],[.214,.07,.096],gray);
  const hut=new Batch();
  hut.box([0,.105,0],[.59,.29,.381],white);
  roof(hut,.27,.36,.23,.15,.21,red);
  hut.box([0,.089,.196],[.082,.18,.026],black);
  for(const s of [-1,1])hut.box([.172*s,.138,.198],[.09,.07,.015],black);
  tower.append(hut,[-.624,0,0],1,-.35);

  column(.06,.17,.362,.342,gray);
  column(.17,.231,.337,.337,white);
  column(.231,1.21,.308,.25,white);
  column(1.21,1.72,.25,.218,red);
  column(1.72,2.081,.218,.198,white);
  tower.box([0,.307,.292],[.126,.21,.044],black);
  for(let j=0;j<5;j++){
    const a=j*.825,h=.614+j*.28,rad=.331-.061*h;
    tower.box([rad*sin(a),h,rad*cos(a)],[.044,.096,.026],black,a);
  }
  column(2.081,2.174,.21,.343,white);
  column(2.174,2.223,.36,.36,black);
  column(2.223,2.276,.28,.25,red);
  const onRing=(a,h,r)=>[sin(a)*r,h,cos(a)*r];
  for(let j=0;j<24;j++){
    const a=TAU*j/24,b=a+TAU/24;
    tower.pole(onRing(a,2.21,.337),onRing(a,2.351,.337),.006,.006,black,4);
    for(const h of [2.288,2.35])tower.pole(onRing(a,h,.337),onRing(b,h,.337),.006,.006,black,4);
    if(j%3===0)tower.pole(onRing(a,2.22,.179),onRing(a,2.531,.179),.012,.012,black,5);
  }
  column(2.532,2.57,.231,.231,black);
  column(2.57,2.704,.235,.123,red);
  column(2.704,2.74,.119,.036,gold);
  column(2.74,2.966,.015,.007,black);
  const scale=z<-25?.97:1.31;
  g.append(tower,[x,height,z],scale,.247);

  const lantern=new T.Group();
  lantern.position.set(x,height+2.404*scale,z);
  const glow=new T.Mesh(new T.CylinderGeometry(.166,.166,.25,12),
    new T.MeshBasicMaterial({color:'#ffefa5',toneMapped:false}));
  lantern.add(glow);
  const beam=new T.Mesh(new T.CylinderGeometry(.063,.55,7,18,1,true),new T.ShaderMaterial({
    uniforms,blending:T.AdditiveBlending,transparent:true,depthWrite:false,
    vertexShader:`
      varying float intensity;
      void main(){
        intensity=uv.y*uv.y;
        gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);
      }`,
    fragmentShader:`
      uniform float uGold;
      varying float intensity;
      void main(){
        gl_FragColor=vec4(1.,.83,.37,(.106+.19*uGold)*intensity);
        #include <colorspace_fragment>
      }`,
  }));
  beam.position.z=3.5;
  beam.rotation.x=-Math.PI*.5;
  lantern.add(beam);
  const shade=document.createElement('canvas');
  shade.width=shade.height=96;
  const ctx=shade.getContext('2d');
  const gradient=ctx.createRadialGradient(48,48,0,48,48,48);
  gradient.addColorStop(0,'#ffffee');
  gradient.addColorStop(.26,'#ffdf6180');
  gradient.addColorStop(1,'#ffb84c00');
  ctx.fillStyle=gradient;ctx.fillRect(0,0,96,96);
  const halo=new T.Sprite(new T.SpriteMaterial({map:new T.CanvasTexture(shade),transparent:true,
    depthWrite:false,blending:T.AdditiveBlending,toneMapped:false}));
  halo.position.z=.193;
  lantern.add(halo);
  scene.add(lantern);
  return (t,camera)=>{
    const angle=t*.723-.69;
    const seen=Math.atan2(camera.position.x-x,camera.position.z-z);
    const flash=Math.max(0,cos(angle-seen))**36;
    halo.scale.setScalar(1.13+flash*1.86);
    halo.material.opacity=.59+.41*flash;
    lantern.rotation.y=angle;
    beam.visible=halo.visible=camera.isPerspectiveCamera;
  };
}
