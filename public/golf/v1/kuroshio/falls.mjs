import * as T from '../vendor/three.module.min.js';
import {Batch,tint} from './geometry.mjs';
import {boulder} from './reefs.mjs';
import {particles} from './particles.mjs';

// The two cross-streams are fed by four cataracts on the upper bank and
// three on the lower bank. Each sheet accelerates as it clears the lip.
export function sevenFalls(scene,cliff,uniforms,random){
  const falls=new Batch(),spray=[];
  function bluff(s,z,height,heights){
    const point=(u,y,v)=>[s*(u+v*.47),y,z+v-(u-8.7)*.39];
    for(let j=-8;j<=8;j++){
      const v=j*.536,h=(.89+random()*.22)*height*(1-.092*Math.abs(j));
      const lip=10.2+.26*Math.cos(j);
      boulder(cliff,random,...point(lip+.8,-.06,v),1.35,h*.99,'#424942');
      for(let k=0;k<5;k++){
        const high=h*(.10+.19*k);
        const u=lip-.67+.15*k;
        if(u+v*.47<8.51)continue;
        boulder(cliff,random,...point(u,high-.63,v),.72+random()*.18,.86,k===4?'#485631':'#414240');
        for(let n=0;n<3;n++){
          const r=.18+random()*.26;
          boulder(cliff,random,...point(u-.42,high-.05,v+.22*n),r,r*.71,'#344624');
        }
      }
    }
    heights.forEach((scale,j)=>{
      const v=(j-(heights.length-1)*.5)*.486;
      const high=scale*height,wide=.17+random()*.098;
      const lip=9.26+random()*.136;
      cliff.pole(point(lip+.34,-.04,v),point(lip+.34,high-.06,v),.64,.587,tint('#484547'),8);
      for(let n=0;n<5;n++){
        boulder(cliff,random,...point(lip+.44,high-.09,v+.17*n),.29+random()*.21,.16+random()*.31,'#4d6933');
      }
      const stream=(t,u)=>point(lip-.24-.91*t+.017*Math.sin(5*t+8*j),
        high*(1-t*t)-.054,v+u*(wide+.05*t)+.039*Math.sin(6*t+j));
      const slices=15;
      for(let k=0;k<slices;k++){
        const lo=k/slices,hi=(k+1)/slices;
        const base=falls.vertices.length/3;
        for(const t of [lo,hi])for(const side of [-1,1]){
          falls.vertex(stream(t,side),new T.Color(.5+side*.5,t,j));
        }
        falls.indices.push(base,base+1,base+2,base+2,base+1,base+3);
      }
      spray.push([...stream(.982,0),.23,.68,42]);
      const foam=point(lip-1.15,.028,v);
      cliff.pole(foam,[foam[0],.036,foam[2]],.29,.132,tint('#d7f8ff'),12);
    });
  }
  bluff(1,-8.76,3.68,[.74,.934,1,.86]);
  bluff(-1,4.63,2.83,[.84,1,.68]);
  particles(scene,uniforms,'mist',spray);
  const material=new T.ShaderMaterial({
    uniforms,side:T.DoubleSide,vertexColors:true,transparent:true,depthWrite:false,
    vertexShader:`
      varying vec3 fall;
      void main(){
        fall=color;
        gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);
      }`,
    fragmentShader:`
      varying vec3 fall;
      uniform float tide,uGold;
      uniform sampler2D noiseMap;
      void main(){
        float t=fall.y;
        vec2 uv=vec2(fall.x*.69+fall.z*.17,t*.74-tide*.167);
        vec3 x=texture2D(noiseMap,uv).rgb;
        float w=texture2D(noiseMap,uv*vec2(3.62,2.2)+tide*vec2(0.,-.149)).g;
        float edge=abs(fall.x*2.-1.)+.24*(w-.46)+.18*(x.r-.52);
        float body=1.-smoothstep(.63,1.,edge);
        float white=smoothstep(.31,.68,.4*x.g+.3*w+.24*x.b+.23*t);
        vec3 col=mix(vec3(.115,.39,.48),vec3(.97,1.15,1.18),white);
        col=mix(col,vec3(1.,.8,.52),uGold*.18);
        gl_FragColor=vec4(col,body*(.69+.27*white));
        #include <tonemapping_fragment>
        #include <colorspace_fragment>
      }`,
  });
  const sheets=falls.build('Seven Falls',material);
  sheets.renderOrder=3;
  scene.add(sheets);
}
