import * as T from '../vendor/three.module.min.js';
import {hole,surface} from '../course.mjs';
import {Batch,tint,TAU} from './geometry.mjs';
import {seedRandom} from './pines.mjs';

const {sin,cos}=Math;

// Local X follows the spine, from the nose toward the tail. Narrow the
// peduncle behind the dorsal fin. Paired pectoral fins stabilize the turn.
function carp(pattern){
  const g=new Batch();
  const ivory=tint('#fff3de'),vermilion=tint('#ff4c18'),gold=tint('#ffac1f'),ink=tint('#212630');
  const fin=pattern===2?gold:ivory;
  const profile=[[-.47,.02],[-.39,.082],[-.26,.114],[-.14,.128],
    [.02,.114],[.14,.093],[.23,.056],[.29,.027],[.34,.023]];
  const colors=[
    [ivory,vermilion,vermilion,ivory,ivory,vermilion,vermilion,ivory,ivory],
    [ivory,ivory,vermilion,ink,ivory,ink,vermilion,ivory,ivory],
    [gold,gold,gold,gold,gold,gold,gold,gold,gold],
  ][pattern];
  g.bands(profile.map(([x,r])=>Array.from({length:8},(_,i)=>{
    const a=i*TAU/8;
    return [x,cos(a)*r,sin(a)*r*.78];
  })),(j,i)=>tint(colors[j],.76+.42*cos(i*TAU/8)),true);
  for(const sign of [-1,1]){
    g.tri([-.264,0,sign*.067],[-.086,-.047,sign*.169],[-.082,-.019,sign*.079],fin);
    g.tri([.098,0,sign*.042],[.213,-.046,sign*.104],[.204,-.031,sign*.038],fin);
    g.tri([.315,0,-.018],[.315,0,.018],[.53,sign*.108,sign*.068],fin);
    g.tri([.334,0,0],[.53,sign*.108,sign*.068],[.474,0,0],fin);
    g.tri([-.423,.043,sign*.05],[-.361,.053,sign*.061],[-.377,.032,sign*.084],ink);
  }
  g.tri([-.126,.114,0],[.091,.158,0],[.195,.073,0],fin);
  return g;
}

// A few schools circle open pockets of water. Start at different phases so
// the fish catch the light one by one. The shader bends each tail separately.
function koi(scene,uniforms,random){
  const batch=new Batch(),paths=[],motion=[],near=[];
  const patterns=[carp(0),carp(1),carp(2)];
  for(const [x,z,rx,rz] of [[-.57,1.33,.31,.191],[1.02,-2.36,.84,.49],
    [-1.64,-3.21,.61,.47],[2.73,-5.61,.79,1.07],[-.68,-8.35,1.17,.39]]){
    const start=random()*TAU,rate=(random()<.5?1:-1)*(.068+.027*random());
    for(let i=0;i<7;i++){
      const fish=patterns[(i+Math.floor(random()*3))%3];
      const size=.063+.031*random();
      batch.append(fish,[0,0,0],size);
      const path=[x,z,rx*(.62+.31*random()),rz*(.66+.42*random())];
      const phase=[start+i*.259+random()*.12,rate,random()*TAU];
      if(near.length<7)near.push({path,phase,size});
      for(let j=0;j<fish.vertices.length;j+=3){
        paths.push(...path);motion.push(...phase);
      }
    }
  }
  // Draw through the lake tint, attenuating the fish at grazing angles.
  // The banks and boulders retain their normal depth and hide the fish.
  const material=new T.ShaderMaterial({
    uniforms:{tide:uniforms.tide},transparent:true,side:T.DoubleSide,vertexColors:true,
    vertexShader:`
      uniform float tide;
      attribute vec4 path;
      attribute vec3 motion;
      varying vec4 paint;
      void main(){
        float phase=motion.x+motion.y*tide+.08*sin(tide*.35+motion.z);
        vec2 center=path.xy+path.zw*vec2(cos(phase),sin(phase));
        vec2 tangent=normalize(motion.y*path.zw*vec2(sin(phase),-cos(phase)));
        vec2 side=vec2(tangent.y,-tangent.x);
        float beat=motion.z+5.12*tide-position.x*46.;
        float tail=smoothstep(-.021,.041,position.x);
        vec2 p=center+tangent*position.x+side*(position.z+sin(beat)*(.0014+.011*tail*tail));
        float depth=.032+.014*sin(phase*3.1+motion.z);
        vec3 point=vec3(p.x,position.y-depth,p.y);
        vec3 view=normalize(cameraPosition-point);
        float alpha=smoothstep(.075,.56,view.y)*(1.08-depth*8.);
        if(isOrthographic||cameraPosition.y<0.)alpha=0.;
        float sparkle=sin(242.*p.x+2.9*tide)*sin(218.*p.y-1.6*tide);
        paint=vec4(color*(1.38+.33*sparkle)+vec3(.008,.058,.065),alpha);
        gl_Position=projectionMatrix*viewMatrix*vec4(point,1.);
      }`,
    fragmentShader:`
      varying vec4 paint;
      void main(){
        if(paint.a<.02)discard;
        gl_FragColor=paint;
        #include <tonemapping_fragment>
        #include <colorspace_fragment>
      }`,
  });
  material.forceSinglePass=true;
  const school=batch.build('Koi in the shallows',material);
  school.geometry.setAttribute('path',new T.Float32BufferAttribute(paths,4));
  school.geometry.setAttribute('motion',new T.Float32BufferAttribute(motion,3));
  school.frustumCulled=false;
  scene.add(school);
  // When a fish surfaces, keep the wave at the point of contact as it
  // swims on. Sample the same ellipse and heading as the vertex shader.
  const ring=uniforms.ring.value;
  return t=>{
    const turn=Math.floor((t-.31)/4.73),at=.31+4.73*turn;
    if(turn<0){ring.z=-10;return;}
    if(ring.z===at)return;
    const {path:[x,z,rx,rz],phase:[start,rate,offset],size}=near[(turn+4)%near.length];
    const a=start+rate*at+.08*sin(at*.35+offset);
    const dx=-rx*sin(a),dz=rz*cos(a);
    const lead=.47*size*Math.sign(rate)/Math.hypot(dx,dz);
    ring.set(x+rx*cos(a)+lead*dx,z+rz*sin(a)+lead*dz,at);
  };
}

