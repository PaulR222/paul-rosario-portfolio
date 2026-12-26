import * as T from '../vendor/three.module.min.js';
import {hole,surface,ground} from '../course.mjs';
import {seedRandom} from './pines.mjs';
import {TAU,Batch,tint} from './geometry.mjs';

const {sin,cos,abs,hypot,min}=Math;

// Principal stacks are off the playing line. The small satellite rocks are
// placed only in hazard cells. They also shape the surf distance field.
const stacks={
  1:[[4.7,-1,.66,.77],[5.78,-.46,.27,.38],[9.44,-4.6,.89,.46]],
  3:[[-5,-5.76,.45,.59],[-4.5,-5.5,.17,.3],[-2.26,-3.35,.157,.039],[-1.12,-3.676,.132,.035]],
  4:[[5.3,-4,.38,.51],[7.31,-6.22,.72,.84]],
  7:[[3.42,-9.7,.71,.25],[-3.69,-6.52,.31,.18],[-3.38,-6.5,.16,.112],[3.69,-3.58,.22,.16]],
  8:[[5.5,.2,.76,.79],[6.8,.23,.4,.32],[-6.39,-8.6,.51,.76],[-7.6,-9.3,.31,.41]],
  9:[[-5.7,1.2,.67,1.24],[-5.23,2.36,.32,.46],[-6.34,1.82,.22,.53]],
  11:[[4.82,4.9,.64,1.03],[4.86,6.41,.37,.51],[4.29,6.12,.25,.27]],
  12:[[-5.73,-3.77,.64,1.19],[6.14,-4.3,.58,.81],[5.24,-4.27,.31,.44],
      [-4.03,-8.2,.37,.62],[3.21,-9.71,.63,.51]],
  14:[[6.3,-.23,.35,.27],[7.24,-2.1,.42,.54]],
  17:[[3.62,-4.72,.77,1.46],[4.65,-4,.47,.69],[2.87,-5.29,.26,.47],
      [-5.18,-9.92,.7,.92],[-4.57,-9.3,.21,.24],[5.21,-9.53,.37,.3]],
  18:[[7.13,-19.1,1.22,.43],[2.8,.46,.51,.58],[3.55,.37,.31,.23],[4.06,-2.15,.28,.33]],
};

export function shoreRocks(){
  if(!hole.water)return [];
  const random=seedRandom(hole.seed+353);
  const water=(x,z)=>surface(hole,x,z)==='water';
  const lava=hole.feature==='caldera',lake=hole.feature==='lake';
  const rocks=[...(stacks[hole.number]??[])];
  const along=(x,z)=>abs(x-hole.tee[0]-(z-hole.tee[1])*(hole.cup[0]-hole.tee[0])/(hole.cup[1]-hole.tee[1]));
  function scatter(x,z,r,h){
    if(!water(x,z)||ground(hole,x,z)>.017)return;
    if(rocks.some(([x0,z0,r0])=>hypot(x0-x,z0-z)<(r0+r)*.72))return;
    rocks.push([x,z,r,along(x,z)<1.6?min(.102,h):h]);
  }
  for(const [x,z,r,h] of rocks.slice()){
    for(let i=0;i<9;i++){
      const a=random()*TAU,d=(1+random()*.83)*r,scale=.12+.31*random();
      scatter(x+cos(a)*d,z+sin(a)*d,scale*r,scale*h*(.36+random()*.55));
    }
  }
  for(let i=0;i<65*hole.length;i++){
    const x=(random()-.5)*hole.width,z=(random()-.5)*hole.length,a=random()*TAU;
    const radius=(lava?.33:lake?.15:.21)*(.4+.78*random());
    if(!water(x,z)||!water(x+radius*cos(a)*.57,z+radius*sin(a)*.57))continue;
    const shore=surface(hole,x+cos(a)*(radius+.36),z+sin(a)*(radius+.36));
    if(shore==='out'||shore==='water')continue;
    for(let j=0;j<3;j++){
      const spread=j*radius*1.54,r=radius*(1-.29*j);
      scatter(x+sin(a)*spread,z-cos(a)*spread,r,r*(.29+random()*1.22));
    }
  }
  if(lava){
    for(let i=0;i<107;i++){
      const x=(random()-.5)*hole.width,z=random()*14-11.3;
      const r=.091+random()**2*.47;
      if(abs(x)>3.2||z<-9.48)scatter(x,z,r,r*(.44+random()));
    }
  }
  return rocks;
}

