import * as THREE from './vendor/three.module.min.js';
import { clamp, ground, slopeAt, surface } from './course.mjs';

export const elevationColors=['#368ae2','#39cbb8','#8cce57','#f2d44b','#ef7145'];

export function makeDownhillArrows(hole,flowTime) {
  const [cx,cz]=hole.cup;
  const positions=[];
  const flow=[];
  const spacing=.15;
  const range=2.7;
  for(let z=cz-range;z<=cz+range;z+=spacing){
    for(let x=cx-range;x<=cx+range;x+=spacing){
      if(surface(hole,x,z)!=='green'||Math.hypot(x-cx,z-cz)<.09)continue;
      const slope=slopeAt(hole,x,z);
      const grade=Math.hypot(slope.x,slope.z);
      if(grade<.005)continue;
      const dx=-slope.x/grade,dz=-slope.z/grade;
      const length=.030+.028*clamp((grade-.005)/.075,0,1);
      const point=(along,side)=>[x+length*(dx*along-dz*side),z+length*(dz*along+dx*side)];
      const arrow=[point(.55,0),point(.05,.23),point(.05,.075),point(-.48,.075),
        point(-.48,-.075),point(.05,-.075),point(.05,-.23)];
      if(arrow.some(([ax,az])=>surface(hole,ax,az)!=='green'))continue;
      const stagger=.73*(x-cx)+.53*(z-cz);
      for(const i of [0,1,6,2,3,4,2,4,5]){
        const [ax,az]=arrow[i];
        positions.push(ax,ground(hole,ax,az)+.0014,az);
        flow.push((dx*(ax-x)+dz*(az-z))/length+.48,stagger);
      }
    }
  }
  const geometry=new THREE.BufferGeometry();
  geometry.setAttribute('position',new THREE.Float32BufferAttribute(positions,3));
  geometry.setAttribute('flow',new THREE.Float32BufferAttribute(flow,2));
  const material=new THREE.MeshBasicMaterial({color:'#e1fff5',side:THREE.DoubleSide});
  material.onBeforeCompile=shader=>{
    shader.uniforms.flowTime=flowTime;
    shader.vertexShader='attribute vec2 flow;\nvarying vec2 arrowFlow;\n'+shader.vertexShader.replace('#include <begin_vertex>',`
      #include <begin_vertex>
      arrowFlow=flow;
    `);
    shader.fragmentShader='varying vec2 arrowFlow;\nuniform float flowTime;\n'+shader.fragmentShader.replace('#include <color_fragment>',`
      #include <color_fragment>
      float wave=flowTime<0.?1.:pow(.5+.5*cos(6.28318*(arrowFlow.x-arrowFlow.y-flowTime*.47)),4.);
      diffuseColor.rgb*=.57+.43*wave;
    `);
  };
  const arrows=new THREE.Mesh(geometry,material);
  arrows.visible=false;
  return arrows;
}