export function pond(scene,uniforms,rocks){
  const random=seedRandom(74358);
  const plants=new Batch(),occupied=rocks.slice();
  for(const [cx,cz] of [[-1.04,1.47],[-1.42,2],[1.31,2.01],[-1.17,-3.69],[.98,-3.34],
    [1.62,-5.54],[-2.24,-4.82],[2.04,-8.75],[-2.32,-8.23]]){
    for(let i=0;i<90;i++){
      const angle=TAU*random(),d=.36*Math.sqrt(random());
      const x=cx+cos(angle)*d,z=cz+sin(angle)*d*.61,r=.013+.021*random();
      if(surface(hole,x,z)!=='water'||occupied.some(([u,v,s])=>Math.hypot(u-x,v-z)<r+s))continue;
      occupied.push([x,z,r]);
      const hue=tint(random()<.45?'#68a050':'#3e8052',.65+.6*random());
      const phase=TAU*random(),y=.005+random()*.002;
      const leaf=t=>[x+r*cos(t),y+.0024*cos(3*t),z+r*sin(t)];
      for(let j=0;j<12;j++){
        const a=phase+j*.493;
        plants.tri([x,y-.001,z],leaf(a),leaf(a+.493),tint(hue,1+.21*cos(a)));
      }
      if(random()>.16)continue;
      const center=[x,y+.016,z];
      plants.pole([x,y,z],center,.0015,.002,hue,5);
      for(let j=0;j<12;j++){
        const a=phase+j*2.4,h=j<6?.012:.018,w=j<6?.018:.011;
        const petal=(f,l)=>[x+w*f*cos(a)+l*sin(a),center[1]+h*f*f,z+w*f*sin(a)-l*cos(a)];
        plants.quad(center,petal(.63,-.0049),petal(1,0),petal(.63,.0049),tint('#ff759c'),tint('#ffebdf'));
      }
      plants.pole(center,[x,y+.024,z],.003,.004,tint('#ffbb45'),7);
    }
  }
  const flowers=plants.build('Floating water lilies');
  flowers.material.onBeforeCompile=shader=>{
    shader.uniforms.tide=uniforms.tide;
    shader.vertexShader='uniform float tide;\n'+shader.vertexShader.replace('#include <begin_vertex>',`
      #include <begin_vertex>
      transformed.y+=.0012*sin(position.x*6.+position.z*4.+tide*1.31);
    `);
  };
  scene.add(flowers);
  return koi(scene,uniforms,random);
}