export function boulder(batch,random,x,y,z,r,h,shade='#504641'){
  const count=r>.33?11:7;
  const rotation=random()*TAU,lean=(random()-.5)*r*.59;
  const shape=Array.from({length:count},(_,j)=>{
    const a=rotation+TAU*(j+.24*random())/count;
    return [r*cos(a)*(.72+.39*random()),r*sin(a)*(.79+.36*random()),.71+.31*random()];
  });
  const color=tint(shade,.54+.75*random());
  const profile=[[-.17,1.09],[.14,1],[.61,.91],[.83,.68],[1,.35]];
  batch.bands(profile.map(([level,width])=>shape.map(([u,v,t])=>{
    const w=width*(.86+random()*.22);
    return [x+u*w+lean*level,y+h*(t*level+random()*.05),z+v*w];
  })),j=>tint(color,[.26,.43,.81,.93,1.18][j]*(.86+.28*random())),true);
}

export function reefs(scene,rocks,uniforms){
  if(!rocks.length)return;
  const lava=hole.feature==='caldera',random=seedRandom(hole.seed+13);
  const rock=new Batch();
  for(const [x,z,r,h] of rocks){
    boulder(rock,random,x,0,z,r,h,lava?'#372a31':'#6c6864');
    if(r<.31)continue;
    // A broken apron of fluted basalt columns below the main formation.
    for(let j=0;j<19;j++){
      const a=(j+.26*random())*TAU/19,extent=r*(.64+.23*random());
      const height=h*(.38+.47*random());
      const u=x+cos(a)*extent,v=z+sin(a)*extent;
      boulder(rock,random,u,0,v,extent*(.21+.18*random()),height,lava?'#392832':'#564c47');
    }
  }
  const mat=new T.MeshLambertMaterial({vertexColors:true,flatShading:true,side:T.DoubleSide});
  mat.onBeforeCompile=shader=>{
    Object.assign(shader.uniforms,uniforms);
    shader.vertexShader='varying vec3 face;\n'+shader.vertexShader.replace('#include <begin_vertex>',`
      #include <begin_vertex>
      face=position;
    `);
    shader.fragmentShader='varying vec3 face; uniform sampler2D noiseMap; uniform float tide;\n'+shader.fragmentShader.replace('#include <opaque_fragment>',`
      vec2 uv=vec2(face.x+.74*face.z,face.y);
      vec3 fleck=texture2D(noiseMap,uv*vec2(5.,2.)).rgb;
      outgoingLight*=.6+.76*fleck.g+.12*sin((face.y+.08*face.x)*55.+fleck.r*1.7);
      ${lava?`
        outgoingLight+=vec3(.84,.087,.003)*exp(-face.y*10.)*(.84+.19*sin(tide+face.x*4.)+.5*fleck.r);
      `:`
        outgoingLight+=vec3(.077,.085,.092)*exp(-face.y*21.)*smoothstep(.44,.63,fleck.g);
        outgoingLight+=vec3(.057,.054,.013)*smoothstep(.58,.83,fleck.g)*smoothstep(.18,.48,face.y);
      `}
      #include <opaque_fragment>
    `);
  };
  const mesh=rock.build('Basalt reefs',mat);
  mesh.castShadow=true;mesh.receiveShadow=true;
  scene.add(mesh);
}
