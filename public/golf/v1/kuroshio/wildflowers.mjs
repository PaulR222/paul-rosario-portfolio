import * as T from '../vendor/three.module.min.js';
import {hole,ground,surface,clubs,gap,fairwayX,yardsPerUnit} from '../course.mjs';
import {playerContact} from '../alpine/index.mjs';
import {Batch,tint,TAU} from './geometry.mjs';
import {seedRandom} from './pines.mjs';
import {particles} from './particles.mjs';
import {boulder} from './reefs.mjs';

const {cos,sin}=Math;
const colors={
  white:['#fff7da','#ffc54e','#fffce4'],
  rose:['#ed568c','#ffbbd1','#fff1e4'],
  iris:['#6758bf','#a69bf8','#eee5ff'],
  flame:['#ff622c','#fd9652','#ffbb4b'],
};

// Leave the centre of the stance and the first few yards of the line clear.
// The denser clumps are on the rough just beyond the edge of the tee box.
export function wildflowers(scene,uniforms){
  const random=seedRandom(hole.seed+148);
  const dunes=hole.feature==='dunes',ash=hole.feature==='caldera';
  const [x0,z0]=hole.tee,reach=gap(x0,z0,hole.cup)*yardsPerUnit;
  const z1=z0-Math.min(16,hole.distance*.55);
  const [x,z]=reach>clubs[0].carry+35?[fairwayX(hole,z1),z1]:hole.cup;
  const heading=Math.atan2(z-z0,x-x0),u=cos(heading),v=sin(heading);
  const style=['white','rose','flame',null,null,'iris','rose',null,'white',
    null,null,null,'flame','iris','rose',null,'white','flame'][hole.number-1];
  const bed=new Batch(),lift=[];
  const grass=tint(dunes?'#a07932':'#485b25'),shoot=tint(dunes?'#edcf8c':'#a2ae4f');
  const stem=tint('#598233'),gold=tint('#fbb039',1.28);
  function tuft(x,y,z,h,flower){
    const first=bed.vertices.length/3;
    for(let i=0;i<13;i++){
      const a=TAU*random(),w=.0017+.0023*random();
      const height=h*(.21+.56*random()),span=h*(.15+.43*random());
      const p=(d,t,l)=>[x+cos(a)*d+sin(a)*l,y+height*t,z+sin(a)*d-cos(a)*l];
      const l=p(.32*span,.77,-w*.52),r=p(.32*span,.77,w*.52);
      const top=tint(shoot,.64+random()*.57);
      bed.quad(p(.002,0,-w),p(.002,0,w),r,l,grass,top);
      bed.tri(l,r,p(span,.67+.54*random(),0),top);
    }
    const a=random()*TAU;
    const cx=x+h*.31*cos(a),cz=z+h*.31*sin(a),cy=y+h;
    bed.quad([x-.0012,y,z],[x+.0012,y,z],[cx+.00072,cy,cz],[cx-.00072,cy,cz],grass,stem);
    if(flower){
      const bloom=tint(colors[style][Math.floor(3*random())],1.17+.48*random());
      const radius=.0058+random()*.005;
      for(let i=0;i<5;i++){
        const theta=TAU*i/5;
        const p=(s,t,w)=>[cx+radius*(cos(theta)*s+sin(theta)*w),
          cy+radius*(t+.32*sin(theta)*s),cz+radius*(sin(theta)*s-cos(theta)*w)];
        bed.quad(p(0,0,0),p(.74,.36,-.4),p(1.1,.58,.03),p(.71,.38,.39),bloom);
      }
      bed.tri([cx-.003,cy+.0009,cz+.002],[cx+.003,cy+.0009,cz+.002],[cx,cy+.003,cz-.003],gold);
    }else if(dunes||random()<.36){
      // A silver grass panicle fans out into fine, tapering strands.
      const tip=tint(random()<.5?'#fff0cf':'#e9bc73');
      for(let j=-2;j<=2;j++){
        const p=(s,w)=>[cx+s*h*(.14*cos(a)+j*.072)+w,cy+s*h*(.29-.051*Math.abs(j)),cz+s*h*.13*sin(a)];
        bed.tri(p(-.084,0),p(.55,-.0021),p(.49,.0021),tint(tip,.8));
        bed.tri(p(.55,-.0021),p(1,0),p(.49,.0021),tip);
      }
    }
    for(let i=first;i<bed.vertices.length/3;i++)lift.push(Math.max(0,bed.vertices[i*3+1]-y));
  }
  for(const side of [-1,1]){
    for(let i=0;i<(dunes?17:11);i++){
      const along=.48+i*.152+.21*random();
      const offset=side*(along+.56)*(.34+.3*random());
      const radius=.058+.123*random(),height=(.054+.047*random())*(dunes?1.43:1.);
      const flowers=style&&random()<.67;
      for(let j=0;j<11;j++){
        const a=random()*TAU,d=radius*Math.sqrt(random());
        const px=x0+along*u-offset*v+cos(a)*d,pz=z0+along*v+offset*u+sin(a)*d;
        const lie=surface(hole,px,pz);
        if(lie!=='rough'&&lie!=='tallRough')continue;
        const y=ground(hole,px,pz);
        if(y<.01||Math.abs(ground(hole,px+.05,pz)-y)>.044)continue;
        if(ash){
          if(j<4)boulder(bed,random,px,y-.006,pz,.023+random()*.076,.018+random()*.062,'#422d32');
        }else tuft(px,y-.002,pz,height*(.67+.47*random()),flowers&&random()<.8);
      }
    }
  }
  const mesh=bed.build(ash?'Scoria':'Silver grass and wildflowers');
  if(!ash){
    mesh.geometry.setAttribute('lift',new T.Float32BufferAttribute(lift,1));
    mesh.material.onBeforeCompile=shader=>{
      Object.assign(shader.uniforms,{tide:uniforms.tide,gust:uniforms.gust,playerContact});
      shader.vertexShader='uniform float tide; uniform vec2 gust,playerContact; attribute float lift;\n'+shader.vertexShader.replace('#include <begin_vertex>',`
        #include <begin_vertex>
        float bend=.52*sin(tide*2.23-dot(position.xz,gust)*5.)+.24*sin(3.93*tide+position.x*26.);
        transformed.xz+=gust*lift*lift*(1.13+1.65*bend);
        transformed.y-=lift*(1.-smoothstep(.13,.29,distance(position.xz,playerContact)));
      `);
      shader.fragmentShader=shader.fragmentShader.replace('#include <opaque_fragment>',`
        outgoingLight+=diffuseColor.rgb*.19;
        #include <opaque_fragment>
      `);
    };
  }
  mesh.castShadow=mesh.receiveShadow=true;
  scene.add(mesh);
  if(hole.feature==='lake'||hole.feature==='terraces'){
    const height=ground(hole,x0,z0);
    const drift=Math.sign(hole.wind[0]);
    particles(scene,uniforms,'petal',[
      [x0-.67*drift,height+.77,z0-.52,.84,-.78,38],
      [x0-.94*drift,height+1.15,z0-1.74,1.08,-1.1,57],
    ]);
  }
}
